from pathlib import Path

from docx import Document
from docx.enum.section import WD_ORIENT
from docx.enum.table import WD_ALIGN_VERTICAL, WD_TABLE_ALIGNMENT
from docx.enum.text import WD_ALIGN_PARAGRAPH
from docx.oxml import OxmlElement, parse_xml
from docx.oxml.ns import nsdecls, qn
from docx.shared import Inches, Pt, RGBColor


STATUS = "MANUAL"


def case(case_id, title, data, expected, status=STATUS):
    return [case_id, title, data, expected, status]


SECTIONS = [
    (
        "1. QUẢN LÝ TÀI KHOẢN VÀ XÁC THỰC",
        "AUTH",
        [
            case("AUTH-01", "Đăng ký tài khoản mới thành công", "Họ tên hợp lệ; email mới; mật khẩu từ 6 ký tự", "Tạo tài khoản thành công; mật khẩu được băm; trả JWT và thông tin người dùng."),
            case("AUTH-02", "Đăng ký bằng email đã tồn tại", "Email đã có trong bảng users", "Từ chối đăng ký với HTTP 409; không tạo bản ghi trùng."),
            case("AUTH-03", "Đăng ký bằng email sai định dạng", "Email thiếu @ hoặc tên miền", "Hiển thị lỗi validation; không ghi dữ liệu vào DB."),
            case("AUTH-04", "Đăng ký với mật khẩu không đạt độ dài", "Mật khẩu ngắn hơn 6 ký tự", "Từ chối yêu cầu với HTTP 400 và thông báo rõ nguyên nhân."),
            case("AUTH-05", "Đăng ký bỏ trống trường bắt buộc", "Thiếu họ tên, email hoặc mật khẩu", "Form/API yêu cầu bổ sung trường còn thiếu; không tạo tài khoản."),
            case("AUTH-06", "Đăng nhập thành công", "Email và mật khẩu đúng của tài khoản đang hoạt động", "Trả HTTP 200, thông tin tài khoản và JWT hợp lệ."),
            case("AUTH-07", "Đăng nhập sai mật khẩu", "Email đúng, mật khẩu sai", "Trả HTTP 401; không tiết lộ chi tiết nhạy cảm."),
            case("AUTH-08", "Đăng nhập bằng tài khoản không tồn tại", "Email chưa đăng ký", "Trả HTTP 401 với thông báo đăng nhập không hợp lệ."),
            case("AUTH-09", "Đăng nhập tài khoản bị khóa", "Tài khoản is_active = 0", "Từ chối đăng nhập; thông báo tài khoản không hoạt động."),
            case("AUTH-10", "Xác thực thông tin phiên qua API /me", "Header Authorization: Bearer JWT hợp lệ", "Trả đúng user id, email, vai trò và thông tin tài khoản."),
            case("AUTH-11", "Đăng nhập Google thành công", "Google credential hợp lệ và email được xác thực", "Tạo hoặc cập nhật tài khoản; trả JWT nội bộ."),
            case("AUTH-12", "Đăng nhập Google credential không hợp lệ", "Credential rỗng, hết hạn hoặc sai chữ ký", "Từ chối đăng nhập với thông báo an toàn; không tạo user rác."),
            case("AUTH-13", "Yêu cầu quên mật khẩu hợp lệ", "Email tài khoản hợp lệ", "Tạo token reset có thời hạn; gửi email hoặc trả phản hồi cấu hình an toàn."),
            case("AUTH-14", "Reset mật khẩu bằng token hết hạn", "Reset token đã hết hạn hoặc không tồn tại", "Từ chối reset; mật khẩu cũ vẫn giữ nguyên."),
            case("AUTH-15", "Đổi mật khẩu khi đã đăng nhập", "Mật khẩu cũ đúng; mật khẩu mới đạt chuẩn", "Cập nhật password_hash; token cũ không còn được chấp nhận nếu chính sách yêu cầu."),
            case("AUTH-16", "Đổi mật khẩu với mật khẩu cũ sai", "Mật khẩu hiện tại không đúng", "Từ chối yêu cầu; không thay đổi mật khẩu trong DB."),
        ],
    ),
    (
        "2. HỒ SƠ, THÀNH VIÊN VÀ PHÂN QUYỀN",
        "USER",
        [
            case("USER-01", "Xem hồ sơ cá nhân", "JWT khách hàng hợp lệ", "Trả đầy đủ thông tin hồ sơ, hạng thành viên và thông tin liên hệ."),
            case("USER-02", "Cập nhật hồ sơ hợp lệ", "Họ tên, số điện thoại, địa chỉ hợp lệ", "Lưu thông tin mới; phản hồi hồ sơ sau cập nhật."),
            case("USER-03", "Cập nhật hồ sơ với số điện thoại sai", "Số điện thoại chứa ký tự hoặc sai độ dài", "Từ chối validation; dữ liệu cũ không bị thay đổi."),
            case("USER-04", "Xem thông tin giao hàng đã lưu", "JWT hợp lệ", "Trả danh sách/tập thông tin tỉnh, huyện, xã và địa chỉ giao hàng."),
            case("USER-05", "Truy cập hồ sơ khi thiếu JWT", "Request không có Authorization", "Trả HTTP 401 và không trả dữ liệu cá nhân."),
            case("USER-06", "Admin xem danh sách khách hàng", "JWT role ADMIN; tham số phân trang", "Trả danh sách người dùng đúng trang, tổng số và metadata phân trang."),
            case("USER-07", "Admin khóa hoặc mở khóa tài khoản", "User id tồn tại; isActive true/false", "Cập nhật trạng thái tài khoản; người dùng bị khóa không đăng nhập được."),
            case("USER-08", "Admin cập nhật dữ liệu người dùng", "User id và trường cập nhật hợp lệ", "Lưu thay đổi đúng user; không cho sửa dữ liệu ngoài quyền hạn."),
            case("USER-09", "Admin xóa tài khoản không hợp lệ", "User id không tồn tại hoặc tài khoản đang hoạt động", "Từ chối thao tác theo chính sách bảo toàn dữ liệu."),
            case("USER-10", "Tính hạng thành viên", "Tổng chi tiêu hoặc điểm thành viên thay đổi", "Hạng thành viên được tính đúng theo ngưỡng cấu hình."),
        ],
    ),
    (
        "3. DANH MỤC VÀ THUỘC TÍNH ĐỘNG",
        "CAT",
        [
            case("CAT-01", "Xem danh sách danh mục công khai", "GET /api/v1/categories", "Chỉ trả danh mục đang hoạt động và thông tin số sản phẩm theo chính sách."),
            case("CAT-02", "Admin xem toàn bộ danh mục", "JWT ADMIN; all=1", "Trả cả danh mục rỗng hoặc đang ẩn, kèm số lượng sản phẩm."),
            case("CAT-03", "Tạo danh mục mới", "Tên danh mục, slug, mô tả hợp lệ", "Tạo danh mục thành công; slug không trùng và hiển thị trong admin."),
            case("CAT-04", "Tạo danh mục trùng slug", "Slug đã tồn tại", "Từ chối thao tác; không tạo bản ghi thứ hai."),
            case("CAT-05", "Ẩn hoặc hiện danh mục", "Category id; isActive false/true", "Cập nhật trạng thái; danh mục ẩn không xuất hiện ở storefront."),
            case("CAT-06", "Xóa danh mục", "Gửi yêu cầu DELETE category", "Hệ thống từ chối xóa để bảo toàn lịch sử sản phẩm và đơn hàng."),
            case("CAT-07", "Xem thuộc tính của danh mục", "GET /categories/:id/attributes với quyền ADMIN", "Trả mã, tên, kiểu dữ liệu, options, bắt buộc, thứ tự và trạng thái."),
            case("CAT-08", "Thêm thuộc tính dạng văn bản", "Tên: Nồng độ; code: concentration; dataType=text", "Tạo thuộc tính trong category_attributes và hiển thị ở form sản phẩm."),
            case("CAT-09", "Thêm thuộc tính dạng số hoặc boolean", "dataType=number hoặc boolean", "Lưu đúng kiểu; form sinh input tương ứng; dữ liệu được kiểm tra hợp lệ."),
            case("CAT-10", "Thêm thuộc tính dạng danh sách", "dataType=select; options=30ml,50ml,100ml", "Lưu options JSON; form hiển thị đúng các lựa chọn."),
            case("CAT-11", "Từ chối thuộc tính select không có options", "dataType=select; options rỗng", "Trả lỗi validation; không tạo thuộc tính thiếu cấu hình."),
            case("CAT-12", "Từ chối mã thuộc tính trùng trong cùng danh mục", "Code đã có trong category_attributes", "Trả HTTP 409; thuộc tính cũ không bị ghi đè."),
            case("CAT-13", "Đánh dấu thuộc tính bắt buộc", "isRequired=true", "Form sản phẩm bắt buộc nhập giá trị; API từ chối nếu thiếu."),
            case("CAT-14", "Ẩn thuộc tính không còn sử dụng", "PATCH status với isActive=false", "Không hiển thị ở form mới; giá trị cũ vẫn được bảo toàn."),
            case("CAT-15", "Danh mục mới không có thuộc tính chung", "Tạo category mới; không khai báo fit/material/lining/hardware", "Form chỉ hiển thị thuộc tính do danh mục khai báo, không ép nhập thuộc tính cũ."),
            case("CAT-16", "Lưu giá trị thuộc tính động của sản phẩm", "Product id; attributeId; value", "Ghi tên thuộc tính ở category_attributes và giá trị ở product_attribute_values."),
            case("CAT-17", "Chuyển dữ liệu thuộc tính cũ", "Sản phẩm đã có fit/material/lining/hardware trước migration", "Dữ liệu cũ được sao chép sang bảng giá trị mới và vẫn hiển thị đúng."),
            case("CAT-18", "Xem thuộc tính động trên chi tiết sản phẩm", "GET /products/:id", "API trả mảng attributes gồm tên, kiểu, trạng thái và value_text."),
        ],
    ),
    (
        "4. QUẢN LÝ SẢN PHẨM, BIẾN THỂ VÀ HÌNH ẢNH",
        "PRD",
        [
            case("PRD-01", "Xem danh sách sản phẩm", "GET /api/v1/products với page và limit", "Trả danh sách đúng phân trang, tổng số và dữ liệu sản phẩm đang bán."),
            case("PRD-02", "Xem chi tiết sản phẩm", "Product id hợp lệ", "Trả mô tả, danh mục, ảnh, biến thể, tồn kho và attributes."),
            case("PRD-03", "Xem sản phẩm không tồn tại", "Product id không có trong DB", "Trả HTTP 404; giao diện hiển thị thông báo phù hợp."),
            case("PRD-04", "Admin tạo sản phẩm đầy đủ", "Tên, danh mục, giá, ảnh, biến thể hợp lệ", "Tạo sản phẩm, variants, ảnh và giá trị thuộc tính trong một giao dịch."),
            case("PRD-05", "Tạo sản phẩm thiếu tên", "name rỗng", "Trả HTTP 400; không tạo sản phẩm."),
            case("PRD-06", "Tạo sản phẩm có giá không hợp lệ", "basePrice bằng 0, âm hoặc không phải số", "Từ chối validation; không ghi DB."),
            case("PRD-07", "Tạo sản phẩm không có tồn kho hợp lệ", "Các variant đều có stock bằng 0", "Từ chối nếu chính sách yêu cầu ít nhất một variant có hàng."),
            case("PRD-08", "Tạo sản phẩm với nhiều biến thể", "Nhiều màu, size, giá và stock", "Tạo đúng từng dòng product_variants; không trùng khóa biến thể."),
            case("PRD-09", "Từ chối biến thể trùng màu và size", "Hai variant cùng color và size", "Trả lỗi; không tạo dữ liệu biến thể trùng."),
            case("PRD-10", "Cập nhật sản phẩm", "Product id; trường cơ bản và variants mới", "Cập nhật đúng bản ghi; giá trị attributes được upsert."),
            case("PRD-11", "Đổi sản phẩm sang danh mục khác", "categoryId mới và attributes tương ứng", "Cập nhật danh mục; giữ hoặc thay thế giá trị thuộc tính theo danh mục mới."),
            case("PRD-12", "Xóa mềm sản phẩm", "DELETE product id với quyền ADMIN", "Sản phẩm chuyển trạng thái không hoạt động; lịch sử đơn hàng vẫn giữ."),
            case("PRD-13", "Admin bật/tắt hiển thị sản phẩm", "PATCH visibility", "Cập nhật is_active; storefront phản ánh ngay sau invalidation cache."),
            case("PRD-14", "Tải nhiều ảnh sản phẩm", "Danh sách tối đa số ảnh cho phép", "Lưu ảnh, đánh dấu thumbnail và liên kết đúng product_id."),
            case("PRD-15", "Từ chối ảnh sai định dạng hoặc quá dung lượng", "Base64/URL sai hoặc vượt giới hạn", "Trả lỗi validation; không để file rác hoặc bản ghi mồ côi."),
            case("PRD-16", "Điều chỉnh tồn kho theo biến thể", "Variant id; quantity tăng/giảm; lý do", "Cập nhật tồn kho nguyên tử và ghi lịch sử điều chỉnh."),
            case("PRD-17", "Tìm kiếm sản phẩm bằng từ khóa", "search=Cashmere hoặc tên sản phẩm", "Trả sản phẩm phù hợp; không lỗi khi từ khóa có dấu tiếng Việt."),
            case("PRD-18", "Sắp xếp sản phẩm theo giá", "sort=price-asc hoặc price-desc", "Kết quả sắp xếp đúng thứ tự và vẫn giữ phân trang."),
        ],
    ),
    (
        "5. BỘ LỌC, TÌM KIẾM VÀ GỢI Ý SẢN PHẨM",
        "SRCH",
        [
            case("SRCH-01", "Lấy bộ lọc theo toàn bộ danh mục", "GET /products/filters?category=all", "Trả các nhóm size, màu, chất liệu, phom và khoảng giá hợp lệ."),
            case("SRCH-02", "Lấy bộ lọc theo danh mục giày", "category=giay-phu-kien", "Chỉ trả size giày và thuộc tính phù hợp; không lẫn size quần áo."),
            case("SRCH-03", "Lọc theo danh mục và size", "category, size", "Chỉ trả sản phẩm có biến thể đúng size và còn hàng theo chính sách."),
            case("SRCH-04", "Lọc theo màu sắc", "color=đen hoặc giá trị màu tương đương", "Nhận diện đúng màu sản phẩm, không phân biệt lỗi mã hóa không đáng kể."),
            case("SRCH-05", "Lọc theo khoảng giá", "minPrice và maxPrice hợp lệ", "Tất cả kết quả nằm trong khoảng giá đã chọn."),
            case("SRCH-06", "Từ chối tham số lọc quá dài", "Chuỗi filter vượt giới hạn", "Trả HTTP 400; tránh truy vấn và log bất thường."),
            case("SRCH-07", "Gợi ý sản phẩm cá nhân hóa", "User đã đăng nhập và có lịch sử xem/mua", "Trả danh sách gợi ý phù hợp với hành vi và không lặp sản phẩm không còn bán."),
            case("SRCH-08", "Gợi ý cho khách chưa đăng nhập", "Request không có user token", "Trả gợi ý phổ biến hoặc theo session mà không làm lộ dữ liệu khách khác."),
            case("SRCH-09", "Sản phẩm tương tự", "GET /recommendations/similar/:productId", "Trả các sản phẩm cùng nhóm/thuộc tính, khác sản phẩm gốc."),
            case("SRCH-10", "Tìm kiếm bằng hình ảnh", "Image data hợp lệ", "Phân tích ảnh và trả các sản phẩm tương đồng; lỗi AI được xử lý an toàn."),
            case("SRCH-11", "Tìm kiếm hình ảnh không hợp lệ", "Payload không có ảnh hoặc ảnh sai format", "Trả HTTP 400; không gọi dịch vụ AI không cần thiết."),
        ],
    ),
    (
        "6. GIỎ HÀNG VÀ QUY TRÌNH CHECKOUT",
        "CART",
        [
            case("CART-01", "Thêm sản phẩm vào giỏ", "Product, variant, màu, size và quantity hợp lệ", "Giỏ hàng có đúng dòng sản phẩm; badge và tổng tiền được cập nhật."),
            case("CART-02", "Gộp sản phẩm trùng biến thể", "Thêm cùng product, màu và size lần hai", "Không tạo dòng trùng; cộng dồn số lượng."),
            case("CART-03", "Tách dòng khi khác biến thể", "Cùng product nhưng khác size hoặc màu", "Tạo dòng giỏ hàng riêng biệt."),
            case("CART-04", "Tăng số lượng sản phẩm", "Bấm nút + hoặc thay quantity hợp lệ", "Số lượng và tổng tiền cập nhật chính xác."),
            case("CART-05", "Giảm số lượng sản phẩm", "Bấm nút - khi quantity lớn hơn 1", "Giảm một đơn vị và tính lại tổng tiền."),
            case("CART-06", "Không cho quantity nhỏ hơn 1", "Giảm quantity đang bằng 1", "Giữ quantity tối thiểu bằng 1 hoặc yêu cầu xóa dòng."),
            case("CART-07", "Xóa dòng khỏi giỏ", "Bấm nút xóa tại một sản phẩm", "Dòng bị xóa; badge và tổng tiền được cập nhật."),
            case("CART-08", "Chọn hoặc bỏ chọn sản phẩm thanh toán", "Thay đổi checkbox sản phẩm", "Subtotal chỉ tính các dòng được chọn."),
            case("CART-09", "Giỏ hàng rỗng", "Xóa toàn bộ dòng hoặc chưa thêm sản phẩm", "Hiển thị trạng thái giỏ trống và nút tiếp tục mua sắm."),
            case("CART-10", "Đồng bộ giỏ hàng với tài khoản", "JWT và dữ liệu cart local", "API lưu/đồng bộ đúng các dòng hợp lệ; không nhân đôi sản phẩm."),
            case("CART-11", "Chặn sản phẩm hết hàng", "Variant stock = 0 hoặc sản phẩm inactive", "Không cho checkout; thông báo sản phẩm không còn khả dụng."),
            case("CART-12", "Chặn số lượng vượt tồn kho", "Quantity lớn hơn stock hiện tại", "Hiển thị tồn kho còn lại và yêu cầu điều chỉnh quantity."),
            case("CART-13", "Khách chưa đăng nhập vào checkout", "User chưa có JWT", "Chuyển sang đăng nhập hoặc yêu cầu đăng nhập theo chính sách hệ thống."),
            case("CART-14", "Giữ dữ liệu giỏ khi refresh trang", "Reload cart.html", "Giỏ hàng được khôi phục từ local/session hoặc server theo trạng thái đăng nhập."),
            case("CART-15", "Tính tổng tiền chính xác", "Nhiều dòng, quantity và giá khác nhau", "Subtotal, giảm giá, phí vận chuyển và grand total khớp công thức."),
        ],
    ),
    (
        "7. ĐẶT HÀNG, VẬN CHUYỂN VÀ THANH TOÁN",
        "ORDER",
        [
            case("ORDER-01", "Lấy danh sách tỉnh giao hàng", "JWT hợp lệ; GET /shipping/provinces", "Trả danh sách tỉnh/thành từ dịch vụ vận chuyển hoặc cache."),
            case("ORDER-02", "Lấy quận/huyện theo tỉnh", "province id hợp lệ", "Trả đúng quận/huyện thuộc tỉnh được chọn."),
            case("ORDER-03", "Lấy phường/xã theo quận", "district id hợp lệ", "Trả đúng phường/xã thuộc quận được chọn."),
            case("ORDER-04", "Tính phí vận chuyển", "Thông tin địa chỉ, khối lượng, dịch vụ", "Trả phí và thời gian dự kiến; lỗi nhà vận chuyển có fallback an toàn."),
            case("ORDER-05", "Đặt hàng COD thành công", "Cart hợp lệ; địa chỉ; paymentMethod=COD", "Tạo order và order_items; trừ/giữ kho đúng; trạng thái đơn hợp lệ."),
            case("ORDER-06", "Từ chối đặt hàng thiếu địa chỉ", "Thiếu tên người nhận, điện thoại hoặc địa chỉ", "Trả HTTP 400; không tạo đơn."),
            case("ORDER-07", "Từ chối đặt hàng vượt tồn kho", "Quantity lớn hơn tồn kho thực tế", "Trả lỗi tồn kho; không trừ kho và không tạo order dang dở."),
            case("ORDER-08", "Giữ tồn kho cho đơn QR", "paymentMethod=SEPAY_QR; cart hợp lệ", "Tạo phiên thanh toán, trạng thái chờ và thời hạn giữ kho."),
            case("ORDER-09", "Lấy trạng thái thanh toán", "Order code hợp lệ", "Trả isPaid, paymentStatus, trạng thái đơn và thời hạn chờ."),
            case("ORDER-10", "Truy vấn trạng thái đơn của người khác", "Order code thuộc tài khoản khác", "Trả HTTP 403/404; không lộ thông tin đơn."),
            case("ORDER-11", "Webhook SePay đúng API key", "Payload giao dịch khớp reference và số tiền", "Đánh dấu thanh toán PAID; cập nhật đơn một lần và ghi ledger."),
            case("ORDER-12", "Webhook SePay sai API key", "API key không hợp lệ", "Trả HTTP 401; không cập nhật trạng thái hoặc tồn kho."),
            case("ORDER-13", "Webhook SePay trùng giao dịch", "Gửi lại cùng referenceCode", "Xử lý idempotent; không cộng tiền hoặc trừ kho lần hai."),
            case("ORDER-14", "Đơn QR hết hạn thanh toán", "Quá thời hạn holdExpiresAt", "Job giải phóng kho và chuyển đơn về trạng thái phù hợp."),
            case("ORDER-15", "Khách xem lịch sử đơn hàng", "JWT khách hàng", "Chỉ trả các đơn thuộc chính tài khoản; có phân trang nếu cần."),
            case("ORDER-16", "Khách hủy đơn hợp lệ", "Order còn cho phép hủy", "Chuyển trạng thái CANCELLED; hoàn tồn kho đúng một lần."),
            case("ORDER-17", "Chặn hủy đơn đã giao", "Order status SHIPPED hoặc COMPLETED", "Từ chối hủy theo state machine; không hoàn kho sai."),
            case("ORDER-18", "Admin xem toàn bộ đơn hàng", "JWT ADMIN; filter và phân trang", "Trả danh sách đơn toàn hệ thống theo quyền admin."),
            case("ORDER-19", "Admin cập nhật trạng thái đơn hợp lệ", "Order id; trạng thái chuyển tiếp hợp lệ", "Cập nhật state, ghi lịch sử và thông báo nếu có."),
            case("ORDER-20", "Admin cập nhật trạng thái trái quy trình", "Ví dụ COMPLETED chuyển ngược PENDING", "Từ chối chuyển trạng thái không hợp lệ."),
            case("ORDER-21", "Admin chạy dọn đơn hết hạn", "POST cleanup-expired", "Các đơn hết hạn được xử lý, tồn kho được giải phóng và có log."),
            case("ORDER-22", "Khách theo dõi vận đơn", "Order/shipment code hợp lệ", "Trả trạng thái tracking, mốc thời gian và thông tin giao hàng."),
        ],
    ),
    (
        "8. ĐÁNH GIÁ, YÊU THÍCH VÀ TƯƠNG TÁC SẢN PHẨM",
        "SOCIAL",
        [
            case("SOCIAL-01", "Xem đánh giá công khai của sản phẩm", "Product id hợp lệ", "Trả danh sách review đã được duyệt và thống kê sao."),
            case("SOCIAL-02", "Kiểm tra quyền đánh giá", "JWT và product id", "Cho biết user đã mua/đã đánh giá sản phẩm hay chưa."),
            case("SOCIAL-03", "Tạo đánh giá hợp lệ", "Đơn đã hoàn thành; rating 1-5; nội dung hợp lệ", "Tạo review ở trạng thái chờ duyệt hoặc theo chính sách."),
            case("SOCIAL-04", "Đánh giá khi chưa mua sản phẩm", "JWT nhưng không có order hoàn thành", "Từ chối tạo review theo điều kiện nghiệp vụ."),
            case("SOCIAL-05", "Đánh giá sai số sao", "rating = 0, 6 hoặc chuỗi", "Trả HTTP 400; không tạo dữ liệu."),
            case("SOCIAL-06", "Admin duyệt đánh giá", "Review id; quyền ADMIN", "Review chuyển sang hiển thị công khai và cập nhật thống kê."),
            case("SOCIAL-07", "Admin xóa đánh giá", "Review id tồn tại", "Review bị xóa/ẩn; không ảnh hưởng đơn hàng."),
            case("SOCIAL-08", "Thích hoặc bỏ thích review", "JWT; review id", "Tạo/xóa lượt thích idempotent và cập nhật count."),
            case("SOCIAL-09", "Thêm sản phẩm vào wishlist", "JWT; product id", "Tạo wishlist item; không tạo trùng."),
            case("SOCIAL-10", "Xem và xóa wishlist", "JWT; product id khi xóa", "Trả đúng danh sách cá nhân; xóa đúng sản phẩm được chọn."),
        ],
    ),
    (
        "9. CHAT AI, LỊCH SỬ VÀ TÌM KIẾM THÔNG MINH",
        "AI",
        [
            case("AI-01", "Khách chưa đăng nhập gửi câu hỏi AI", "POST /ai/chat; message hợp lệ; không có JWT", "AI trả câu trả lời; phiên khách được nhận diện bằng session nếu có."),
            case("AI-02", "Người dùng đã đăng nhập chat AI", "JWT; message và session hợp lệ", "Trả câu trả lời và gắn lịch sử với user/session."),
            case("AI-03", "Chat AI kèm ngữ cảnh sản phẩm", "Message chứa product id hoặc trang sản phẩm", "AI trả tư vấn dựa trên sản phẩm tồn tại, không bịa dữ liệu cơ bản."),
            case("AI-04", "Chat AI với message rỗng", "message = '' hoặc vượt giới hạn", "Trả HTTP 400; không gọi model."),
            case("AI-05", "Xem danh sách phiên chat", "JWT hoặc session guest", "Trả các phiên thuộc đúng người dùng/phiên hiện tại."),
            case("AI-06", "Xem lịch sử chat", "session id hoặc JWT hợp lệ", "Trả đúng thứ tự tin nhắn và không lộ lịch sử của phiên khác."),
            case("AI-07", "Xóa lịch sử chat", "JWT/session hiện tại", "Xóa hoặc ẩn đúng lịch sử của chủ sở hữu."),
            case("AI-08", "Khách chưa đăng nhập mở trang lịch sử", "Không có user token; có session id", "Có thể xem lịch sử trong cùng trình duyệt/phiên nếu chính sách cho phép."),
            case("AI-09", "Gửi feedback cho câu trả lời AI", "Message id; helpful hoặc rating hợp lệ", "Lưu feedback; không tạo bản ghi trùng khi gửi lại."),
            case("AI-10", "AI service không phản hồi", "Timeout hoặc lỗi dịch vụ AI", "API trả fallback thân thiện; backend không crash và có log."),
            case("AI-11", "Tìm kiếm sản phẩm bằng ảnh", "Image data hợp lệ", "Trả danh sách sản phẩm tương đồng hoặc thông báo không tìm thấy."),
            case("AI-12", "Chặn request AI quá tần suất", "Gửi nhiều request vượt rate limit", "Trả HTTP 429; không làm nghẽn dịch vụ."),
        ],
    ),
    (
        "10. MÃ GIẢM GIÁ, VOUCHER VÀ CHIẾN DỊCH",
        "VOUCHER",
        [
            case("VOUCHER-01", "Áp dụng mã giảm giá hợp lệ", "Coupon code; đơn đủ điều kiện", "Tính đúng số tiền giảm và tổng thanh toán mới."),
            case("VOUCHER-02", "Áp dụng mã không tồn tại", "Coupon code sai", "Từ chối áp dụng; tổng tiền không thay đổi."),
            case("VOUCHER-03", "Mã chưa đủ giá trị đơn tối thiểu", "Đơn dưới min_order_value", "Thông báo điều kiện chưa đạt; không trừ giảm giá."),
            case("VOUCHER-04", "Mã hết hạn", "Coupon có expired_at nhỏ hơn hiện tại", "Từ chối áp dụng mã hết hạn."),
            case("VOUCHER-05", "Mã vượt số lượt dùng", "Coupon usage_count đạt max_uses", "Từ chối áp dụng; không tăng usage_count."),
            case("VOUCHER-06", "Voucher thuộc danh mục/sản phẩm", "Đơn không chứa item đủ điều kiện", "Từ chối hoặc tính giảm đúng phạm vi cấu hình."),
            case("VOUCHER-07", "Xem ví voucher cá nhân", "JWT khách hàng", "Trả voucher được cấp, trạng thái đã dùng/chưa dùng và hạn dùng."),
            case("VOUCHER-08", "Validate voucher trong ví", "Wallet voucher id; cart", "Trả khả năng áp dụng và số tiền giảm dự kiến."),
            case("VOUCHER-09", "Đánh dấu thông báo voucher đã đọc", "Notification id thuộc user", "Cập nhật read_at; không sửa thông báo của user khác."),
            case("VOUCHER-10", "Khách nhận voucher chiến dịch first-come", "Campaign id còn quota", "Cấp voucher một lần; giảm quota nguyên tử."),
            case("VOUCHER-11", "Chặn nhận voucher khi hết quota", "Campaign id quota = 0", "Trả lỗi hết lượt; không cấp thêm voucher."),
            case("VOUCHER-12", "Admin tạo và quản lý campaign", "Thông tin campaign, thời gian, quota hợp lệ", "Tạo/cập nhật/ẩn/xóa campaign theo quyền ADMIN và lưu lịch sử phù hợp."),
            case("VOUCHER-13", "Admin cấp voucher thủ công", "Customer list; voucher template; số lượng", "Cấp đúng đối tượng, không cấp trùng và tạo thông báo."),
            case("VOUCHER-14", "Admin thu hồi voucher", "Customer voucher id", "Voucher chuyển trạng thái revoked và không thể áp dụng tiếp."),
        ],
    ),
    (
        "11. BLOG, LIÊN HỆ, NEWSLETTER VÀ TRANG THÔNG TIN",
        "CONTENT",
        [
            case("CONTENT-01", "Xem danh sách bài viết", "GET /blogs với phân trang", "Trả bài viết đang công khai theo thứ tự cấu hình."),
            case("CONTENT-02", "Xem bài viết bằng slug", "Slug bài viết tồn tại", "Trả tiêu đề, nội dung, ảnh, tác giả và ngày đăng."),
            case("CONTENT-03", "Xem bài viết không tồn tại", "Slug/id không có", "Trả HTTP 404 và giao diện trang lỗi phù hợp."),
            case("CONTENT-04", "Gửi form liên hệ hợp lệ", "Họ tên, email, nội dung", "Lưu inquiry; phản hồi gửi thành công cho khách."),
            case("CONTENT-05", "Gửi form liên hệ thiếu dữ liệu", "Email sai hoặc nội dung rỗng", "Trả lỗi validation; không lưu inquiry rác."),
            case("CONTENT-06", "Admin xem danh sách liên hệ", "JWT ADMIN; filter/phân trang", "Trả các yêu cầu liên hệ và trạng thái xử lý."),
            case("CONTENT-07", "Đăng ký newsletter", "Email hợp lệ chưa đăng ký", "Lưu subscriber; phản hồi đăng ký thành công."),
            case("CONTENT-08", "Đăng ký newsletter trùng email", "Email đã có trong newsletter", "Không tạo bản ghi trùng; trả thông báo phù hợp."),
            case("CONTENT-09", "Mở trang chính sách và hướng dẫn", "Truy cập shipping, refund, warranty, privacy", "Trang tĩnh hiển thị đúng nội dung, liên kết và điều hướng."),
        ],
    ),
    (
        "12. ADMIN, KHO HÀNG, BÁO CÁO VÀ PHÂN TÍCH",
        "ADMIN",
        [
            case("ADMIN-01", "Admin dashboard tải thống kê", "JWT ADMIN; mở admin.html", "Hiển thị doanh thu, đơn hàng, khách hàng, tồn kho và thẻ thống kê."),
            case("ADMIN-02", "Admin xem danh sách sản phẩm", "GET /admin/products; page, search, category", "Trả danh sách sản phẩm theo bộ lọc và phân trang."),
            case("ADMIN-03", "Admin xem chi tiết sản phẩm", "Product id; JWT ADMIN", "Trả chi tiết nội bộ gồm variants, tồn kho và lịch sử cần thiết."),
            case("ADMIN-04", "Xem tồn kho theo sản phẩm", "Product ids", "Trả tồn kho tổng, tồn theo màu/size và cảnh báo nếu thấp."),
            case("ADMIN-05", "Điều chỉnh tăng tồn kho", "Variant id; quantity dương; reason", "Tăng tồn kho nguyên tử; ghi inventory movement."),
            case("ADMIN-06", "Điều chỉnh giảm tồn kho", "Variant id; quantity hợp lệ", "Giảm tồn kho không vượt số lượng hiện có; ghi lý do."),
            case("ADMIN-07", "Từ chối điều chỉnh tồn kho âm", "Quantity âm hoặc không phải số nguyên", "Trả lỗi validation; tồn kho không thay đổi."),
            case("ADMIN-08", "Xem đơn vị tồn kho truy xuất", "GET inventory/units", "Trả unit code, batch, trạng thái và product/variant liên quan."),
            case("ADMIN-09", "Xem lịch sử một đơn vị tồn kho", "Unit code tồn tại", "Trả đầy đủ các lần nhập, xuất, hoàn, điều chỉnh theo thời gian."),
            case("ADMIN-10", "Nhập kho theo lô", "Batch code; product/variant; quantity; giá vốn", "Tạo batch, tăng kho và ghi lịch sử nhập kho."),
            case("ADMIN-11", "Trả đơn vị tồn kho", "Unit code đang xuất; thông tin lý do", "Đổi trạng thái unit và tăng lại tồn theo quy tắc."),
            case("ADMIN-12", "Xem báo cáo doanh thu", "Khoảng thời gian và filter", "Tổng hợp doanh thu, đơn, hoàn tiền đúng khoảng thời gian."),
            case("ADMIN-13", "Xuất báo cáo doanh thu CSV", "GET export với date range", "Tải file CSV đúng header, encoding và dữ liệu."),
            case("ADMIN-14", "Báo cáo dòng tiền", "Khoảng thời gian", "Phân loại tiền vào, tiền ra, hoàn tiền và số dư theo kỳ."),
            case("ADMIN-15", "Đối soát thanh toán", "Báo cáo payment reconciliation", "Liệt kê giao dịch khớp, chưa khớp và cho phép xử lý đúng quyền."),
            case("ADMIN-16", "Tạo bản ghi hoàn tiền", "Order/payment; số tiền; lý do", "Lưu refund record và không vượt số tiền có thể hoàn."),
            case("ADMIN-17", "Cập nhật workflow hoàn tiền", "Refund id; trạng thái tiếp theo", "Chỉ cho phép chuyển trạng thái hợp lệ và ghi người xử lý."),
            case("ADMIN-18", "Báo cáo đơn hàng", "Date range, status, payment method", "Trả số liệu đơn hàng theo bộ lọc và tổng hợp."),
            case("ADMIN-19", "Báo cáo biến động tồn kho", "Date range; product/variant filter", "Trả lịch sử nhập, xuất, điều chỉnh, hoàn kho."),
            case("ADMIN-20", "Báo cáo đánh giá và phản hồi AI", "Date range và filter", "Trả thống kê rating, feedback hữu ích và dữ liệu audit."),
            case("ADMIN-21", "Báo cáo analytics overview", "JWT ADMIN; date range", "Trả lượt xem, click, chuyển đổi, doanh thu và người dùng."),
            case("ADMIN-22", "Phễu chuyển đổi và timeline", "GET conversion-funnel/timeline", "Trả dữ liệu đúng thứ tự thời gian và các bước funnel."),
            case("ADMIN-23", "Báo cáo tìm kiếm và sản phẩm bán chạy", "GET analytics/search/top-products", "Trả từ khóa, lượt tìm, click và top sản phẩm theo kỳ."),
            case("ADMIN-24", "Dữ liệu realtime và stream doanh thu", "Kết nối SSE hoặc endpoint realtime", "Nhận sự kiện mới đúng định dạng; ngắt kết nối được xử lý an toàn."),
            case("ADMIN-25", "Dự báo tồn kho và doanh thu bằng AI", "Product/date range và quyền admin", "Trả forecast, mức rủi ro thiếu hàng và chỉ số model."),
            case("ADMIN-26", "Chạy aggregation hoặc trigger model", "Endpoint trigger với quyền ADMIN", "Job chạy được, có phản hồi trạng thái và không tạo job trùng ngoài ý muốn."),
        ],
    ),
    (
        "13. THEO DÕI HÀNH VI, SESSION VÀ QUYỀN RIÊNG TƯ",
        "TRACK",
        [
            case("TRACK-01", "Lưu lựa chọn cookie/consent", "Consent categories và session", "Lưu consent đúng session/user; có thể cập nhật hoặc thu hồi."),
            case("TRACK-02", "Bắt đầu session khách", "POST /tracking/session/start", "Tạo session id; không yêu cầu đăng nhập."),
            case("TRACK-03", "Heartbeat session", "Session id hợp lệ", "Cập nhật last_seen; không tạo session trùng."),
            case("TRACK-04", "Ghi một sự kiện hành vi", "event name; page; product/category tùy chọn", "Lưu event với metadata hợp lệ và không làm lộ PII không cần thiết."),
            case("TRACK-05", "Ghi nhiều sự kiện theo batch", "Mảng event hợp lệ", "Lưu các event hợp lệ; báo rõ phần tử lỗi nếu có."),
            case("TRACK-06", "Đồng bộ giỏ hàng cho tracking", "Session/user và cart items", "Lưu tín hiệu cart đúng chủ thể, không thay đổi đơn hàng thật."),
            case("TRACK-07", "Hợp nhất session sau đăng nhập", "Session guest chuyển sang user", "Các sự kiện được liên kết theo chính sách; không mất session quan trọng."),
            case("TRACK-08", "Từ chối event payload bất thường", "Thiếu tên event hoặc metadata quá lớn", "Trả lỗi validation; không ghi dữ liệu rác."),
        ],
    ),
    (
        "14. BẢO MẬT, PHÂN QUYỀN VÀ XỬ LÝ LỖI",
        "SEC",
        [
            case("SEC-01", "Chặn API ADMIN không có token", "Gọi endpoint admin không Authorization", "Trả HTTP 401; không truy vấn dữ liệu quản trị."),
            case("SEC-02", "Chặn khách hàng gọi API ADMIN", "JWT role CUSTOMER gọi endpoint admin", "Trả HTTP 403; không thực hiện thao tác."),
            case("SEC-03", "JWT hết hạn hoặc sai chữ ký", "Token hết hạn/sửa payload", "Trả HTTP 401 và yêu cầu đăng nhập lại."),
            case("SEC-04", "Chống SQL injection ở tham số tìm kiếm", "Từ khóa chứa dấu nháy và câu lệnh SQL", "Không thực thi lệnh ngoài ý muốn; trả kết quả an toàn hoặc lỗi validation."),
            case("SEC-05", "Chống XSS ở tên sản phẩm và nội dung", "Input chứa script/html nguy hiểm", "Dữ liệu được escape khi hiển thị; không chạy JavaScript trên trình duyệt."),
            case("SEC-06", "Rate limit API nhạy cảm", "Gửi liên tục login, reset hoặc AI chat", "Trả HTTP 429 khi vượt ngưỡng; server vẫn hoạt động ổn định."),
            case("SEC-07", "Xử lý route không tồn tại", "Gọi URL API sai", "Trả JSON 404 thống nhất, không lộ stack trace hoặc thông tin hệ thống."),
            case("SEC-08", "Xử lý lỗi DB và rollback giao dịch", "Giả lập lỗi khi lưu order/product giữa transaction", "Rollback toàn bộ phần đã ghi; không tồn tại dữ liệu nửa chừng."),
            case("SEC-09", "Invalidation cache sau cập nhật", "Cập nhật product/category/order", "Cache liên quan bị xóa; request sau trả dữ liệu mới."),
            case("SEC-10", "Kiểm tra CORS và header bảo mật", "Request từ origin được phép/không được phép", "Chỉ origin hợp lệ được truy cập; header Helmet được thiết lập."),
            case("SEC-11", "Kiểm tra quyền sở hữu tài nguyên", "User A truy cập wishlist/order/chat của user B", "Trả HTTP 403/404; không lộ dữ liệu người khác."),
            case("SEC-12", "Kiểm tra khả năng tương thích giao diện", "Mở các trang chính trên desktop và mobile", "Không vỡ layout; bảng, form, modal và menu hoạt động theo kích thước màn hình."),
        ],
    ),
]


def apply_execution_statuses():
    """Map each report row to an evidence-based status from the executed suites.

    PASS means an automated test or smoke test covered the case. MANUAL means the
    case still needs an interactive browser or an external sandbox. BLOCKED means
    the existing test fixture could not run because it is stale or incomplete.
    """
    for _title, _prefix, items in SECTIONS:
        for item in items:
            item[4] = "MANUAL"

    def mark(prefix, numbers, status):
        wanted = {f"{prefix}-{number:02d}" for number in numbers}
        for _title, _section_prefix, items in SECTIONS:
            for item in items:
                if item[0] in wanted:
                    item[4] = status

    def all_numbers(prefix, end):
        return range(1, end + 1)

    mark("AUTH", all_numbers("AUTH", 14), "PASS")
    mark("USER", [5], "PASS")
    mark("CAT", [1, 2, 3, 4, 5, 6, 7, 8, 16, 17, 18], "PASS")
    mark("PRD", [1, 2, 3, 5, 6, 17, 18], "PASS")
    mark("SRCH", [1, 2, 3, 4, 5, 6, 7, 8, 9, 10], "PASS")
    mark("CART", all_numbers("CART", 13), "PASS")
    mark("ORDER", [6, 7], "PASS")
    mark("AI", all_numbers("AI", 12), "PASS")
    mark("VOUCHER", [7, 9, 10, 11, 12, 13], "PASS")
    mark("CONTENT", [1, 9], "PASS")
    mark("ADMIN", [1, 2, 4, 21, 22, 23, 24, 25, 26], "PASS")
    mark("TRACK", all_numbers("TRACK", 8), "PASS")
    mark("SEC", [1, 2, 3, 4, 5, 6, 7, 9, 10, 11], "PASS")

    # These cases were re-run after synchronizing fixtures with the current
    # variant_price/category_attributes/inventory_units schema.
    mark("PRD", [4, 5, 6, 8, 9, 10, 11, 12, 13, 14, 15, 16], "PASS")
    mark("ORDER", [5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 16, 17], "PASS")
    mark("ADMIN", [3, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16, 17, 18, 19, 20], "PASS")


apply_execution_statuses()


def set_cell_margins(cell, top=70, bottom=70, left=80, right=80):
    tc_pr = cell._tc.get_or_add_tcPr()
    tc_mar = tc_pr.first_child_found_in("w:tcMar")
    if tc_mar is None:
        tc_mar = OxmlElement("w:tcMar")
        tc_pr.append(tc_mar)
    for name, value in (("top", top), ("bottom", bottom), ("start", left), ("end", right)):
        node = tc_mar.find(qn(f"w:{name}"))
        if node is None:
            node = OxmlElement(f"w:{name}")
            tc_mar.append(node)
        node.set(qn("w:w"), str(value))
        node.set(qn("w:type"), "dxa")


def set_table_borders(table, color="808080"):
    borders = parse_xml(
        f'<w:tblBorders {nsdecls("w")}>'
        f'<w:top w:val="single" w:sz="6" w:space="0" w:color="{color}"/>'
        f'<w:left w:val="single" w:sz="6" w:space="0" w:color="{color}"/>'
        f'<w:bottom w:val="single" w:sz="6" w:space="0" w:color="{color}"/>'
        f'<w:right w:val="single" w:sz="6" w:space="0" w:color="{color}"/>'
        f'<w:insideH w:val="single" w:sz="4" w:space="0" w:color="{color}"/>'
        f'<w:insideV w:val="single" w:sz="4" w:space="0" w:color="{color}"/>'
        f'</w:tblBorders>'
    )
    tbl_pr = table._tbl.tblPr
    old = tbl_pr.find(qn("w:tblBorders"))
    if old is not None:
        tbl_pr.remove(old)
    tbl_pr.append(borders)


def set_cell_shading(cell, fill):
    tc_pr = cell._tc.get_or_add_tcPr()
    shading = tc_pr.find(qn("w:shd"))
    if shading is None:
        shading = OxmlElement("w:shd")
        tc_pr.append(shading)
    shading.set(qn("w:fill"), fill)


def keep_row_together(row, repeat_header=False):
    tr_pr = row._tr.get_or_add_trPr()
    cant_split = OxmlElement("w:cantSplit")
    tr_pr.append(cant_split)
    if repeat_header:
        header = OxmlElement("w:tblHeader")
        header.set(qn("w:val"), "true")
        tr_pr.append(header)


def set_run_font(run, size=9.5, bold=False, color=None):
    run.font.name = "Times New Roman"
    run._element.rPr.rFonts.set(qn("w:eastAsia"), "Times New Roman")
    run.font.size = Pt(size)
    run.font.bold = bold
    if color:
        run.font.color.rgb = RGBColor(*color)


def add_page_number(paragraph):
    paragraph.alignment = WD_ALIGN_PARAGRAPH.CENTER
    run = paragraph.add_run("Trang ")
    set_run_font(run, 9, color=(100, 100, 100))
    begin = OxmlElement("w:fldChar")
    begin.set(qn("w:fldCharType"), "begin")
    instr = OxmlElement("w:instrText")
    instr.set(qn("xml:space"), "preserve")
    instr.text = " PAGE "
    separate = OxmlElement("w:fldChar")
    separate.set(qn("w:fldCharType"), "separate")
    text = OxmlElement("w:t")
    text.text = "1"
    end = OxmlElement("w:fldChar")
    end.set(qn("w:fldCharType"), "end")
    run._r.extend([begin, instr, separate, text, end])


def add_heading(doc, text, level=1):
    p = doc.add_paragraph()
    p.paragraph_format.space_before = Pt(8 if level == 1 else 4)
    p.paragraph_format.space_after = Pt(4)
    run = p.add_run(text)
    set_run_font(run, 13 if level == 1 else 11, bold=True, color=(31, 78, 121))
    return p


def add_table_section(doc, title, cases):
    add_heading(doc, title)
    headers = ["ID", "Trường hợp kiểm thử", "Dữ liệu đầu vào", "Kết quả mong đợi", "Trạng thái"]
    table = doc.add_table(rows=1, cols=5)
    table.alignment = WD_TABLE_ALIGNMENT.CENTER
    table.autofit = False
    set_table_borders(table)
    widths = [Inches(0.7), Inches(2.05), Inches(2.25), Inches(3.45), Inches(1.0)]
    for index, header_text in enumerate(headers):
        cell = table.rows[0].cells[index]
        cell.width = widths[index]
        set_cell_shading(cell, "D9EAF7")
        set_cell_margins(cell, 80, 80, 70, 70)
        cell.vertical_alignment = WD_ALIGN_VERTICAL.CENTER
        paragraph = cell.paragraphs[0]
        paragraph.alignment = WD_ALIGN_PARAGRAPH.CENTER
        paragraph.paragraph_format.space_after = Pt(0)
        run = paragraph.add_run(header_text)
        set_run_font(run, 9, bold=True, color=(0, 0, 0))
    keep_row_together(table.rows[0], repeat_header=True)

    for row_index, row_values in enumerate(cases):
        row = table.add_row()
        keep_row_together(row)
        for col_index, value in enumerate(row_values):
            cell = row.cells[col_index]
            cell.width = widths[col_index]
            set_cell_margins(cell)
            cell.vertical_alignment = WD_ALIGN_VERTICAL.CENTER
            paragraph = cell.paragraphs[0]
            paragraph.paragraph_format.space_after = Pt(0)
            paragraph.paragraph_format.line_spacing = 1.0
            if col_index in (0, 4):
                paragraph.alignment = WD_ALIGN_PARAGRAPH.CENTER
            else:
                paragraph.alignment = WD_ALIGN_PARAGRAPH.LEFT
            run = paragraph.add_run(str(value))
            status_color = {
                "PASS": (0, 128, 0),
                "BLOCKED": (180, 90, 0),
                "MANUAL": (80, 80, 80),
                "FAIL": (160, 0, 0),
            }.get(str(value)) if col_index == 4 else None
            set_run_font(run, 8.5 if col_index not in (0, 4) else 8.5,
                         bold=(col_index == 0 or col_index == 4),
                         color=status_color)
    doc.add_paragraph().paragraph_format.space_after = Pt(1)


def add_recommendation_function_section(doc):
    """Add the report-ready description of the product recommendation feature."""
    add_heading(doc, "MÔ TẢ CHỨC NĂNG HỆ KHUYẾN NGHỊ SẢN PHẨM")

    def paragraph(text, bold_prefix=None):
        p = doc.add_paragraph()
        p.paragraph_format.first_line_indent = Inches(0.3)
        p.paragraph_format.line_spacing = 1.15
        if bold_prefix and text.startswith(bold_prefix):
            r = p.add_run(bold_prefix)
            set_run_font(r, 10.5, bold=True)
            r = p.add_run(text[len(bold_prefix):])
            set_run_font(r, 10.5)
        else:
            r = p.add_run(text)
            set_run_font(r, 10.5)
        return p

    def bullet(text):
        p = doc.add_paragraph(style=None)
        p.paragraph_format.left_indent = Inches(0.45)
        p.paragraph_format.first_line_indent = Inches(-0.2)
        p.paragraph_format.line_spacing = 1.1
        r = p.add_run("• " + text)
        set_run_font(r, 10.5)
        return p

    def formula(text):
        p = doc.add_paragraph()
        p.paragraph_format.left_indent = Inches(0.55)
        p.paragraph_format.space_before = Pt(2)
        p.paragraph_format.space_after = Pt(4)
        r = p.add_run(text)
        set_run_font(r, 10, bold=True, color=(31, 78, 121))
        return p

    paragraph(
        "Tên thuật toán: Weighted Explainable Hybrid Recommendation "
        "(thuật toán khuyến nghị lai có trọng số, có giải thích và suy giảm theo thời gian).",
        bold_prefix="Tên thuật toán:"
    )
    paragraph(
        "Hệ thống kết hợp bốn cơ chế: lọc theo nội dung sản phẩm, chấm điểm từ hành vi ngầm của người dùng, "
        "chấm điểm đồng xuất hiện từ nhóm người dùng có hành vi tương tự và bổ sung sản phẩm phổ biến khi chưa đủ dữ liệu cá nhân hóa."
    )
    paragraph(
        "Mã nguồn chính: backend/src/modules/recommendations/recommendations.service.js "
        "(phần triển khai RecommendationService, bắt đầu từ khu vực xử lý getRecommendations)."
    )

    add_heading(doc, "1. Luồng hoạt động tổng quan", level=2)
    formula(
        "Người dùng / phiên khách → Thu thập hành vi → Tính điểm quan tâm và suy giảm theo thời gian → "
        "Chọn sản phẩm ngữ cảnh → So khớp nội dung và người dùng tương tự → Tính điểm lai → "
        "Sắp xếp → Bổ sung sản phẩm phổ biến nếu thiếu → Trả danh sách gợi ý"
    )

    add_heading(doc, "2. Thu thập dữ liệu người dùng", level=2)
    paragraph("Dữ liệu phục vụ gợi ý được tổng hợp từ các bảng và nguồn nghiệp vụ sau:")
    for text in [
        "user_events: lượt xem, click, xem hình ảnh, chọn biến thể, thêm giỏ và mua hàng.",
        "product_interactions: các tương tác trực tiếp với sản phẩm.",
        "wishlists: sản phẩm người dùng đã yêu thích.",
        "orders và order_items: lịch sử mua hàng không bị hủy.",
        "products, categories, product_reviews và product_variants: nội dung, phân loại, đánh giá và biến thể sản phẩm.",
    ]:
        bullet(text)
    paragraph(
        "Người dùng đã đăng nhập được nhận diện bằng userId. Khách chưa đăng nhập được nhận diện bằng sessionId "
        "hoặc anonymousId để có thể cá nhân hóa trong phạm vi phiên mà không làm lộ dữ liệu của tài khoản khác."
    )

    add_heading(doc, "3. Trọng số hành vi", level=2)
    weight_rows = [
        ("Hành vi", "Trọng số", "Ý nghĩa"),
        ("Xem sản phẩm (product_view)", "1", "Tín hiệu quan tâm ban đầu"),
        ("Click sản phẩm (product_click)", "2", "Quan tâm chủ động hơn"),
        ("Xem hình ảnh (product_image_view)", "1,25", "Quan tâm đến hình ảnh chi tiết"),
        ("Chọn size/màu (product_variant_select)", "2,5", "Đã xem xét biến thể cụ thể"),
        ("Thêm vào giỏ (add_to_cart)", "4", "Nhu cầu mua tương đối rõ"),
        ("Thêm yêu thích (wishlist_add)", "4", "Lưu sản phẩm để cân nhắc"),
        ("Chia sẻ sản phẩm (product_share)", "2,5", "Tín hiệu quan tâm và lan truyền"),
        ("Mua hàng (purchase)", "6", "Tín hiệu nhu cầu mạnh nhất"),
    ]
    table = doc.add_table(rows=1, cols=3)
    table.alignment = WD_TABLE_ALIGNMENT.CENTER
    table.autofit = False
    set_table_borders(table)
    widths = [Inches(3.0), Inches(1.0), Inches(5.0)]
    for col, value in enumerate(weight_rows[0]):
        cell = table.rows[0].cells[col]
        cell.width = widths[col]
        set_cell_shading(cell, "D9EAF7")
        set_cell_margins(cell)
        p = cell.paragraphs[0]
        p.alignment = WD_ALIGN_PARAGRAPH.CENTER
        r = p.add_run(value)
        set_run_font(r, 9, bold=True)
    keep_row_together(table.rows[0], repeat_header=True)
    for values in weight_rows[1:]:
        row = table.add_row()
        keep_row_together(row)
        for col, value in enumerate(values):
            cell = row.cells[col]
            cell.width = widths[col]
            set_cell_margins(cell)
            p = cell.paragraphs[0]
            p.alignment = WD_ALIGN_PARAGRAPH.LEFT if col != 1 else WD_ALIGN_PARAGRAPH.CENTER
            r = p.add_run(value)
            set_run_font(r, 9)
    paragraph(
        "Mua hàng và thêm vào giỏ có trọng số cao hơn vì thể hiện ý định mua rõ hơn so với chỉ xem hoặc click sản phẩm."
    )

    add_heading(doc, "4. Suy giảm theo thời gian và chọn sản phẩm ngữ cảnh", level=2)
    paragraph("Hành vi cũ giảm ảnh hưởng dần để kết quả ưu tiên nhu cầu gần đây của người dùng:")
    formula("decay = max(0,35; e^(-số ngày đã qua / 90))")
    formula("Điểm hành vi = Trọng số hành vi × Hệ số suy giảm thời gian")
    paragraph(
        "Điểm của các hành vi liên quan đến cùng một sản phẩm được cộng dồn, giới hạn tối đa 24 điểm cho mỗi sản phẩm. "
        "Sáu sản phẩm có điểm cao nhất được chọn làm sản phẩm ngữ cảnh để tạo gợi ý tiếp theo."
    )

    add_heading(doc, "5. Tính độ phù hợp theo nội dung", level=2)
    content_rows = [
        ("Tiêu chí trùng khớp", "Điểm"),
        ("Cùng danh mục", "40"),
        ("Cùng chất liệu", "30"),
        ("Cùng tag/phân loại", "15"),
        ("Giá nằm trong khoảng ±40% giá trung bình", "15"),
        ("Không cùng khoảng giá", "5"),
    ]
    table = doc.add_table(rows=1, cols=2)
    table.alignment = WD_TABLE_ALIGNMENT.CENTER
    table.autofit = False
    set_table_borders(table)
    widths = [Inches(7.8), Inches(1.2)]
    for col, value in enumerate(content_rows[0]):
        cell = table.rows[0].cells[col]
        cell.width = widths[col]
        set_cell_shading(cell, "D9EAF7")
        set_cell_margins(cell)
        p = cell.paragraphs[0]
        p.alignment = WD_ALIGN_PARAGRAPH.CENTER
        r = p.add_run(value)
        set_run_font(r, 9, bold=True)
    keep_row_together(table.rows[0], repeat_header=True)
    for values in content_rows[1:]:
        row = table.add_row()
        keep_row_together(row)
        for col, value in enumerate(values):
            cell = row.cells[col]
            cell.width = widths[col]
            set_cell_margins(cell)
            p = cell.paragraphs[0]
            p.alignment = WD_ALIGN_PARAGRAPH.LEFT if col == 0 else WD_ALIGN_PARAGRAPH.CENTER
            r = p.add_run(value)
            set_run_font(r, 9)
    formula("Content Score = Category Score + Material Score + Tag Score + Price Score")
    paragraph(
        "Các sản phẩm đã được chọn làm nhóm ngữ cảnh bị loại khỏi kết quả để tránh gợi ý lặp lại đúng sản phẩm người dùng vừa xem. "
        "Chỉ sản phẩm đang hoạt động, thuộc danh mục đang hoạt động và còn tồn kho mới được chấm điểm."
    )

    add_heading(doc, "6. Điểm cộng tác từ đồng xuất hiện hành vi", level=2)
    paragraph(
        "Hệ thống tìm những người dùng khác đã cùng quan tâm đến các sản phẩm ngữ cảnh. Sau đó, hệ thống kiểm tra các sản phẩm "
        "mà nhóm người dùng này cũng từng tương tác và cộng điểm cho các sản phẩm đó. Cách tính này được gọi là "
        "Collaborative Co-occurrence Scoring trên hành vi ngầm."
    )
    paragraph(
        "Đây là cơ chế cộng tác dựa trên đồng xuất hiện và chưa phải mô hình Collaborative Filtering được huấn luyện bằng "
        "Matrix Factorization hoặc Neural Network. Vì vậy, kết quả có thể giải thích được trực tiếp từ các hành vi và nhóm sản phẩm liên quan."
    )

    add_heading(doc, "7. Điểm khuyến nghị lai và thứ tự sắp xếp", level=2)
    formula("Hybrid Score = Content Score + 2 × Collaborative Score")
    paragraph("Sau khi tính điểm lai, sản phẩm được sắp xếp theo thứ tự ưu tiên:")
    for text in [
        "Hybrid Score giảm dần.",
        "Số lượng đã bán giảm dần.",
        "Điểm đánh giá giảm dần.",
        "Thời gian tạo sản phẩm mới nhất.",
    ]:
        bullet(text)

    add_heading(doc, "8. Cơ chế dự phòng khi thiếu dữ liệu cá nhân hóa", level=2)
    paragraph(
        "Nếu người dùng chưa có đủ hành vi hoặc số lượng sản phẩm cá nhân hóa chưa đủ, hệ thống bổ sung sản phẩm phổ biến theo thứ tự:"
    )
    formula("Số lượng bán giảm dần → Điểm đánh giá giảm dần → Sản phẩm mới nhất")
    paragraph("API trả về một trong hai chế độ:")
    bullet("PERSONALIZED_HYBRID: có gợi ý cá nhân hóa từ hành vi, nội dung và đồng xuất hiện.")
    bullet("POPULARITY_TRENDING: chưa đủ dữ liệu cá nhân hóa, trả về sản phẩm phổ biến theo tiêu chí dự phòng.")

    add_heading(doc, "9. Cache và API triển khai", level=2)
    paragraph(
        "Kết quả khuyến nghị được lưu cache trong 15 giây để giảm truy vấn lặp lại và tăng tốc độ phản hồi. "
        "Cache chỉ giúp tái sử dụng kết quả tính toán trong thời gian ngắn; khi lấy dữ liệu mới, hệ thống vẫn truy vấn CSDL để bảo đảm sản phẩm, tồn kho và bộ lọc hiện tại được cập nhật."
    )
    bullet("GET /api/v1/recommendations")
    bullet("GET /api/v1/recommendations/similar/:productId")

    add_heading(doc, "10. Ví dụ cụ thể cách tính một lần khuyến nghị", level=2)
    paragraph(
        "Giả sử tại thời điểm truy vấn, khách hàng U01 có hai hành vi trong 180 ngày gần nhất. "
        "Để minh họa ngắn gọn, các giá trị dưới đây được làm tròn đến ba chữ số thập phân."
    )
    example_rows = [
        ("Sản phẩm", "Hành vi", "Tuổi hành vi", "Tính điểm", "Điểm"),
        ("P101 – Váy lụa hồng", "Xem sản phẩm", "2 ngày", "1 × e^(-2/90) = 1 × 0,978", "0,978"),
        ("P101 – Váy lụa hồng", "Thêm vào giỏ", "10 ngày", "4 × e^(-10/90) = 4 × 0,895", "3,580"),
        ("P102 – Túi da cao cấp", "Mua hàng", "40 ngày", "6 × e^(-40/90) = 6 × 0,641", "3,846"),
    ]
    table = doc.add_table(rows=1, cols=5)
    table.alignment = WD_TABLE_ALIGNMENT.CENTER
    table.autofit = False
    set_table_borders(table)
    widths = [Inches(1.8), Inches(1.55), Inches(1.05), Inches(4.0), Inches(0.8)]
    for col, value in enumerate(example_rows[0]):
        cell = table.rows[0].cells[col]
        cell.width = widths[col]
        set_cell_shading(cell, "D9EAF7")
        set_cell_margins(cell)
        p = cell.paragraphs[0]
        p.alignment = WD_ALIGN_PARAGRAPH.CENTER
        r = p.add_run(value)
        set_run_font(r, 8.5, bold=True)
    keep_row_together(table.rows[0], repeat_header=True)
    for values in example_rows[1:]:
        row = table.add_row()
        keep_row_together(row)
        for col, value in enumerate(values):
            cell = row.cells[col]
            cell.width = widths[col]
            set_cell_margins(cell)
            p = cell.paragraphs[0]
            p.alignment = WD_ALIGN_PARAGRAPH.CENTER if col in (2, 4) else WD_ALIGN_PARAGRAPH.LEFT
            r = p.add_run(value)
            set_run_font(r, 8.5)
    paragraph(
        "Bước 1 – Cộng dồn điểm theo sản phẩm: P101 có tổng điểm 0,978 + 3,580 = 4,558; "
        "P102 có tổng điểm 3,846. Vì cả hai sản phẩm đều dưới giới hạn 24 điểm, hệ thống giữ nguyên các giá trị này. "
        "Sau khi sắp xếp, P101 và P102 trở thành hai sản phẩm ngữ cảnh."
    )
    paragraph(
        "Bước 2 – Tính giá trung bình của nhóm ngữ cảnh: giả sử giá thấp nhất của P101 là 10.000.000 đồng "
        "và của P102 là 12.000.000 đồng. Giá trung bình = (10.000.000 + 12.000.000) / 2 = 11.000.000 đồng. "
        "Khoảng giá được chấp nhận là ±40%, tương đương 4.400.000 đồng quanh mức trung bình."
    )

    candidate_rows = [
        ("Ứng viên", "Danh mục", "Chất liệu", "Tag", "Giá", "Content Score"),
        ("C201 – Váy lụa đen", "Trùng", "Trùng", "Trùng", "13 triệu", "40 + 30 + 15 + 15 = 100"),
        ("C202 – Váy satin", "Trùng", "Trùng", "Khác", "8 triệu", "40 + 30 + 0 + 15 = 85"),
        ("C203 – Áo khoác", "Khác", "Khác", "Khác", "30 triệu", "0 + 0 + 0 + 5 = 5"),
    ]
    table = doc.add_table(rows=1, cols=6)
    table.alignment = WD_TABLE_ALIGNMENT.CENTER
    table.autofit = False
    set_table_borders(table)
    widths = [Inches(1.7), Inches(1.0), Inches(1.0), Inches(0.85), Inches(1.0), Inches(3.45)]
    for col, value in enumerate(candidate_rows[0]):
        cell = table.rows[0].cells[col]
        cell.width = widths[col]
        set_cell_shading(cell, "D9EAF7")
        set_cell_margins(cell)
        p = cell.paragraphs[0]
        p.alignment = WD_ALIGN_PARAGRAPH.CENTER
        r = p.add_run(value)
        set_run_font(r, 8.5, bold=True)
    keep_row_together(table.rows[0], repeat_header=True)
    for values in candidate_rows[1:]:
        row = table.add_row()
        keep_row_together(row)
        for col, value in enumerate(values):
            cell = row.cells[col]
            cell.width = widths[col]
            set_cell_margins(cell)
            p = cell.paragraphs[0]
            p.alignment = WD_ALIGN_PARAGRAPH.CENTER if col in (1, 2, 3, 4) else WD_ALIGN_PARAGRAPH.LEFT
            r = p.add_run(value)
            set_run_font(r, 8.5)
    paragraph(
        "Bước 3 – Tính điểm cộng tác: trong 180 ngày, giả sử U02 cũng xem P101 và mua C201 "
        "(trọng số 6), còn U03 cũng xem P102 và thêm C201 vào giỏ (trọng số 4), "
        "U02 click C202 (trọng số 2). Khi đó Collaborative Score của C201 = 6 + 4 = 10; "
        "Collaborative Score của C202 = 2; C203 = 0. Đây là tổng trọng số sự kiện của những actor cùng xuất hiện với nhóm ngữ cảnh."
    )
    hybrid_rows = [
        ("Ứng viên", "Content Score", "Collaborative Score", "Hybrid Score", "Kết quả"),
        ("C201 – Váy lụa đen", "100", "10", "100 + 2 × 10 = 120", "Xếp hạng 1"),
        ("C202 – Váy satin", "85", "2", "85 + 2 × 2 = 89", "Xếp hạng 2"),
        ("C203 – Áo khoác", "5", "0", "5 + 2 × 0 = 5", "Xếp hạng 3"),
    ]
    table = doc.add_table(rows=1, cols=5)
    table.alignment = WD_TABLE_ALIGNMENT.CENTER
    table.autofit = False
    set_table_borders(table)
    widths = [Inches(2.2), Inches(1.3), Inches(1.7), Inches(2.3), Inches(1.5)]
    for col, value in enumerate(hybrid_rows[0]):
        cell = table.rows[0].cells[col]
        cell.width = widths[col]
        set_cell_shading(cell, "D9EAF7")
        set_cell_margins(cell)
        p = cell.paragraphs[0]
        p.alignment = WD_ALIGN_PARAGRAPH.CENTER
        r = p.add_run(value)
        set_run_font(r, 8.5, bold=True)
    keep_row_together(table.rows[0], repeat_header=True)
    for values in hybrid_rows[1:]:
        row = table.add_row()
        keep_row_together(row)
        for col, value in enumerate(values):
            cell = row.cells[col]
            cell.width = widths[col]
            set_cell_margins(cell)
            p = cell.paragraphs[0]
            p.alignment = WD_ALIGN_PARAGRAPH.CENTER if col in (1, 2, 3, 4) else WD_ALIGN_PARAGRAPH.LEFT
            r = p.add_run(value)
            set_run_font(r, 8.5)
    paragraph(
        "Bước 4 – Loại và sắp xếp kết quả: P101 và P102 bị loại vì đã là sản phẩm ngữ cảnh. "
        "Các ứng viên C201, C202 và C203 còn được kiểm tra điều kiện sản phẩm đang hoạt động, danh mục đang hoạt động và còn tồn kho. "
        "Sau đó hệ thống sắp xếp theo Hybrid Score; nếu hai sản phẩm bằng điểm thì tiếp tục ưu tiên số lượng đã bán, điểm đánh giá và sản phẩm mới hơn."
    )
    paragraph(
        "Bước 5 – Bổ sung fallback: nếu API yêu cầu limit = 5 nhưng mới có hai sản phẩm cá nhân hóa hợp lệ, "
        "hệ thống lấy thêm ba sản phẩm chưa nằm trong nhóm ngữ cảnh theo số lượng bán giảm dần, rồi đến điểm đánh giá và thời gian tạo mới nhất. "
        "Nếu không có sản phẩm cá nhân hóa nào, mode trả về là POPULARITY_TRENDING; ngược lại là PERSONALIZED_HYBRID."
    )

    add_heading(doc, "11. Kết luận chức năng", level=2)
    paragraph(
        "Hệ thống hiện tại là thuật toán khuyến nghị lai dựa trên luật và trọng số, có khả năng cá nhân hóa theo hành vi, nội dung sản phẩm, "
        "người dùng tương tự và độ phổ biến. Hệ thống chưa phải mô hình AI/ML được huấn luyện, nhưng có ưu điểm là dễ giải thích, dễ kiểm thử "
        "và phù hợp với dữ liệu hiện tại của đồ án. Các tiêu chí, trọng số, công thức suy giảm và chế độ fallback đều có thể kiểm chứng từ mã nguồn và dữ liệu nghiệp vụ."
    )


def build_document():
    doc = Document()
    section = doc.sections[0]
    section.orientation = WD_ORIENT.LANDSCAPE
    section.page_width, section.page_height = section.page_height, section.page_width
    section.top_margin = Inches(0.65)
    section.bottom_margin = Inches(0.65)
    section.left_margin = Inches(0.65)
    section.right_margin = Inches(0.65)

    normal = doc.styles["Normal"]
    normal.font.name = "Times New Roman"
    normal._element.rPr.rFonts.set(qn("w:eastAsia"), "Times New Roman")
    normal.font.size = Pt(11)

    header = section.header.paragraphs[0]
    header.alignment = WD_ALIGN_PARAGRAPH.RIGHT
    run = header.add_run("BÁO CÁO ĐỒ ÁN TỐT NGHIỆP | AURALIE HAUTE COUTURE")
    set_run_font(run, 8.5, color=(100, 100, 100))
    add_page_number(section.footer.paragraphs[0])

    title = doc.add_paragraph()
    title.alignment = WD_ALIGN_PARAGRAPH.CENTER
    title.paragraph_format.space_before = Pt(45)
    title.paragraph_format.space_after = Pt(8)
    run = title.add_run("TRƯỜNG ĐẠI HỌC – KHOA CÔNG NGHỆ THÔNG TIN")
    set_run_font(run, 13, bold=True, color=(31, 78, 121))
    run = title.add_run("\nBÁO CÁO KIỂM THỬ TOÀN BỘ CHỨC NĂNG HỆ THỐNG")
    set_run_font(run, 20, bold=True, color=(31, 78, 121))
    run = title.add_run("\nNền tảng thương mại điện tử thời trang cao cấp AURALIE Haute Couture")
    set_run_font(run, 13, bold=True, color=(89, 89, 89))

    intro = doc.add_paragraph()
    intro.alignment = WD_ALIGN_PARAGRAPH.CENTER
    intro.paragraph_format.space_before = Pt(12)
    intro.paragraph_format.space_after = Pt(12)
    run = intro.add_run(
        "Tài liệu mô tả các ca kiểm thử chức năng, kiểm thử dữ liệu, phân quyền và an toàn hệ thống.\n"
        "Trạng thái từng ca đã được cập nhật theo bằng chứng kiểm thử tự động: PASS, PARTIAL hoặc MANUAL."
    )
    set_run_font(run, 11, color=(70, 70, 70))

    summary = doc.add_table(rows=4, cols=2)
    summary.alignment = WD_TABLE_ALIGNMENT.CENTER
    summary.autofit = False
    set_table_borders(summary)
    summary_data = [
        ("Tên hệ thống", "AURALIE Haute Couture – nền tảng thương mại điện tử thời trang"),
        ("Phạm vi", "Khách hàng, quản trị viên, sản phẩm, đơn hàng, thanh toán, AI, kho, báo cáo và bảo mật"),
        ("Tổng số ca kiểm thử", str(sum(len(items) for _, _, items in SECTIONS))),
        ("Trạng thái báo cáo", "Đã cập nhật theo kết quả kiểm thử ngày 19/12/2026"),
    ]
    for row, values in zip(summary.rows, summary_data):
        for index, value in enumerate(values):
            cell = row.cells[index]
            cell.width = Inches(1.8 if index == 0 else 8.2)
            set_cell_margins(cell, 100, 100, 100, 100)
            set_cell_shading(cell, "F2F2F2" if index == 0 else "FFFFFF")
            p = cell.paragraphs[0]
            r = p.add_run(value)
            set_run_font(r, 10, bold=(index == 0))
        keep_row_together(row)

    doc.add_page_break()
    add_heading(doc, "MỤC LỤC PHẠM VI KIỂM THỬ")
    for index, (title_text, prefix, items) in enumerate(SECTIONS, 1):
        paragraph = doc.add_paragraph(style=None)
        paragraph.paragraph_format.left_indent = Inches(0.25)
        run = paragraph.add_run(f"{index}. {title_text} – {len(items)} ca ({prefix})")
        set_run_font(run, 10.5)
    note = doc.add_paragraph()
    note.paragraph_format.space_before = Pt(10)
    run = note.add_run("Quy ước: PASS = đã có bằng chứng tự động; PARTIAL = còn một phần ca chưa đạt; MANUAL = cần thao tác trình duyệt hoặc dịch vụ bên ngoài. Mỗi bảng dùng đường viền đơn, liên tục.")
    set_run_font(run, 10, bold=True, color=(128, 0, 0))

    for index, (title_text, _prefix, items) in enumerate(SECTIONS):
        doc.add_page_break()
        add_table_section(doc, title_text, items)

    doc.add_page_break()
    add_recommendation_function_section(doc)

    doc.add_page_break()
    add_heading(doc, "KẾT LUẬN VÀ HƯỚNG CẬP NHẬT KẾT QUẢ")
    paragraphs = [
        "Bộ ca kiểm thử bao phủ các luồng chính của hệ thống AURALIE: xác thực, tài khoản, danh mục và thuộc tính động, sản phẩm, giỏ hàng, đặt hàng, thanh toán, vận chuyển, đánh giá, wishlist, chat AI, voucher, nội dung, quản trị, kho, báo cáo, tracking và bảo mật.",
        "Sau mỗi lần thực thi, cập nhật cột Trạng thái thành PASS hoặc FAIL. Với ca FAIL, cần bổ sung thêm ghi chú lỗi, thời điểm kiểm thử, môi trường, người thực hiện và mã issue/bug tương ứng trong phụ lục của báo cáo.",
        "Các ca liên quan thanh toán, webhook, email, dịch vụ vận chuyển và AI cần thực hiện trên môi trường sandbox hoặc mock service để tránh tạo giao dịch thật và tránh ảnh hưởng dữ liệu khách hàng.",
    ]
    for text in paragraphs:
        p = doc.add_paragraph()
        p.paragraph_format.first_line_indent = Inches(0.3)
        p.paragraph_format.line_spacing = 1.15
        r = p.add_run(text)
        set_run_font(r, 11)

    output_path = Path(__file__).resolve().parents[2] / "DOC" / "Bao_Cao_Kiem_Thu_Toan_Bo_Chuc_Nang_AURALIE.docx"
    output_path.parent.mkdir(parents=True, exist_ok=True)
    doc.save(output_path)
    print(f"Created: {output_path}")
    print(f"Test cases: {sum(len(items) for _, _, items in SECTIONS)}")


if __name__ == "__main__":
    build_document()
