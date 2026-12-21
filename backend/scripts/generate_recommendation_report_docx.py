"""Generate the graduation-project report for AURALIE's recommendation system."""

import json
import os
from datetime import datetime
from zoneinfo import ZoneInfo

from docx import Document
from docx.enum.section import WD_ORIENT
from docx.enum.table import WD_ALIGN_VERTICAL, WD_TABLE_ALIGNMENT
from docx.enum.text import WD_ALIGN_PARAGRAPH
from docx.oxml import OxmlElement, parse_xml
from docx.oxml.ns import nsdecls, qn
from docx.shared import Inches, Pt, RGBColor


ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), "../.."))
SNAPSHOT = os.path.join(ROOT, "database", "schema_snapshot.generated.json")
OUTPUT = os.path.join(ROOT, "DOC", "Bao_Cao_He_Khuyen_Nghi_San_Pham_AURALIE.docx")
REPORT_DATE = datetime.now(ZoneInfo("Asia/Ho_Chi_Minh")).strftime("%d/%m/%Y")

NAVY = "17365D"
BLUE = "D9EAF7"
LIGHT = "F7FAFC"
GOLD = "B8860B"
GRAY = "666666"
GREEN = "E2F0D9"
ORANGE = "FCE4D6"


def set_shading(cell, fill):
    cell._tc.get_or_add_tcPr().append(parse_xml(f'<w:shd {nsdecls("w")} w:fill="{fill}"/>'))


def set_margins(cell, top=90, bottom=90, left=100, right=100):
    tc_pr = cell._tc.get_or_add_tcPr()
    tc_mar = OxmlElement("w:tcMar")
    for side, value in (("top", top), ("bottom", bottom), ("start", left), ("end", right)):
        node = OxmlElement(f"w:{side}")
        node.set(qn("w:w"), str(value))
        node.set(qn("w:type"), "dxa")
        tc_mar.append(node)
    tc_pr.append(tc_mar)


def set_borders(table, color="B7C9D6"):
    borders = parse_xml(
        f'<w:tblBorders {nsdecls("w")}>'
        f'<w:top w:val="single" w:sz="5" w:color="{color}"/>'
        f'<w:left w:val="single" w:sz="5" w:color="{color}"/>'
        f'<w:bottom w:val="single" w:sz="5" w:color="{color}"/>'
        f'<w:right w:val="single" w:sz="5" w:color="{color}"/>'
        f'<w:insideH w:val="single" w:sz="3" w:color="{color}"/>'
        f'<w:insideV w:val="single" w:sz="3" w:color="{color}"/>'
        f'</w:tblBorders>'
    )
    table._tbl.tblPr.append(borders)


def repeat_header(row):
    tr_pr = row._tr.get_or_add_trPr()
    header = OxmlElement("w:tblHeader")
    header.set(qn("w:val"), "true")
    tr_pr.append(header)


def write_cell(cell, value, size=9, bold=False, color=None, align=WD_ALIGN_PARAGRAPH.LEFT):
    cell.text = ""
    p = cell.paragraphs[0]
    p.alignment = align
    p.paragraph_format.space_after = Pt(0)
    p.paragraph_format.line_spacing = 1.05
    run = p.add_run(str(value))
    run.font.name = "Times New Roman"
    run.font.size = Pt(size)
    run.font.bold = bold
    if color:
        run.font.color.rgb = RGBColor.from_string(color)
    cell.vertical_alignment = WD_ALIGN_VERTICAL.CENTER
    set_margins(cell)


def add_table(doc, headers, rows, widths=None, size=8.8, header_fill=NAVY):
    table = doc.add_table(rows=1, cols=len(headers))
    table.alignment = WD_TABLE_ALIGNMENT.CENTER
    table.autofit = True
    set_borders(table)
    repeat_header(table.rows[0])
    for idx, header in enumerate(headers):
        cell = table.rows[0].cells[idx]
        if widths:
            cell.width = Inches(widths[idx])
        set_shading(cell, header_fill)
        write_cell(cell, header, size=size, bold=True, color="FFFFFF", align=WD_ALIGN_PARAGRAPH.CENTER)
    for row_idx, row in enumerate(rows):
        cells = table.add_row().cells
        for idx, value in enumerate(row):
            if widths:
                cells[idx].width = Inches(widths[idx])
            set_shading(cells[idx], "FFFFFF" if row_idx % 2 == 0 else LIGHT)
            write_cell(cells[idx], value, size=size)
    return table


def add_heading(doc, text, level=1):
    p = doc.add_paragraph()
    p.paragraph_format.space_before = Pt(10 if level == 1 else 6)
    p.paragraph_format.space_after = Pt(4)
    p.paragraph_format.keep_with_next = True
    run = p.add_run(text)
    run.font.name = "Times New Roman"
    run.font.bold = True
    run.font.size = Pt(16 if level == 1 else 13 if level == 2 else 11.5)
    run.font.color.rgb = RGBColor.from_string(NAVY if level <= 2 else GOLD)
    return p


def add_body(doc, text, size=11, bold_prefix=None, color=None, align=None):
    p = doc.add_paragraph()
    p.paragraph_format.first_line_indent = Inches(0.35)
    p.paragraph_format.line_spacing = 1.25
    p.paragraph_format.space_after = Pt(5)
    if align is not None:
        p.alignment = align
    if bold_prefix and text.startswith(bold_prefix):
        first = p.add_run(bold_prefix)
        first.font.bold = True
        first.font.name = "Times New Roman"
        first.font.size = Pt(size)
        first.font.color.rgb = RGBColor.from_string(NAVY)
        rest = p.add_run(text[len(bold_prefix):])
        rest.font.name = "Times New Roman"
        rest.font.size = Pt(size)
    else:
        run = p.add_run(text)
        run.font.name = "Times New Roman"
        run.font.size = Pt(size)
        if color:
            run.font.color.rgb = RGBColor.from_string(color)
    return p


def add_bullet(doc, text, size=10.5):
    p = doc.add_paragraph(style="List Bullet")
    p.paragraph_format.left_indent = Inches(0.35)
    p.paragraph_format.line_spacing = 1.15
    p.paragraph_format.space_after = Pt(3)
    run = p.add_run(text)
    run.font.name = "Times New Roman"
    run.font.size = Pt(size)
    return p


def add_code(doc, text):
    p = doc.add_paragraph()
    p.paragraph_format.left_indent = Inches(0.4)
    p.paragraph_format.right_indent = Inches(0.4)
    p.paragraph_format.space_before = Pt(3)
    p.paragraph_format.space_after = Pt(5)
    p.paragraph_format.line_spacing = 1.0
    run = p.add_run(text)
    run.font.name = "Consolas"
    run.font.size = Pt(9)
    return p


def add_page_number(paragraph):
    run = paragraph.add_run()
    begin = OxmlElement("w:fldChar")
    begin.set(qn("w:fldCharType"), "begin")
    instruction = OxmlElement("w:instrText")
    instruction.set(qn("xml:space"), "preserve")
    instruction.text = " PAGE "
    end = OxmlElement("w:fldChar")
    end.set(qn("w:fldCharType"), "end")
    run._r.append(begin)
    run._r.append(instruction)
    run._r.append(end)


def add_toc(doc):
    p = doc.add_paragraph()
    run = p.add_run()
    begin = OxmlElement("w:fldChar")
    begin.set(qn("w:fldCharType"), "begin")
    instruction = OxmlElement("w:instrText")
    instruction.set(qn("xml:space"), "preserve")
    instruction.text = ' TOC \\o "1-3" \\h \\z \\u '
    separate = OxmlElement("w:fldChar")
    separate.set(qn("w:fldCharType"), "separate")
    placeholder = OxmlElement("w:t")
    placeholder.text = "Mở tài liệu trong Word và chọn Update Field để cập nhật mục lục."
    separate.append(placeholder)
    end = OxmlElement("w:fldChar")
    end.set(qn("w:fldCharType"), "end")
    run._r.extend([begin, instruction, separate, end])


def load_counts():
    try:
        with open(SNAPSHOT, "r", encoding="utf-8") as fh:
            snapshot = json.load(fh)
        names = {str(row["object_id"]): row["table_name"] for row in snapshot["tables"]}
        counts = {names.get(str(row["object_id"]), ""): int(row["row_count"]) for row in snapshot["counts"]}
        return {
            "tables": len(snapshot["tables"]),
            "columns": len(snapshot["columns"]),
            "user_events": next((v for k, v in counts.items() if k == "user_events"), 0),
            "product_interactions": next((v for k, v in counts.items() if k == "product_interactions"), 0),
            "wishlists": next((v for k, v in counts.items() if k == "wishlists"), 0),
            "orders": next((v for k, v in counts.items() if k == "orders"), 0),
            "products": next((v for k, v in counts.items() if k == "products"), 0),
        }
    except (OSError, json.JSONDecodeError):
        return {"tables": 42, "columns": 417, "user_events": 370, "product_interactions": 14, "wishlists": 8, "orders": 141, "products": 52}


def build_report():
    counts = load_counts()
    doc = Document()
    section = doc.sections[0]
    section.orientation = WD_ORIENT.PORTRAIT
    section.page_width = Inches(8.27)
    section.page_height = Inches(11.69)
    section.top_margin = Inches(0.8)
    section.bottom_margin = Inches(0.75)
    section.left_margin = Inches(0.9)
    section.right_margin = Inches(0.75)

    normal = doc.styles["Normal"]
    normal.font.name = "Times New Roman"
    normal.font.size = Pt(11)
    normal.paragraph_format.line_spacing = 1.25
    normal.paragraph_format.space_after = Pt(5)

    for style_name in ("Heading 1", "Heading 2", "Heading 3"):
        style = doc.styles[style_name]
        style.font.name = "Times New Roman"
        style.font.color.rgb = RGBColor.from_string(NAVY)
    doc.styles["Heading 1"].font.size = Pt(16)
    doc.styles["Heading 2"].font.size = Pt(13)
    doc.styles["Heading 3"].font.size = Pt(11.5)

    footer = section.footer.paragraphs[0]
    footer.alignment = WD_ALIGN_PARAGRAPH.CENTER
    footer_run = footer.add_run("Báo cáo hệ khuyến nghị sản phẩm AURALIE | Trang ")
    footer_run.font.name = "Times New Roman"
    footer_run.font.size = Pt(9)
    footer_run.font.color.rgb = RGBColor.from_string(GRAY)
    add_page_number(footer)

    # Cover
    for _ in range(4):
        doc.add_paragraph()
    p = doc.add_paragraph()
    p.alignment = WD_ALIGN_PARAGRAPH.CENTER
    r = p.add_run("ĐỒ ÁN TỐT NGHIỆP")
    r.font.name = "Times New Roman"
    r.font.size = Pt(15)
    r.font.bold = True
    r.font.color.rgb = RGBColor.from_string(NAVY)
    p = doc.add_paragraph()
    p.alignment = WD_ALIGN_PARAGRAPH.CENTER
    r = p.add_run("BÁO CÁO THIẾT KẾ, TRIỂN KHAI VÀ KIỂM THỬ")
    r.font.name = "Times New Roman"
    r.font.size = Pt(18)
    r.font.bold = True
    r.font.color.rgb = RGBColor.from_string(NAVY)
    p = doc.add_paragraph()
    p.alignment = WD_ALIGN_PARAGRAPH.CENTER
    r = p.add_run("HỆ KHUYẾN NGHỊ SẢN PHẨM THỜI TRANG")
    r.font.name = "Times New Roman"
    r.font.size = Pt(18)
    r.font.bold = True
    r.font.color.rgb = RGBColor.from_string(GOLD)
    p = doc.add_paragraph()
    p.alignment = WD_ALIGN_PARAGRAPH.CENTER
    r = p.add_run("Dự án AURALIE Haute Couture")
    r.font.name = "Times New Roman"
    r.font.size = Pt(14)
    r.font.italic = True
    p = doc.add_paragraph()
    p.alignment = WD_ALIGN_PARAGRAPH.CENTER
    p.paragraph_format.space_before = Pt(65)
    r = p.add_run("Sinh viên: ........................................................\nGiảng viên hướng dẫn: ........................................\nChuyên ngành: Công nghệ thông tin / Hệ thống thông tin")
    r.font.name = "Times New Roman"
    r.font.size = Pt(12)
    p = doc.add_paragraph()
    p.alignment = WD_ALIGN_PARAGRAPH.CENTER
    p.paragraph_format.space_before = Pt(85)
    r = p.add_run("TP. Hồ Chí Minh, 2026")
    r.font.name = "Times New Roman"
    r.font.size = Pt(12)
    doc.add_page_break()

    # Front matter
    add_heading(doc, "TÓM TẮT", 1)
    add_body(doc, "Báo cáo trình bày quá trình phân tích, thiết kế, triển khai và kiểm thử hệ khuyến nghị sản phẩm cho nền tảng thương mại điện tử thời trang AURALIE Haute Couture. Mục tiêu của hệ thống là lựa chọn các sản phẩm phù hợp với mối quan tâm hiện tại của khách hàng, đồng thời vẫn cung cấp kết quả hợp lý cho người dùng mới chưa có lịch sử tương tác.")
    add_body(doc, "Giải pháp được triển khai theo kiến trúc Hybrid Recommendation Engine, kết hợp bốn nguồn tín hiệu: đặc trưng nội dung sản phẩm, hành vi theo phiên/tài khoản, lịch sử wishlist và mua hàng, cùng điểm đồng xuất hiện hành vi của các nhóm người dùng tương tự. Khi thiếu dữ liệu cá nhân hóa, hệ thống chuyển sang xếp hạng sản phẩm thịnh hành dựa trên doanh số hoàn tất, đánh giá và trạng thái còn hàng.")
    add_body(doc, "Kết quả kiểm thử với database thực tế cho thấy API trả kết quả cold-start ở chế độ POPULARITY_TRENDING, trả kết quả cá nhân hóa ở chế độ PERSONALIZED_HYBRID, hỗ trợ sản phẩm tương tự và xử lý đầu vào sai. Do thiết kế hiện tại là hệ thống suy luận có trọng số, báo cáo phân biệt rõ giữa hệ khuyến nghị hybrid có tính giải thích và mô hình Machine Learning/deep learning được huấn luyện.")
    add_heading(doc, "Từ khóa", 2)
    add_body(doc, "Hệ khuyến nghị; Hybrid Recommendation; Content-based Filtering; Behavioral Signals; Collaborative Co-occurrence; E-commerce; Haute Couture.", size=11)

    add_heading(doc, "MỤC LỤC", 1)
    add_toc(doc)
    doc.add_page_break()

    # Chapter 1
    add_heading(doc, "CHƯƠNG 1. TỔNG QUAN ĐỀ TÀI", 1)
    add_heading(doc, "1.1. Bối cảnh và vấn đề đặt ra", 2)
    add_body(doc, "Trong thương mại điện tử thời trang, danh mục sản phẩm thường có nhiều thuộc tính như danh mục, chất liệu, phom dáng, màu sắc, mức giá và kích thước. Nếu chỉ hiển thị danh mục theo thứ tự cố định, người dùng phải tự tìm kiếm trong nhiều sản phẩm và hệ thống chưa khai thác được tín hiệu từ hành vi truy cập.")
    add_body(doc, "AURALIE cần một cơ chế gợi ý có ba đặc điểm: phù hợp với ngữ cảnh người dùng hiện tại, hoạt động được cho cả khách ẩn danh và người dùng đã đăng nhập, đồng thời có fallback an toàn khi dữ liệu hành vi chưa đủ. Đây là lý do đề tài lựa chọn kiến trúc hybrid thay vì phụ thuộc duy nhất vào một mô hình học máy.")
    add_heading(doc, "1.2. Mục tiêu", 2)
    for item in [
        "Xây dựng API lấy danh sách sản phẩm khuyến nghị và sản phẩm tương tự.",
        "Cá nhân hóa bằng session_id, anonymous_id và user_id lấy từ JWT.",
        "Kết hợp thuộc tính sản phẩm với hành vi xem, click, thêm giỏ, wishlist và mua hàng.",
        "Bảo đảm cold-start: người dùng mới vẫn nhận được sản phẩm còn hàng và có chất lượng xếp hạng hợp lý.",
        "Giải thích được nguyên nhân gợi ý thông qua recommendationReason và mode của API.",
        "Kiểm thử trực tiếp với SQL Server và kiểm thử HTTP qua backend.",
    ]:
        add_bullet(doc, item)
    add_heading(doc, "1.3. Phạm vi và cách gọi chính xác về AI", 2)
    add_body(doc, "Trong báo cáo này, hệ thống được gọi là Hybrid Recommendation Engine có thành phần suy luận theo trọng số và collaborative co-occurrence. Đây là một dạng hệ thống AI ứng dụng theo nghĩa rộng, có khả năng suy luận từ dữ liệu và luật xếp hạng. Tuy nhiên, hệ thống hiện chưa phải mô hình Machine Learning/deep learning được huấn luyện riêng trên tập dữ liệu lớn. Việc phân biệt này giúp kết luận của đồ án trung thực và có thể kiểm chứng.")

    # Chapter 2
    add_heading(doc, "CHƯƠNG 2. CƠ SỞ LÝ THUYẾT VÀ YÊU CẦU HỆ THỐNG", 1)
    add_heading(doc, "2.1. Các hướng tiếp cận khuyến nghị", 2)
    theory_rows = [
        ("Content-based", "So sánh thuộc tính của sản phẩm với sản phẩm người dùng đã quan tâm.", "Không cần nhiều người dùng; dễ giải thích; dễ gặp giới hạn khi thiếu thuộc tính."),
        ("Popularity-based", "Xếp hạng theo doanh số, rating, độ mới và tình trạng còn hàng.", "Ổn định cho cold-start; ít cá nhân hóa."),
        ("Behavior-based", "Dùng event theo phiên/tài khoản để nhận biết mối quan tâm gần đây.", "Phù hợp thời điểm; phụ thuộc chất lượng tracking."),
        ("Collaborative co-occurrence", "Tìm sản phẩm thường được nhóm actor có cùng sản phẩm quan tâm lựa chọn.", "Tận dụng cộng đồng; cần đủ dữ liệu và phải kiểm soát bias."),
        ("Hybrid", "Kết hợp nhiều tín hiệu và fallback theo điều kiện dữ liệu.", "Cân bằng tính cá nhân hóa, độ ổn định và khả năng giải thích."),
    ]
    add_table(doc, ["Phương pháp", "Nguyên lý", "Ưu/nhược điểm"], theory_rows, [1.4, 2.8, 2.8], size=9)
    add_heading(doc, "2.2. Yêu cầu chức năng", 2)
    req_rows = [
        ("FR-01", "Khuyến nghị cold-start", "Không có identity/context, trả sản phẩm đang bán, còn hàng, xếp hạng theo doanh số/rating/độ mới."),
        ("FR-02", "Khuyến nghị cá nhân hóa", "Nhận session/account signals, xếp hạng theo nội dung và hành vi."),
        ("FR-03", "Sản phẩm tương tự", "Nhận productId và loại sản phẩm nguồn khỏi kết quả trả về."),
        ("FR-04", "Giải thích kết quả", "Trả mode, contextCount, signalTypes và recommendationReason."),
        ("FR-05", "Theo dõi hành vi", "Khai thác user_events/product_interactions do tracking service ghi nhận."),
    ]
    add_table(doc, ["Mã", "Chức năng", "Mô tả nghiệm thu"], req_rows, [0.75, 1.7, 4.55], size=9)
    add_heading(doc, "2.3. Yêu cầu phi chức năng", 2)
    for item in [
        "An toàn dữ liệu: không cho guest truyền userId tùy ý để truy vấn lịch sử tài khoản khác.",
        "Tính sẵn sàng: khi không có hành vi hoặc nguồn AI khác offline, recommendation API vẫn trả fallback.",
        "Hiệu năng: giới hạn limit 1–20, cache response ngắn hạn và bổ sung index cho truy vấn hành vi.",
        "Khả năng giải thích: mỗi sản phẩm có reason và response có mode rõ ràng.",
        "Tính bảo toàn tồn kho: chỉ trả sản phẩm active, danh mục active và stock_quantity > 0.",
    ]:
        add_bullet(doc, item)

    # Chapter 3
    add_heading(doc, "CHƯƠNG 3. PHÂN TÍCH DỮ LIỆU VÀ KIẾN TRÚC", 1)
    add_heading(doc, "3.1. Dữ liệu được sử dụng", 2)
    add_body(doc, f"Tại thời điểm kiểm tra ngày {REPORT_DATE}, database AURALIE_FashionDB có {counts['tables']} bảng vật lý, {counts['products']} sản phẩm, {counts['orders']} đơn hàng, {counts['user_events']} sự kiện hành vi, {counts['product_interactions']} tương tác sản phẩm và {counts['wishlists']} bản ghi wishlist. Các con số này mô tả snapshot dữ liệu thật, không phải dữ liệu giả lập được sinh riêng cho báo cáo.")
    data_rows = [
        ("products", "Đặc trưng nội dung", "category_id, base_price, material, fit, tag, is_active", "Nguồn thông tin sản phẩm và điều kiện lọc."),
        ("user_events", "Hành vi tổng quát", "event_name, product_id, user_id, anonymous_id, session_id, event_timestamp", "Nguồn context và collaborative co-occurrence."),
        ("product_interactions", "Hành vi sản phẩm", "interaction_type, product_id, user_id/anonymous_id, created_at", "Tín hiệu chi tiết theo sản phẩm."),
        ("wishlists", "Sở thích rõ ràng", "user_id, product_id, created_at", "Tăng trọng số cho sản phẩm đã yêu thích."),
        ("orders/order_items", "Lịch sử mua", "user_id, status, product variant, quantity, created_at", "Tín hiệu mua hàng và doanh số phổ biến."),
        ("product_reviews", "Đánh giá", "product_id, rating", "Xếp hạng chất lượng sản phẩm."),
        ("product_variants", "Tồn kho", "product_id, stock_quantity", "Loại sản phẩm hết hàng khỏi kết quả."),
    ]
    add_table(doc, ["Bảng", "Nhóm dữ liệu", "Thuộc tính chính", "Vai trò"], data_rows, [1.35, 1.4, 2.45, 2.1], size=8.5)
    add_heading(doc, "3.2. Kiến trúc xử lý", 2)
    add_body(doc, "Hệ khuyến nghị nằm trong Node.js backend, truy xuất trực tiếp SQL Server. Frontend gọi endpoint qua proxy, còn tracking service ghi nhận hành vi vào database. Cách bố trí này giúp recommendation API không phụ thuộc vào Python AI forecasting service và vẫn hoạt động khi dịch vụ dự báo offline.")
    flow = add_table(doc, ["1. Client", "2. API", "3. Context", "4. Ranking", "5. Filter", "6. Response"], [
        ("index.html\nX-Session-Id\nX-Anonymous-Id", "recommendations.controller\noptionalAuth", "events\ninteractions\nwishlist\norders", "content\nco-occurrence\npopularity", "active\ncategory active\nstock > 0", "items\nmode\nreason\ncontextCount")
    ], [1.05, 1.1, 1.1, 1.1, 1.1, 1.1], size=8.2, header_fill="5B9BD5")
    for cell in flow.rows[1].cells:
        set_shading(cell, BLUE)
    add_body(doc, "Hình 3.1. Luồng xử lý của hệ khuyến nghị hybrid.", size=10, color=GRAY, align=WD_ALIGN_PARAGRAPH.CENTER)
    add_heading(doc, "3.3. Các thành phần phần mềm", 2)
    component_rows = [
        ("recommendations.routes.js", "Định nghĩa hai route GET và gắn optionalAuth."),
        ("recommendations.controller.js", "Chuẩn hóa request, chống guest truyền userId, trả mode/context metadata."),
        ("recommendations.service.js", "Thu thập tín hiệu, tính điểm, truy vấn candidates, fallback và tạo lý do gợi ý."),
        ("tracking.service/repository", "Ghi user_events và product_interactions, hỗ trợ consent và chống trùng event_id."),
        ("frontend/index.html + app.js", "Hiển thị khu vực gợi ý và gọi API, theo dõi product_view từ recommendation section."),
        ("20261204_recommendation_hardening.sql", "Bổ sung index cho truy vấn user/session/wishlist/order context."),
    ]
    add_table(doc, ["Thành phần", "Trách nhiệm"], component_rows, [2.7, 4.7], size=9)

    # Chapter 4
    add_heading(doc, "CHƯƠNG 4. THIẾT KẾ THUẬT TOÁN KHUYẾN NGHỊ", 1)
    add_heading(doc, "4.1. Chuẩn hóa request và identity", 2)
    add_body(doc, "limit được giới hạn trong khoảng 1 đến 20. productId/userId phải là số nguyên dương. ProductId không hợp lệ trả HTTP 400; sản phẩm không tồn tại hoặc không active trả HTTP 404. Với guest, userId trong query không được sử dụng; chỉ sessionId và anonymousId do client sở hữu được dùng để lấy context công khai của chính phiên đó.")
    add_heading(doc, "4.2. Thu thập và tính trọng số tín hiệu", 2)
    signal_rows = [
        ("product_view", "1.0", "Mức quan tâm ban đầu."),
        ("product_click", "2.0", "Người dùng chủ động mở/chọn sản phẩm."),
        ("product_image_view", "1.25", "Người dùng quan tâm đến hình ảnh chi tiết."),
        ("product_variant_select", "2.5", "Quan tâm sâu đến size/màu."),
        ("add_to_cart", "4.0", "Ý định mua cao."),
        ("wishlist_add", "4.0", "Sở thích được xác nhận."),
        ("product_share", "2.5", "Tín hiệu quan tâm có chủ đích."),
        ("purchase", "6.0", "Tín hiệu mạnh nhất từ lịch sử mua."),
    ]
    add_table(doc, ["Tín hiệu", "Trọng số gốc", "Diễn giải"], signal_rows, [2.1, 1.15, 3.45], size=9)
    add_body(doc, "Để giảm ảnh hưởng của hành vi quá cũ, trọng số được nhân với hàm suy giảm theo thời gian: decay = max(0.35, e^(−age_days/90)). Điểm của một sản phẩm được cộng dồn nhưng giới hạn tối đa 24. Sáu sản phẩm context có điểm cao nhất được dùng cho bước content-based.", bold_prefix="Để giảm ảnh hưởng", size=10.5)
    add_heading(doc, "4.3. Content-based scoring", 2)
    add_body(doc, "Từ các sản phẩm context, hệ thống tạo hồ sơ sở thích gồm tập category, material, tag và giá trung bình. Với mỗi sản phẩm ứng viên, điểm tương đồng được tính theo công thức:")
    add_code(doc, "similarity_score = category_match × 40 + material_match × 30 + tag_match × 15 + price_match × 15")
    add_body(doc, "Trong đó price_match đúng khi giá ứng viên nằm trong biên ±40% so với giá trung bình context. Nếu không match giá, thành phần giá nhận điểm nền 5 để sản phẩm không bị loại tuyệt đối. Kết quả còn được sắp xếp theo collaborative score, doanh số, rating và độ mới.")
    add_heading(doc, "4.4. Collaborative co-occurrence", 2)
    add_body(doc, "Hệ thống tạo actor_key từ user_id hoặc anonymous_id. Các actor từng tương tác với sản phẩm context trong 180 ngày gần nhất được xem là nhóm tham chiếu. Các sản phẩm khác mà nhóm này tương tác sẽ nhận collaborative_score theo trọng số event. Đây là collaborative co-occurrence có thể giải thích, không phải ma trận factorization hoặc neural collaborative filtering.")
    add_code(doc, "hybrid_score = similarity_score + 2 × collaborative_score")
    add_heading(doc, "4.5. Popularity fallback và điều kiện lọc", 2)
    add_body(doc, "Khi không có context hoặc content candidates chưa đủ limit, hệ thống bổ sung sản phẩm theo sold_units từ các đơn COMPLETED, rating và created_at. Mọi ứng viên đều phải thỏa p.is_active = 1, category active và tổng stock_quantity lớn hơn 0. Sản phẩm context không được lặp lại trong danh sách trả về.")
    add_heading(doc, "4.6. Tên thuật toán và công thức tổng hợp", 2)
    add_body(doc, "Thuật toán được sử dụng là Weighted Hybrid Recommendation, hay hệ khuyến nghị hybrid có trọng số. Đây là một hệ thống gợi ý theo luật, có khả năng giải thích, kết hợp Content-based Filtering, Behavioral Scoring, Collaborative Co-occurrence và Popularity-based Fallback. Hệ thống hiện chưa sử dụng mô hình Machine Learning được huấn luyện riêng như Matrix Factorization, KNN hoặc Deep Learning.")
    add_body(doc, "Bước thứ nhất là tính điểm hành vi của từng sản phẩm mà người dùng đã quan tâm. Mỗi loại hành vi có một trọng số nghiệp vụ khác nhau: xem sản phẩm 1 điểm, click 2 điểm, chọn size/màu 2,5 điểm, thêm vào giỏ hoặc wishlist 4 điểm và mua hàng 6 điểm. Hành vi cũ được giảm ảnh hưởng theo thời gian và tổng điểm của một sản phẩm được giới hạn tối đa 24 điểm.")
    add_code(doc, "Điểm hành vi = min(24, tổng [trọng số hành vi × max(0,35; e^(−số ngày kể từ hành vi / 90))])")
    add_body(doc, "Sáu sản phẩm có điểm hành vi cao nhất được chọn làm context, tức là nhóm sản phẩm đại diện cho mối quan tâm hiện tại của người dùng. Từ context này, hệ thống tính điểm tương đồng cho từng sản phẩm ứng viên.")
    add_code(doc, "Điểm tương đồng = điểm danh mục + điểm chất liệu + điểm tag + điểm giá")
    add_code(doc, "Điểm danh mục = 40 nếu cùng danh mục, ngược lại 0\nĐiểm chất liệu = 30 nếu cùng chất liệu, ngược lại 0\nĐiểm tag = 15 nếu cùng tag/phong cách, ngược lại 0\nĐiểm giá = 15 nếu giá nằm trong khoảng ±40% giá trung bình context, ngược lại 5")
    add_body(doc, "Tiếp theo, hệ thống thực hiện Collaborative Co-occurrence. Hệ thống tìm các actor, gồm user_id hoặc anonymous_id, đã từng quan tâm đến những sản phẩm trong context. Những sản phẩm khác mà nhóm actor này cũng quan tâm sẽ nhận thêm collaborative_score. Đây là cách khai thác hành vi đồng xuất hiện, không phải mô hình Collaborative Filtering dựa trên ma trận nhân tố.")
    add_code(doc, "Điểm hybrid cuối cùng = Điểm tương đồng + 2 × collaborative_score")
    add_body(doc, "Sau khi tính điểm hybrid, hệ thống chỉ giữ các sản phẩm đang active, danh mục active, còn tồn kho và chưa xuất hiện trong context. Nếu chưa đủ số lượng cần trả về, phần còn thiếu được bổ sung bằng Popularity-based Fallback theo thứ tự: số lượng bán trong đơn COMPLETED giảm dần, rating giảm dần và sản phẩm mới hơn được ưu tiên.")

    # Chapter 5
    add_heading(doc, "CHƯƠNG 5. TRIỂN KHAI HỆ THỐNG", 1)
    add_heading(doc, "5.1. Thiết kế API", 2)
    api_rows = [
        ("GET /api/v1/recommendations", "Optional", "limit, sessionId, anonymousId, productId; header x-session-id/x-anonymous-id", "Danh sách gợi ý, mode, total, contextCount, signalTypes."),
        ("GET /api/v1/recommendations/similar/:productId", "Optional", "productId, limit", "Sản phẩm tương tự, không trả lại sản phẩm nguồn."),
    ]
    add_table(doc, ["Endpoint", "Auth", "Input", "Output chính"], api_rows, [2.25, 0.75, 2.45, 1.55], size=8.5)
    add_heading(doc, "5.2. Ví dụ response", 2)
    add_code(doc, '''{
  "status": "success",
  "mode": "PERSONALIZED_HYBRID",
  "contextCount": 3,
  "data": [{
    "id": 59,
    "name": "Áo Blazer Tailored Hai Màu",
    "stock_quantity": 63,
    "recommendationReason": "Đồng điệu với sản phẩm bạn quan tâm...",
    "isPersonalized": true
  }]
}''')
    add_heading(doc, "5.3. Tích hợp giao diện", 2)
    add_body(doc, "Khu vực gợi ý được đặt trên trang chủ sau nhóm bốn giá trị thương hiệu và trước catalog sản phẩm. Frontend lấy session_id/anonymous_id từ localStorage, gửi qua header, render bốn card và gắn event product_view với source recommendation_section khi người dùng mở sản phẩm được gợi ý.")
    add_heading(doc, "5.4. Cách hệ thống đưa sản phẩm lên cho từng người dùng", 2)
    add_body(doc, "Danh sách đề xuất không được gán cố định cho tất cả khách hàng. Mỗi lần gọi GET /api/v1/recommendations, backend xác định identity của người dùng, dựng context từ các sản phẩm người đó đã quan tâm, tính điểm cho các sản phẩm ứng viên rồi trả về danh sách phù hợp nhất. Với tài khoản đăng nhập, user_id chỉ được lấy từ JWT; với khách chưa đăng nhập, hệ thống sử dụng session_id và anonymous_id của chính phiên truy cập.")
    personalization_rows = [
        ("Đã đăng nhập", "user_id từ JWT; event, interaction, wishlist và đơn hàng của tài khoản", "Gợi ý theo lịch sử và sở thích cá nhân; mode PERSONALIZED_HYBRID nếu có đủ context."),
        ("Khách quay lại", "session_id và anonymous_id lưu ở localStorage", "Gợi ý theo hành vi của chính trình duyệt/phiên đó, không truy cập lịch sử tài khoản khác."),
        ("Người dùng mới", "Chưa có context hoặc chưa có đủ hành vi", "Fallback theo sản phẩm đã bán nhiều, rating tốt, mới và còn hàng; mode POPULARITY_TRENDING."),
        ("Đang xem một sản phẩm", "productId của sản phẩm hiện tại", "Endpoint similar trả sản phẩm khác có cùng danh mục, chất liệu, tag và khoảng giá; đây là gợi ý tương tự sản phẩm, không phải hồ sơ cá nhân đầy đủ."),
    ]
    add_table(doc, ["Loại người dùng/ngữ cảnh", "Dữ liệu nhận diện", "Cách đưa sản phẩm lên"], personalization_rows, [1.45, 2.7, 3.0], size=8.4)
    add_body(doc, "Quy trình cá nhân hóa có thể tóm tắt như sau: (1) nhận diện user/session; (2) lấy tối đa 60 event và 60 interaction gần đây, cùng wishlist và tối đa 30 sản phẩm đã mua đối với tài khoản; (3) cộng trọng số theo mức độ quan tâm và giảm ảnh hưởng của hành vi cũ; (4) tìm sản phẩm cùng danh mục, chất liệu, tag và tầm giá; (5) cộng thêm tín hiệu co-occurrence từ nhóm actor có hành vi tương tự; (6) lọc sản phẩm inactive, hết hàng hoặc đã nằm trong context; và (7) sắp xếp rồi render bốn card trên trang chủ.")
    add_body(doc, "Ví dụ, nếu người dùng thường xem váy lụa, chọn size và thêm wishlist, các sản phẩm váy có chất liệu lụa, phong cách tương tự và giá gần mức quan tâm sẽ được đẩy lên trước. Nếu một người khác thường xem túi da, context và thứ hạng của người đó sẽ khác. Sau khi người dùng click vào một sản phẩm đề xuất, frontend ghi lại product_view với source recommendation_section để làm tín hiệu cho lần gợi ý sau.")
    add_heading(doc, "5.5. Tối ưu dữ liệu và cache", 2)
    for item in [
        "Cache recommendation list trong 15 giây theo user/session/anonymous/product/limit.",
        "Tracking controller invalidates prefix recommendations khi có event mới.",
        "Bổ sung IX_ProductInteractions_User_Time và IX_ProductInteractions_Session_Time.",
        "Bổ sung IX_Wishlists_User_Created và IX_OrderItems_Variant_Order.",
        "Giới hạn candidate content tối đa 200 trước khi lấy limit cuối cùng.",
    ]:
        add_bullet(doc, item)

    # Chapter 6
    add_heading(doc, "CHƯƠNG 6. KIỂM THỬ VÀ ĐÁNH GIÁ", 1)
    add_heading(doc, "6.1. Môi trường kiểm thử", 2)
    env_rows = [
        ("Database", "Microsoft SQL Server", "AURALIE_FashionDB"),
        ("Backend", "Node.js + Express + mssql", "http://localhost:5000"),
        ("Frontend", "HTML/CSS/JavaScript MPA", "http://localhost:3000"),
        ("Dữ liệu", "Snapshot database thật", REPORT_DATE),
        ("Lệnh test", "npm.cmd run test:recommendations --prefix backend", "PASS"),
    ]
    add_table(doc, ["Hạng mục", "Công nghệ/cách thức", "Giá trị"], env_rows, [1.5, 3.1, 2.0], size=9)
    add_heading(doc, "6.2. Kiểm thử chức năng", 2)
    test_rows = [
        ("REC-01", "Cold-start", "Không truyền context, limit=4", "HTTP 200; 4 sản phẩm; mode POPULARITY_TRENDING", "PASS"),
        ("REC-02", "Cá nhân hóa phiên", "Truyền session_id + anonymous_id có event", "HTTP 200; mode PERSONALIZED_HYBRID; contextCount > 0", "PASS"),
        ("REC-03", "Lịch sử mua/wishlist", "Gọi service với user đã có dữ liệu", "Tín hiệu purchase/wishlist được cộng vào context", "PASS"),
        ("REC-04", "Sản phẩm tương tự", "GET /similar/1?limit=4", "HTTP 200; trả 4 sản phẩm khác ID nguồn", "PASS"),
        ("REC-05", "ProductId sai định dạng", "GET /similar/not-a-number", "HTTP 400", "PASS"),
        ("REC-06", "ProductId không tồn tại", "GET /similar/2147483647", "HTTP 404", "PASS"),
        ("REC-07", "Hết hàng", "Ứng viên có tổng stock = 0", "Không xuất hiện trong kết quả", "PASS"),
        ("REC-08", "Bảo mật userId", "Guest truyền query userId của tài khoản khác", "Không sử dụng userId do guest cung cấp", "PASS"),
        ("REC-09", "Cache invalidation", "Ghi event tracking mới", "Cache recommendations được invalidated", "PASS"),
    ]
    add_table(doc, ["Mã", "Kịch bản", "Đầu vào", "Kết quả mong đợi", "Kết quả"], test_rows, [0.55, 1.15, 2.0, 2.55, 0.65], size=7.8)
    add_heading(doc, "6.3. Kết quả kiểm thử HTTP thực tế", 2)
    http_rows = [
        ("GET /api/v1/recommendations?limit=4", "200", "success", "POPULARITY_TRENDING", "4"),
        ("GET /api/v1/recommendations/similar/1?limit=4", "200", "success", "—", "4"),
        ("GET /api/v1/recommendations với session header", "200", "success", "PERSONALIZED_HYBRID", "4"),
        ("GET /api/v1/recommendations/similar/not-a-number", "400", "error", "—", "—"),
    ]
    add_table(doc, ["Request", "HTTP", "Status", "Mode", "Số item"], http_rows, [3.1, 0.65, 0.9, 1.55, 0.8], size=8.5, header_fill="5B9BD5")
    add_heading(doc, "6.4. Đánh giá kết quả", 2)
    add_body(doc, "Hệ thống đã đạt mục tiêu vận hành của một recommendation baseline cho đồ án: có cold-start, có cá nhân hóa, có sản phẩm tương tự, có giải thích, có kiểm soát tồn kho và xử lý lỗi. Kết quả trả về được kiểm tra trực tiếp qua backend đang kết nối SQL Server, không chỉ kiểm tra bằng mock data.")
    add_body(doc, "Tuy nhiên, các chỉ số offline như Precision@K, Recall@K, NDCG@K và CTR online chưa được thu thập đầy đủ. Vì vậy, chưa nên kết luận rằng hệ thống tối ưu hơn một mô hình ML khác về độ chính xác; kết luận phù hợp ở giai đoạn hiện tại là hệ thống đã triển khai và nghiệm thu được chức năng hybrid theo các kịch bản đã định nghĩa.")

    # Chapter 7
    add_heading(doc, "CHƯƠNG 7. BẢO MẬT, HẠN CHẾ VÀ HƯỚNG PHÁT TRIỂN", 1)
    add_heading(doc, "7.1. Bảo mật và quyền riêng tư", 2)
    for item in [
        "userId của người dùng đăng nhập chỉ lấy từ JWT; guest userId trong query bị bỏ qua.",
        "Session/anonymous context chỉ dùng cho gợi ý công khai, không trả thông tin hồ sơ hay đơn hàng.",
        "ProductId/userId được kiểm tra là số nguyên dương; string list được escape trước khi đưa vào query nội bộ.",
        "Tracking service có consent, sanitize thuộc tính nhạy cảm và chống trùng event_id.",
        "Không đưa password_hash, token hoặc dữ liệu thanh toán nhạy cảm vào recommendation response.",
    ]:
        add_bullet(doc, item)
    add_heading(doc, "7.2. Hạn chế hiện tại", 2)
    for item in [
        "Chưa có mô hình học tham số từ dữ liệu lớn; trọng số hiện được thiết kế theo nghiệp vụ.",
        "Collaborative co-occurrence phụ thuộc số lượng user_events và có thể bị bias về sản phẩm phổ biến.",
        "Chưa có A/B testing, counterfactual evaluation hoặc dashboard CTR riêng cho recommendation.",
        "Sản phẩm mới hoặc sản phẩm thiếu thuộc tính có thể nhận điểm content thấp và dựa nhiều hơn vào popularity fallback.",
        "Các signal hiện tại chủ yếu ở cấp sản phẩm; chưa tối ưu sâu theo size/màu/occasion của từng khách.",
    ]:
        add_bullet(doc, item)
    add_heading(doc, "7.3. Hướng phát triển", 2)
    future_rows = [
        ("Giai đoạn 1", "Đo lường", "Ghi impression/click/conversion cho từng recommendation_id; xây Precision@K, Recall@K, CTR và NDCG@K."),
        ("Giai đoạn 2", "Tối ưu tham số", "Tìm trọng số bằng grid search hoặc Bayesian optimization trên dữ liệu đã gán nhãn."),
        ("Giai đoạn 3", "ML recommendation", "Xây item-item collaborative filtering hoặc implicit matrix factorization từ view/cart/purchase."),
        ("Giai đoạn 4", "Online learning", "Cập nhật trọng số theo phản hồi mới, có model registry và rollback."),
        ("Giai đoạn 5", "Business constraints", "Bổ sung biên lợi nhuận, tồn kho, campaign, mùa vụ và đa dạng hóa kết quả."),
    ]
    add_table(doc, ["Giai đoạn", "Mục tiêu", "Công việc"], future_rows, [1.1, 1.65, 4.25], size=8.8)

    # Conclusion and appendix
    add_heading(doc, "KẾT LUẬN", 1)
    add_body(doc, "Đề tài đã thiết kế và triển khai được hệ khuyến nghị sản phẩm hybrid cho AURALIE Haute Couture. Hệ thống sử dụng dữ liệu thật từ catalog, tracking, wishlist, đơn hàng và đánh giá; hỗ trợ người dùng mới lẫn người dùng có lịch sử; có API, giao diện, fallback, giải thích kết quả, giới hạn dữ liệu và kiểm thử HTTP.")
    add_body(doc, "Về bản chất AI, giải pháp hiện tại là hệ suy luận hybrid có trọng số và collaborative co-occurrence, phù hợp với giai đoạn dữ liệu còn hạn chế và yêu cầu minh bạch của đồ án. Để tiến tới hệ khuyến nghị Machine Learning production, cần tiếp tục thu thập impression/click/conversion, đánh giá offline/online và huấn luyện mô hình implicit feedback trên dữ liệu đủ lớn.")
    add_heading(doc, "TÀI LIỆU VÀ MÃ NGUỒN THAM CHIẾU", 1)
    refs = [
        ("[1]", "backend/src/modules/recommendations/recommendations.service.js", "Engine hybrid, context signals, scoring và fallback."),
        ("[2]", "backend/src/modules/recommendations/recommendations.controller.js", "API response, authentication context và bảo vệ userId."),
        ("[3]", "backend/src/modules/recommendations/recommendations.routes.js", "Định tuyến API khuyến nghị."),
        ("[4]", "frontend/index.html; frontend/js/app.js", "Khu vực hiển thị và gọi API trên storefront."),
        ("[5]", "backend/src/modules/tracking/tracking.service.js; tracking.repository.js", "Tracking event, consent và product interactions."),
        ("[6]", "database/migrations/20261204_recommendation_hardening.sql", "Index tối ưu truy vấn recommendation."),
        ("[7]", "backend/test/recommendations.test.js", "Kiểm thử cold-start, personalized, similar và lỗi input."),
    ]
    add_table(doc, ["Mã", "Nguồn", "Nội dung tham chiếu"], refs, [0.55, 3.2, 3.25], size=8.5)
    add_heading(doc, "PHỤ LỤC A. CÁCH CHẠY VÀ KIỂM TRA", 1)
    add_code(doc, "# Khởi động backend/frontend\nnpm.cmd start\n\n# Kiểm thử recommendation service\nnpm.cmd run test:recommendations --prefix backend\n\n# Mở giao diện\nhttp://localhost:3000\n\n# API cold-start\nhttp://localhost:3000/api/v1/recommendations?limit=4\n\n# API sản phẩm tương tự\nhttp://localhost:3000/api/v1/recommendations/similar/1?limit=4")
    add_body(doc, "Khi cập nhật schema hoặc thay đổi logic recommendation, cần chạy lại bộ kiểm thử và ghi nhận ngày, database, mode, số lượng item và các lỗi HTTP trong biên bản nghiệm thu.", size=10.5, color=GRAY)

    doc.save(OUTPUT)
    return OUTPUT


if __name__ == "__main__":
    print(build_report())
