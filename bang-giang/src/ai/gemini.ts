// Gọi Gemini: trực tiếp bằng khoá riêng của người dùng, hoặc qua máy chủ NoteRenderer (/api/ai) bằng điểm AI của tài khoản.
const API = 'https://generativelanguage.googleapis.com/v1beta';

export interface ModelInfo { name: string; label: string }

/** Kết nối máy chủ (đặt bởi phần tài khoản khi người dùng đăng nhập) */
export interface ServerBackend {
  token: () => Promise<string | null>;
  deviceId: string;
  /** báo số điểm vừa trừ & số dư mới */
  onUsage?: (u: { points: number; balance: number }) => void;
}
let server: ServerBackend | null = null;
export function setServerBackend(b: ServerBackend | null) { server = b; }
export function hasServer() { return !!server; }
const SERVER_URL = '/api/ai';

export async function listModels(key: string): Promise<ModelInfo[]> {
  if (!key) {
    if (!server) throw new Error(NO_BACKEND);
    const r = await fetch(SERVER_URL + '?op=models');
    if (!r.ok) throw new Error(await errText(r));
    const j = await r.json() as { models: ModelInfo[] };
    return j.models;
  }
  const res = await fetch(`${API}/models?pageSize=200&key=${encodeURIComponent(key)}`);
  if (!res.ok) throw new Error(await errText(res));
  const j = await res.json() as { models?: { name: string; displayName?: string; supportedGenerationMethods?: string[] }[] };
  return (j.models ?? [])
    .filter((m) => m.supportedGenerationMethods?.includes('generateContent') && /gemini/i.test(m.name) && !/embedding|tts|image-generation|live|audio/i.test(m.name))
    .map((m) => ({ name: m.name.replace(/^models\//, ''), label: m.displayName ?? m.name }));
}

/** Chọn mô hình "flash" mới nhất làm mặc định (nhanh, rẻ, đọc công thức tốt) */
export function pickDefaultModel(models: ModelInfo[]): string {
  const score = (n: string) => {
    const v = /gemini-(\d+(?:\.\d+)?)/.exec(n);
    const ver = v ? parseFloat(v[1]) : 0;
    return ver * 10 + (/flash/.test(n) && !/lite/.test(n) ? 3 : /pro/.test(n) ? 2 : 0) - (/preview|exp/.test(n) ? 0.5 : 0);
  };
  const s = [...models].sort((a, b) => score(b.name) - score(a.name));
  return s[0]?.name ?? 'gemini-2.5-flash';
}

export const NO_BACKEND = 'Chưa có khoá Gemini — nhập khoá trong Cài đặt (biểu tượng bánh răng)';
interface ApiError { error?: { message?: string; status?: string; code?: number | string; details?: { '@type'?: string; retryDelay?: string; violations?: { quotaId?: string; quotaMetric?: string }[] }[] } }

function errMessage(status: number, j: ApiError | null, statusText = ''): string {
  const m = j?.error?.message ?? statusText;
  // lỗi do máy chủ NoteRenderer đặt (đăng nhập, hết điểm, thiết bị…) giữ nguyên thông điệp
  if (typeof j?.error?.code === 'string' && j.error.code.startsWith('NR')) return m;
  if (status === 400 && /api key/i.test(m)) return 'Khoá Gemini không hợp lệ';
  if (status === 403) return 'Khoá Gemini bị từ chối (chưa bật Generative Language API hoặc bị giới hạn)';
  if (status === 429) return isDailyQuota(j) ? 'Đã hết hạn mức trong ngày của mô hình này — chọn mô hình khác (vd Flash-Lite) trong "Khoá Gemini…" hoặc thử lại ngày mai' : 'Vượt hạn mức Gemini (thử lại sau ít phút)';
  return `${status} ${m}`;
}
async function errText(res: Response): Promise<string> {
  try { return errMessage(res.status, await res.json() as ApiError, res.statusText); } catch { return `${res.status} ${res.statusText}`; }
}
function isDailyQuota(j: ApiError | null): boolean {
  return !!j?.error?.details?.some((d) => d.violations?.some((v) => /PerDay/i.test((v.quotaId ?? '') + (v.quotaMetric ?? ''))));
}
/** "retryDelay": "23s" trong chi tiết lỗi 429 */
export function retryDelayMs(j: ApiError | null): number | null {
  const d = j?.error?.details?.find((x) => x.retryDelay)?.retryDelay;
  const m = d ? /([\d.]+)s/.exec(d) : null;
  return m ? Math.ceil(parseFloat(m[1]) * 1000) : null;
}

// ---------------- Điều phối tốc độ (dùng chung mọi lời gọi) ----------------
// Gói miễn phí giới hạn số lượt/phút: gửi dồn dập chỉ nhận lỗi 429 rồi phải chờ lâu hơn. Bộ điều phối giữ nhịp
// gửi vừa đủ, khi bị 429 thì chờ đúng thời gian Google yêu cầu và tự giảm nhịp.
const limiter = { rpm: 10, inFlight: 0, maxInFlight: 6, sent: [] as number[], pauseUntil: 0, waiters: [] as (() => void)[] };
export function setGeminiRate(rpm: number) { limiter.rpm = Math.max(2, Math.min(1000, rpm || 10)); limiter.maxInFlight = rpm > 30 ? 8 : 6; }
export function geminiRate() { return limiter.rpm; }
const sleep = (ms: number, signal?: AbortSignal) => new Promise<void>((res, rej) => {
  if (signal?.aborted) { rej(new DOMException('Đã huỷ', 'AbortError')); return; }
  const t = setTimeout(() => { signal?.removeEventListener('abort', ab); res(); }, ms);
  const ab = () => { clearTimeout(t); rej(new DOMException('Đã huỷ', 'AbortError')); };
  signal?.addEventListener('abort', ab, { once: true });
});
async function acquire(signal?: AbortSignal) {
  for (;;) {
    const now = Date.now();
    limiter.sent = limiter.sent.filter((t) => now - t < 60000);
    const waitPause = limiter.pauseUntil - now;
    const waitRate = limiter.sent.length >= limiter.rpm ? 60000 - (now - limiter.sent[0]) + 50 : 0;
    // giãn đều các lời gọi (tránh dồn 10 lượt trong 1 giây rồi bị chặn)
    const gap = limiter.sent.length ? 60000 / limiter.rpm / 2 - (now - limiter.sent[limiter.sent.length - 1]) : 0;
    if (limiter.inFlight >= limiter.maxInFlight) { await new Promise<void>((r) => limiter.waiters.push(r)); continue; }
    const w = Math.max(waitPause, waitRate, gap, 0);
    if (w > 0) { await sleep(w, signal); continue; }
    limiter.sent.push(Date.now());
    limiter.inFlight++;
    return;
  }
}
function release() { limiter.inFlight--; limiter.waiters.shift()?.(); }

// ---------------- "Suy nghĩ" của mô hình ----------------
export type Thinking = 'off' | 'low' | 'auto';
const noThinking = new Set<string>();
/** Cấu hình suy nghĩ theo họ mô hình; 'off' cho việc chép (nhanh gấp nhiều lần), 'auto' cho việc giải toán */
export function thinkingConfig(model: string, t: Thinking): Record<string, unknown> | undefined {
  if (t === 'auto' || noThinking.has(model)) return undefined;
  if (/gemini-2\.5-flash/.test(model)) return { thinkingBudget: t === 'off' ? 0 : 1024 };
  if (/gemini-2\.5-pro/.test(model)) return { thinkingBudget: t === 'off' ? 128 : 1024 };
  if (/gemini-[3-9]/.test(model)) return { thinkingLevel: 'low' };
  return undefined;
}

type Part = { text: string } | { inline_data: { mime_type: string; data: string } };
export interface CallOpts { temperature?: number; schema?: object; thinking?: Thinking; maxTokens?: number; signal?: AbortSignal; onRetry?: (msg: string) => void; /** loại việc (để thống kê): pdf, image, exam, verify, matrix */ action?: string }
export interface CallResult { text: string; finish: string }

/** Lời gọi chung: điều phối tốc độ, thử lại khi quá tải, chờ đúng retryDelay */
export async function gemini(key: string, model: string, parts: Part[], o: CallOpts = {}): Promise<CallResult> {
  let attempt = 0;
  for (;;) {
    const gen: Record<string, unknown> = { temperature: o.temperature ?? 0.7, maxOutputTokens: o.maxTokens ?? 16384 };
    if (o.schema) { gen.responseMimeType = 'application/json'; gen.responseSchema = o.schema; }
    const tc = thinkingConfig(model, o.thinking ?? 'auto');
    if (tc) gen.thinkingConfig = tc;
    if (!key && !server) throw new Error(NO_BACKEND);
    await acquire(o.signal);
    let res: Response;
    try {
      const request = { contents: [{ role: 'user', parts }], generationConfig: gen };
      if (key) {
        res = await fetch(`${API}/models/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(key)}`, {
          method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(request), signal: o.signal,
        });
      } else {
        const tok = await server!.token();
        if (!tok) { release(); throw new Error('Phiên đăng nhập đã hết — hãy đăng nhập lại'); }
        res = await fetch(SERVER_URL, {
          method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + tok, 'X-Device-Id': server!.deviceId },
          body: JSON.stringify({ model, action: o.action ?? 'other', request }), signal: o.signal,
        });
      }
    } catch (e) {
      if (/đăng nhập lại/.test((e as Error).message)) throw e;
      release();
      if ((e as Error).name === 'AbortError' || attempt++ >= 3) throw e;
      o.onRetry?.('Mất kết nối, thử lại…');
      await sleep(3000, o.signal); continue;
    }
    release();
    if (res.ok) {
      const j = await res.json() as { candidates?: { content?: { parts?: { text?: string; thought?: boolean }[] }; finishReason?: string }[]; promptFeedback?: { blockReason?: string }; _nr?: { points: number; balance: number } };
      if (j._nr) server?.onUsage?.(j._nr);
      if (j.promptFeedback?.blockReason) throw new Error('Gemini từ chối yêu cầu: ' + j.promptFeedback.blockReason);
      const c = j.candidates?.[0];
      const text = (c?.content?.parts ?? []).filter((p) => !p.thought).map((p) => p.text ?? '').join('').trim();
      if (!text) {
        if (attempt++ < 2) { o.onRetry?.('Gemini trả về rỗng, thử lại…'); continue; }
        throw new Error('Gemini không trả về nội dung (' + (c?.finishReason ?? '?') + ')');
      }
      return { text, finish: c?.finishReason ?? 'STOP' };
    }
    let j: ApiError | null = null;
    try { j = await res.json() as ApiError; } catch { /* không phải JSON */ }
    if (res.status === 400 && tc && /thinking/i.test(j?.error?.message ?? '')) { noThinking.add(model); continue; }
    if (res.status === 429 && !isDailyQuota(j) && attempt < 6) {
      attempt++;
      const d = retryDelayMs(j) ?? Math.min(60000, 5000 * 2 ** attempt);
      limiter.pauseUntil = Math.max(limiter.pauseUntil, Date.now() + d);
      limiter.rpm = Math.max(2, limiter.rpm - 1);
      o.onRetry?.(`Gemini báo quá nhịp, chờ ${Math.round(d / 1000)} giây…`);
      continue;
    }
    if (res.status >= 500 && attempt < 4) { attempt++; o.onRetry?.('Máy chủ Gemini bận, thử lại…'); await sleep(3000 * attempt, o.signal); continue; }
    throw new Error(errMessage(res.status, j, res.statusText));
  }
}

/** Gọi Gemini, yêu cầu trả về JSON theo lược đồ */
export async function callJSON<T>(key: string, model: string, parts: Part[], schema: object, signal?: AbortSignal, temperature = 0.7, thinking: Thinking = 'auto', maxTokens = 32768, onRetry?: (m: string) => void, action = 'other'): Promise<T> {
  for (let attempt = 0; ; attempt++) {
    const r = await gemini(key, model, parts, { schema, signal, temperature, thinking, maxTokens, onRetry, action });
    try { return JSON.parse(r.text.replace(/^```(?:json)?\s*|\s*```$/g, '')) as T; }
    catch {
      if (attempt < 1) { onRetry?.('JSON lỗi, gọi lại…'); continue; }
      throw new Error(r.finish === 'MAX_TOKENS' ? 'Gemini trả lời quá dài (bị cắt)' : 'Gemini trả về JSON lỗi');
    }
  }
}


export const PAGE_PROMPT = `Bạn là chuyên gia số hoá đề thi Toán THPT Việt Nam. Hãy chép lại CHÍNH XÁC nội dung trang đề trong ảnh thành văn bản theo quy ước sau, không thêm, không bớt, không giải bài, không bình luận:

1. Công thức toán viết bằng LaTeX: trong dòng dùng $...$, công thức riêng dòng dùng $$...$$. Dùng \\dfrac cho phân số, \\overrightarrow{AB} cho vectơ, \\widehat{ABC} cho góc, \\begin{cases}...\\end{cases} cho hệ, ^\\circ cho độ. Mọi kí hiệu toán (kể cả một chữ cái như điểm $A$, số trong công thức) đều để trong $...$.
2. Mỗi câu hỏi bắt đầu ở dòng mới, giữ đúng số câu: "Câu 1: ...".
3. Phương án trắc nghiệm: mỗi phương án một dòng, bắt đầu bằng "A. ", "B. ", "C. ", "D. ". Phương án được gạch chân/tô đậm/khoanh (đáp án đúng) thì bọc cả dòng bằng <u>...</u>.
4. Câu đúng/sai: mỗi ý một dòng "a) ...", "b) ...".
5. Tiêu đề phần (PHẦN I, PHẦN II…) viết ở dòng bắt đầu bằng "# ". Chữ in đậm bọc bằng **...**.
6. Bảng số liệu viết dạng bảng Markdown (| ... |).
7. Hình vẽ, đồ thị, bảng biến thiên, sơ đồ cây và mọi hình minh hoạ: KHÔNG vẽ lại, chỉ ghi một dòng [[HÌNH: ymin,xmin,ymax,xmax]] tại đúng vị trí, với toạ độ khung bao hình theo thang 0–1000 của ảnh trang (gốc ở góc trên bên trái), khung bao gồm trọn hình và nhãn của hình.
8. Bỏ qua số trang, đầu trang/chân trang lặp lại, logo, chữ chìm (watermark), mã QR.
9. Giữ nguyên chính tả tiếng Việt có dấu. Nếu có văn bản trích từ PDF kèm theo, dùng nó để đối chiếu chữ tiếng Việt (công thức trong đó có thể bị lỗi, hãy dựa vào ảnh).
Chỉ trả về nội dung đã chép, không dùng khối \`\`\`.`;

/** Lời nhắc khi gửi nhiều trang một lần */
export function multiPagePrompt(pageNums: number[]): string {
  return PAGE_PROMPT + `

CÓ ${pageNums.length} ẢNH, mỗi ảnh là một trang theo đúng thứ tự (trang ${pageNums.join(', ')}). Trước nội dung mỗi trang ghi đúng một dòng "=== TRANG n ===" (n là số trang ở trên). Toạ độ [[HÌNH: …]] tính theo ảnh của chính trang đó. Câu hỏi vắt sang trang sau thì chép tiếp bình thường sau dòng "=== TRANG n ===" của trang sau.`;
}

/** Chép một nhóm trang (ảnh JPEG base64 + chữ đối chiếu). Trả về nội dung từng trang theo thứ tự. */
export const PHOTO_NOTE = `
ẢNH CHỤP BẰNG ĐIỆN THOẠI/MÁY QUÉT: ảnh có thể nghiêng, cong, mờ, có bóng hoặc lẫn phần trang khác ở mép. Chỉ chép phần đề toán in rõ trong ảnh (bỏ chữ viết tay, dấu chấm điểm, phần trang bên cạnh bị cắt dở). Chữ/kí hiệu không đọc chắc chắn thì ghi [?]. Toạ độ [[HÌNH: …]] tính theo ảnh gốc.`;

export async function transcribePages(key: string, model: string, pages: { num: number; jpegB64: string; text: string }[], signal?: AbortSignal, onRetry?: (m: string) => void, photo = false): Promise<{ texts: string[]; truncated: boolean }> {
  const base = (pages.length > 1 ? multiPagePrompt(pages.map((p) => p.num)) : PAGE_PROMPT) + (photo ? PHOTO_NOTE : '');
  const parts: Part[] = [{ text: photo ? base.replace(/trang đề/g, 'ảnh đề').replace(/mỗi ảnh là một trang/g, 'mỗi ảnh là một trang/ảnh đề') : base }];
  for (const p of pages) {
    if (pages.length > 1) parts.push({ text: `Ảnh trang ${p.num}:` });
    parts.push({ inline_data: { mime_type: 'image/jpeg', data: p.jpegB64 } });
  }
  const hint = pages.filter((p) => p.text.trim()).map((p) => `--- Trang ${p.num} ---\n${p.text.slice(0, 8000)}`).join('\n');
  if (hint) parts.push({ text: 'Văn bản trích từ PDF (để đối chiếu):\n' + hint });
  const r = await gemini(key, model, parts, { temperature: 0, thinking: 'off', maxTokens: Math.min(65536, 12000 * pages.length), signal, onRetry, action: photo ? 'image' : 'pdf' });
  const text = r.text.replace(/^```[a-z]*\n?|```\s*$/g, '').trim();
  if (pages.length === 1) return { texts: [text.replace(/^=== TRANG \d+ ===\s*/m, '')], truncated: r.finish === 'MAX_TOKENS' };
  return { texts: splitPages(text, pages.map((p) => p.num)), truncated: r.finish === 'MAX_TOKENS' };
}

/** Tách kết quả nhiều trang theo dòng "=== TRANG n ===". Trang thiếu → chuỗi rỗng (sẽ đọc lại riêng). */
export function splitPages(text: string, nums: number[]): string[] {
  const out = nums.map(() => '');
  const re = /^\s*={2,}\s*TRANG\s*(\d+)\s*={2,}\s*$/gim;
  const marks: { n: number; at: number; end: number }[] = [];
  let m: RegExpExecArray | null;
  while ((m = re.exec(text))) marks.push({ n: +m[1], at: m.index, end: m.index + m[0].length });
  if (!marks.length) { out[0] = text; return out.map((s, i) => (i === 0 ? s : '')); }
  marks.forEach((mk, k) => {
    const i = nums.indexOf(mk.n);
    const body = text.slice(mk.end, k + 1 < marks.length ? marks[k + 1].at : text.length).trim();
    if (i >= 0) out[i] = out[i] ? out[i] + '\n' + body : body;
  });
  return out;
}

