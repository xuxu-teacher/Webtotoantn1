"""
Tạo file Word mẫu chuẩn cho phân hệ "Thi thử cho học sinh":
    python3 scripts/make_de_mau.py  ->  public/mau/De-mau-thi-thu.docx

Nội dung khớp bộ đọc đề src/thithu/docxParser.ts. Lưu ý khi sửa khung hướng dẫn đầu file:
KHÔNG dùng các cụm "phần 1/2/3", "PHẦN I…", "đúng sai", "trả lời ngắn" trong khung —
bộ đọc đề lấy chúng làm mốc tách phần thi.
"""
import io
import os

from docx import Document
from docx.enum.text import WD_ALIGN_PARAGRAPH
from docx.oxml import OxmlElement
from docx.oxml.ns import qn
from docx.shared import Cm, Pt, RGBColor
from PIL import Image, ImageDraw, ImageFont

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT = os.path.join(ROOT, 'public', 'mau', 'De-mau-thi-thu.docx')
FONT = 'Times New Roman'


def pyramid_png() -> bytes:
    """Hình chóp S.ABCD (đáy hình vuông, SA vuông góc với đáy) — ảnh minh hoạ cách chèn hình."""
    W, H = 520, 400
    im = Image.new('RGB', (W, H), 'white')
    d = ImageDraw.Draw(im)
    try:
        f = ImageFont.truetype('/usr/share/fonts/truetype/dejavu/DejaVuSerif-Italic.ttf', 24)
    except OSError:
        f = ImageFont.load_default()
    A, B, C, D, S = (110, 300), (230, 360), (430, 300), (310, 240), (110, 50)
    solid, dash = (0, 0, 0), (0, 0, 0)

    def dashed(p, q, n=18):
        for k in range(n):
            if k % 2 == 0:
                a = (p[0] + (q[0] - p[0]) * k / n, p[1] + (q[1] - p[1]) * k / n)
                b = (p[0] + (q[0] - p[0]) * (k + 1) / n, p[1] + (q[1] - p[1]) * (k + 1) / n)
                d.line([a, b], fill=dash, width=2)

    for p, q in [(A, B), (B, C), (S, A), (S, B), (S, C)]:
        d.line([p, q], fill=solid, width=3)
    for p, q in [(A, D), (D, C), (S, D)]:
        dashed(p, q)
    for name, (x, y), off in [('S', S, (-12, -34)), ('A', A, (-30, -8)), ('B', B, (-8, 6)), ('C', C, (10, -10)), ('D', D, (6, -32))]:
        d.text((x + off[0], y + off[1]), name, font=f, fill=solid)
    buf = io.BytesIO()
    im.save(buf, 'PNG')
    return buf.getvalue()


def set_cell_fill(cell, hex_color):
    tcPr = cell._tc.get_or_add_tcPr()
    shd = OxmlElement('w:shd')
    shd.set(qn('w:val'), 'clear')
    shd.set(qn('w:color'), 'auto')
    shd.set(qn('w:fill'), hex_color)
    tcPr.append(shd)


def para(doc_or_cell, text='', bold=False, underline=False, italic=False, size=12, color=None, align=None, after=2):
    p = doc_or_cell.add_paragraph()
    p.paragraph_format.space_after = Pt(after)
    p.paragraph_format.space_before = Pt(0)
    if align:
        p.alignment = align
    if text:
        add(p, text, bold=bold, underline=underline, italic=italic, size=size, color=color)
    return p


def add(p, text, bold=False, underline=False, italic=False, size=12, color=None):
    r = p.add_run(text)
    if bold:
        r.bold = True
    if italic:
        r.italic = True
    if underline:
        r.underline = True
    r.font.name = FONT
    r.font.size = Pt(size)
    r._element.rPr.rFonts.set(qn('w:eastAsia'), FONT)
    if color:
        r.font.color.rgb = RGBColor.from_string(color)
    return r


def main():
    doc = Document()
    sec = doc.sections[0]
    sec.page_width, sec.page_height = Cm(21), Cm(29.7)
    sec.left_margin = sec.right_margin = Cm(2)
    sec.top_margin = sec.bottom_margin = Cm(1.8)
    st = doc.styles['Normal']
    st.font.name = FONT
    st.font.size = Pt(12)
    st.element.rPr.rFonts.set(qn('w:eastAsia'), FONT)

    # ---------- KHUNG HƯỚNG DẪN (đứng trước tiêu đề đầu tiên nên web bỏ qua) ----------
    t = doc.add_table(rows=1, cols=1)
    t.style = 'Table Grid'
    cell = t.rows[0].cells[0]
    set_cell_fill(cell, 'E8F5EE')
    cell.paragraphs[0].text = ''
    add(cell.paragraphs[0], 'HƯỚNG DẪN SOẠN ĐỀ THEO FILE MẪU (khung này web tự bỏ qua, có thể xoá)', bold=True, color='0B3D2E')
    guide = [
        '1. Giữ nguyên 3 dòng tiêu đề in đậm bên dưới, mỗi tiêu đề một dòng riêng; không đổi chữ ở đầu dòng tiêu đề.',
        '2. Mỗi câu bắt đầu ở đầu dòng bằng "Câu 1." hoặc "Câu 1:"; đánh số lại từ 1 sau mỗi tiêu đề.',
        '3. Câu 4 phương án: viết cả 4 phương án trên MỘT dòng (cách nhau bằng phím Tab) hoặc MỖI phương án một dòng. '
        'Không viết 2 phương án trên một dòng.',
        '4. Đáp án câu 4 phương án — cách 1 (khuyên dùng): ngay dưới dòng "Lời giải" ghi một dòng "Chọn B". '
        'Cách 2: gạch chân (Ctrl+U) dòng của phương án đúng — chỉ dùng khi mỗi phương án nằm trên một dòng riêng.',
        '5. Câu có 4 ý a), b), c), d): mỗi ý một dòng; ý nào ĐÚNG thì gạch chân cả dòng ý đó, ý sai để bình thường.',
        '6. Câu điền đáp số: thêm một dòng "Đáp án: 0,4" (dùng dấu phẩy thập phân; nếu chấp nhận nhiều đáp số thì ngăn bằng dấu ;).',
        '7. Lời giải: dòng "Lời giải" đứng riêng một dòng, nội dung lời giải viết ở các dòng tiếp theo, trước câu kế tiếp.',
        '8. Công thức: gõ LaTeX giữa hai dấu $…$ (ví dụ $\\sqrt{2}$, $\\dfrac{1}{3}$) hoặc chèn bằng MathType. '
        'Không dùng công cụ Equation có sẵn của Word.',
        '9. Hình vẽ: chèn ảnh ở chế độ "In Line with Text", đặt trên dòng riêng ngay dưới đề bài (hoặc trong lời giải).',
        '10. Lưu file dạng .docx rồi bấm "Nhập đề từ Word" trên web; câu nào web chưa chắc đáp án sẽ có viền vàng để rà lại.',
    ]
    for g in guide:
        para(cell, g, size=11)
    para(doc, '', after=6)

    para(doc, 'SỞ GIÁO DỤC VÀ ĐÀO TẠO QUẢNG NGÃI', bold=True, align=WD_ALIGN_PARAGRAPH.CENTER, after=0)
    para(doc, 'TRƯỜNG THPT SỐ 1 TƯ NGHĨA', bold=True, align=WD_ALIGN_PARAGRAPH.CENTER, after=4)
    para(doc, 'ĐỀ THI THỬ – MÔN TOÁN (ĐỀ MẪU)', bold=True, size=13, align=WD_ALIGN_PARAGRAPH.CENTER, after=0)
    para(doc, 'Thời gian làm bài: 90 phút', italic=True, align=WD_ALIGN_PARAGRAPH.CENTER, after=8)

    # ---------- PHẦN I ----------
    p = para(doc, 'PHẦN I. ', bold=True, after=4)
    add(p, 'Câu trắc nghiệm nhiều phương án lựa chọn. Thí sinh trả lời từ câu 1 đến câu 4. Mỗi câu hỏi thí sinh chỉ chọn một phương án.')

    # Câu 1 — 4 phương án trên một dòng, đáp án bằng dòng "Chọn A"
    p = para(doc)
    add(p, 'Câu 1. ', bold=True)
    add(p, 'Tập xác định của hàm số $y=\\log_2(x-1)$ là')
    para(doc, 'A. $(1;+\\infty)$.\tB. $[1;+\\infty)$.\tC. $\\mathbb{R}$.\tD. $(0;+\\infty)$.')
    para(doc, 'Lời giải', bold=True)
    para(doc, 'Hàm số xác định khi $x-1>0\\Leftrightarrow x>1$. Tập xác định $D=(1;+\\infty)$.')
    para(doc, 'Chọn A')

    # Câu 2 — mỗi phương án một dòng, đáp án bằng GẠCH CHÂN
    p = para(doc)
    add(p, 'Câu 2. ', bold=True)
    add(p, 'Cho cấp số cộng $(u_n)$ có $u_1=2$ và công sai $d=3$. Giá trị của $u_5$ bằng')
    para(doc, 'A. $14$.', underline=True)
    para(doc, 'B. $17$.')
    para(doc, 'C. $11$.')
    para(doc, 'D. $162$.')
    para(doc, 'Lời giải', bold=True)
    para(doc, 'Ta có $u_5=u_1+4d=2+4\\cdot 3=14$.')

    # Câu 3 — có hình vẽ
    p = para(doc)
    add(p, 'Câu 3. ', bold=True)
    add(p, 'Cho hình chóp $S.ABCD$ có đáy là hình vuông cạnh $a$, $SA\\perp (ABCD)$ và $SA=a\\sqrt{2}$ (hình vẽ bên dưới). '
           'Thể tích của khối chóp $S.ABCD$ bằng')
    pic = para(doc, align=WD_ALIGN_PARAGRAPH.CENTER)
    pic.add_run().add_picture(io.BytesIO(pyramid_png()), width=Cm(6))
    para(doc, 'A. $\\dfrac{a^3\\sqrt{2}}{3}$.\tB. $a^3\\sqrt{2}$.\tC. $\\dfrac{a^3\\sqrt{2}}{6}$.\tD. $\\dfrac{a^3\\sqrt{2}}{2}$.')
    para(doc, 'Lời giải', bold=True)
    para(doc, 'Ta có $V=\\dfrac{1}{3}\\cdot SA\\cdot S_{ABCD}=\\dfrac{1}{3}\\cdot a\\sqrt{2}\\cdot a^2=\\dfrac{a^3\\sqrt{2}}{3}$.')
    para(doc, 'Chọn A')

    # Câu 4
    p = para(doc)
    add(p, 'Câu 4. ', bold=True)
    add(p, 'Gieo một con xúc xắc cân đối và đồng chất một lần. Xác suất để mặt xuất hiện có số chấm chia hết cho $3$ là')
    para(doc, 'A. $\\dfrac{1}{6}$.\tB. $\\dfrac{1}{3}$.\tC. $\\dfrac{1}{2}$.\tD. $\\dfrac{2}{3}$.')
    para(doc, 'Lời giải', bold=True)
    para(doc, 'Các mặt có số chấm chia hết cho $3$ là mặt $3$ chấm và mặt $6$ chấm. Xác suất cần tìm là $P=\\dfrac{2}{6}=\\dfrac{1}{3}$.')
    para(doc, 'Chọn B')

    # ---------- PHẦN II ----------
    p = para(doc, 'PHẦN II. ', bold=True, after=4)
    add(p, 'Câu trắc nghiệm đúng sai. Thí sinh trả lời từ câu 1 đến câu 2. Trong mỗi ý a), b), c), d) ở mỗi câu, thí sinh chọn đúng hoặc sai.')

    p = para(doc)
    add(p, 'Câu 1. ', bold=True)
    add(p, 'Cho hàm số $f(x)=x^3-3x+1$.')
    para(doc, "a) Đạo hàm của hàm số là $f'(x)=3x^2-3$.", underline=True)
    para(doc, 'b) Hàm số đồng biến trên khoảng $(-1;1)$.')
    para(doc, 'c) Hàm số đạt cực tiểu tại $x=1$.', underline=True)
    para(doc, 'd) Giá trị lớn nhất của hàm số trên đoạn $[0;2]$ bằng $1$.')
    para(doc, 'Lời giải', bold=True)
    para(doc, "a) Đúng: $f'(x)=3x^2-3$.")
    para(doc, "b) Sai: với $x\\in(-1;1)$ thì $f'(x)=3(x^2-1)<0$ nên hàm số nghịch biến trên $(-1;1)$.")
    para(doc, "c) Đúng: $f'(x)$ đổi dấu từ âm sang dương khi $x$ đi qua $1$.")
    para(doc, 'd) Sai: $f(0)=1$, $f(1)=-1$, $f(2)=3$ nên giá trị lớn nhất trên $[0;2]$ bằng $3$.')

    p = para(doc)
    add(p, 'Câu 2. ', bold=True)
    add(p, 'Trong không gian $Oxyz$, cho điểm $A(1;2;-1)$ và mặt phẳng $(P):2x-y+2z+5=0$.')
    para(doc, 'a) Mặt phẳng $(P)$ có một vectơ pháp tuyến là $\\vec{n}=(2;-1;2)$.', underline=True)
    para(doc, 'b) Khoảng cách từ điểm $A$ đến mặt phẳng $(P)$ bằng $1$.', underline=True)
    para(doc, 'c) Điểm $A$ thuộc mặt phẳng $(P)$.')
    para(doc, 'd) Mặt phẳng đi qua $A$ và song song với $(P)$ có phương trình $2x-y+2z+2=0$.', underline=True)
    para(doc, 'Lời giải', bold=True)
    para(doc, 'a) Đúng.')
    para(doc, 'b) Đúng: $d(A,(P))=\\dfrac{|2\\cdot 1-2+2\\cdot(-1)+5|}{\\sqrt{2^2+(-1)^2+2^2}}=\\dfrac{3}{3}=1$.')
    para(doc, 'c) Sai: $2\\cdot 1-2+2\\cdot(-1)+5=3\\ne 0$.')
    para(doc, 'd) Đúng: mặt phẳng cần tìm có dạng $2x-y+2z+m=0$ ($m\\ne 5$), đi qua $A$ nên $m=2$.')

    # ---------- PHẦN III ----------
    p = para(doc, 'PHẦN III. ', bold=True, after=4)
    add(p, 'Câu trắc nghiệm trả lời ngắn. Thí sinh trả lời từ câu 1 đến câu 2.')

    p = para(doc)
    add(p, 'Câu 1. ', bold=True)
    add(p, 'Có bao nhiêu cách xếp $5$ bạn học sinh thành một hàng dọc?')
    para(doc, 'Đáp án: 120', bold=True)
    para(doc, 'Lời giải', bold=True)
    para(doc, 'Mỗi cách xếp là một hoán vị của $5$ phần tử nên có $5!=120$ cách.')

    p = para(doc)
    add(p, 'Câu 2. ', bold=True)
    add(p, 'Một hộp có $3$ viên bi đỏ và $2$ viên bi xanh. Lấy ngẫu nhiên đồng thời $2$ viên bi. '
           'Tính xác suất để lấy được $2$ viên bi cùng màu (viết kết quả dưới dạng số thập phân).')
    para(doc, 'Đáp án: 0,4', bold=True)
    para(doc, 'Lời giải', bold=True)
    para(doc, 'Số cách lấy $2$ viên bi là $C_5^2=10$. Số cách lấy $2$ viên cùng màu là $C_3^2+C_2^2=4$. '
              'Xác suất cần tìm là $\\dfrac{4}{10}=0,4$.')

    os.makedirs(os.path.dirname(OUT), exist_ok=True)
    doc.save(OUT)
    print('Đã tạo', OUT)


if __name__ == '__main__':
    main()
