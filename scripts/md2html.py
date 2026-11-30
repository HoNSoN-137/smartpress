#!/usr/bin/env python3
"""把 方案书.md 生成为 SmartPress-方案书.html（套用固定模板）。

用法：
    python3 scripts/md2html.py [输入.md] [输出.html] [模板.html]
"""

import html
import re
import sys
from pathlib import Path

MD = Path(sys.argv[1] if len(sys.argv) > 1 else "方案书.md")
OUT = Path(sys.argv[2] if len(sys.argv) > 2 else "SmartPress-方案书.html")
TPL = Path(sys.argv[3] if len(sys.argv) > 3 else "docs/proposal/template.html")

ESC = str.maketrans({"&": "&amp;", "<": "&lt;", ">": "&gt;"})


def esc(s):
    return s.translate(ESC)


def inline(s):
    """**粗体** -> <b>，`code` -> <code>"""
    out = esc(s)
    out = re.sub(r"\*\*(.+?)\*\*", r"<b>\1</b>", out)
    out = re.sub(r"`(.+?)`", r"<code>\1</code>", out)
    out = re.sub(r"(?<![*\w])\*([^*]+?)\*(?![*\w])", r"<em>\1</em>", out)
    return out


def parse_table(lines):
    rows = []
    for ln in lines:
        ln = ln.strip()
        if not ln.startswith("|"):
            continue
        cells = [c.strip() for c in ln.strip("|").split("|")]
        if all(re.fullmatch(r":?-{2,}:?", c) for c in cells if c):
            continue
        rows.append(cells)
    if not rows:
        return ""
    head, body = rows[0], rows[1:]
    ncol = len(head)
    out = ['<table class="table-tight">', "<thead><tr>"]
    for c in head:
        out.append(f"<th>{inline(c)}</th>")
    out.append("</tr></thead><tbody>")
    for r in body:
        out.append("<tr>")
        for i in range(ncol):
            c = r[i] if i < len(r) else ""
            # 纯数字列右对齐
            cls_attr = ' class="r"' if re.fullmatch(r"[\d,.\u2212\-+%]+", c) and c else ""
            out.append(f"<td{cls_attr}>{inline(c)}</td>")
        out.append("</tr>")
    out.append("</tbody></table>")
    return "\n".join(out)


class Builder:
    def __init__(self):
        self.out = []
        self.stack = []

    # ---------- 块 ----------
    def section(self, meta):
        eye = meta.get("eyebrow", "")
        title = meta.get("title", "")
        no = re.match(r"(\d+)", eye)
        no = no.group(1) if no else ""
        self.out.append('<section class="page">')
        self.out.append('  <div class="section-head">')
        self.out.append('    <div>')
        self.out.append(f'      <div class="eyebrow">{esc(eye)}</div>')
        self.out.append(f"      <h2>{inline(title)}</h2>")
        self.out.append("    </div>")
        self.out.append(f'    <div class="section-no">{no}</div>')
        self.out.append("  </div>")
        self.out.append("")

    def close_section(self):
        self.out.append("</section>")
        self.out.append("")

    def open(self, tag_html):
        self.out.append(tag_html)

    def close(self, tag):
        self.out.append(f"</{tag}>")

    def paragraph(self, text, cls=""):
        attr = f' class="{cls}"' if cls else ""
        self.out.append(f"<p{attr}>{inline(text)}</p>")

    def one_liner(self, text):
        self.out.append(f'<div class="one-liner">{inline(text)}</div>')

    def h3(self, text):
        self.out.append(f"<h3>{inline(text)}</h3>")

    def h4(self, text):
        self.out.append(f"<h4>{inline(text)}</h4>")

    def md_list(self, items, ordered=False):
        tag = "ol" if ordered else "ul"
        cls = ' class="checklist"' if not ordered else ' class="ref-list"'
        self.out.append(f"<{tag}{cls}>")
        for it in items:
            self.out.append(f"  <li>{inline(it)}</li>")
        self.out.append(f"</{tag}>")

    def table(self, lines):
        self.out.append(parse_table(lines))

    def figure(self, arg, caption):
        src, *rest = arg.split()
        style = "width:100%"
        for r in rest:
            m = re.match(r"(width|height)=([\d.]+)mm", r)
            if m:
                if m.group(1) == "width":
                    style = f"width:{m.group(2)}mm;margin:0 auto"
                else:
                    style = f"height:{m.group(2)}mm;width:auto;max-width:100%"
        self.out.append('<figure style="margin:2mm 0">')
        self.out.append(
            f'  <img src="{esc(src)}" alt="" style="{style};display:block;margin:0 auto;border:1px solid var(--line);border-radius:6px">'
        )
        if caption.strip():
            self.out.append(f'  <figcaption class="tiny">{inline(caption)}</figcaption>')
        self.out.append("</figure>")

    def kpi(self, lines):
        self.out.append('<div class="kpi-strip">')
        for ln in lines:
            big, _, rest = ln.partition("|")
            self.out.append(
                f'  <div class="kpi"><b>{inline(big.strip())}</b><span class="small">{inline(rest.strip())}</span></div>'
            )
        self.out.append("</div>")

    def chips(self, line):
        self.out.append('<div class="chips">')
        for part in line.split("|"):
            if part.strip():
                self.out.append(f'  <span class="chip">{inline(part.strip())}</span>')
        self.out.append("</div>")

    def footer(self, line):
        left, _, right = line.partition("|")
        self.out.append(
            f'  <div class="footer"><span>{inline(left.strip())}</span><span>{inline(right.strip())}</span></div>'
        )


def convert(md_text):
    lines = md_text.split("\n")

    body = []
    in_comment = False
    for ln in lines:
        if ln.strip().startswith("<!--"):
            in_comment = True
            continue
        if in_comment:
            if "-->" in ln:
                in_comment = False
            continue
        body.append(ln)

    b = Builder()
    stack = []          # 每个未闭合容器的结束标签
    i, n = 0, len(body)

    def collect_until_close(start):
        """收集到下一个 ::: 之前的行，返回 (内容行, 下一行索引)"""
        buf = []
        j = start
        while j < n and body[j].strip() != ":::":
            if body[j].strip():
                buf.append(body[j].strip())
            j += 1
        return buf, j + 1

    while i < n:
        stripped = body[i].strip()

        if not stripped:
            i += 1
            continue

        m = re.match(r"^:::(\S+)(.*)$", stripped)
        if m:
            name, arg = m.group(1), m.group(2).strip()

            if name == "section":
                # 先关闭上一节（若仍有未闭合容器，说明 MD 漏了 :::）
                if len(stack) > 1:
                    print(f"⚠ 第 {i+1} 行前一节有 {len(stack)-1} 个未闭合容器，已自动补齐", file=sys.stderr)
                while stack:
                    b.out.append(stack.pop())
                meta = {}
                j = i + 1
                while j < n and body[j].strip() != ":::":
                    kv = body[j].strip()
                    if ":" in kv:
                        k, _, v = kv.partition(":")
                        meta[k.strip()] = v.strip()
                    j += 1
                b.section(meta)
                stack.append("</section>")
                i = j + 1
                continue

            if name == "col":
                b.out.append("<div>")
                stack.append("</div>")
                i += 1
                continue

            if name in ("grid-2", "grid-3", "grid-4", "screens"):
                b.out.append(f'<div class="{name}">')
                stack.append("</div>")
                i += 1
                continue

            if name == "card":
                b.out.append(f'<div class="card{(" " + arg) if arg else ""}">')
                stack.append("</div>")
                i += 1
                continue

            if name == "note":
                buf, i = collect_until_close(i + 1)
                cls = f"note{(' ' + arg) if arg else ''}"
                b.out.append(f'<div class="{cls}">{inline(" ".join(buf))}</div>')
                continue

            if name == "table":
                buf, i = collect_until_close(i + 1)
                b.table(buf)
                continue

            if name == "figure":
                buf, i = collect_until_close(i + 1)
                b.figure(arg, " ".join(buf))
                continue

            if name == "kpi":
                buf, i = collect_until_close(i + 1)
                b.kpi(buf)
                continue

            if name == "chips":
                buf, i = collect_until_close(i + 1)
                b.chips(" | ".join(buf))
                continue

            if name == "footer":
                buf, i = collect_until_close(i + 1)
                b.footer(" ".join(buf))
                continue

            b.out.append(esc(stripped))
            i += 1
            continue

        if stripped == ":::":
            if stack:
                b.out.append(stack.pop())
            i += 1
            continue

        if stripped.startswith(">"):
            b.one_liner(stripped.lstrip("> ").strip())
            i += 1
            continue

        if stripped.startswith("#### "):
            b.h4(stripped[5:].strip())
            i += 1
            continue
        if stripped.startswith("### "):
            b.h3(stripped[4:].strip())
            i += 1
            continue
        if stripped.startswith("## "):
            b.h3(stripped[3:].strip())
            i += 1
            continue

        if re.match(r"^[-*]\s+", stripped):
            items = []
            while i < n and re.match(r"^[-*]\s+", body[i].strip()):
                items.append(re.sub(r"^[-*]\s+", "", body[i].strip()))
                i += 1
            b.md_list(items, ordered=False)
            continue

        if re.match(r"^\d+\.\s+", stripped):
            items = []
            while i < n and re.match(r"^\d+\.\s+", body[i].strip()):
                items.append(re.sub(r"^\d+\.\s+", "", body[i].strip()))
                i += 1
            b.md_list(items, ordered=True)
            continue

        buf = [stripped]
        i += 1
        while i < n:
            nxt = body[i].strip()
            if not nxt or nxt.startswith(":::") or nxt.startswith("#") or nxt.startswith(">") \
                    or re.match(r"^[-*]\s+", nxt) or re.match(r"^\d+\.\s+", nxt):
                break
            buf.append(nxt)
            i += 1
        b.paragraph(" ".join(buf))

    if len(stack) > 1:
        print(f"⚠ 文末仍有 {len(stack)-1} 个未闭合容器，已自动补齐", file=sys.stderr)
    while stack:
        b.out.append(stack.pop())

    return "\n".join(b.out)


def main():
    md_text = MD.read_text(encoding="utf-8")
    content = convert(md_text)
    tpl = TPL.read_text(encoding="utf-8")
    if "<!--CONTENT-->" not in tpl:
        raise SystemExit("模板缺少 <!--CONTENT--> 占位符")
    html_out = tpl.replace("<!--CONTENT-->", content)
    OUT.write_text(html_out, encoding="utf-8")
    print(f"✓ 已生成 {OUT}（{len(html_out)} 字符）")


if __name__ == "__main__":
    main()
