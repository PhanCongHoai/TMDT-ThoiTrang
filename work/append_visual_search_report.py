from docx import Document
from docx.enum.section import WD_SECTION
from docx.enum.table import WD_CELL_VERTICAL_ALIGNMENT, WD_TABLE_ALIGNMENT
from docx.enum.text import WD_ALIGN_PARAGRAPH
from docx.oxml import OxmlElement
from docx.oxml.ns import qn
from docx.shared import Cm, Pt, RGBColor


REPORT = r"DOC/Bao_Cao_Kiem_Thu_Toan_Bo_Chuc_Nang_AURALIE.docx"


def set_run_font(run, name="Times New Roman", size=13, bold=False, italic=False, color=None):
    run.font.name = name
    run._element.get_or_add_rPr().rFonts.set(qn("w:eastAsia"), name)
    run.font.size = Pt(size)
    run.bold = bold
    run.italic = italic
    if color:
        run.font.color.rgb = RGBColor(*color)


def set_paragraph_format(paragraph, align=WD_ALIGN_PARAGRAPH.JUSTIFY, first_line=True, space_after=6):
    paragraph.alignment = align
    fmt = paragraph.paragraph_format
    fmt.line_spacing = 1.15
    fmt.space_after = Pt(space_after)
    if first_line:
        fmt.first_line_indent = Cm(1)


def add_text(doc, text, align=WD_ALIGN_PARAGRAPH.JUSTIFY, bold=False, size=13,
             italic=False, first_line=True, space_after=6, color=None):
    paragraph = doc.add_paragraph()
    set_paragraph_format(paragraph, align, first_line, space_after)
    run = paragraph.add_run(text)
    set_run_font(run, size=size, bold=bold, italic=italic, color=color)
    return paragraph


def add_heading(doc, text, level=1):
    paragraph = doc.add_paragraph()
    paragraph.alignment = WD_ALIGN_PARAGRAPH.LEFT
    paragraph.paragraph_format.keep_with_next = True
    paragraph.paragraph_format.space_before = Pt(8 if level == 1 else 5)
    paragraph.paragraph_format.space_after = Pt(5)
    run = paragraph.add_run(text)
    set_run_font(run, size=14 if level == 1 else 13, bold=True)
    return paragraph


def set_cell_borders(cell, color="000000", size="6"):
    tc = cell._tc
    tc_pr = tc.get_or_add_tcPr()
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
        element.set(qn("w:sz"), size)
        element.set(qn("w:space"), "0")
        element.set(qn("w:color"), color)


def shade_cell(cell, fill="EDEDED"):
    tc_pr = cell._tc.get_or_add_tcPr()
    shading = tc_pr.find(qn("w:shd"))
    if shading is None:
        shading = OxmlElement("w:shd")
        tc_pr.append(shading)
    shading.set(qn("w:fill"), fill)


def set_cell(cell, text, bold=False, align=WD_ALIGN_PARAGRAPH.LEFT, size=11.5):
    cell.text = ""
    cell.vertical_alignment = WD_CELL_VERTICAL_ALIGNMENT.CENTER
    paragraph = cell.paragraphs[0]
    paragraph.alignment = align
    paragraph.paragraph_format.space_after = Pt(0)
    paragraph.paragraph_format.line_spacing = 1.0
    run = paragraph.add_run(str(text))
    set_run_font(run, size=size, bold=bold)
    set_cell_borders(cell)


def add_table(doc, headers, rows, widths=None):
    table = doc.add_table(rows=1, cols=len(headers))
    table.alignment = WD_TABLE_ALIGNMENT.CENTER
    table.autofit = False
    for index, header in enumerate(headers):
        set_cell(table.rows[0].cells[index], header, bold=True, align=WD_ALIGN_PARAGRAPH.CENTER)
        shade_cell(table.rows[0].cells[index], "E7E6E6")
        if widths:
            table.rows[0].cells[index].width = Cm(widths[index])
    for row in rows:
        cells = table.add_row().cells
        for index, value in enumerate(row):
            set_cell(cells[index], value, align=WD_ALIGN_PARAGRAPH.LEFT)
            if widths:
                cells[index].width = Cm(widths[index])
    for row in table.rows:
        for cell in row.cells:
            set_cell_borders(cell)
    doc.add_paragraph().paragraph_format.space_after = Pt(0)
    return table


def add_code_block(doc, text):
    paragraph = doc.add_paragraph()
    paragraph.paragraph_format.left_indent = Cm(0.8)
    paragraph.paragraph_format.right_indent = Cm(0.8)
    paragraph.paragraph_format.space_before = Pt(3)
    paragraph.paragraph_format.space_after = Pt(8)
    paragraph.paragraph_format.line_spacing = 1.0
    run = paragraph.add_run(text)
    set_run_font(run, name="Consolas", size=9.5)
    return paragraph


def append_report():
    doc = Document(REPORT)
    section = doc.sections[-1]
    section.top_margin = Cm(2)
    section.bottom_margin = Cm(2)
    section.left_margin = Cm(3)
    section.right_margin = Cm(2)

    doc.add_page_break()
    title = doc.add_paragraph()
    title.alignment = WD_ALIGN_PARAGRAPH.CENTER
    title.paragraph_format.space_after = Pt(12)
    run = title.add_run("PHỤ LỤC B\nTHUẬT TOÁN VÀ LUỒNG NGHIỆP VỤ TÌM KIẾM SẢN PHẨM BẰNG HÌNH ẢNH")
    set_run_font(run, size=15, bold=True)

    add_text(doc, "Phụ lục này trình bày thuật toán tìm kiếm sản phẩm bằng hình ảnh được triển khai trong hệ thống thương mại điện tử thời trang cao cấp AURALIE Haute Couture.", first_line=True)

    add_heading(doc, "B.1. Tên thuật toán", 1)
    add_text(doc, "Tên tiếng Việt: Thuật toán tìm kiếm sản phẩm bằng hình ảnh kết hợp phân loại danh mục động, Image Embedding và độ tương đồng Cosine.", bold=True)
    add_text(doc, "Tên tiếng Anh: Category-Gated Hybrid Visual Product Search Using Image Embedding and Cosine Similarity.", italic=True)
    add_text(doc, "Thuật toán được gọi là Category-Gated Hybrid Visual Search vì kết quả tìm kiếm vector luôn được giới hạn theo danh mục mà hệ thống nhận diện từ ảnh. Gemini là mô hình AI được sử dụng trong một số bước, không phải tên của toàn bộ thuật toán.")

    add_heading(doc, "B.2. Mục tiêu của thuật toán", 1)
    add_text(doc, "Thuật toán cho phép người dùng tải lên một hình ảnh sản phẩm. Hệ thống xác định danh mục của sản phẩm trong ảnh, chuyển ảnh thành vector đặc trưng, so sánh với các vector sản phẩm đã lưu trong cơ sở dữ liệu và trả về các sản phẩm có độ tương đồng cao nhất.")
    add_text(doc, "Nguyên tắc quan trọng là không sử dụng sản phẩm thuộc danh mục khác để thay thế khi không tìm thấy kết quả phù hợp. Nếu ảnh là váy nhưng người dùng chọn danh mục áo vest, hệ thống trả về danh sách rỗng và thông báo bộ lọc không phù hợp.")

    add_heading(doc, "B.3. Các thành phần của thuật toán", 1)
    add_table(doc, ["STT", "Thành phần", "Vai trò trong hệ thống"], [
        ("1", "Gemini Vision", "Phân loại ảnh vào một danh mục đang hoạt động trong CSDL."),
        ("2", "Gemini Embedding 2", "Chuyển ảnh truy vấn thành vector đặc trưng 768 chiều."),
        ("3", "Cosine Similarity", "Đo độ tương đồng giữa vector ảnh truy vấn và vector ảnh sản phẩm."),
        ("4", "Category Gate", "Giới hạn việc truy vấn vector trong đúng danh mục được nhận diện."),
        ("5", "SHA-256 Cache", "Lưu kết quả phân loại và vector theo mã băm ảnh để tăng tính ổn định."),
        ("6", "SQL Server/Qdrant", "Lưu trữ và truy vấn vector của các ảnh sản phẩm."),
        ("7", "Bộ lọc sản phẩm", "Thu hẹp kết quả theo danh mục, giá, màu, size, chất liệu và phom dáng.")
    ], widths=[1, 4.3, 10.2])

    add_heading(doc, "B.4. Luồng nghiệp vụ tìm kiếm bằng hình ảnh", 1)
    add_text(doc, "Luồng tổng quát: Người dùng tải ảnh → Frontend gửi ảnh → Backend kiểm tra ảnh → AI phân loại danh mục → Category Gate kiểm tra phạm vi → Tạo vector → Truy vấn vector → Tính điểm tương đồng → Áp dụng bộ lọc → Xếp hạng → Trả kết quả.", bold=True, first_line=False)
    add_table(doc, ["Bước", "Tên bước", "Nội dung xử lý"], [
        ("1", "Tải ảnh", "Người dùng chọn ảnh sản phẩm từ giao diện."),
        ("2", "Kiểm tra ảnh", "Backend kiểm tra ảnh có đúng định dạng JPEG, PNG hoặc WebP và không vượt quá 2 MB."),
        ("3", "Tạo mã ảnh", "Tạo mã SHA-256 để nhận diện ảnh đã được xử lý trước đó."),
        ("4", "Phân loại danh mục", "Gemini Vision chọn một category_slug trong danh sách danh mục đang hoạt động của CSDL."),
        ("5", "Kiểm tra độ tin cậy", "Nếu confidence thấp hơn 0.65, hệ thống dừng và trả về không tìm thấy sản phẩm."),
        ("6", "Category Gate", "Chỉ cho phép tìm kiếm trong danh mục được nhận diện; nếu bộ lọc người dùng khác danh mục thì trả về rỗng."),
        ("7", "Tạo vector", "Gemini Embedding 2 chuyển ảnh truy vấn thành vector 768 chiều."),
        ("8", "Truy vấn dữ liệu", "Lấy các vector của sản phẩm đang hoạt động và cùng danh mục."),
        ("9", "Tính điểm", "Tính Cosine Similarity giữa vector truy vấn và từng vector sản phẩm."),
        ("10", "Lọc ngưỡng", "Loại sản phẩm có điểm tương đồng nhỏ hơn 0.65."),
        ("11", "Áp dụng bộ lọc", "Lọc theo giá, size, màu, chất liệu, phom dáng và các điều kiện trên giao diện."),
        ("12", "Xếp hạng", "Sắp xếp giảm dần theo điểm tương đồng và loại sản phẩm trùng."),
        ("13", "Trả kết quả", "Trả danh sách sản phẩm phù hợp hoặc thông báo không tìm thấy sản phẩm.")
    ], widths=[1.1, 3.1, 11.3])

    add_heading(doc, "B.5. Công thức tính độ tương đồng", 1)
    add_text(doc, "Gọi Q là vector của ảnh người dùng tải lên và P là vector của ảnh sản phẩm trong CSDL. Độ tương đồng Cosine được tính như sau:", first_line=False)
    formula = doc.add_paragraph()
    formula.alignment = WD_ALIGN_PARAGRAPH.CENTER
    formula.paragraph_format.space_after = Pt(8)
    formula_run = formula.add_run("CosineSimilarity(Q, P) = (Q · P) / (||Q|| × ||P||)")
    set_run_font(formula_run, name="Cambria Math", size=14, bold=True)
    add_text(doc, "Giá trị càng gần 1 thì hai ảnh càng giống nhau. Trong hệ thống, sản phẩm chỉ được giữ lại khi Cosine Similarity lớn hơn hoặc bằng 0.65. Ngưỡng này được cấu hình qua biến VISUAL_SEARCH_MIN_SCORE.")

    add_heading(doc, "B.6. Mã giả thuật toán", 1)
    add_code_block(doc, """Algorithm CategoryGatedVisualProductSearch

Input: imageData, productFilters
Output: danh sách sản phẩm phù hợp

Begin
    Validate imageData
    imageHash ← SHA256(imageData)

    If imageHash exists in cache Then
        categoryResult ← get category from cache
    Else
        categories ← get active categories from database
        categoryResult ← GeminiVisionClassify(imageData, categories)
        save categoryResult to cache
    End If

    If categoryResult.confidence < 0.65 Then
        Return empty result
    End If

    If productFilters.category exists
       And productFilters.category != categoryResult.category Then
        Return empty result
    End If

    queryVector ← GeminiEmbedding(imageData)
    candidates ← get active product embeddings
                  where category = categoryResult.category

    For each candidate in candidates Do
        score ← CosineSimilarity(queryVector, candidate.vector)
        If score >= 0.65 Then
            add candidate to result
        End If
    End For

    Apply productFilters to result
    Remove duplicate products
    Sort result by score descending

    If result is empty Then
        Return "Không tìm thấy sản phẩm phù hợp"
    Else
        Return result
    End If
End""")

    add_heading(doc, "B.7. Các bảng dữ liệu liên quan", 1)
    add_table(doc, ["Bảng", "Dữ liệu sử dụng"], [
        ("categories", "Danh sách danh mục, slug và trạng thái hoạt động để phân loại và kiểm soát phạm vi tìm kiếm."),
        ("products", "Thông tin sản phẩm, trạng thái bán và khóa liên kết danh mục."),
        ("product_images", "Các ảnh gốc của sản phẩm và ảnh đại diện dùng để lập chỉ mục."),
        ("ai_image_embeddings", "Vector ảnh, product_id, product_image_id, image_hash, model và trạng thái lập chỉ mục."),
        ("product_variants", "Thông tin size, màu, giá và tồn kho được dùng khi áp dụng bộ lọc kết quả.")
    ], widths=[4.2, 11.3])

    add_heading(doc, "B.8. Các trường hợp xử lý đặc biệt", 1)
    add_table(doc, ["Trường hợp", "Kết quả xử lý"], [
        ("Ảnh không hợp lệ hoặc vượt quá 2 MB", "Backend từ chối yêu cầu và yêu cầu người dùng tải ảnh khác."),
        ("Không xác định được danh mục", "Trả về danh sách rỗng, không lấy sản phẩm thay thế."),
        ("Độ tin cậy phân loại thấp", "Trả về trạng thái CATEGORY_LOW_CONFIDENCE."),
        ("Danh mục bộ lọc khác danh mục ảnh", "Trả về CATEGORY_FILTER_MISMATCH và danh sách rỗng."),
        ("Vector có điểm thấp hơn 0.65", "Loại khỏi kết quả tìm kiếm."),
        ("Bộ lọc giá hoặc size loại hết kết quả", "Trả về VECTOR_NO_FILTER_MATCH và thông báo không tìm thấy."),
        ("Cùng một ảnh được gửi nhiều lần", "Sử dụng cache theo SHA-256 để giảm thời gian và chi phí gọi AI.")
    ], widths=[6.2, 9.3])

    add_heading(doc, "B.9. Độ phức tạp và khả năng mở rộng", 1)
    add_text(doc, "Với kho vector SQL, nếu có N ảnh sản phẩm và mỗi vector có d = 768 chiều, bước tính Cosine Similarity có độ phức tạp xấp xỉ O(N × d). Category Gate làm giảm N trước khi tính điểm, từ đó hạn chế việc so sánh với các sản phẩm không cùng loại. Bước sắp xếp k kết quả có độ phức tạp O(k log k). Khi triển khai Qdrant, hệ thống có thể sử dụng truy vấn tìm kiếm vector gần đúng để mở rộng quy mô dữ liệu.")

    add_heading(doc, "B.10. Kết luận nghiệp vụ", 1)
    add_text(doc, "Thuật toán bảo đảm kết quả tìm kiếm hình ảnh được kiểm soát theo ba lớp: đúng định dạng ảnh, đúng danh mục sản phẩm và đạt ngưỡng tương đồng vector. Cách tiếp cận này giúp hạn chế tình trạng ảnh không có trong CSDL nhưng hệ thống vẫn trả về một sản phẩm khác loại, đồng thời vẫn cho phép kết hợp với các bộ lọc sản phẩm hiện có trên giao diện.")

    doc.save(REPORT)


if __name__ == "__main__":
    append_report()
    print(REPORT)
