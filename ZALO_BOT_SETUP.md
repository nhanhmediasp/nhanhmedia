# Kết nối Zalo Bot

## Cập nhật database khi triển khai

Chạy `npx prisma migrate deploy` và `npx prisma generate` trước khi khởi động phiên bản mới.
Migration `20261026000000_add_zalo_bot` chỉ bổ sung cột vào `website_settings`;
thông báo Zalo mặc định tắt. Không chạy seed trên database đang sử dụng.

## Thiết lập

1. Tạo bot theo https://bot.zaloplatforms.com/docs/create-bot/ và nhận Bot Token trên Zalo.
2. Mở **Tùy chỉnh Website → Zalo Bot**, nhập token và chọn **Lưu cấu hình Zalo**.
3. Chọn **Kiểm tra bot** để xác nhận token.
4. Truy cập website qua domain HTTPS công khai, cấu hình `NEXT_PUBLIC_APP_URL`
   đúng domain này, sau đó chọn **Đăng ký webhook**. URL nhận sự kiện:
   `https://your-domain.com/api/webhooks/zalo`.
5. Chọn **Tạo mã liên kết**, gửi nguyên lệnh `/connect ...` trong cuộc trò chuyện
   riêng với bot. Mã hết hạn sau 10 phút, chỉ sử dụng được một lần; mã mới thay mã cũ.
6. Tài khoản nhận tin tự cập nhật trong giao diện. Bật thông báo, lưu cấu hình,
   chọn **Gửi tin thử**.

Bot gửi thông báo đơn hàng mới, thanh toán SePay khớp/chưa khớp đơn, nhắc hạn đơn
hàng, dự án mới và nhắc hạn dự án qua các luồng hiện có. Các nhắc hạn được gửi khi
cron tạo thông báo mới; không gửi bù những thông báo trước thời điểm kết nối bot.

## Vận hành

- Cấu hình Zalo lưu riêng; nút **Lưu thay đổi** của website không thay cấu hình này.
- Có thể gửi tin thử khi thông báo tự động đang tắt.
- Token và secret webhook không trả về trình duyệt dưới dạng thật. Secret được
  sinh tự động; Zalo gửi trong header `X-Bot-Api-Secret-Token`.
- Đổi/xóa token sẽ xóa người nhận và mã liên kết đang chờ. Sau khi đổi token,
  đăng ký lại webhook và liên kết lại tài khoản.
- Tắt thông báo để dừng tin tự động. **Hủy liên kết** để bỏ tài khoản nhận tin;
  **Gỡ webhook** để dừng nhận sự kiện. Đây là các thao tác độc lập.
- Tin Zalo dùng văn bản thường từ nội dung thông báo hiện có, chia phần tối đa
  2.000 UTF-16 code units, giữ nguyên ký tự emoji. Chưa có trình chỉnh sửa mẫu tin.
- Chưa hỗ trợ chat nhóm, gửi theo số điện thoại, hoặc chat tạo đơn trên Zalo.
- Hai kênh bot được gửi độc lập. Không tự gửi lại sau timeout để tránh thông báo
  trùng khi Zalo đã nhận tin nhưng kết nối trả về bị gián đoạn. Lỗi gửi Zalo
  được ghi vào log server, không làm thất bại nghiệp vụ chính.
- Bản sao lưu website bao gồm cấu hình Zalo vì nằm trong `WebsiteSettings`;
  cần bảo vệ file backup như các cấu hình tích hợp khác.

## Kiểm tra

`npm run test:zalo`: kiểm tra API bằng mock, che bí mật, webhook,
mã liên kết một lần/hết hạn, gửi độc lập và chia tin dài. Không gọi Zalo thật
và không ghi database thật.
