/**
 * LƯU ĐÁP ÁN THEO MÃ ĐỀ — phần làm việc với CSDL (tách khỏi giao diện để kiểm thử được).
 *
 * Nguyên tắc: trước khi ghi luôn đọc lại danh sách mã đề từ CSDL (không tin danh sách đang hiện trên màn hình,
 * có thể đã cũ do bấm 2 lần, mở 2 tab, mạng rớt sau khi đã lưu). Mã đề đã có thì CẬP NHẬT, chưa có mới THÊM.
 */
import type { SupabaseClient } from '@supabase/supabase-js'
import { PaperAnswers, PaperConfig, answersToText, fitAnswers, normMaDe, scorePaper } from './omr'

export interface StoredKey {
  id: string
  ma_de: string
  answers: PaperAnswers
}

export interface SaveKeyInput {
  batchId: string
  teacherId: string
  cfg: PaperConfig
  /** id đáp án đang sửa (bấm "Sửa"); không có = nhập mới */
  editId?: string
  maDe: string
  answers: PaperAnswers
  /** mã đề cũ còn phiếu chưa chuyển sang mã mới (lần lưu trước bị lỗi giữa chừng) */
  oldCodes?: string[]
  /** hỏi giáo viên trước khi thay đáp án của mã đề đã có */
  confirmReplace: (maDe: string) => boolean
}

export type SaveKeyResult =
  | { status: 'saved'; id: string; maDe: string; rescored: number }
  | { status: 'cancelled' }
  | { status: 'error'; message: string }
  /** đã lưu đáp án nhưng còn phiếu chưa chấm lại được */
  | { status: 'partial'; id: string; maDe: string; message: string; oldCodes: string[] }

type DbError = { message?: string; code?: string } | null | undefined

/** Đổi lỗi CSDL / mạng sang câu tiếng Việt dễ hiểu */
export function dbErrorText(e: DbError): string {
  const m = e?.message || ''
  if (e?.code === '23505') return 'Mã đề này vừa được lưu ở nơi khác. Bấm Lưu lại một lần nữa.'
  if (/failed to fetch|networkerror|load failed|network request failed|timeout/i.test(m)) return 'Mất kết nối mạng. Kiểm tra mạng rồi bấm lại.'
  if (/jwt|token.*expired/i.test(m) || /^PGRST30/.test(e?.code || '')) return 'Phiên đăng nhập đã hết hạn. Mở tab mới đăng nhập lại, rồi quay về đây bấm lại.'
  if (e?.code === '42501' || /row-level security|permission denied/i.test(m))
    return 'Không có quyền lưu: phiên đăng nhập đã hết hạn hoặc tài khoản chưa được duyệt. Đăng nhập lại rồi thử lại.'
  if (e?.code === '23503') return 'Đợt chấm này không còn (có thể đã bị xoá). Mở lại danh sách đợt chấm để kiểm tra.'
  return m || 'Lỗi không rõ khi làm việc với cơ sở dữ liệu.'
}

export async function saveKey(db: SupabaseClient, input: SaveKeyInput): Promise<SaveKeyResult> {
  const { batchId, teacherId, cfg, editId, maDe, confirmReplace } = input
  // đáp án không mang điểm chấm tay (p3Score chỉ dùng cho bài làm phiếu Tiếng Anh)
  const answers: PaperAnswers = { ...input.answers }
  delete answers.p3Score

  let approved = false
  let id = ''
  let code = maDe
  const oldCodes = new Set(input.oldCodes || [])

  for (let attempt = 0; !id; attempt++) {
    const cur = await db.from('paper_keys').select('id, ma_de, answers').eq('batch_id', batchId)
    if (cur.error) return { status: 'error', message: dbErrorText(cur.error) }
    const rows = (cur.data as StoredKey[]) || []
    // đáp án đang sửa có thể đã bị xoá ở tab khác -> coi như nhập mới
    const editing = editId ? rows.find((k) => k.id === editId) : undefined
    const same = rows.find((k) => normMaDe(k.ma_de) === normMaDe(maDe) && k.id !== editing?.id)
    if (editing && same) return { status: 'error', message: `Mã đề ${same.ma_de} đã có đáp án riêng — không đổi mã ${editing.ma_de} thành mã này được.` }

    const target = editing || same
    if (same && !approved) {
      const identical = answersToText(fitAnswers(same.answers, cfg)) === answersToText(fitAnswers(answers, cfg))
      if (!identical && !confirmReplace(same.ma_de)) return { status: 'cancelled' }
      approved = true
    }
    if (target) {
      // thay đáp án mã đã có: giữ cách ghi mã cũ ("0502" / "502") để các phiếu đã chấm vẫn khớp
      code = same ? same.ma_de : maDe
      const r = await db.from('paper_keys').update({ ma_de: code, answers }).eq('id', target.id).select('id')
      if (r.error) return { status: 'error', message: dbErrorText(r.error) }
      if (r.data?.length) {
        id = target.id
        if (target.ma_de !== code) oldCodes.add(target.ma_de)
      } else if (attempt >= 1) return { status: 'error', message: 'Chưa lưu được đáp án. Tải lại trang rồi thử lại.' }
      continue
    }
    code = maDe
    const r = await db.from('paper_keys').insert({ batch_id: batchId, teacher_id: teacherId, ma_de: maDe, answers }).select('id')
    if (!r.error && r.data?.length) id = r.data[0].id
    // mã đề vừa được thêm từ nơi khác giữa lúc đọc và ghi -> đọc lại rồi cập nhật
    else if (r.error?.code !== '23505' || attempt >= 1) return { status: 'error', message: dbErrorText(r.error) }
  }

  // Chấm lại các phiếu đã lưu của mã đề này (lấy từ CSDL, không lấy danh sách trên màn hình)
  const codes = [...new Set([code, ...oldCodes])]
  const partial = (why: string): SaveKeyResult => ({
    status: 'partial',
    id,
    maDe: code,
    oldCodes: [...oldCodes],
    message: `Đã lưu đáp án mã ${code}, nhưng ${why} Bấm "Lưu đáp án" lần nữa để chấm lại.`,
  })
  const sh = await db.from('paper_sheets').select('id, answers').eq('batch_id', batchId).in('ma_de', codes)
  if (sh.error) return partial(`chưa chấm lại được các phiếu đã có: ${dbErrorText(sh.error)}`)
  let rescored = 0
  let failed = 0
  let lastErr: DbError = null
  for (const s of (sh.data as { id: string; answers: PaperAnswers }[]) || []) {
    const sc = scorePaper(fitAnswers(s.answers, cfg), answers, cfg)
    const r = await db
      .from('paper_sheets')
      .update({
        ma_de: code,
        score: sc.total,
        part_scores: { p1: sc.p1, p2: sc.p2, p3: sc.p3, total: sc.total, max: sc.max },
        updated_at: new Date().toISOString(),
      })
      .eq('id', s.id)
    if (r.error) {
      failed++
      lastErr = r.error
    } else rescored++
  }
  if (failed) return partial(`còn ${failed} phiếu chưa chấm lại được: ${dbErrorText(lastErr)}`)
  return { status: 'saved', id, maDe: code, rescored }
}
