/**
 * Hand-made collocation patterns for words whose meaning changes with what follows them
 * ("get + adj" = trở nên, "get + place" = đến). Every other word gets patterns built automatically
 * from its Datamuse collocations (see src/lib/patterns.ts).
 *
 * Format of one pattern: "LABEL | slot | nghĩa | phrase=nghĩa; phrase=nghĩa"
 * - LABEL uses ~ for the word itself: "~ + ADJ".
 * - slot (optional): the automatic slot whose suggestions join this pattern (after-adj, after-n, after-place,
 *   after-ving, after-ved, before-adv...). Leave it empty when the pattern has only the listed phrases.
 */
export const PATTERN_SOURCE: Record<string, string[]> = {
  get: [
    '~ + ADJ | after-adj | trở nên | get better=tốt lên; get ready=chuẩn bị sẵn sàng; get warmer=ấm lên; get stronger=mạnh lên',
    '~ + PLACE | after-place | đến, tới, về | get home=về đến nhà; get to school=đến trường; get to work=đến chỗ làm; get there=đến đó',
    '~ + V3 | after-ved | được / bị (thay cho be) | get married=kết hôn; get dressed=mặc quần áo; get started=bắt đầu; get promoted=được thăng chức',
    '~ + N | after-n | nhận được, có được, lấy | get a job=có được việc làm; get a gift=nhận quà; get a chance=có cơ hội; get information=lấy thông tin',
    '~ + TO V | | có dịp, được (làm gì) | get to know=dần quen biết; get to see=được xem; get to travel=có dịp đi du lịch',
    '~ + O + ADJ / V3 | | làm cho (cái gì) | get the work done=làm xong việc; get everything ready=chuẩn bị mọi thứ sẵn sàng',
  ],
  make: [
    '~ + N | after-n | làm ra, tạo ra, đưa ra | make a cake=làm bánh; make a plan=lập kế hoạch; make a decision=đưa ra quyết định; make progress=tiến bộ',
    '~ + O + ADJ | | làm cho (ai / cái gì) trở nên | make someone happy=làm ai đó vui; make it clear=làm cho rõ ràng; make life easier=làm cuộc sống dễ dàng hơn',
    '~ + O + V | | khiến, làm cho (ai) làm gì | make him laugh=làm anh ấy cười; make me smile=khiến tôi mỉm cười',
  ],
  take: [
    '~ + THỜI GIAN | | mất (bao lâu) | take an hour=mất một giờ; take time=cần thời gian; take a few minutes=mất vài phút',
    '~ + PHƯƠNG TIỆN | | đi (bằng xe gì) | take a bus=đi xe buýt; take a taxi=đi taxi; take the train=đi tàu',
    '~ + N (hành động) | after-n | thực hiện (một việc) | take a photo=chụp ảnh; take a break=nghỉ giải lao; take a walk=đi dạo; take notes=ghi chép',
  ],
  have: [
    '~ + BỮA ĂN / ĐỒ UỐNG | | ăn, uống | have breakfast=ăn sáng; have lunch=ăn trưa; have a coffee=uống cà phê',
    '~ + N (trải nghiệm) | after-n | có, trải qua | have fun=vui vẻ; have a good time=có khoảng thời gian vui; have a rest=nghỉ ngơi; have a chat=trò chuyện',
    '~ + O + V3 | | nhờ (người khác) làm | have my hair cut=đi cắt tóc; have the car repaired=đem xe đi sửa',
    '~ + TO V | | phải (làm gì) | have to study=phải học; have to go=phải đi',
  ],
  do: [
    '~ + N (công việc) | after-n | làm (việc, nhiệm vụ) | do homework=làm bài tập; do research=nghiên cứu; do exercise=tập thể dục; do the dishes=rửa bát',
    '~ + SB + A FAVOUR | | giúp (ai) một việc | do me a favour=giúp tôi một việc',
    '~ + ONE\'S BEST | | cố gắng hết sức | do my best=cố gắng hết sức',
  ],
  go: [
    '~ + PLACE | after-place | đi (đến đâu) | go home=về nhà; go to school=đi học; go abroad=ra nước ngoài; go to bed=đi ngủ',
    '~ + V-ING | after-ving | đi (làm hoạt động gì) | go swimming=đi bơi; go shopping=đi mua sắm; go camping=đi cắm trại; go fishing=đi câu cá',
    '~ + ADJ | after-adj | trở nên (thường là thay đổi) | go green=chuyển sang xanh; go quiet=trở nên yên lặng; go viral=lan truyền mạnh',
  ],
  come: [
    '~ + PLACE | after-place | đến, tới | come home=về nhà; come here=đến đây; come to class=đến lớp',
    '~ + ADJ | after-adj | trở thành | come true=thành sự thật; come alive=trở nên sống động',
    '~ + TO V | | dần dần (nhận ra, hiểu) | come to realize=dần nhận ra; come to understand=dần hiểu ra',
  ],
  keep: [
    '~ + ADJ | after-adj | giữ, vẫn ở (trạng thái) | keep calm=giữ bình tĩnh; keep warm=giữ ấm; keep fit=giữ dáng; keep quiet=giữ im lặng',
    '~ + V-ING | after-ving | cứ, tiếp tục (làm gì) | keep going=tiếp tục; keep trying=cứ cố gắng; keep learning=không ngừng học',
    '~ + O + ADJ | | giữ cho (cái gì) | keep the room clean=giữ phòng sạch; keep it simple=giữ cho đơn giản',
    '~ + N | after-n | giữ (lời, bí mật...) | keep a promise=giữ lời hứa; keep a secret=giữ bí mật; keep a diary=viết nhật ký',
  ],
  become: [
    '~ + ADJ | after-adj | trở nên | become famous=trở nên nổi tiếng; become popular=trở nên phổ biến; become stronger=trở nên mạnh hơn',
    '~ + N | after-n | trở thành | become an engineer=trở thành kỹ sư; become a teacher=trở thành giáo viên; become friends=trở thành bạn bè',
  ],
  turn: [
    '~ + ADJ / MÀU | after-adj | chuyển sang, trở nên | turn green=chuyển sang màu xanh; turn red=đỏ lên; turn cold=trở lạnh',
    '~ + INTO + N | | biến thành | turn into a butterfly=biến thành bướm; turn ideas into action=biến ý tưởng thành hành động',
  ],
  feel: [
    '~ + ADJ | after-adj | cảm thấy | feel happy=cảm thấy vui; feel better=thấy khá hơn; feel relaxed=thấy thư thái',
    '~ + LIKE + V-ING | | muốn (làm gì) | feel like dancing=muốn nhảy; feel like going out=muốn ra ngoài',
  ],
  look: [
    '~ + ADJ | after-adj | trông, có vẻ | look happy=trông vui; look great=trông tuyệt; look healthy=trông khoẻ mạnh',
    '~ + AT + N | | nhìn vào | look at the sky=nhìn bầu trời; look at the picture=nhìn bức tranh',
    '~ + FOR + N | | tìm kiếm | look for a job=tìm việc; look for information=tìm thông tin',
  ],
  give: [
    '~ + N (hành động) | after-n | đưa ra, thực hiện | give a speech=phát biểu; give advice=cho lời khuyên; give a presentation=thuyết trình; give a hand=giúp một tay',
    '~ + SB + STH | | đưa / tặng (ai cái gì) | give her a gift=tặng cô ấy món quà; give me a call=gọi cho tôi',
  ],
  pay: [
    '~ + N | after-n | dành, trả | pay attention=chú ý; pay a visit=ghé thăm; pay a compliment=khen ngợi',
    '~ + FOR + N | | trả tiền cho | pay for lunch=trả tiền bữa trưa; pay for the tickets=trả tiền vé',
  ],
  catch: [
    '~ + PHƯƠNG TIỆN | | bắt kịp (xe) | catch a bus=bắt xe buýt; catch the train=bắt kịp tàu',
    '~ + N | after-n | bắt, đón (được) | catch a fish=bắt cá; catch the ball=bắt bóng; catch a glimpse=thoáng thấy',
  ],
  run: [
    '~ + N (tổ chức) | after-n | điều hành, quản lý | run a business=điều hành doanh nghiệp; run a company=quản lý công ty; run a test=chạy thử',
    '~ + ADJ | after-adj | trở nên (dần cạn, ít) | run low=sắp hết; run short=thiếu dần',
  ],
  fall: [
    '~ + ADJ | after-adj | rơi vào (trạng thái) | fall asleep=ngủ thiếp đi; fall silent=im lặng',
    '~ + IN LOVE | | phải lòng, yêu | fall in love=yêu',
  ],
  stay: [
    '~ + ADJ | after-adj | vẫn, giữ (trạng thái) | stay calm=giữ bình tĩnh; stay healthy=giữ sức khoẻ; stay focused=giữ tập trung',
    '~ + PLACE | after-place | ở lại | stay home=ở nhà; stay here=ở lại đây',
  ],
  save: [
    '~ + TIỀN / THỜI GIAN | after-n | tiết kiệm | save money=tiết kiệm tiền; save time=tiết kiệm thời gian; save energy=tiết kiệm năng lượng',
  ],
  spend: [
    '~ + THỜI GIAN + V-ING | | dành (thời gian) làm gì | spend time reading=dành thời gian đọc sách; spend an hour practising=dành một giờ luyện tập',
    '~ + TIỀN + ON + N | | tiêu (tiền) vào | spend money on books=tiêu tiền vào sách',
  ],
  stop: [
    '~ + V-ING | after-ving | ngừng (làm gì) | stop talking=ngừng nói; stop working=ngừng làm việc',
    '~ + TO V | | dừng lại để (làm gì) | stop to rest=dừng lại để nghỉ; stop to talk=dừng lại để nói chuyện',
  ],
  remember: [
    '~ + V-ING | after-ving | nhớ là đã (làm gì) | remember meeting her=nhớ đã gặp cô ấy',
    '~ + TO V | | nhớ phải (làm gì) | remember to call=nhớ gọi điện; remember to smile=nhớ mỉm cười',
  ],
  try: [
    '~ + TO V | | cố gắng (làm gì) | try to learn=cố gắng học; try to help=cố gắng giúp',
    '~ + V-ING | after-ving | thử (làm gì) | try cooking=thử nấu ăn; try swimming=thử bơi',
  ],
  help: [
    '~ + SB + (TO) V | | giúp (ai) làm gì | help me learn=giúp tôi học; help them grow=giúp họ phát triển',
    '~ + V | | góp phần (làm gì) | help improve=giúp cải thiện; help reduce=giúp giảm bớt',
  ],
};
