"""
Allowlist-based HTML sanitizer for rich-text agreement clauses.
Strips scripts, styles, iframes, event handlers, and unsafe URLs/styles.
"""

from __future__ import annotations

from html import escape
from html.parser import HTMLParser
import re

ALLOWED_TAGS = {
    "p",
    "br",
    "b",
    "strong",
    "i",
    "em",
    "u",
    "h1",
    "h2",
    "h3",
    "h4",
    "ul",
    "ol",
    "li",
    "table",
    "thead",
    "tbody",
    "tr",
    "th",
    "td",
    "blockquote",
    "span",
    "div",
    "sub",
    "sup",
    "mark",
    "hr",
}

VOID_TAGS = {"br", "hr"}

DROP_CONTENT_TAGS = {"script", "style", "iframe", "object", "embed", "svg", "math"}

ALLOWED_ATTRS = {
    "td": {"colspan", "rowspan", "style"},
    "th": {"colspan", "rowspan", "style"},
    "p": {"style"},
    "div": {"style"},
    "span": {"style"},
    "h1": {"style"},
    "h2": {"style"},
    "h3": {"style"},
    "h4": {"style"},
    "li": {"style"},
    "mark": {"style"},
    "blockquote": {"style"},
    "table": {"style"},
}

ALLOWED_STYLE_PROPS = {
    "text-align": re.compile(r"^(left|center|right|justify)$", re.I),
    "color": re.compile(r"^(#[0-9a-f]{3,6}|rgb\(\s*\d{1,3}\s*,\s*\d{1,3}\s*,\s*\d{1,3}\s*\)|[a-z]+)$", re.I),
    "background-color": re.compile(
        r"^(#[0-9a-f]{3,6}|rgb\(\s*\d{1,3}\s*,\s*\d{1,3}\s*,\s*\d{1,3}\s*\)|[a-z]+)$", re.I
    ),
    "font-weight": re.compile(r"^(normal|bold|bolder|lighter|[1-9]00)$", re.I),
    "font-style": re.compile(r"^(normal|italic|oblique)$", re.I),
    "text-decoration": re.compile(r"^(none|underline|line-through)$", re.I),
}


def _sanitize_style(raw_style: str) -> str:
    safe_parts: list[str] = []
    for decl in raw_style.split(";"):
        if ":" not in decl:
            continue
        prop, val = decl.split(":", 1)
        prop = prop.strip().lower()
        val = val.strip()
        pattern = ALLOWED_STYLE_PROPS.get(prop)
        if pattern and pattern.match(val):
            safe_parts.append(f"{prop}: {val}")
    return "; ".join(safe_parts)


class _SafeHTMLSanitizer(HTMLParser):
    def __init__(self):
        super().__init__(convert_charrefs=True)
        self.out: list[str] = []
        self._stack: list[str] = []
        self._drop_depth = 0

    def handle_starttag(self, tag: str, attrs):
        tag = tag.lower()
        if tag in DROP_CONTENT_TAGS:
            self._drop_depth += 1
            return
        if self._drop_depth > 0:
            return
        if tag not in ALLOWED_TAGS:
            return

        allowed = ALLOWED_ATTRS.get(tag, set())
        clean_attrs: list[str] = []
        for name, value in attrs:
            name = (name or "").lower()
            if name.startswith("on") or name not in allowed:
                continue
            val = (value or "").strip()
            if name == "style":
                val = _sanitize_style(val)
                if not val:
                    continue
            elif name in ("colspan", "rowspan"):
                if not val.isdigit() or int(val) < 1 or int(val) > 20:
                    continue
            clean_attrs.append(f'{name}="{escape(val, quote=True)}"')

        attr_str = f" {' '.join(clean_attrs)}" if clean_attrs else ""
        if tag in VOID_TAGS:
            self.out.append(f"<{tag}{attr_str} />")
        else:
            self.out.append(f"<{tag}{attr_str}>")
            self._stack.append(tag)

    def handle_startendtag(self, tag: str, attrs):
        tag = tag.lower()
        if self._drop_depth > 0 or tag not in ALLOWED_TAGS:
            return
        if tag in VOID_TAGS:
            self.out.append(f"<{tag} />")
        else:
            self.handle_starttag(tag, attrs)
            self.handle_endtag(tag)

    def handle_endtag(self, tag: str):
        tag = tag.lower()
        if tag in DROP_CONTENT_TAGS:
            if self._drop_depth > 0:
                self._drop_depth -= 1
            return
        if self._drop_depth > 0 or tag not in ALLOWED_TAGS or tag in VOID_TAGS:
            return
        if tag in self._stack:
            while self._stack:
                popped = self._stack.pop()
                self.out.append(f"</{popped}>")
                if popped == tag:
                    break

    def handle_data(self, data: str):
        if self._drop_depth > 0:
            return
        self.out.append(escape(data, quote=False))

    def get_html(self) -> str:
        while self._stack:
            popped = self._stack.pop()
            self.out.append(f"</{popped}>")
        return "".join(self.out).strip()


def sanitize_clause_html(raw_html: str) -> str:
    """Return strictly sanitized HTML suitable for preview and PDF parsing."""
    if not raw_html:
        return ""
    parser = _SafeHTMLSanitizer()
    parser.feed(str(raw_html))
    parser.close()
    return parser.get_html()


def strip_html_tags(raw_html: str) -> str:
    """Strip HTML tags for plain-text validation or summaries."""
    if not raw_html:
        return ""
    return re.sub(r"<[^>]+>", " ", str(raw_html)).strip()
