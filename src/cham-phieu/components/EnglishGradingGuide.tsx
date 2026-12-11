/**
 * LƯU Ý CÁCH CHẤM — dành cho giáo viên dùng "Phiếu Tiếng Anh (35 Trắc nghiệm + 12 Tự luận)".
 * Hiện ở trang tạo đợt chấm (khi chọn phiếu Tiếng Anh) và đầu trang đợt chấm Tiếng Anh.
 */
interface Props {
  /** mở sẵn (đợt chấm mới, chưa có phiếu nào) */
  open?: boolean
}

export default function EnglishGradingGuide({ open }: Props) {
  return (
    <details className="card eng-guide" open={open}>
      <summary>
        <b>📌 Lưu ý cách chấm — Phiếu Tiếng Anh (35 Trắc nghiệm + 12 Tự luận)</b>
        <span className="small muted"> · bấm để {open ? 'thu gọn' : 'xem'}</span>
      </summary>

      <div className="eng-guide-grid">
        <section>
          <h4>1. In phiếu &amp; dặn học sinh</h4>
          <ul>
            <li>Tải phiếu (PDF / Word) từ <b>đúng đợt chấm này</b>, in A4, chọn tỉ lệ <b>100% / Actual size</b> — không "Fit to page", không cắt lề.</li>
            <li>Không được mất hay che <b>4 ô vuông đen ở 4 góc</b> và <b>2 ô ở hai mép giấy</b> ngang Phần B — máy dùng để định vị.</li>
            <li>Học sinh ghi rồi <b>tô</b> Số báo danh (6 chữ số) và Mã đề (3 chữ số, VD 501).</li>
            <li>Phần A: tô kín <b>một</b> ô bằng bút chì 2B hoặc bút mực đen; sửa thì tẩy sạch.</li>
            <li>
              Phần B: viết <b>chữ in rõ ràng</b>, đúng ô / đúng dòng kẻ của câu; câu 36–39 chỉ viết <b>một từ</b>. Không viết vào cột "GV chấm".
            </li>
          </ul>
        </section>

        <section>
          <h4>2. Nhập đáp án</h4>
          <ul>
            <li>Phần A (câu 1–35): chọn A/B/C/D. Phần B (câu 36–47): gõ từ / câu đáp án.</li>
            <li>
              Câu có nhiều cách viết đúng: ngăn bằng dấu <b>|</b> — VD <i>happiness | happyness</i>; <i>If I were you, … | Were I you, …</i>
            </li>
            <li>
              Khi chấm máy, hệ thống bỏ qua chữ hoa/thường, dấu cách thừa, dấu chấm cuối câu, dấu nháy cong/thẳng và coi <i>don't = do not</i>,{' '}
              <i>can't = cannot</i>, <i>I'm = I am</i>… Không tự hiểu <i>'s</i>, <i>'d</i> (nhiều nghĩa) — cần thì ghi thêm đáp án.
            </li>
            <li>Mỗi mã đề một bộ đáp án; mã đề trên phiếu học sinh phải trùng mã đã nhập.</li>
          </ul>
        </section>

        <section>
          <h4>3. Chấm tay trên giấy (cột "GV chấm")</h4>
          <ul>
            <li>
              Mỗi câu đánh dấu <b>✓ vào đúng MỘT ô</b>: ô <b>Đ</b> = đúng (0,25 điểm), ô <b>S</b> = sai (0 điểm). Dấu ✗ hoặc tô kín cũng được — máy
              hiểu là cô <b>chọn ô đó</b> (đừng gạch ✗ vào ô Đ với ý "không đúng").
            </li>
            <li>Bút đỏ hay bút đen đều được; dấu nằm <b>trong lòng ô</b>, nét rõ (dấu quá nhỏ, quá nhạt có thể bị bỏ sót).</li>
            <li>Học sinh bỏ trống câu nào: đánh dấu ô <b>S</b>.</li>
            <li>
              Đánh nhầm: <b>không cần tẩy</b> — để nguyên, máy thấy dấu ở cả 2 ô sẽ tô vàng câu đó để cô chấm lại trên màn hình.
            </li>
            <li>Không ghi điểm / lời phê đè lên cột "GV chấm" và các ô vuông đen; ghi điểm tổng ở dòng cuối phiếu (máy không đọc dòng này).</li>
          </ul>
        </section>

        <section>
          <h4>4. Chụp / quét phiếu</h4>
          <ul>
            <li>Mỗi ảnh một phiếu, chụp thẳng, đủ sáng, thấy trọn tờ giấy (đủ 6 ô vuông đen), không bóng tay, không nhoè.</li>
            <li>Máy scan cho kết quả tốt nhất; chụp điện thoại thì đặt phiếu phẳng trên nền tối.</li>
            <li>Máy đọc Phần A, SBD, mã đề và cột "GV chấm" bằng xử lý ảnh; họ tên, mã phách (và chữ Phần B khi chấm máy) do AI đọc.</li>
          </ul>
        </section>

        <section>
          <h4>5. Chấm trên màn hình &amp; 2 chế độ chấm Phần B</h4>
          <ul>
            <li>
              Mỗi phiếu sau khi đọc có khung <b>"Chấm Phần B"</b>: ảnh cắt từng câu 36–47, bấm <b>Đ 0,25</b> hoặc <b>S 0</b>; ↺ để bỏ điểm vừa bấm.
            </li>
            <li>
              <b>Chấm tay</b> (mặc định): câu không có dấu ở cột "GV chấm" phải bấm chấm trên màn hình — còn câu chưa chấm thì{' '}
              <b>chưa lưu được</b>. Nút "Các câu chưa chấm → 0 điểm" dùng cho bài bỏ trống.
            </li>
            <li>
              <b>Chấm máy (AI)</b>: AI đọc chữ viết, so đáp án, đề xuất điểm; câu chữ mờ / khó đọc tô vàng. Chữ viết tay có thể bị đọc nhầm —{' '}
              <b>cô xem lại các câu máy chấm sai</b> (đối chiếu ảnh cắt) trước khi lưu.
            </li>
            <li>Ở cả hai chế độ, điểm cô chấm (dấu trên giấy hoặc bấm trên màn hình) <b>luôn được ưu tiên</b> hơn điểm máy.</li>
            <li>Đổi chế độ chấm bất cứ lúc nào ở đầu trang — các phiếu đã lưu được chấm lại ngay.</li>
          </ul>
        </section>

        <section>
          <h4>6. Điểm, phách &amp; kết quả</h4>
          <ul>
            <li>
              Phần A = số câu đúng × 0,2 (tối đa 7,0); Phần B = số câu đúng × 0,25 (tối đa 3,0); <b>Tổng = A + B (thang 10)</b>.
            </li>
            <li>
              Nhận diện bằng <b>mã phách</b>: ghi mã phách vào ô "Mã phách", che kín (dán giấy) ô Họ tên – Lớp trước khi giao chấm; số phách không bắt
              buộc.
            </li>
            <li>Nhận diện bằng <b>họ tên</b>: chọn lớp khi tạo đợt để máy khớp với danh sách lớp (SBD nên ghi theo STT trong danh sách).</li>
            <li>Xuất Excel có đủ đáp án từng câu, chữ Phần B và cột "Điểm GV" của từng câu tự luận.</li>
          </ul>
        </section>
      </div>
    </details>
  )
}
