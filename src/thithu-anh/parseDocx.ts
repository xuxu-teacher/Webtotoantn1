// Đọc file .docx của giáo viên → cấu trúc đề. Dùng jszip lấy word/document.xml (giữ nguyên gạch chân / đậm / nghiêng), phân tích ở parser.ts.
import JSZip from 'jszip'
import { parseEnglishDocXml } from './parser'
import type { ParsedEngExam } from './types'

export async function parseEnglishDocx(file: File): Promise<ParsedEngExam> {
  if (!/\.docx$/i.test(file.name)) throw new Error('Chỉ nhận file Word .docx (không nhận .doc cũ — hãy "Lưu thành" .docx).')
  let zip: JSZip
  try {
    zip = await JSZip.loadAsync(await file.arrayBuffer())
  } catch {
    throw new Error('Không mở được file — file có thể bị hỏng hoặc không phải .docx.')
  }
  const f = zip.file('word/document.xml')
  if (!f) throw new Error('File không có nội dung Word (word/document.xml).')
  const parsed = parseEnglishDocXml(await f.async('string'))
  if (!parsed.questions.length) throw new Error('Không tìm thấy câu hỏi nào. Mỗi câu cần bắt đầu bằng "Question 1." — tải file đề mẫu chuẩn để xem cách soạn.')
  return parsed
}
