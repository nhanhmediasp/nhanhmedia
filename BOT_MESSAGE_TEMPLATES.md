# Mẫu tin thông báo Zalo / Telegram

Mở **Tùy chỉnh Website → Mẫu tin Bot**. Chọn kênh Zalo hoặc Telegram rồi chọn
loại thông báo. Mỗi loại có mẫu và trạng thái bật/tắt độc lập theo kênh.

Các sự kiện hỗ trợ: đơn hàng mới trên web, thanh toán SePay đã khớp/chưa khớp,
đơn sắp hết hạn/đã hết hạn, dự án mới/sắp tới hạn/quá hạn. Các trả lời lệnh
và tin tạo đơn trong cuộc trò chuyện Telegram không thuộc các mẫu này.

## Sử dụng

- Nhập văn bản, xuống dòng, emoji; dùng các nút biến để chèn tại vị trí con trỏ.
  Mẫu là văn bản thường, không thực thi JavaScript, HTML hoặc Markdown.
- Chỉ các biến hiển thị dưới mẫu hiện tại mới hợp lệ. Giá trị thiếu hiển thị `—`;
  số 0 vẫn được hiển thị. Ngày giờ dùng múi giờ Việt Nam.
- Xem trước và gửi thử dùng dữ liệu minh họa. Gửi thử có nhãn riêng và gửi tới
  tài khoản admin đã cấu hình của kênh đó, không gửi tới khách hàng.
- **Lưu mẫu** áp dụng mẫu hiện tại. Bản nháp của các kênh/sự kiện khác vẫn giữ
  trong phiên chỉnh sửa này. Tải lại hoặc rời trang sẽ bỏ các bản chưa lưu.
- **Khôi phục mặc định** đưa nội dung và công tắc về mặc định trong bản nháp;
  cần bấm Lưu mẫu để áp dụng. Chưa có bản tùy chỉnh thì tự dùng mẫu mặc định.
- Tắt mẫu chỉ dừng sự kiện đó trên kênh tương ứng. Công tắc Zalo Bot vẫn quyết
  định việc gửi tự động của toàn bộ kênh Zalo. Gửi thử không bị công tắc tự động chặn.
- Mẫu tối đa 4.000 ký tự UTF-16. Tin đã điền dữ liệu tối đa 16.000 ký tự;
  tin dài được chia thành các phần tối đa 2.000 (Zalo) / 4.096 (Telegram), giữ
  nguyên các cặp surrogate của emoji. Không cắt HTML vì nội dung là văn bản thường.
- Mẫu mới chỉ áp dụng cho các thông báo phát sinh sau đó. Không gửi bù các nhắc hạn
  đã được cron đánh dấu trước đó. Lịch và chống trùng nhắc hạn hiện có được giữ lại.

## Triển khai

Migration `20261026010000_add_bot_message_templates` chỉ thêm bảng
`bot_message_templates`, không thay đổi dữ liệu nghiệp vụ hay token bot.

```bash
npm ci --include=dev
npx prisma migrate deploy
npm run build
# Restart đúng Node Project / tiến trình PM2 sau khi build thành công.
```

Backup JSON mới có phiên bản 2, bao gồm bảng mẫu tin. Ứng dụng vẫn đọc được
backup phiên bản 1; khi khôi phục bản cũ chưa có mẫu tin, các mẫu trở về mặc định.
Không dùng bản ứng dụng cũ để khôi phục backup phiên bản 2.

Kiểm tra bằng `npm run test:bot-templates` và `npm run test:zalo`. Các bài test
dùng mock cho database và API bot, không gửi tin thật hoặc ghi database production.
