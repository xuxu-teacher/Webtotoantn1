# Toán 12 KNTT – HĐ thực hành trải nghiệm: Khảo sát và vẽ đồ thị hàm số với phần mềm GeoGebra
Nguồn: SGK Toán 12 tập 1, tr. 87–91 (PDF trang 88–92). Văn bản OCR: công thức có thể lỗi ký hiệu → khi trích công thức/số liệu quan trọng, xem ảnh trang PDF tương ứng.


<!-- tr.87 -->
HOẠT ĐỘNG
THỰC HÀNH TRẢI NGHIỆM

KHẢO SÁT VÀ VẼ ĐỒ THỊ HÀM SỐ
VỚI PHẦN MÊM GEOGEBRA

MỤC TIÊU
Sử dụng phần mềm GeoGebra để khảo sát và vẽ đồ thị hàm số, đặc biệt đối với những hàm số
phức tạp.

Khởi động phần mềm GeoGebra l@I chọn Complex Adaptive System (CAS) để thực hiện
tính toán đạo hàm, tìm cực trị, tìm giá trị lớn nhất (GTLN), giá trị nhỏ nhất (GTNN) của hàm
số và tìm các đường tiệm cận của đồ thị hàm số; chọn Graphics 2 đề vẽ đồ thị của hàm số.

1. TÍNH ĐẠO HÀM CỦA HÀM SỐ

a} Tính đạo hàm của hàm số trên một khoảng

Đề tính đạo hàm của hàm số trên một khoảng, ta dùng lệnh Derivative(<hàm số>), kết quả
sẽ được hiển thị ngay bên dưới.

1 Derivative(x"—4xÌ+2x—3)
¬ 5x—12x?+2
b} Tính đạo hàm của hàm số tại một điểm

Trước tiên, ta dùng lệnh Derivative(<hàm số>) đề tính đạo hàm của hàm số trên tập xác định
của hàm số đó.

Nhắn nút ở đầu lệnh Ì__ Í, lúc này tên của hàm số được phằn mềm đặt tự động. Sau đó, để
tính đạo hàm của hàm số tại một điểm xác định, ta thay giá trị của biến vào hàm đạo hàm
của hàm số đó, kết quả sẽ được hiển thị ngay bên dưới.

+ f(x):= Derivative(x” — 4xỶ+2x— 3)
© — f(x) := 5xỶ— 12x?+2
2 (2)
—¬ 34

<!-- tr.88 -->
c} Tính đạo hàm cấp cao của hàm số

Để tính đạo hàm cắp n của hàm số trên một khoảng xác định, ta dùng lệnh Derivative
(<hàm số>, <số cấp>), kết quả sẽ được hiển thị ngay bên dưới.

4

Derivative(x” — 4 xỶ + 2 x — 3, 3)

—¬ 60x? — 24

Cho hàm số y = f(x) có đạo hàm cấp n - 1, kí hiệu
là ƒ“?{x)(n Ñ,n >1). Nếu f“ ?(x) có đạo hàm
thì đạo hàm của nó được gọi là đạo hàm cấp n của
f(x). kí hiệu là ft”)(x).

f\(x)= (ft° 9(x)}.

2. TÌM CỰC TRỊ, GIÁ TRỊ LỚN NHẤT, GIÁ TRỊ NHỎ NHẤT (NẾU Có]

CỦA HÀM SỐ
a] Tìm cực trị của hàm số

Để tìm cực trị của hàm số, ta dùng lệnh Extremum(<hàm số>), kết quả sẽ được hiển thị ngay
bên dưới, dưới dạng toạ độ các điểm cực trị của đồ thị hàm só.

1 Extremum(2 xỶ+ 3x — 36 x — 10)
— {(—3,71).(2,—54)}

Ngoài ra ta có thể dùng lệnh Extremum(<hàm số>, <giá trị của a>, <giá trị của b>) để tìm

cực trị của hàm só đã cho trên đoạn [a; b]Ị.

1. Extremum(x + 2 x2 - 3,—5,7)
Mu (0. =3)

+ Extremum(xỶ“+2x?— 3,—5,0)
_ Œ› ?)

Kết quả bên có nghĩa: hàm số
đã cho không có cực trị nào trên
khoảng (-5; 0).

Chú ý. Ta có thể quan sát kênh hình để có hình ảnh trực quan bằng cách chọn

View —› Graphics 2.

Để xác định cực trị là cực đại hay cực tiểu, ta có thể dùng đồ thị hàm số đề kết luận điểm cực

trị là điểm cực đại hay điểm cực tiểu.

b} Tìm giá trị lớn nhất, giá trị nhỏ nhất [nếu có) của hàm số [trên khoảng, đoạn,

tập xác định)

Để tìm giá trị lớn nhất của hàm số trên một đoạn [a,b] cho trước, ta dùng lệnh
Max(<hàm số>, <a>, <b>); kết quả trả về sẽ là toạ độ của một điểm, tung độ của điểm đó

chính là giá trị lớn nhát cần tìm.

1. Max(xỶ—3xˆ°+ 2,0,3)
— (3,56)

Kết quả bên có nghĩa: Hàm số
đã cho có giá trị lớn nhất trên
đoạn [0; 3] là 56, đạt tại x = 3.

<!-- tr.89 -->
Tương tự, để tìm giá trị nhỏ nhất của hàm số trên một đoạn [a; b] cho trước, ta dùng lệnh
Min(<hàm số>, <a>, <b>); kết quả trả về sẽ là toạ độ của một điểm, tung độ của điểm đó
chính là giá trị nhỏ nhát cần tìm.

Min (xỶ — 3 xŸ + 2, 0, 3)
vs =1
NI -

3. TÌM CÁC ĐƯỜNG TIỆM CẬN CỦA ĐỒ THỊ HÀM SỐ

Đề tìm các đường tiệm cận của đồ thị hàm số đã cho, ta dùng lệnh Asymptote(<hàm só»>);
kết quả sẽ được hiền thị ngay bên dưới.

L

x*—4x+5 Kết quả bên có nghĩa: Đồ thị hàm số
1 Asymptote( ————2— đã cho có hai đường tiệm cận là tiệm
cân xiên y = x - 1 và tiệm cận đứng
¬ Í{Íy =x—l,x = 3} x=3.
tot 2 x | ,
me - 2 Kết quả bên có nghĩa: Đồ thị hàm số
0 đã cho không có đường tiệm cận.
~ ~ ` P.4
4. VE ĐỒ THỊ HAM SỐ

Khởi động GeoGebra và chọn View — Graphics 2 đề vẽ đồ thị của hàm số. Khi đó, màn hình
hiển thị sẵn hệ trục toa độ dạng lưới ô vuông.

a) Vẽ đồ thị của hàm đa thức (không cần vẽ tiệm cận}
Nhập hàm số vào ô lệnh, màn hình sẽ hiền thị đồ thị của hàm số cần vẽ (H.T.1).

À "ra +, 4 .. - N8 xứ + —
hị ae zZ 3ö »C@ <2 4á N\ 2 $® ¬Œœ Q =

¡4á 9 ¡ 5N = I.8 ca: z

« =-. -30 __" Hi _ Lj kì tạ s Pu ^ + Ị

—--
2'3

~au

s (£@

Hình T.1

<!-- tr.90 -->
b} Vẽ đồ thị của hàm phân thức

- Bước 1. Vẽ tiệm cận của đồ thị hàm phân thức bằng cách sử dụng câu lệnh đã được
giới thiệu ở Mục 3.

— Bước 2. Vẽ đồ thị hàm phân thức bằng cách nhập hàm só vào ô lệnh (H.T.2).

+? <e<bea classe : F F
l .^ D -ayÝ _ây > @® “ấc “ˆ bó ..? sị ¬ Q =
: &6&@® : v Ln xi m2 1 g

2x?—x+1
~ |y=x + Ú5, x~= 1|
2x x|1
® s3-—,.; :
¿ 2
ắ
5 : \ h :
^
G_
c
3

Hình T.2
Vẽ đồ thị của các hàm số khác:

— Bước 1. Vẽ tiệm cận của đồ thị hàm số (néu có) bằng cách sử dụng câu lệnh đã được
giới thiệu ở Mục 83.

— Bước 2. Vẽ đồ thị của hàm số bằng cách nhập hàm số vào ô lệnh (H.T.3).

Ắ - —
\Qjs 7 +xPh~0O@t 4 * 2C S=
x*+...ị v | _#.
@ 8 Anneoe(; E] 2)
={ 1 a6)
x“t+x~1
® @-r
+
- ~18 -~l# 1 t + L tê ù 2 ‡á ‡t it * 32
-.
`
-+t'
bì
=§
r4 a
-'4 ..*

Hình T3

<!-- tr.91 -->
Chú ý. Nếu muốn sử dụng giao diện tiếng Việt, sau khi khởi động GeoGebra, chọn Options
—> Language —› Vietnamese/Tiếng Việt. Khi đó, thay vì cú pháp lệnh tiếng Anh như trình bày
ở trên, ta dùng cú pháp lệnh tiếng Việt tương ứng như trong bảng sau:

Lệnh Cú pháp lệnh tiếng Anh Cú pháp lệnh tiếng Việt
LẶNG LÔNG ĐINH cáp một Derivative(<hàm số>) DaoHam(<hàm số>)
của hàm sô

Tính đạo hàm cấp cao Derivative(<hàm số>, <số cáp>) | DaoHam(<hàm số>, <số cấp>)

của hàm số
Tìm cực trị của hàm số ' Extremum(<hàm số>) CucTri(<hàm số>)
Tìm cực trị của hàm số | Extremum(<hàm số>, <giá trị | CucTri(<hàm số>, <giá trị
trên đoạn [a; b] của a>, <giá trị của b>) của a>, <giá trị của b>)
Tìm “” M lớn nhất của Max(<hàm số>, <a>, <b>) GTLN(<hàm số>, <a>, <b>)
hàm số trên đoạn [a, b]
Tìm giá trị nhỏ nhát của... : :

š 3X." Min(<hàm sô>, <a>, <b>) GTNN(<hàm sô>, <a>, <b>)
hàm số trên đoạn [a; 0]
Lm, CƯỜNG Dò CÀI Asymptote(<hàm số>) TiemCan(<hàm số>)

của đồ thị hàm số

THỰC HÀNH

Sử dụng phần mêm GeoGebra thực hiện các yêu cầu sau:

1. Cho các hàm số đa thức sau:
(1) y=3x?+43x+† (2) y=x3—-6x?+9; (3) y=x!-4x? +3.

a) Tìm đạo hàm cáp một và đạo hàm cắp hai của các hàm só trên.
b) Tìm tất cả các điểm cực trị của các hàm số trên.
c) Vẽ đồ thị của các hàm số trên.
2. Cho các hàm số phân thức hữu tỉ sau:
x?-2x-8,

X 2x— 3
1) y= 2y= _ 3y=———_—. (4) y=5x+1+
(1) y xa V2 Đài V Cn đổ y=————= (4) y 9m

a) Tìm đạo hàm cáp một của các hàm số trên.
b) Tìm các đường tiệm cận của đò thị các hàm só trên.
c) Vẽ đồ thị của các hàm số trên.
3. Tìm giá trị lớn nhát và giá trị nhỏ nhát của các hàm số sau:

a) y =x -3x? -9x + 35 trên đoạn [-4; 4];  b) y=-3x' +4x? + 42 trên đoạn [-† 1];

v5

€) y=x+—— trên đoạn [1, 10]; d) y = sin2x - x trên đoạn I-ã: s|
x
