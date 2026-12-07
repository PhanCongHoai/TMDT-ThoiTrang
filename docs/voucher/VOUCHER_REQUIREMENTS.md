# Đặc tả yêu cầu hệ thống voucher điện tử

## 1. Vai trò

| Vai trò | Quyền |
|---|---|
| Admin | Tạo template, xem trước khách đủ điều kiện, phát voucher, quản lý chiến dịch, xem lịch sử, thu hồi voucher chưa sử dụng |
| Customer | Xem Ví voucher, xem thông báo, dùng voucher của chính mình tại checkout |
| System | Kiểm tra điều kiện, khóa chống phát trùng, giữ/giải phóng voucher, ghi audit và trạng thái email |

## 2. Loại voucher hỗ trợ

- `PERCENT`: giảm theo phần trăm toàn đơn.
- `FIXED`: giảm số tiền cố định.
- `FREE_SHIPPING`: miễn phí vận chuyển.
- `CATEGORY_PERCENT`: giảm phần trăm trên sản phẩm thuộc danh mục chỉ định.
- `MEMBER_PERCENT`: giảm phần trăm khi hạng thành viên đạt mức yêu cầu.

Có thể đặt giá trị đơn tối thiểu, mức giảm tối đa, thời gian hiệu lực, danh mục/hạng thành viên và giới hạn phát hành.

## 3. Nghiệp vụ phát voucher

### Phát thủ công

Admin chọn một hoặc nhiều khách hàng, mẫu voucher, số lượng mỗi khách, thời gian hiệu lực, lý do và nội dung thông báo. Hệ thống preview trước danh sách đủ điều kiện; sau khi xác nhận tạo một batch và xử lý theo transaction.

### Phát theo chiến dịch

Admin tạo chiến dịch gắn với template, điều kiện lọc và logic `AND/OR`. Điều kiện hiện có: tìm kiếm, hạng thành viên, chi tiêu tối thiểu, số đơn tối thiểu, ngày mua gần nhất, phân khúc `NEW`, `OLD`, `VIP`, `NO_PURCHASE`, `COMPLETED_ORDER`. Chiến dịch có trạng thái draft/scheduled/active/paused/completed/cancelled.

## 4. Quy tắc chống lỗi nghiệp vụ

- Không phát quá `issuance_limit` của template.
- Không phát lặp voucher tương tự cho cùng customer nếu `allow_repeat = false`.
- Không chấp nhận template bị khóa, hết hạn hoặc không active.
- Không cho customer xem/validate voucher của customer khác.
- Chỉ voucher `AVAILABLE` trong thời gian hiệu lực mới được dùng.
- Một đơn hàng không dùng đồng thời public coupon và wallet voucher.
- Tính giảm giá từ dữ liệu sản phẩm ở backend, không tin giá frontend.
- Voucher được reserve trong checkout và consume một lần khi order được tạo.
- Retry cùng idempotency key trả lại batch cũ, không phát thêm.
- Thu hồi chỉ áp dụng voucher chưa sử dụng và lưu actor/lý do.

## 5. Phi chức năng

- API sử dụng parameterized query.
- Các thao tác nhạy cảm yêu cầu JWT và admin role tương ứng.
- Các batch ghi trạng thái, số lượng thành công/thất bại và audit.
- Không làm thay đổi API coupon công khai hiện có.
- Migration chạy lặp lại an toàn và không xóa dữ liệu hiện hữu.

