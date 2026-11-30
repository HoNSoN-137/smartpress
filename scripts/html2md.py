#!/usr/bin/env python3
"""把 SmartPress-方案书.html 的正文抽成 方案书.md（带指令）。

用法：
    python3 scripts/html2md.py [输入.html] [输出.md]
"""

import re
import sys
from pathlib import Path

from lxml import html as LH

SRC = Path(sys.argv[1] if len(sys.argv) > 1 else "SmartPress-方案书.html")
OUT = Path(sys.argv[2] if len(sys.argv) > 2 else "方案书.md")

CARD_KINDS = {"red", "blue", "green", "soft"}
NOTE_KINDS = {"red", "warn"}


def cls(el):
    return (el.get("class") or "").split()


def plain(el):
    """纯文本（用于 eyebrow / footer / title）"""
    if el is None:
        return ""
    t = el.text_content() or ""
    return re.sub(r"[ \t]+", " ", t).strip()


def inline(el):
    """保留 **粗体** 与 `代码` 的行内标记。"""
    if el is None:
        return ""
    parts = []

    def walk(node):
        if node.text:
            parts.append(node.text)
        for ch in node:
            if not isinstance(ch.tag, str):
                continue
            tag = ch.tag.lower()
            inner = []
            if tag in ("b", "strong"):
                inner = ["**"] + [ch.text or ""] + ["**"]
            elif tag == "code":
                inner = ["`"] + [ch.text or ""] + ["`"]
            elif tag in ("em", "i"):
                inner = ["*"] + [ch.text or ""] + ["*"]
            elif tag == "br":
                inner = ["\n"]
            else:
                inner = [ch.text or ""]
            parts.extend(inner)
            # 处理子元素的子节点（嵌套）
            for sub in ch:
                if isinstance(sub.tag, str):
                    if sub.tag in ("b", "strong"):
                        parts.append("**" + (sub.text or "") + "**")
                    elif sub.tag == "code":
                        parts.append("`" + (sub.text or "") + "`")
                    else:
                        parts.append(sub.text or "")
                    if sub.tail:
                        parts.append(sub.tail)
            if tag == "br":
                pass
            elif ch.tail:
                parts.append(ch.tail)

    walk(el)
    s = "".join(parts)
    s = s.replace("\u00a0", " ").replace("\u3000", " ")
    # 清理多余空白但不破坏换行
    s = "\n".join(re.sub(r"[ \t]+", " ", line).rstrip() for line in s.split("\n"))
    return s.strip()


def norm_md(s):
    """把 ** ** 中间不小心出现的换行修掉"""
    return re.sub(r"\*\*\s+|\s+\*\*", "**", s)


def render(el, depth=0):
    """把一个元素渲染成 markdown 片段列表。"""
    tag = (el.tag or "").lower() if isinstance(el.tag, str) else ""
    c = cls(el)

    if "section-no" in c or "eyebrow" in c or "footer" in c:
        return []
    if tag == "svg":
        if "architecture" in (el.get("class") or ""):
            return [":figure", ":::figure assets-docx/architecture.png width=175mm", "系统架构：六层与闭环数据流", ":::"][1:]
        return []
    if tag in ("script", "style"):
        return []

    if tag == "h3":
        t = inline(el)
        return [f"### {t}"] if t else []
    if tag == "h4":
        t = inline(el)
        return [f"#### {t}"] if t else []

    if tag in ("p", "legend"):
        t = inline(el)
        return [norm_md(t)] if t else []

    if tag == "ul":
        return [f"- {inline(li)}" for li in el.iter("li") if inline(li)]
    if tag == "ol":
        return [f"{i}. {inline(li)}" for i, li in enumerate(el.iter("li"), 1) if inline(li)]

    if tag == "table":
        rows = el.findall(".//tr")
        if not rows:
            return []
        grid = []
        for tr in rows:
            cells = tr.findall("./th") + tr.findall("./td")
            grid.append([re.sub(r"\s+", " ", inline(x)).replace("|", "\\|") for x in cells])
        head = grid[0]
        rest = grid[1:]
        widths = [
            max(3, len(head[i]), *(len(r[i]) for r in rest if i < len(r)))
            for i in range(len(head))
        ]
        lines = [
            "| " + " | ".join(head[i].ljust(widths[i]) for i in range(len(head))) + " |",
            "| " + " | ".join("-" * widths[i] for i in range(len(head))) + " |",
        ]
        for r in rest:
            lines.append(
                "| "
                + " | ".join((r[i] if i < len(r) else "").ljust(widths[i]) for i in range(len(head)))
                + " |"
            )
        return [":::table"] + lines + [":::"]

    if tag == "figure":
        img = el.find(".//img")
        cap = el.find("figcaption")
        src = img.get("src") if img is not None else ""
        style = (img.get("style") or "") if img is not None else ""
        mh = re.search(r"height:\s*([\d.]+)mm", style)
        mw = re.search(r"(?<!max-)width:\s*([\d.]+)mm", style)
        w = ""
        if mh:
            w = f" height={mh.group(1)}mm"
        elif mw:
            w = f" width={mw.group(1)}mm"
        return [f":::figure {src}{w}", inline(cap) if cap is not None else "", ":::"]

    if tag == "img":
        return [f":::figure {el.get('src')}", "", ":::"]

    if tag == "div":
        if "card" in c:
            kind = next((k for k in c if k in CARD_KINDS), "")
            out = [f":::card{(' ' + kind) if kind else ''}"]
            for ch in el:
                if isinstance(ch.tag, str):
                    out += render(ch, depth + 1)
            out.append(":::")
            return out

        if "note" in c:
            kind = next((k for k in c if k in NOTE_KINDS), "")
            body = inline(el)
            return [f":::note{(' ' + kind) if kind else ''}", norm_md(body), ":::"]

        for g in ("grid-2", "grid-3", "grid-4", "screens"):
            if g in c:
                out = [f":::{g}"]
                for ch in el:
                    if not isinstance(ch.tag, str):
                        continue
                    cc = cls(ch)
                    is_card = "card" in cc or "figure" in cc or ch.tag == "figure" \
                        or any(k in cc for k in ("grid-2", "grid-3", "grid-4", "screens", "kpi-strip"))
                    if ch.tag == "div" and not is_card:
                        out.append(":::col")
                        for sub in ch:
                            if isinstance(sub.tag, str):
                                out += render(sub, depth + 1)
                        out.append(":::")
                    else:
                        out += render(ch, depth + 1)
                out.append(":::")
                return out

        if "kpi-strip" in c:
            out = [":::kpi"]
            for k in el.findall(".//div[@class='kpi']"):
                b = k.find("b")
                big = plain(b) if b is not None else ""
                spans = [plain(s) for s in k.findall(".//span")]
                rest = "；".join([s for s in spans if s])
                out.append(f"{big} | {rest}")
            out.append(":::")
            return out

        if "chips" in c:
            items = [plain(s) for s in el.findall(".//span")]
            return [":::chips", " | ".join([i for i in items if i]), ":::"]

        if "one-liner" in c:
            return [f"> {norm_md(inline(el))}"]

        if "section-head" in c or "divider" in c:
            return []

        out = []
        for ch in el:
            if isinstance(ch.tag, str):
                out += render(ch, depth)
        return out

    out = []
    for ch in el:
        if isinstance(ch.tag, str):
            out += render(ch, depth)
    return out


def main():
    tree = LH.fromstring(SRC.read_text(encoding="utf-8"))
    sections = tree.xpath('//section[contains(@class,"page")]')

    blocks = []
    blocks.append(
        """<!--
  方案书正文源文件。改完依次运行：

    python3 scripts/md2html.py     # 生成 HTML
    node scripts/check-pages.mjs   # 检查溢出（必须先跑，否则内容会被无声裁掉）
    node scripts/render-pdf.mjs    # 出 PDF

  指令速查见 docs/编辑说明.md
-->
"""
    )

    for sec in sections:
        if "cover" in cls(sec):
            continue
        eye = sec.find(".//div[@class='eyebrow']")
        h2 = sec.find(".//h2")
        foot = sec.find(".//div[@class='footer']")

        blocks.append(":::section")
        if eye is not None:
            blocks.append(f"eyebrow: {plain(eye)}")
        if h2 is not None:
            blocks.append(f"title: {plain(h2)}")
        blocks.append(":::")
        blocks.append("")

        head = sec.find(".//div[@class='section-head']")
        for ch in sec:
            if not isinstance(ch.tag, str):
                continue
            if ch is head:
                continue
            for line in render(ch):
                blocks.append(line)
                if line == ":::" or line.startswith(":::"):
                    pass
            blocks.append("")

        if foot is not None:
            spans = [plain(s) for s in foot.findall("./span")]
            blocks.append(":::footer")
            blocks.append(" | ".join(spans))
            blocks.append(":::")
            blocks.append("")

    OUT.write_text("\n".join(blocks).rstrip() + "\n", encoding="utf-8")
    print(f"✓ 已生成 {OUT}（{len(blocks)} 行区块）")


if __name__ == "__main__":
    main()
