# Toán 12 KNTT – Hoạt động thực hành trải nghiệm
Nguồn: SGK Toán 12 tập 2, tr. 81–89 (PDF trang 82–90). Văn bản OCR: công thức có thể lỗi ký hiệu → khi trích công thức/số liệu quan trọng, xem ảnh trang PDF tương ứng.


<!-- tr.81 -->
HOẠT ĐỘNG
THỰC HÀNH TRẢI NGHIÊM

TÍNH NGUYÊN HÀM VÀ TÍCH PHÂN VỚI
PHẦN MÊM GEOGEBRA. .
TÍNH GẦN ĐÚNG TÍCH PHÂN BĂNG
PHƯƠNG PHÁP HÌNH THANG

MỤC TIÊU

Thực hành tính nguyên hàm và tính gần đúng tích phân với phần mềm GeoGebra. Tính gần
đúng tích phân bằng phương pháp hình thang trong trường hợp hàm dưới dấu tích phân cho
dạng bảng (tại một số mốc) hoặc cho bởi một đồ thị (mà ta không biết phương trình của nó)
hoặc không có nguyên hàm dưới dạng hàm sơ cấp.

l 1+. TÍNH NGUYÊN HÀM VÀ TÍCH PHÂN VỚI PHẦN MỀM GEOGEBRA

Khởi động phần mềm GeoGebra lœ, chọn Complex Adaptive System (CAS) để thực hiện
tính toán nguyên hàm và tích phân.

a] Tính nguuên hàm của hàm số

Đề tính nguyên hàm của hàm só, ta dùng lệnh IntegralSymbolic(<hàm số>), kết quả sẽ được
hiển thị ngay bên dưới.

4 IntegralSymbolic(sin(2 x))

¬ cos(2 x) + c¡

")

¬ s ŸX x+ÿ Wxx+€Œ

IntegralSymbolic (
2

IntegralSymbolic (xá +x?) ì
D)
1
“ễ V%x?+1 (x2+1)Ÿ+ cạ

IntegralSymbolic(x sin(2x + 1))

:

= : sin(2 x + 1)— 2 x cos(2 x + 1) + c¿

Hình T1

<!-- tr.82 -->
b} Tính tích phân

Để tính gần đúng tích phân, ta dùng lệnh NIntegral (<hàm só, giá trị đầu, giá trị cuối>), kết
quả sẽ được hiền thị ngay bên dưới.

T1 Nintegral(““-Š, 1,30) †1 Nlntegral( v/1 + sin2x, 0, )
—¬ 117.83 —¬ 4.95

1 Nlntegral ((sin(x) + cos(x))2, 0, 3) 1 NIntegral(x” ể,—1,1)
— 2.57 — 0.88

Hình T2

Chú ý. Nếu muốn sử dụng giao diện tiếng Việt, sau khi khởi động GeoGebra, chọn Options
—> Language —› Vietnamese/Tiếng Việt. Khi đó, thay vì cú pháp lệnh tiếng Anh như trình bày
ở trên, ta dùng cú pháp lệnh tiếng Việt tương ứng như trong bảng sau:

Lệnh Cú pháp lệnh tiếng Anh Cú pháp lệnh tiếng Việt
Tính nguyên hàm IntegralSymbolic(<hàm số-) TíchPhân(<hàm số>)
NIntegral(<hàm số, giá trị đâu, | TíchPhânXácĐịnh(<hàm số,
TH HDIADIESI) giá trị cuối=) giá trị đầu, giá trị cuối»)

'} Thực hành 1. Sử dụng phần mèm GeoGebra, tính:

1

a) ƒ* -2x T2

2
b) l cos2xdx.
x+†

2. TÍNH GẦN ĐÚNG TÍCH PHÂN BẰNG PHƯƠNG PHÁP HÌNH THANG
Đề tính tích phân Ỉ (x)dx bằng định nghĩa, ta cần biết một nguyên hàm F(x) của f{x) trên

â
đoạn [a; b]. Khi đó:

[r&)& =F(b)-F(a).

Tuy nhiên, nếu hàm số f(x) không có nguyên hàm dưới dạng hàm sơ cắp, chẳng hạn,
người ta biết rằng

Sin x COS x e" 1
e" 'dx; Js” dx xÌ— dx x:Í| dx; | dx; | dx
| X X 41-x°

không phải là những hàm số sơ cắp, thì không thể dùng định nghĩa trên được. Tình huống
tương tự xuất hiện khi f(x) cho bởi một đỏ thị mà ta không biết phương trình của nó. Khi đó,
b

ta cần tính xấp xỉ Ỉ: (x) dx bằng các phương pháp só.

<!-- tr.83 -->
Phương pháp đơn giản nhát là phương pháp hình thang, có nội dung như sau:
Giả sử f{x) là hàm số liên tục trên đoạn [a; b]. Khi đó:

[?@©)4xx—#[f(x,)+2f(x,)+2f(x,)+...+2f(x,,)+f(x,)],

ở đó đoạn [a; b] được chia thành n đoạn con [xạ; x;], [x;; x;]. .... [x„ ;. x„ |, mỗi đoạn có độ

dời lã-âv«TŠ,

n
Khi f(x) là hàm liên tục và không âm trên À

: y
đoạn [a; bị, ta có:

Ý nghĩa hình học: Diện tích của hình phẳng
giới hạn bởi đồ thị y = f(x), trục hoành và hai
đường thẳng x = a, x = b xắp xỉ với tổng diện
tích của các hình thang con A,, A.,..., A
(H.T3).

Đánh giá sai số: Người ta chứng minh

được rằng nếu f”(x) liên tục trên đoạn[a,0] O
thì sai số |E| của phương pháp hình thang
được đánh giá như: sau: Hình T3

cj<C cì cử . trong đó M = max|f” (x)|.

IE|< max
Thuật toán: Để tính xấp xỉ ƒ " với độ chính xác không vượt quá số s cho trước, ta

a
thực hiện lằn lượt các bước sau:
Bước †. Tính f”(x) và tìm ÁM = max

xe|a, bị

f (*)|

(hoặc đánh giá Min

|ƒ}< M, nếu việc tìm chính xác là khó).

Bước 2. Với sai số : cho trước, tìm số tự nhiên n (nhỏ nhắt) sao cho

El<—:”‹‹
n

Bước 3. Chia đoạn [a; b] thành n đoạn con có độ dài bằng nhau và áp dụng công thức
hình thang.

ví đụ. Tính gần đúng J=” dx với độ chính xác nhỏ hơn 0,01.
Giải
a) Ta có: f(x) =e *; f'(x)=~2xe ””; f"(x) = 4x?e“ ~2e"*; f”(x) =4x(3~2x?}e

f”(x)=0»x=0 hoặc x= + |Ễ.
Tae /'(0)~-2: f» In “0)==

f“(x)|=|f“(0)|=2

.,

Do đó M = để

~xỶ

<!-- tr.84 -->
`“
`4

b) Ta cần tìm n sao cho
(1-0) -2 1

12n <W6l©oz<WUl©>n>4,

Do đó, ta chọn n = 5.

c) Chia đoạn [0; 1] thành 5 đoạn có độ dài bằng nhau là [0; 0,2], [0,2; 0,4], [0.4; 06],
[0,6; 0,8], [0,8; 1].

Áp dụng công thức phương pháp hình thang, ta có:

| Sa nRG NGHỊ. 5 có jx0744

410 e? e°% e?! 6 e°® e?® e

0

2 X
'} Thực hành 2. Sử dụng phương pháp hình thang, tính gần đúng | với độ chính xác 0,01.
X
:

Vận dụng. Một thân cây dài 4,8 m được cắt thành các khúc gỗ dài 60 cm. Người ta đo đường

kính của mỗi mặt cắt ngang và diện tích S của nó được ghi lại trong bảng dưới đây, ở đây
x (cm) là khoảng cách tính từ đỉnh thân cây đén vét cắt.

x (cm) 0 60 120 | 180 | 240 | 300 | 30 | 420 | 480

S(cm?) | 240 | 248 | 256 | 260 | 264 | 272 | 298 | 316 | 320

Tìm thể tích gần đúng của thân cây này.
Hướng dẫn.

480
Thể tích cần tính là V = | S(x)dx, trong đó S(x) là diện tích mặt cắt ngang tại vị trí cách
0

đỉnh thân cây một khoảng x (cm). Sử dụng phương pháp hình thang để tính gần đúng tích
phân này.

<!-- tr.85 -->
: ĐỒ HOẠA 3D VỚI
PHẦN MỀM GEOGEBRA

AutoCAD và GeoGebra là các phần mềm hỗ trợ vẽ hình 2D, 3D trên máy tính. AutoCAD
được sử dụng nhiều trong vẽ thiết ké kiến trúc, kĩ thuật, GeoGebra được dùng nhiều trong
giáo dục. Nền tảng toán học cho các phần mềm này là hình học trong mặt phẳng toạ độ (hình
2D) và hình học trong không gian toạ độ (hình 3D). Em hãy trải nghiệm với việc dùng phần
mềm GeoGebra cho một số thiết ké 3D.

1. VỀ TAM GIÁC PENROSE

Câu thang bắt khả Tam giác Perrose

Tranh “Cầu thang bát khả” cho ta cảm giác rằng có mô hình cầu thang mà từng bước đưa

ta lên cao, nhưng cuối cùng thì ta vẫn ở sàn nằm ngang đồng mức nơi xuất phát, đó là một
điều không thẻ.

Hình ảnh “Tam giác Penrose” thể hiện một mô hình trong không gian mà có thề nhìn nó như
được ghép từ ba hình hộp chữ nhật cùng kích thước (ứng với ba cạnh) đôi một vuông góc
với nhau. Đó cũng là một mô hình không thể thực hiện được trong thực té.

Nếu tìm trên mạng Internet từ khoá “impossible models”, ta có thể bắt gặp nhiều hình ảnh
cho các mô hình mà cũng như Cầu thang bát khả và Tam giác Penrose, chúng khả dĩ, hợp lí
ở từng bộ phận, phạm vi hẹp, nhưng tổng thẻ thì không.

Cấu trúc Cầu thang bát khả (Impossible Straircase) là sáng tạo nghệ thuật của hoạ sĩ
Thuy Điển Oscar Reutersvard từ nửa đầu thế kỉ XX. Sau này, nhà Vật lí — Toán học lớn
Sir Roger Penrose cũng đưa ra ý tưởng này mà điển hình là “Tam giác Penrose” để nói lên
nguyên lí bắt khả trong nhận thức cái toàn bộ, rằng nhận thức, mặc dù mỗi ngày một tiến hoá,
nhưng không bao giò đạt đến chỗ biết hét, biết đầy đủ, biết tận cùng. (Theo F. David Peat
(2002), From Certainty to Uncertainty: The Story of Science and Ideas ¡in the Twentieth
Century, Joseph Henry Press)

<!-- tr.86 -->
Trong hoạt động trải nghiệm này, em hãy theo hướng dẫn sau, đề vẽ tam giác Penrose bằng
cách dựng các hình hộp chữ nhật và lựa chọn một góc nhìn thích hợp.

Chú ý. Sử dụng giao diện GeoGebra bằng tiếng Việt: Vào mục Thiết lập, chọn Ngôn ngữ,
chọn Tiếng Việt. Các hướng dẫn được đưa ra trong bài học này ứng với phiên bản GeoGebra
Classic.

— Bước 1. Mở phàn mềm GeoGebra, vào mục Hiền thị và làn lượt lựa chọn các mục sau:
Hiền thị danh sách đối tượng, Vùng làm việc, Hiến thị dạng 3D, Khung nhập lệnh.

Hiến thỊ Các tùychọn Các côngcu C

Hiển thị danh sách đốitượng #%A
Hiển thị Spreadsheet t%S
CAS ©#K
Vùng làm việc %1
Đồ thị 2 %2
Hiển thị dạng 3D x3
Cách dựng hình +%L

Phép tính xác suất +%P
W§ Bàn phím
⁄# Khung nhập lệnh

#⁄ Thiết kế ...

-Ö` Làm tươi chế độ hiển thị 3tr
Tính toán lại tất cả đối tượng bác

— Bước 2. Trong Khung nhập lệnh, lần lượt sử dụng các đoạn lệnh sau:

Đoạn lệnh 'Ý nghĩa
Hình vuông có toạ độ 2 đỉnh là (0; 0; O0),
(—1: 0; 0) và năm trong mặt phăng (Oxz).

Hình vuông có toạ độ 2 đỉnh là (0; 9; 0),
(0; 10; 0) và nằm trong mặt phẳng (Oxy).

DaGiac((—1, 0, 0), (—1, 1, 0), 4, Hình vuông có toạ độ 2 đỉnh là (—1; 0; 0),
TrucHoanh) (—1; 1; 0) và nằm trong mặt phẳng (Oyz).

DaGiac((0, 0, 0), (—1, 0, 0), 4, TrucTung)

DaGiac((0, 9, 0), (0, 10, 0), 4, TrucZ)

Hình lăng trụ có đáy là TenDagiac1 và chiều

HìnhLăngTrụ(TenDaGiac1, 9) cao bằng 9 nằm ở phần dương của trục Oy.

Hình lăng trụ có đáy là TenDagiac2 và chiều
cao bằng 9 nằm ở phần dương của trục Oz.
Hình lăng trụ có đáy là TenDagiac3 và chiều
cao bằng 9 nằm ở phần âm của trục Ox.
DaG¡iac((0, 9, 0), (0, 10, O), (0, 10, 9), Đa giác có toạ độ 4 đỉnh là (0; 9; 0), (0; 10; 0),
(0, 9, 8)) (0, 10; 9), (0; 9; 8).

HìnhLăngTrụ(TenDaGiac2, 9)

HìnhLăngTrụ(TenDaGiac3, —9)

<!-- tr.87 -->
— Bước 3. Di chuyển con trỏ vào khoảng trắng trong khung Hiển thị danh sách đối tượng,
sau đó nháy chuột phải, lựa chọn mục Các đối tượng phụ.

vi /@*
Hình —=
® q1=85
Hình đa giác
® TenDaGiacl = 1
® TenDaGiac2 = 1
® TenDaGiac3 = 1
Prism
®a-=9
®b=9
®c<9
Đoạn thẳng
®@ f=1
@ g=9
® h=141
® ¡=8

v Y Hiển thị danh sách đối tượng _

Hiển thị danh sách đối tượng

R Các đối tượng phụ

— Bước 4. Di chuyển con trỏ vào mục Hình đa giác trong khung Hiển thị danh sách đói tượng,
sau đó nháy chuột phải và lựa chọn mục Hiên thị đôi tượng đê ân 3 hình vuông đã dựng.

Hình đa ,S R

e1. .——

®T. Lựa w”

® TenD;

Prism Hiển thị TenDaGiac1 trong
+- lẠ ⁄ Hiển thị đối tượng

Làm tương tự Bước 4 cho đối tượng Đoạn thẳng và đối tượng Hình tứ giác để ẩn tắt cả

các đoạn thẳng và tứ giác.

— Bước 5. Trong khung Hiển thị danh sách đối tượng, di chuyền con trỏ đến ô tròn màu
trắng của mục Mat4, sau đó nháy chuột để hiển thị Mat4.

Tiếp tục nháy chuột chọn Mat4, di chuyển con trỏ đến biểu tượng Thiết lập màu và
sự trong suốt đề tô màu cho tứ giác (ở đây ta tô màu đỏ và kéo thanh trượt để ở độ đậm

lớn nhát).

Hình tứ giác
Mat1 = 9
Mat2 = 9
Mat3 = 9

® Mat4 = 9
Mat5 = 9
Mat6 = 9
Mat7 = 9

* Hiển thị danh sách đối tượng

=][sx[Z*

* Vùng làm việc

FT :| sắ

=--

Làm tương tự Bước 5 cho các đối tượng:
Mat12 (ở đây ta tô màu đỏ);
Mat7, Mat11 (ở đây ta tô hai mặt này màu xanh da trời);

Mat2, q1 (ở đây ta tô hai mặt này màu xanh lá cây).

<!-- tr.88 -->
— Bước 6. Di chuyển con trỏ vào khoảng trắng trong

'S] để =IE—RN
khung Vùng làm việc, chọn công cụ '“*. để chèn nút E nh
£ ` , a-2
tạo góc nhìn thích hợp. *š“ Thanh trượt
ABC Chèn chữ

Sau đó nháy chuột vào khoảng trắng trong khung
Vùng làm việc, cửa sổ mới được bật ra, điền tên tiêu Ô lÑ chènảnh
đề, chẳng hạn “TamgiacPenrose” và GeoGebra Scrip, Dã o‹

chẳng hạn “setview diretion [(—1, —1, —1)Ÿ. GIỂ lon chọn để biện / Ín đối tượng

Sau khi tạo nút xong, nháy chuột vào nút Tam giác | s-+ chèn hộp nhập dữ liệu
Penrose vừa tạo sẽ thu được hình vẽ sau.

FW TTDDV TJNm2xrnspmrr

h h * Ỉ +

àJ ^ z“ X- > {Q9  ® À @ <4 N xc ©

“ Huển thị danhsáổtk * Vùng lâm việc ‹ * Hiến thị dạng 3D
* . #* Ý 1 la(c*s

Hình tử giác
Mad1 «
® Mat2 ~
Mat3 ~
® Mat4 «
Mạt5 ~

| Tam giác Penrose |

“..ứ 6 6, 0 @@ 6

TH...

_^~
D

? l8Bại
=
~)

TP ankE
4.19"*%®%
8
g...
HH se

Hị

2. VẼ MẶT MOBIUS

Mặt cầu Mặt trụ Mặt Mobius

Từ một mảnh giấy hình chữ nhật ABCD, nếu dán hai mép AB và DC trùng nhau mà điểm A
trùng điểm D, điểm B trùng điểm C thì ta được một hình có dạng mặt trụ, nhưng nếu dán hai
mép AB và CD trùng nhau mà điểm A trùng điềm C, điểm B trùng điểm D thì ta sẽ được một
hình có dạng gọi là mặt Mobius. Đối với mỗi mô hình có dạng mặt cầu, mặt trụ (hay nhiều
mặt khác), ta có thê hình dung rõ rằng mỗi chúng có hai phía: trong và ngoài. Nhưng mô hình
có dạng mặt Mobius không phân thành hai phía trong, ngoài như vậy.

Giả sử mảnh giấy hình chữ nhật nói trên có một mặt màu xanh và một mặt màu đỏ. Mặt trụ
được tạo từ mảnh giấy đó có hai phía ứng với hai màu. Giả sử một con kiến đang bám ở
phía này của mặt trụ, nếu không được phép leo qua mép mặt trụ, thì nó không thể bò sang
phía còn lại của mặt trụ. Trong khi đó, đối với mặt Mobius tạo từ mảnh giấy đó, con kiến có thể

<!-- tr.89 -->
bò từ một vị trí ở phần giáy được tô màu đỏ sang bát kì vị trí nào ở phần giáy được tô màu
xanh mà không cần leo qua mép của mặt Mobius.

Trong không gian toạ độ Oxyz, tập những điểm có toạ độ (x; y;z) được xác định bởi

r

x=

/

NIÀ

N

V
1+—:-cos
— 2

£

y= 1+. -cos

\

— ||-cos(u
27; 6)
ẺTẦÀ
\2/

- Sín(u)

V...
Z=>:sin
2

u

2

MuC)

(với u, v là các tham số thay đổi, thoả mãn 0 < u < 2z và -1< v < 1), là một mặt Mobius.

Ta có thể sử dụng phằn mềm GeoGebra đề vẽ mặt Mobius trên theo các bước sau:

- Bước 1. Mở phần mềm GeoGebra, vào mục Phối cảnh\Vẽ đồ hoạ 3D, chọn hiển thị
hệ trục toạ độ, Show Plane.

— Bước 2. Trong ô Nhập lệnh, nhập phương trình của mặt Mobius như sau:

a# BeMat( (1 t8 cos(2)) cos(u), (: + cos(2 )) sin(0), 5 sin(2),u.0,2 #,v,—1,1) =N
@ (+; cos(  )) cos(u)
= (t . 5 cos(5)) sin{u}
š sin(2)
+

Trên màn hình hiền thị hình vẽ:

— Bước 3. Đễ đôi màu cho hình vẽ, chọn mặt cần đổi màu trong ô Nhập lệnh, nháy chuột
phải và chọn Thiết lập. Trong mục Thiết lập, chọn mục Màu sắc:

Cănhản Mảusắc Kiểu Năngcao Soạn thảo

0, 168, 213 (#00A8DS)
