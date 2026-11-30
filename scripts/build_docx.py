#!/usr/bin/env python3
"""把 SmartPress 方案书 HTML 转成 Word（A4，中文排版）。"""

import re
import sys
from pathlib import Path

from lxml import html as LH
from docx import Document
from docx.enum.section import WD_SECTION
from docx.enum.table import WD_TABLE_ALIGNMENT
from docx.enum.text import WD_ALIGN_PARAGRAPH, WD_LINE_SPACING
from docx.oxml import OxmlElement
from docx.oxml.ns import qn
from docx.shared import Cm, Pt, RGBColor

SRC = Path("/Users/hon/Documents/Qoder/2026-11-25/c1c70843/SmartPress-方案书.html")
OUT = Path("/Users/hon/Documents/Qoder/2026-11-25/c1c70843/SmartPress-项目说明书.docx")
BASE = SRC.parent

BODY_FONT = "宋体"
HEAD_FONT = "微软雅黑"
INK = RGBColor(0x1A, 0x1D, 0x21)
MUTED = RGBColor(0x5C, 0x62, 0x70)
ACCENT = RGBColor(0xC0, 0x39, 0x2B)


# ---------- 低层工具 ----------
def set_run_font(run, name, size=None, bold=None, color=None, italic=None):
    run.font.name = name
    run._element.rPr.rFonts.set(qn("w:eastAsia"), name)
    if size is not None:
        run.font.size = Pt(size)
    if bold is not None:
        run.bold = bold
    if italic is not None:
        run.italic = italic
    if color is not None:
        run.font.color.rgb = color


def shade(paragraph_or_cell, hex_fill):
    el = OxmlElement("w:shd")
    el.set(qn("w:val"), "clear")
    el.set(qn("w:color"), "auto")
    el.set(qn("w:fill"), hex_fill)
    if hasattr(paragraph_or_cell, "_p"):
        paragraph_or_cell._p.get_or_add_pPr().append(el)
    else:
        paragraph_or_cell._tc.get_or_add_tcPr().append(el)


def para_border(paragraph, side="left", color="C0392B", size=18):
    pPr = paragraph._p.get_or_add_pPr()
    borders = pPr.find(qn("w:pBdr"))
    if borders is None:
        borders = OxmlElement("w:pBdr")
        pPr.append(borders)
    el = OxmlElement(f"w:{side}")
    el.set(qn("w:val"), "single")
    el.set(qn("w:sz"), str(size))
    el.set(qn("w:space"), "6")
    el.set(qn("w:color"), color)
    borders.append(el)


def clean(text):
    text = re.sub(r"<br\s*/?>", " ", text or "")
    text = re.sub(r"<[^>]+>", "", text)
    text = text.replace("\u00a0", " ").replace("\u3000", " ")
    return re.sub(r"[ \t]+", " ", text).strip()


def inline_runs(paragraph, node, size, color=INK, bold_default=False):
    """把节点内的行内元素（含 <b>/<code>/<em>）写进段落。"""
    def walk(el, bold=False, mono=False, italic=False):
        if el.text:
            r = paragraph.add_run(el.text)
            set_run_font(r, "Courier New" if mono else BODY_FONT, size,
                         bold or bold_default, color, italic)
        for child in el:
            tag = child.tag if isinstance(child.tag, str) else ""
            if tag == "br":
                paragraph.add_run().add_break()
            elif tag in ("b", "strong"):
                walk(child, True, mono, italic)
            elif tag == "code":
                walk(child, bold, True, italic)
            elif tag in ("em", "i"):
                walk(child, bold, mono, True)
            elif tag == "span":
                walk(child, bold, mono, italic)
            elif tag == "a":
                walk(child, bold, mono, italic)
            else:
                walk(child, bold, mono, italic)
            if child.tail:
                r = paragraph.add_run(child.tail)
                set_run_font(r, "Courier New" if mono else BODY_FONT, size,
                             bold or bold_default, color, italic)

    walk(node)


# ---------- 块级渲染 ----------
class Builder:
    def __init__(self, doc):
        self.doc = doc
        self.assets = []

    def heading(self, text, level, number=None):
        p = self.doc.add_paragraph()
        pf = p.paragraph_format
        pf.space_before = Pt(12 if level == 1 else 8)
        pf.space_after = Pt(5 if level == 1 else 3)
        pf.keep_with_next = True
        if level == 1:
            if number:
                r = p.add_run(f"{number}　")
                set_run_font(r, HEAD_FONT, 17, True, ACCENT)
            r = p.add_run(text)
            set_run_font(r, HEAD_FONT, 17, True, INK)
            para_border(p, "bottom", "D8DCE3", 6)
        else:
            r = p.add_run(text)
            set_run_font(r, HEAD_FONT, 12, True, INK)
        return p

    def body(self, node, size=10.5, color=INK, space_after=4, indent_first=True,
             align=None, bold_all=False, shade_hex=None, border_hex=None):
        p = self.doc.add_paragraph()
        pf = p.paragraph_format
        pf.space_before = Pt(0)
        pf.space_after = Pt(space_after)
        pf.line_spacing_rule = WD_LINE_SPACING.MULTIPLE
        pf.line_spacing = 1.26
        if indent_first:
            pf.first_line_indent = Cm(0.74)
        if align:
            p.alignment = align
        if shade_hex:
            shade(p, shade_hex)
            pf.left_indent = Cm(0.3)
            pf.right_indent = Cm(0.3)
        if border_hex:
            para_border(p, "left", border_hex)
        inline_runs(p, node, size, color, bold_all)
        return p

    def bullets(self, ul, size=10.5):
        for li in ul.iter("li"):
            p = self.doc.add_paragraph(style="List Bullet")
            pf = p.paragraph_format
            pf.space_before = Pt(0)
            pf.space_after = Pt(2)
            pf.line_spacing_rule = WD_LINE_SPACING.MULTIPLE
            pf.line_spacing = 1.28
            pf.left_indent = Cm(0.75)
            inline_runs(p, li, size)

    def numbered(self, ol, size=10):
        for idx, li in enumerate(ol.iter("li"), 1):
            p = self.doc.add_paragraph()
            pf = p.paragraph_format
            pf.space_before = Pt(0)
            pf.space_after = Pt(1.5)
            pf.left_indent = Cm(1.0)
            pf.first_line_indent = Cm(-0.55)
            pf.line_spacing_rule = WD_LINE_SPACING.MULTIPLE
            pf.line_spacing = 1.2
            r = p.add_run(f"{idx}. ")
            set_run_font(r, BODY_FONT, size)
            inline_runs(p, li, size)

    def table(self, table_el):
        rows = table_el.findall(".//tr")
        if not rows:
            return
        ncols = max(len(r.findall("./th")) + len(r.findall("./td")) for r in rows)
        t = self.doc.add_table(rows=0, cols=ncols)
        t.style = "Table Grid"
        t.alignment = WD_TABLE_ALIGNMENT.CENTER
        t.autofit = True
        for tr in rows:
            cells = tr.findall("./th") + tr.findall("./td")
            if not cells:
                continue
            row = t.add_row()
            for i, cell in enumerate(cells[:ncols]):
                c = row.cells[i]
                c.text = ""
                p = c.paragraphs[0]
                pf = p.paragraph_format
                pf.space_before = Pt(1.2)
                pf.space_after = Pt(1.2)
                pf.line_spacing_rule = WD_LINE_SPACING.SINGLE
                classes = (cell.get("class") or "")
                if "r" in classes.split():
                    p.alignment = WD_ALIGN_PARAGRAPH.RIGHT
                is_head = cell.tag == "th"
                inline_runs(p, cell, 8.3, INK, is_head)
                if is_head:
                    shade(c, "EEF2F7")
        self.doc.add_paragraph().paragraph_format.space_after = Pt(4)

    def image(self, src, width_cm=15.2):
        path = (BASE / src).resolve()
        if not path.exists():
            return
        p = self.doc.add_paragraph()
        p.alignment = WD_ALIGN_PARAGRAPH.CENTER
        p.paragraph_format.space_before = Pt(3)
        p.paragraph_format.space_after = Pt(3)
        p.add_run().add_picture(str(path), width=Cm(width_cm))

    def caption(self, node):
        p = self.doc.add_paragraph()
        p.alignment = WD_ALIGN_PARAGRAPH.CENTER
        pf = p.paragraph_format
        pf.space_before = Pt(1)
        pf.space_after = Pt(6)
        inline_runs(p, node, 8.2, MUTED)

    # ---------- 通用遍历 ----------
    def walk(self, el):
        for node in list(el):
            if isinstance(node.tag, str):
                self.render(node)

    def render(self, node):
        tag = node.tag
        cls = (node.get("class") or "").split()

        if tag == "svg":
            if "architecture" in (node.get("class") or ""):
                self.image("assets-docx/architecture.png", 14.2)
            return

        if tag in ("script", "style"):
            return

        if tag == "h2":
            txt = clean(node.text_content())
            num, _, title = txt.partition(" · ")
            self.heading(title or txt, 1, num)
            return

        if tag == "h3":
            txt = clean(node.text_content())
            if txt:
                self.heading(txt, 2)
            return

        if tag == "h4":
            txt = clean(node.text_content())
            if txt:
                p = self.doc.add_paragraph()
                p.paragraph_format.space_before = Pt(6)
                p.paragraph_format.space_after = Pt(2)
                r = p.add_run(txt)
                set_run_font(r, HEAD_FONT, 10.5, True, INK)
            return

        if tag in ("p", "legend"):
            if not clean(node.text_content()):
                return
            if "lead" in cls:
                self.body(node, 10.5, INK, 4)
            elif "tiny" in cls or "caption" in cls:
                self.body(node, 8.2, MUTED, 4, indent_first=False)
            elif "small" in cls:
                self.body(node, 9, MUTED, 4, indent_first=False)
            else:
                self.body(node)
            return

        if tag == "ul":
            self.bullets(node)
            return

        if tag == "ol":
            self.numbered(node)
            return

        if tag == "table":
            self.table(node)
            return

        if tag == "figure":
            img = node.find(".//img")
            cap = node.find("figcaption")
            if img is not None:
                self.image(img.get("src"), 11.8)
            if cap is not None:
                self.caption(cap)
            return

        if tag == "img":
            self.image(node.get("src"), 11.8)
            return

        if tag == "div":
            if "note" in cls:
                self.body(node, 9, MUTED, 6, indent_first=False,
                          shade_hex="F5F7FA", border_hex="C0392B")
                return
            if "section-head" in cls:
                h2 = node.find(".//h2")
                eye = node.find(".//div[@class='eyebrow']")
                if h2 is not None:
                    num = ""
                    if eye is not None:
                        m = re.match(r"(\d{2})", clean(eye.text_content()) or "")
                        num = m.group(1) if m else ""
                    self.heading(clean(h2.text_content()), 1, num)
                return
            if "footer" in cls:
                return
            if "eyebrow" in cls or "kpi" in cls:
                return
            if "card" in cls:
                inner_h = node.find("h3")
                if inner_h is not None:
                    self.heading(clean(inner_h.text_content()), 3)
                for child in list(node):
                    if isinstance(child.tag, str) and child.tag != "h3":
                        self.render(child)
                return
            self.walk(node)
            return

        self.walk(node)


# ---------- 文档骨架 ----------
def build():
    doc = Document()

    style = doc.styles["Normal"]
    style.font.name = BODY_FONT
    style.font.size = Pt(10.5)
    style._element.rPr.rFonts.set(qn("w:eastAsia"), BODY_FONT)

    sec = doc.sections[0]
    sec.page_width = Cm(21.0)
    sec.page_height = Cm(29.7)
    sec.top_margin = Cm(2.2)
    sec.bottom_margin = Cm(2.0)
    sec.left_margin = Cm(2.3)
    sec.right_margin = Cm(2.3)

    # 页脚页码
    footer_p = sec.footer.paragraphs[0]
    footer_p.alignment = WD_ALIGN_PARAGRAPH.CENTER
    run = footer_p.add_run()
    fld = OxmlElement("w:fldSimple")
    fld.set(qn("w:instr"), "PAGE")
    run._r.addnext(fld)
    set_run_font(footer_p.add_run(""), BODY_FONT, 8.5, False, MUTED)

    b = Builder(doc)

    # ── 封面 ──
    p = doc.add_paragraph()
    p.paragraph_format.space_before = Pt(90)
    p.paragraph_format.space_after = Pt(2)
    r = p.add_run("HUAWEI ICT COMPETITION · 题目二 · 开放脑洞题")
    set_run_font(r, HEAD_FONT, 9, True, ACCENT)

    p = doc.add_paragraph()
    p.paragraph_format.space_after = Pt(2)
    r = p.add_run("SmartPress 智压")
    set_run_font(r, HEAD_FONT, 34, True, INK)

    p = doc.add_paragraph()
    p.paragraph_format.space_after = Pt(20)
    r = p.add_run("AI 内容感知的媒体压缩与闭环验证平台")
    set_run_font(r, HEAD_FONT, 13, False, MUTED)

    p = doc.add_paragraph()
    p.paragraph_format.space_after = Pt(6)
    para_border(p, "left", "C0392B", 24)
    p.paragraph_format.left_indent = Cm(0.5)
    r = p.add_run("让参数有依据，让画质有验证。")
    set_run_font(r, HEAD_FONT, 12, True, INK)

    p = doc.add_paragraph()
    p.paragraph_format.left_indent = Cm(0.5)
    p.paragraph_format.space_after = Pt(26)
    r = p.add_run("AI 看懂内容，FFmpeg 压到目标大小，并用 SSIM / VMAF 验证画质。")
    set_run_font(r, BODY_FONT, 10.5, False, MUTED)

    tbl = doc.add_table(rows=2, cols=3)
    tbl.autofit = True
    stats = [("90.48%", "未见集语义分类准确率（21 条，0 重叠）"),
             ("48 次", "六策略对照实测（全部真实执行）"),
             ("150 项", "自动化测试通过（含体积增大拦截）")]
    for i, (big, label) in enumerate(stats):
        c = tbl.cell(0, i)
        c.text = ""
        pp = c.paragraphs[0]
        pp.alignment = WD_ALIGN_PARAGRAPH.CENTER
        rr = pp.add_run(big)
        set_run_font(rr, HEAD_FONT, 15, True, ACCENT)
        c2 = tbl.cell(1, i)
        c2.text = ""
        pp2 = c2.paragraphs[0]
        pp2.alignment = WD_ALIGN_PARAGRAPH.CENTER
        rr2 = pp2.add_run(label)
        set_run_font(rr2, BODY_FONT, 8.2, False, MUTED)
        shade(c, "FAFBFC")
        shade(c2, "FAFBFC")

    p = doc.add_paragraph()
    p.paragraph_format.space_before = Pt(40)
    r = p.add_run("方案书 · v0.10.1 · 2026-11-30")
    set_run_font(r, BODY_FONT, 9, False, MUTED)
    p = doc.add_paragraph()
    r = p.add_run("在线体验 http://159.138.31.197　·　仓库 github.com/HoNSoN-137/smartpress")
    set_run_font(r, BODY_FONT, 9, False, MUTED)

    doc.add_page_break()

    # ── 正文 ──
    tree = LH.fromstring(SRC.read_text(encoding="utf-8"))
    sections = tree.xpath('//section[contains(@class,"page")]')
    for sec_el in sections:
        cls = sec_el.get("class") or ""
        if "cover" in cls:
            continue
        b.walk(sec_el)

    # 末尾多余分页删掉
    body = doc.element.body
    if len(body) > 2:
        last = body[-2]
        if last.tag == qn("w:p") and not "".join(last.itertext()).strip():
            body.remove(last)

    doc.save(OUT)
    print("已生成:", OUT)
    return OUT


if __name__ == "__main__":
    build()
