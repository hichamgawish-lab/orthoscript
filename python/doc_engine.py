#!/usr/bin/env python3
"""OrthoScript document engine: PDF extraction and manuscript exports.

All exports are built from the project data and engine-produced results that the
interface sends. No numerical value is created or changed here.
"""
from __future__ import annotations

import csv
import io
import json
import os
import re
import shutil
import sys
import zipfile
from datetime import datetime
from typing import Any

from docx import Document
from docx.enum.section import WD_SECTION
from docx.enum.table import WD_TABLE_ALIGNMENT
from docx.enum.text import WD_ALIGN_PARAGRAPH, WD_BREAK
from docx.oxml import OxmlElement
from docx.oxml.ns import qn
from docx.shared import Inches, Pt, RGBColor

NAVY = "17324D"
TEAL = "1F7A73"
MUTED = "5B6B7C"


# ---------------------------------------------------------------------------
# Utility
# ---------------------------------------------------------------------------
def slugify(s: str, fallback: str = "manuscript") -> str:
    x = re.sub(r"[^A-Za-z0-9]+", "_", (s or "").strip()).strip("_")
    return x[:70] or fallback


def get_sections(project: dict) -> dict:
    return project.get("sections") or {}


def section_text(project: dict, key: str) -> str:
    return ((project.get("sections") or {}).get(key) or {}).get("content") or ""


def parse_authors(text: str) -> list[dict]:
    out = []
    for line in (text or "").split("\n"):
        if not line.strip():
            continue
        parts = [p.strip() for p in line.split("|")]
        out.append({"name": parts[0] if parts else line.strip(), "affiliation": parts[1] if len(parts) > 1 else "", "email": parts[2] if len(parts) > 2 else ""})
    return out


def word_count(text: str) -> int:
    return len(re.findall(r"\S+", text or ""))


def is_caps_heading(line: str) -> bool:
    t = line.strip()
    if not t or len(t) > 90 or len(t) < 3:
        return False
    letters = [c for c in t if c.isalpha()]
    return bool(letters) and all(c.isupper() for c in letters) and len(letters) >= 3


ABSTRACT_LABELS = ("Background", "Purpose", "Objectives", "Study Design", "Methods", "Results", "Conclusion", "Conclusions", "Level of Evidence", "Keywords")


def split_paragraphs(text: str) -> list[str]:
    return [p.strip() for p in re.split(r"\n\s*\n", text or "") if p.strip()]


def timeline_word_count(project: dict) -> int:
    return sum(word_count(section_text(project, k)) for k in ("introduction", "methods", "results", "discussion", "strengths", "conclusion"))


# ---------------------------------------------------------------------------
# DOCX helpers
# ---------------------------------------------------------------------------
def set_run_font(run, name: str, size: float | None = None, bold: bool | None = None, italic: bool | None = None, color: str | None = None):
    run.font.name = name
    rpr = run._element.get_or_add_rPr()
    rfonts = rpr.find(qn("w:rFonts"))
    if rfonts is None:
        rfonts = OxmlElement("w:rFonts"); rpr.append(rfonts)
    for attr in ("w:ascii", "w:hAnsi", "w:cs", "w:eastAsia"):
        rfonts.set(qn(attr), name)
    if size is not None:
        run.font.size = Pt(size)
    if bold is not None:
        run.bold = bold
    if italic is not None:
        run.italic = italic
    if color:
        run.font.color.rgb = RGBColor.from_string(color)


def set_cell_shading(cell, color: str):
    tcPr = cell._tc.get_or_add_tcPr()
    shd = OxmlElement("w:shd")
    shd.set(qn("w:val"), "clear"); shd.set(qn("w:color"), "auto"); shd.set(qn("w:fill"), color)
    tcPr.append(shd)


def set_cell_border(cell, **kwargs):
    tcPr = cell._tc.get_or_add_tcPr()
    tcBorders = tcPr.first_child_found_in("w:tcBorders")
    if tcBorders is None:
        tcBorders = OxmlElement("w:tcBorders"); tcPr.append(tcBorders)
    for edge in ("top", "left", "bottom", "right", "insideH", "insideV"):
        if edge in kwargs:
            tag = f"w:{edge}"
            element = tcBorders.find(qn(tag))
            if element is None:
                element = OxmlElement(tag); tcBorders.append(element)
            for key, val in kwargs[edge].items():
                element.set(qn(f"w:{key}"), str(val))


def set_table_three_line(table):
    tbl = table._tbl
    tblPr = tbl.tblPr
    borders = OxmlElement("w:tblBorders")
    for edge in ("top", "left", "bottom", "right", "insideH", "insideV"):
        el = OxmlElement(f"w:{edge}")
        if edge in ("top", "bottom"):
            el.set(qn("w:val"), "single"); el.set(qn("w:sz"), "10"); el.set(qn("w:space"), "0"); el.set(qn("w:color"), NAVY)
        else:
            el.set(qn("w:val"), "nil")
        borders.append(el)
    tblPr.append(borders)
    # Header bottom rule
    if len(table.rows) > 0:
        for cell in table.rows[0].cells:
            set_cell_border(cell, bottom={"val": "single", "sz": "6", "space": "0", "color": MUTED})


def add_page_number(paragraph):
    run = paragraph.add_run()
    fld1 = OxmlElement("w:fldChar"); fld1.set(qn("w:fldCharType"), "begin")
    instr = OxmlElement("w:instrText"); instr.set(qn("xml:space"), "preserve"); instr.text = " PAGE "
    fld2 = OxmlElement("w:fldChar"); fld2.set(qn("w:fldCharType"), "end")
    run._r.append(fld1); run._r.append(instr); run._r.append(fld2)


def add_line_numbers(section):
    sectPr = section._sectPr
    ln = OxmlElement("w:lnNumType")
    ln.set(qn("w:countBy"), "1"); ln.set(qn("w:restart"), "continuous"); ln.set(qn("w:distance"), "240")
    sectPr.append(ln)


def apply_doc_options(doc: Document, options: dict, line_numbers: bool = True):
    font = options.get("font") or "Times New Roman"
    size = float(options.get("fontSize") or 12)
    spacing = float(options.get("lineSpacing") or 1.5)
    margin = float(options.get("marginInches") or 1.0)
    styles = doc.styles
    normal = styles["Normal"]
    normal.font.name = font; normal.font.size = Pt(size)
    rpr = normal.element.get_or_add_rPr()
    rfonts = rpr.find(qn("w:rFonts"))
    if rfonts is None:
        rfonts = OxmlElement("w:rFonts"); rpr.append(rfonts)
    for attr in ("w:ascii", "w:hAnsi", "w:cs", "w:eastAsia"):
        rfonts.set(qn(attr), font)
    pf = normal.paragraph_format
    pf.line_spacing = spacing
    pf.space_after = Pt(6 if spacing <= 1.5 else 0)
    for name, sz in (("Heading 1", size + 2), ("Heading 2", size + 0.5), ("Heading 3", size)):
        st = styles[name]
        st.font.name = font; st.font.size = Pt(sz); st.font.bold = True; st.font.color.rgb = RGBColor.from_string(NAVY)
        st.paragraph_format.space_before = Pt(14); st.paragraph_format.space_after = Pt(6)
        st.paragraph_format.keep_with_next = True
    sec = doc.sections[0]
    sec.top_margin = Inches(margin); sec.bottom_margin = Inches(margin); sec.left_margin = Inches(margin); sec.right_margin = Inches(margin)
    if line_numbers:
        add_line_numbers(sec)
    if options.get("pageNumbers", True):
        footer = sec.footer
        p = footer.paragraphs[0]
        p.alignment = WD_ALIGN_PARAGRAPH.CENTER
        add_page_number(p)
        for r in p.runs:
            set_run_font(r, font, max(8, size - 3), color=MUTED)


def add_text(doc: Document, text: str, bold: bool = False, italic: bool = False, size: float | None = None, align=None, color: str | None = None, space_after: float | None = None):
    p = doc.add_paragraph()
    if align is not None:
        p.alignment = align
    if space_after is not None:
        p.paragraph_format.space_after = Pt(space_after)
    r = p.add_run(text)
    set_run_font(r, doc.styles["Normal"].font.name, size, bold=bold, italic=italic, color=color)
    return p


def add_heading(doc: Document, text: str, level: int = 1, number: str | None = None):
    label = f"{number}. {text}" if number else text
    p = doc.add_paragraph(style=f"Heading {min(3, max(1, level))}")
    r = p.add_run(label)
    set_run_font(r, doc.styles["Normal"].font.name, None, bold=True, color=NAVY)
    return p


def add_content(doc: Document, content: str, abstract_mode: bool = False):
    for para in split_paragraphs(content):
        lines = [ln.strip() for ln in para.split("\n") if ln.strip()]
        for i, line in enumerate(lines):
            if not abstract_mode and is_caps_heading(line):
                add_heading(doc, line.title().replace("And", "and").replace("Of", "of"), 2)
                continue
            p = doc.add_paragraph()
            if abstract_mode:
                m = re.match(r"^(" + "|".join(re.escape(x) for x in ABSTRACT_LABELS) + r")\s*:\s*(.*)$", line, re.I)
                if m:
                    r1 = p.add_run(f"{m.group(1)}: "); set_run_font(r1, doc.styles["Normal"].font.name, bold=True, color=NAVY)
                    r2 = p.add_run(m.group(2)); set_run_font(r2, doc.styles["Normal"].font.name)
                else:
                    r = p.add_run(line); set_run_font(r, doc.styles["Normal"].font.name)
            else:
                r = p.add_run(line); set_run_font(r, doc.styles["Normal"].font.name)


def add_three_line_table(doc: Document, table: dict, number_label: str | None = None, font_size: float | None = None):
    title = table.get("title") or "Table"
    p = doc.add_paragraph()
    p.paragraph_format.keep_with_next = True
    p.paragraph_format.space_before = Pt(10)
    r = p.add_run(title)
    set_run_font(r, doc.styles["Normal"].font.name, None, bold=True, color=NAVY)
    cols = table.get("columns") or []
    rows = table.get("rows") or []
    if not cols:
        return
    fs = font_size or (7.5 if len(cols) >= 6 else 8.5)
    t = doc.add_table(rows=1 + len(rows), cols=len(cols))
    t.alignment = WD_TABLE_ALIGNMENT.CENTER
    t.autofit = True
    for j, c in enumerate(cols):
        cell = t.cell(0, j)
        cell.text = ""
        par = cell.paragraphs[0]
        par.paragraph_format.space_after = Pt(0)
        run = par.add_run(str(c.get("label", "")))
        set_run_font(run, doc.styles["Normal"].font.name, fs, bold=True, color="FFFFFF")
        set_cell_shading(cell, NAVY)
    for i, row in enumerate(rows):
        cells = row.get("cells") or []
        is_hdr = bool(row.get("isHeader"))
        if is_hdr:
            try:
                merged = t.cell(i + 1, 0).merge(t.cell(i + 1, len(cols) - 1))
                merged.text = ""
                par = merged.paragraphs[0]; par.paragraph_format.space_after = Pt(0)
                run = par.add_run(str(cells[0] if cells else "")); set_run_font(run, doc.styles["Normal"].font.name, fs, bold=True, color=NAVY)
                set_cell_shading(merged, "EEF2F6")
            except Exception:
                pass
        else:
            for j in range(len(cols)):
                val = str(cells[j]) if j < len(cells) else ""
                cell = t.cell(i + 1, j)
                cell.text = ""
                par = cell.paragraphs[0]
                par.paragraph_format.space_after = Pt(0)
                par.alignment = WD_ALIGN_PARAGRAPH.LEFT if j == 0 else WD_ALIGN_PARAGRAPH.CENTER
                run = par.add_run(val)
                set_run_font(run, doc.styles["Normal"].font.name, fs)
    set_table_three_line(t)
    for fn in table.get("footnotes") or []:
        p = doc.add_paragraph()
        p.paragraph_format.space_after = Pt(2)
        r = p.add_run(fn)
        set_run_font(r, doc.styles["Normal"].font.name, fs - 0.5, italic=True, color=MUTED)
    spacer = doc.add_paragraph(); spacer.paragraph_format.space_after = Pt(2)
    return t


def add_title_page(doc: Document, project: dict, options: dict):
    study = project.get("study") or {}
    add_text(doc, "Title Page", bold=False, size=10, color=TEAL, align=WD_ALIGN_PARAGRAPH.RIGHT, space_after=18)
    add_text(doc, study.get("title") or "Untitled manuscript", bold=True, size=16, color=NAVY, align=WD_ALIGN_PARAGRAPH.CENTER, space_after=14)
    authors = parse_authors(study.get("authors") or "")
    if authors:
        p = doc.add_paragraph(); p.alignment = WD_ALIGN_PARAGRAPH.CENTER
        r = p.add_run(", ".join(a["name"] for a in authors)); set_run_font(r, doc.styles["Normal"].font.name, 11.5, bold=False)
    affs = []
    for a in authors:
        if a["affiliation"] and a["affiliation"] not in affs:
            affs.append(a["affiliation"])
    for i, aff in enumerate(affs, 1):
        add_text(doc, f"{i}. {aff}", size=10.5, align=WD_ALIGN_PARAGRAPH.CENTER, space_after=2)
    doc.add_paragraph()
    add_text(doc, "Corresponding author", bold=True, size=10.5, color=TEAL, space_after=1)
    add_text(doc, study.get("correspondingAuthor") or "[Missing information: corresponding author.]", size=10.5)
    add_text(doc, "Manuscript metrics", bold=True, size=10.5, color=TEAL, space_after=1)
    add_text(doc, f"Abstract: {word_count(section_text(project, 'abstract'))} words (including headings and keywords)\nMain text: {timeline_word_count(project)} words (Introduction through Conclusion)\nTables: {len((project.get('analysis') or {}).get('tables') or {})}; Figures: {len((project.get('analysis') or {}).get('figures') or [])}; References: {len(project.get('references') or [])}", size=10.5)
    add_text(doc, "Declarations", bold=True, size=10.5, color=TEAL, space_after=1)
    add_text(doc, f"Funding: {study.get('funding') or '[To be completed]'}\nConflicts of interest: {study.get('conflicts') or '[To be completed]'}\nData availability: {study.get('dataAvailability') or '[To be completed]'}\nAI-assisted writing: {study.get('aiDisclosure') or '[To be completed according to journal policy]'}\nTrial registration: {study.get('registration') or 'Not applicable / not provided'}", size=10)
    add_text(doc, "This title page must be removed from the blinded manuscript. Author names and affiliations are not included in the blinded version.", italic=True, size=8.5, color=MUTED)


def add_back_matter(doc: Document, project: dict, blinded: bool, formatted_refs: list[str]):
    study = project.get("study") or {}
    add_heading(doc, "Declarations", 1)
    declarations = [
        ("Ethical approval", project.get("methods", {}).get("ethics", {}).get("committee") and study.get("ethicsSummary") or ("This demonstration uses synthetic data; ethical approval is not applicable." if project.get("isDemo") else (f"Ethics committee: {project.get('methods', {}).get('ethics', {}).get('committee', '[not provided]')}; approval number: {project.get('methods', {}).get('ethics', {}).get('approvalNumber', '[not provided]')}; approval date: {project.get('methods', {}).get('ethics', {}).get('approvalDate', '[not provided]')}."))),
        ("Informed consent", project.get("methods", {}).get("ethics", {}).get("consent") or ("Not applicable (synthetic data)." if project.get("isDemo") else "[To be completed]")),
        ("Conflict of interest", study.get("conflicts") or "[To be completed]"),
        ("Funding", study.get("funding") or "[To be completed]"),
        ("Author contributions (CRediT)", study.get("authorContributions") or ("Conceptualization, methodology, writing – original draft: A.R.; formal analysis, data curation: C.S.; writing – review and editing, supervision: B.C. All authors read and approved the final manuscript. (Demo placeholders; replace with actual CRediT roles and real names.)" if not blinded else "Author contributions are listed in the title page. (Blinded version.)")),
        ("Data availability", study.get("dataAvailability") or "[To be completed]"),
    ]
    if not blinded:
        declarations.append(("Acknowledgments", study.get("acknowledgments") or "Not applicable."))
    declarations.append(("AI-assisted writing disclosure", study.get("aiDisclosure") or "[To be completed according to journal policy]"))
    if study.get("registration"):
        declarations.append(("Registration", study["registration"]))
    for label, value in declarations:
        p = doc.add_paragraph()
        r1 = p.add_run(f"{label}: "); set_run_font(r1, doc.styles["Normal"].font.name, bold=True)
        r2 = p.add_run(str(value)); set_run_font(r2, doc.styles["Normal"].font.name)
    add_heading(doc, "References", 1)
    for ref in formatted_refs or []:
        p = doc.add_paragraph()
        p.paragraph_format.left_indent = Inches(0.3); p.paragraph_format.first_line_indent = Inches(-0.3)
        r = p.add_run(ref); set_run_font(r, doc.styles["Normal"].font.name)
    # Figure legends
    figs = (project.get("analysis") or {}).get("figures") or []
    if figs:
        add_heading(doc, "Figure Legends", 1)
        for i, f in enumerate(figs, 1):
            p = doc.add_paragraph()
            r1 = p.add_run(f"Figure {i}. {f.get('title')}. "); set_run_font(r1, doc.styles["Normal"].font.name, bold=True)
            r2 = p.add_run(f.get("caption") or ""); set_run_font(r2, doc.styles["Normal"].font.name)


def build_manuscript_doc(project: dict, formatted_refs: list[str], options: dict, blinded: bool):
    doc = Document()
    apply_doc_options(doc, options, line_numbers=True)
    if not blinded:
        add_title_page(doc, project, options)
        doc.add_page_break()
    study = project.get("study") or {}
    if blinded:
        add_text(doc, study.get("title") or "Untitled manuscript", bold=True, size=15, color=NAVY, align=WD_ALIGN_PARAGRAPH.CENTER, space_after=14)
    # Abstract
    add_heading(doc, "Abstract", 1)
    add_content(doc, section_text(project, "abstract"), abstract_mode=True)
    doc.add_page_break()
    numbered = str(options.get("headingStyle") or "numbered") == "numbered"
    idx = 0
    for key, label in (("introduction", "Introduction"), ("methods", "Patients and Methods"), ("results", "Results"), ("discussion", "Discussion"), ("strengths", "Strengths and Limitations"), ("conclusion", "Conclusion")):
        content = section_text(project, key)
        if not content.strip():
            continue
        idx += 1
        add_heading(doc, label, 1, str(idx) if numbered else None)
        add_content(doc, content)
        if key == "results" and str(options.get("tablePlacement") or "end") == "inline":
            for t in (project.get("analysis") or {}).get("tables", {}).values():
                add_three_line_table(doc, t)
    add_back_matter(doc, project, blinded, formatted_refs)
    for t in (project.get("analysis") or {}).get("tables", {}).values():
        doc.add_page_break()
        add_three_line_table(doc, t)
    # Figures
    figs = (project.get("analysis") or {}).get("figures") or []
    if figs:
        doc.add_page_break()
        add_heading(doc, "Figures", 1)
        for i, f in enumerate(figs, 1):
            png_rel = (f.get("files") or {}).get("png") or ""
            pid = project.get("id") or ""
            local = os.path.join(os.getcwd(), "data", "outputs", pid, "figures", os.path.basename(png_rel)) if png_rel else ""
            p = doc.add_paragraph(); p.alignment = WD_ALIGN_PARAGRAPH.CENTER
            r = p.add_run(f"Figure {i}. {f.get('title')}"); set_run_font(r, doc.styles["Normal"].font.name, bold=True)
            if local and os.path.exists(local):
                try:
                    doc.add_picture(local, width=Inches(6.2))
                except Exception:
                    pass
            cap = doc.add_paragraph()
            rr = cap.add_run(f.get("caption") or ""); set_run_font(rr, doc.styles["Normal"].font.name, 9.5)
    return doc


# ---------------------------------------------------------------------------
# PDF via ReportLab
# ---------------------------------------------------------------------------
def build_pdf(project: dict, formatted_refs: list[str], options: dict, path: str, blinded: bool = False):
    from reportlab.lib import colors
    from reportlab.lib.enums import TA_CENTER, TA_JUSTIFY, TA_LEFT
    from reportlab.lib.pagesizes import A4
    from reportlab.lib.styles import ParagraphStyle, getSampleStyleSheet
    from reportlab.lib.units import mm
    from reportlab.pdfbase import pdfmetrics
    from reportlab.pdfbase.ttfonts import TTFont
    from reportlab.platypus import LongTable, Paragraph, SimpleDocTemplate, Spacer, TableStyle, PageBreak

    font_name = "Times-Roman"; bold_name = "Times-Bold"
    try:
        cand = "/usr/share/fonts/truetype/dejavu/DejaVuSerif.ttf"
        if os.path.exists(cand):
            if "OrthoSerif" not in pdfmetrics.getRegisteredFontNames():
                pdfmetrics.registerFont(TTFont("OrthoSerif", cand)); pdfmetrics.registerFont(TTFont("OrthoSerif-Bold", "/usr/share/fonts/truetype/dejavu/DejaVuSerif-Bold.ttf"))
            font_name = "OrthoSerif"; bold_name = "OrthoSerif-Bold"
    except Exception:
        pass
    base = getSampleStyleSheet()
    fs = float(options.get("fontSize") or 11)
    lead = fs * float(options.get("lineSpacing") or 1.4)
    body = ParagraphStyle("BodyX", parent=base["BodyText"], fontName=font_name, fontSize=fs, leading=lead, alignment=TA_JUSTIFY, spaceAfter=6)
    small = ParagraphStyle("SmallX", parent=body, fontSize=max(7, fs - 2.5), leading=max(9, fs * 1.05), alignment=TA_LEFT)
    h1 = ParagraphStyle("H1X", parent=base["Heading1"], fontName=bold_name, fontSize=fs + 2.5, leading=fs + 5, textColor=colors.HexColor("#17324D"), spaceBefore=12, spaceAfter=6)
    h2 = ParagraphStyle("H2X", parent=base["Heading2"], fontName=bold_name, fontSize=fs + 0.5, leading=fs + 3, textColor=colors.HexColor("#17324D"), spaceBefore=9, spaceAfter=3)
    title = ParagraphStyle("TitleX", parent=base["Title"], fontName=bold_name, fontSize=fs + 4, leading=fs + 7, textColor=colors.HexColor("#17324D"), alignment=TA_CENTER, spaceAfter=12)
    center = ParagraphStyle("CenterX", parent=body, alignment=TA_CENTER)

    def esc(t: str) -> str:
        return (t or "").replace("&", "&amp;").replace("<", "&lt;").replace(">", "&gt;")

    story: list[Any] = []
    study = project.get("study") or {}
    if not blinded:
        story.append(Paragraph(esc(study.get("title") or "Untitled manuscript"), title))
        authors = parse_authors(study.get("authors") or "")
        if authors:
            story.append(Paragraph(esc(", ".join(a["name"] for a in authors)), center))
        affs = []
        for a in authors:
            if a["affiliation"] and a["affiliation"] not in affs:
                affs.append(a["affiliation"])
        for i, a in enumerate(affs, 1):
            story.append(Paragraph(f"<i>{i}. {esc(a)}</i>", center))
        story.append(Spacer(1, 5 * mm))
        story.append(Paragraph("<b>Corresponding author:</b> " + esc(study.get("correspondingAuthor") or "[Not provided]"), body))
        story.append(Paragraph(f"<b>Main text:</b> {timeline_word_count(project)} words; <b>Abstract:</b> {word_count(section_text(project, 'abstract'))} words; <b>References:</b> {len(project.get('references') or [])}", body))
        story.append(PageBreak())
    else:
        story.append(Paragraph(esc(study.get("title") or "Untitled manuscript"), title))

    def add_section(label: str, content: str, abstract: bool = False):
        story.append(Paragraph(esc(label), h1))
        for para in split_paragraphs(content):
            for line in [ln.strip() for ln in para.split("\n") if ln.strip()]:
                if not abstract and is_caps_heading(line):
                    story.append(Paragraph(esc(line.title()), h2))
                elif abstract:
                    m = re.match(r"^(" + "|".join(re.escape(x) for x in ABSTRACT_LABELS) + r")\s*:\s*(.*)$", line, re.I)
                    if m:
                        story.append(Paragraph(f"<b>{esc(m.group(1))}:</b> {esc(m.group(2))}", body))
                    else:
                        story.append(Paragraph(esc(line), body))
                else:
                    story.append(Paragraph(esc(line), body))

    add_section("Abstract", section_text(project, "abstract"), True)
    story.append(PageBreak())
    for key, label in (("introduction", "Introduction"), ("methods", "Patients and Methods"), ("results", "Results"), ("discussion", "Discussion"), ("strengths", "Strengths and Limitations"), ("conclusion", "Conclusion")):
        c = section_text(project, key)
        if c.strip():
            add_section(label, c)

    # Declarations
    story.append(Paragraph("Declarations", h1))
    for label, val in (("Ethics", "See Methods. " + ("Synthetic demonstration data; no ethical approval applies." if project.get("isDemo") else "")), ("Funding", study.get("funding") or "[To be completed]"), ("Conflicts of interest", study.get("conflicts") or "[To be completed]"), ("Data availability", study.get("dataAvailability") or "[To be completed]"), ("AI-assisted writing", study.get("aiDisclosure") or "[To be completed]")):
        story.append(Paragraph(f"<b>{esc(label)}:</b> {esc(str(val))}", body))
    story.append(Paragraph("References", h1))
    for ref in formatted_refs or []:
        story.append(Paragraph(esc(ref), small))
        story.append(Spacer(1, 1.5 * mm))

    figs = (project.get("analysis") or {}).get("figures") or []
    if figs:
        story.append(Paragraph("Figure Legends", h1))
        for i, f in enumerate(figs, 1):
            story.append(Paragraph(f"<b>Figure {i}. {esc(f.get('title') or '')}.</b> {esc(f.get('caption') or '')}", body))

    # Tables
    tables = (project.get("analysis") or {}).get("tables") or {}
    for t in tables.values():
        story.append(PageBreak())
        story.append(Paragraph(esc(t.get("title") or "Table"), h2))
        cols = t.get("columns") or []
        rows = t.get("rows") or []
        if cols:
            data = [[Paragraph(f"<b>{esc(c.get('label', ''))}</b>", ParagraphStyle("TH", parent=small, textColor=colors.white, fontName=bold_name, fontSize=6.8, leading=8)) for c in cols]]
            style_cmds = [
                ("BACKGROUND", (0, 0), (-1, 0), colors.HexColor("#17324D")),
                ("TEXTCOLOR", (0, 0), (-1, 0), colors.white),
                ("LINEABOVE", (0, 0), (-1, 0), 1, colors.HexColor("#17324D")),
                ("LINEBELOW", (0, 0), (-1, 0), 0.6, colors.HexColor("#5B6B7C")),
                ("LINEBELOW", (0, -1), (-1, -1), 1, colors.HexColor("#17324D")),
                ("VALIGN", (0, 0), (-1, -1), "TOP"),
                ("LEFTPADDING", (0, 0), (-1, -1), 3), ("RIGHTPADDING", (0, 0), (-1, -1), 3),
                ("TOPPADDING", (0, 0), (-1, -1), 2.5), ("BOTTOMPADDING", (0, 0), (-1, -1), 2.5),
            ]
            for i, row in enumerate(rows, 1):
                cells = row.get("cells") or []
                if row.get("isHeader"):
                    data.append([Paragraph(f"<b>{esc(cells[0] if cells else '')}</b>", ParagraphStyle("GRP", parent=small, fontName=bold_name, textColor=colors.HexColor("#17324D"), fontSize=7, leading=8))] + [""] * (len(cols) - 1))
                    style_cmds += [("SPAN", (0, i), (-1, i)), ("BACKGROUND", (0, i), (-1, i), colors.HexColor("#EEF2F6"))]
                else:
                    data.append([Paragraph(esc(str(cells[j])) if j < len(cells) else "", small) for j in range(len(cols))])
            avail = A4[0] - 36 * mm
            widths = [max(0.55, min(2.4, len(str(cols[0].get("label", ""))) / 10 + 0.8)) * mm * 10] + [avail / max(1, len(cols)) for _ in cols[1:]]
            totalw = sum(widths)
            widths = [w * avail / totalw for w in widths]
            tbl = LongTable(data, colWidths=widths, repeatRows=1)
            tbl.setStyle(TableStyle(style_cmds))
            story.append(tbl)
            story.append(Spacer(1, 2 * mm))
            for fn in t.get("footnotes") or []:
                story.append(Paragraph(esc(fn), ParagraphStyle("FN", parent=small, fontName=font_name, fontSize=6.8, leading=8.3, textColor=colors.HexColor("#5B6B7C"))))

    doc = SimpleDocTemplate(path, pagesize=A4, leftMargin=18 * mm, rightMargin=18 * mm, topMargin=18 * mm, bottomMargin=18 * mm, title=study.get("title") or "Manuscript", author="OrthoScript")

    def footer(canvas, d):
        canvas.saveState(); canvas.setFont(font_name, 8); canvas.setFillColor(colors.HexColor("#5B6B7C"))
        canvas.drawCentredString(A4[0] / 2, 10 * mm, str(d.page)); canvas.restoreState()

    doc.build(story, onFirstPage=footer, onLaterPages=footer)


# ---------------------------------------------------------------------------
# Excel / CSV
# ---------------------------------------------------------------------------
def build_stats_workbook(project: dict, path: str, only_table: str | None = None, single_sheet: bool = False):
    from openpyxl import Workbook
    from openpyxl.styles import Alignment, Border, Font, PatternFill, Side
    from openpyxl.utils import get_column_letter
    a = project.get("analysis") or {}
    wb = Workbook()
    wb.remove(wb.active)
    navy = PatternFill("solid", fgColor=NAVY); white_bold = Font(bold=True, color="FFFFFF", name="Calibri", size=10)
    thin = Side(style="thin", color="9AA5B1")
    wrap = Alignment(wrap_text=True, vertical="top")

    def write_table(ws, table, start_row=1, include_title=True):
        r = start_row
        if include_title:
            ws.cell(row=r, column=1, value=table.get("title") or "Table").font = Font(bold=True, size=12, color=NAVY, name="Calibri")
            r += 2
        cols = table.get("columns") or []
        for j, c in enumerate(cols, 1):
            cell = ws.cell(row=r, column=j, value=c.get("label", "")); cell.fill = navy; cell.font = white_bold; cell.alignment = wrap
        header_row = r
        r += 1
        for row in table.get("rows") or []:
            cells = row.get("cells") or []
            if row.get("isHeader"):
                ws.cell(row=r, column=1, value=cells[0] if cells else "").font = Font(bold=True, color=NAVY, name="Calibri", size=10)
                for j in range(1, len(cols) + 1):
                    ws.cell(row=r, column=j).fill = PatternFill("solid", fgColor="EEF2F6")
            else:
                for j in range(len(cols)):
                    cell = ws.cell(row=r, column=j + 1, value=str(cells[j]) if j < len(cells) else "")
                    cell.alignment = wrap; cell.font = Font(name="Calibri", size=9.5)
            r += 1
        for fn in table.get("footnotes") or []:
            cell = ws.cell(row=r, column=1, value=fn); cell.font = Font(italic=True, size=8.5, color=MUTED, name="Calibri"); cell.alignment = wrap
            r += 1
        for j, c in enumerate(cols, 1):
            width = min(48, max(12, len(str(c.get("label", ""))) * 1.3 + 4, 22 if j == 1 else 14))
            ws.column_dimensions[get_column_letter(j)].width = width
        ws.freeze_panes = ws.cell(row=header_row + 1, column=1)

    if only_table:
        table = (a.get("tables") or {}).get(only_table)
        if not table:
            raise ValueError("Table not found.")
        ws = wb.create_sheet(slugify(only_table, "Table")[:31])
        write_table(ws, table)
    else:
        ws = wb.create_sheet("Summary")
        ws.column_dimensions["A"].width = 34; ws.column_dimensions["B"].width = 95
        ws["A1"] = "OrthoScript statistical analysis report"; ws["A1"].font = Font(bold=True, size=14, color=NAVY, name="Calibri")
        rows = [("Study title", (project.get("study") or {}).get("title") or ""), ("Analysis generated", a.get("generatedAt") or "—"), ("Software", a.get("software") or "—"), ("Engine version", a.get("engineVersion") or "—"), ("Patients analyzed", a.get("n") or "—"), ("Groups", ", ".join(a.get("groups") or []) or "—"), ("Analysis configuration", json.dumps(a.get("config") or {}, ensure_ascii=False)), ("Primary result", (a.get("narrative") or {}).get("paragraphs", ["—"])[1] if len((a.get("narrative") or {}).get("paragraphs") or []) > 1 else "—")]
        for i, (k, v) in enumerate(rows, 3):
            ws.cell(row=i, column=1, value=k).font = Font(bold=True, color=NAVY, name="Calibri")
            c = ws.cell(row=i, column=2, value=str(v)); c.alignment = wrap
        ws.cell(row=len(rows) + 4, column=1, value="Audit notes").font = Font(bold=True, color=NAVY, name="Calibri")
        for i, note in enumerate(a.get("audit") or [], len(rows) + 5):
            ws.cell(row=i, column=1, value="•").alignment = wrap
            ws.cell(row=i, column=2, value=note).alignment = wrap
        for sheet_name, key in (("Narrative", "narrative"),):
            if a.get("narrative"):
                nws = wb.create_sheet("Narrative")
                nws.column_dimensions["A"].width = 130
                for i, para in enumerate(a["narrative"].get("paragraphs") or [], 1):
                    c = nws.cell(row=i, column=1, value=para); c.alignment = wrap
        for key, table in (a.get("tables") or {}).items():
            name = re.sub(r"[^A-Za-z0-9 ]", "", table.get("title", key))[:31].strip() or key
            ws2 = wb.create_sheet(name[:31])
            write_table(ws2, table)
        if "regression" in (a.get("tables") or {}) and a.get("regression"):
            d = a["regression"].get("diagnostics") or {}
            dws = wb.create_sheet("Diagnostics")
            dws.column_dimensions["A"].width = 40; dws.column_dimensions["B"].width = 30
            for i, (k, v) in enumerate({"n": d.get("n"), "R²": d.get("r2"), "Adjusted R²": d.get("adjR2"), "F-test p": d.get("fP"), "Maximum VIF": d.get("maxVif"), "Shapiro-Wilk p (residuals)": d.get("shapiroP"), "Breusch-Pagan p": d.get("breuschPaganP")}.items(), 1):
                dws.cell(row=i, column=1, value=k).font = Font(bold=True); dws.cell(row=i, column=2, value=str(v))
            for i, w in enumerate(a["regression"].get("warnings") or [], 10):
                dws.cell(row=i, column=1, value="Warning").font = Font(bold=True); dws.cell(row=i, column=2, value=w)
    wb.save(path)


def build_tables_docx(project: dict, path: str, options: dict, only_table: str | None = None):
    doc = Document()
    apply_doc_options(doc, {**options, "lineSpacing": 1.15}, line_numbers=False)
    a = project.get("analysis") or {}
    tables = a.get("tables") or {}
    if only_table:
        t = tables.get(only_table)
        if not t:
            raise ValueError("Table not found.")
        add_three_line_table(doc, t)
    else:
        add_heading(doc, "Tables", 1)
        for t in tables.values():
            add_three_line_table(doc, t)
            doc.add_paragraph()
    doc.save(path)


def build_section_docx(project: dict, key: str, label: str, path: str, options: dict):
    doc = Document()
    apply_doc_options(doc, options, line_numbers=True)
    add_text(doc, (project.get("study") or {}).get("title") or "Untitled manuscript", bold=True, size=13, color=NAVY)
    add_heading(doc, label, 1)
    add_content(doc, section_text(project, key), abstract_mode=(key == "abstract"))
    doc.save(path)


def write_stats_csv_bundle(project: dict, out_dir: str, zip_path: str):
    os.makedirs(out_dir, exist_ok=True)
    files = []
    a = project.get("analysis") or {}
    with open(os.path.join(out_dir, "Summary.csv"), "w", newline="", encoding="utf-8-sig") as f:
        w = csv.writer(f)
        w.writerow(["Field", "Value"])
        for k, v in (("generatedAt", a.get("generatedAt")), ("software", a.get("software")), ("n", a.get("n")), ("groups", " | ".join(a.get("groups") or [])), ("config", json.dumps(a.get("config") or {}))):
            w.writerow([k, v])
        for note in a.get("audit") or []:
            w.writerow(["audit", note])
    files.append(os.path.join(out_dir, "Summary.csv"))
    for key, table in (a.get("tables") or {}).items():
        fn = f"{key}.csv"
        with open(os.path.join(out_dir, fn), "w", newline="", encoding="utf-8-sig") as f:
            w = csv.writer(f)
            w.writerow([c.get("label", "") for c in table.get("columns") or []])
            for row in table.get("rows") or []:
                w.writerow(row.get("cells") or [])
            for note in table.get("footnotes") or []:
                w.writerow([note])
        files.append(os.path.join(out_dir, fn))
    with open(zip_path, "w", encoding="utf-8") as zf:
        with zipfile.ZipFile(zip_path, "w", zipfile.ZIP_DEFLATED) as z:
            for p in files:
                z.write(p, os.path.basename(p))


def write_checklist_csv(review: dict, path: str):
    with open(path, "w", newline="", encoding="utf-8-sig") as f:
        w = csv.writer(f)
        w.writerow(["Checklist", "Version", "Item ID", "Section", "Item", "Status", "Evidence"])
        g = review.get("guideline") or {}
        for it in review.get("checklist") or []:
            w.writerow([g.get("name", ""), g.get("version", ""), it.get("id", ""), it.get("section", ""), it.get("label", ""), it.get("status", ""), it.get("evidence", "")])


def write_quality_csv(project: dict, review: dict, path: str):
    a = project.get("analysis") or {}
    ds = project.get("dataset") or {}
    issues = (a.get("quality") or {}).get("issues") or ds.get("issues") or []
    with open(path, "w", newline="", encoding="utf-8-sig") as f:
        w = csv.writer(f)
        w.writerow(["Section", "Severity", "Variable", "Message"])
        for it in issues:
            w.writerow(["Dataset and analysis", it.get("severity", ""), it.get("variable") or "", it.get("message", "")])
        for g in review.get("groups") or []:
            for it in g.get("items") or []:
                w.writerow([g.get("title", ""), it.get("severity", ""), it.get("section") or "", it.get("message", "")])


# ---------------------------------------------------------------------------
# References: RIS / BibTeX
# ---------------------------------------------------------------------------
def build_ris(project: dict, path: str):
    with open(path, "w", encoding="utf-8") as f:
        for r in project.get("references") or []:
            f.write("TY  - JOUR\n")
            for a in (r.get("authors") or "").split(","):
                if a.strip():
                    f.write(f"AU  - {a.strip()}\n")
            for tag, key in (("TI", "title"), ("JO", "journal"), ("PY", "year"), ("VL", "volume"), ("IS", "issue"), ("DO", "doi"), ("AB", "abstract")):
                if r.get(key):
                    f.write(f"{tag}  - {r.get(key)}\n")
            if r.get("pages"):
                pages = str(r["pages"]).split("-")
                f.write(f"SP  - {pages[0]}\n")
                if len(pages) > 1:
                    f.write(f"EP  - {pages[-1]}\n")
            if r.get("pmid"):
                f.write(f"AN  - {r['pmid']}\n")
            f.write("ER  - \n\n")


def bib_escape(s: str) -> str:
    return str(s or "").replace("{", "\\{").replace("}", "\\}").replace("\n", " ")


def build_bibtex(project: dict, path: str):
    with open(path, "w", encoding="utf-8") as f:
        for i, r in enumerate(project.get("references") or [], 1):
            first = ((r.get("authors") or "ref").split(",")[0] or "ref").split()[0]
            first = re.sub(r"[^A-Za-z]", "", first) or "ref"
            key = f"{first}{r.get('year') or 'nd'}_{i}"
            f.write(f"@article{{{key},\n")
            for field in ("authors", "title", "journal", "year", "volume", "issue", "pages", "doi", "pmid", "abstract"):
                if r.get(field):
                    fname = "author" if field == "authors" else field
                    val = r[field]
                    if field == "authors":
                        val = " and ".join([a.strip() for a in str(val).split(",") if a.strip()])
                    f.write(f"  {fname} = {{{bib_escape(val)}}},\n")
            f.write("}\n\n")


# ---------------------------------------------------------------------------
# Figures
# ---------------------------------------------------------------------------
def export_figure(project: dict, figure_id: str, fmt: str, outputs_dir: str, dpi: int = 300) -> str:
    a = project.get("analysis") or {}
    fig = next((f for f in a.get("figures") or [] if f.get("id") == figure_id), None)
    if not fig:
        raise ValueError("Figure not found. Run the statistical analysis first.")
    fmt = (fmt or "png").lower()
    files = fig.get("files") or {}
    src_key = "png" if fmt in ("png", "tif", "tiff") else fmt
    rel = files.get(src_key) or files.get("png")
    if not rel:
        raise ValueError("Figure files are missing.")
    src = os.path.join(os.getcwd(), "data", "outputs", str(project.get("id") or ""), "figures", os.path.basename(rel))
    if not os.path.exists(src):
        raise ValueError("The source figure file is missing. Re-run the analysis.")
    out_dir = os.path.join(outputs_dir, "figures")
    os.makedirs(out_dir, exist_ok=True)
    out = os.path.join(out_dir, f"{slugify(fig.get('title') or figure_id)}_{figure_id}.{fmt}")
    if fmt in ("tif", "tiff"):
        from PIL import Image
        im = Image.open(src).convert("RGB")
        d = int(dpi or 300)
        target_w = max(1, int(round(im.width * d / 300.0)))
        target_h = max(1, int(round(im.height * d / 300.0)))
        if d != 300 and d > 0:
            im = im.resize((target_w, target_h), Image.LANCZOS)
        im.save(out, format="TIFF", compression="tiff_lzw", dpi=(d, d))
    else:
        shutil.copyfile(src, out)
    return out


def analysis_code_zip(project: dict, path: str):
    engine = os.path.join(os.getcwd(), "python", "stats_engine.py")
    with zipfile.ZipFile(path, "w", zipfile.ZIP_DEFLATED) as z:
        z.write(engine, "stats_engine.py")
        cfg = project.get("analysisConfig") or (project.get("analysis") or {}).get("config") or {}
        z.writestr("analysis_config.json", json.dumps({"projectId": project.get("id"), "config": cfg}, indent=2))
        z.writestr("README.txt", "Statistical analysis code for OrthoScript.\n\nRun from the project root with a Python environment containing numpy, scipy, pandas, statsmodels, lifelines, and matplotlib:\n\n"
                   "  .venv/bin/python stats_engine.py < analysis_config.json\n\n"
                   "The input JSON must also include an absolute 'datasetPath' to the normalized CSV, and optionally 'outputsDir' for figures.\n"
                   "The interface sends exactly this configuration for the stored analysis. No result is hard-coded in the engine.\n")


# ---------------------------------------------------------------------------
# Dispatch
# ---------------------------------------------------------------------------
def export_action(payload: dict) -> dict:
    project = payload["project"]
    etype = payload.get("type") or "manuscript_docx"
    options = payload.get("options") or {}
    out_dir = payload.get("outputsDir") or os.path.join(os.getcwd(), "data", "exports", str(project.get("id") or "project"))
    os.makedirs(out_dir, exist_ok=True)
    formatted_refs = payload.get("formattedReferences") or []
    review = payload.get("review") or {}
    study_slug = slugify((project.get("study") or {}).get("title") or "manuscript", "Manuscript")
    stamp = datetime.now().strftime("%Y%m%d")
    mime = "application/octet-stream"

    def out(name: str) -> str:
        return os.path.join(out_dir, name)

    if etype == "manuscript_docx":
        path = out(f"{study_slug}_Manuscript_{stamp}.docx"); doc = build_manuscript_doc(project, formatted_refs, options, False); doc.save(path); mime = "application/vnd.openxmlformats-officedocument.wordprocessingml.document"; return {"path": path, "fileName": os.path.basename(path), "mime": mime}
    if etype == "blinded_docx":
        path = out(f"{study_slug}_Blinded_{stamp}.docx"); doc = build_manuscript_doc(project, formatted_refs, options, True); doc.save(path); mime = "application/vnd.openxmlformats-officedocument.wordprocessingml.document"; return {"path": path, "fileName": os.path.basename(path), "mime": mime}
    if etype == "manuscript_pdf":
        path = out(f"{study_slug}_Manuscript_{stamp}.pdf"); build_pdf(project, formatted_refs, options, path, False); return {"path": path, "fileName": os.path.basename(path), "mime": "application/pdf"}
    if etype == "title_page_docx":
        from docx import Document as D
        doc = D(); apply_doc_options(doc, {**options, "lineSpacing": 1.2}, line_numbers=False); add_title_page(doc, project, options)
        path = out(f"{study_slug}_TitlePage_{stamp}.docx"); doc.save(path); return {"path": path, "fileName": os.path.basename(path), "mime": "application/vnd.openxmlformats-officedocument.wordprocessingml.document"}
    if etype == "section_docx":
        key = str(options.get("section") or "introduction"); labels = {"introduction": "Introduction", "methods": "Patients and Methods", "results": "Results", "discussion": "Discussion", "strengths": "Strengths and Limitations", "conclusion": "Conclusion", "abstract": "Abstract and Keywords"}
        path = out(f"{study_slug}_{labels.get(key, key)}_{stamp}.docx"); build_section_docx(project, key, labels.get(key, key), path, {**options, "lineSpacing": 1.5}); return {"path": path, "fileName": os.path.basename(path), "mime": "application/vnd.openxmlformats-officedocument.wordprocessingml.document"}
    if etype == "tables_xlsx":
        path = out(f"{study_slug}_Tables_{stamp}.xlsx"); build_stats_workbook(project, path); return {"path": path, "fileName": os.path.basename(path), "mime": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"}
    if etype == "table_xlsx":
        tid = str(options.get("tableId") or "baseline"); path = out(f"{study_slug}_{slugify(tid)}.xlsx"); build_stats_workbook(project, path, only_table=tid); return {"path": path, "fileName": os.path.basename(path), "mime": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"}
    if etype == "table_docx":
        tid = str(options.get("tableId") or "baseline"); path = out(f"{study_slug}_{slugify(tid)}.docx"); build_tables_docx(project, path, options, only_table=tid); return {"path": path, "fileName": os.path.basename(path), "mime": "application/vnd.openxmlformats-officedocument.wordprocessingml.document"}
    if etype == "tables_docx":
        path = out(f"{study_slug}_Tables_{stamp}.docx"); build_tables_docx(project, path, options); return {"path": path, "fileName": os.path.basename(path), "mime": "application/vnd.openxmlformats-officedocument.wordprocessingml.document"}
    if etype == "stats_xlsx":
        path = out(f"{study_slug}_Statistical_Analysis_Report_{stamp}.xlsx"); build_stats_workbook(project, path); return {"path": path, "fileName": os.path.basename(path), "mime": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"}
    if etype == "stats_csv":
        tmp_dir = os.path.join(out_dir, "csv_tmp"); path = out(f"{study_slug}_Statistical_Results_CSV_{stamp}.zip"); write_stats_csv_bundle(project, tmp_dir, path); return {"path": path, "fileName": os.path.basename(path), "mime": "application/zip"}
    if etype == "analysis_code":
        path = out(f"{study_slug}_Analysis_Code_{stamp}.zip"); analysis_code_zip(project, path); return {"path": path, "fileName": os.path.basename(path), "mime": "application/zip"}
    if etype == "references_ris":
        path = out(f"{study_slug}_References_{stamp}.ris"); build_ris(project, path); return {"path": path, "fileName": os.path.basename(path), "mime": "application/x-research-info-systems"}
    if etype == "references_bibtex":
        path = out(f"{study_slug}_References_{stamp}.bib"); build_bibtex(project, path); return {"path": path, "fileName": os.path.basename(path), "mime": "text/plain"}
    if etype == "checklist_csv":
        path = out(f"{study_slug}_Reporting_Checklist_{stamp}.csv"); write_checklist_csv(review, path); return {"path": path, "fileName": os.path.basename(path), "mime": "text/csv"}
    if etype == "quality_report":
        path = out(f"{study_slug}_Quality_Report_{stamp}.csv"); write_quality_csv(project, review, path); return {"path": path, "fileName": os.path.basename(path), "mime": "text/csv"}
    if etype == "figure":
        fmt = str(options.get("format") or "png").lower()
        path = export_figure(project, str(options.get("figureId") or ""), fmt, out_dir, int(options.get("dpi") or 300))
        m = {"png": "image/png", "svg": "image/svg+xml", "pdf": "application/pdf", "tif": "image/tiff", "tiff": "image/tiff"}.get(fmt, "application/octet-stream")
        return {"path": path, "fileName": os.path.basename(path), "mime": m}
    if etype == "submission_zip":
        pkg = os.path.join(out_dir, "package_" + stamp); os.makedirs(pkg, exist_ok=True)
        figs_dir = os.path.join(pkg, "Figures"); os.makedirs(figs_dir, exist_ok=True)
        # Main documents
        build_manuscript_doc(project, formatted_refs, options, False).save(os.path.join(pkg, "Main_Manuscript.docx"))
        build_manuscript_doc(project, formatted_refs, options, True).save(os.path.join(pkg, "Blinded_Manuscript.docx"))
        from docx import Document as D
        tp = D(); apply_doc_options(tp, {**options, "lineSpacing": 1.2}, line_numbers=False); add_title_page(tp, project, options); tp.save(os.path.join(pkg, "Title_Page.docx"))
        build_pdf(project, formatted_refs, options, os.path.join(pkg, "Main_Manuscript.pdf"), False)
        build_stats_workbook(project, os.path.join(pkg, "Statistical_Analysis_Report.xlsx"))
        build_tables_docx(project, os.path.join(pkg, "Tables.docx"), {**options, "lineSpacing": 1.15})
        # Figures + legends
        a = project.get("analysis") or {}
        legend_lines = []
        for i, f in enumerate(a.get("figures") or [], 1):
            legend_lines.append(f"Figure {i}. {f.get('title')}. {f.get('caption')}")
            for fmt in ("png", "svg", "pdf"):
                try:
                    srcp = export_figure(project, f.get("id"), fmt, pkg, int(options.get("dpi") or 300))
                    dst = os.path.join(figs_dir, os.path.basename(srcp))
                    if os.path.exists(dst): os.remove(dst)
                    shutil.move(srcp, dst)
                except Exception:
                    pass
        with open(os.path.join(pkg, "Figure_Legends.txt"), "w", encoding="utf-8") as fh:
            fh.write("\n\n".join(legend_lines) or "No figures were generated.")
        build_ris(project, os.path.join(pkg, "References.ris")); build_bibtex(project, os.path.join(pkg, "References.bib"))
        build_stats_workbook(project, os.path.join(pkg, "Tables.xlsx")); write_stats_csv_bundle(project, os.path.join(pkg, "tables_csv"), os.path.join(pkg, "Tables_CSV.zip"))
        analysis_code_zip(project, os.path.join(pkg, "Statistical_Analysis_Code.zip"))
        write_checklist_csv(review, os.path.join(pkg, "Reporting_Checklist.csv")); write_quality_csv(project, review, os.path.join(pkg, "Quality_Report.csv"))
        # Supplementary materials
        sup = D(); apply_doc_options(sup, {**options, "lineSpacing": 1.15}, line_numbers=False); add_heading(sup, "Supplementary Materials", 1)
        add_text(sup, "This file contains supplementary declarations and analysis notes supplied by the researcher. Additional files may be added before submission.", italic=True, color=MUTED)
        add_heading(sup, "Reporting guideline", 2)
        g = review.get("guideline") or {}
        add_text(sup, f"{g.get('name', '')}: {g.get('version', '')}. Checklist statuses are recorded in Reporting_Checklist.csv. Automated statuses marked 'verify' require researcher confirmation; 'completed' must be assigned by the researcher.")
        add_heading(sup, "Analysis audit trail", 2)
        for note in a.get("audit") or []:
            add_text(sup, f"• {note}", size=10)
        add_heading(sup, "Data quality summary", 2)
        add_text(sup, f"Dataset: {((project.get('dataset') or {}).get('fileName')) or 'Not recorded'}; rows: {((project.get('dataset') or {}).get('nRows')) or '—'}; missing cells: {((project.get('dataset') or {}).get('missingCells')) or 0}. See Quality_Report.csv for the full list.")
        sup.save(os.path.join(pkg, "Supplementary_Materials.docx"))
        readme = f"""OrthoScript submission package
Generated: {datetime.now().isoformat(timespec='seconds')}
Study: {(project.get('study') or {}).get('title') or ''}

Files
- Main_Manuscript.docx / .pdf: complete manuscript with title page, tables, figure legends, and figures
- Blinded_Manuscript.docx: manuscript without author identifiers, title page, or acknowledgments
- Title_Page.docx: separate title page
- Tables.docx / Tables.xlsx / Tables_CSV.zip: statistical tables
- Figures/: PNG, SVG, and PDF versions of each figure; Figure_Legends.txt
- References.ris / References.bib: reference library
- Statistical_Analysis_Report.xlsx, Statistical_Analysis_Code.zip: full results, diagnostics, and reproducible engine code
- Reporting_Checklist.csv, Quality_Report.csv: reporting and data-quality review
- Supplementary_Materials.docx: declarations, audit trail, and notes

No patient-level dataset is included in this package. The uploader must confirm journal-specific formatting, reporting-guideline compliance, author details, ethics details, and all references before submission.
"""
        with open(os.path.join(pkg, "README.txt"), "w", encoding="utf-8") as fh:
            fh.write(readme)
        zip_path = out(f"{study_slug}_Submission_Package_{stamp}.zip")
        with zipfile.ZipFile(zip_path, "w", zipfile.ZIP_DEFLATED) as z:
            for root, dirs, files in os.walk(pkg):
                for fn in files:
                    fp = os.path.join(root, fn)
                    z.write(fp, os.path.relpath(fp, pkg))
        return {"path": zip_path, "fileName": os.path.basename(zip_path), "mime": "application/zip"}
    raise ValueError(f"Unknown export type: {etype}")


def pdf_extract(path: str) -> dict:
    import pymupdf
    doc = pymupdf.open(path)
    pages = min(len(doc), 8)
    text = "\n".join(doc[i].get_text("text") for i in range(pages))
    meta = doc.metadata or {}
    doc.close()
    return {"text": text[:60000], "pages": pages, "totalPages": len(doc), "metadata": {"title": meta.get("title") or "", "author": meta.get("author") or "", "subject": meta.get("subject") or ""}}


def main():
    try:
        payload = json.load(sys.stdin)
        action = payload.get("action")
        if action == "export":
            result = export_action(payload)
        elif action == "pdf_extract":
            result = pdf_extract(payload["path"])
        else:
            raise ValueError(f"Unknown action: {action}")
        print(json.dumps(result, default=str))
    except Exception as exc:
        print(json.dumps({"error": str(exc), "type": type(exc).__name__}))
        sys.exit(1)


if __name__ == "__main__":
    main()
