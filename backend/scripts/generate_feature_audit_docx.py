import os
from datetime import datetime
import docx
from docx import Document
from docx.shared import Inches, Pt, RGBColor
from docx.enum.text import WD_ALIGN_PARAGRAPH
from docx.enum.table import WD_TABLE_ALIGNMENT, WD_ALIGN_VERTICAL
from docx.oxml import OxmlElement, parse_xml
from docx.oxml.ns import nsdecls, qn

OUT_PATH = os.path.abspath(
    os.path.join(os.path.dirname(__file__), "..", "..", "Bao_Cao_Kiem_Thu_Tinh_Nang_Va_Cau_Hinh_AURALIE.docx")
)


def set_cell_background(cell, fill_hex):
    tcPr = cell._tc.get_or_add_tcPr()
    shd = parse_xml(f'<w:shd {nsdecls("w")} w:fill="{fill_hex}"/>')
    tcPr.append(shd)


def set_cell_margins(cell, top=80, bottom=80, left=100, right=100):
    tcPr = cell._tc.get_or_add_tcPr()
    tcMar = OxmlElement("w:tcMar")
    for m, val in [("top", top), ("bottom", bottom), ("left", left), ("right", right)]:
        node = OxmlElement(f"w:{m}")
        node.set(qn("w:w"), str(val))
        node.set(qn("w:type"), "dxa")
        tcMar.append(node)
    tcPr.append(tcMar)


def set_table_borders(table, color="D0D7DE"):
    tblPr = table._tbl.tblPr
    borders = parse_xml(
        f'<w:tblBorders {nsdecls("w")}>'
        f'<w:top w:val="single" w:sz="4" w:space="0" w:color="{color}"/>'
        f'<w:bottom w:val="single" w:sz="4" w:space="0" w:color="{color}"/>'
        f'<w:left w:val="single" w:sz="4" w:space="0" w:color="{color}"/>'
        f'<w:right w:val="single" w:sz="4" w:space="0" w:color="{color}"/>'
        f'<w:insideH w:val="single" w:sz="4" w:space="0" w:color="{color}"/>'
        f'<w:insideV w:val="single" w:sz="4" w:space="0" w:color="{color}"/>'
        f"</w:tblBorders>"
    )
    tblPr.append(borders)


def style_run(run, size=10.5, bold=False, italic=False, color=RGBColor(0x1F, 0x29, 0x37)):
    run.font.name = "Times New Roman"
    run.font.size = Pt(size)
    run.bold = bold
    run.italic = italic
    run.font.color.rgb = color


def add_heading_block(doc, title, subtitle=None):
    p = doc.add_paragraph()
    p.paragraph_format.space_before = Pt(14)
    p.paragraph_format.space_after = Pt(4)
    p.paragraph_format.keep_with_next = True
    r = p.add_run(title)
    style_run(r, size=13.5, bold=True, color=RGBColor(0x1B, 0x36, 0x5D))
    if subtitle:
        ps = doc.add_paragraph()
        ps.paragraph_format.space_before = Pt(0)
        ps.paragraph_format.space_after = Pt(6)
        rs = ps.add_run(subtitle)
        style_run(rs, size=10, italic=True, color=RGBColor(0x4B, 0x55, 0x63))


STATUS_STYLES = {
    "HOÀN THÀNH (ĐÚNG)": ("DCFCE7", RGBColor(0x16, 0x65, 0x34)),
    "LỖI / SAI": ("FEE2E2", RGBColor(0x99, 0x1B, 0x1B)),
    "CHỈ CÓ NÚT / TĨNH": ("FEF3C7", RGBColor(0x92, 0x40, 0x0E)),
    "CẦN CẤU HÌNH THÊM": ("DBEAFE", RGBColor(0x1E, 0x40, 0xAF)),
}


def add_audit_table(doc, rows):
    """
    rows: list of tuples (feature_name, status_key, evidence, dev_action)
    """
    table = doc.add_table(rows=1, cols=4)
    table.alignment = WD_TABLE_ALIGNMENT.CENTER
    table.autofit = False
    set_table_borders(table)

    col_widths = [Inches(1.85), Inches(1.25), Inches(2.25), Inches(1.85)]
    headers = ["Chức năng / Thành phần", "Phân loại", "Kết quả kiểm tra thực tế", "Việc cần làm / Ghi chú kỹ thuật"]

    hdr_cells = table.rows[0].cells
    for i, text in enumerate(headers):
        cell = hdr_cells[i]
        cell.width = col_widths[i]
        cell.vertical_alignment = WD_ALIGN_VERTICAL.CENTER
        set_cell_background(cell, "1B365D")
        set_cell_margins(cell, 90, 90, 100, 100)
        p = cell.paragraphs[0]
        p.paragraph_format.space_before = Pt(0)
        p.paragraph_format.space_after = Pt(0)
        r = p.add_run(text)
        style_run(r, size=10, bold=True, color=RGBColor(0xFF, 0xFF, 0xFF))

    for feat, status_key, evidence, action in rows:
        row_cells = table.add_row().cells
        bg_hex, status_rgb = STATUS_STYLES.get(status_key, ("F3F4F6", RGBColor(0x11, 0x18, 0x27)))
        vals = [feat, status_key, evidence, action]
        for i, val in enumerate(vals):
            cell = row_cells[i]
            cell.width = col_widths[i]
            cell.vertical_alignment = WD_ALIGN_VERTICAL.TOP
            set_cell_margins(cell, 75, 75, 95, 95)
            if i == 1:
                set_cell_background(cell, bg_hex)
            p = cell.paragraphs[0]
            p.paragraph_format.space_before = Pt(0)
            p.paragraph_format.space_after = Pt(0)
            r = p.add_run(val)
            if i == 0:
                style_run(r, size=9.5, bold=True)
            elif i == 1:
                style_run(r, size=9, bold=True, color=status_rgb)
            else:
                style_run(r, size=9.5)

    spacer = doc.add_paragraph()
    spacer.paragraph_format.space_before = Pt(2)
    spacer.paragraph_format.space_after = Pt(4)


def add_summary_box(doc, title, items, fill_hex="F8FAFC"):
    tbl = doc.add_table(rows=1, cols=1)
    tbl.alignment = WD_TABLE_ALIGNMENT.CENTER
    set_table_borders(tbl, "CBD5E1")
    cell = tbl.rows[0].cells[0]
    cell.width = Inches(7.2)
    set_cell_background(cell, fill_hex)
    set_cell_margins(cell, 100, 100, 140, 140)
    p = cell.paragraphs[0]
    p.paragraph_format.space_after = Pt(4)
    r = p.add_run(title)
    style_run(r, size=11, bold=True, color=RGBColor(0x1B, 0x36, 0x5D))
    for item in items:
        pi = cell.add_paragraph()
        pi.paragraph_format.space_before = Pt(1)
        pi.paragraph_format.space_after = Pt(2)
        ri = pi.add_run(f"• {item}")
        style_run(ri, size=9.5)
    sp = doc.add_paragraph()
    sp.paragraph_format.space_after = Pt(4)


def build_report():
    doc = Document()

    for section in doc.sections:
        section.top_margin = Inches(0.65)
        section.bottom_margin = Inches(0.65)
        section.left_margin = Inches(0.65)
        section.right_margin = Inches(0.65)

    # Title Banner
    p_brand = doc.add_paragraph()
    p_brand.alignment = WD_ALIGN_PARAGRAPH.CENTER
    p_brand.paragraph_format.space_after = Pt(2)
    rb = p_brand.add_run("AURALIÈ HAUTE COUTURE — HỆ THỐNG THƯƠNG MẠI ĐIỆN TỬ & AI")
    style_run(rb, size=11, bold=True, color=RGBColor(0x9A, 0x7B, 0x2C))

    p_title = doc.add_paragraph()
    p_title.alignment = WD_ALIGN_PARAGRAPH.CENTER
    p_title.paragraph_format.space_after = Pt(4)
    rt = p_title.add_run("BÁO CÁO KIỂM THỬ TOÀN DIỆN CHỨC NĂNG & HẠNG MỤC CẤU HÌNH")
    style_run(rt, size=16, bold=True, color=RGBColor(0x1B, 0x36, 0x5D))

    p_meta = doc.add_paragraph()
    p_meta.alignment = WD_ALIGN_PARAGRAPH.CENTER
    p_meta.paragraph_format.space_after = Pt(10)
    rm = p_meta.add_run(
        f"Ngày kiểm thử: {datetime.now().strftime('%d/%m/%Y %H:%M')}  |  "
        "Môi trường: Frontend Vite (:3000), Backend Express (:5000), SQL Server (AURALIE_FashionDB)"
    )
    style_run(rm, size=9.5, italic=True, color=RGBColor(0x4B, 0x55, 0x63))

    # Executive Summary Table
    add_heading_block(
        doc,
        "TỔNG QUAN PHÂN LOẠI TRẠNG THÁI HỆ THỐNG",
        "Đánh giá dựa trên đọc mã nguồn thực tế (frontend + backend), kiểm tra CSDL, probe API sống và chạy các bộ test tự động.",
    )

    add_summary_box(
        doc,
        "4 Nhóm Phân Loại Sử Dụng Trong Báo Cáo",
        [
            "HOÀN THÀNH (ĐÚNG): Chức năng chạy thật từ giao diện tới Backend API và lưu/truy vấn trực tiếp SQL Server.",
            "LỖI / SAI: Chức năng hoặc ca kiểm thử đang lỗi runtime, HTTP 500 do thiếu cột CSDL, hoặc logic lệch nhau.",
            "CHỈ CÓ NÚT / TĨNH: Thành phần có giao diện/nút bấm nhưng dữ liệu cứng (mock), chỉ bật thông báo giả, link '#', hoặc Backend đã viết xong API nhưng Frontend/Admin chưa nối.",
            "CẦN CẤU HÌNH THÊM: Phụ thuộc hạ tầng ngoài, khóa bí mật (.env), Python venv, cổng thanh toán thật hoặc tên miền/SSL khi lên production.",
        ],
    )

    # KHU VỰC 1
    add_heading_block(
        doc,
        "KHU VỰC 1: XÁC THỰC, TÀI KHOẢN & HỒ SƠ CÁ NHÂN",
        "Phạm vi: login.html, profile.html, auth.js, backend/src/modules/auth/*, backend/src/modules/users/*",
    )
    add_audit_table(
        doc,
        [
            (
                "Đăng ký / Đăng nhập / JWT /api/v1/auth/me",
                "HOÀN THÀNH (ĐÚNG)",
                "auth_full_verification.test.js đạt 16/16 test cases (HTTP 200/201/400/401/409). Frontend login.html nối trực tiếp API, lưu JWT vào sessionStorage.",
                "Không cần sửa thêm để chạy cơ bản.",
            ),
            (
                "Quên mật khẩu & Đặt lại mật khẩu qua Email SMTP",
                "HOÀN THÀNH (ĐÚNG)",
                "password_reset_production.test.js đạt 8/8 ca: gửi email HTML+Text thật qua SMTP, giới hạn 60s/email, token dùng 1 lần, thu hồi JWT cũ.",
                "Đảm bảo PASSWORD_RESET_URL khớp domain thật khi deploy.",
            ),
            (
                "Đăng nhập nhanh Google (GSI)",
                "HOÀN THÀNH (ĐÚNG)",
                "google_auth.test.js đạt 6/6 ca. GOOGLE_CLIENT_ID đã có trong backend/.env (dài 72 ký tự). Backend xác thực OAuth2Client chuẩn.",
                "Khi lên domain thật cần thêm Authorized JavaScript Origins trên Google Cloud Console.",
            ),
            (
                "Cập nhật thông tin cá nhân & Danh sách đơn hàng (profile.html)",
                "HOÀN THÀNH (ĐÚNG)",
                "PUT /api/v1/users/profile lưu vào SQL Server; /orders/my-orders phân trang 10 đơn/trang; hủy đơn, tra cứu, đặt lại đơn (reorder) hoạt động.",
                "Ổn định.",
            ),
            (
                "Mục 'Thông Tin & Số Đo' (Menu dropdown) & Đổi mật khẩu khi đang đăng nhập",
                "CHỈ CÓ NÚT / TĨNH",
                "Dropdown ghi 'Thông Tin & Số Đo' nhưng tab #info chỉ có Họ tên, SĐT, Email, Địa chỉ — không có ô nhập số đo cắt may. Backend có PUT /api/v1/auth/change-password nhưng profile.html chưa có form đổi mật khẩu.",
                "Lập trình viên bổ sung form Số đo cơ thể & form Đổi mật khẩu trên profile.html nếu cần.",
            ),
            (
                "Sổ Địa Chỉ Giao Hàng (profile.html #address, shipping.html)",
                "CHỈ CÓ NÚT / TĨNH",
                "Picker Tỉnh/Phường từ assets/vn-addresses.json hoạt động nhưng dữ liệu Sổ địa chỉ chỉ lưu localStorage trình duyệt (auralie_addresses_<userId>), không đồng bộ bảng riêng trên SQL Server.",
                "Nếu muốn đồng bộ nhiều thiết bị, tạo bảng user_addresses và API CRUD trên backend.",
            ),
            (
                "Test tự động giao diện auth_page.test.js",
                "LỖI / SAI",
                "node --test backend/test/auth_page.test.js FAIL: ReferenceError: setInterval is not defined (do harness giả lập DOM thiếu global setInterval sau khi login.html thêm polling đợi GSI).",
                "Bổ sung setInterval/clearInterval giả lập vào harness của backend/test/auth_page.test.js.",
            ),
        ],
    )

    # KHU VỰC 2
    add_heading_block(
        doc,
        "KHU VỰC 2: TRANG CHỦ, DANH MỤC, TÌM KIẾM & BỘ LỌC ĐỘNG",
        "Phạm vi: index.html, app.js, products/*, categories/*",
    )
    add_audit_table(
        doc,
        [
            (
                "Danh sách sản phẩm & Phân trang 10 sản phẩm/trang",
                "HOÀN THÀNH (ĐÚNG)",
                "GET /api/v1/products trả đúng 10 sản phẩm/trang kèm metadata pagination; pagination_10_items.test.js & product_normalization_and_attributes.test.js (10/10) đều PASS.",
                "Hoạt động đúng yêu cầu giảm tải.",
            ),
            (
                "Bộ lọc động theo danh mục (Size, Màu, Chất liệu, Phom, Giá, Sắp xếp)",
                "HOÀN THÀNH (ĐÚNG)",
                "category_filter_verification.test.js đạt 12/12 ca (tách size quần áo/giày/túi, lọc khoảng giá, sort asc/desc, chặn input quá dài).",
                "Ổn định.",
            ),
            (
                "Danh mục sản phẩm & Đếm số lượng (GET /api/v1/categories)",
                "HOÀN THÀNH (ĐÚNG)",
                "category_full_verification.test.js đạt 12/12 ca; chỉ hiển thị danh mục is_active = 1 trên trang bán hàng.",
                "Ổn định.",
            ),
            (
                "Tìm kiếm từ khóa trên thanh Header (Mọi trang)",
                "HOÀN THÀNH (ĐÚNG)",
                "app.js bắt phím Enter trên ô tìm kiếm ở index và các trang con (chuyển về index.html?search=...#catalog) + ghi nhận tracking search/search_no_result.",
                "Ổn định.",
            ),
            (
                "Gợi ý tìm kiếm nhanh trên Mobile Overlay (about, collections, contact)",
                "CHỈ CÓ NÚT / TĨNH",
                "index.html đã gắn link collections.html, nhưng about.html, collections.html, contact.html (dòng 111–113) vẫn để <a href='#'>Vest Cashmere</a>, Đầm Lụa Dạ Hội, Túi Da Thủ Công.",
                "Gắn link index.html?search=...#catalog cho các thẻ gợi ý ở mọi trang.",
            ),
        ],
    )

    # KHU VỰC 3
    add_heading_block(
        doc,
        "KHU VỰC 3: CHI TIẾT SẢN PHẨM, BẢNG SIZE, ĐÁNH GIÁ & YÊU THÍCH",
        "Phạm vi: index.html (modals), wishlist.html, reviews/*, wishlist/*",
    )
    add_audit_table(
        doc,
        [
            (
                "Modal Chi tiết sản phẩm, Chọn biến thể Màu/Size & Tồn kho",
                "HOÀN THÀNH (ĐÚNG)",
                "Tải chi tiết qua /api/v1/products/:id, đổi ảnh theo màu/biến thể, giới hạn qty theo tồn kho thực và khóa nút mua nếu hết hàng.",
                "Ổn định.",
            ),
            (
                "Bảng Size & Công cụ tính Size thông minh (Size Calculator)",
                "HOÀN THÀNH (ĐÚNG)",
                "Tự mở đúng tab size theo danh mục (Vest, Đầm, Áo khoác, Túi, Giày) và tính size gợi ý S–XXL từ chiều cao, cân nặng, giới tính.",
                "Tính toán thuần công thức rule-based trên frontend.",
            ),
            (
                "Đánh giá sản phẩm & Nút Hữu ích (Reviews + Phân trang 10 đánh giá)",
                "HOÀN THÀNH (ĐÚNG)",
                "Tải từ /api/v1/products/:id/reviews (10 item/trang), gửi đánh giá mới & bấm thích (helpful) cập nhật DB.",
                "Ổn định.",
            ),
            (
                "Danh sách yêu thích (Wishlist) & Chuyển vào giỏ hàng",
                "HOÀN THÀNH (ĐÚNG)",
                "GET/POST/DELETE /api/v1/wishlist hỗ trợ lọc danh mục, sắp xếp, phân trang 10 SP/trang, đổi dạng lưới/danh sách, thêm từng món hoặc tất cả vào giỏ.",
                "Lưu ý: app.js dòng 4457 vẫn còn đoạn fallback cũ bắt [title='Bỏ yêu thích'] nếu không dùng hàm mới ở wishlist.html.",
            ),
        ],
    )

    # KHU VỰC 4
    add_heading_block(
        doc,
        "KHU VỰC 4: GIỎ HÀNG, MÃ GIẢM GIÁ, THANH TOÁN & THEO DÕI ĐƠN HÀNG",
        "Phạm vi: cart.html, checkout.html, shipping.html, commerce.js, orders/*, coupons/*",
    )
    add_audit_table(
        doc,
        [
            (
                "Giỏ hàng (Thêm/Sửa/Xóa/Tick chọn/Đồng bộ tracking)",
                "HOÀN THÀNH (ĐÚNG)",
                "cart_full_verification.test.js đạt 13/13 ca; checkout_readonly.test.js đạt 5/5 ca. Bắt buộc đăng nhập và kiểm tra tồn kho trước thanh toán.",
                "Ổn định.",
            ),
            (
                "Áp dụng mã giảm giá (Coupons)",
                "HOÀN THÀNH (ĐÚNG)",
                "POST /api/v1/coupons/apply kiểm tra thật trong SQL Server (test với AURALIE2026 trên đơn 10M trả HTTP 200 giảm 2.000.000 ₫).",
                "Chú ý: chưa có giao diện Admin tạo/sửa/xóa mã coupon (phải thêm trực tiếp trong DB).",
            ),
            (
                "Đặt hàng COD & Tra cứu đơn hàng công khai (/orders/track/:code)",
                "HOÀN THÀNH (ĐÚNG)",
                "COD tạo đơn thành công ở trạng thái CONFIRMED/UNPAID, trừ tồn kho an toàn; tra cứu che giấu tên nếu chưa khớp SĐT.",
                "Ổn định.",
            ),
            (
                "Thanh toán thẻ quốc tế (VISA / MasterCard)",
                "CHỈ CÓ NÚT / TĨNH",
                "Trong orders.service.js (dòng 231), khi chọn VISA hệ thống tự gán ngay payment_status = PAID và status = CONFIRMED mà KHÔNG qua cổng thanh toán thẻ thật (Stripe/VNPay/OnePay) hay nhập thẻ.",
                "Cần tích hợp cổng thanh toán thẻ quốc tế thật trước khi vận hành thương mại.",
            ),
            (
                "Cổng thanh toán SePay VietQR (Webhook tự động)",
                "CẦN CẤU HÌNH THÊM",
                "Logic tạo QR, checkout session, polling và webhook idempotency đã hoàn chỉnh, nhưng backend/.env đang để SEPAY_API_KEY dạng mẫu/placeholder (sepay_api_key_sample_...).",
                "Thay SEPAY_API_KEY, STK ngân hàng thật và cấu hình Webhook URL HTTPS công khai trên trang quản trị SePay.",
            ),
            (
                "Bộ test payment_full_verification.test.js (TC_PAY_06, 11, 12)",
                "LỖI / SAI",
                "Chạy thực tế đạt 9/12 ca (FAIL TC_PAY_06, 11, 12 và lỗi khóa ngoại FK khi cleanup). Nguyên nhân: test cũ chưa truyền token ở /payment-status (nay dùng sepay_checkout_sessions theo user), cố hủy đơn đã thanh toán PAID, và DELETE cleanup quên xóa sepay_checkout_sessions trước orders.",
                "Cập nhật script payment_full_verification.test.js cho khớp luồng sepay_checkout_sessions mới.",
            ),
        ],
    )

    # KHU VỰC 5
    add_heading_block(
        doc,
        "KHU VỰC 5: TẠP CHÍ (BLOG), BỘ SƯU TẬP (LOOKBOOK), LIÊN HỆ, NEWSLETTER & FOOTER",
        "Phạm vi: blog.html, blog-detail.html, collections.html, contact.html, about.html, các trang policy, blogs/*, inquiries/*",
    )
    add_audit_table(
        doc,
        [
            (
                "Danh sách bài viết Blog, Lọc danh mục & Tìm kiếm (blog.html, index.html)",
                "HOÀN THÀNH (ĐÚNG)",
                "GET /api/v1/blogs trả HTTP 200 phân trang 10 bài/trang; lọc danh mục & tìm kiếm từ khóa hoạt động với SQL Server.",
                "Ổn định.",
            ),
            (
                "Trang Chi tiết bài viết (blog-detail.html) & Bài viết nổi bật Sidebar",
                "CHỈ CÓ NÚT / TĨNH",
                "Tất cả thẻ bài viết từ CSDL đều trỏ cứng về 'blog-detail.html' (không truyền ?slug hay ?id). File blog-detail.html chỉ chứa 1 bài viết cứng tĩnh và backend blogs.routes.js cũng chưa có GET /blogs/:id.",
                "Bổ sung API GET /api/v1/blogs/:slug và tải nội dung động trên blog-detail.html.",
            ),
            (
                "Thẻ Tag Cloud trên Blog (#HauteCouture, #BespokeSuit...)",
                "CHỈ CÓ NÚT / TĨNH",
                "8 nút .blog-tag-pill trong blog.html (dòng 336–343) đều để href='#' và không có sự kiện lọc.",
                "Gắn sự kiện click gọi loadBlogPage theo từ khóa tag.",
            ),
            (
                "Bộ sưu tập Lookbook (collections.html)",
                "HOÀN THÀNH (ĐÚNG)",
                "Lọc tab, mở Modal Lookbook Gallery, chuyển ảnh thu nhỏ, nút Trước/Sau và điều hướng mua hàng hoạt động mượt (dữ liệu editorial lưu trong app.js).",
                "Nếu muốn Admin tự thêm Lookbook mới thì cần chuyển lookbookData vào CSDL.",
            ),
            (
                "Form đặt lịch hẹn tư vấn VIP (contact.html)",
                "HOÀN THÀNH (ĐÚNG)",
                "Gửi POST /api/v1/contact lưu thật vào bảng contact_inquiries trong SQL Server; có validation đầu vào.",
                "Lưu ý: chưa có màn hình Admin để xem/xử lý các lịch hẹn này (xem Khu vực 7).",
            ),
            (
                "Đăng ký nhận tin Footer (.newsletter-box) & Sidebar Blog",
                "CHỈ CÓ NÚT / TĨNH",
                "Dù backend đã làm sẵn POST /api/v1/newsletter/subscribe (lưu bảng newsletter_subscribers), app.js dòng 4372 ở 12 trang HTML chỉ xóa ô input và bật popup thành công GIẢ mà KHÔNG gọi API! Form nhận tạp chí ở blog.html dòng 354 cũng chỉ gọi alert() tĩnh.",
                "Sửa app.js và blog.html để gửi fetch('/api/v1/newsletter/subscribe') thật xuống backend.",
            ),
            (
                "Các icon Mạng xã hội Footer (Instagram, Pinterest, Facebook, TikTok)",
                "CHỈ CÓ NÚT / TĨNH",
                "Trên tất cả các trang công khai, 4 nút mạng xã hội đều là <a href='#'>.",
                "Điền URL fanpage thật của thương hiệu.",
            ),
            (
                "Các trang Giới thiệu & Chính sách (about, warranty/return/shipping/privacy-policy)",
                "HOÀN THÀNH (ĐÚNG)",
                "Đều tải HTTP 200 từ Vite, nội dung tĩnh rõ ràng, responsive (chỉ có khung nhận tin footer bị lỗi giả ở mục trên).",
                "Sửa phần footer newsletter là đủ.",
            ),
        ],
    )

    # KHU VỰC 6
    add_heading_block(
        doc,
        "KHU VỰC 6: TRỢ LÝ AI CHAT, TÌM KIẾM BẰNG ẢNH, GỢI Ý & TRACKING HÀNH VI",
        "Phạm vi: app.js (AI widget, image search), trackingService.js, ai/*, recommendations/*, tracking/*",
    )
    add_audit_table(
        doc,
        [
            (
                "Trợ lý AI Stylist Chat (Text + Đính kèm ảnh + Lưu lịch sử + Giọng nói)",
                "HOÀN THÀNH (ĐÚNG)",
                "ai_chat_production.test.js PASS (provider: gemini); gợi ý SP thật từ DB, trả coupon từ DB, tính size, lưu phiên/lịch sử 10 phiên/trang và xóa phiên trên SQL Server. Voice dùng Web Speech API của trình duyệt.",
                "Lưu ý: nếu hết hạn mức Gemini API sẽ tự fallback về rule-based.",
            ),
            (
                "Hệ thống Gợi ý sản phẩm Hybrid (/api/v1/recommendations)",
                "HOÀN THÀNH (ĐÚNG)",
                "Test sống trả HTTP 200, phối hợp dữ liệu tương tác phiên/tài khoản và sản phẩm thịnh hành.",
                "Ổn định.",
            ),
            (
                "Hệ thống Tracking hành vi người dùng (user_events, search_history, consents)",
                "HOÀN THÀNH (ĐÚNG)",
                "Chống trùng event_id, lưu từ khóa không kết quả, tôn trọng trạng thái từ chối consent (tracking_and_ai.test.js mục 1–4 PASS).",
                "Ổn định.",
            ),
            (
                "Tìm kiếm sản phẩm bằng hình ảnh (AI Computer Vision)",
                "CHỈ CÓ NÚT / TĨNH",
                "GIẢ LẬP CẢ 2 ĐẦU: Trên frontend, openAIImageSearchModal() (app.js dòng 4136–4214) chỉ chạy setTimeout 1,2s rồi hiện cứng 'Áo Vest Double-Breasted (98.6%)' không hề gửi ảnh lên server! Trên backend, POST /api/v1/ai/search-image cũng trả dữ liệu mẫu cứng.",
                "Cần tích hợp model embedding/vision thật (CLIP hoặc Gemini Vision) + truy vấn bảng ai_image_embeddings.",
            ),
        ],
    )

    # KHU VỰC 7
    add_heading_block(
        doc,
        "KHU VỰC 7: CỔNG QUẢN TRỊ ADMIN, BÁO CÁO TÀI CHÍNH & DỰ BÁO AI PYTHON",
        "Phạm vi: admin.html, admin-dashboard.js, admin-tools.js, admin/*, analytics/*, ai-service/",
    )
    add_audit_table(
        doc,
        [
            (
                "Tổng quan Dashboard, Biểu đồ, Sản phẩm, Danh mục, Đơn hàng, Duyệt đánh giá, Khách hàng, Hành vi",
                "HOÀN THÀNH (ĐÚNG)",
                "admin_order_filter.test.js (5/5), users_admin_production.test.js (6/6 nhóm) và tất cả API /admin/stats, /admin/revenue, /admin/analytics/* trả HTTP 200, phân trang 10 dòng/trang; khóa/mở khóa TK có lý do & thu hồi JWT.",
                "Lưu ý nhỏ: nút Xuất Excel Đơn hàng trên admin.html chỉ xuất danh sách trang hiện tại (10 đơn) đang tải trên trình duyệt; nút Xuất CSV doanh thu server export toàn bộ.",
            ),
            (
                "Các báo cáo: Dòng tiền, Đối soát SePay, Hoàn tiền, Đơn hàng, Đánh giá, Thành viên",
                "HOÀN THÀNH (ĐÚNG)",
                "Tất cả endpoint /api/v1/admin/reports/cash-flow, payment-reconciliation, refunds, orders, reviews, memberships, revenue/export đều trả HTTP 200 đúng dữ liệu.",
                "Hoạt động tốt.",
            ),
            (
                "Sổ biến động kho (GET /api/v1/admin/reports/inventory-movements)",
                "LỖI / SAI",
                "Trả HTTP 500: Invalid column name 'unit_loss'. CSDL hiện tại chưa có cột unit_loss trong bảng inventory_movements do file migration 20261129_inventory_loss.sql chưa được chạy vào SQL Server.",
                "Chạy migration database/migrations/20261129_inventory_loss.sql vào SQL Server ngay.",
            ),
            (
                "Kích hoạt Dự báo AI / Đánh giá tuần / Huấn luyện mô hình LightGBM (ai-service)",
                "CẦN CẤU HÌNH THÊM",
                "Tab AI Forecast đọc được dữ liệu dự báo đã lưu (GET /api/admin/ai/forecast -> 200), nhưng 3 nút Chạy Dự Báo / Đánh Giá / Huấn Luyện trả HTTP 503 ('Python AI Service hiện không khả dụng: fetch failed') vì thư mục ai-service/.venv chưa được cài đặt và cổng 8000 không chạy.",
                "Tạo Python virtualenv trong ai-service/.venv, pip install -r requirements.txt và khởi động uvicorn cổng 8000 (hoặc npm run dev:all).",
            ),
            (
                "Quản lý Yêu cầu tư vấn VIP, Người đăng ký Newsletter, Nhập kho theo lô & Quản lý Coupon trên Admin UI",
                "CHỈ CÓ NÚT / TĨNH",
                "Backend đã có sẵn GET /admin/inquiries, GET /admin/newsletter-subscribers, GET/POST /admin/inventory/batches & batch-import (đều HTTP 200), nhưng giao diện admin.html hoàn toàn CHƯA CÓ tab/nút để Admin xem hoặc thao tác các mục này. Bảng coupons cũng chưa có UI Admin.",
                "Lập trình viên bổ sung 4 tab/module giao diện trên admin.html để nối các API sẵn có.",
            ),
            (
                "Các file kiểm thử cũ (inventory_adjust, admin_tools, admin_inventory_readonly, product_visibility_readonly, tracking_and_ai)",
                "LỖI / SAI",
                "inventory_adjust.test.js & admin_tools.test.js lỗi mock SQL cũ ('Unexpected SQL'); admin_inventory_readonly & product_visibility_readonly lỗi tên cột DB ('name', 'created_at'); tracking_and_ai lỗi assert '>= 20 sản phẩm' do API đã phân trang mặc định 10 item.",
                "Cập nhật các file test cũ cho đồng bộ với schema và phân trang 10 dòng mới.",
            ),
        ],
    )

    # KHU VỰC 8
    add_heading_block(
        doc,
        "KHU VỰC 8: HẠ TẦNG, CƠ SỞ DỮ LIỆU & BIẾN MÔI TRƯỜNG (.ENV)",
        "Phạm vi: backend/.env, database/migrations/*, ai-service/, npm scripts",
    )
    add_audit_table(
        doc,
        [
            (
                "Kết nối SQL Server (AURALIE_FashionDB — 41 bảng)",
                "HOÀN THÀNH (ĐÚNG)",
                "Kết nối ổn định qua port 1433, 51 sản phẩm thực tế, dữ liệu đồng bộ giữa backend và frontend Vite proxy.",
                "Cần chạy bổ sung các file migration còn thiếu (như 20261129_inventory_loss.sql).",
            ),
            (
                "Cấu hình SMTP Gmail, Google Client ID, Gemini API Key, JWT Secret",
                "HOÀN THÀNH (ĐÚNG)",
                "Các khóa trong backend/.env đã được điền giá trị thật và xác minh gửi mail SMTP + gọi Gemini thành công qua test thực tế.",
                "Khi triển khai production cần tạo JWT_SECRET mạnh riêng cho production và bảo mật file .env.",
            ),
            (
                "Cấu hình SePay API Key & Webhook Production",
                "CẦN CẤU HÌNH THÊM",
                "SEPAY_API_KEY trong backend/.env hiện vẫn là giá trị mẫu/placeholder.",
                "Lấy API Token thật từ SePay Dashboard, gán SEPAY_API_KEY và khai báo endpoint /api/v1/sepay/webhook công khai HTTPS.",
            ),
            (
                "Dịch vụ Python AI (ai-service, FastAPI + LightGBM)",
                "CẦN CẤU HÌNH THÊM",
                "ai-service/.venv chưa tồn tại; check-connections.js báo lỗi 2/2 mục AI Service trên cổng 8000.",
                "Thiết lập Python 3.10+, cài đặt requirements.txt vào ai-service/.venv và thiết lập AI_INTERNAL_API_KEY đồng bộ giữa backend và ai-service.",
            ),
        ],
    )

    # Priority Action Plan
    add_heading_block(doc, "TỔNG HỢP VIỆC CẦN ƯU TIÊN XỬ LÝ CHO LẬP TRÌNH VIÊN")
    add_summary_box(
        doc,
        "Thứ tự ưu tiên khắc phục & cấu hình",
        [
            "[Khẩn cấp - 5 phút] Chạy file migration database/migrations/20261129_inventory_loss.sql vào SQL Server để sửa lỗi HTTP 500 tại Sổ biến động kho (/admin/reports/inventory-movements).",
            "[Cao - 15 phút] Cài đặt Python venv trong ai-service/.venv và chạy uvicorn cổng 8000 để kích hoạt lại 3 nút Chạy Dự Báo / Đánh Giá / Huấn Luyện AI trên Admin.",
            "[Cao - 20 phút] Nối lại nút Đăng ký nhận tin Footer (app.js dòng 4372) và Form Sidebar Blog (blog.html dòng 354) gọi API thật POST /api/v1/newsletter/subscribe.",
            "[Trung bình] Thay SEPAY_API_KEY mẫu trong backend/.env bằng API Key thật và cấu hình Webhook HTTPS khi đưa lên server; tích hợp cổng thanh toán thẻ quốc tế thật thay cho trạng thái tự xác nhận VISA hiện tại.",
            "[Trung bình] Hoàn thiện tìm kiếm bằng ảnh AI (thay mock trên cả app.js và ai.routes.js), tải động chi tiết bài viết (blog-detail.html?slug=...), nối link cho các tag href='#', và bổ sung UI Admin cho Inquiries / Newsletter / Batch Import / Coupons.",
            "[Bảo trì Test] Cập nhật 7 file unit/integration test cũ bị lệch schema hoặc phân trang 10 dòng (auth_page, inventory_adjust, admin_tools, admin_inventory_readonly, product_visibility_readonly, tracking_and_ai, payment_full_verification).",
        ],
        fill_hex="FFFBEB",
    )

    doc.save(OUT_PATH)
    print("GENERATED:", OUT_PATH)


if __name__ == "__main__":
    build_report()
