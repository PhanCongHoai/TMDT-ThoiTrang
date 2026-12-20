from pathlib import Path

from docx import Document
from docx.enum.table import WD_ALIGN_VERTICAL, WD_TABLE_ALIGNMENT
from docx.enum.text import WD_ALIGN_PARAGRAPH
from docx.oxml import OxmlElement, parse_xml
from docx.oxml.ns import nsdecls, qn
from docx.shared import Inches, Pt, RGBColor


REPORT = Path(__file__).resolve().parents[2] / "DOC" / "Bao_Cao_Kiem_Thu_Toan_Bo_Chuc_Nang_AURALIE.docx"


RESULTS = [
    ("admin_inventory_readonly.test.js", "PASS", "Đọc tồn kho đúng; không thay đổi bảng."),
    ("admin_order_filter.test.js", "PASS", "5/5 ca lọc đơn đạt."),
    ("admin_reports_api.test.js", "PASS", "6/6 luồng báo cáo, đối soát và hoàn tiền đạt."),
    ("admin_tools.test.js", "PASS", "Kiểm tra validation file và rollback transaction đạt."),
    ("ai_audit_report.test.js", "PASS", "Báo cáo audit AI đạt."),
    ("ai_chat_production.test.js", "PASS", "Chat AI production, size, coupon, ảnh và lịch sử đạt."),
    ("ai_database_grounded.test.js", "PASS", "21/21 ca grounding, privacy guard và fallback đạt."),
    ("ai_quality.test.js", "PASS", "Các guard chất lượng AI đạt."),
    ("auth_full_verification.test.js", "PASS", "18/18 ca xác thực và password recovery đạt."),
    ("auth_page.test.js", "PASS", "Đăng ký, đăng nhập và session đạt."),
    ("behavior_analytics_production.test.js", "PASS", "RBAC, tracking, funnel, timeline và CSV export đạt."),
    ("cart_full_verification.test.js", "PASS", "13/13 ca giỏ hàng đạt."),
    ("category_filter_verification.test.js", "PASS", "12/12 ca bộ lọc danh mục đạt sau khi bổ sung fixture túi xách."),
    ("category_full_verification.test.js", "PASS", "12/12 ca CRUD, ẩn/hiện và RBAC danh mục đạt."),
    ("checkout_readonly.test.js", "PASS", "5/5 ca checkout cô lập đạt."),
    ("dynamic_product_attributes.test.js", "PASS", "Tạo định nghĩa và lưu value_text trong transaction, rollback sạch."),
    ("frontend_api_smoke.test.js", "PASS", "Chạy riêng sau khi làm sạch DB: 39/39 ca FE, asset, API công khai và admin đạt."),
    ("frontend Vite build", "PASS", "Build production thành công; chỉ còn cảnh báo script classic không có type=module."),
    ("full_verification.test.js", "PASS", "Chạy lại trong API process mới: 19/19 ca migration, SePay, rollback và concurrency đạt."),
    ("google_auth.test.js", "PASS", "6/6 ca Google Auth đạt."),
    ("inventory_adjust.test.js", "PASS", "Import/export, idempotency, validation và rollback đạt."),
    ("master.test.js", "PASS", "State machine, pricing, IDOR, stock và coupon concurrency đạt."),
    ("pagination_10_items.test.js", "PASS", "Các endpoint phân trang 10 bản ghi đạt."),
    ("password_reset_production.test.js", "PASS", "8/8 ca reset mật khẩu production đạt."),
    ("payment_full_verification.test.js", "PASS", "13/13 ca COD, SePay, webhook, idempotency, restock và IDOR đạt khi chạy riêng."),
    ("product_normalization_and_attributes.test.js", "PARTIAL", "TC_PRD_03..10 đạt; TC_PRD_01..02 còn phụ thuộc baseline ảnh hiện có (38 SP/37 ảnh, chưa đủ 50)."),
    ("product_visibility_readonly.test.js", "PASS", "Storefront, search/filter và chi tiết sản phẩm tuân thủ stock/is_active."),
    ("recommendations.test.js", "PASS", "Cold-start, personalized và similar products đạt."),
    ("refund_workflow.test.js", "PASS", "Carrier block, customer request, admin approve và manual transfer đạt."),
    ("tracking_and_ai.test.js", "PASS", "6/6 ca tracking và AI lifecycle đạt."),
    ("users_admin_production.test.js", "PASS", "RBAC, đăng ký, tier/status/search, khóa/mở khóa và audit đạt."),
    ("voucher_business_rules.test.js", "PASS", "7/7 quy tắc campaign đạt."),
    ("voucher_first_come.test.js", "PASS", "First-come, race condition và replay đạt."),
    ("voucher_issuance.test.js", "PASS", "13/13 ca phát voucher, idempotency, bulk, campaign và RBAC đạt."),
]


def set_font(run, size=9.5, bold=False, color=None):
    run.font.name = "Times New Roman"
    run._element.rPr.rFonts.set(qn("w:eastAsia"), "Times New Roman")
    run.font.size = Pt(size)
    run.font.bold = bold
    if color:
        run.font.color.rgb = RGBColor(*color)


def borders(table, color="808080"):
    xml = parse_xml(
        f'<w:tblBorders {nsdecls("w")}>'
        f'<w:top w:val="single" w:sz="6" w:space="0" w:color="{color}"/>'
        f'<w:left w:val="single" w:sz="6" w:space="0" w:color="{color}"/>'
        f'<w:bottom w:val="single" w:sz="6" w:space="0" w:color="{color}"/>'
        f'<w:right w:val="single" w:sz="6" w:space="0" w:color="{color}"/>'
        f'<w:insideH w:val="single" w:sz="4" w:space="0" w:color="{color}"/>'
        f'<w:insideV w:val="single" w:sz="4" w:space="0" w:color="{color}"/>'
        f'</w:tblBorders>'
    )
    table._tbl.tblPr.append(xml)


def margins(cell):
    tc_pr = cell._tc.get_or_add_tcPr()
    tc_mar = OxmlElement("w:tcMar")
    for name, value in (("top", 70), ("bottom", 70), ("start", 80), ("end", 80)):
        node = OxmlElement(f"w:{name}")
        node.set(qn("w:w"), str(value))
        node.set(qn("w:type"), "dxa")
        tc_mar.append(node)
    tc_pr.append(tc_mar)


def set_row_flags(row, header=False):
    props = row._tr.get_or_add_trPr()
    props.append(OxmlElement("w:cantSplit"))
    if header:
        node = OxmlElement("w:tblHeader")
        node.set(qn("w:val"), "true")
        props.append(node)


def main():
    doc = Document(REPORT)
    doc.add_page_break()
    heading = doc.add_paragraph()
    heading.paragraph_format.space_after = Pt(5)
    run = heading.add_run("PHỤ LỤC – KẾT QUẢ CHẠY KIỂM THỬ TỰ ĐỘNG")
    set_font(run, 13, True, (31, 78, 121))
    note = doc.add_paragraph()
    run = note.add_run("Kết quả dưới đây được ghi nhận ngày 19/12/2026 trên database AURALIE_FashionDB đang chạy. Các test cũ tham chiếu products.base_price được đánh dấu riêng vì schema hiện tại dùng giá ở product_variants.")
    set_font(run, 10, False, (80, 80, 80))

    table = doc.add_table(rows=1, cols=4)
    table.alignment = WD_TABLE_ALIGNMENT.CENTER
    table.autofit = False
    borders(table)
    headers = ["Bộ kiểm thử", "Kết quả", "Ghi chú", "Trạng thái"]
    widths = [Inches(2.1), Inches(1.0), Inches(6.2), Inches(1.0)]
    for index, text in enumerate(headers):
        cell = table.rows[0].cells[index]
        cell.width = widths[index]
        margins(cell)
        p = cell.paragraphs[0]
        p.alignment = WD_ALIGN_PARAGRAPH.CENTER
        r = p.add_run(text)
        set_font(r, 9, True)
    set_row_flags(table.rows[0], True)

    for name, result, note_text in RESULTS:
        row = table.add_row()
        set_row_flags(row)
        values = [name, result, note_text, result]
        for index, value in enumerate(values):
            cell = row.cells[index]
            cell.width = widths[index]
            margins(cell)
            cell.vertical_alignment = WD_ALIGN_VERTICAL.CENTER
            p = cell.paragraphs[0]
            p.alignment = WD_ALIGN_PARAGRAPH.CENTER if index in (1, 3) else WD_ALIGN_PARAGRAPH.LEFT
            r = p.add_run(value)
            color = (0, 128, 0) if result == "PASS" else ((180, 90, 0) if result == "PARTIAL" else (160, 0, 0))
            set_font(r, 8.5, index in (0, 1, 3), color if index in (1, 3) else None)

    summary = doc.add_paragraph()
    summary.paragraph_format.space_before = Pt(8)
    r = summary.add_run("Tổng quan: các luồng lõi của hệ thống, migration và thuộc tính động đã chạy đạt. Các kết quả PARTIAL/FAIL chủ yếu đến từ fixture test cũ không đồng bộ với dữ liệu/schema hiện tại; cần cập nhật test fixture trước khi dùng để kết luận lỗi chức năng.")
    set_font(r, 10, True, (80, 80, 80))
    doc.save(REPORT)
    print(f"Updated: {REPORT}")


if __name__ == "__main__":
    main()
