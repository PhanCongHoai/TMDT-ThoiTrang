from docx import Document
from docx.enum.text import WD_ALIGN_PARAGRAPH
from docx.oxml import OxmlElement
from docx.oxml.ns import qn
from docx.shared import Cm, Pt

TABLE_ALIGN = WD_ALIGN_PARAGRAPH


REPORT = r"DOC/Bao_Cao_Kiem_Thu_Toan_Bo_Chuc_Nang_AURALIE.docx"
IMAGE = r"DOC/ERD-Bang/conceptual/images/conceptual-00-tong-quat.png"


def set_font(run, size=13, bold=False, italic=False, name="Times New Roman"):
    run.font.name = name
    run._element.get_or_add_rPr().rFonts.set(qn("w:eastAsia"), name)
    run.font.size = Pt(size)
    run.bold = bold
    run.italic = italic


def add_heading(doc, text, level=1):
    p = doc.add_paragraph()
    p.paragraph_format.keep_with_next = True
    p.paragraph_format.space_before = Pt(8 if level == 1 else 5)
    p.paragraph_format.space_after = Pt(5)
    r = p.add_run(text)
    set_font(r, size=14 if level == 1 else 13, bold=True)
    return p


def add_paragraph(doc, text, bold=False, italic=False, indent=True, align=WD_ALIGN_PARAGRAPH.JUSTIFY):
    p = doc.add_paragraph()
    p.alignment = align
    p.paragraph_format.line_spacing = 1.15
    p.paragraph_format.space_after = Pt(6)
    if indent:
        p.paragraph_format.first_line_indent = Cm(1)
    r = p.add_run(text)
    set_font(r, bold=bold, italic=italic)
    return p


def add_code(doc, text):
    p = doc.add_paragraph()
    p.paragraph_format.left_indent = Cm(0.8)
    p.paragraph_format.right_indent = Cm(0.8)
    p.paragraph_format.space_after = Pt(8)
    p.paragraph_format.line_spacing = 1.0
    r = p.add_run(text)
    set_font(r, name="Consolas", size=9.5)
    return p


def set_borders(cell):
    tc_pr = cell._tc.get_or_add_tcPr()
    borders = tc_pr.first_child_found_in("w:tcBorders")
    if borders is None:
        borders = OxmlElement("w:tcBorders")
        tc_pr.append(borders)
    for edge in ("top", "left", "bottom", "right", "insideH", "insideV"):
        tag = "w:" + edge
        element = borders.find(qn(tag))
        if element is None:
            element = OxmlElement(tag)
            borders.append(element)
        element.set(qn("w:val"), "single")
        element.set(qn("w:sz"), "6")
        element.set(qn("w:space"), "0")
        element.set(qn("w:color"), "000000")


def add_table(doc, headers, rows):
    table = doc.add_table(rows=1, cols=len(headers))
    table.autofit = False
    for index, value in enumerate(headers):
        cell = table.rows[0].cells[index]
        cell.text = ""
        p = cell.paragraphs[0]
        p.alignment = TABLE_ALIGN.CENTER
        p.paragraph_format.space_after = Pt(0)
        r = p.add_run(value)
        set_font(r, size=11.5, bold=True)
        set_borders(cell)
    for row in rows:
        cells = table.add_row().cells
        for index, value in enumerate(row):
            cells[index].text = ""
            p = cells[index].paragraphs[0]
            p.alignment = TABLE_ALIGN.LEFT
            p.paragraph_format.space_after = Pt(0)
            r = p.add_run(value)
            set_font(r, size=11.5)
            set_borders(cells[index])
    for row in table.rows:
        for cell in row.cells:
            set_borders(cell)
    doc.add_paragraph().paragraph_format.space_after = Pt(0)
    return table


def main():
    doc = Document(REPORT)
    doc.add_page_break()

    title = doc.add_paragraph()
    title.alignment = WD_ALIGN_PARAGRAPH.CENTER
    title.paragraph_format.space_after = Pt(12)
    r = title.add_run("PHỤ LỤC C\nGIẢI THÍCH LUỒNG TỔNG QUAN CỦA HỆ THỐNG")
    set_font(r, size=15, bold=True)

    add_paragraph(doc, "Phụ lục này giải thích sơ đồ Conceptual ERD và luồng nghiệp vụ tổng quan của hệ thống thương mại điện tử thời trang cao cấp AURALIE Haute Couture. Sơ đồ chỉ thể hiện các thực thể và quan hệ nghiệp vụ cốt lõi; các bảng chi tiết được trình bày trong ERD logic và ERD vật lý.")

    doc.add_picture(IMAGE, width=Cm(16))
    caption = doc.add_paragraph()
    caption.alignment = WD_ALIGN_PARAGRAPH.CENTER
    caption.paragraph_format.space_after = Pt(8)
    r = caption.add_run("Hình C.1. Sơ đồ Conceptual ERD tổng quan của hệ thống AURALIE")
    set_font(r, size=11, italic=True)

    add_heading(doc, "C.1. Người dùng và phân quyền", 1)
    add_paragraph(doc, "Hệ thống bắt đầu từ thực thể ROLE và USER. Một vai trò có thể được gán cho nhiều người dùng. Người dùng có thể đăng nhập, tạo phiên sử dụng, đặt hàng, lưu sản phẩm yêu thích, viết đánh giá, trò chuyện với AI và sử dụng voucher.")

    add_heading(doc, "C.2. Danh mục và sản phẩm", 1)
    add_paragraph(doc, "CATEGORY dùng để phân loại PRODUCT. Một danh mục có thể chứa nhiều sản phẩm. Mỗi sản phẩm có thể có nhiều biến thể về size, màu sắc và giá bán thông qua PRODUCT_VARIANT; có nhiều hình ảnh qua PRODUCT_IMAGE; đồng thời có vector hình ảnh trong IMAGE_EMBEDDING để phục vụ tìm kiếm bằng hình ảnh.")

    add_heading(doc, "C.3. Đánh giá, yêu thích và tương tác", 1)
    add_paragraph(doc, "USER có thể lưu sản phẩm vào WISHLIST và tạo PRODUCT_REVIEW cho PRODUCT. Các đánh giá có thể tiếp tục nhận lượt thích. Các hoạt động tương tác được ghi nhận để hỗ trợ phân tích hành vi và cải thiện chức năng gợi ý sản phẩm.")

    add_heading(doc, "C.4. Luồng đặt hàng", 1)
    add_code(doc, "USER\n  ↓\nORDER\n  ↓\nORDER_ITEM\n  ↓\nPRODUCT_VARIANT\n  ↓\nPRODUCT")
    add_paragraph(doc, "Một người dùng có thể tạo nhiều đơn hàng. Mỗi đơn hàng gồm nhiều ORDER_ITEM. Mỗi dòng hàng tham chiếu đến một PRODUCT_VARIANT cụ thể, từ đó xác định sản phẩm, size, màu, giá và số lượng cần đặt.")

    add_heading(doc, "C.5. Thanh toán và hoàn tiền", 1)
    add_code(doc, "ORDER\n  ├── PAYMENT_TRANSACTION\n  └── REFUND_RECORD")
    add_paragraph(doc, "PAYMENT_TRANSACTION lưu các giao dịch thanh toán liên quan đến đơn hàng. REFUND_RECORD lưu thông tin hoàn tiền theo đơn hàng, dòng hàng hoặc giao dịch thanh toán. Các trạng thái đơn hàng được ghi nhận riêng trong ORDER_STATUS_HISTORY.")

    add_heading(doc, "C.6. Quản lý kho và tồn kho", 1)
    add_code(doc, "INVENTORY_IMPORT\n  ↓\nINVENTORY_UNIT\n  ↓\nINVENTORY_ALLOCATION\n  ↓\nORDER / ORDER_ITEM")
    add_paragraph(doc, "INVENTORY_IMPORT ghi nhận các lần nhập hàng. Mỗi lần nhập tạo ra nhiều INVENTORY_UNIT và mỗi đơn vị tồn thuộc về một PRODUCT_VARIANT. Khi khách đặt hàng, hệ thống phân bổ các đơn vị tồn kho cho ORDER và ORDER_ITEM thông qua INVENTORY_ALLOCATION. Cách tổ chức này hỗ trợ giữ hàng và kiểm soát tồn kho thực tế.")

    add_heading(doc, "C.7. Voucher và chương trình khuyến mãi", 1)
    add_code(doc, "VOUCHER_TEMPLATE\n  ↓\nVOUCHER_CAMPAIGN\n  ↓\nVOUCHER_BATCH\n  ↓\nCUSTOMER_VOUCHER\n  ↓\nORDER")
    add_paragraph(doc, "VOUCHER_TEMPLATE là mẫu voucher. Mẫu được triển khai thành VOUCHER_CAMPAIGN, sau đó phát hành theo từng VOUCHER_BATCH. CUSTOMER_VOUCHER đại diện cho voucher được cấp cho người dùng và có thể được sử dụng trong đơn hàng.")

    add_heading(doc, "C.8. Chat AI và tìm kiếm bằng hình ảnh", 1)
    add_code(doc, "USER\n  ↓\nAI_CHAT_SESSION\n  ↓\nAI_CHAT_MESSAGE\n\nPRODUCT\n  ↓\nPRODUCT_IMAGE\n  ↓\nIMAGE_EMBEDDING")
    add_paragraph(doc, "Người dùng tạo một phiên trò chuyện AI và các tin nhắn được lưu trong AI_CHAT_MESSAGE. Đối với tìm kiếm bằng hình ảnh, ảnh sản phẩm được chuyển thành vector và lưu trong IMAGE_EMBEDDING. Khi người dùng tải ảnh, hệ thống tạo vector truy vấn, xác định danh mục, so sánh độ tương đồng và trả về sản phẩm phù hợp.")

    add_heading(doc, "C.9. Luồng nghiệp vụ tổng thể", 1)
    add_table(doc, ["Bước", "Luồng xử lý", "Kết quả"], [
        ("1", "Người dùng đăng nhập hoặc sử dụng phiên khách", "Xác định người dùng, vai trò và phiên làm việc."),
        ("2", "Xem danh mục và sản phẩm", "Hệ thống trả về sản phẩm đang hoạt động theo danh mục và bộ lọc."),
        ("3", "Chọn biến thể và thêm vào giỏ hàng", "Xác định size, màu, giá và số lượng sản phẩm."),
        ("4", "Tạo đơn hàng", "Sinh ORDER và các ORDER_ITEM tương ứng."),
        ("5", "Giữ tồn kho", "Phân bổ INVENTORY_UNIT cho ORDER và ORDER_ITEM."),
        ("6", "Thanh toán", "Tạo PAYMENT_TRANSACTION và cập nhật trạng thái thanh toán."),
        ("7", "Xử lý giao hàng và trạng thái đơn", "Ghi nhận trạng thái đơn trong ORDER_STATUS_HISTORY."),
        ("8", "Hoàn tất và đánh giá", "Người dùng có thể viết PRODUCT_REVIEW và tạo tương tác mới."),
        ("9", "Phân tích và gợi ý", "Dữ liệu hành vi được dùng cho báo cáo, gợi ý và cải thiện trải nghiệm.")
    ])

    add_heading(doc, "C.10. Kết luận", 1)
    add_paragraph(doc, "USER là trung tâm của hệ thống. Người dùng tương tác với PRODUCT thông qua danh mục, biến thể, hình ảnh, đánh giá và yêu thích; thực hiện ORDER thông qua các dòng hàng; thanh toán và được kiểm soát tồn kho; đồng thời nhận hỗ trợ từ AI và voucher. Sơ đồ Conceptual ERD thể hiện được mối quan hệ nghiệp vụ chính, còn các bảng lịch sử, báo cáo, ML, voucher chi tiết và thanh toán SePay được trình bày ở các sơ đồ ERD chuyên biệt.")

    doc.save(REPORT)


if __name__ == "__main__":
    main()
