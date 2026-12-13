/**
 * Common English phrasal verbs with a short Vietnamese meaning, written for this app.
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
`;

export interface PhrasalVerb { phrase: string; verb: string; particles: string[]; meaning: string }

export const PHRASAL_VERBS: PhrasalVerb[] = RAW.trim().split('\n').map(line => {
  const [phrase, meaning] = line.split('|');
  const [verb, ...particles] = phrase.trim().split(/\s+/);
  return { phrase: phrase.trim(), verb, particles, meaning: meaning.trim() };
});

/** Particles that can follow a verb to form a phrasal verb (used with Datamuse to find ones not in the list). */
export const PARTICLES = ['up', 'down', 'out', 'off', 'on', 'in', 'over', 'away', 'back', 'through', 'along', 'around', 'about', 'across', 'forward', 'apart', 'aside', 'together', 'into', 'onto'];
