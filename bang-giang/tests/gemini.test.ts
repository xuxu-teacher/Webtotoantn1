import { test } from 'node:test';
import assert from 'node:assert/strict';
import { splitPages, retryDelayMs, thinkingConfig, gemini, setGeminiRate } from '../src/ai/gemini';

test('tách kết quả nhiều trang', () => {
  const t = '=== TRANG 3 ===\nCâu 1: a\n=== TRANG 4 ===\nCâu 2: b\n==== TRANG 5 ====\nCâu 3';
  assert.deepEqual(splitPages(t, [3, 4, 5]), ['Câu 1: a', 'Câu 2: b', 'Câu 3']);
  assert.deepEqual(splitPages('=== TRANG 3 ===\nx\n=== TRANG 5 ===\nz', [3, 4, 5]), ['x', '', 'z']);
  assert.deepEqual(splitPages('không có dấu', [1, 2]), ['không có dấu', '']);
});

test('đọc retryDelay & cấu hình suy nghĩ', () => {
  assert.equal(retryDelayMs({ error: { details: [{ '@type': 'x' }, { retryDelay: '23s' }] } }), 23000);
  assert.equal(retryDelayMs({ error: { details: [{ retryDelay: '1.5s' }] } }), 1500);
  assert.equal(retryDelayMs(null), null);
  assert.deepEqual(thinkingConfig('gemini-2.5-flash', 'off'), { thinkingBudget: 0 });
  assert.deepEqual(thinkingConfig('gemini-2.5-flash-lite', 'low'), { thinkingBudget: 1024 });
  assert.deepEqual(thinkingConfig('gemini-2.5-pro', 'off'), { thinkingBudget: 128 });
  assert.deepEqual(thinkingConfig('gemini-3-flash-preview', 'off'), { thinkingLevel: 'low' });
  assert.equal(thinkingConfig('gemini-2.5-flash', 'auto'), undefined);
  assert.equal(thinkingConfig('gemini-2.0-flash', 'off'), undefined);
});

test('gọi Gemini: chờ đúng retryDelay khi 429, bỏ thinkingConfig khi API không nhận', async () => {
  setGeminiRate(1000);
  const calls: { body: { generationConfig: { thinkingConfig?: unknown } }; t: number }[] = [];
  const orig = globalThis.fetch;
  globalThis.fetch = (async (_u: string, init: { body: string }) => {
    const body = JSON.parse(init.body);
    calls.push({ body, t: Date.now() });
    const n = calls.length;
    if (n === 1) return new Response(JSON.stringify({ error: { code: 429, message: 'quota', details: [{ retryDelay: '1s' }] } }), { status: 429 });
    if (n === 2) return new Response(JSON.stringify({ error: { code: 400, message: 'Thinking budget is not supported for this model' } }), { status: 400 });
    return new Response(JSON.stringify({ candidates: [{ content: { parts: [{ text: 'xong' }] }, finishReason: 'STOP' }] }), { status: 200 });
  }) as typeof fetch;
  try {
    const r = await gemini('k', 'gemini-2.5-flash-test', [{ text: 'hi' }], { thinking: 'off' });
    assert.equal(r.text, 'xong');
    assert.equal(calls.length, 3);
    assert.ok(calls[1].t - calls[0].t >= 950, 'chờ ~1 giây theo retryDelay');
    assert.ok(calls[1].body.generationConfig.thinkingConfig);
    assert.equal(calls[2].body.generationConfig.thinkingConfig, undefined);
    // hết hạn mức ngày → báo lỗi ngay, không thử lại
    calls.length = 0;
    globalThis.fetch = (async () => { calls.push({ body: { generationConfig: {} }, t: 0 }); return new Response(JSON.stringify({ error: { code: 429, message: 'quota', details: [{ violations: [{ quotaId: 'GenerateRequestsPerDayPerProjectPerModel-FreeTier' }] }] } }), { status: 429 }); }) as typeof fetch;
    await assert.rejects(gemini('k', 'gemini-2.5-flash', [{ text: 'x' }]), /trong ngày/);
    assert.equal(calls.length, 1);
  } finally { globalThis.fetch = orig; }
});

