/**
 * Common English phrasal verbs (verb + adverb/preposition particle, as listed in standard
 * phrasal-verb dictionaries) with a short Vietnamese meaning, written for this app.
 * This list is the only source of phrasal-verb suggestions: a word with no entry here gets none.
 * Used to spot phrasal verbs in example sentences and to suggest them when a word is added.
 * Format: "verb particle(s)|nghĩa".
 */
const RAW = `
account for|giải thích, chiếm (tỉ lệ)
add up|cộng lại; hợp lý
back up|hỗ trợ; sao lưu
blow up|nổ tung; thổi phồng
boil down to|rốt cuộc là, quy về
break down|hỏng; phân tích ra
break into|đột nhập
break off|cắt đứt, ngừng
break out|bùng nổ, nổ ra
break up|chia tay; vỡ ra
bring about|gây ra, mang lại
bring back|mang về; gợi lại
bring down|hạ xuống, làm sụp đổ
bring in|đưa vào, áp dụng
bring out|làm nổi bật; ra mắt
bring up|nuôi dạy; nêu ra
build up|tích tụ, xây dựng dần
burn out|cháy hết; kiệt sức
call for|đòi hỏi, kêu gọi
call off|huỷ bỏ
calm down|bình tĩnh lại
carry on|tiếp tục
carry out|thực hiện, tiến hành
catch up|theo kịp
check in|làm thủ tục nhận phòng
check out|kiểm tra; trả phòng
cheer up|vui lên
clean up|dọn dẹp
come across|tình cờ gặp
come back|quay lại
come down|giảm xuống
come up|xuất hiện, nảy ra
come up with|nghĩ ra
cool down|nguội đi; bình tĩnh lại
count on|trông cậy vào
cut back|cắt giảm
cut down|cắt giảm; đốn
cut off|cắt đứt, ngắt
deal with|giải quyết, xử lý
depend on|phụ thuộc vào
die out|tuyệt chủng, mất dần
do without|xoay xở mà không cần
drop off|giảm; thả (ai) xuống
drop out|bỏ học, bỏ cuộc
end up|rốt cuộc, cuối cùng thì
fall apart|vỡ vụn, tan rã
fall behind|tụt lại phía sau
fall down|ngã xuống
figure out|tìm ra, hiểu ra
fill in|điền vào
fill out|điền (đơn)
fill up|đổ đầy
find out|tìm ra, phát hiện
focus on|tập trung vào
get along|hoà hợp
get back|lấy lại; trở về
get by|xoay xở
get in|vào; đến nơi
get off|xuống (xe)
get on|lên (xe); tiến triển
get out|ra ngoài
get over|vượt qua, khỏi (bệnh)
get rid of|loại bỏ
get up|thức dậy
give away|cho đi; tiết lộ
give back|trả lại
give in|nhượng bộ
give off|toả ra, phát ra
give out|phân phát; cạn kiệt
give up|từ bỏ
go ahead|tiến hành, cứ làm đi
go along with|đồng ý với
go back|quay lại
go down|giảm; chìm
go off|nổ; reo; hỏng
go on|tiếp tục; xảy ra
go out|ra ngoài; tắt
go over|xem lại, kiểm tra
go through|trải qua; xem kỹ
go up|tăng lên
grow up|lớn lên
hand in|nộp
hand out|phát ra
hang on|chờ một chút; bám chặt
hang out|đi chơi
hang up|cúp máy
heat up|làm nóng; nóng lên
hold back|kìm lại
hold on|chờ; giữ chặt
hold up|trì hoãn; chống đỡ
keep on|tiếp tục
keep up|duy trì; theo kịp
keep up with|theo kịp
kick off|bắt đầu
knock down|đánh đổ; phá dỡ
lay off|sa thải
lead to|dẫn đến
leave out|bỏ sót, loại ra
let down|làm thất vọng; hạ xuống
line up|xếp hàng
live on|sống nhờ vào
log in|đăng nhập
look after|chăm sóc
look at|nhìn, xem xét
look for|tìm kiếm
look forward to|mong đợi
look into|điều tra, xem xét
look out|coi chừng
look up|tra cứu
make out|hiểu ra; nhìn ra
make up|bịa ra; trang điểm; làm hoà; chiếm
make up for|bù đắp
mix up|nhầm lẫn
move on|chuyển sang việc khác
narrow down|thu hẹp
pass away|qua đời
pass on|truyền lại
pass out|ngất xỉu
pay back|trả lại (tiền)
pay off|trả hết; mang lại kết quả
pick out|chọn ra
pick up|nhặt lên; đón; học được
plug in|cắm điện
point out|chỉ ra
pull out|rút ra
put away|cất đi
put back|đặt lại chỗ cũ
put down|đặt xuống
put forward|đề xuất
put in|lắp đặt; bỏ (công sức)
put off|trì hoãn
put on|mặc vào; bật
put out|dập tắt
put together|lắp ráp
put up|dựng lên
put up with|chịu đựng
rely on|dựa vào
result in|dẫn đến
rule out|loại trừ
run into|tình cờ gặp; đâm vào
run out|cạn kiệt
run out of|hết (cái gì)
run over|cán qua; tràn
scale up|mở rộng quy mô
set off|khởi hành; kích hoạt
set out|bắt đầu; trình bày
set up|thiết lập, lắp đặt
settle down|ổn định
shut down|tắt máy, đóng cửa
slow down|chậm lại
sort out|giải quyết, sắp xếp
speed up|tăng tốc
split up|chia ra; chia tay
stand for|viết tắt của; đại diện cho
stand out|nổi bật
stand up|đứng dậy
start over|bắt đầu lại
stay up|thức khuya
step up|đẩy mạnh
stick to|bám theo, tuân thủ
switch off|tắt
switch on|bật
take after|giống (ai)
take apart|tháo rời
take away|lấy đi
take back|rút lại; trả lại
take down|ghi chép; tháo xuống
take in|tiếp thu; lừa
take off|cất cánh; cởi ra
take on|đảm nhận
take out|lấy ra
take over|tiếp quản
take up|bắt đầu (sở thích); chiếm (chỗ)
talk over|bàn bạc
tear down|phá huỷ
think over|cân nhắc
throw away|vứt đi
try on|mặc thử
try out|thử nghiệm
turn down|từ chối; vặn nhỏ
turn into|biến thành
turn off|tắt
turn on|bật
turn out|hoá ra
turn up|xuất hiện; vặn to
use up|dùng hết
wake up|thức dậy
warm up|khởi động; làm ấm
wear out|mòn; kiệt sức
wipe out|xoá sổ
work on|làm việc với, xử lý
work out|tập thể dục; tìm ra; thành công
write down|ghi lại
act up|cư xử không đúng mực; trục trặc
ask around|hỏi quanh, dò hỏi
ask out|mời đi chơi, hẹn hò
back down|rút lui, chịu thua
back off|lùi lại, thôi gây áp lực
back out|rút lui (khỏi thoả thuận)
bear out|xác nhận, chứng minh
beef up|tăng cường, củng cố
black out|mất điện; ngất đi
blow out|thổi tắt; nổ (lốp)
blow over|lắng xuống, qua đi
boot up|khởi động (máy tính)
bounce back|hồi phục nhanh
branch out|mở rộng (sang lĩnh vực mới)
break through|vượt qua, đột phá
brush up on|ôn lại, trau dồi
bump into|tình cờ gặp
burn down|cháy rụi
butt in|chen ngang, xen vào
buy out|mua lại (cổ phần)
call back|gọi lại
call in|mời đến, gọi đến
call on|kêu gọi; ghé thăm
call up|gọi điện; gọi nhập ngũ
carry over|chuyển sang, kéo dài sang
catch on|trở nên phổ biến; hiểu ra
chip in|góp tiền; góp lời
clear out|dọn sạch; rời đi
clear up|dọn dẹp; làm sáng tỏ; (trời) quang
close down|đóng cửa (hẳn)
come along|đi cùng; tiến triển
come apart|rời ra, vỡ ra
come around|tỉnh lại; đổi ý
come down with|bị (ốm)
come forward|ra mặt, đứng ra
come in|đi vào; về đích
come off|bong ra; thành công
come on|nào, cố lên; (đèn) bật
come out|ra mắt; lộ ra
come over|ghé qua
come through|vượt qua; được thông qua
cover up|che giấu, che đậy
crack down on|trấn áp, siết chặt
cross out|gạch bỏ
cut in|chen ngang
cut out|cắt ra; bỏ (thói quen)
do away with|loại bỏ, bãi bỏ
do over|làm lại
do up|cài, buộc; sửa sang
drag on|kéo dài lê thê
draw up|soạn thảo; dừng lại (xe)
dress up|ăn mặc chỉnh tề; hoá trang
drift off|ngủ thiếp đi
drop by|ghé qua
drop in|ghé thăm
dry up|cạn kiệt, khô cạn
ease off|giảm bớt, dịu đi
eat out|ăn ở ngoài
fall for|phải lòng; bị lừa
fall out|cãi nhau; rụng
fall through|thất bại, đổ bể
fend off|chống đỡ, đẩy lùi
fight back|đánh trả; kìm nén
fit in|hoà nhập; sắp xếp thời gian
follow up|theo dõi tiếp, tiếp nối
fool around|đùa cợt, làm việc vớ vẩn
freak out|hoảng loạn
gear up|chuẩn bị sẵn sàng
get across|truyền đạt được
get ahead|tiến bộ, vượt lên
get around|đi lại; lách (luật)
get around to|cuối cùng cũng làm
get away|trốn thoát; đi nghỉ
get away with|thoát tội, làm mà không bị phạt
get down to|bắt tay vào (việc)
get through|vượt qua; liên lạc được
get together|tụ tập
give rise to|gây ra, làm nảy sinh
go after|theo đuổi
go by|trôi qua
go for|chọn; nhắm tới
go in for|tham gia; thích
go without|nhịn, sống thiếu
hand over|bàn giao
hang around|la cà, quanh quẩn
head off|khởi hành; ngăn chặn
hold off|hoãn lại; cầm cự
hold out|cầm cự; chìa ra
hurry up|nhanh lên
iron out|giải quyết (vấn đề nhỏ)
jot down|ghi nhanh
keep away|tránh xa
keep back|giữ lại, che giấu
keep off|tránh, không giẫm lên
keep out|không cho vào
knock out|hạ gục; loại
lay down|đặt xuống; đề ra (quy tắc)
lay out|bày ra; thiết kế bố cục
leave behind|bỏ lại phía sau
let in|cho vào
let off|tha bổng; xả (khí)
let out|thả ra; phát ra (tiếng)
lie down|nằm xuống
light up|chiếu sáng; rạng rỡ
lock up|khoá lại; giam giữ
log off|đăng xuất
log out|đăng xuất
look around|nhìn quanh, tham quan
look back|nhìn lại (quá khứ)
look down on|coi thường
look over|xem qua, kiểm tra
look through|xem lướt
look up to|kính trọng, ngưỡng mộ
make for|hướng tới; góp phần tạo ra
map out|lên kế hoạch chi tiết
mess up|làm hỏng, làm rối
miss out|bỏ lỡ
move in|chuyển đến ở
move out|chuyển đi
note down|ghi lại
open up|mở ra; cởi mở
opt out|chọn không tham gia
pass by|đi ngang qua
pass down|truyền lại (đời sau)
phase out|loại bỏ dần
pick on|bắt nạt
piece together|ghép lại, chắp nối
pile up|chất đống, dồn lại
play down|giảm nhẹ, xem nhẹ
play up|cường điệu; trục trặc
pop up|xuất hiện bất ngờ
pull down|kéo xuống; phá dỡ
pull in|tấp vào; thu hút
pull off|làm được (việc khó)
pull over|tấp vào lề
pull through|qua khỏi, vượt qua
pull together|đoàn kết, hợp sức
push back|hoãn lại; phản đối
put across|truyền đạt
put aside|để dành; gạt sang bên
put through|nối máy; bắt trải qua
reach out|liên hệ; chìa tay giúp đỡ
read out|đọc to
ring up|gọi điện
round up|tập hợp; làm tròn lên
run away|bỏ chạy, bỏ trốn
run down|cạn (pin); chê bai
run through|xem lướt; diễn tập
rush into|vội vàng làm
sell out|bán hết
send back|gửi trả lại
send out|gửi đi, phát ra
set apart|làm khác biệt
set aside|để dành; gác lại
set back|làm chậm lại
set in|bắt đầu (và kéo dài)
show off|khoe khoang
show up|xuất hiện, có mặt
shut up|im miệng
sign in|đăng nhập; ký tên vào
sign out|đăng xuất; ký tên ra
sign up|đăng ký
sit back|ngồi thư giãn
sit down|ngồi xuống
sleep in|ngủ nướng
slip up|mắc lỗi
sort through|sàng lọc, phân loại
speak out|lên tiếng
speak up|nói to lên; lên tiếng
spell out|giải thích rõ ràng
stand by|đứng về phía; sẵn sàng
stand up for|bảo vệ, bênh vực
start off|bắt đầu
start up|khởi động; thành lập
stay in|ở nhà
stay out|ở ngoài (muộn)
step down|từ chức
step in|can thiệp
stick out|nhô ra; nổi bật
stick with|gắn bó với
stock up|tích trữ
sum up|tóm tắt
take aback|làm sửng sốt
tell apart|phân biệt
tell off|mắng
think ahead|tính trước
think through|suy nghĩ thấu đáo
think up|nghĩ ra
throw out|vứt bỏ; đuổi ra
throw up|nôn
tidy up|dọn dẹp gọn gàng
tie up|buộc chặt; bận rộn
tighten up|siết chặt
top up|nạp thêm, đổ thêm
track down|truy tìm ra
trade in|đổi (cũ lấy mới)
turn around|quay lại; xoay chuyển tình thế
turn away|quay đi; từ chối cho vào
turn back|quay lại
turn over|lật lại; chuyển giao
walk out|bỏ ra ngoài; đình công
wash up|rửa bát
watch out|coi chừng
wear off|mất dần tác dụng
weigh up|cân nhắc
wind down|thư giãn; giảm dần
wind up|kết thúc; lên dây cót
work up|gây dựng dần
wrap up|gói lại; kết thúc
write off|xoá nợ; coi như bỏ
write up|viết thành bài
zoom in|phóng to
zoom out|thu nhỏ
`;

export interface PhrasalVerb { phrase: string; verb: string; particles: string[]; meaning: string }

const seen = new Set<string>();
export const PHRASAL_VERBS: PhrasalVerb[] = RAW.trim().split('\n').filter(line => {
  const k = line.split('|')[0].trim();
  return !seen.has(k) && !!seen.add(k);
}).map(line => {
  const [phrase, meaning] = line.split('|');
  const [verb, ...particles] = phrase.trim().split(/\s+/);
  return { phrase: phrase.trim(), verb, particles, meaning: meaning.trim() };
});

/** Particles that can follow a verb to form a phrasal verb (used to spot phrasal verbs in sentences). */
export const PARTICLES = ['up', 'down', 'out', 'off', 'on', 'in', 'over', 'away', 'back', 'through', 'along', 'around', 'about', 'across', 'forward', 'apart', 'aside', 'together', 'into', 'onto'];
