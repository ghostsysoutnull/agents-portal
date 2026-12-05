#!/usr/bin/env python3
"""Convert Markdown files to standalone HTML files (no external resources).

Usage: python3 tools/md-to-html.py [path ...]
Each path is a .md file or a folder (searched recursively). With no
arguments, every .md file under docs/ in the project root is converted.
name.md -> name.html in the same folder. Relative .md links become .html.
"""
import html
import re
import sys
from pathlib import Path

from markdown_it import MarkdownIt

ROOT = Path(__file__).resolve().parent.parent

CSS = """
:root { color-scheme: light dark; --bg:#fff; --fg:#1f2328; --muted:#59636e;
  --line:#d1d9e0; --tint:#f3f5f7; --link:#0969da; }
@media (prefers-color-scheme: dark) {
  :root { --bg:#14181d; --fg:#e3e8ee; --muted:#9aa5b1; --line:#3a424c;
    --tint:#1f252c; --link:#58a6ff; } }
body { background:var(--bg); color:var(--fg); margin:0; padding:2rem 1rem;
  font:1rem/1.65 system-ui,-apple-system,"Segoe UI",Roboto,Helvetica,Arial,sans-serif; }
main { max-width:46rem; margin:0 auto; }
h1,h2,h3,h4 { line-height:1.25; margin:1.8em 0 .6em; }
h1 { margin-top:0; border-bottom:1px solid var(--line); padding-bottom:.3em; }
a { color:var(--link); }
table { border-collapse:collapse; margin:1em 0; display:block; overflow-x:auto; }
th,td { border:1px solid var(--line); padding:.4em .8em; text-align:left; }
th { background:var(--tint); }
code { background:var(--tint); padding:.15em .35em; border-radius:4px;
  font:.9em ui-monospace,SFMono-Regular,Menlo,Consolas,monospace; }
pre { background:var(--tint); padding:1em; border-radius:6px; overflow-x:auto; }
pre code { background:none; padding:0; }
blockquote { margin:1em 0; padding:0 1em; color:var(--muted);
  border-left:4px solid var(--line); }
hr { border:0; border-top:1px solid var(--line); }
img { max-width:100%; }
"""

PAGE = """<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>{title}</title>
<style>{css}</style>
</head>
<body>
<main>
{body}</main>
</body>
</html>
"""

SCHEME = re.compile(r"^[a-zA-Z][a-zA-Z0-9+.-]*:|^//")
MD_LINK = re.compile(r"\.md(#.*)?$")


def rewrite_links(tokens):
    """Point relative *.md links at *.html (walks the token stream)."""
    for tok in tokens:
        if tok.type == "link_open":
            href = tok.attrGet("href") or ""
            if not SCHEME.match(href) and MD_LINK.search(href):
                tok.attrSet("href", MD_LINK.sub(lambda m: ".html" + (m.group(1) or ""), href))
        if tok.children:
            rewrite_links(tok.children)


def first_h1(tokens):
    for i, tok in enumerate(tokens):
        if tok.type == "heading_open" and tok.tag == "h1":
            return tokens[i + 1].content.strip()
    return None


def convert(src):
    md = MarkdownIt("commonmark").enable(["table", "strikethrough"])
    tokens = md.parse(src.read_text(encoding="utf-8"))
    rewrite_links(tokens)
    title = first_h1(tokens) or src.stem
    body = md.renderer.render(tokens, md.options, {})
    out = src.with_suffix(".html")
    out.write_text(PAGE.format(title=html.escape(title), css=CSS, body=body), encoding="utf-8")
    return out


def rel(path):
    try:
        return path.relative_to(ROOT)
    except ValueError:
        return path


def main(args):
    targets = [Path(a) for a in args] or [ROOT / "docs"]
    failed = False
    for target in targets:
        if target.is_dir():
            files = sorted(target.rglob("*.md"))
        elif target.is_file() and target.suffix == ".md":
            files = [target]
        else:
            print(f"error: not a .md file or folder: {target}", file=sys.stderr)
            failed = True
            continue
        for src in files:
            src = src.resolve()
            print(f"{rel(src)} -> {rel(convert(src))}")
    return 1 if failed else 0


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))
