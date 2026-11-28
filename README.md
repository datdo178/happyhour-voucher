# Tra voucher quà game Happy Hour

Trang web để mọi người xem số tiền mình thực nhận khi đổi voucher Got It ở từng brand. Trang chỉ để tra cứu,
không lưu gì. Lựa chọn brand được thu bằng một Google Sheet nội bộ do BTC gửi, có sẵn danh sách team.

Repo công khai nhưng không chứa tên ai: chỉ có tên team, tiền thưởng và danh sách brand.

## Cách hoạt động

- `index.html`: trang tra cứu. Đọc đợt từ link (`?e=Happy+Hour+%2338&t=1_600k_12.4_900k_11`:
  "Team 1" ghi là `1`, 600.000 ghi là `600k`, các team cách nhau bằng dấu chấm),
  đọc `brands.csv`, rồi tính số tiền thực nhận bằng `lib/voucher.js`. Tiêu đề trang là tên đợt nhập ở trang setup.
  Link kiểu cũ (`t=Team 1|600000|12`) vẫn mở được. Repo không lưu đợt nào: mở trang không có link đợt thì
  người xem tự nhập số tiền mỗi bạn.
- `setup.html`: trang tạo đợt. Mọi xử lý chạy trong trình duyệt, không gửi đi đâu.

## Tạo đợt mới

1. Mở `setup.html` trên trang (ví dụ https://datdo178.github.io/happyhour-voucher/setup.html).
2. Nhập tên đợt, dán danh sách team (định dạng "Team 1 (12)" rồi mỗi member một dòng).
3. Nhập tiền thưởng cho từng team; để trống nếu team đó không nhận quà.
4. Bấm "Tạo link và file sheet": trang đưa link tra cứu và tải về file sheet có sẵn tên member, ô chọn
   brand và link tra cứu ở đầu sheet.
5. Tải sheet lên Google Drive, chia sẻ trong nội bộ rồi gửi link sheet cho mọi người. Mọi người mở sheet, bấm link
   ở đầu sheet để tra giá, rồi quay lại sheet chọn brand. Repo không cần sửa gì.

Mọi trang đều có thanh liên kết ở đầu trang: Tra cứu voucher, Tạo đợt mới, Đồng bộ brand, Hướng dẫn.

Khi có người chọn "Không nhận", sheet tự tính lại số tiền mỗi người. Muốn trang tra cứu khớp, tạo lại link
với số người đã trừ.

## Sửa brand và mệnh giá

Mọi brand nằm trong `brands.csv`, dùng chung cho mọi đợt. Sửa thẳng trên GitHub hoặc mở bằng Excel.

| Cột | Ý nghĩa |
| --- | --- |
| `brand` | Tên hiển thị. Giữ giống danh sách thả xuống trong sheet để mọi người chọn đúng |
| `type` | `flexible`: đổi theo bội số 1.000 đ (làm tròn xuống hàng nghìn). `fixed`: chỉ có mệnh giá cố định |
| `denominations` | Chỉ với `fixed`: các mệnh giá cách nhau bằng dấu cách, ví dụ `10k 20k 50k 100k` |
| `checked` | Ngày kiểm tra mệnh giá lần gần nhất, để biết dòng nào còn đáng tin |
| `source` | Trang của brand trên gotit.vn. Mệnh giá (nếu Got It có ghi) nằm trong mục "Điều khoản chi tiết" |
| `note` | Ghi chú hiện dưới brand `fixed`, ví dụ cách nhận voucher Grab |

Với brand `fixed`, trang chọn tổ hợp mệnh giá có tổng lớn nhất không vượt quá số tiền của mỗi người,
ít voucher nhất khi bằng nhau.

## Cập nhật danh sách brand từ Got It

`brands.csv` chứa mọi brand trên https://www.gotit.vn/brands/all (khoảng 300).

**Cách nhanh: nút trên GitHub.** Vào tab Actions của repo, chọn "Đồng bộ brand từ Got It", bấm "Run workflow".
Khoảng hai phút sau `brands.csv` và ngày đồng bộ ở cuối trang tra cứu được cập nhật; bảng tóm tắt của lần chạy
liệt kê brand thêm mới, brand đổi mệnh giá và dòng sửa tay khác số Got It. Workflow cũng tự chạy ngày 1 hằng tháng.
Nếu Got It chặn hoặc đổi trang, lần chạy báo lỗi và không ghi gì.

**Cách dự phòng: chạy trong trình duyệt**, khi nút trên GitHub bị Got It chặn:

1. Mở https://www.gotit.vn/brands/all trên trình duyệt, mở console của trình duyệt (developer tools),
   dán toàn bộ `scripts/gotit-scrape.browser.js` rồi Enter. Khoảng một phút sau trình duyệt tải về `gotit-brands.json`.
2. Chạy lệnh gộp (thêm `--dry-run` để chỉ xem thay đổi, không ghi file):

```bash
node scripts/merge-brands.js ~/Downloads/gotit-brands.json
```

Lệnh gộp làm như sau:

- Brand có câu "mệnh giá: …" trong "Điều khoản chi tiết" thành `fixed` với đúng các mệnh giá đó, ghi chú
  "Theo điều khoản Got It". Số Got It công bố khớp với màn hình tách voucher (đã đối chiếu với Grab).
- Brand không ghi mệnh giá thành `flexible`, cột `checked` để trống: trang hiện nó trong nhóm "Chưa rõ mệnh giá".
- Dòng có ghi chú hoặc ngày kiểm tra do người viết (ví dụ thẻ cào, Bách hoá xanh) được giữ nguyên, không bị ghi đè.
  Lệnh in ra những dòng này nếu số Got It công bố khác với số đã sửa tay.
- Brand không còn trên Got It vẫn được giữ, và được in ra để người xem quyết định xoá hay không.

Brand không ghi mệnh giá thì lấy theo lần tách thực tế: sửa `type`/`denominations`, ghi ngày vào `checked`
và lý do vào `note`, để lần lấy sau không ghi đè.

Sheet thu lựa chọn lấy danh sách thả xuống từ cột `brand` của file này, nên tên brand ở hai nơi luôn khớp.

## Thiết lập lần đầu

1. Tạo repo public, đẩy code lên nhánh `main`.
2. Settings → Pages: deploy from branch `main`, thư mục `/ (root)`.
3. Sửa `site.json` nếu tên repo khác `datdo178/happyhour-voucher` (chỉ dùng khi xem trên máy;
   trên GitHub Pages trang tự lấy tên repo từ địa chỉ).

## Chạy thử trên máy

```bash
python3 -m http.server 8000
```

```bash
node --test tests/*.test.js
```
