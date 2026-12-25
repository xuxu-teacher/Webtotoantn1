import type { VercelRequest, VercelResponse } from '@vercel/node';

/**
 * Giữ dự án Supabase (gói miễn phí) không bị tạm dừng vì ít hoạt động: Vercel tự gọi 4 lần mỗi ngày (mục "crons" trong vercel.json).
 * Chỉ ĐỌC bằng khoá công khai như một khách chưa đăng nhập, RLS chặn hết dữ liệu nên không trả về gì của giáo viên / học sinh.
 */
const TABLES = ['teachers', 'thi_exams', 'thi_attempts', 'eng_exams', 'eng_attempts'];

export default async function handler(_req: VercelRequest, res: VercelResponse) {
  const url = (process.env.VITE_SUPABASE_URL || '').replace(/\/+$/, '');
  const key = process.env.VITE_SUPABASE_ANON_KEY || '';
  if (!url || !key) return res.status(500).json({ ok: false, error: 'Thiếu cấu hình Supabase' });
  const status = await Promise.all(
    TABLES.map((t) =>
      fetch(`${url}/rest/v1/${t}?select=id&limit=1`, { headers: { apikey: key, Authorization: `Bearer ${key}` }, signal: AbortSignal.timeout(8000) })
        .then((r) => r.status)
        .catch(() => 0),
    ),
  );
  const ok = status.some((s) => s === 200);
  // lỗi thì trả 500 để hiện đỏ trong Vercel → Cron Jobs / Logs
  if (!ok) console.error('keepalive: Supabase không phản hồi', status);
  res.setHeader('Cache-Control', 'no-store');
  return res.status(ok ? 200 : 500).json({ ok, status });
}
