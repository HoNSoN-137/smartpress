#!/usr/bin/env python3
"""把 SmartPress 方案书 HTML 转成 Word，尽量复刻 PDF 的卡片式版式。"""

import re
from pathlib import Path

from lxml import html as LH
from docx import Document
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
MONO_FONT = "Courier New"

INK = RGBColor(0x15, 0x20, 0x33)
MUTED = RGBColor(0x66, 0x75, 0x8B)
RED = RGBColor(0xE6, 0x46, 0x4F)
RED_HEX = "E6464F"
BLUE_HEX = "315FD2"
GREEN_HEX = "138A62"
LINE_HEX = "DFE5EE"

CARD_STYLES = {
    "red":   ("FFF4F4", "F7D2D5", "E6464F"),
    "blue":  ("F2F6FF", "DBE5FF", "315FD2"),
    "green": ("F0FAF6", "D3EEE3", "138A62"),
    "soft":  ("F4F6FA", "F4F6FA", "C8D0DA"),
    "note":  ("F5F7FA", "F5F7FA", "C0392B"),
    "":      ("FFFFFF", "DFE5EE", "C8D0DA"),
}


# ────────────── 基础工具 ──────────────
def font(run, name, size=None, bold=None, color=None, italic=None):
    run.font.name = name
    rPr = run._element.get_or_add_rPr()
    rf = rPr.find(qn("w:rFonts"))
    if rf is None:
        rf = OxmlElement("w:rFonts")
        rPr.append(rf)
    rf.set(qn("w:eastAsia"), name)
    rf.set(qn("w:ascii"), name)
    rf.set(qn("w:hAnsi"), name)
    if size is not None:
        run.font.size = Pt(size)
    if bold is not None:
        run.bold = bold
    if italic is not None:
        run.italic = italic
    if color is not None:
        run.font.color.rgb = color


def shade_el(el, fill):
    """给段落/单元格/文字加底纹。"""
    target = el._p.get_or_add_pPr() if hasattr(el, "_p") else el._tc.get_or_add_tcPr()
    shd = OxmlElement("w:shd")
    shd.set(qn("w:val"), "clear")
    shd.set(qn("w:color"), "auto")
    shd.set(qn("w:fill"), fill)
    target.append(shd)


def run_shade(run, fill):
    rPr = run._element.get_or_add_rPr()
    shd = OxmlElement("w:shd")
    shd.set(qn("w:val"), "clear")
    shd.set(qn("w:color"), "auto")
    shd.set(qn("w:fill"), fill)
    rPr.append(shd)


def set_cell_border(cell, **kw):
    tcPr = cell._tc.get_or_add_tcPr()
    borders = tcPr.find(qn("w:tcBorders"))
    if borders is None:
        borders = OxmlElement("w:tcBorders")
        tcPr.append(borders)
    for edge in ("top", "left", "bottom", "right"):
        if edge in kw:
            spec = kw[edge]
            el = borders.find(qn(f"w:{edge}"))
            if el is None:
                el = OxmlElement(f"w:{edge}")
                borders.append(el)
            v = spec.get("val", "single")
            el.set(qn("w:val"), "nil" if v in ("none", "nil") else v)
            el.set(qn("w:sz"), str(spec.get("sz", 8)))
            el.set(qn("w:space"), "0")
            el.set(qn("w:color"), spec.get("color", LINE_HEX))


def no_borders(table):
    """彻底去掉表格边框（按 OOXML 顺序插入 tblBorders）。"""
    tblPr = table._tbl.tblPr
    for old in tblPr.findall(qn("w:tblBorders")):
        tblPr.remove(old)
    borders = OxmlElement("w:tblBorders")
    for edge in ("top", "left", "bottom", "right", "insideH", "insideV"):
        el = OxmlElement(f"w:{edge}")
        el.set(qn("w:val"), "nil")
        borders.append(el)
    ref = tblPr.find(qn("w:shd"))
    if ref is None:
        ref = tblPr.find(qn("w:tblLayout"))
    if ref is None:
        ref = tblPr.find(qn("w:tblLook"))
    if ref is not None:
        ref.addprevious(borders)
    else:
        tblPr.append(borders)


def cell_margins(cell, top=60, bottom=60, left=110, right=110):
    tcPr = cell._tc.get_or_add_tcPr()
    mar = OxmlElement("w:tcMar")
    for name, val in (("top", top), ("left", left), ("bottom", bottom), ("right", right)):
        el = OxmlElement(f"w:{name}")
        el.set(qn("w:w"), str(val))
        el.set(qn("w:type"), "dxa")
        mar.append(el)
    tcPr.append(mar)


def clear_cell(cell):
    cell.text = ""
    return cell.paragraphs[0]


def pfmt(p, before=0, after=3, line=1.22, indent=0, first=0, keep=False, align=None):
    pf = p.paragraph_format
    pf.space_before = Pt(before)
    pf.space_after = Pt(after)
    pf.line_spacing_rule = WD_LINE_SPACING.MULTIPLE
    pf.line_spacing = line
    if indent:
        pf.left_indent = Cm(indent)
    if first:
        pf.first_line_indent = Cm(first)
    if keep:
        pf.keep_with_next = True
    if align is not None:
        p.alignment = align
    return p


def clean(node_or_text):
    t = node_or_text if isinstance(node_or_text, str) else (node_or_text.text_content() or "")
    t = re.sub(r"<br\s*/?>", " ", t)
    t = re.sub(r"<[^>]+>", "", t)
    t = t.replace("\u00a0", " ").replace("\u3000", " ")
    return re.sub(r"[ \t]+", " ", t).strip()


def inline(paragraph, node, size, color=INK, bold=False, italic=False):
    def walk(el, b, mono, it):
        if el.text:
            r = paragraph.add_run(el.text)
            font(r, MONO_FONT if mono else BODY_FONT, size, b, color, it)
        for ch in el:
            if not isinstance(ch.tag, str):
                continue
            tag = ch.tag
            if tag == "br":
                paragraph.add_run().add_break()
            elif tag in ("b", "strong"):
                walk(ch, True, mono, it)
            elif tag == "code":
                walk(ch, b, True, it)
            elif tag in ("em", "i"):
                walk(ch, b, mono, True)
            else:
                walk(ch, b, mono, it)
            if ch.tail:
                r = paragraph.add_run(ch.tail)
                font(r, MONO_FONT if mono else BODY_FONT, size, b, color, it)
    walk(node, bold, False, italic)


# ────────────── 构建器 ──────────────
class Doc:
    def __init__(self, document):
        self.d = document
        self.page_w = 16.4  # cm 可用宽度

    # 段落级
    def para(self, node, size=10, color=INK, after=3.5, indent=True, align=None):
        p = self.d.add_paragraph()
        pfmt(p, after=after, indent=0.62 if indent else 0, first=0.62 if indent else 0,
             align=align)
        inline(p, node, size, color)
        return p

    def section_head(self, number, title):
        p = self.d.add_paragraph()
        pfmt(p, before=4, after=12, keep=True)
        pPr = p._p.get_or_add_pPr()
        bdr = OxmlElement("w:pBdr")
        bottom = OxmlElement("w:bottom")
        bottom.set(qn("w:val"), "single")
        bottom.set(qn("w:sz"), "10")
        bottom.set(qn("w:space"), "6")
        bottom.set(qn("w:color"), LINE_HEX)
        bdr.append(bottom)
        pPr.append(bdr)
        if number:
            r = p.add_run(f"{number}  ")
            font(r, HEAD_FONT, 20, True, RED)
        r = p.add_run(title)
        font(r, HEAD_FONT, 17.5, True, INK)
        return p

    def h3(self, node, size=11.5):
        p = self.d.add_paragraph()
        pfmt(p, before=8, after=2.5, keep=True)
        txt = clean(node)
        r = p.add_run(txt)
        font(r, HEAD_FONT, size, True, INK)
        return p

    def chips(self, items):
        t = self.d.add_table(rows=1, cols=len(items))
        t.style = None
        no_borders(t)
        for i, txt in enumerate(items):
            c = t.cell(0, i)
            c.width = Cm(self.page_w / len(items))
            cell_margins(c, 40, 40, 70, 70)
            set_cell_border(c, top={"sz": 6, "color": "DCE2EC"},
                            bottom={"sz": 6, "color": "DCE2EC"},
                            left={"sz": 6, "color": "DCE2EC"},
                            right={"sz": 6, "color": "DCE2EC"})
            shade_el(c, "F4F7FB")
            p = clear_cell(c)
            pfmt(p, after=0, align=WD_ALIGN_PARAGRAPH.CENTER)
            r = p.add_run(txt)
            font(r, BODY_FONT, 7.6, False, RGBColor(0x36, 0x45, 0x5C))
        self.d.add_paragraph().paragraph_format.space_after = Pt(2)

    def card(self, node, kind):
        fill, border, accent = CARD_STYLES.get(kind, CARD_STYLES[""])
        t = self.d.add_table(rows=1, cols=1)
        t.autofit = False
        c = t.cell(0, 0)
        c.width = Cm(self.page_w)
        no_borders(t)
        shade_el(c, fill)
        cell_margins(c, 90, 90, 150, 130)
        set_cell_border(c, left={"sz": 24, "color": accent},
                        top={"sz": 4, "color": border},
                        bottom={"sz": 4, "color": border},
                        right={"sz": 4, "color": border})
        t.style = None
        BLOCK = {"p", "h3", "h4", "ul", "ol", "table", "figure", "div"}
        has_block = any(isinstance(k.tag, str) and k.tag in BLOCK for k in node)
        if has_block:
            self._fill_cell(c, node, first_para=True)
        else:
            p = clear_cell(c)
            pfmt(p, after=0, line=1.22)
            inline(p, node, 8.8, INK)
        self.d.add_paragraph().paragraph_format.space_after = Pt(2)

    def _fill_cell(self, cell, node, first_para=False):
        """把 node 的子元素写进单元格。"""
        started = False

        if node.tag == "figure":
            img = node.find(".//img")
            cap = node.find("figcaption")
            if img is not None:
                path = (BASE / img.get("src")).resolve()
                if path.exists():
                    p = cell.paragraphs[0]
                    started = True
                    pfmt(p, after=1, align=WD_ALIGN_PARAGRAPH.CENTER)
                    p.add_run().add_picture(str(path), width=Cm(7.15))
            if cap is not None:
                p = cell.paragraphs[0] if not started else cell.add_paragraph()
                pfmt(p, after=0, align=WD_ALIGN_PARAGRAPH.CENTER)
                inline(p, cap, 7.2, MUTED)
            return

        # 卡片开头的裸文本或 <b> 作为粗体小标题
        lead = (node.text or "").strip()
        if lead:
            p = cell.paragraphs[0]
            started = True
            pfmt(p, after=1.5)
            r = p.add_run(lead)
            font(r, HEAD_FONT, 9.6, True, INK)

        for ch in node:
            if not isinstance(ch.tag, str) or ch.tag in ("script", "style", "svg"):
                continue
            if ch.tag in ("b", "strong") and not started:
                p = cell.paragraphs[0]
                started = True
                pfmt(p, after=1.5)
                r = p.add_run(clean(ch))
                font(r, HEAD_FONT, 9.6, True, INK)
                continue
            if ch.tag in ("h3", "h4"):
                p = cell.paragraphs[0] if not started else cell.add_paragraph()
                started = True
                pfmt(p, before=0 if not started else 6, after=2)
                r = p.add_run(clean(ch))
                font(r, HEAD_FONT, 10.5, True, INK)
                continue
            if ch.tag in ("p", "legend"):
                if not clean(ch):
                    continue
                cls = (ch.get("class") or "")
                size = 8.6 if ("tiny" in cls or "small" in cls) else 9.2
                col = MUTED if ("tiny" in cls or "small" in cls) else INK
                p = cell.paragraphs[0] if not started else cell.add_paragraph()
                started = True
                pfmt(p, after=2.5, line=1.2)
                inline(p, ch, size, col)
                continue
            if ch.tag in ("ul", "ol"):
                for li in ch.iter("li"):
                    p = cell.paragraphs[0] if not started else cell.add_paragraph()
                    started = True
                    pfmt(p, after=1.5, indent=0.35, first=-0.3, line=1.18)
                    r = p.add_run("· ")
                    font(r, BODY_FONT, 9, True, RED)
                    inline(p, li, 9, INK)
                continue
            if ch.tag == "table":
                self._cell_table(cell, ch, size=8)
                continue
            if ch.tag == "figure":
                img = ch.find(".//img")
                cap = ch.find("figcaption")
                if img is not None:
                    path = (BASE / img.get("src")).resolve()
                    if path.exists():
                        p = cell.paragraphs[0] if not started else cell.add_paragraph()
                        started = True
                        pfmt(p, after=1, align=WD_ALIGN_PARAGRAPH.CENTER)
                        p.add_run().add_picture(str(path), width=Cm(7.15))
                if cap is not None:
                    p = cell.paragraphs[0] if not started else cell.add_paragraph()
                    started = True
                    pfmt(p, after=0, align=WD_ALIGN_PARAGRAPH.CENTER)
                    inline(p, cap, 7.2, MUTED)
                continue

    def _cell_table(self, cell, table_el, size=8):
        rows = table_el.findall(".//tr")
        if not rows:
            return
        ncols = max(len(r.findall("./th")) + len(r.findall("./td")) for r in rows)
        inner = cell.add_table(rows=0, cols=ncols)
        inner.style = "Table Grid"
        inner.autofit = True
        for tr in rows:
            cells = tr.findall("./th") + tr.findall("./td")
            if not cells:
                continue
            row = inner.add_row()
            for i, cel in enumerate(cells[:ncols]):
                cc = row.cells[i]
                p = clear_cell(cc)
                pfmt(p, after=1, line=1.1,
                     align=WD_ALIGN_PARAGRAPH.RIGHT if "r" in (cel.get("class") or "").split() else None)
                inline(p, cel, size, INK, bold=(cel.tag == "th"))
                if cel.tag == "th":
                    shade_el(cc, "E9EFF7")
                cell_margins(cc, 30, 30, 70, 70)

    def grid(self, node, ncols):
        """把 grid-N 里的子卡片并排放进无边框表格。"""
        kids = [k for k in node if isinstance(k.tag, str)
                and k.tag in ("div", "figure", "p")]
        if not kids:
            return
        if len(kids) == 1:
            self.render(kids[0])
            return
        t = self.d.add_table(rows=1, cols=min(ncols, len(kids)))
        t.style = None
        no_borders(t)
        t.autofit = False
        cw = Cm(self.page_w / min(ncols, len(kids)))
        for i, kid in enumerate(kids[:ncols]):
            c = t.cell(0, i)
            c.width = cw
            cell_margins(c, 0, 0, 60, 60)
            self._fill_cell(c, kid, first_para=True)
        self.d.add_paragraph().paragraph_format.space_after = Pt(2)

    def table(self, el):
        rows = el.findall(".//tr")
        if not rows:
            return
        ncols = max(len(r.findall("./th")) + len(r.findall("./td")) for r in rows)
        t = self.d.add_table(rows=0, cols=ncols)
        t.style = "Table Grid"
        t.alignment = WD_TABLE_ALIGNMENT.CENTER
        for tr in rows:
            cells = tr.findall("./th") + tr.findall("./td")
            if not cells:
                continue
            row = t.add_row()
            for i, cel in enumerate(cells[:ncols]):
                cc = row.cells[i]
                p = clear_cell(cc)
                pfmt(p, after=1.2, line=1.12,
                     align=WD_ALIGN_PARAGRAPH.RIGHT if "r" in (cel.get("class") or "").split() else None)
                inline(p, cel, 8.2, INK, bold=(cel.tag == "th"))
                if cel.tag == "th":
                    shade_el(cc, "EEF2F7")
                cell_margins(cc, 35, 35, 80, 80)
        self.d.add_paragraph().paragraph_format.space_after = Pt(3)

    def image(self, src, width):
        path = (BASE / src).resolve()
        if not path.exists():
            return
        p = self.d.add_paragraph()
        pfmt(p, before=3, after=2, align=WD_ALIGN_PARAGRAPH.CENTER)
        p.add_run().add_picture(str(path), width=Cm(width))

    def caption(self, node):
        p = self.d.add_paragraph()
        pfmt(p, after=6, align=WD_ALIGN_PARAGRAPH.CENTER)
        inline(p, node, 7.8, MUTED)

    # 遍历
    def render(self, node):
        tag = node.tag
        cls = (node.get("class") or "").split()

        if tag == "svg":
            if "architecture" in (node.get("class") or ""):
                self.image("assets-docx/architecture.png", 15.0)
            return
        if tag in ("script", "style"):
            return

        if tag == "h2":
            self.section_head("", clean(node))
            return
        if tag == "h3":
            if clean(node):
                self.h3(node)
            return
        if tag == "h4":
            p = self.d.add_paragraph()
            pfmt(p, before=5, after=1, keep=True)
            r = p.add_run(clean(node))
            font(r, HEAD_FONT, 9.8, True, INK)
            return

        if tag in ("p", "legend"):
            if not clean(node):
                return
            if "lead" in cls:
                self.para(node, 10.2, INK, 4)
            elif "tiny" in cls or "caption" in cls:
                self.para(node, 7.8, MUTED, 3, indent=False)
            elif "small" in cls:
                self.para(node, 8.6, MUTED, 3, indent=False)
            else:
                self.para(node, 9.6, INK, 3.5)
            return

        if tag == "ul":
            for li in node.iter("li"):
                p = self.d.add_paragraph()
                pfmt(p, after=2, indent=0.75, first=-0.32)
                r = p.add_run("· ")
                font(r, BODY_FONT, 9.6, True, RED)
                inline(p, li, 9.6, INK)
            return

        if tag == "ol":
            for i, li in enumerate(node.iter("li"), 1):
                p = self.d.add_paragraph()
                pfmt(p, after=1.5, indent=0.95, first=-0.45, line=1.15)
                r = p.add_run(f"{i}. ")
                font(r, BODY_FONT, 8.6)
                inline(p, li, 8.6, INK)
            return

        if tag == "table":
            self.table(node)
            return

        if tag == "figure":
            img = node.find(".//img")
            cap = node.find("figcaption")
            if img is not None:
                self.image(img.get("src"), 11.5)
            if cap is not None:
                self.caption(cap)
            return
        if tag == "img":
            self.image(node.get("src"), 11.5)
            return

        if tag == "div":
            if "note" in cls:
                self.card(node, "note")
                return
            if "section-head" in cls:
                h2 = node.find(".//h2")
                eye = node.find(".//div[@class='eyebrow']")
                num = ""
                if eye is not None:
                    m = re.match(r"(\d{2})", clean(eye) or "")
                    num = m.group(1) if m else ""
                if h2 is not None:
                    self.section_head(num, clean(h2))
                return
            if "footer" in cls or "eyebrow" in cls or "kpi" in cls:
                return
            if "card" in cls:
                kind = next((k for k in cls if k in CARD_STYLES), "")
                self.card(node, kind)
                return
            if "kpi-strip" in cls:
                self.grid(node, 4)
                return
            if "screens" in cls:
                self.grid(node, 2)
                return
            if "grid-2" in cls:
                self.grid(node, 2)
                return
            if "grid-3" in cls:
                self.grid(node, 3)
                return
            if "grid-4" in cls:
                self.grid(node, 4)
                return
            self.walk(node)
            return

        self.walk(node)

    def walk(self, el):
        for node in list(el):
            if isinstance(node.tag, str):
                self.render(node)


# ────────────── 文档骨架 ──────────────
def build():
    doc = Document()
    st = doc.styles["Normal"]
    st.font.name = BODY_FONT
    st.font.size = Pt(9.6)
    st.element.rPr.rFonts.set(qn("w:eastAsia"), BODY_FONT)

    sec = doc.sections[0]
    sec.page_width, sec.page_height = Cm(21.0), Cm(29.7)
    sec.top_margin, sec.bottom_margin = Cm(1.9), Cm(1.7)
    sec.left_margin, sec.right_margin = Cm(2.3), Cm(2.3)

    fp = sec.footer.paragraphs[0]
    fp.alignment = WD_ALIGN_PARAGRAPH.CENTER
    fld = OxmlElement("w:fldSimple")
    fld.set(qn("w:instr"), "PAGE")
    fp._p.append(fld)
    for r in fp.runs:
        font(r, BODY_FONT, 8.5, False, MUTED)

    D = Doc(doc)

    # 封面
    p = doc.add_paragraph()
    pfmt(p, before=110, after=4)
    r = p.add_run("HUAWEI ICT COMPETITION  ·  题目二  ·  开放脑洞题")
    font(r, HEAD_FONT, 9, True, RED)

    p = doc.add_paragraph()
    pfmt(p, after=2)
    r = p.add_run("SmartPress 智压")
    font(r, HEAD_FONT, 36, True, INK)

    p = doc.add_paragraph()
    pfmt(p, after=18)
    r = p.add_run("AI 内容感知的媒体压缩与闭环验证平台")
    font(r, HEAD_FONT, 13, False, MUTED)

    t = doc.add_table(rows=1, cols=1)
    t.autofit = False
    c = t.cell(0, 0)
    c.width = Cm(16.4)
    no_borders(t)
    set_cell_border(c, left={"sz": 30, "color": RED_HEX})
    cell_margins(c, 120, 120, 200, 140)
    shade_el(c, "FBFBFC")
    p = clear_cell(c)
    pfmt(p, after=2)
    r = p.add_run("让参数有依据，让画质有验证。")
    font(r, HEAD_FONT, 13, True, INK)
    p = c.add_paragraph()
    pfmt(p, after=0)
    r = p.add_run("AI 看懂内容，FFmpeg 压到目标大小，并用 SSIM / VMAF 验证画质。")
    font(r, BODY_FONT, 10, False, MUTED)

    doc.add_paragraph().paragraph_format.space_after = Pt(26)

    stats = [("90.48%", "未见集语义分类准确率\n21 条视频，0 重叠"),
             ("48 次", "六策略对照实测\n全部真实执行，零模拟"),
             ("150 项", "自动化测试通过\n含体积增大拦截")]
    st_tbl = doc.add_table(rows=1, cols=3)
    no_borders(st_tbl)
    for i, (big, label) in enumerate(stats):
        cc = st_tbl.cell(0, i)
        cc.width = Cm(5.4)
        shade_el(cc, "F4F7FB")
        cell_margins(cc, 140, 140, 160, 160)
        set_cell_border(cc, top={"sz": 6, "color": "DCE2EC"},
                        bottom={"sz": 6, "color": "DCE2EC"},
                        left={"sz": 6, "color": "DCE2EC"},
                        right={"sz": 6, "color": "DCE2EC"})
        p = clear_cell(cc)
        pfmt(p, after=2)
        r = p.add_run(big)
        font(r, HEAD_FONT, 17, True, RED)
        for line in label.split("\n"):
            p = cc.add_paragraph()
            pfmt(p, after=0, line=1.1)
            r = p.add_run(line)
            font(r, BODY_FONT, 7.6, False, MUTED)

    p = doc.add_paragraph()
    pfmt(p, before=40, after=2)
    r = p.add_run("方案书  ·  v0.10.1  ·  2026-11-30")
    font(r, BODY_FONT, 9, False, MUTED)
    p = doc.add_paragraph()
    r = p.add_run("在线体验  http://159.138.31.197　·　仓库  github.com/HoNSoN-137/smartpress")
    font(r, BODY_FONT, 9, False, MUTED)

    doc.add_page_break()

    tree = LH.fromstring(SRC.read_text(encoding="utf-8"))
    for s in tree.xpath('//section[contains(@class,"page")]'):
        if "cover" in (s.get("class") or ""):
            continue
        has_content = False
        for node in list(s):
            if not isinstance(node.tag, str):
                continue
            if "footer" in (node.get("class") or ""):
                continue
            D.render(node)
            has_content = True
        if has_content:
            doc.add_page_break()

    body = doc.element.body
    while len(body) > 2:
        last = body[-1]
        prev = body[-2]
        if prev.tag == qn("w:p") and not "".join(prev.itertext()).strip():
            body.remove(prev)
        else:
            break

    doc.save(OUT)
    print("已生成:", OUT)


if __name__ == "__main__":
    build()
