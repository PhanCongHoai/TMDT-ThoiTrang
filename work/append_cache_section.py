from docx import Document
from docx.enum.text import WD_ALIGN_PARAGRAPH
from docx.oxml import OxmlElement
from docx.oxml.ns import qn
from docx.shared import Pt, Cm


REPORT = r"DOC/Bao_Cao_Kiem_Thu_Toan_Bo_Chuc_Nang_AURALIE.docx"


def font(run, size=13, bold=False, name="Times New Roman"):
    run.font.name = name
    run._element.get_or_add_rPr().rFonts.set(qn("w:eastAsia"), name)
    run.font.size = Pt(size)
    run.bold = bold


def paragraph(doc, text, bold=False, indent=True):
    p = doc.add_paragraph()
    p.alignment = WD_ALIGN_PARAGRAPH.JUSTIFY
    p.paragraph_format.line_spacing = 1.15
    p.paragraph_format.space_after = Pt(6)
    if indent:
        p.paragraph_format.first_line_indent = Cm(1)
    r = p.add_run(text)
    font(r, bold=bold)
    return p


def heading(doc, text):
    p = doc.add_paragraph()
    p.paragraph_format.keep_with_next = True
    p.paragraph_format.space_before = Pt(8)
    p.paragraph_format.space_after = Pt(5)
    r = p.add_run(text)
    font(r, size=14, bold=True)
    return p


def cell_border(cell):
    tc_pr = cell._tc.get_or_add_tcPr()
    borders = tc_pr.first_child_found_in("w:tcBorders")
    if borders is None:
        borders = OxmlElement("w:tcBorders")
        tc_pr.append(borders)
    for edge in ("top", "left", "bottom", "right", "insideH", "insideV"):
        tag = "w:" + edge
        el = borders.find(qn(tag))
        if el is None:
            el = OxmlElement(tag)
            borders.append(el)
        el.set(qn("w:val"), "single")
        el.set(qn("w:sz"), "6")
        el.set(qn("w:space"), "0")
        el.set(qn("w:color"), "000000")


def set_cell(cell, text, bold=False, center=False):
    cell.text = ""
    p = cell.paragraphs[0]
    p.alignment = WD_ALIGN_PARAGRAPH.CENTER if center else WD_ALIGN_PARAGRAPH.LEFT
    p.paragraph_format.space_after = Pt(0)
    r = p.add_run(text)
    font(r, size=11.5, bold=bold)
    cell_border(cell)


def add_table(doc, headers, rows):
    table = doc.add_table(rows=1, cols=len(headers))
    table.autofit = False
    for index, value in enumerate(headers):
        set_cell(table.rows[0].cells[index], value, bold=True, center=True)
    for row in rows:
        cells = table.add_row().cells
        for index, value in enumerate(row):
            set_cell(cells[index], value)
    for row in table.rows:
        for cell in row.cells:
            cell_border(cell)
    doc.add_paragraph().paragraph_format.space_after = Pt(0)


def main():
    doc = Document(REPORT)
    heading(doc, "B.11. Cơ chế SHA-256 và Cache trong tìm kiếm hình ảnh")
    paragraph(doc, "SHA-256 chỉ tạo mã định danh cho ảnh, không tự lưu kết quả phân tích. Hệ thống sử dụng mã SHA-256 làm khóa cache để xác định ảnh đã được xử lý trước đó.")
    add_table(doc, ["Giai đoạn", "Cách hệ thống xử lý"], [
        ("Lần đầu tìm kiếm", "Gọi Gemini để phân loại danh mục ảnh; gọi Gemini Embedding 2 để tạo vector 768 chiều; sau đó lưu kết quả phân loại và vector vào cache theo mã SHA-256."),
        ("Lần sau dùng cùng ảnh", "Tạo lại mã SHA-256, tìm thấy dữ liệu tương ứng trong cache và sử dụng lại danh mục cùng vector đã lưu; không cần gọi lại API AI."),
        ("Sau khi lấy cache", "Backend vẫn truy vấn CSDL để áp dụng các bộ lọc hiện tại và lấy danh sách sản phẩm mới nhất."),
        ("Khi cache hết hạn", "Hệ thống gọi lại API AI để phân tích và tạo vector mới. Cache hiện tại được lưu tạm trong bộ nhớ Backend khoảng 15 phút.")
    ])
    paragraph(doc, "Nhờ cơ chế này, hệ thống giảm số lần gọi API Gemini, rút ngắn thời gian phản hồi, giảm chi phí xử lý và giữ kết quả ổn định hơn khi người dùng tìm kiếm nhiều lần bằng cùng một ảnh.")
    paragraph(doc, "Luồng tóm tắt: Ảnh → SHA-256 → Kiểm tra cache → Nếu chưa có thì gọi Gemini và tạo vector → Lưu cache → Truy vấn CSDL và áp dụng bộ lọc.", bold=True, indent=False)
    doc.save(REPORT)


if __name__ == "__main__":
    main()
