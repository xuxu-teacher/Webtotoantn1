"""
Tạo file Word mẫu chuẩn cho phân hệ "Thi thử Tiếng Anh":
    python3 scripts/make_de_mau_tieng_anh.py  ->  public/mau/De_mau_Tieng_Anh_chuan.docx

Nội dung khớp bộ đọc đề src/thithu-anh/parser.ts. Phần hướng dẫn nằm TRÊN dòng "=== BẮT ĐẦU ĐỀ THI ===";
bộ đọc đề bỏ qua mọi thứ phía trên dòng đó (giáo viên có thể xoá hoặc để nguyên).
Trong ví dụ dùng ký hiệu <u>…</u> <b>…</b> <i>…</i> <red>…</red> để TẠO định dạng thật của Word.
"""
import os
import re

from docx import Document
from docx.enum.text import WD_ALIGN_PARAGRAPH
from docx.oxml import OxmlElement
from docx.oxml.ns import qn
from docx.shared import Cm, Pt, RGBColor

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT = os.path.join(ROOT, 'public', 'mau', 'De_mau_Tieng_Anh_chuan.docx')
FONT = 'Times New Roman'

doc = Document()
sec = doc.sections[0]
sec.left_margin = sec.right_margin = Cm(2)
sec.top_margin = sec.bottom_margin = Cm(1.8)
st = doc.styles['Normal']
st.font.name = FONT
st.font.size = Pt(12)
st.element.rPr.rFonts.set(qn('w:eastAsia'), FONT)
st.paragraph_format.space_after = Pt(3)

TAG = re.compile(r'<(/?)(u|b|i|red)>')


def add_runs(p, text, base_bold=False, base_italic=False, size=None):
    state = {'u': False, 'b': base_bold, 'i': base_italic, 'red': False}
    pos = 0
    for m in TAG.finditer(text):
        if m.start() > pos:
            _run(p, text[pos:m.start()], state, size)
        state[m.group(2)] = m.group(1) == ''
        pos = m.end()
    if pos < len(text):
        _run(p, text[pos:], state, size)


def _run(p, t, state, size):
    r = p.add_run(t)
    r.font.name = FONT
    r._element.rPr.rFonts.set(qn('w:eastAsia'), FONT)
    r.bold = state['b'] or None
    r.italic = state['i'] or None
    r.underline = state['u'] or None
    if state['red']:
        r.font.color.rgb = RGBColor(0xFF, 0x00, 0x00)
    if size:
        r.font.size = Pt(size)


def P(text='', bold=False, italic=False, align=None, size=None, indent=None, shade=None):
    p = doc.add_paragraph()
    if align == 'c':
        p.alignment = WD_ALIGN_PARAGRAPH.CENTER
    if indent:
        p.paragraph_format.left_indent = Cm(indent)
    if shade:
        pPr = p._p.get_or_add_pPr()
        shd = OxmlElement('w:shd')
        shd.set(qn('w:val'), 'clear')
        shd.set(qn('w:color'), 'auto')
        shd.set(qn('w:fill'), shade)
        pPr.append(shd)
    add_runs(p, text, bold, italic, size)
    return p


def H(text):
    P(text, bold=True, size=13, shade='E8F0FE')


def table(rows, widths=None):
    t = doc.add_table(rows=len(rows), cols=len(rows[0]))
    t.style = 'Table Grid'
    for i, row in enumerate(rows):
        for j, val in enumerate(row):
            c = t.cell(i, j)
            c.text = ''
            add_runs(c.paragraphs[0], str(val), base_bold=(i == 0 and not str(val).isdigit() and False))
    return t


# ============================== PHẦN HƯỚNG DẪN ==============================
P('FILE ĐỀ MẪU CHUẨN — THI THỬ TIẾNG ANH TRỰC TUYẾN', bold=True, align='c', size=15)
P('Soạn đề đúng theo mẫu này thì hệ thống nhận diện chính xác. Phần hướng dẫn này nằm TRÊN dòng "=== BẮT ĐẦU ĐỀ THI ===" nên hệ thống tự bỏ qua (có thể xoá).', italic=True, align='c')

H('1. Khung đề')
P('• Đầu đề (mỗi mục một dòng): Sở GD&ĐT, Tên trường, Tên kỳ thi, Năm học, Môn, Thời gian làm bài, Mã đề.')
P('• Mở từng phần bằng dòng "PART A: MULTIPLE CHOICE QUESTIONS (7 pts)" và "PART B: WRITTEN TASK (3 pts)". Điểm mỗi câu = điểm phần ÷ số câu (mặc định Phần A 7 điểm, Phần B 3 điểm; chỉnh lại được sau khi tải lên).')
P('• Mỗi nhóm bài bắt đầu bằng 1 dòng LỜI DẪN (Mark the letter… / Read the following… / Give the correct form… / Rewrite each…). Hệ thống tự nhận dạng bài từ lời dẫn; muốn chắc chắn, gõ thêm thẻ ở đầu dòng lời dẫn: [PRON] [STRESS] [GV] [ARRANGE] [CLOZE] [READING] [WORDFORM] [REWRITE].')
P('• Mỗi câu bắt đầu bằng "Question N." (N là số câu, liên tục từ 1). Phương án viết A. B. C. D. — cùng một dòng hoặc mỗi phương án một dòng đều được.')

H('2. Định dạng được giữ nguyên')
P('• GẠCH CHÂN (Ctrl+U) → giữ nguyên, bắt buộc dùng cho câu Phát âm: ví dụ <u>ch</u>emistry. Gạch chân cũng giữ khi dùng trong đoạn văn / câu hỏi (VD từ cần hỏi đồng nghĩa).')
P('• IN ĐẬM (Ctrl+B), IN NGHIÊNG (Ctrl+I) → giữ nguyên.')
P('• KHÔNG gạch chân cả phương án để đánh dấu đáp án — vì gạch chân đã dành cho câu Phát âm. Cách đánh dấu đáp án: xem mục 4.')

H('3. Cách soạn từng dạng bài (xem ví dụ ngay bên dưới)')
P('• Pronunciation / Stress / Grammar & Vocabulary: lời dẫn → các "Question N." với 4 phương án.')
P('• Arrangement: dưới "Question N." viết từng dòng a. b. c. d. e. (có thể có lời mở đầu "Dear Editor," trước dòng a. và lời kết "Yours faithfully." sau dòng cuối), rồi 4 phương án A–D.')
P('• Cloze test: sau lời dẫn là ĐOẠN VĂN (có thể có dòng tiêu đề in đậm), chỗ trống ghi "(18) ______". Sau đoạn văn là các "Question 18." … có phương án từ hoặc cụm từ/mệnh đề.')
P('• Reading: sau lời dẫn là ĐOẠN VĂN; dòng nguồn in nghiêng bắt đầu bằng "Adapted from…" đặt cuối đoạn; sau đó là các câu hỏi (tiêu đề, CLOSEST/OPPOSITE, quy chiếu, suy luận…).')
P('• Word Form: câu có chỗ trống ______ và từ gợi ý IN HOA trong ngoặc, VD (PROTECTION).')
P('• Sentence Rewriting: dòng 1 là câu gốc (yêu cầu viết trong ngoặc, in nghiêng, nếu có); dòng 2 bắt đầu bằng mũi tên "→", tiếp theo là phần gợi ý mở đầu (nếu có) rồi chỗ trống ______ và dấu câu cuối (. hoặc ?). Học sinh chỉ điền phần còn lại.')

H('4. Đáp án (đặt ở cuối file, sau dòng THE END)')
P('• Phần A: bảng đáp án (hàng số câu / hàng đáp án) hoặc từng dòng "Answer 1: A". Có thể thay bằng cách tô ĐỎ chữ cái đáp án đúng (A. B. C. D.) ngay trong đề, VD: <red>B.</red> — hoặc gạch chân CHÍNH chữ cái "B." (không gạch cả phương án).')
P('• Phần B: mỗi câu một dòng "Answer N: …". Có nhiều cách viết đúng thì ngăn cách bằng dấu |, VD:')
P('Answer 40: be collected by the students tomorrow | be collected tomorrow by the students', indent=1)
P('• Phần B: ghi đáp án CHỈ PHẦN HỌC SINH ĐIỀN (sau gợi ý →). Hệ thống chấm không phân biệt hoa/thường, bỏ qua khoảng trắng thừa và dấu câu cuối, coi don\'t = do not, can\'t = cannot, he\'s = he is / he has…; câu viết gần đúng sẽ được gắn cờ "Cần giáo viên xem lại".')
P('• Giải thích (không bắt buộc): "Explanation N: …" — hiển thị cho học sinh sau khi nộp nếu bạn bật xem đáp án.')

P('')
P('=== BẮT ĐẦU ĐỀ THI (xoá phần hướng dẫn phía trên nếu muốn) ===', bold=True, align='c', shade='FFF2CC')

# ============================== ĐỀ MẪU ==============================
P('SỞ GD VÀ ĐT TỈNH ABC', bold=False)
P('TRƯỜNG THPT NGUYỄN VĂN A', bold=True)
P('KIỂM TRA GIỮA HỌC KÌ 1', bold=True, align='c')
P('NĂM HỌC 2026 - 2027', bold=True, align='c')
P('MÔN: TIẾNG ANH', bold=True, align='c')
P('<i>Thời gian làm bài: 60 phút</i>', align='c')
P('Mã đề 501', bold=True)
P('')

P('PART A: MULTIPLE CHOICE QUESTIONS (7 pts)', bold=True)

P('Mark the letter A, B, C or D on your answer sheet to indicate the word whose underlined part differs from that of the other three in pronunciation in each of the following questions.', bold=True)
P('Question 1. A. <u>ch</u>emistry    B. <u>ch</u>arity    C. <u>ch</u>ore    D. <u>ch</u>ildren')
P('Question 2. A. m<u>a</u>nner    B. v<u>a</u>lue    C. t<u>a</u>lent    D. dam<u>a</u>ge')

P('Mark the letter A, B, C or D on your answer sheet to indicate the word that differs from the other three in the position of stress in each of the following questions.', bold=True)
P('Question 3. A. litter    B. laundry    C. delay    D. manner')
P('Question 4. A. encourage    B. organic    C. appliance    D. energy')

P('Mark the letter A, B, C, or D on your answer sheet to indicate the correct answer to each of the following questions.', bold=True)
P('Question 5. You can join the school choir, _______ you can take guitar lessons at the weekend.')
P('A. for    B. so    C. but    D. or')
P('Question 6. Small changes in your daily habits can help reduce the _______ you produce.')
P('A. footsteps')
P('B. trouble')
P('C. carbon footprint')
P('D. issues')

P('Mark the letter A, B, C or D on your answer sheet to indicate the best arrangement of utterances or sentences to make a meaningful exchange or text in each of the following questions from 7 to 8.', bold=True)
P('Question 7.')
P('a. Minh: That sounds fair! Anyway, I have to go now. See you later.')
P('b. Minh: What housework do you and your sister do at home?')
P('c. Nam: My sister does the laundry. I do the washing-up and put out the rubbish.')
P('A. a – b – c    B. b – a – c    C. b – c – a    D. a – c – b')
P('Question 8.')
P('Dear Editor,')
P('a. First of all, the show gave young, unknown artists a wonderful platform to shine.')
P('b. I am writing to express my thoughts about the music show "Vietnam Idol".')
P('c. Overall, it was an entertaining and meaningful show for music lovers.')
P('Yours faithfully.')
P('A. a – b – c    B. b – a – c    C. c – a – b    D. b – c – a')

P('Read the following passage and mark the letter A, B, C, or D on your answer sheet to indicate the correct option that best fits each of the numbered blanks from 9 to 12.', bold=True)
P('<b>Benefits of doing housework</b>')
P('Children can learn a lot from doing household chores. Doing chores helps children learn (9) _________. They learn skills that they can use in adult life, like preparing meals and cleaning. (10) _________ chores also gives children experience of relationship skills. When children help out, chores get done more quickly and parents have less to do. This frees up time for the family to do fun things together.')
P('(11) _________, it helps them feel competent and responsible. Even if they don\'t enjoy the chore, they get the feeling of satisfaction (12) _________ comes with finishing a task.')
P('Question 9.')
P('A. how to care for themselves and their home')
P('B. how they can depend on others for daily tasks')
P('C. what they can do to entertain themselves')
P('D. how they can avoid doing things for themselves')
P('Question 10. A. Being involved in    B. Being worried about    C. Being tired of    D. Being scared of')
P('Question 11.')
P('A. Although children dislike spending time at home')
P('B. When children avoid helping their families')
P('C. Because parents do most household chores')
P('D. When children contribute to family life')
P('Question 12. A. that    B. who    C. when    D. where')

P('Read the following passage and mark the letter A, B, C, or D on your answer sheet to indicate the correct answer to each of the questions from 13 to 16.', bold=True)
P('It is commonly believed that music feeds the soul because it <b><u>soothes</u></b> your soul and relaxes your mind. Music has always been the best source for expressing your feelings and emotions. Among all the popular genres, pop music has become the most popular one since it was first introduced.')
P('Pop consists of simple patterns and rhythms. It is proved that the human brain likes patterns, and easy and simple patterns are easy to pick, which is why our brain likes <b><u>them</u></b> more. Rhythms make us sing along and dance with the lyrics and beats of the music.')
P('<i>Adapted from https://musicforproductions.com</i>')
P('Question 13. Which of the following can be the best title for the passage?')
P('A. The Origins of Pop Music')
P('B. The Benefits of Loud Music')
P('C. The Impact of Pop Music on the Brain')
P('D. The Reasons for the Popularity of Pop Music')
P('Question 14. The word “<b><u>soothes</u></b>” in paragraph 1 is CLOSEST in meaning to ________.')
P('A. excites    B. harms    C. calms    D. hurts')
P('Question 15. The word “<b><u>them</u></b>” in paragraph 2 refers to ________.')
P('A. genres    B. patterns    C. lyrics    D. rhythms')
P('Question 16. Which of the following can be inferred about pop music?')
P('A. Pop music is the only genre that affects emotions.')
P('B. Pop music has a complex structure.')
P('C. Pop music has gained popularity partly due to its simplicity.')
P('D. Pop music is the oldest genre of music.')

P('')
P('PART B: WRITTEN TASK (3 pts)', bold=True)
P('Give the correct form of the words in brackets to complete the following sentences. (1 pt)', bold=True)
P('Question 17. We must take action immediately to _____ our local rivers from industrial waste. <b>(PROTECTION)</b>')
P('Question 18. The audience applauded ______ after the band finished their last song. <b>(ENTHUSIASTIC)</b>')

P('Rewrite each of the following sentences so that its meaning stays the same as the one before it. (2 pts)', bold=True)
P('Question 19. The students will collect old paper and plastic bottles tomorrow. <i>(Change into the passive voice)</i>')
P('→ Old paper and plastic bottles _____________________________________________________.')
P('Question 20. The family wanted to reduce their electricity bills. They turned off unnecessary lights. <i>(Combine this pair of sentences, using “<b>so</b>”)</i>')
P('→ _____________________________________________________________________.')
P('Question 21. Why don\'t we turn off all electrical appliances before leaving the room?')
P('→ How about  ___________________________________________________________________?')

P('------ THE END ------', bold=True, italic=True, align='c')
P('')

# ============================== ĐÁP ÁN ==============================
P('ANSWER KEY', bold=True, align='c', size=13)
P('Phần A (bảng 2 hàng: số câu / đáp án — viết hoa A, B, C hoặc D):', italic=True)
nums = list(range(1, 17))
ans = ['A', 'B', 'D', 'C', 'C', 'C', 'C', 'B', 'A', 'A', 'D', 'A', 'D', 'C', 'B', 'C']
for k in range(0, 16, 8):
    t = doc.add_table(rows=2, cols=8)
    t.style = 'Table Grid'
    for j in range(8):
        t.cell(0, j).text = str(nums[k + j])
        t.cell(1, j).text = ans[k + j]
P('')
P('Phần B (mỗi câu một dòng; nhiều đáp án đúng ngăn cách bằng |):', italic=True)
P('Answer 17: protect')
P('Answer 18: enthusiastically')
P('Answer 19: will be collected by the students tomorrow | will be collected tomorrow by the students')
P('Answer 20: The family wanted to reduce their electricity bills, so they turned off unnecessary lights.')
P('Answer 21: turning off all electrical appliances before leaving the room')
P('Explanation 19: Câu bị động thì tương lai đơn: will + be + V3/ed.')

os.makedirs(os.path.dirname(OUT), exist_ok=True)
doc.save(OUT)
print('OK', OUT)
