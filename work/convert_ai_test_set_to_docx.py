from pathlib import Path
import re
import sys

from docx import Document
from docx.enum.section import WD_ORIENT
from docx.enum.table import WD_CELL_VERTICAL_ALIGNMENT
from docx.enum.text import WD_ALIGN_PARAGRAPH
from docx.oxml import OxmlElement
from docx.oxml.ns import qn
from docx.shared import Inches, Pt, RGBColor


ROOT = Path(__file__).resolve().parents[1]
SOURCE = Path(sys.argv[1]).resolve() if len(sys.argv) > 1 else ROOT / "docs" / "AI_CONSULTATION_TEST_SET.md"
OUTPUT = Path(sys.argv[2]).resolve() if len(sys.argv) > 2 else ROOT / "docs" / "AI_CONSULTATION_TEST_SET.docx"


def set_cell_shading(cell, fill):
    tc_pr = cell._tc.get_or_add_tcPr()
    shd = tc_pr.find(qn("w:shd"))
    if shd is None:
        shd = OxmlElement("w:shd")
        tc_pr.append(shd)
    shd.set(qn("w:fill"), fill)


def set_cell_borders(cell, color="D9E2F3", size="4"):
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


def set_repeat_table_header(row):
    tr_pr = row._tr.get_or_add_trPr()
    tbl_header = OxmlElement("w:tblHeader")
    tbl_header.set(qn("w:val"), "true")
    tr_pr.append(tbl_header)


def set_row_cant_split(row):
    tr_pr = row._tr.get_or_add_trPr()
    cant_split = OxmlElement("w:cantSplit")
    tr_pr.append(cant_split)


def add_inline(paragraph, text, font_size=None, color=None):
    text = re.sub(r"\[([^]]+)\]\([^)]*\)", r"\1", text)
    pattern = re.compile(r"(\*\*.*?\*\*|`.*?`)")
    parts = pattern.split(text)
    for part in parts:
        if not part:
            continue
        run = paragraph.add_run(part[2:-2] if part.startswith("**") and part.endswith("**") else part.strip("`") if part.startswith("`") and part.endswith("`") else part)
        if part.startswith("**"):
            run.bold = True
        if part.startswith("`"):
            run.font.name = "Consolas"
            run.font.color.rgb = RGBColor(80, 80, 80)
        if font_size:
            run.font.size = Pt(font_size)
        if color:
            run.font.color.rgb = RGBColor(*color)


def style_paragraph(paragraph, size=10, space_after=4):
    paragraph.paragraph_format.space_after = Pt(space_after)
    paragraph.paragraph_format.line_spacing = 1.05
    for run in paragraph.runs:
        run.font.name = "Aptos"
        run.font.size = Pt(size)


def is_separator_row(cells):
    return bool(cells) and all(re.fullmatch(r":?-+:?", cell.strip()) for cell in cells)


def split_table_row(line):
    value = line.strip()
    if value.startswith("|"):
        value = value[1:]
    if value.endswith("|"):
        value = value[:-1]
    return [cell.strip() for cell in value.split("|")]


def add_table(document, rows):
    rows = [row for row in rows if not is_separator_row(row)]
    if not rows:
        return
    column_count = max(len(row) for row in rows)
    table = document.add_table(rows=len(rows), cols=column_count)
    table.autofit = False
    table.style = "Table Grid"

    if column_count == 4:
        widths = [0.48, 3.55, 1.55, 5.15]
    elif column_count == 2:
        widths = [2.05, 8.68]
    elif column_count == 5:
        widths = [0.48, 0.78, 2.45, 4.55, 2.47]
    else:
        widths = [10.73 / column_count] * column_count

    for row_index, values in enumerate(rows):
        row = table.rows[row_index]
        set_row_cant_split(row)
        if row_index == 0:
            set_repeat_table_header(row)
        for col_index in range(column_count):
            cell = row.cells[col_index]
            cell.width = Inches(widths[col_index])
            cell.vertical_alignment = WD_CELL_VERTICAL_ALIGNMENT.TOP
            set_cell_borders(cell)
            if row_index == 0:
                set_cell_shading(cell, "1F4E78")
            elif row_index % 2 == 0:
                set_cell_shading(cell, "F5F9FC")
            cell.text = ""
            paragraph = cell.paragraphs[0]
            paragraph.paragraph_format.space_after = Pt(0)
            paragraph.paragraph_format.line_spacing = 1.0
            content = values[col_index] if col_index < len(values) else ""
            add_inline(paragraph, content, font_size=8.2, color=(255, 255, 255) if row_index == 0 else None)
            for run in paragraph.runs:
                run.font.name = "Aptos"
                run.font.size = Pt(8.2)
                if row_index == 0:
                    run.bold = True
                    run.font.color.rgb = RGBColor(255, 255, 255)
    document.add_paragraph().paragraph_format.space_after = Pt(1)


def add_code_block(document, lines):
    paragraph = document.add_paragraph()
    paragraph.paragraph_format.left_indent = Inches(0.2)
    paragraph.paragraph_format.right_indent = Inches(0.2)
    paragraph.paragraph_format.space_after = Pt(6)
    paragraph.paragraph_format.line_spacing = 1.0
    for index, line in enumerate(lines):
        run = paragraph.add_run(line)
        run.font.name = "Consolas"
        run.font.size = Pt(8.5)
        run.font.color.rgb = RGBColor(55, 55, 55)
        if index < len(lines) - 1:
            run.add_break()
    p_pr = paragraph._p.get_or_add_pPr()
    shd = OxmlElement("w:shd")
    shd.set(qn("w:fill"), "F2F2F2")
    p_pr.append(shd)


def add_footer(section):
    footer = section.footer.paragraphs[0]
    footer.alignment = WD_ALIGN_PARAGRAPH.CENTER
    run = footer.add_run("AURALIÈ AI Concierge — Bộ kiểm thử độ chính xác tư vấn AI")
    run.font.name = "Aptos"
    run.font.size = Pt(8)
    run.font.color.rgb = RGBColor(100, 100, 100)


def build_document():
    source_lines = SOURCE.read_text(encoding="utf-8").splitlines()
    document = Document()
    section = document.sections[0]
    section.orientation = WD_ORIENT.LANDSCAPE
    section.page_width, section.page_height = section.page_height, section.page_width
    section.top_margin = Inches(0.45)
    section.bottom_margin = Inches(0.45)
    section.left_margin = Inches(0.45)
    section.right_margin = Inches(0.45)
    add_footer(section)

    normal = document.styles["Normal"]
    normal.font.name = "Aptos"
    normal.font.size = Pt(10)

    index = 0
    in_code = False
    code_lines = []
    while index < len(source_lines):
        line = source_lines[index]
        stripped = line.strip()

        if stripped.startswith("```"):
            if in_code:
                add_code_block(document, code_lines)
                code_lines = []
                in_code = False
            else:
                in_code = True
            index += 1
            continue
        if in_code:
            code_lines.append(line)
            index += 1
            continue

        if stripped.startswith("|"):
            table_rows = []
            while index < len(source_lines) and source_lines[index].strip().startswith("|"):
                table_rows.append(split_table_row(source_lines[index]))
                index += 1
            add_table(document, table_rows)
            continue

        if stripped.startswith("# "):
            paragraph = document.add_paragraph()
            paragraph.alignment = WD_ALIGN_PARAGRAPH.CENTER
            paragraph.paragraph_format.space_after = Pt(12)
            add_inline(paragraph, stripped[2:], font_size=20)
            for run in paragraph.runs:
                run.bold = True
                run.font.name = "Aptos Display"
                run.font.size = Pt(20)
                run.font.color.rgb = RGBColor(31, 78, 121)
            index += 1
            continue

        if stripped.startswith("## "):
            paragraph = document.add_paragraph(style="Heading 1")
            paragraph.paragraph_format.space_before = Pt(10)
            paragraph.paragraph_format.space_after = Pt(5)
            add_inline(paragraph, stripped[3:], font_size=15)
            for run in paragraph.runs:
                run.font.name = "Aptos Display"
                run.font.size = Pt(15)
                run.font.color.rgb = RGBColor(31, 78, 121)
            index += 1
            continue

        if stripped.startswith("### "):
            paragraph = document.add_paragraph(style="Heading 2")
            paragraph.paragraph_format.space_before = Pt(8)
            paragraph.paragraph_format.space_after = Pt(4)
            paragraph.paragraph_format.keep_with_next = True
            add_inline(paragraph, stripped[4:], font_size=11.5)
            for run in paragraph.runs:
                run.font.name = "Aptos Display"
                run.font.size = Pt(11.5)
                run.font.color.rgb = RGBColor(47, 84, 150)
            index += 1
            continue

        if stripped.startswith("- "):
            paragraph = document.add_paragraph(style="List Bullet")
            add_inline(paragraph, stripped[2:], font_size=10)
            style_paragraph(paragraph, size=10, space_after=2)
            index += 1
            continue

        if stripped:
            paragraph = document.add_paragraph()
            add_inline(paragraph, stripped, font_size=10)
            style_paragraph(paragraph, size=10, space_after=5)
        index += 1

    document.core_properties.title = "Bộ câu hỏi kiểm thử độ chính xác AI Concierge AURALIÈ"
    document.core_properties.subject = "AI consultation accuracy test set"
    document.core_properties.author = "AURALIÈ"
    document.save(OUTPUT)


if __name__ == "__main__":
    build_document()
    print(OUTPUT)
