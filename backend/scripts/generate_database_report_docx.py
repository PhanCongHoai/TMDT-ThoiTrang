"""Generate a Vietnamese database inventory and redundancy review report.

The input snapshot is produced by database/inspect_schema_snapshot.js against the
live SQL Server database.  The report deliberately distinguishes physical tables
from business tables so SSMS's sysdiagrams table is not mistaken for application data.
"""

import json
import os
import re
from collections import defaultdict
from datetime import datetime

from docx import Document
from docx.enum.section import WD_ORIENT
from docx.enum.table import WD_ALIGN_VERTICAL, WD_TABLE_ALIGNMENT
from docx.enum.text import WD_ALIGN_PARAGRAPH
from docx.oxml import OxmlElement, parse_xml
from docx.oxml.ns import nsdecls, qn
from docx.shared import Inches, Pt, RGBColor


ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), "../.."))
SNAPSHOT_PATH = os.environ.get(
    "AURALIE_SCHEMA_SNAPSHOT",
    os.path.join(ROOT, "database", "schema_snapshot.generated.json"),
)
OUTPUT_PATH = os.environ.get(
    "AURALIE_DB_REPORT_OUTPUT",
    os.path.join(ROOT, "DOC", "Bao_Cao_CSDL_AURALIE_Day_Du_2026-12-20.docx"),
)

NAVY = "1F4E78"
BLUE = "D9EAF7"
LIGHT = "F6F9FC"
GOLD = "B8860B"
RED = "FCE4D6"
GREEN = "E2F0D9"
GRAY = "666666"


GROUPS = [
    ("Danh tính, phân quyền & phiên truy cập", [
        "roles", "users", "account_status_history", "membership_history", "user_sessions"
    ]),
    ("Danh mục, sản phẩm, thuộc tính động & tồn kho", [
        "categories", "category_attributes", "products", "product_attribute_values",
        "product_variants", "product_images", "inventory_imports", "inventory_import_lines",
        "inventory_import_history", "inventory_movements", "inventory_units",
        "inventory_unit_allocations", "inventory_unit_events", "ProductInventorySnapshots"
    ]),
    ("Giỏ hàng, đơn hàng, thanh toán & đối soát", [
        "orders", "order_items", "coupons", "payment_transactions",
        "sepay_checkout_sessions", "sepay_checkout_transfers",
        "sepay_unmatched_transactions", "refund_records", "order_status_history",
        "abandoned_carts", "wishlists"
    ]),
    ("Nội dung, liên hệ & đánh giá", [
        "blogs", "contact_inquiries", "newsletter_subscribers", "product_reviews", "review_likes"
    ]),
    ("Trợ lý AI & tìm kiếm hình ảnh", [
        "ai_chat_sessions", "ai_chat_messages", "ai_image_embeddings"
    ]),
    ("Tracking & phân tích hành vi", [
        "tracking_consents", "user_events", "user_search_history",
        "product_interactions", "user_behavior_daily"
    ]),
    ("Dự báo nhu cầu & quản trị vòng đời ML", [
        "ProductDailyMetrics", "ProductForecasts", "MLModelVersions",
        "MLTrainingLogs", "MLMonitoringAlerts"
    ]),
    ("Voucher, chiến dịch & phát hành mã", [
        "voucher_templates", "voucher_campaigns", "voucher_issuance_batches",
        "voucher_issuance_recipients", "customer_vouchers", "voucher_notifications",
        "voucher_email_deliveries", "voucher_audit_logs"
    ]),
    ("Kỹ thuật SQL Server / không thuộc nghiệp vụ", ["sysdiagrams"]),
]

TABLE_INFO = {
    "roles": ("Vai trò người dùng", "Danh mục vai trò dùng để phân quyền, ví dụ ADMIN và CUSTOMER."),
    "users": ("Tài khoản người dùng", "Lưu thông tin đăng nhập, hồ sơ, hạng thành viên, điểm và trạng thái tài khoản."),
    "account_status_history": ("Lịch sử trạng thái tài khoản", "Lưu dấu vết khóa/mở khóa hoặc thay đổi trạng thái tài khoản, phục vụ kiểm toán."),
    "membership_history": ("Lịch sử hạng thành viên", "Lưu các lần thay đổi hạng VIP của người dùng và lý do thay đổi."),
    "user_sessions": ("Phiên truy cập người dùng", "Lưu phiên truy cập của người dùng đã đăng nhập hoặc khách ẩn danh cùng nguồn truy cập và thiết bị."),
    "categories": ("Danh mục sản phẩm", "Phân loại sản phẩm thời trang và trạng thái hiển thị của danh mục."),
    "category_attributes": ("Định nghĩa thuộc tính theo danh mục", "Khai báo tên, kiểu dữ liệu, tùy chọn và mức bắt buộc của thuộc tính riêng cho từng danh mục."),
    "products": ("Sản phẩm", "Lưu thông tin chung của sản phẩm, giá niêm yết, thuộc tính thời trang, danh mục và trạng thái bán."),
    "product_attribute_values": ("Giá trị thuộc tính động của sản phẩm", "Lưu dữ liệu thực tế của các thuộc tính được khai báo trong category_attributes cho từng sản phẩm."),
    "product_variants": ("Biến thể sản phẩm / SKU", "Lưu đơn vị bán cụ thể theo kích thước, màu sắc, SKU, giá riêng và tồn kho."),
    "product_images": ("Hình ảnh sản phẩm", "Lưu thư viện hình ảnh và cờ ảnh đại diện cho từng sản phẩm."),
    "inventory_imports": ("Phiếu/nhật ký nhập kho theo lô", "Lưu tổng quan từng lô nhập: nhà cung cấp, số lượng, chi phí và người thực hiện."),
    "inventory_movements": ("Sổ biến động tồn kho", "Lưu từng biến động nhập, xuất, giữ, giải phóng hoặc điều chỉnh tồn kho theo biến thể."),
    "ProductInventorySnapshots": ("Ảnh chụp tồn kho theo ngày", "Lưu tồn kho lịch sử theo sản phẩm và ngày để phân tích, đối soát và dự báo."),
    "inventory_import_lines": ("Chi tiết dòng nhập kho", "Liên kết từng phiếu nhập với biến thể/SKU, số lượng và giá vốn của dòng hàng."),
    "inventory_import_history": ("Lịch sử phiếu nhập kho", "Lưu các lần tạo, cập nhật hoặc thay đổi trạng thái của phiếu nhập kho."),
    "inventory_units": ("Đơn vị hàng hóa trong kho", "Theo dõi từng đơn vị hàng hóa hoặc serial được nhập vào kho và gắn với biến thể sản phẩm."),
    "inventory_unit_allocations": ("Phân bổ đơn vị hàng hóa", "Ghi nhận đơn vị hàng hóa nào được giữ hoặc xuất cho đơn hàng và dòng đơn hàng cụ thể."),
    "inventory_unit_events": ("Sự kiện đơn vị hàng hóa", "Lưu lịch sử nhập, giữ, xuất, trả hoặc điều chỉnh của từng đơn vị hàng hóa trong kho."),
    "orders": ("Đơn hàng", "Lưu thông tin tổng quát của đơn, người mua, giao nhận, trạng thái đơn và trạng thái thanh toán."),
    "order_items": ("Chi tiết đơn hàng", "Lưu các dòng sản phẩm đã mua, số lượng, giá và snapshot tên/SKU/size/màu tại thời điểm đặt."),
    "coupons": ("Mã giảm giá", "Lưu quy tắc khuyến mãi, điều kiện áp dụng, hạn sử dụng và số lượt đã dùng."),
    "payment_transactions": ("Giao dịch thanh toán", "Lưu các giao dịch thu tiền thực tế từ COD, SePay hoặc phương thức khác để đối soát."),
    "sepay_checkout_sessions": ("Phiên checkout SePay", "Lưu payload checkout, mã yêu cầu, hạn giữ chỗ và trạng thái liên kết đến đơn hàng."),
    "sepay_checkout_transfers": ("Khoản chuyển khoản SePay", "Lưu giao dịch chuyển khoản gắn với một phiên checkout, bao gồm khoản thanh toán trễ."),
    "sepay_unmatched_transactions": ("Giao dịch SePay chưa khớp", "Lưu giao dịch ngân hàng chưa xác định được đơn để nhân viên đối soát và ghép thủ công."),
    "refund_records": ("Phiếu hoàn tiền", "Lưu yêu cầu và kết quả hoàn tiền theo đơn, dòng hàng hoặc giao dịch thanh toán."),
    "order_status_history": ("Lịch sử trạng thái đơn hàng", "Lưu toàn bộ chuyển trạng thái đơn, người thay đổi, thời điểm và ghi chú."),
    "abandoned_carts": ("Giỏ hàng bị bỏ quên", "Lưu snapshot giỏ hàng chưa thanh toán để gửi nhắc nhở hoặc ưu đãi khôi phục."),
    "wishlists": ("Danh sách yêu thích", "Liên kết người dùng với các sản phẩm họ đánh dấu yêu thích."),
    "blogs": ("Bài viết / tạp chí", "Lưu nội dung biên tập, slug, chuyên mục, ảnh bìa và thời điểm xuất bản."),
    "contact_inquiries": ("Yêu cầu liên hệ", "Lưu yêu cầu tư vấn/đặt lịch từ biểu mẫu liên hệ và trạng thái xử lý của nhân viên."),
    "newsletter_subscribers": ("Người đăng ký nhận bản tin", "Lưu email và trạng thái đăng ký nhận thông tin marketing."),
    "product_reviews": ("Đánh giá sản phẩm", "Lưu điểm đánh giá, bình luận, thông tin người đánh giá, ảnh và phản hồi của quản trị viên."),
    "review_likes": ("Lượt đánh dấu đánh giá hữu ích", "Bảng liên kết nhiều-nhiều ngăn một tài khoản đánh dấu cùng một đánh giá quá một lần."),
    "voucher_templates": ("Mẫu voucher", "Định nghĩa điều kiện, giá trị giảm và phạm vi áp dụng của một loại voucher."),
    "voucher_campaigns": ("Chiến dịch voucher", "Quản lý chiến dịch phát hành voucher theo thời gian, đối tượng và mẫu voucher."),
    "voucher_issuance_batches": ("Đợt phát hành voucher", "Ghi nhận từng đợt phát voucher thuộc một chiến dịch hoặc thao tác quản trị."),
    "voucher_issuance_recipients": ("Người nhận voucher trong đợt phát", "Liên kết đợt phát với từng người dùng đủ điều kiện nhận voucher."),
    "customer_vouchers": ("Voucher của khách hàng", "Lưu voucher đã cấp cho khách hàng, trạng thái sử dụng, thu hồi và đơn hàng áp dụng."),
    "voucher_notifications": ("Thông báo voucher", "Lưu trạng thái gửi thông báo voucher cho khách hàng qua các kênh được cấu hình."),
    "voucher_email_deliveries": ("Lịch sử gửi email voucher", "Theo dõi các lần gửi email chứa voucher và kết quả gửi."),
    "voucher_audit_logs": ("Nhật ký kiểm toán voucher", "Lưu dấu vết các thao tác tạo, phát hành, sử dụng, thu hồi và điều chỉnh voucher."),
    "ai_chat_sessions": ("Phiên hội thoại AI", "Lưu phiên tư vấn AI Stylist theo người dùng/kênh và trạng thái phiên."),
    "ai_chat_messages": ("Tin nhắn hội thoại AI", "Lưu từng tin nhắn giữa khách, bot và nhân viên, gồm tệp đính kèm và intent."),
    "ai_image_embeddings": ("Vector đặc trưng hình ảnh", "Lưu vector JSON, ảnh nguồn, nhãn nhận diện và độ tin cậy phục vụ visual search."),
    "tracking_consents": ("Sự đồng ý tracking", "Lưu trạng thái đồng ý/từ chối theo dõi của người dùng hoặc khách ẩn danh theo phiên bản chính sách."),
    "user_events": ("Sự kiện hành vi người dùng", "Lưu nhật ký sự kiện append-only như xem trang, xem sản phẩm, thêm giỏ và mua hàng."),
    "user_search_history": ("Lịch sử tìm kiếm", "Lưu từ khóa, số kết quả, bộ lọc và sản phẩm được nhấp sau một lần tìm kiếm."),
    "product_interactions": ("Tương tác sản phẩm", "Lưu dữ liệu tương tác tập trung theo sản phẩm/biến thể như view, click và add-to-cart."),
    "user_behavior_daily": ("Tổng hợp hành vi theo người và ngày", "Lưu chỉ số hành vi được tổng hợp theo actor_key để làm báo cáo và phân khúc."),
    "ProductDailyMetrics": ("Chỉ số sản phẩm theo ngày", "Lưu lượt xem, chuyển đổi, doanh thu, bán ra và trạng thái tồn kho theo sản phẩm/ngày."),
    "ProductForecasts": ("Dự báo nhu cầu sản phẩm", "Lưu dự báo số lượng, khoảng tin cậy, xu hướng, lượng đề nghị nhập lại và sai số thực tế."),
    "MLModelVersions": ("Phiên bản mô hình ML", "Đăng ký phiên bản mô hình, dữ liệu huấn luyện, chỉ số đánh giá, artifact và phiên bản production."),
    "MLTrainingLogs": ("Nhật ký huấn luyện ML", "Lưu từng lần chạy huấn luyện/đánh giá, dataset, metrics, trạng thái và kết quả promote."),
    "MLMonitoringAlerts": ("Cảnh báo giám sát ML", "Lưu cảnh báo chất lượng mô hình/dữ liệu, ngưỡng, mức độ và tình trạng xử lý."),
    "sysdiagrams": ("Bảng kỹ thuật sơ đồ SSMS", "Bảng do SQL Server Database Diagram/SSMS quản lý; không phải bảng nghiệp vụ của ứng dụng."),
}

COMMON_MEANINGS = {
    "id": "Khóa định danh duy nhất của bản ghi.",
    "user_id": "Khóa ngoại đến users.id; người dùng liên quan, có thể NULL khi hỗ trợ khách ẩn danh hoặc bảo toàn lịch sử.",
    "product_id": "Khóa ngoại đến products.id; sản phẩm liên quan.",
    "category_id": "Khóa ngoại đến categories.id; danh mục liên quan.",
    "variant_id": "Khóa ngoại đến product_variants.id; biến thể/SKU liên quan.",
    "order_id": "Khóa ngoại đến orders.id; đơn hàng liên quan.",
    "order_item_id": "Khóa ngoại đến order_items.id; dòng hàng liên quan.",
    "payment_transaction_id": "Khóa ngoại đến payment_transactions.id; giao dịch thanh toán liên quan.",
    "session_id": "Mã hoặc khóa ngoại của phiên truy cập/hội thoại liên quan; cần đọc cùng bảng và ràng buộc FK.",
    "created_at": "Thời điểm tạo bản ghi hoặc ghi nhận sự kiện.",
    "updated_at": "Thời điểm cập nhật gần nhất của bản ghi.",
    "status": "Trạng thái nghiệp vụ hiện tại; các giá trị hợp lệ do API/migration quy định.",
    "is_active": "Cờ hoạt động/hiển thị: 1 là đang hoạt động, 0 là tạm ngưng hoặc ẩn.",
    "email": "Địa chỉ email dùng để liên hệ, đăng nhập hoặc gửi bản tin.",
    "full_name": "Họ và tên người gửi yêu cầu hoặc chủ tài khoản.",
    "phone": "Số điện thoại liên hệ.",
    "phone_number": "Số điện thoại nhận hàng của đơn; được giữ để bảo toàn lịch sử giao nhận.",
    "address": "Địa chỉ mặc định trong hồ sơ người dùng.",
    "slug": "Chuỗi định danh thân thiện dùng trong URL; thường có ràng buộc UNIQUE.",
    "description": "Mô tả chi tiết của đối tượng.",
    "reason": "Lý do của thao tác hoặc thay đổi trạng thái.",
    "note": "Ghi chú nghiệp vụ hoặc thông tin bổ sung.",
    "notes": "Ghi chú nghiệp vụ hoặc thông tin bổ sung.",
    "code": "Mã nghiệp vụ dùng để tra cứu hoặc đối soát.",
    "created_by": "Người tạo bản ghi hoặc thực hiện thao tác.",
    "processed_by": "Người xử lý nghiệp vụ.",
}

TABLE_COLUMNS = {
    "roles": {"role_name": "Tên vai trò dùng cho RBAC; phải duy nhất."},
    "users": {
        "full_name": "Họ và tên hiển thị của tài khoản.", "email": "Email đăng nhập; bắt buộc và duy nhất.",
        "password_hash": "Mật khẩu đã băm, không lưu mật khẩu thô.", "role_id": "Vai trò RBAC của tài khoản; liên kết roles.id.",
        "vip_tier": "Hạng thành viên hiện tại, ví dụ SILVER/GOLD/PLATINUM.", "vip_points": "Điểm tích lũy dùng cho chương trình thành viên.",
        "total_spent": "Tổng chi tiêu tích lũy dùng để tính hạng hoặc báo cáo.", "vip_tier_floor": "Mức hạng tối thiểu được bảo vệ, không tự động hạ thấp hơn mức này.",
        "is_active": "Tài khoản có được phép hoạt động hay không.", "locked_reason": "Lý do tài khoản bị khóa.", "locked_at": "Thời điểm tài khoản bị khóa.",
    },
    "account_status_history": {"action": "Hành động thay đổi trạng thái tài khoản, ví dụ LOCK/UNLOCK.", "email_sent": "Đã gửi thông báo email cho người dùng hay chưa.", "acted_by": "Tài khoản quản trị thực hiện thao tác, nếu có.", "acted_by_name": "Snapshot tên người thao tác để giữ lịch sử.", "acted_at": "Thời điểm thao tác được ghi nhận."},
    "membership_history": {"from_tier": "Hạng trước khi thay đổi.", "to_tier": "Hạng sau khi thay đổi.", "updated_by": "Tài khoản thực hiện thay đổi, nếu có.", "updated_by_name": "Snapshot tên người thực hiện.", "changed_at": "Thời điểm đổi hạng."},
    "user_sessions": {"session_id": "Mã phiên duy nhất dùng để gom các sự kiện trong một lượt truy cập.", "anonymous_id": "Định danh khách ẩn danh, không nhất thiết là tài khoản.", "started_at": "Thời điểm bắt đầu phiên.", "last_activity_at": "Thời điểm hoạt động gần nhất.", "ended_at": "Thời điểm kết thúc phiên, có thể NULL.", "landing_page": "Trang đích đầu tiên của phiên.", "referrer": "Nguồn/trang giới thiệu đưa người dùng vào hệ thống.", "device_type": "Loại thiết bị.", "browser": "Trình duyệt.", "operating_system": "Hệ điều hành.", "traffic_source": "Nguồn traffic đã phân loại.", "utm_source": "Giá trị UTM source.", "utm_medium": "Giá trị UTM medium.", "utm_campaign": "Giá trị UTM campaign."},
    "categories": {"name": "Tên danh mục.", "slug": "Slug duy nhất của danh mục.", "description": "Mô tả danh mục.", "is_active": "Cờ danh mục có được phép hiển thị trên cửa hàng hay không."},
    "category_attributes": {
        "category_id": "Danh mục sở hữu thuộc tính; liên kết categories.id.",
        "attribute_name": "Tên hiển thị của thuộc tính, ví dụ Nồng độ hoặc Độ cao gót.",
        "attribute_code": "Mã kỹ thuật duy nhất của thuộc tính trong danh mục.",
        "name": "Tên hiển thị của thuộc tính, ví dụ Nồng độ hoặc Độ cao gót.",
        "code": "Mã kỹ thuật duy nhất của thuộc tính trong danh mục.",
        "data_type": "Kiểu dữ liệu của giá trị, ví dụ text, number, select hoặc boolean.",
        "options_json": "Danh sách lựa chọn của thuộc tính ở dạng JSON nếu là select.",
        "is_required": "Cờ thuộc tính có bắt buộc khi tạo sản phẩm hay không.",
        "sort_order": "Thứ tự hiển thị thuộc tính trên biểu mẫu.",
        "is_active": "Cờ thuộc tính còn được sử dụng hay đã ngừng áp dụng.",
    },
    "products": {"name": "Tên hiển thị của sản phẩm.", "base_price": "Giá niêm yết mặc định ở cấp sản phẩm.", "category_id": "Danh mục của sản phẩm.", "tag": "Nhãn marketing như NEW ARRIVAL/BESTSELLER/LIMITED.", "material": "Chất liệu chính.", "fit": "Phom dáng hoặc cách may.", "lining": "Chất liệu lớp lót.", "hardware": "Chi tiết kim khí/phụ kiện đi kèm.", "origin": "Nguồn gốc hoặc atelier sản xuất.", "cost_price": "Giá vốn tham chiếu; cần bảo vệ quyền truy cập."},
    "product_attribute_values": {
        "product_id": "Sản phẩm chứa giá trị thuộc tính; liên kết products.id.",
        "attribute_id": "Định nghĩa thuộc tính; liên kết category_attributes.id.",
        "value_text": "Giá trị thuộc tính được lưu dưới dạng văn bản để hiển thị và tìm kiếm.",
        "value_number": "Giá trị số nếu thuộc tính có kiểu number.",
        "value_boolean": "Giá trị đúng/sai nếu thuộc tính có kiểu boolean.",
        "value_json": "Giá trị mở rộng dạng JSON nếu thuộc tính có cấu trúc phức tạp.",
    },
    "product_variants": {"product_id": "Sản phẩm cha.", "size": "Kích thước hoặc cỡ bán.", "color": "Màu sắc của biến thể.", "stock_quantity": "Số lượng tồn khả dụng hiện tại.", "variant_price": "Giá bán ghi đè riêng cho biến thể; NULL có thể dùng giá sản phẩm.", "sku": "Mã SKU duy nhất phục vụ bán hàng/tồn kho.", "cost_price": "Giá vốn của biến thể."},
    "product_images": {"product_id": "Sản phẩm sở hữu hình ảnh.", "image_url": "Đường dẫn hoặc URL tệp hình ảnh.", "is_thumbnail": "Cờ chọn ảnh đại diện trên listing/detail."},
    "inventory_imports": {"batch_code": "Mã lô nhập duy nhất.", "supplier_name": "Nhà cung cấp của lô.", "total_quantity": "Tổng số lượng của lô nhập.", "total_cost": "Tổng giá vốn của lô.", "imported_by": "Người hoặc hệ thống ghi nhận lô nhập.", "notes": "Ghi chú về nhà cung cấp/chất lượng/lô hàng."},
    "inventory_import_lines": {"inventory_import_id": "Phiếu nhập kho cha.", "variant_id": "Biến thể/SKU được nhập.", "quantity": "Số lượng nhập của biến thể.", "unit_cost": "Giá vốn trên một đơn vị nhập.", "line_total": "Tổng giá vốn của dòng nhập."},
    "inventory_import_history": {"inventory_import_id": "Phiếu nhập được ghi lịch sử.", "action": "Loại thao tác trên phiếu nhập.", "status": "Trạng thái phiếu sau thao tác.", "changed_by": "Tài khoản thực hiện thao tác.", "notes": "Ghi chú của lần thay đổi."},
    "inventory_movements": {"movement_type": "Loại biến động, ví dụ IMPORT/SALE/RESERVE/RELEASE/RETURN/ADJUST.", "quantity_delta": "Mức thay đổi tồn kho; dương là tăng, âm là giảm.", "stock_before": "Tồn kho trước biến động.", "stock_after": "Tồn kho sau biến động.", "source_type": "Nguồn nghiệp vụ tạo biến động.", "source_ref": "Mã tham chiếu nguồn như order_code hoặc checkout_code.", "actor_id": "Người thực hiện điều chỉnh, nếu có.", "unit_loss": "Giá vốn hao hụt trên một đơn vị, nếu có."},
    "ProductInventorySnapshots": {"snapshot_date": "Ngày chụp tồn kho.", "stock_quantity": "Tồn kho tại ngày chụp.", "is_out_of_stock": "Cờ hết hàng tại thời điểm chụp."},
    "inventory_units": {"inventory_import_id": "Lô nhập tạo ra đơn vị hàng hóa.", "variant_id": "Biến thể/SKU của đơn vị hàng hóa.", "unit_code": "Mã định danh riêng của từng đơn vị hàng hóa.", "status": "Trạng thái đơn vị như AVAILABLE, RESERVED, SOLD hoặc RETURNED."},
    "inventory_unit_allocations": {"unit_id": "Đơn vị hàng hóa được phân bổ.", "order_id": "Đơn hàng nhận đơn vị hàng hóa.", "order_item_id": "Dòng hàng nhận đơn vị hàng hóa.", "allocated_at": "Thời điểm phân bổ đơn vị."},
    "inventory_unit_events": {"unit_id": "Đơn vị hàng hóa phát sinh sự kiện.", "variant_id": "Biến thể của đơn vị hàng hóa.", "event_type": "Loại sự kiện kho của đơn vị hàng hóa.", "inventory_import_id": "Phiếu nhập liên quan nếu có.", "order_id": "Đơn hàng liên quan nếu có.", "order_item_id": "Dòng đơn hàng liên quan nếu có."},
    "orders": {"order_code": "Mã đơn hiển thị/đối soát, duy nhất.", "total_amount": "Tổng tiền cuối cùng của đơn.", "discount_amount": "Tổng tiền giảm giá.", "shipping_fee": "Phí vận chuyển.", "shipping_address": "Địa chỉ giao tại thời điểm đặt; snapshot độc lập với users.address.", "payment_method": "Phương thức thanh toán, ví dụ COD hoặc SEPAY_QR.", "payment_status": "Trạng thái tiền của đơn, độc lập với trạng thái giao hàng.", "tracking_code": "Mã vận đơn của đơn vị giao hàng.", "status": "Trạng thái vòng đời đơn hàng.", "completed_at": "Thời điểm đơn hoàn tất.", "paid_at": "Thời điểm đơn được ghi nhận đã thanh toán.", "checkout_request_key": "Khóa idempotency của yêu cầu checkout.", "checkout_request_hash": "Hash payload checkout để phát hiện cùng một yêu cầu."},
    "order_items": {"order_id": "Đơn hàng cha.", "variant_id": "Biến thể đã mua; có thể NULL khi dữ liệu sản phẩm đã bị xóa theo chính sách.", "quantity": "Số lượng mua.", "price": "Đơn giá tại thời điểm mua.", "product_name": "Snapshot tên sản phẩm tại thời điểm mua.", "sku": "Snapshot SKU tại thời điểm mua.", "size": "Snapshot kích thước.", "color": "Snapshot màu sắc.", "unit_cost": "Giá vốn tại thời điểm bán.", "product_image_url": "Snapshot ảnh sản phẩm trong đơn."},
    "coupons": {"code": "Mã giảm giá duy nhất.", "discount_type": "Kiểu giảm: phần trăm hoặc số tiền cố định.", "discount_value": "Giá trị giảm theo discount_type.", "min_order_amount": "Giá trị đơn tối thiểu.", "max_discount_amount": "Mức giảm tối đa đối với coupon phần trăm.", "usage_limit": "Số lượt tối đa được sử dụng.", "used_count": "Số lượt đã sử dụng.", "expiry_date": "Thời điểm hết hạn."},
    "payment_transactions": {"transaction_code": "Mã tham chiếu giao dịch duy nhất từ gateway.", "order_id": "Đơn được thanh toán.", "payment_method": "Kênh thanh toán.", "amount": "Số tiền thực tế của giao dịch.", "gateway_response_code": "Mã phản hồi của cổng thanh toán.", "paid_at": "Thời điểm ghi nhận tiền."},
    "sepay_checkout_sessions": {"code": "Mã phiên checkout SePay, khóa chính.", "request_key": "Khóa idempotency của request.", "request_hash": "Hash nội dung request để chống thay đổi payload.", "order_data": "Snapshot JSON thông tin đơn dự kiến.", "items": "Snapshot JSON các dòng hàng.", "coupon_id": "Coupon được dùng trong phiên, nếu có.", "total_amount": "Tổng tiền yêu cầu thanh toán.", "received_amount": "Số tiền đã nhận từ chuyển khoản.", "expires_at": "Thời điểm hết hạn giữ chỗ.", "expired": "Cờ phiên đã hết hạn.", "order_id": "Đơn sinh ra sau khi checkout thành công."},
    "sepay_checkout_transfers": {"transaction_code": "Mã giao dịch ngân hàng duy nhất.", "checkout_code": "Mã phiên checkout được ghép.", "amount": "Số tiền chuyển khoản.", "paid_at": "Thời điểm nhận tiền.", "late": "Cờ thanh toán đến sau hạn phiên."},
    "sepay_unmatched_transactions": {"transaction_code": "Mã giao dịch ngân hàng duy nhất chưa khớp.", "gateway": "Tên cổng thanh toán.", "transfer_type": "Loại chuyển khoản.", "amount": "Số tiền giao dịch.", "content": "Nội dung chuyển khoản.", "matched_status": "Trạng thái ghép thủ công/tự động.", "matched_order_code": "Mã đơn được ghép sau đối soát.", "matched_by": "Nhân viên thực hiện ghép.", "matched_at": "Thời điểm ghép.", "raw_payload": "Payload gốc từ gateway để kiểm toán.", "received_at": "Thời điểm nhận giao dịch."},
    "refund_records": {"refund_code": "Mã phiếu hoàn tiền duy nhất.", "order_id": "Đơn được hoàn.", "order_item_id": "Dòng hàng được hoàn một phần, nếu có.", "payment_transaction_id": "Giao dịch nguồn để hoàn tiền, nếu có.", "amount": "Số tiền đề nghị/đã hoàn.", "reason": "Lý do hoàn tiền.", "status": "Trạng thái xử lý phiếu hoàn.", "processed_by": "Nhân viên xử lý.", "processed_by_name": "Snapshot tên người xử lý.", "refunded_at": "Thời điểm xác nhận hoàn.", "created_at": "Thời điểm tạo yêu cầu hoàn."},
    "order_status_history": {"order_id": "Đơn được thay đổi trạng thái.", "from_status": "Trạng thái trước.", "to_status": "Trạng thái sau.", "changed_by": "Tài khoản thực hiện thay đổi.", "note": "Ghi chú của thao tác.", "changed_at": "Thời điểm thay đổi."},
    "abandoned_carts": {"user_id": "Chủ giỏ nếu xác định được.", "user_email": "Email snapshot để gửi nhắc nhở.", "cart_data_json": "Snapshot JSON sản phẩm/số lượng/giá trong giỏ.", "abandoned_at": "Thời điểm xác định giỏ bị bỏ quên.", "reminder_sent_count": "Số lần đã gửi nhắc.", "last_notified_at": "Thời điểm gửi nhắc gần nhất.", "coupon_code_offered": "Coupon được đề nghị để khôi phục giỏ.", "anonymous_id": "Định danh khách ẩn danh.", "session_id": "Phiên phát sinh giỏ hàng."},
    "wishlists": {"user_id": "Người sở hữu danh sách yêu thích.", "product_id": "Sản phẩm được yêu thích."},
    "voucher_templates": {"code_prefix": "Tiền tố mã voucher được phát sinh.", "category_id": "Danh mục được áp dụng nếu voucher giới hạn theo danh mục.", "discount_type": "Kiểu giảm giá: phần trăm hoặc số tiền cố định.", "discount_value": "Giá trị giảm theo discount_type.", "min_order_amount": "Giá trị đơn tối thiểu để áp dụng.", "max_discount_amount": "Mức giảm tối đa nếu giảm theo phần trăm.", "usage_limit": "Tổng số lượt voucher được phép sử dụng.", "starts_at": "Thời điểm bắt đầu hiệu lực.", "expires_at": "Thời điểm hết hiệu lực.", "is_active": "Cờ mẫu voucher đang hoạt động."},
    "voucher_campaigns": {"template_id": "Mẫu voucher được dùng cho chiến dịch.", "name": "Tên chiến dịch phát hành.", "status": "Trạng thái chiến dịch.", "starts_at": "Thời điểm bắt đầu chiến dịch.", "ends_at": "Thời điểm kết thúc chiến dịch.", "target_type": "Loại đối tượng nhận voucher.", "created_by": "Tài khoản tạo chiến dịch."},
    "voucher_issuance_batches": {"campaign_id": "Chiến dịch chứa đợt phát.", "template_id": "Mẫu voucher được phát.", "batch_code": "Mã đợt phát voucher.", "quantity": "Số lượng voucher dự kiến phát.", "status": "Trạng thái xử lý đợt phát.", "created_by": "Tài khoản tạo đợt phát."},
    "voucher_issuance_recipients": {"batch_id": "Đợt phát chứa người nhận.", "user_id": "Khách hàng nhận voucher.", "customer_voucher_id": "Voucher khách hàng được tạo từ đợt phát.", "status": "Trạng thái phát voucher cho người nhận."},
    "customer_vouchers": {"user_id": "Khách hàng sở hữu voucher.", "template_id": "Mẫu voucher nguồn.", "campaign_id": "Chiến dịch phát voucher.", "batch_id": "Đợt phát voucher.", "code": "Mã voucher cụ thể của khách hàng.", "status": "Trạng thái AVAILABLE, USED, EXPIRED hoặc REVOKED.", "used_order_id": "Đơn hàng đã sử dụng voucher.", "issued_by": "Tài khoản hoặc quy trình phát voucher.", "revoked_by": "Tài khoản thu hồi voucher."},
    "voucher_notifications": {"user_id": "Khách hàng nhận thông báo.", "customer_voucher_id": "Voucher được thông báo.", "channel": "Kênh thông báo như WEB hoặc EMAIL.", "status": "Trạng thái gửi thông báo.", "sent_at": "Thời điểm gửi thông báo."},
    "voucher_email_deliveries": {"customer_voucher_id": "Voucher được gửi qua email.", "user_id": "Người nhận email.", "email": "Địa chỉ email nhận voucher.", "status": "Kết quả gửi email.", "sent_at": "Thời điểm gửi email."},
    "voucher_audit_logs": {"actor_id": "Tài khoản thực hiện thao tác voucher.", "campaign_id": "Chiến dịch liên quan nếu có.", "batch_id": "Đợt phát liên quan nếu có.", "customer_voucher_id": "Voucher khách hàng liên quan nếu có.", "action": "Tên thao tác được kiểm toán.", "before_json": "Dữ liệu trước thay đổi dạng JSON.", "after_json": "Dữ liệu sau thay đổi dạng JSON."},
    "blogs": {"title": "Tiêu đề bài viết.", "slug": "Slug duy nhất của bài viết.", "category": "Chuyên mục bài viết.", "summary": "Tóm tắt ngắn.", "content": "Nội dung đầy đủ.", "cover_image": "Ảnh bìa.", "author_name": "Tên tác giả hoặc nhóm biên tập.", "published_at": "Thời điểm xuất bản."},
    "contact_inquiries": {"full_name": "Tên người gửi yêu cầu.", "email": "Email liên hệ.", "phone": "Số điện thoại.", "service": "Dịch vụ/chủ đề cần tư vấn.", "message": "Nội dung yêu cầu.", "status": "Trạng thái xử lý yêu cầu."},
    "newsletter_subscribers": {"email": "Email đăng ký; duy nhất.", "name": "Tên người đăng ký nếu cung cấp.", "is_active": "Còn nhận bản tin hay đã hủy.", "subscribed_at": "Thời điểm đăng ký."},
    "product_reviews": {"product_id": "Sản phẩm được đánh giá.", "user_name": "Tên người đánh giá snapshot.", "user_email": "Email snapshot.", "rating": "Điểm đánh giá từ 1 đến 5.", "comment": "Nội dung đánh giá.", "variant_info": "Thông tin size/màu đã mua.", "image_url": "Ảnh đính kèm.", "admin_reply": "Phản hồi của quản trị viên.", "is_verified_buyer": "Cờ xác minh người mua.", "helpful_count": "Bộ đếm lượt hữu ích được materialize để đọc nhanh.", "user_id": "Tài khoản đánh giá nếu đã đăng nhập."},
    "review_likes": {"review_id": "Đánh giá được đánh dấu hữu ích.", "user_id": "Tài khoản đánh dấu hữu ích.", "created_at": "Thời điểm đánh dấu."},
    "ai_chat_sessions": {"session_code": "Mã phiên hội thoại công khai/duy nhất.", "user_id": "Người dùng của phiên nếu đăng nhập.", "channel": "Kênh phát sinh: WEB_WIDGET/MOBILE_APP/ZALO_OA.", "status": "Trạng thái phiên: ACTIVE/CLOSED/ESCALATED_TO_HUMAN.", "updated_at": "Thời điểm có hoạt động mới nhất."},
    "ai_chat_messages": {"session_id": "Phiên hội thoại chứa tin nhắn.", "sender_type": "Vai trò người gửi: USER/AI_BOT/HUMAN_AGENT.", "message_text": "Nội dung tin nhắn.", "attachment_type": "Loại tệp đính kèm.", "attachment_url": "Đường dẫn tệp đính kèm.", "intent_detected": "Intent do AI phân loại.", "metadata_json": "Metadata JSON mở rộng của message."},
    "ai_image_embeddings": {"product_id": "Sản phẩm của ảnh.", "image_url": "Ảnh được lập chỉ mục.", "feature_vector_json": "Vector đặc trưng dạng JSON từ mô hình CV.", "detected_category": "Nhãn danh mục AI nhận diện.", "confidence_score": "Độ tin cậy nhận diện.", "indexed_at": "Thời điểm lập chỉ mục."},
    "tracking_consents": {"consent_id": "Khóa định danh bản ghi đồng ý.", "user_id": "Tài khoản đồng ý nếu đăng nhập.", "anonymous_id": "Định danh khách ẩn danh.", "consent_type": "Loại consent, ví dụ analytics/marketing.", "consent_status": "Trạng thái GRANTED/DENIED.", "consent_timestamp": "Thời điểm ghi nhận consent.", "policy_version": "Phiên bản chính sách được chấp nhận."},
    "user_events": {"event_id": "Mã sự kiện duy nhất để chống ghi trùng.", "event_name": "Tên sự kiện nghiệp vụ.", "user_id": "Tài khoản liên quan nếu có.", "anonymous_id": "Định danh khách ẩn danh.", "session_id": "Phiên phát sinh sự kiện.", "product_id": "Sản phẩm trong sự kiện nếu có.", "category_id": "Danh mục trong sự kiện nếu có.", "event_timestamp": "Thời điểm hành vi thực sự xảy ra.", "page_url": "URL trang tại thời điểm xảy ra.", "referrer_url": "URL giới thiệu.", "device_type": "Loại thiết bị.", "browser": "Trình duyệt.", "operating_system": "Hệ điều hành.", "event_properties": "JSON thuộc tính mở rộng của sự kiện."},
    "user_search_history": {"search_id": "Khóa định danh lần tìm kiếm.", "user_id": "Tài khoản tìm kiếm nếu có.", "anonymous_id": "Định danh khách ẩn danh.", "session_id": "Phiên tìm kiếm.", "keyword": "Từ khóa tìm kiếm.", "result_count": "Số kết quả trả về.", "clicked_product_id": "Sản phẩm được nhấp sau tìm kiếm.", "filters_json": "Bộ lọc áp dụng dạng JSON."},
    "product_interactions": {"interaction_id": "Khóa định danh tương tác.", "user_id": "Tài khoản tương tác nếu có.", "anonymous_id": "Định danh khách ẩn danh.", "session_id": "Phiên phát sinh tương tác.", "product_id": "Sản phẩm được tương tác.", "variant_id": "Biến thể được chọn nếu có.", "interaction_type": "Loại tương tác: view/click/select_variant/add_to_cart.", "interaction_value": "Giá trị mở rộng của tương tác."},
    "user_behavior_daily": {"behavior_date": "Ngày tổng hợp.", "actor_key": "Khóa tổng hợp ổn định của user hoặc anonymous actor.", "user_id": "Tài khoản được tổng hợp nếu có.", "anonymous_id": "Định danh khách ẩn danh.", "total_product_views": "Tổng lượt xem sản phẩm trong ngày.", "total_searches": "Tổng lượt tìm kiếm.", "total_cart_adds": "Tổng lượt thêm giỏ.", "total_wishlist_adds": "Tổng lượt thêm yêu thích.", "total_purchases": "Tổng lượt mua hoặc sự kiện mua.", "total_orders": "Tổng số đơn.", "total_spent": "Tổng chi tiêu trong ngày."},
    "ProductDailyMetrics": {"product_id": "Sản phẩm được tổng hợp.", "metric_date": "Ngày số liệu.", "total_views": "Tổng lượt xem.", "unique_viewers": "Số người/định danh xem duy nhất.", "total_searches_clicked": "Số lần sản phẩm được nhấp từ kết quả tìm kiếm.", "total_cart_adds": "Số lần thêm vào giỏ.", "total_wishlist_adds": "Số lần thêm yêu thích.", "total_orders": "Số đơn có sản phẩm.", "total_units_sold": "Tổng số đơn vị bán.", "total_revenue": "Doanh thu ghi nhận.", "conversion_rate": "Tỷ lệ chuyển đổi đã tính.", "current_price": "Giá hiện tại tại ngày tổng hợp.", "stock_quantity": "Tồn kho được ghi nhận tại ngày tổng hợp.", "is_out_of_stock": "Cờ hết hàng.", "trend_anomaly_flag": "Cờ bất thường xu hướng."},
    "ProductForecasts": {"product_id": "Sản phẩm được dự báo.", "forecast_base_date": "Ngày bắt đầu sinh dự báo.", "horizon_days": "Số ngày dự báo.", "target_date_end": "Ngày kết thúc khoảng dự báo.", "predicted_quantity": "Số lượng dự đoán.", "confidence_low": "Cận dưới khoảng tin cậy.", "confidence_high": "Cận trên khoảng tin cậy.", "trend_direction": "Hướng xu hướng tăng/giảm/ổn định.", "growth_rate_percent": "Tốc độ tăng trưởng dự kiến.", "recommended_restock_qty": "Số lượng đề nghị nhập lại.", "low_stock_risk": "Cờ rủi ro thiếu hàng.", "model_version": "Phiên bản mô hình tạo dự báo.", "actual_quantity": "Số lượng thực tế sau khi kết thúc kỳ.", "abs_error": "Sai số tuyệt đối.", "evaluated_at": "Thời điểm đánh giá dự báo."},
    "MLModelVersions": {"model_version": "Mã phiên bản mô hình duy nhất.", "model_type": "Loại thuật toán/mô hình.", "horizon_days": "Horizon mà mô hình phục vụ.", "training_date": "Ngày huấn luyện.", "dataset_start_date": "Ngày bắt đầu dữ liệu huấn luyện.", "dataset_end_date": "Ngày kết thúc dữ liệu huấn luyện.", "hyperparameters_json": "Siêu tham số dạng JSON.", "train_metrics_json": "Metrics trên tập train.", "val_metrics_json": "Metrics trên tập validation.", "test_metrics_json": "Metrics trên tập test.", "feature_schema_json": "Schema các feature.", "artifact_path": "Đường dẫn artifact mô hình.", "status": "Trạng thái vòng đời mô hình.", "is_production": "Cờ mô hình đang chạy production.", "notes": "Ghi chú triển khai.", "updated_at": "Thời điểm cập nhật metadata mô hình."},
    "MLTrainingLogs": {"run_id": "Mã lần chạy huấn luyện duy nhất.", "trigger_type": "Nguồn kích hoạt chạy: manual/scheduled/monitoring.", "model_version": "Phiên bản mô hình được huấn luyện.", "status": "Trạng thái run.", "dataset_rows": "Số dòng dữ liệu đã dùng.", "mae": "Mean Absolute Error.", "rmse": "Root Mean Squared Error.", "wape": "Weighted Absolute Percentage Error.", "forecast_bias": "Độ lệch dự báo.", "baseline_mae": "MAE của baseline để so sánh.", "promoted": "Cờ run được promote thành model dùng chính thức.", "message": "Thông báo/log tóm tắt.", "started_at": "Thời điểm bắt đầu.", "finished_at": "Thời điểm kết thúc."},
    "MLMonitoringAlerts": {"id": "Khóa định danh cảnh báo.", "alert_type": "Loại cảnh báo chất lượng mô hình hoặc dữ liệu.", "severity": "Mức độ nghiêm trọng.", "product_id": "Sản phẩm liên quan nếu cảnh báo theo sản phẩm.", "model_version": "Mô hình liên quan.", "metric_value": "Giá trị metric thực tế.", "threshold_value": "Ngưỡng cảnh báo.", "message": "Nội dung cảnh báo.", "is_resolved": "Cờ đã xử lý.", "resolved_at": "Thời điểm đóng cảnh báo."},
    "sysdiagrams": {"name": "Tên sơ đồ database diagram.", "principal_id": "Chủ sở hữu sơ đồ.", "diagram_id": "Khóa định danh sơ đồ.", "version": "Phiên bản nội bộ của sơ đồ.", "definition": "Nội dung sơ đồ dạng nhị phân."},
}


def load_snapshot():
    with open(SNAPSHOT_PATH, "r", encoding="utf-8") as fh:
        return json.load(fh)


def set_cell_shading(cell, fill):
    tc_pr = cell._tc.get_or_add_tcPr()
    shd = parse_xml(f'<w:shd {nsdecls("w")} w:fill="{fill}"/>')
    tc_pr.append(shd)


def set_cell_margins(cell, top=70, bottom=70, left=80, right=80):
    tc_pr = cell._tc.get_or_add_tcPr()
    tc_mar = OxmlElement("w:tcMar")
    for side, value in (("top", top), ("bottom", bottom), ("start", left), ("end", right)):
        node = OxmlElement(f"w:{side}")
        node.set(qn("w:w"), str(value))
        node.set(qn("w:type"), "dxa")
        tc_mar.append(node)
    tc_pr.append(tc_mar)


def set_table_borders(table, color="B7C9D6"):
    borders = parse_xml(
        f'<w:tblBorders {nsdecls("w")}>'
        f'<w:top w:val="single" w:sz="4" w:color="{color}"/>'
        f'<w:left w:val="single" w:sz="4" w:color="{color}"/>'
        f'<w:bottom w:val="single" w:sz="4" w:color="{color}"/>'
        f'<w:right w:val="single" w:sz="4" w:color="{color}"/>'
        f'<w:insideH w:val="single" w:sz="3" w:color="{color}"/>'
        f'<w:insideV w:val="single" w:sz="3" w:color="{color}"/>'
        f'</w:tblBorders>'
    )
    table._tbl.tblPr.append(borders)


def set_repeat_table_header(row):
    tr_pr = row._tr.get_or_add_trPr()
    tbl_header = OxmlElement("w:tblHeader")
    tbl_header.set(qn("w:val"), "true")
    tr_pr.append(tbl_header)


def set_cell_text(cell, text, size=8.2, bold=False, color=None, align=WD_ALIGN_PARAGRAPH.LEFT):
    cell.text = ""
    p = cell.paragraphs[0]
    p.alignment = align
    p.paragraph_format.space_after = Pt(0)
    p.paragraph_format.line_spacing = 1.0
    r = p.add_run(str(text))
    r.font.name = "Arial"
    r.font.size = Pt(size)
    r.font.bold = bold
    if color:
        r.font.color.rgb = RGBColor.from_string(color)
    cell.vertical_alignment = WD_ALIGN_VERTICAL.CENTER
    set_cell_margins(cell)


def add_heading(doc, text, level=1):
    p = doc.add_paragraph()
    p.paragraph_format.space_before = Pt(8 if level == 1 else 5)
    p.paragraph_format.space_after = Pt(3)
    r = p.add_run(text)
    r.font.name = "Arial"
    r.font.bold = True
    r.font.size = Pt(16 if level == 1 else 12)
    r.font.color.rgb = RGBColor.from_string(NAVY if level <= 2 else GOLD)
    return p


def add_body(doc, text, bold_prefix=None, size=9.5, color=None):
    p = doc.add_paragraph()
    p.paragraph_format.space_after = Pt(3)
    p.paragraph_format.line_spacing = 1.08
    if bold_prefix and text.startswith(bold_prefix):
        r1 = p.add_run(bold_prefix)
        r1.font.bold = True
        r1.font.color.rgb = RGBColor.from_string(NAVY)
        r1.font.name = "Arial"
        r1.font.size = Pt(size)
        r2 = p.add_run(text[len(bold_prefix):])
        r2.font.name = "Arial"
        r2.font.size = Pt(size)
    else:
        r = p.add_run(text)
        r.font.name = "Arial"
        r.font.size = Pt(size)
        if color:
            r.font.color.rgb = RGBColor.from_string(color)
    return p


def add_bullet(doc, text, color=None):
    p = doc.add_paragraph(style="List Bullet")
    p.paragraph_format.left_indent = Inches(0.25)
    p.paragraph_format.space_after = Pt(2)
    p.paragraph_format.line_spacing = 1.05
    r = p.add_run(text)
    r.font.name = "Arial"
    r.font.size = Pt(9.3)
    if color:
        r.font.color.rgb = RGBColor.from_string(color)
    return p


def type_label(col):
    t = col["data_type"].upper()
    if t in {"NVARCHAR", "NCHAR"}:
        length = "MAX" if col["max_length"] == -1 else str(int(col["max_length"]) // 2)
        return f"{t}({length})"
    if t in {"VARCHAR", "CHAR", "VARBINARY", "BINARY"}:
        length = "MAX" if col["max_length"] == -1 else str(col["max_length"])
        return f"{t}({length})"
    if t in {"DECIMAL", "NUMERIC"}:
        return f"{t}({col['precision']},{col['scale']})"
    return t


def human_label(name):
    return re.sub(r"\s+", " ", name.replace("_", " ")).strip()


VI_TOKENS = {
    "id": "mã định danh", "code": "mã", "name": "tên", "status": "trạng thái",
    "type": "loại", "source": "nguồn", "ref": "tham chiếu", "url": "đường dẫn",
    "json": "JSON", "hash": "mã băm", "model": "mô hình", "version": "phiên bản",
    "image": "hình ảnh", "product": "sản phẩm", "category": "danh mục", "attribute": "thuộc tính",
    "value": "giá trị", "feedback": "phản hồi", "note": "ghi chú", "last": "gần nhất",
    "error": "lỗi", "index": "lập chỉ mục", "dimension": "số chiều", "filterable": "dùng để lọc",
    "system": "hệ thống", "voucher": "voucher", "token": "mã token", "received": "đã nhận",
    "starts": "bắt đầu", "expires": "hết hạn", "reserved": "đã giữ chỗ", "used": "đã sử dụng",
    "revoked": "đã thu hồi", "reason": "lý do", "email": "email", "internal": "nội bộ",
    "order": "đơn hàng", "refund": "hoàn tiền", "eligible": "đủ điều kiện", "exclusion": "loại trừ",
    "demand": "nhu cầu", "behavior": "hành vi", "stock": "tồn kho", "pressure": "áp lực",
    "alert": "cảnh báo", "request": "yêu cầu", "requested": "được yêu cầu", "approved": "được duyệt",
    "rejection": "từ chối", "payout": "chi trả", "bank": "ngân hàng", "account": "tài khoản",
    "customer": "khách hàng", "campaign": "chiến dịch", "issuance": "phát hành", "target": "đối tượng",
    "rules": "quy tắc", "logic": "logic", "max": "tối đa", "per": "mỗi", "allow": "cho phép",
    "repeat": "lặp lại", "claim": "nhận", "valid": "hiệu lực", "days": "ngày", "total": "tổng",
    "count": "số lượng", "issued": "đã phát", "failed": "thất bại", "success": "thành công",
    "processed": "đã xử lý", "notification": "thông báo", "title": "tiêu đề", "content": "nội dung",
    "read": "đã đọc", "attempts": "số lần thử", "line": "dòng", "expected": "dự kiến",
    "quantity": "số lượng", "accepted": "được nhận", "rejected": "bị từ chối", "cost": "chi phí",
    "allocation": "phân bổ", "active": "đang hoạt động", "sold": "đã bán", "released": "đã giải phóng",
    "returned": "đã trả", "event": "sự kiện", "actor": "người thực hiện", "from": "từ", "to": "sang",
    "reservation": "giữ chỗ", "unit": "đơn vị", "price": "giá", "received": "đã nhận",
}


def human_label_vi(name):
    words = re.sub(r"\s+", " ", name.replace("_", " ")).strip().split(" ")
    return " ".join(VI_TOKENS.get(word.lower(), word) for word in words)


def meaning(table, column):
    if column in TABLE_COLUMNS.get(table, {}):
        return TABLE_COLUMNS[table][column]
    if column in COMMON_MEANINGS:
        return COMMON_MEANINGS[column]
    if column.endswith("_at"):
        return f"Thời điểm {human_label_vi(column[:-3])}."
    if column.endswith("_status"):
        return f"Trạng thái {human_label_vi(column[:-7])}; giá trị hợp lệ do nghiệp vụ quy định."
    if column.endswith("_code"):
        return f"Mã {human_label_vi(column[:-5])} dùng để tra cứu hoặc đối soát."
    if column.endswith("_reason"):
        return f"Lý do {human_label_vi(column[:-7])}."
    if column.endswith("_amount"):
        return f"Số tiền {human_label_vi(column[:-7])}."
    if column.endswith("_score"):
        return f"Điểm số {human_label_vi(column[:-6])} do hệ thống tính toán."
    if column.endswith("_path"):
        return f"Đường dẫn tới {human_label_vi(column[:-5])}."
    if column.startswith("is_") or column.endswith("_flag"):
        return "Cờ Boolean biểu thị trạng thái của thuộc tính này."
    if column.endswith("_json"):
        return "Dữ liệu mở rộng dạng JSON cho nghiệp vụ này."
    if column.endswith("_count") or column.startswith("total_"):
        return "Số lượng/tổng hợp được lưu để phục vụ nghiệp vụ hoặc báo cáo."
    if column.endswith("_date"):
        return f"Ngày {human_label_vi(column[:-5])}."
    if column.endswith("_name"):
        return f"Tên {human_label_vi(column[:-5])}."
    if column.endswith("_type"):
        return f"Loại {human_label_vi(column[:-5])}; giá trị hợp lệ do nghiệp vụ quy định."
    if column.endswith("_url"):
        return f"Đường dẫn {human_label_vi(column[:-4])}."
    return f"Thuộc tính {human_label_vi(column)} của bản ghi; dùng cho lưu trữ và xử lý nghiệp vụ liên quan."


def group_maps():
    table_to_group = {}
    for title, tables in GROUPS:
        for table in tables:
            table_to_group[table] = title
    return table_to_group


def aggregate_constraints(snapshot):
    table_by_id = {str(t["object_id"]): t["table_name"] for t in snapshot["tables"]}
    keys = defaultdict(lambda: defaultdict(list))
    for row in snapshot["keys"]:
        table = table_by_id[str(row["object_id"])]
        keys[table][row["constraint_name"]].append(row)
    fks = defaultdict(list)
    for row in snapshot["foreignKeys"]:
        child = table_by_id[str(row["object_id"])]
        fks[child].append(row)
    indexes = defaultdict(lambda: defaultdict(list))
    for row in snapshot["indexes"]:
        table = table_by_id[str(row["object_id"])]
        indexes[table][row["index_name"]].append(row)
    checks = defaultdict(list)
    for row in snapshot["checks"]:
        checks[table_by_id[str(row["object_id"])]].append(row)
    counts = {str(row["object_id"]): int(row["row_count"]) for row in snapshot["counts"]}
    return table_by_id, keys, fks, indexes, checks, counts


def constraint_summary(table, keys):
    names = []
    for constraint_name, rows in keys[table].items():
        cols = ", ".join(r["column_name"] for r in sorted(rows, key=lambda r: r["key_ordinal"]))
        kind = rows[0]["constraint_type"]
        names.append(f"{kind}: {cols}")
    return "; ".join(names) if names else "Không phát hiện PK/UNIQUE trong metadata"


def format_default(default):
    if not default:
        return "—"
    compact = re.sub(r"\s+", " ", default).strip()
    return compact if len(compact) <= 50 else compact[:47] + "..."


def add_simple_table(doc, headers, rows, widths=None, font_size=8.5, header_fill=NAVY):
    table = doc.add_table(rows=1, cols=len(headers))
    table.alignment = WD_TABLE_ALIGNMENT.CENTER
    table.autofit = True
    set_table_borders(table)
    set_repeat_table_header(table.rows[0])
    for idx, header in enumerate(headers):
        cell = table.rows[0].cells[idx]
        if widths:
            cell.width = Inches(widths[idx])
        set_cell_shading(cell, header_fill)
        set_cell_text(cell, header, size=font_size, bold=True, color="FFFFFF", align=WD_ALIGN_PARAGRAPH.CENTER)
    for row_idx, row in enumerate(rows):
        cells = table.add_row().cells
        for idx, value in enumerate(row):
            if widths:
                cells[idx].width = Inches(widths[idx])
            set_cell_shading(cells[idx], "FFFFFF" if row_idx % 2 == 0 else LIGHT)
            set_cell_text(cells[idx], value, size=font_size)
    return table


def set_page_number(paragraph):
    run = paragraph.add_run()
    fld_char1 = OxmlElement("w:fldChar")
    fld_char1.set(qn("w:fldCharType"), "begin")
    instr_text = OxmlElement("w:instrText")
    instr_text.set(qn("xml:space"), "preserve")
    instr_text.text = " PAGE "
    fld_char2 = OxmlElement("w:fldChar")
    fld_char2.set(qn("w:fldCharType"), "end")
    run._r.append(fld_char1)
    run._r.append(instr_text)
    run._r.append(fld_char2)


def add_table_section(doc, table_name, table_row, columns, keys, fks, indexes, checks, counts, table_to_group):
    display_name, description = TABLE_INFO.get(table_name, (table_name, "Bảng dữ liệu của hệ thống."))
    group = table_to_group.get(table_name, "Chưa phân nhóm")
    row_count = counts.get(str(table_row["object_id"]), 0)
    add_heading(doc, f"{table_name} — {display_name}", level=2)
    status = "Có dữ liệu" if row_count else "Chưa có dữ liệu"
    add_body(doc, f"Nhóm chức năng: {group}. {description} Số dòng hiện tại: {row_count:,} ({status}).", size=9.5)

    fk_text = str(len(fks.get(table_name, [])))
    idx_text = str(len(indexes.get(table_name, {})))
    meta_rows = [
        ("Schema", table_row["schema_name"], "Số cột", str(len(columns))),
        ("Số dòng snapshot", f"{row_count:,}", "Số FK", fk_text),
        ("Số index/constraint", idx_text, "Ngày sửa metadata", str(table_row.get("modify_date", ""))[:10]),
        ("PK/UNIQUE", constraint_summary(table_name, keys), "Trạng thái dữ liệu", status),
    ]
    add_simple_table(doc, ["Chỉ tiêu", "Giá trị", "Chỉ tiêu", "Giá trị"], meta_rows, [1.35, 3.0, 1.45, 3.0], font_size=8.2, header_fill="5B9BD5")

    add_heading(doc, "Thuộc tính và ý nghĩa", level=3)
    column_rows = []
    for i, col in enumerate(columns, 1):
        flags = []
        for constraint_name, c_rows in keys[table_name].items():
            if any(r["column_name"] == col["column_name"] for r in c_rows):
                flags.append(c_rows[0]["constraint_type"])
        for fk in fks.get(table_name, []):
            if fk["column_name"] == col["column_name"]:
                flags.append(f"FK → {fk['referenced_table']}.{fk['referenced_column']}")
        flag_text = ", ".join(dict.fromkeys(flags)) if flags else "—"
        column_rows.append((
            str(i), col["column_name"], type_label(col), "Có" if col["is_nullable"] else "Không",
            format_default(col.get("default_definition")), flag_text, meaning(table_name, col["column_name"])
        ))
    add_simple_table(doc, ["#", "Thuộc tính", "Kiểu dữ liệu", "NULL", "Mặc định", "Khóa / ràng buộc", "Ý nghĩa"], column_rows, [0.3, 1.25, 1.05, 0.45, 1.15, 2.0, 4.25], font_size=7.2)

    if fks.get(table_name):
        add_heading(doc, "Quan hệ khóa ngoại", level=3)
        for fk in fks[table_name]:
            add_bullet(doc, f"{table_name}.{fk['column_name']} → {fk['referenced_table']}.{fk['referenced_column']} | xóa: {fk['on_delete']}; cập nhật: {fk['on_update']}.")
    if checks.get(table_name):
        add_heading(doc, "CHECK constraint", level=3)
        for check in checks[table_name]:
            add_bullet(doc, f"{check['constraint_name']}: {check['definition']}")
    if table_name in {"product_reviews", "ProductDailyMetrics", "ProductInventorySnapshots", "inventory_imports", "user_events", "product_interactions", "sysdiagrams"}:
        add_heading(doc, "Ghi chú rà soát", level=3)
        notes = {
            "product_reviews": "helpful_count là bộ đếm materialized; review_likes mới là danh sách tài khoản nguồn. Cần bảo đảm hai nguồn được cập nhật trong cùng transaction hoặc có job đối soát.",
            "ProductDailyMetrics": "Có stock_quantity/is_out_of_stock cùng grain sản phẩm-ngày; cần thống nhất với ProductInventorySnapshots nếu dùng cho báo cáo tồn kho lịch sử.",
            "ProductInventorySnapshots": "Đây là bảng lịch sử tồn kho riêng theo sản phẩm-ngày, không thay thế số lượng tồn hiện tại ở product_variants.",
            "inventory_imports": "Bảng đang lưu tổng quan lô nhập, chưa có khóa tới product_variants; nếu cần truy nguyên lô → SKU nên bổ sung bảng chi tiết nhập kho.",
            "user_events": "Là nhật ký sự kiện tổng quát; product_interactions là lát cắt sản phẩm. Hai bảng có thể cùng nhận một số hành vi nhưng khác mục đích và grain.",
            "product_interactions": "Là bảng tương tác sản phẩm chuyên biệt; nên quy định rõ sự kiện nào là nguồn chính để tránh ghi trùng với user_events.",
            "sysdiagrams": "Bảng kỹ thuật của SSMS, không nên tính vào nhóm bảng nghiệp vụ. Chỉ xóa sau khi xác nhận không cần các database diagram trong SSMS.",
        }
        add_body(doc, notes[table_name], size=9.1, color=GRAY)


def build_report(snapshot):
    table_to_group = group_maps()
    table_by_id, keys, fks, indexes, checks, counts = aggregate_constraints(snapshot)
    table_rows = sorted(snapshot["tables"], key=lambda r: r["table_name"].lower())
    columns_by_table = defaultdict(list)
    for col in snapshot["columns"]:
        columns_by_table[col["table_name"]].append(col)
    for cols in columns_by_table.values():
        cols.sort(key=lambda row: row["column_id"])

    doc = Document()
    db_info = snapshot["database"][0] if isinstance(snapshot["database"], list) else snapshot["database"]
    sec = doc.sections[0]
    sec.orientation = WD_ORIENT.LANDSCAPE
    sec.page_width, sec.page_height = sec.page_height, sec.page_width
    sec.top_margin = Inches(0.55)
    sec.bottom_margin = Inches(0.55)
    sec.left_margin = Inches(0.55)
    sec.right_margin = Inches(0.55)
    style = doc.styles["Normal"]
    style.font.name = "Arial"
    style.font.size = Pt(9.5)
    style.paragraph_format.space_after = Pt(3)

    footer = sec.footer.paragraphs[0]
    footer.alignment = WD_ALIGN_PARAGRAPH.CENTER
    r = footer.add_run("Báo cáo rà soát CSDL AURALIÈ | Trang ")
    r.font.name = "Arial"
    r.font.size = Pt(8)
    r.font.color.rgb = RGBColor.from_string(GRAY)
    set_page_number(footer)

    # Cover / executive summary
    p = doc.add_paragraph()
    p.alignment = WD_ALIGN_PARAGRAPH.CENTER
    p.paragraph_format.space_before = Pt(80)
    r = p.add_run("BÁO CÁO RÀ SOÁT CƠ SỞ DỮ LIỆU")
    r.font.name = "Arial"
    r.font.size = Pt(23)
    r.font.bold = True
    r.font.color.rgb = RGBColor.from_string(NAVY)
    p2 = doc.add_paragraph()
    p2.alignment = WD_ALIGN_PARAGRAPH.CENTER
    r = p2.add_run("AURALIE_FashionDB")
    r.font.name = "Arial"
    r.font.size = Pt(17)
    r.font.bold = True
    r.font.color.rgb = RGBColor.from_string(GOLD)
    p3 = doc.add_paragraph()
    p3.alignment = WD_ALIGN_PARAGRAPH.CENTER
    r = p3.add_run("Kiểm kê bảng, giải thích thuộc tính, thống kê nhóm chức năng và rà soát dư thừa")
    r.font.name = "Arial"
    r.font.size = Pt(12)
    p4 = doc.add_paragraph()
    p4.alignment = WD_ALIGN_PARAGRAPH.CENTER
    inspected_at = str(db_info.get("inspected_at", ""))[:10] or datetime.now().strftime("%Y-%m-%d")
    r = p4.add_run(f"Ngày lập: {inspected_at} | Nguồn: metadata trực tiếp từ SQL Server đang kết nối")
    r.font.name = "Arial"
    r.font.size = Pt(10)
    r.font.color.rgb = RGBColor.from_string(GRAY)
    doc.add_page_break()

    physical_count = len(table_rows)
    business_count = physical_count - (1 if "sysdiagrams" in table_to_group else 0)
    total_rows = sum(counts.get(str(t["object_id"]), 0) for t in table_rows)
    add_heading(doc, "1. Kết luận nhanh", 1)
    add_body(doc, f"Kết nối trực tiếp thành công tới database {db_info['database_name']} trên SQL Server {db_info.get('server_name', 'localhost')}. Metadata ghi nhận {physical_count} bảng vật lý trong schema dbo, gồm {business_count} bảng phục vụ nghiệp vụ và 1 bảng kỹ thuật sysdiagrams của SSMS. Tổng số dòng hiện tại cộng theo tất cả bảng là {total_rows:,}; đây chỉ là chỉ số quy mô snapshot vì các bảng có grain khác nhau.")
    summary_rows = [
        ("Database", db_info["database_name"], "Bảng vật lý", str(physical_count)),
        ("Bảng nghiệp vụ", str(business_count), "Bảng kỹ thuật", "1 — sysdiagrams"),
        ("Bảng có dữ liệu", str(sum(1 for t in table_rows if counts.get(str(t["object_id"]), 0) > 0)), "Bảng 0 dòng", str(sum(1 for t in table_rows if counts.get(str(t["object_id"]), 0) == 0))),
        ("Khóa ngoại", str(len(snapshot["foreignKeys"])), "Cột đã kiểm kê", str(len(snapshot["columns"]))),
    ]
    add_simple_table(doc, ["Chỉ tiêu", "Giá trị", "Chỉ tiêu", "Giá trị"], summary_rows, [1.5, 3.0, 1.5, 3.0], font_size=9, header_fill=NAVY)
    add_body(doc, "Lưu ý về con số: các tài liệu cũ trong repository có thể còn ghi 18 hoặc 41 bảng do phản ánh các giai đoạn khác nhau. Con số trong báo cáo này là kết quả đọc trực tiếp từ sys.tables tại thời điểm kiểm tra.", bold_prefix="Lưu ý về con số:", size=9.3, color=GRAY)

    add_heading(doc, "2. Thống kê theo nhóm chức năng", 1)
    group_rows = []
    for idx, (group_name, group_tables) in enumerate(GROUPS, 1):
        existing = [t for t in group_tables if t in columns_by_table]
        rows = sum(counts.get(str(next(x["object_id"] for x in table_rows if x["table_name"] == t)), 0) for t in existing)
        group_rows.append((str(idx), group_name, str(len(existing)), f"{rows:,}", ", ".join(existing)))
    add_simple_table(doc, ["#", "Nhóm chức năng", "Số bảng", "Tổng dòng snapshot", "Danh sách bảng"], group_rows, [0.3, 2.2, 0.7, 1.2, 6.7], font_size=8.2)
    add_body(doc, "Cách phân nhóm dựa trên vai trò nghiệp vụ và cách các module backend/AI sử dụng dữ liệu. Một số bảng là bảng lịch sử, snapshot hoặc ledger nên không được gộp vào bảng nghiệp vụ chính dù có các cột tương tự.", size=9.3, color=GRAY)

    add_heading(doc, f"3. Danh sách tổng quan {physical_count} bảng", 1)
    overview_rows = []
    for idx, t in enumerate(table_rows, 1):
        name = t["table_name"]
        rc = counts.get(str(t["object_id"]), 0)
        overview_rows.append((str(idx), name, TABLE_INFO.get(name, (name, ""))[0], table_to_group.get(name, "—"), f"{rc:,}", "Có" if rc else "Không"))
    add_simple_table(doc, ["#", "Tên bảng", "Tên nghiệp vụ", "Nhóm", "Số dòng", "Có dữ liệu"], overview_rows, [0.35, 1.7, 2.5, 3.05, 0.8, 0.8], font_size=7.8)

    add_heading(doc, "4. Rà soát bảng/thuộc tính có dấu hiệu dư thừa", 1)
    add_body(doc, "Kết luận chính: chưa có bằng chứng đủ mạnh để tự động xóa một bảng nghiệp vụ nào. Các trường hợp dưới đây là bảng kỹ thuật, vùng giao nhau hoặc dữ liệu snapshot có khả năng trùng lặp cần quản trị rõ nguồn chính.")
    row_counts_by_name = {
        t["table_name"]: counts.get(str(t["object_id"]), 0) for t in table_rows
    }
    redundancy_rows = [
        ("Đã xác định — ngoài nghiệp vụ", "sysdiagrams", str(row_counts_by_name.get("sysdiagrams", 0)), "Bảng diagram của SSMS, không được backend ứng dụng tham chiếu.", "Không tính vào bảng nghiệp vụ. Chỉ xóa sau khi xác nhận không dùng Database Diagram trong SSMS."),
        ("Cần chuẩn hóa nguồn đếm", "product_reviews.helpful_count ↔ review_likes", f"{row_counts_by_name.get('product_reviews', 0)} / {row_counts_by_name.get('review_likes', 0)}", "helpful_count là bộ đếm nhanh; review_likes là danh sách tài khoản. Hai nơi có thể lệch nếu transaction cập nhật không đồng bộ.", "Giữ cả hai nếu cần đọc nhanh, nhưng xem review_likes là nguồn chuẩn và có job/transaction đối soát helpful_count."),
        ("Giao nhau có chủ đích", "ProductDailyMetrics ↔ ProductInventorySnapshots", f"{row_counts_by_name.get('ProductDailyMetrics', 0)} / {row_counts_by_name.get('ProductInventorySnapshots', 0)}", "Cả hai đều có tồn kho theo sản phẩm/ngày; một bảng phục vụ feature/metrics, một bảng là lịch sử tồn kho.", "Quy định ProductInventorySnapshots là nguồn lịch sử tồn kho; ProductDailyMetrics chỉ dùng bản sao cho feature hoặc bỏ 2 cột tồn kho nếu không cần."),
        ("Giao nhau có chủ đích", "user_events ↔ product_interactions", f"{row_counts_by_name.get('user_events', 0)} / {row_counts_by_name.get('product_interactions', 0)}", "Một số hành vi sản phẩm có thể được ghi ở cả nhật ký sự kiện tổng quát và bảng tương tác chuyên biệt.", "Giữ hai grain nếu cần analytics; lập danh mục event canonical để tránh ghi trùng không kiểm soát."),
        ("Không phải dư thừa", "inventory_imports ↔ inventory_movements", f"{row_counts_by_name.get('inventory_imports', 0)} / {row_counts_by_name.get('inventory_movements', 0)}", "Phiếu nhập là tổng quan theo lô; movements là ledger biến động theo SKU/biến thể.", "Không gộp. Nếu cần truy nguyên nhập kho đến SKU, dùng inventory_import_lines và các FK hiện có."),
        ("Không phải dư thừa", "orders ↔ payment_transactions", f"{row_counts_by_name.get('orders', 0)} / {row_counts_by_name.get('payment_transactions', 0)}", "orders thể hiện vòng đời đơn; payment_transactions thể hiện từng lần thu tiền/đối soát.", "Giữ tách biệt; một đơn có thể có nhiều giao dịch hoặc hoàn tiền."),
        ("Không phải dư thừa", "users.address ↔ orders.shipping_address", f"{row_counts_by_name.get('users', 0)} / {row_counts_by_name.get('orders', 0)}", "Địa chỉ hồ sơ có thể thay đổi; địa chỉ đơn cần bất biến để bảo toàn lịch sử giao hàng.", "Giữ snapshot shipping_address trong orders."),
    ]
    add_simple_table(doc, ["Mức đánh giá", "Đối tượng", "Số dòng", "Bằng chứng", "Khuyến nghị"], redundancy_rows, [1.35, 2.1, 0.85, 4.0, 4.0], font_size=7.8)

    add_heading(doc, "5. Các bảng đang 0 dòng nhưng chưa thể xem là dư thừa", 1)
    empty_tables = [(t["table_name"], TABLE_INFO.get(t["table_name"], ("", ""))[0], table_to_group.get(t["table_name"], "—")) for t in table_rows if counts.get(str(t["object_id"]), 0) == 0]
    add_simple_table(doc, ["Tên bảng", "Vai trò", "Nhóm"], empty_tables, [2.2, 4.5, 4.3], font_size=8.4)
    add_body(doc, "Các bảng 0 dòng hiện tại là trạng thái dữ liệu tại thời điểm snapshot, không phải bằng chứng bảng không được sử dụng. Ví dụ contact_inquiries/newsletter_subscribers chờ phát sinh form; review_likes và sepay_unmatched_transactions chỉ có dữ liệu khi người dùng thực hiện thao tác tương ứng.", size=9.3, color=GRAY)

    add_heading(doc, "6. Kiến nghị ưu tiên", 1)
    recommendations = [
        f"Cập nhật tài liệu chuẩn theo database hiện hành: {physical_count} bảng vật lý, {business_count} bảng nghiệp vụ và sysdiagrams là bảng kỹ thuật.",
        "Đặt quy ước tên bảng thống nhất; nhóm ML hiện dùng PascalCase (MLModelVersions, ProductDailyMetrics...) trong khi phần lớn bảng dùng snake_case.",
        "Xác định nguồn chuẩn cho số liệu tồn kho lịch sử: ProductInventorySnapshots cho lịch sử, ProductDailyMetrics cho feature ML; tránh báo cáo lấy hai nguồn khác nhau.",
        "Bổ sung ràng buộc hoặc bảng chi tiết lô nhập nếu nghiệp vụ yêu cầu biết mỗi lô đã phân bổ cho SKU nào; inventory_imports hiện chỉ lưu tổng lô.",
        "Đảm bảo cập nhật review_likes và helpful_count trong cùng transaction hoặc có cơ chế đối soát định kỳ.",
        "Xem xét retention/index partition cho user_events, inventory_movements và các bảng log khi dữ liệu tăng nhanh; không xóa chỉ vì snapshot hiện tại nhỏ.",
    ]
    for item in recommendations:
        add_bullet(doc, item)

    add_heading(doc, "7. Chi tiết từng bảng và từng thuộc tính", 1)
    add_body(doc, "Phần dưới đây được sinh từ metadata SQL Server tại thời điểm kiểm tra. Kiểu dữ liệu, NULL/mặc định, khóa, FK và ý nghĩa nghiệp vụ được trình bày cho từng cột.", size=9.3, color=GRAY)
    for table_row in table_rows:
        name = table_row["table_name"]
        add_table_section(doc, name, table_row, columns_by_table[name], keys, fks, indexes, checks, counts, table_to_group)

    add_heading(doc, "8. Phạm vi và giới hạn của kết luận", 1)
    add_bullet(doc, "Báo cáo kiểm tra schema và số dòng metadata trực tiếp; không đọc nội dung nhạy cảm như password_hash, raw_payload hoặc nội dung hội thoại để diễn giải nghiệp vụ.")
    add_bullet(doc, "Đánh giá dư thừa là đánh giá thiết kế và đối chiếu tham chiếu mã nguồn, không thay thế kiểm kê nghiệp vụ với chủ hệ thống.")
    add_bullet(doc, "Không thực hiện ALTER/DROP/DELETE nào trên database trong quá trình lập báo cáo.")
    add_bullet(doc, "Nếu schema tiếp tục thay đổi, cần chạy lại database/inspect_schema_snapshot.js rồi sinh lại báo cáo để cập nhật số liệu.")

    doc.save(OUTPUT_PATH)
    return OUTPUT_PATH, physical_count, business_count, len(snapshot["columns"])


if __name__ == "__main__":
    snap = load_snapshot()
    output, physical, business, columns = build_report(snap)
    print(json.dumps({"output": output, "physical_tables": physical, "business_tables": business, "columns": columns}, ensure_ascii=False))
