from pathlib import Path
from PIL import Image

from pptx import Presentation
from pptx.dml.color import RGBColor
from pptx.enum.shapes import MSO_SHAPE
from pptx.enum.text import PP_ALIGN, MSO_ANCHOR
from pptx.util import Inches, Pt


ROOT = Path(__file__).resolve().parents[1]
OUT = ROOT / "docs" / "AURALIE_15_slide_grounded.pptx"

W = 13.333
H = 7.5

NAVY = RGBColor(16, 24, 40)
INK = RGBColor(31, 35, 42)
GOLD = RGBColor(198, 153, 54)
GOLD_LIGHT = RGBColor(245, 235, 207)
CREAM = RGBColor(249, 247, 242)
WHITE = RGBColor(255, 255, 255)
MUTED = RGBColor(98, 105, 116)
LINE = RGBColor(222, 218, 209)
BLUE = RGBColor(51, 102, 153)
GREEN = RGBColor(54, 124, 88)
RED = RGBColor(163, 70, 65)


def rgb(hex_color):
    hex_color = hex_color.lstrip("#")
    return RGBColor(int(hex_color[0:2], 16), int(hex_color[2:4], 16), int(hex_color[4:6], 16))


def set_bg(slide, color=CREAM):
    fill = slide.background.fill
    fill.solid()
    fill.fore_color.rgb = color


def add_text(slide, text, x, y, w, h, size=18, color=INK, bold=False,
             font="Aptos", align=PP_ALIGN.LEFT, valign=MSO_ANCHOR.TOP,
             italic=False, margin=0.06):
    box = slide.shapes.add_textbox(Inches(x), Inches(y), Inches(w), Inches(h))
    tf = box.text_frame
    tf.clear()
    tf.word_wrap = True
    tf.margin_left = Inches(margin)
    tf.margin_right = Inches(margin)
    tf.margin_top = Inches(margin)
    tf.margin_bottom = Inches(margin)
    tf.vertical_anchor = valign
    p = tf.paragraphs[0]
    p.text = text
    p.alignment = align
    for run in p.runs:
        run.font.name = font
        run.font.size = Pt(size)
        run.font.bold = bold
        run.font.italic = italic
        run.font.color.rgb = color
    return box


def add_rich_lines(slide, lines, x, y, w, h, size=15, color=INK, bullet=True,
                   line_spacing=1.12, font="Aptos"):
    box = slide.shapes.add_textbox(Inches(x), Inches(y), Inches(w), Inches(h))
    tf = box.text_frame
    tf.clear()
    tf.word_wrap = True
    tf.margin_left = Inches(0.05)
    tf.margin_right = Inches(0.05)
    tf.margin_top = Inches(0.04)
    tf.margin_bottom = Inches(0.04)
    for i, line in enumerate(lines):
        p = tf.paragraphs[0] if i == 0 else tf.add_paragraph()
        p.text = ("• " if bullet else "") + line
        p.level = 0
        p.space_after = Pt(4)
        p.line_spacing = line_spacing
        for run in p.runs:
            run.font.name = font
            run.font.size = Pt(size)
            run.font.color.rgb = color
    return box


def rect(slide, x, y, w, h, fill=WHITE, line=LINE, radius=True, transparency=0):
    shape_type = MSO_SHAPE.ROUNDED_RECTANGLE if radius else MSO_SHAPE.RECTANGLE
    shape = slide.shapes.add_shape(shape_type, Inches(x), Inches(y), Inches(w), Inches(h))
    shape.fill.solid()
    shape.fill.fore_color.rgb = fill
    shape.fill.transparency = transparency
    shape.line.color.rgb = line
    shape.line.width = Pt(0.8)
    return shape


def line(slide, x1, y1, x2, y2, color=GOLD, width=1.5):
    shape = slide.shapes.add_connector(1, Inches(x1), Inches(y1), Inches(x2), Inches(y2))
    shape.line.color.rgb = color
    shape.line.width = Pt(width)
    return shape


def add_picture_cover(slide, path, x, y, w, h):
    path = str(path)
    with Image.open(path) as im:
        iw, ih = im.size
    box_ratio = w / h
    img_ratio = iw / ih
    pic = slide.shapes.add_picture(path, Inches(x), Inches(y), Inches(w), Inches(h))
    if img_ratio > box_ratio:
        crop = (1 - box_ratio / img_ratio) / 2
        pic.crop_left = crop
        pic.crop_right = crop
    else:
        crop = (1 - img_ratio / box_ratio) / 2
        pic.crop_top = crop
        pic.crop_bottom = crop
    return pic


def add_picture_contain(slide, path, x, y, w, h, background=WHITE):
    path = str(path)
    with Image.open(path) as im:
        iw, ih = im.size
    scale = min(w / iw, h / ih)
    nw, nh = iw * scale, ih * scale
    rect(slide, x, y, w, h, fill=background, line=background, radius=False)
    return slide.shapes.add_picture(path, Inches(x + (w - nw) / 2), Inches(y + (h - nh) / 2), Inches(nw), Inches(nh))


def add_header(slide, section, title, subtitle=None, dark=False):
    color = WHITE if dark else INK
    muted = rgb("D6D9DE") if dark else MUTED
    add_text(slide, section.upper(), 0.55, 0.28, 2.7, 0.25, size=9, color=GOLD, bold=True)
    add_text(slide, title, 0.55, 0.55, 12.2, 0.55, size=25, color=color, bold=True)
    if subtitle:
        add_text(slide, subtitle, 0.58, 1.12, 12.0, 0.35, size=11, color=muted)
    line(slide, 0.55, 1.48, 12.78, 1.48, GOLD, 1.0)


def add_footer(slide, number, dark=False):
    color = rgb("D6D9DE") if dark else MUTED
    add_text(slide, "AURALIÈ HAUTE COUTURE  •  BÁO CÁO ĐỒ ÁN TỐT NGHIỆP", 0.55, 7.18, 8.0, 0.18, size=7.5, color=color)
    add_text(slide, f"{number:02d} / 15", 11.85, 7.16, 0.9, 0.2, size=8, color=color, align=PP_ALIGN.RIGHT)


def add_card(slide, x, y, w, h, title, body, accent=GOLD, title_size=15, body_size=11.5):
    rect(slide, x, y, w, h, fill=WHITE, line=LINE)
    rect(slide, x, y, 0.08, h, fill=accent, line=accent, radius=False)
    add_text(slide, title, x + 0.22, y + 0.18, w - 0.35, 0.35, size=title_size, color=INK, bold=True)
    if isinstance(body, list):
        add_rich_lines(slide, body, x + 0.22, y + 0.62, w - 0.38, h - 0.74, size=body_size, color=MUTED)
    else:
        add_text(slide, body, x + 0.22, y + 0.62, w - 0.38, h - 0.74, size=body_size, color=MUTED)


def add_kicker(slide, text, x, y, w=2.0):
    add_text(slide, text.upper(), x, y, w, 0.2, size=8.5, color=GOLD, bold=True)


def add_flow_step(slide, x, y, w, title, body, n, fill=WHITE):
    rect(slide, x, y, w, 0.86, fill=fill, line=LINE)
    rect(slide, x + 0.16, y + 0.18, 0.48, 0.48, fill=GOLD, line=GOLD)
    add_text(slide, str(n), x + 0.16, y + 0.18, 0.48, 0.48, size=14, color=WHITE, bold=True, align=PP_ALIGN.CENTER, valign=MSO_ANCHOR.MIDDLE)
    add_text(slide, title, x + 0.78, y + 0.12, w - 0.92, 0.26, size=12, color=INK, bold=True)
    add_text(slide, body, x + 0.78, y + 0.43, w - 0.92, 0.28, size=9.5, color=MUTED)


def add_arrow(slide, x, y, w=0.32):
    shape = slide.shapes.add_shape(MSO_SHAPE.RIGHT_ARROW, Inches(x), Inches(y), Inches(w), Inches(0.25))
    shape.fill.solid()
    shape.fill.fore_color.rgb = GOLD
    shape.line.color.rgb = GOLD


def slide1(prs):
    slide = prs.slides.add_slide(prs.slide_layouts[6])
    set_bg(slide, NAVY)
    add_picture_cover(slide, ROOT / "Ảnh" / "home-desktop.png", 7.35, 0, 5.98, 7.5)
    rect(slide, 6.7, 0, 1.2, 7.5, fill=NAVY, line=NAVY, radius=False, transparency=12)
    add_text(slide, "BÁO CÁO ĐỒ ÁN TỐT NGHIỆP", 0.7, 0.75, 5.6, 0.3, size=12, color=GOLD, bold=True)
    add_text(slide, "AURALIÈ", 0.65, 1.45, 6.1, 0.78, size=38, color=WHITE, bold=True, font="Georgia")
    add_text(slide, "HAUTE COUTURE", 0.72, 2.23, 5.5, 0.27, size=12, color=GOLD, bold=True)
    add_text(slide, "Xây dựng website thương mại điện tử thời trang cao cấp\ntích hợp trợ lý AI, tìm kiếm hình ảnh và quản trị vận hành", 0.72, 3.05, 5.9, 1.0, size=22, color=WHITE, bold=True)
    line(slide, 0.72, 4.45, 2.25, 4.45, GOLD, 2)
    add_text(slide, "Sinh viên: [Tên sinh viên]", 0.72, 5.0, 5.2, 0.28, size=12, color=rgb("E7E9ED"))
    add_text(slide, "Giảng viên hướng dẫn: [Tên giảng viên]", 0.72, 5.38, 5.2, 0.28, size=12, color=rgb("E7E9ED"))
    add_text(slide, "Ngành/Khoa: [Thông tin trường]", 0.72, 5.76, 5.2, 0.28, size=12, color=rgb("E7E9ED"))
    add_text(slide, "Nội dung được đối chiếu từ mã nguồn, sơ đồ UML và báo cáo kiểm thử trong workspace dự án.", 0.72, 6.65, 5.9, 0.3, size=8.5, color=rgb("AEB6C3"), italic=True)
    add_footer(slide, 1, dark=True)


def slide2(prs):
    slide = prs.slides.add_slide(prs.slide_layouts[6])
    set_bg(slide)
    add_header(slide, "01  •  Đặt vấn đề", "Bài toán và hướng tiếp cận", "Tập trung vào trải nghiệm mua hàng, dữ liệu nghiệp vụ và khả năng vận hành.")
    add_card(slide, 0.65, 1.95, 3.85, 2.08, "Trải nghiệm mua sắm", [
        "Danh mục thời trang cần lọc theo thuộc tính và biến thể.",
        "Giỏ hàng, tài khoản, wishlist và theo dõi đơn cần liên tục.",
    ], accent=GOLD)
    add_card(slide, 4.75, 1.95, 3.85, 2.08, "Tư vấn và khám phá", [
        "Người dùng có thể hỏi về sản phẩm, tồn kho, size và phối đồ.",
        "Tìm kiếm bằng hình ảnh và gợi ý sản phẩm cần có căn cứ dữ liệu.",
    ], accent=BLUE)
    add_card(slide, 8.85, 1.95, 3.85, 2.08, "Vận hành phía quản trị", [
        "Quản lý sản phẩm, kho, đơn hàng, voucher và báo cáo.",
        "Có kiểm soát quyền, trạng thái thanh toán và lịch sử nghiệp vụ.",
    ], accent=GREEN)
    rect(slide, 0.65, 4.55, 12.05, 1.55, fill=NAVY, line=NAVY)
    add_kicker(slide, "Hướng tiếp cận của đồ án", 0.95, 4.83, 3.0)
    add_text(slide, "Một hệ thống e-commerce phân tầng, trong đó AI chỉ được sử dụng qua các ranh giới nghiệp vụ và dữ liệu đã kiểm soát.", 0.95, 5.15, 10.8, 0.45, size=20, color=WHITE, bold=True)
    add_footer(slide, 2)


def slide3(prs):
    slide = prs.slides.add_slide(prs.slide_layouts[6])
    set_bg(slide)
    add_header(slide, "01  •  Mục tiêu", "Mục tiêu và phạm vi triển khai", "Phạm vi được rút ra từ các module frontend, backend, database và AI service hiện có.")
    add_kicker(slide, "Mục tiêu cốt lõi", 0.75, 1.85, 2.2)
    add_rich_lines(slide, [
        "Xây dựng website thương mại điện tử thời trang AURALIÈ.",
        "Tách frontend, REST API, cơ sở dữ liệu và các dịch vụ AI.",
        "Hỗ trợ chatbot tư vấn, khuyến nghị và tìm kiếm bằng hình ảnh.",
        "Cung cấp công cụ quản trị sản phẩm, kho, đơn hàng và báo cáo.",
    ], 0.75, 2.18, 5.3, 2.65, size=16, color=INK)
    add_kicker(slide, "Phạm vi chức năng", 6.55, 1.85, 2.2)
    add_card(slide, 6.55, 2.17, 2.85, 1.45, "Storefront", ["catalog · product · cart", "checkout · profile · wishlist"], accent=GOLD, body_size=10.5)
    add_card(slide, 9.65, 2.17, 2.85, 1.45, "Backend", ["auth · products · orders", "inventory · voucher · reports"], accent=BLUE, body_size=10.5)
    add_card(slide, 6.55, 3.88, 2.85, 1.45, "AI trong Node.js", ["chatbot · intent", "recommendation · visual search"], accent=GREEN, body_size=10.5)
    add_card(slide, 9.65, 3.88, 2.85, 1.45, "AI service Python", ["train · predict · evaluate", "forecast 7/14/30 ngày"], accent=RED, body_size=10.5)
    add_footer(slide, 3)


def slide4(prs):
    slide = prs.slides.add_slide(prs.slide_layouts[6])
    set_bg(slide)
    add_header(slide, "02  •  Phân tích", "Tác nhân và các nhóm ca sử dụng", "Các tác nhân và luồng chính được thể hiện trong bộ sơ đồ Use Case/Activity của dự án.")
    cards = [
        (0.75, "Khách vãng lai", "Duyệt danh mục, xem sản phẩm, đọc chính sách và sử dụng chatbot công khai.", GOLD),
        (3.95, "Khách hàng", "Đăng nhập, giỏ hàng, checkout, wishlist, voucher, theo dõi đơn và đánh giá.", BLUE),
        (7.15, "Quản trị viên", "Quản lý sản phẩm, danh mục, kho, đơn hàng, voucher, người dùng, báo cáo và AI.", GREEN),
        (10.35, "SePay / ngân hàng", "Nhận thanh toán VietQR và gửi webhook để cập nhật trạng thái giao dịch.", RED),
    ]
    for x, title, body, accent in cards:
        rect(slide, x, 2.15, 2.35, 2.25, fill=WHITE, line=LINE)
        rect(slide, x, 2.15, 2.35, 0.12, fill=accent, line=accent, radius=False)
        add_text(slide, title, x + 0.18, 2.52, 1.98, 0.52, size=15, color=INK, bold=True, align=PP_ALIGN.CENTER)
        line(slide, x + 0.48, 3.2, x + 1.87, 3.2, accent, 1.2)
        add_text(slide, body, x + 0.22, 3.42, 1.92, 0.76, size=10.5, color=MUTED, align=PP_ALIGN.CENTER)
    add_text(slide, "Điểm giao tiếp", 0.78, 5.15, 1.4, 0.25, size=10, color=GOLD, bold=True)
    for x, label in [(2.45, "Frontend"), (5.15, "REST API"), (7.83, "SQL Server"), (10.45, "Webhook")]:
        rect(slide, x, 5.02, 1.85, 0.58, fill=GOLD_LIGHT, line=GOLD)
        add_text(slide, label, x, 5.15, 1.85, 0.24, size=11, color=INK, bold=True, align=PP_ALIGN.CENTER)
    add_footer(slide, 4)


def slide5(prs):
    slide = prs.slides.add_slide(prs.slide_layouts[6])
    set_bg(slide, WHITE)
    add_header(slide, "02  •  Thiết kế hệ thống", "Kiến trúc tổng thể", "Ảnh sơ đồ kiến trúc được lấy từ thư mục Ảnh của dự án.")
    add_picture_contain(slide, ROOT / "Ảnh" / "kien-truc-tong-the-he-thong.png", 0.55, 1.68, 12.25, 5.25, background=WHITE)
    add_footer(slide, 5)


def slide6(prs):
    slide = prs.slides.add_slide(prs.slide_layouts[6])
    set_bg(slide)
    add_header(slide, "02  •  Thiết kế dữ liệu", "Dữ liệu nghiệp vụ và các vùng AI", "Cơ sở dữ liệu SQL Server là nguồn dữ liệu chung của backend, chatbot, tracking và forecasting.")
    add_card(slide, 0.7, 1.85, 2.85, 1.6, "Catalog", ["products", "categories", "product_variants", "product_images"], accent=GOLD, body_size=11)
    add_card(slide, 3.75, 1.85, 2.85, 1.6, "Commerce", ["orders", "order_items", "payment_transactions", "sepay_*"], accent=BLUE, body_size=11)
    add_card(slide, 6.8, 1.85, 2.85, 1.6, "Customer", ["users", "wishlists", "product_reviews", "coupons/vouchers"], accent=GREEN, body_size=11)
    add_card(slide, 9.85, 1.85, 2.85, 1.6, "AI / ML", ["ai_chat_sessions", "ai_chat_messages", "ai_image_embeddings", "ProductForecasts"], accent=RED, body_size=10.3)
    rect(slide, 0.7, 4.0, 12.0, 1.55, fill=NAVY, line=NAVY)
    add_text(slide, "Dữ liệu hành vi", 1.0, 4.28, 2.2, 0.3, size=15, color=GOLD, bold=True)
    add_text(slide, "user_events  +  product_interactions  →  ngữ cảnh gợi ý và phân tích hành vi", 3.05, 4.28, 8.9, 0.3, size=15, color=WHITE, bold=True)
    add_text(slide, "Dữ liệu được giới hạn theo vai trò và nguồn bằng chứng; chatbot không được phép tự viết SQL hoặc đọc trực tiếp bảng nhạy cảm.", 1.0, 4.85, 10.8, 0.3, size=11, color=rgb("D6D9DE"))
    add_footer(slide, 6)


def slide7(prs):
    slide = prs.slides.add_slide(prs.slide_layouts[6])
    set_bg(slide)
    add_header(slide, "03  •  Chức năng người dùng", "Khám phá sản phẩm và giỏ hàng", "Luồng thực tế: truy vấn danh mục → chọn biến thể → lưu giỏ hàng phía khách.")
    add_picture_contain(slide, ROOT / "Ảnh" / "AD01_PRODUCT_DISCOVERY.png", 0.65, 1.82, 7.1, 4.95, background=WHITE)
    add_kicker(slide, "Các điểm triển khai", 8.15, 1.95, 2.4)
    add_rich_lines(slide, [
        "GET /api/v1/products cập nhật lưới sản phẩm.",
        "Lọc theo danh mục, giá, màu và size.",
        "Quick View và bảng size trước khi thêm vào giỏ.",
        "Giỏ hàng storefront hiện lưu ở localStorage.",
        "Sản phẩm được kiểm tra biến thể và tồn kho trước khi đặt.",
    ], 8.15, 2.3, 4.35, 2.65, size=14, color=INK)
    rect(slide, 8.15, 5.25, 4.35, 0.85, fill=GOLD_LIGHT, line=GOLD)
    add_text(slide, "Tài liệu đối chiếu: AD01_PRODUCT_DISCOVERY", 8.38, 5.52, 3.9, 0.25, size=10.5, color=INK, bold=True, align=PP_ALIGN.CENTER)
    add_footer(slide, 7)


def slide8(prs):
    slide = prs.slides.add_slide(prs.slide_layouts[6])
    set_bg(slide)
    add_header(slide, "03  •  Nghiệp vụ mua hàng", "Đặt hàng và thanh toán COD / VietQR SePay", "Trạng thái đơn, thanh toán và giữ tồn kho được xử lý ở backend.")
    add_picture_contain(slide, ROOT / "Ảnh" / "AD04_PAYMENT_PROCESSING.png", 0.55, 1.75, 8.0, 5.35, background=WHITE)
    add_card(slide, 8.85, 1.95, 3.8, 1.55, "COD", ["order_status = CONFIRMED", "payment_status = UNPAID"], accent=BLUE, body_size=12)
    add_card(slide, 8.85, 3.72, 3.8, 1.55, "VietQR SePay", ["Sinh QR động và giữ đơn", "Webhook cập nhật thanh toán"], accent=GOLD, body_size=12)
    rect(slide, 8.85, 5.55, 3.8, 0.7, fill=NAVY, line=NAVY)
    add_text(slide, "Hết thời gian / thiếu tiền → xử lý nhánh lỗi và hoàn tồn", 9.08, 5.72, 3.34, 0.32, size=10.5, color=WHITE, bold=True, align=PP_ALIGN.CENTER)
    add_footer(slide, 8)


def slide9(prs):
    slide = prs.slides.add_slide(prs.slide_layouts[6])
    set_bg(slide)
    add_header(slide, "03  •  Quản trị vận hành", "Kho, đơn hàng và kiểm soát nghiệp vụ", "Các luồng quản trị có xác thực JWT, kiểm tra quyền và ghi nhận lịch sử thay đổi.")
    add_picture_contain(slide, ROOT / "Ảnh" / "AURALIE_Tuan_tu_nhap_kho_ngang.png", 0.6, 1.85, 12.15, 2.7, background=WHITE)
    add_card(slide, 0.75, 4.95, 3.65, 1.25, "Nhập kho theo lô", ["Kiểm tra mã lô, biến thể và dòng trùng", "Commit hoặc rollback giao dịch"], accent=GOLD, body_size=10.5)
    add_card(slide, 4.85, 4.95, 3.65, 1.25, "Xử lý đơn", ["Pending → Confirmed → Processing", "Xuất kho và lưu dấu vết đơn vị hàng"], accent=BLUE, body_size=10.5)
    add_card(slide, 8.95, 4.95, 3.65, 1.25, "Báo cáo / AI", ["Dashboard, hành vi, dự báo nhu cầu", "Tách quyền Admin và Customer"], accent=GREEN, body_size=10.5)
    add_footer(slide, 9)


def slide10(prs):
    slide = prs.slides.add_slide(prs.slide_layouts[6])
    set_bg(slide)
    add_header(slide, "04  •  AI trong hệ thống", "Chatbot tư vấn dựa trên dữ liệu có bằng chứng", "Luồng runtime được mô tả trong AI_SYSTEM_ARCHITECTURE.md.")
    steps = [
        ("Người dùng", "Gửi câu hỏi / ảnh qua POST /api/v1/ai/chat"),
        ("Intent", "Xác định size, coupon, order, policy, product/recommendation"),
        ("AiQueryService", "Chọn tool trong allow-list và kiểm tra quyền"),
        ("Repository", "Parameterized SELECT, trả evidence envelope"),
        ("Gemini tùy chọn", "Soạn lời tư vấn từ dữ liệu đã chọn lọc"),
        ("Validator / Audit", "Đối chiếu giá, tên, tồn kho; lưu metadata audit"),
    ]
    x0, y0, gap, sw = 0.7, 2.05, 0.18, 1.9
    for i, (title, body) in enumerate(steps):
        x = x0 + i * (sw + gap)
        rect(slide, x, y0, sw, 2.6, fill=WHITE, line=LINE)
        rect(slide, x, y0, sw, 0.13, fill=GOLD if i in [0, 5] else BLUE, line=GOLD if i in [0, 5] else BLUE, radius=False)
        add_text(slide, f"0{i+1}", x + 0.14, y0 + 0.28, 0.55, 0.35, size=18, color=GOLD, bold=True)
        add_text(slide, title, x + 0.14, y0 + 0.86, sw - 0.28, 0.42, size=14, color=INK, bold=True)
        add_text(slide, body, x + 0.14, y0 + 1.48, sw - 0.28, 0.82, size=10.5, color=MUTED)
        if i < len(steps) - 1:
            add_arrow(slide, x + sw + 0.02, y0 + 1.18, 0.22)
    rect(slide, 0.7, 5.15, 12.0, 0.85, fill=GOLD_LIGHT, line=GOLD)
    add_text(slide, "Fallback smart_db: khi Gemini không có hoặc lỗi, hệ thống vẫn trả lời từ dữ liệu backend; nếu không có bằng chứng thì không bịa dữ liệu.", 0.95, 5.43, 11.5, 0.3, size=13, color=INK, bold=True, align=PP_ALIGN.CENTER)
    add_footer(slide, 10)


def slide11(prs):
    slide = prs.slides.add_slide(prs.slide_layouts[6])
    set_bg(slide)
    add_header(slide, "04  •  Cá nhân hóa", "Khuyến nghị sản phẩm: hybrid, có khả năng giải thích", "Mô tả bám theo RecommendationService trong backend; không gắn nhãn mô hình đã huấn luyện nếu chưa có bằng chứng.")
    add_flow_step(slide, 0.75, 2.0, 2.55, "Thu thập ngữ cảnh", "view / click / cart / wishlist / purchase", 1)
    add_arrow(slide, 3.45, 2.3, 0.45)
    add_flow_step(slide, 4.05, 2.0, 2.55, "Tính tín hiệu", "trọng số và decay theo thời gian", 2, fill=GOLD_LIGHT)
    add_arrow(slide, 6.75, 2.3, 0.45)
    add_flow_step(slide, 7.35, 2.0, 2.55, "Xếp hạng", "category / material / tag / price", 3)
    add_arrow(slide, 10.05, 2.3, 0.45)
    add_flow_step(slide, 10.65, 2.0, 1.95, "Fallback", "popular + còn hàng", 4, fill=GOLD_LIGHT)
    add_card(slide, 0.75, 3.65, 3.75, 1.8, "Cá nhân hóa", ["Context từ user_events và product_interactions", "Wishlist và đơn không hủy của user đăng nhập", "Kết quả có recommendationReason"], accent=GREEN, body_size=11)
    add_card(slide, 4.8, 3.65, 3.75, 1.8, "Hybrid score", ["Content similarity theo thuộc tính sản phẩm", "Collaborative score từ nhóm actor có sản phẩm chung", "Mode: PERSONALIZED_HYBRID"], accent=BLUE, body_size=11)
    add_card(slide, 8.85, 3.65, 3.75, 1.8, "Cold-start", ["Bổ sung từ doanh số hoàn tất, rating, recency", "Chỉ chọn sản phẩm active và còn hàng", "Mode: POPULARITY_TRENDING"], accent=GOLD, body_size=11)
    add_footer(slide, 11)


def slide12(prs):
    slide = prs.slides.add_slide(prs.slide_layouts[6])
    set_bg(slide, WHITE)
    add_header(slide, "04  •  Computer Vision", "Tìm kiếm sản phẩm bằng hình ảnh", "Luồng có các nhánh cấu hình external embedding, Qdrant/SQL bridge và xử lý lỗi.")
    add_picture_contain(slide, ROOT / "Ảnh" / "AURALIE_Tuan_tu_tim_kiem_bang_hinh_anh_ngang.png", 0.55, 1.78, 12.25, 4.35, background=WHITE)
    rect(slide, 0.75, 6.25, 12.0, 0.6, fill=GOLD_LIGHT, line=GOLD)
    add_text(slide, "Endpoint: POST /api/v1/products/visual-search  •  giới hạn ảnh 2 MB  •  kết quả xếp hạng theo độ tương đồng hoặc trả lỗi cấu hình", 0.95, 6.45, 11.6, 0.22, size=11.5, color=INK, bold=True, align=PP_ALIGN.CENTER)
    add_footer(slide, 12)


def slide13(prs):
    slide = prs.slides.add_slide(prs.slide_layouts[6])
    set_bg(slide)
    add_header(slide, "04  •  AI vận hành", "Dự báo nhu cầu và gợi ý nhập kho", "Dịch vụ Python FastAPI chạy độc lập với nhóm endpoint train, predict, evaluate, forecast và model metrics.")
    add_card(slide, 0.75, 1.95, 3.7, 2.05, "Dữ liệu đầu vào", ["Doanh số theo ngày", "Lượt xem và thêm giỏ", "Tồn kho / trạng thái hết hàng", "Đặc trưng trung bình 7/30 ngày"], accent=GOLD, body_size=12)
    add_card(slide, 4.82, 1.95, 3.7, 2.05, "Mô hình", ["LightGBM là mô hình chính", "So sánh XGBoost và baseline", "Huấn luyện theo horizon 7/14/30 ngày", "Chỉ promote khi đạt điều kiện"], accent=BLUE, body_size=12)
    add_card(slide, 8.89, 1.95, 3.7, 2.05, "Đầu ra", ["predicted_quantity", "confidence_low / high", "trend và growth rate", "restock quantity và low-stock risk"], accent=GREEN, body_size=12)
    rect(slide, 0.75, 4.55, 11.84, 1.28, fill=NAVY, line=NAVY)
    add_text(slide, "Đánh giá sau kỳ dự báo", 1.0, 4.83, 2.6, 0.28, size=16, color=GOLD, bold=True)
    add_text(slide, "Đối soát dự báo với đơn hàng hợp lệ → MAE, RMSE, WAPE, forecast bias → cảnh báo model drift khi WAPE vượt ngưỡng.", 3.5, 4.82, 8.5, 0.42, size=14, color=WHITE, bold=True)
    add_text(slide, "Không đưa số đo hiệu năng vào slide nếu chưa lấy từ MLTrainingLogs / endpoint metrics của lần chạy nghiệm thu.", 1.0, 6.12, 11.4, 0.25, size=10.5, color=RED, italic=True, align=PP_ALIGN.CENTER)
    add_footer(slide, 13)


def slide14(prs):
    slide = prs.slides.add_slide(prs.slide_layouts[6])
    set_bg(slide)
    add_header(slide, "05  •  Kiểm thử và an toàn", "Kết quả kiểm thử có bằng chứng", "Tách rõ kết quả của AI assistant và các hạng mục cần xác nhận khi triển khai production.")
    rect(slide, 0.75, 1.9, 3.1, 2.65, fill=NAVY, line=NAVY)
    add_text(slide, "21 / 21", 1.05, 2.35, 2.5, 0.7, size=38, color=GOLD, bold=True, align=PP_ALIGN.CENTER)
    add_text(slide, "AI database-grounded test case PASS", 1.02, 3.22, 2.55, 0.55, size=14, color=WHITE, bold=True, align=PP_ALIGN.CENTER)
    add_text(slide, "Tỷ lệ PASS: 100%", 1.02, 4.0, 2.55, 0.25, size=12, color=rgb("D6D9DE"), align=PP_ALIGN.CENTER)
    add_card(slide, 4.2, 1.9, 3.8, 2.65, "Nhóm kiểm thử", ["Giá, tên, tồn kho và size từ DB", "Coupon hết hạn / coupon giả", "Guest order, own-order và IDOR", "Prompt injection, SQL/schema/secret", "Gemini lỗi → fallback smart_db"], accent=BLUE, body_size=11.5)
    add_card(slide, 8.35, 1.9, 4.25, 2.65, "Cơ chế bảo vệ", ["JWT và kiểm tra owner", "Allow-list tool cho AI", "Parameterized query", "Response validator sau Gemini", "Helmet, CORS allow-list, rate limit", "Audit metadata trong ai_chat_messages"], accent=GREEN, body_size=11.5)
    rect(slide, 0.75, 5.05, 11.85, 0.95, fill=GOLD_LIGHT, line=GOLD)
    add_text(slide, "Các điểm còn cần xác nhận trước production: smoke test Gemini thật, quota/model, retention dữ liệu chat và server-side cart authoritative.", 1.05, 5.36, 11.25, 0.3, size=12.5, color=INK, bold=True, align=PP_ALIGN.CENTER)
    add_footer(slide, 14)


def slide15(prs):
    slide = prs.slides.add_slide(prs.slide_layouts[6])
    set_bg(slide, NAVY)
    add_text(slide, "KẾT LUẬN", 0.75, 0.75, 2.0, 0.3, size=11, color=GOLD, bold=True)
    add_text(slide, "AURALIÈ là một hệ thống e-commerce thời trang có đầy đủ luồng từ khám phá sản phẩm đến vận hành hậu trường.", 0.75, 1.45, 11.8, 0.95, size=27, color=WHITE, bold=True)
    line(slide, 0.75, 2.72, 2.55, 2.72, GOLD, 2)
    add_card(slide, 0.75, 3.3, 3.7, 1.75, "Đã hiện thực", ["Storefront + REST API + SQL Server", "Chatbot, recommendation, visual search", "Kho, đơn hàng, SePay và kiểm thử"], accent=GOLD, body_size=11.5)
    add_card(slide, 4.82, 3.3, 3.7, 1.75, "Đóng góp", ["Luồng nghiệp vụ có trạng thái rõ", "AI có ranh giới dữ liệu và audit", "Dự báo nhu cầu hỗ trợ vận hành"], accent=BLUE, body_size=11.5)
    add_card(slide, 8.89, 3.3, 3.7, 1.75, "Hướng phát triển", ["Xác nhận metrics production", "Cải thiện embedding/recommendation", "Server-side cart và quản trị PII"], accent=GREEN, body_size=11.5)
    add_text(slide, "TRÂN TRỌNG CẢM ƠN QUÝ THẦY CÔ", 0.75, 6.25, 11.8, 0.45, size=20, color=GOLD, bold=True, align=PP_ALIGN.CENTER)
    add_text(slide, "Q & A", 0.75, 6.72, 11.8, 0.35, size=16, color=WHITE, bold=True, align=PP_ALIGN.CENTER)
    add_footer(slide, 15, dark=True)


def build():
    prs = Presentation()
    prs.slide_width = Inches(W)
    prs.slide_height = Inches(H)
    slide1(prs)
    slide2(prs)
    slide3(prs)
    slide4(prs)
    slide5(prs)
    slide6(prs)
    slide7(prs)
    slide8(prs)
    slide9(prs)
    slide10(prs)
    slide11(prs)
    slide12(prs)
    slide13(prs)
    slide14(prs)
    slide15(prs)
    OUT.parent.mkdir(parents=True, exist_ok=True)
    prs.save(OUT)
    print(OUT)


if __name__ == "__main__":
    build()
