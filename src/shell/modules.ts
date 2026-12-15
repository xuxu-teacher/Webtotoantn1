/**
 * Danh mục phân hệ trên Bảng điều khiển + tìm kiếm tiếng Việt không dấu.
 * Thêm phân hệ mới: chỉ cần thêm 1 phần tử vào MODULES.
 */

export type ModuleStatus = 'ready' | 'soon'

export interface AppModule {
  id: string
  title: string
  desc: string
  /** đường dẫn trong web (route); kết thúc bằng "/" = ứng dụng riêng, mở cả trang */
  path: string
  group: 'soan-giang' | 'kiem-tra' | 'tien-ich' | 'quan-tri'
  /** biểu tượng: tên trong ICONS (src/shell/icons.tsx) */
  icon: string
  status: ModuleStatus
  /** nhãn đợt phát triển khi status = 'soon' */
  phase?: string
  /** từ khoá tìm kiếm thêm (viết có dấu hay không dấu đều được) */
  keywords: string[]
  adminOnly?: boolean
}

export const GROUPS: { id: AppModule['group']; title: string }[] = [
  { id: 'soan-giang', title: 'Soạn giảng' },
  { id: 'kiem-tra', title: 'Kiểm tra – đánh giá' },
  { id: 'tien-ich', title: 'Tiện ích dạy học' },
  { id: 'quan-tri', title: 'Quản trị' },
]

export const MODULES: AppModule[] = [
  {
    id: 'khbd',
    title: 'Soạn KHBD – Năng lực số, An toàn mạng, AI',
    desc: 'Một quy trình: tải giáo án Word → AI tích hợp NLS – AI – ATM – PPCT, rà soát theo SGK (mọi môn), tự sửa lỗi → xuất Word giữ nguyên định dạng.',
    path: '/khbd',
    group: 'soan-giang',
    icon: 'doc',
    status: 'ready',
    keywords: ['khbd', 'kế hoạch bài dạy', 'giáo án', 'năng lực số', 'nls', 'an toàn mạng', 'atm', 'trí tuệ nhân tạo', 'ai', 'rà soát', 'word', 'ppct', 'sgk', 'môn khác'],
  },
  {
    id: 'khbd-hoa-nhap',
    title: 'KHBD – Giáo dục hòa nhập',
    desc: 'Bổ sung điều chỉnh cho học sinh khuyết tật: thêm cột song song hoặc mục riêng cuối giáo án.',
    path: '/khbd?phan=2',
    group: 'soan-giang',
    icon: 'heart',
    status: 'ready',
    keywords: ['khbd', 'hòa nhập', 'hoà nhập', 'khuyết tật', 'hskt', 'giáo án', 'cột'],
  },
  {
    id: 'cham-phieu',
    title: 'Chấm phiếu trả lời',
    desc: 'Chấm phiếu tô ô từ ảnh, PDF hoặc camera; khớp họ tên theo lớp, tô vàng ô nghi ngờ để cô quyết.',
    path: '/cham-phieu',
    group: 'kiem-tra',
    icon: 'scan',
    status: 'ready',
    keywords: ['chấm phiếu', 'chấm bài', 'omr', 'quét', 'trắc nghiệm', 'camera', 'đáp án', 'điểm'],
  },
  {
    id: 'tao-phieu',
    title: 'Tạo phiếu tô OMR',
    desc: 'Phiếu Phần I khung chuẩn 40 câu, chọn số câu chấm tuỳ đề; tải PDF, Word (.docx) hoặc in trực tiếp.',
    path: '/cham-phieu#tao-dot',
    group: 'kiem-tra',
    icon: 'sheet',
    status: 'ready',
    keywords: ['tạo phiếu', 'phiếu tô', 'in phiếu', 'omr', 'word', 'docx', 'pdf', '40 câu'],
  },
  {
    id: 'lop',
    title: 'Lớp & học sinh',
    desc: 'Danh sách lớp để máy tự khớp họ tên khi chấm, xuất bảng điểm Excel.',
    path: '/cham-phieu/lop',
    group: 'kiem-tra',
    icon: 'users',
    status: 'ready',
    keywords: ['lớp', 'học sinh', 'danh sách', 'sĩ số', 'excel'],
  },
  {
    id: 'thi-thu',
    title: 'Thi thử trực tuyến đa môn',
    desc: 'Đề theo cấu trúc mới (nhiều lựa chọn, Đúng/Sai, trả lời ngắn), mã phòng thi, thống kê từng câu.',
    path: '/thi-thu',
    group: 'kiem-tra',
    icon: 'clock',
    status: 'ready',
    keywords: ['thi thử', 'thi online', 'luyện thi', 'phòng thi', 'đề thi', 'thithu', 'xuxu', 'đa môn'],
  },
  {
    id: 'thi-anh',
    title: 'Thi thử Tiếng Anh trực tuyến',
    desc: 'Đề chuẩn THPT (trắc nghiệm + tự luận): tải đề Word, xem trước, link/QR làm bài, chấm tự động và phúc khảo.',
    path: '/thi-anh',
    group: 'kiem-tra',
    icon: 'clock',
    status: 'ready',
    keywords: ['tiếng anh', 'english', 'thi thử', 'thi online', 'đề thi', 'viết lại câu', 'chia dạng từ', 'đọc hiểu'],
  },
  {
    id: 'bang-giang',
    title: 'Bảng viết đa năng',
    desc: 'Sổ tay viết tay (trước là NoteRenderer): nét mượt, 5 nấc độ dày, hình học, đồ thị, máy tính bố cục fx-580VN X.',
    path: '/bang-giang/',
    group: 'tien-ich',
    icon: 'pen',
    status: 'ready',
    keywords: ['noterenderer', 'note renderer', 'bảng viết', 'đa năng', 'bảng giảng', 'bảng giảng toán', 'sổ tay', 'viết tay', 'bảng', 'casio', '580', 'máy tính', 'bút'],
  },
  {
    id: 'quan-tri',
    title: 'Duyệt giáo viên',
    desc: 'Duyệt tài khoản giáo viên mới đăng ký, cấp quyền quản trị.',
    path: '/cham-phieu/quan-tri',
    group: 'quan-tri',
    icon: 'key',
    status: 'ready',
    keywords: ['duyệt', 'quản trị', 'admin', 'tài khoản', 'giáo viên'],
    adminOnly: true,
  },
]

/** Bỏ dấu tiếng Việt, đ -> d, chữ thường, gộp khoảng trắng */
export function fold(s: string): string {
  return (s || '')
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/đ/g, 'd')
    .replace(/Đ/g, 'D')
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .trim()
}

/** Chữ cái đầu mỗi từ (VD "kế hoạch bài dạy" -> "khbd") */
function initials(s: string): string {
  return fold(s)
    .split(/[^a-z0-9]+/)
    .filter(Boolean)
    .map((w) => w[0])
    .join('')
}

/**
 * Lọc phân hệ theo chuỗi gõ (có dấu / không dấu đều được).
 * Mỗi từ gõ phải xuất hiện trong tên, mô tả, từ khoá hoặc chữ viết tắt.
 */
export function searchModules(list: AppModule[], query: string): AppModule[] {
  const q = fold(query)
  if (!q) return list
  const terms = q.split(' ')
  const scored = list
    .map((m) => {
      const title = fold(m.title)
      const hay = [title, fold(m.desc), ...m.keywords.map(fold), initials(m.title), ...m.keywords.map(initials)].join(' | ')
      const hayNoSpace = hay.replace(/ /g, '')
      let score = 0
      for (const t of terms) {
        if (title.includes(t)) score += 3
        else if (hay.includes(t)) score += 2
        else if (hayNoSpace.includes(t)) score += 1
        else return { m, score: -1 }
      }
      // cả cụm gõ liền (VD "cham phieu") khớp nguyên cụm trong tên -> ưu tiên
      if (title.includes(q)) score += 5
      return { m, score }
    })
    .filter((x) => x.score >= 0)
  scored.sort((a, b) => b.score - a.score)
  return scored.map((x) => x.m)
}
