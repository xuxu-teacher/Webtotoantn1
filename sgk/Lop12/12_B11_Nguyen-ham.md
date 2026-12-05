# Toán 12 KNTT – Bài 11. Nguyên hàm
Nguồn: SGK Toán 12 tập 2, tr. 4–11 (PDF trang 5–12). Văn bản OCR: công thức có thể lỗi ký hiệu → khi trích công thức/số liệu quan trọng, xem ảnh trang PDF tương ứng.


<!-- tr.4 -->
CHƯƠNG IV
NGUYEN HAM

VÀ TÍCH PHẦN

Kế, . TY, Ms...
~. .- `1, J/l) s2. a7”.

~

`

<2

.—_._.-

Chương này trình bày khái niệm, tính chát cơ bản của nguyên hàm và tích phân cũng như
ứng dụng tích phân để tính diện tích hình phẳng và thẻ tích vật thẻ.

THUẬT NGỮ ¡ KIÊN THỨC, KĨ NĂNG

° - Nguyên hàm - Nhận biết khái niệm nguyên hàm của một hàm số.

- - Họ các nguyên hàm - _ Giải thích một số tính chất của nguyên hàm.

+ - Bảng nguyên hàm + Tìm nguyên hàm của một số hàm số sơ cắp thường gặp.

Một máy bay di chuyền ra đến đường băng và bắt đầu chạy
đà để cất cánh. Giả sử vận tốc của máy bay khi chạy đà
được cho bởi v (f) = 5 + 3f (m/s), với f là thời gian (tính bằng
giây) kê từ khi máy bay bắt đầu chạy đà. Sau 30 giây thì máy
bay cất cánh rời đường băng. Quãng đường máy bay đã dị
chuyền từ khi bắt đầu chạy đà đến khi rời đường băng là bao
nhiêu mét?

Ta cân tìm quãng đường S() mà máy bay di chuyển được
sau f giây kể từ lúc bắt đầu chạy đà. Từ ý nghĩa cơ học của
đạo hàm, ta biết rằng S'(f) = v(f). Như vậy, ta cần tìm một
hàm số có đạo hàm bằng hàm số v(f) đã cho. Bài toán này
dẫn đến một khái niệm quan trọng trong Toán học, đó là
khái niệm nguyên hàm.

Hình 4 1

1. NGUYÊN HÀM CỦA MỘT HÀM SỐ
Š ¿@:. Nhận biết khái niệm nguyên hàm
Cho hai hàm số f(x) = xỶ + 1 và F(x) =axi +x, với XxeR.

a) Tính đạo hàm của hàm số F(x).
b) Nêu nhận xét về mối quan hệ giữa F”(x) và f (x).

<!-- tr.5 -->
Cho hàm số f (x) xác định trên một khoảng K (hoặc một đoạn, hoặc một nửa khoảng).
Hàm số F(x) được gọi là một nguyên hàm của hàm só f(x) trên K néu F”(x) =f(x) với
mọi x thuộc K.

Chú ý. Trường hợp K =[a,b] thì các đẳng thức F'(a) =f(a) và F”(b) =f(b) được hiểu là
đạo hàm bên phải tại điểm x = a và đạo hàm bên trái tại điểm x = b của hàm số F(x), tức là

lim F0)-FÊ) =f(a) và lim PUX)=”  )
x-›a x—=a x->›b x-b

=f(b).

Ví dụ 1. Cho hàm số f(x) = x?- 2x. Trong các hàm số cho dưới đây, hàm số nào là một
nguyên hàm của hàm só f(x) trên IR2
x? g
F(x)=—-x*, G(x)=—+*'°.
(6)=Š-x: 6(x)=Š
Giải
Ta có: F'(x)= xỶ—2x, G'(x)= x”+2x.
Vì F'(x)=f(x) với mọi x e R nên hàm số F(x) là một nguyên hàm của f(x) trên R.
Hàm số G(x) không là nguyên hàm của f (x) trên vì với x = 1, ta có
G'(1)=3z -1=f(1).

Luyện tập 1. Hàm số nào dưới đây là một nguyên hàm của hàm số f(x) = x + † trên khoảng

(0; +z)? :
2

1 X
F(x)==x”+lnx; G(x)=——-Inx.
(x)=3x' +Inx, 6(x)=Š
HĐ2. Nhận biết họ nguyên hàm của một hàm số
Cho hàm số f(x) = xỶ.

4
a) Chứng minh rằng hàm số F(x) = Ẳ là một nguyên hàm của hàm số f (x) trên ïR.
4

b) Hàm số 6(x)=“—+€ (với C là hằng số) có là một nguyên hàm của hàm số f(x)

trên 4 không? Vì sao2

Giả sử hàm số F(x) là một nguyên hàm của f(x) trên K. Khi đó:

a) Với mỗi hằng số C, hàm số F(x) + € cũng là một nguyên hàm của f(x) trên K;

b) Nếu hàm số G(x) là một nguyên hàm của f(x) trên K thì tồn tại một hằng số € sao
cho G(x)=F(x)+€C với mọi x e K.

Như vậy, nếu F(x) là một nguyên hàm của f(x) trên K thì mọi nguyên hàm của f(x)
trên K đều có dạng F (x)+€ (C là hằng số). Ta gọi F (x) + C(C e IE) là họ các nguyên hàm
của f(x) trên K, kí hiệu bởi | f(x)dx.

<!-- tr.6 -->
Chú ý

a) Đề tìm họ các nguyên hàm (gọi tắt là tìm nguyên hàm) của hàm só f(x) trên K, ta chỉ cần
tìm một nguyên hàm F(x) của f(x) trên K và khi đó

[?7()x=F(x)+ C, C là hằng só.

Tính
đạo hàm

b) Người ta chứng minh được rằng, nếu hàm số f (x) liên tục
trên khoảng K thì f(x) có nguyên hàm trên khoảng đó.
c) Biểu thức f(x)dx gọi là vi phân của nguyên hàm F(x),
kí hiệu là dF (x). Vậy dF (x) =F”(x)dx =f(x) dx. i ° :
: Hình 42. Môi quan hệ giữa
d) Khi tìm nguyên hàm của một hàm sô mà không chí rõ tập K, đạo hàm và nguyên hàm
ta hiểu là tìm nguyên hàm của hàm só đó trên tập xác định
của nó.

Tìm
nguyên hàm

Ví dụ 2. Tìm một nguyên hàm của hàm số f(x) = x” trên R. Từ đó hãy tìm |x4x.
Giải

NẾ: x 3“ s„ X” cx .
Vì =| 8 nên F()=“= là một nguyên hàm của hàm số f(x) trên R.

Do đó, [x4 =.t C.

}uuyện tập 2. Tìm [x*ax

2. TÍNH CHẤT CƠ BẢN CỦA NGUYÊN HÀM

Ÿ ¿osz. Khám phá nguyên hàm của tích một hàm số với một hằng số khác 0
Cho f (x) là hàm số liên tục trên K, k là một hằng số khác 0. Giả sử F (x) là một nguyên hàm
của f (x) trên K.

a) Chứng minh kF (x) là một nguyên hàm của hàm só kf (x) trên K.
b) Nêu nhận xét về [/ (x)dx và k[f(x) dx

[ [#f(x)4x=k[f(x)4x (k9).

3 Ví đụ 3. Sử dụng két quả của Ví dụ 2, hãy tìm:
a) |šx/4x b) | — : x?dx.
Giải
Ta có:
a) [3+ =3|x'x =3.-2 +6 =x*+€.

3
b) [-Šx&=-Š [x/qx=-Š-—+€=-zxỶ +.
2 2 2 3 2

Si:
/- 6 »

<!-- tr.7 -->
Luyện tập 3. Cho hàm số f(x) = x" (n e Ñ'°).
n+†1

a) Chứng minh rằng hàm số F (x) = _ :
+
|xa«

b) Từ kết quả câu a, tìm |e-+x (k là hằng số khác 0).

là một nguyên hàm của hàm số f(x). Từ đó tìm

Š ¿o4. Khám phá nguyên hàm của một tông

Cho f(x) và g(x) là hai hàm số liên tục trên K. Giả sử F(x) là một nguyên hàm của f{x) trên K,
G(x) là một nguyên hàm của g(x) trên K.

a) Chứng minh F(x) +G(x) là một nguyên hàm của hàm số f(x) + g(x) trên K.
b) Nêu nhận xét về [ir(œ) +Ø(x) |dx và Jf(x)+ + Jg(«)4x

‹ `

. [[f(x)+ø(x)]x = [r(x)ax+ [ø(x)ax
=- |[f(x)=g(x)]dx= [f(x)dx- [ø(x)x. .

7

} ví dụ 4. Sử dụng kết quả của Luyện tập 3 và tính chất cơ bản của nguyên hàm, hãy tìm:

a) |(x +x)dx; b) [(ax 3x”) dx.
Giải
Ta có: :

3 2

a) [(°+x)dx= [t?áx+ [ldx= + +,

b) [(4x°~3x?)dx =4|x'dx =3 |x?dx = x* — x) +€.

Luyện tập 4. Tìm:
a) | (3x? +1)dx b) | (2x - 1Ỷ dx.

Ví dụ 5. Giải bài toán trong fình huống mỏ đầu.
Giải
Gọi S(f) (0<f<30) là quãng đường máy bay di chuyển được sau f giây kể từ lúc bắt đầu
chạy đà.
Ta có v(f) = S'(£). Do đó, S(£) là một nguyên hàm của hàm só vận tốc v(f). Sử dụng tính
chát của nguyên hàm ta được
S()= 04t : IỆ +3f)df = 5|4t h 3|t =5f _. +6
Theo giả thiết, S(0) = 0 nên C = 0 và ta được S(f) = SẼ +5f (m).

Máy bay rời đường băng khi £ =30 (giây) nên S = S(30) =š:30” +5-30 =1 500 (mì).

Vậy quãng đường máy bay đã di chuyển từ khi bắt đầu chạy đà đến khi nó rời đường băng
là S =1 500 m.

<!-- tr.8 -->
} Vận đụng. Doanh thu bán hàng của một công ty khi bán một loại sản phẩm là số tiền (x)
(triệu đồng) thu được khi x đơn vị sản phẩm được bán ra. Tốc độ biến động (thay đổi) của
doanh thu khi x đơn vị sản phẩm đã được bán là hàm số M„ (x) = R'(x). Một công ty công
nghệ cho biết tốc độ biến động của doanh thu khi bán một loại con chíp của hãng được cho
bởi M„ (x) = 300 - 0,1x, ở đó x là số lượng chíp đã bán. Tìm doanh thu của công ty khi đã
bán 1 000 con chíp.

Hướng dẫn: Vì R'(x) = M„ (x) nên doanh thu R(x) là một nguyên hàm của M, (x).

3. NGUYÊN HÀM CỦA MỘT SỐ HÂM SỐ THƯỜNG GẶP

a] Nguuên hàm của hàm số luũ thừa

Hàm số y = x”, với ơ c lR, được gọi là hàm số luỹ thừa.

Tập xác định của hàm só luỹ thừa y = x° tuỳ thuộc vào giá trị của ơ. Cụ thể:
— Với œ nguyên dương, tập xác định là ï;

— Với ơ nguyên âm hoặc bằng 0, tập xác định là ï \ ƒ0}:

— Với œ không nguyên, tập xác định là (0; +~).

Ở lớp 11, ta đã biết đạo hàm của các hàm số y = x” (n < Ñ') và y =⁄x là:

f

(x*) =ñX" !:
(j =z= hay [>] _ x2 : (x >0).

Tổng quát, người ta chứng minh được

Hàm số luỹ thừa y = x” (œ e ä) có đạo hàm với mọi x >0 và

(x"):=øx®!.

xà
và Bằng cách viết lại các hàm số sau dưới dạng hàm số luỹ thừa y = x”(x > 0), hãy tính đạo

` » z ` š Ø e 1 Ñ/) 1
hàm của các hàm sô sau với x >0: y=-—~; y= x””; y=-=.
X Ñx

Š ¿©s. Khám phá nguyên hàm của hàm số luỹ thừa
¡†
a) Với œ # ~1, tính đạo hàm của hàm số y =- — (x > 0).

œ +
b) Cho hàm số y =In|x| (x z 0). Tính đạo hàm của hàm số này trong hai trường hợp: x >0

và x <0.

Từ kết quả của HĐ5, ta có

( œ«+†

° lề = +€ (ơ z -1).

œ +

` [c% = In|x| ấy
X

` jJ
Ví dụ 6. Tìm:
: T 2, Ổ
a) |4 (x >0); b) | €) lễ -.c lá

“..”..
lo 4 `
-h\ L
mm. 7
Z .A 7

<!-- tr.9 -->
Giải

a) |Xxax- | XÊdy = ¬

b) [==-Íx'4x- :

LỆ,

2

con
2

-3:4

-3+†

2. 3

+C€=—x? _.
3 3

1
2

x+Œ.

1
2x

xỐC- CN” cổ + v2

9 [[z 'nÌ&x= [z¿ax+[-—=ax- 2|x /dx+ 3[-—dx =5 x) +6JX +6,

Luyện tập 5. Tìm:

a) [+

b) |xxdx (x >0);

b} Nguuên hàm của hàm số lượng giác

} o6. Khám phá nguyên hàm của hàm số lượng giác

a) Tính đạo hàm của các hàm số sau và nêu kết quả tương ứng vào bảng dưới đây.

b) Sử dụng két quả ở câu a, tìm nguyên hàm của các hàm số cho trong bảng dưới đây.

c) [[Š-s#x)axx >0).

F(x)

Sin x

COS X

tan x

CO X

F Œ)

+?

?

“2

+?

| 1
f(x) bu: HH COS” x Sin” x
Jf(«)% ? ? ? ?

Từ kết quả của HĐ6, ta có

Ví dụ?7. Tìm:

(Œ

| CoSỶ X

S

* Íce xdx = Sin x +€;

dx = tan x + €;

+ [sinxa =—COS X +;

[ 1
sinˆ x

dx = -cot x +€.

`

8) |(ce x + sinx)dx;

Giải

b) [[zessx-

)}uuyện tập 6. Tìm:
a) [(seosx ~ 4sin x) dx;

b) [[zessx- lễ
COS X

a) [(cesx + sin x)dx = Í» xdx + [sn xdx = Sỉn x -COS x + €.

š Jœ = 2[ cos xdx | lễ
COS“ x COS x

›) [|

1 1

Jx

————ry |dX.
COSˆX SỈ x

dx = 2sin x - tan x +.

` 1 ` `
^^ - N

<!-- tr.10 -->
c} Nguuên hàm của hàm số mũ
Š ¿@z. Khám phá nguyên hàm của hàm số mũ
a) Tính đạo hàm của các hàm số sau và nêu kết quả tương ứng vào bảng dưới đây.

a"
3 0<az1
F(x) e TT ( )
F(x) t t
b) Sử dụng kết quả ở câu a, tìm nguyên hàm của các hàm số cho trong bảng dưới đây.
f(x) e* a' (0<a#1)
[f(«)4+ ? ?
Từ kết quả của HĐ7, ta có
4 `
. lóc =e” +C.
: lc “—+C (0<a#1).
lna
Š J
'} Ví dụ 8. Tìm:
a) | 2" dx; b) | = €) | (2e' -5')dx.
Giải
# x.
a) | 2*dx=-“—+C.
In 2 X
l3)
b) [z%=[(š) để = U +€C=-— L +€.
3" 3 (Ì 3"In3
n—
l9) lo — 57)dx =2l|e7dx- |s+ =2e"- 5 +€.
ln5
)}uuyện tập 7. Tìm: |
a) |#4« b) [zr+ €) [[zz-s-r
e 3
Ta tổng két lại bảng nguyên hàm của một số hàm số thường gặp như sau:
[oax=c [tdx=x+C
: xe? 4
› dx = +C€(œ #-1) [c4x=nn|x|+c
œ + X
[=ax=e'+c |z®=_ +C€ (0<a#z}1)
lna
[cosxdx =sinx+C [sinxdx=~cosx+C

dx = -cotx +C€

| dx =tanx +€ | L

2 Rr;
mm COS” X Sịnˆ. x
18

<!-- tr.11 -->
Dựa vào bảng nguyên hàm của các hàm số thường gặp và tính chất cơ bản của nguyên
hàm, ta có thê tìm được nguyên hàm của nhiều hàm số khác.

BÀI TẬP

4.1.

4.2.

4.3.

4.4.

4.5.

4.6.

4.7.

Trong mỗi trường hợp sau, hàm số F(x) có là một nguyên hàm của hàm số f (x) trên
khoảng tương ứng không? Vì sao?

a) F(x) = xInx và f(x) = 1+lnx trên khoảng (0; + =);
b) F(x)=e*"* và f(x) =e"°" trên IR.

Tìm nguyên hàm của các hàm số sau:

a) f(x)= 3x? +2x - b) f(x)=X”—X: „
©) f(x)=(2x + 1: d) f(x)=|2x=<] _
| x
Tìm:
a) [[›‡*~'£)& b) J\x(? ~8)dx (x >0);
ự j
(2x +1) : x 3
C) |; —w d) lỆ .. dx.
Tìm:
3 N.
3) [[zeesx- Tay J8 b) [+sn° Sax
| : |
c) [[snš-ez | dx; d) |(x+ta x)dx.

Cho hàm số y = f (x) xác định trên khoảng (0; +). Biết rằng, f“(x) =2x vã với mọi
xe (0; +s) và f(1) =1. Tính giá trị f (4). *

Cho hàm số y = f (x) có đồ thị là (C). Xét điểm M(x; f (x)) thay đỏi trên (C). Biết rằng,
hệ số góc của tiếp tuyến của đò thị (C) tại M là kạ„ = (x - 1)” và điểm M trùng với gốc
toạ độ khi nó nằm trên trục tung. Tìm biểu thức f(x).

Một viên đạn được bắn thẳng đứng lên trên từ mặt đất. Giả sử tại thời điểm £ giây
(coi f=0 là thời điểm viên đạn được bắn lên), vận tốc của nó được cho bởi
v(f) = 160 - 9,8 (m/s). Tìm độ cao của viên đạn (tính từ mặt đất):

a) Sau f =5 giây;
b) Khi nó đạt độ cao lớn nhát (làm tròn kết quả đến chữ số thập phân thứ nhát của mét).
