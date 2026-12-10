# Nguồn dữ liệu cấp độ CEFR (`cefr-words.json`)

`cefr-words.json` được tạo bằng `node scripts/build-cefr.mjs <thư mục CSV>` từ hai danh sách của
[Open Language Profiles – olp-en-cefrj](https://github.com/openlanguageprofiles/olp-en-cefrj):

| File | Cấp | Bản quyền / giấy phép |
|---|---|---|
| `cefrj-vocabulary-profile-1.5.csv` | A1–B2 (7.799 mục) | © Tono Laboratory, Tokyo University of Foreign Studies. Được dùng miễn phí cho nghiên cứu và thương mại, với điều kiện trích dẫn nguồn. |
| `octanove-vocabulary-profile-c1c2-1.0.csv` | C1–C2 (2.136 mục) | Octanove Labs, [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/). |

Trích dẫn:

- The CEFR-J Wordlist Version 1.5. Compiled by Yukio Tono, Tokyo University of Foreign Studies. Retrieved from http://www.cefr-j.org/download.html
- Octanove Vocabulary Profile C1/C2 Version 1.0. Octanove Labs. https://github.com/openlanguageprofiles/olp-en-cefrj

Vì phần C1–C2 theo CC BY-SA 4.0, bản thân file `cefr-words.json` (dữ liệu phái sinh) cũng phát hành theo
CC BY-SA 4.0. Mã nguồn của ứng dụng không bị ảnh hưởng.

Định dạng: `{ "từ": "n3v4" }` — chữ cái là từ loại (n danh, v động, j tính, r trạng, p giới, c liên,
d hạn định, o đại, u số, i thán, x khác), chữ số là cấp (1 = A1 … 6 = C2). Từ có nhiều cách viết
(`analyze/analyse`) được tách thành từng khoá; khi một từ có ở cả hai danh sách, giữ cấp thấp nhất cho mỗi từ loại.

Không dùng Oxford 3000/5000 hay English Vocabulary Profile (Cambridge) vì hai danh sách đó giữ bản quyền và
không cho phép đóng gói lại dữ liệu.
