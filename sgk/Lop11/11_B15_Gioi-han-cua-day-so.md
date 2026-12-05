# Toán 11 KNTT – Bài 15. Giới hạn của dãy số
Nguồn: SGK Toán 11 tập 1, tr. 104–110 (PDF trang 105–111). Văn bản OCR: công thức có thể lỗi ký hiệu → khi trích công thức/số liệu quan trọng, xem ảnh trang PDF tương ứng.


<!-- tr.104 -->
CHƯƠNG V

GIỚI HẠN.
HÀM SỐ LIÊN TỤC

Chương này trình bày khái niệm giới hạn của dãy số, của
hàm số và một só định lí, quy tắc tìm giới hạn. Chúng là cơ
sở cho việc nghiên cứu các nội dung khác của Giải tích và
cho phép giải quyết nhiều bài toán của khoa học và thực
tiễn. Khái niệm hàm số liên tục và một vài tính chát đơn
giản của chúng được trình bày ở phần cuối chương.

GIỚI HẠN CỦA DÃY số

THUẬT NGỮ : KIÊN THỨC, KĨ NĂNG
- Giới hạn của dãy số  ¡ + Nhận biết khái niệm giới hạn của dãy số.
- Các phép toán giới hạn ¡ + Giải thích một số giới hạn cơ bản.
- Cấp số nhân lùi vô hạn ¡ + Vận dụng các phép toán giới hạn để tìm giới hạn của một số dãy
- Tổng của cấp số nhân ¡ SỐ đơn giản.
lùi vô hạn :_* Tính tổng của một cấp số nhân lùi vô hạn và vận dụng được kết
: quả đó để giải quyết một số tình huống thực tiễn giả định hoặc
liên quan đến thực tiễn.

Nghịch lí Zeno. Achilles (A-sin, một nhân vật trong thần thoại Hy Lạp, được mô tả là có
thế chạy nhanh như gió) đuổi theo một con rùa trên một đường thẳng. Vị trí xuất phát của
Achilles là A,, cách vị trí xuất phát R, của rùa một quãng đường có chiều dài là a (H.5.1).
Zeno lí luận rằng, mặc dù chạy nhanh hơn nhưng Achilles không bao giờ đuổi kịp rùa.

A, A, A. A, A, Á,....
@——©œ-cc—————
R, R, R. R, R, "
Hình 5 1

Thật vậy, trước tiên Achilles phải đến được vị trí A,= R, và trong khoảng thời gian này, rùa đã
di chuyền đến vị trí R,,. Sau đó, Achilles phải đến được vị trí A,= ,, lúc này rùa đã di chuyên
đến vị trí R..... Cứ như vậy, Achilles không bao giờ đuổi kịp rùa.

Zeno (490 - 429 trước Công nguyên) là một triết gia Hy Lạp, đến từ thành phó Elea (miền
nam nước Ý ngày nay). Trong số các nghịch lí của Zeno, nghịch lí Achilles đuổi rùa được coi
là đã thúc đẩy sự hình thành khái niệm giới hạn, một công cụ thiết yếu của toán học, được
sử dụng để nghiên cứu các quá trình liên quan đến sự vô hạn.

104.

<!-- tr.105 -->
1. GIỚI HẠN HỮU HẠN CỦA DÃY SỐ
Ÿ ¿@¡. Nhận biết dãy số có giới hạn là 0

(1Ï
¬%
a) Biểu diễn năm số hạng đầu của dãy só này trên trục số.

Cho dãy số (u„ ) với u„ =

b) Bắt đầu từ số hạng nào của dãy, khoảng cách từ u„ đến 0 nhỏ hơn 0,012

£ >
Ta nói dãy số (u„ ) có giới hạn là 0 khi n dần tới dương vô cực, nếu |u„| có thể nhỏ hơn
một số dương bé tuỳ ý, kể từ một số hạng nào đó trở đi, kí hiệu lim ư„ =0 hay u„ ->0

: n—x»+z
khi r0 -> +œ.
"3 ..

Ví dụ 1. Xét dãy số (u„ ) với u„ = mm Giải thích vì sao dãy số này có giới hạn là 0.
n

Giải

Dãy số này có giới hạn là 0, bởi vì |ư„ | = = có thê nhỏ hơn một số dương bé tuỳ ý khi n đủ lớn.
n

Chẳng hạn, đề |u„| < 0.0001 tức là Âm. , ta cần nˆ > 10 000 hay n > 100. Như vậy,

n2 10000
các số hạng của dãy kê từ số hạng thứ 101 đều có giá trị tuyệt đối nhỏ hơn 0,0001.

Chú ý. Từ định nghĩa dãy số có giới hạn 0, ta có các kết quả sau:

- lim . 0 với k là một số nguyên dương;

n—>++z: nẨ

- lim q? =0 nếu lq| < 1;

n—++z-:

„Nếu |ua|<v„ với mọi n>1và lim v„=0thì lim ư„ =0.

ñn¬+# n—>+>:

(1 _g

3} uuyện tập 1. Chứng minh rằng lim

n->»+z: kế

Š ¿oz. Nhận biết dãy số có giới hạn hữu hạn

£ —1 ⁄ #
Cho dãy số (u„ ) với u„ = _— Xét dãy số (v„) xác định bởi v„ = ư„ -1.
Tính lim vạ,.
n—»+œ

Ta nói dãy số (ư„ ) có giới hạn là số thực a khi n dần tới dương vô cực nếu lim (ư„ - a) =0,

n—+s

kí hiệu lim u„ =a hay u„ —> a khi n —> +œ.

n~»++£

TÊN cm." x
108.
K-¬-~‹ *,

<!-- tr.106 -->
2n +1 lim u„ = a khi và chỉ khi

Ví dụ 2. Xét dãy số (u„) với u„ = . Chứng minh rằng lim u„=2.  s¬:-
ú đóa lim (u„—a) =0.

Giải n—+z

2n+1)—2
Ta cóu, -2=2n+1_ 2Í n+1) n3
n n n
Do vậy lim uạ =2.
n—>»+z:
Chú ý. Nếu u, =  (c là hằng só) thì lim u„ =c.

h—>»+

>0 khi n -> +œ.

n

Luyện tập 2. Cho dãy số (u„ ) với u„ = | Chứng minh rằng lim ư„ =3.
n—>+z

Vận đụng 1. Một quả bóng cao su được thả từ độ cao 5 m xuống một mặt sàn. Sau mỗi lần

an

chạm sàn, quả bóng nảy lên độ cao bằng : độ cao trước đó. Giả sử rằng quả bóng luôn

chuyển động vuông góc với mặt sàn và quá trình này tiếp diễn vô hạn lần. Giả sử u, là
độ cao (tính bằng mét) của quả bóng sau lần nảy lên thứ n. Chứng minh rằng dãy số (u,) có
giới hạn là 0.

2. ĐỊNH LÍ VỀ GIỚI HẠN HỮU HẠN CỦA DÃY SỐ

ÿ ¿@3. Hình thành quy tắc tính giới hạn
Cho hai dãy số (u„ ) và (v„ ) với 0, =2+=, v, =3-E.

Tính và so sánh: lim (u„ +v„)và lim „+ lim vạ,.

ri >++z n—+z Hn++z-

Tổng quát, ta có các quy tắc tính giới hạn sau đây:

“

a) Nếu lim u„=avà lim v„ = b thì
n—+~ n—»+ec
lim (uy +v„ạ)=a+ b; lim (u„ -v„)=a- b;
n—»+»^ n—»+›+s
lim (uạ -v„)=a:b; lim “na - Ê (nếu bz0).
n—»+zxe n—+= Vn b
b) Nếu u„ >0 với mọi nvà lim u„ =a thì
n—+z:
a>0 và lim \u =a.
k n—>+“~= & va -)
đỗ. a4 Để tính giới hạn của dãy số dạng phân thức,
} ví dụ3. Tìm lim ——-' ta chia cả tử thức và mẫu thức cho luỹ thừa
n»+© 2n“ —† cao nhất của n, rồi áp dụng các quy tắc tính
Giải giới hạn.
Áp dụng các quy tắc tính giới hạn, ta được
š 1+1¿‡ 1 lim tr]
,Ô_ ñˆ+n+1.. n n2 n>+z nn 1
lim ——z—~“.lim An T =2:
n+z 2ˆ —'‹‡ n—»+ #—c lít [2- ;)
n n—»+œ n

106.

“*.<e

<!-- tr.107 -->
2
)} uuyện tập 5. Tìm lim XéT vì

n—>+z n+†1

3. TỔNG CỦA CẤP SỐ NHÂN LÙI VÔ HẠN

Š ¿o4. Làm quen với việc tính tổng vô hạn

Cho hình vuông cạnh 1 (đơn vị độ dài). Chia hình vuông đó

thành bốn hình vuông nhỏ bằng nhau, sau đó tô màu hình
vuông nhỏ góc dưới bên trái (H.5.2). Lặp lại các thao tác này
với hình vuông nhỏ góc trên bên phải. Giả sử quá trình trên : l

tiếp diễn vô hạn lần. Gọi ứạ, u›,..., ¿„,... lần lượt là độ dài
cạnh của các hình vuông được tô màu.

a) Tính tổng S„ =0; + u; +... + 1„,.

=— : -Ì

b) Tìm S= lim S,. Hình 5.2

nñ—»+z
Cấp số nhân vô hạn (u„ ) có công bội g với |q| < 1 được gọi là cắp số nhân lùi vô hạn.

Cho cắp số nhân lùi vô hạn (u„ ) với công bội q. Khi đó

_8(1-ø')

S=ư,+U„+...+U„ =
n 4 2 n 1-q

Vì |q| < 1 nên q” -› 0 khi n -> +œ. Do đó, ta có

lim S„ = lim |—^--|— J# d1,
h—>+z=e h—=>+~e 1-q 1-q 1-q

Giới hạn này được gọi là tổng của cấp số nhân lùi vô hạn („ ), và kí hiệu là

S=tz+U›; +...+tUn +...
Như vậy

u
S=Tc (21):

n-†
} ví dụ 4. Tính tổng S=1-.+z-g+e-| T2] +...

4 8 Mễ
Giải
Đây là tổng của cáp số nhân lùi vô hạn với , =1 và q = =S:
Do đó
S = < = L = =.
3

<!-- tr.108 -->
3 ví dụ 5s. Biểu diễn số thập phân vô hạn tuần hoàn 2,222... dưới dạng phân só.

Giài
Ta có 2,222... = 2 + 0,2+ 0,02+0,002+...<2+2--L+2.—-_¿2._L„,..
10 102 103
Đây là tống của cấp số nhân lùi vô hạn với u, =2, đ=zo nên
u 2 20
“ng “N5 TS,
10
Luyện tập 4. Tính tổng S = 2 -T :
vẹn tạp 4. g5= l3. on: xa

'} Uần dụng 2. (Giải thích nghịch lí Zeno)

Đề đơn giản, ta giả sử Achilles chạy với vận tốc 100 km/h, vận tốc của rùa là 1 km/h và
khoảng cách ban đầu a = 100 km.

a) Tính thời gian í,, fs,..., f„,... tương ứng để Achilles đi từ A, đến A;, từ A, đến A;,..., từ A„
đến A,.......

b) Tính tổng thời gian cần thiết để Achilles chạy hết các quãng đường A.A., A.A,..... A_A ...
..., tức là thời gian cần thiết để Achilles đuỏi kịp rùa.

c) Sai làm trong lập luận của Zeno là ở đâu?

4. GIỚI HẠN VÔ CỰC CỦA DÃY SỐ
} ¿os. Nhận biết giới hạn vô cực
Một loại vi khuẩn được nuôi cấy với số lượng ban đầu là 50. Sau mỗi chu kì 4 giờ, số lượng
của chúng sẽ tăng gấp đôi.
a) Dự đoán công thức tính số vi khuẩn u, sau chu kì thứ n.
b) Sau bao lâu, số lượng vi khuẩn sẽ vượt con số 10 0002

“ à
» - Dãy số (u„) được gọi là có giới hạn +œ khi n ->+z nếu u„ có thể lớn hơn một số dương

bát kì, kế từ một số hạng nào đó trở đi, kí hiệu lim u„ = + hay u„ ->+œ khi n —> +ø.

n—x»+z

° Dãy số (u„) được gọi là có giới hạn -> khi n-»+œ nếu: lim (-u„)= +, kí hiệu
n¬i#£
lim u„ =-œ hay u„ ->-œ khi n —> +.
n—>+z!:
~ J

Theo định nghĩa trên, ta có:
- _ lim nÝ =+œ, với k là số nguyên dương;

n—>»+z:

°Ò lim q” =+z, với q> 1.

fr~-»+ơz:

<!-- tr.109 -->
Liên quan đến giới hạn vô cực của dãy só, ta có một số quy tắc sau đây:

„
¬ Xe. W ¬
° Nếu lim u„=avà lim v„ = +> (hoặc lim v„ =-s) thì lim ->=0.

ñ¬+z: h~+= n—-+z= n—>+z› Vạ

_ Thi: wvr
°Ò Nếu lim uy=a>0, lim v„ =0 và v„ >0 với mọi nthì lim —z= +z.

n—+z: n—=+“~=a n—=+1z: V„ạ

° Nếu lim ưu, =+z và lim v„=a>0 thì lim ư„v„ =+œ.

n—+z: n—>+z: n¬+sz:

C

3 ví dụ 6. Tính lim (nÊ - 2n).

n—tz
Giải
xe 2 2 #L— Yấ 2 xí lÚ 8
Ta có nñ“ - 2n = n“| 1-— |. Hơn nữa lim nñ =+z và lim | 1 — |=l1.
n —>+z: n—x+z: n
Do đó, lim (nÊ - 2n) = +œ.

n—>i%

} uuyện tập 5. Tính lim (n~x/n}.

BÀI TẬP

5.1. Tìm các giới hạn sau:
2

a) lin 15+”. b) lim (\Ín2+ 2n - n).

n>+e 2ƒ]” + n—»+z

5.2. Cho hai dãy số không âm (u„) và (v„) với lim u„ =2 và lim v„ =3.

"n->+z "—»>+œ
Tìm các giới hạn sau:
2

u
a) lim T—.
)m _. b) lim .Íu„ + 2v,,.

n—++

5.3. Tìm giới hạn của các dãy số cho bởi:

2
TT la. Aêg) b) vạ =v2n? +1 n.

2n-1'
5.4. Viết các số thập phân vô hạn tuần hoàn sau đây dưới dạng phân só:
a) 1,(12) = 11218 14v b) 3,(102) = 3,102102102...

5.5. Một bệnh nhân hằng ngày phải uống một viên thuốc 150 mg. Sau ngày đầu, trước mỗi
lân uống, hàm lượng thuốc cũ trong cơ thể vẫn còn 5%. Tính lượng thuốc có trong cơ
thể sau khi uống viên thuốc của ngày thứ 5. Ước tính lượng thuốc trong cơ thể nếu bệnh

nhân sử dụng thuốc trong một thời gian dài. ă

5.6. Cho tam giác ABC vuông tại A, có AB = ñh và
góc 8 bằng ơ (H.5.3). Từ A kẻ AA, 1L BC, từ A, kẻ
A,A, L AC, sau đó lại kẻ A,A, I BC. Tiếp tục quá
trình trên, ta được đường gắp khúc vô hạn AA,AA....

Tính độ dài đường gấp khúc này theo ñ và ơ.

Hình 5.3

<!-- tr.110 -->
Em có biết? —_—

Dãy số Fibonacci và tỉ lệ vàng

Ta đã biết dãy Fibonacci cho bởi hệ thức
truy hồi: Fc† 2

U =U; =, [| 1Ị1

tủa =Ua_++uạ 29 với n>2.

Chia cả hai vế của ®) cho ư„ ; và đặt

lổi +, ˆ ,
V„ạ =——, ta có công thức
n1

V„ =†1+

n
Vn_1

Dãy (v„) có giới hạn là một số dương r thoả mãn phương trình r = 1+ _ hay tương
r

+5

s -
Đây chính là fï lệ vàng (golden ratio) được sử dụng trong kiến trúc, hội hoạ, tôn giáo, ...
Dãy Fibonacci và tỉ lệ vàng cũng xuất hiện nhiều trong thế giới tự nhiên.

đương rŸ - r -1=0. Giải phương trình này ta được r = `

Dãy số logistic
Trong sinh thái học, người ta sử dụng dãy (p„) cho bởi công thức truy hồi

Đa. = KP; (1— p„) đễ mô phỏng hệ sinh thái của một loài (động vật hoặc thực vật),
trong đó p„ là tỉ lệ giữa só lượng cá thê theo thời gian và sức chứa của môi trường,
k là hệ số phụ thuộc đặc điễm của loài và điều kiện môi trường. Dãy số này được gọi
là dãy logistic, do nhà sinh học Robert May đưa ra năm 1976. Tuỳ thuộc hệ số k và
giá trị ban đầu ø,, ta có thê dự đoán sự thay đổi của hệ trong tương lai. Đặc biệt, trong
trường hợp dãy ( p„ ) có giới hạn là một số dương, ta nói hệ sinh thái của loài là ổn định.

(Theo Stewart, Calculus, Nhà xuắt bản Cengage Learning)
