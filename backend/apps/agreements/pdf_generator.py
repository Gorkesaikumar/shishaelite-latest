"""
Corporate Legal Agreement / MOU / SLA A4 PDF Generator using ReportLab.
Produces crisp, selectable-text vector PDFs with Georgia/Serif body typography,
Inter/Sans headings, rich-text HTML clause rendering, dynamic pagination,
no orphaned headings, and private logo/signature/seal image embedding.
"""

from __future__ import annotations

import io
import os
import re
from html.parser import HTMLParser
from xml.sax.saxutils import escape

from django.conf import settings
from reportlab.lib import colors
from reportlab.lib.enums import TA_CENTER, TA_JUSTIFY, TA_LEFT, TA_RIGHT
from reportlab.lib.pagesizes import A4
from reportlab.lib.styles import ParagraphStyle
from reportlab.lib.units import mm
from reportlab.pdfbase import pdfmetrics
from reportlab.pdfbase.ttfonts import TTFont
from reportlab.pdfgen import canvas
from reportlab.platypus import (
    HRFlowable,
    Image,
    KeepTogether,
    ListFlowable,
    ListItem,
    PageBreak,
    Paragraph,
    SimpleDocTemplate,
    Spacer,
    Table,
    TableStyle,
)

from apps.audit.signature_views import resolve_authorized_signature_file_path
from common.branding import get_official_logo_path, is_shikshaelite_brand
from .placeholders import build_placeholder_context, resolve_placeholders
from .sanitization import sanitize_clause_html

# ---------------------------------------------------------------------------
# Brand Palette (Shared with Invoice Generator, tuned for Legal Agreements)
# ---------------------------------------------------------------------------
NAVY = colors.HexColor("#102A43")
SLATE = colors.HexColor("#334E68")
GOLD = colors.HexColor("#D6A84F")
LIGHT_BG = colors.HexColor("#F4F7FA")
GOLD_BG = colors.HexColor("#FCF9F0")
BORDER = colors.HexColor("#D9E2EC")
TEXT = colors.HexColor("#243B53")
MUTED = colors.HexColor("#627D98")
WHITE = colors.white

# ---------------------------------------------------------------------------
# Font Registration (Sans headings + Serif legal body)
# ---------------------------------------------------------------------------
_SANS_REGULAR = "Helvetica"
_SANS_BOLD = "Helvetica-Bold"
_SANS_ITALIC = "Helvetica-Oblique"
_SERIF_REGULAR = "Times-Roman"
_SERIF_BOLD = "Times-Bold"
_SERIF_ITALIC = "Times-Italic"
_FONTS_INIT = False


def _init_fonts() -> None:
    global _SANS_REGULAR, _SANS_BOLD, _SANS_ITALIC
    global _SERIF_REGULAR, _SERIF_BOLD, _SERIF_ITALIC, _FONTS_INIT
    if _FONTS_INIT:
        return
    _FONTS_INIT = True

    sans_candidates = [
        ("SEAgreeSans", r"C:\Windows\Fonts\segoeui.ttf", r"C:\Windows\Fonts\segoeuib.ttf", r"C:\Windows\Fonts\segoeuii.ttf"),
        ("SEAgreeSans", r"C:\Windows\Fonts\arial.ttf", r"C:\Windows\Fonts\arialbd.ttf", r"C:\Windows\Fonts\ariali.ttf"),
        ("SEAgreeSans", "/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf", "/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf", "/usr/share/fonts/truetype/dejavu/DejaVuSans-Oblique.ttf"),
    ]
    for fam, reg, bld, itl in sans_candidates:
        if os.path.exists(reg) and os.path.exists(bld):
            try:
                pdfmetrics.registerFont(TTFont(fam, reg))
                pdfmetrics.registerFont(TTFont(f"{fam}-Bold", bld))
                it_name = fam
                if os.path.exists(itl):
                    pdfmetrics.registerFont(TTFont(f"{fam}-Italic", itl))
                    it_name = f"{fam}-Italic"
                pdfmetrics.registerFontFamily(fam, normal=fam, bold=f"{fam}-Bold", italic=it_name, boldItalic=f"{fam}-Bold")
                _SANS_REGULAR, _SANS_BOLD, _SANS_ITALIC = fam, f"{fam}-Bold", it_name
                break
            except Exception:
                continue

    serif_candidates = [
        ("SEAgreeSerif", r"C:\Windows\Fonts\georgia.ttf", r"C:\Windows\Fonts\georgiab.ttf", r"C:\Windows\Fonts\georgiai.ttf"),
        ("SEAgreeSerif", r"C:\Windows\Fonts\times.ttf", r"C:\Windows\Fonts\timesbd.ttf", r"C:\Windows\Fonts\timesi.ttf"),
        ("SEAgreeSerif", "/usr/share/fonts/truetype/dejavu/DejaVuSerif.ttf", "/usr/share/fonts/truetype/dejavu/DejaVuSerif-Bold.ttf", "/usr/share/fonts/truetype/dejavu/DejaVuSerif-Italic.ttf"),
    ]
    for fam, reg, bld, itl in serif_candidates:
        if os.path.exists(reg) and os.path.exists(bld):
            try:
                pdfmetrics.registerFont(TTFont(fam, reg))
                pdfmetrics.registerFont(TTFont(f"{fam}-Bold", bld))
                it_name = fam
                if os.path.exists(itl):
                    pdfmetrics.registerFont(TTFont(f"{fam}-Italic", itl))
                    it_name = f"{fam}-Italic"
                pdfmetrics.registerFontFamily(fam, normal=fam, bold=f"{fam}-Bold", italic=it_name, boldItalic=f"{fam}-Bold")
                _SERIF_REGULAR, _SERIF_BOLD, _SERIF_ITALIC = fam, f"{fam}-Bold", it_name
                break
            except Exception:
                continue


def _safe(text) -> str:
    if text is None:
        return ""
    return escape(str(text)).replace("\n", "<br/>")


def _fmt_date(d) -> str:
    if not d:
        return "—"
    if hasattr(d, "strftime"):
        return d.strftime("%d-%b-%Y")
    return str(d)


def _compose_address(data: dict) -> list[str]:
    lines: list[str] = []
    addr = (data.get("address") or data.get("address_line") or data.get("billing_address") or "").strip()
    if addr:
        for ln in addr.splitlines():
            if ln.strip():
                lines.append(ln.strip())
    loc_parts = []
    for key, prefix in (("city", ""), ("district", "Dist. ")):
        v = (data.get(key) or "").strip()
        if v and v.lower() not in addr.lower():
            loc_parts.append(f"{prefix}{v}")
    state = (data.get("state") or "").strip()
    pin = (data.get("pin_code") or "").strip()
    if state and state.lower() not in addr.lower():
        loc_parts.append(f"{state} - {pin}" if (pin and pin not in addr) else state)
    elif pin and pin not in addr:
        loc_parts.append(pin)
    if loc_parts:
        lines.append(", ".join(loc_parts))
    country = (data.get("country") or "").strip()
    if country and country.lower() != "india" and country.lower() not in addr.lower():
        lines.append(country)
    return lines


def _resolve_logo_path(agreement) -> str | None:
    snap = agreement.party_a_snapshot or {}
    rel_path = snap.get("logo_path") or ""
    if not rel_path and agreement.business_profile and agreement.business_profile.logo:
        rel_path = agreement.business_profile.logo.name
    if rel_path:
        full_path = os.path.join(str(settings.MEDIA_ROOT), rel_path)
        if os.path.exists(full_path):
            return full_path
    party_a_name = snap.get("display_name") or (agreement.business_profile.brand_name if agreement.business_profile else "")
    if is_shikshaelite_brand(party_a_name):
        return get_official_logo_path()
    return None


def _fit_image(path: str, max_w: float, max_h: float, h_align: str = "LEFT") -> Image | None:
    if not path or not os.path.exists(path):
        return None
    try:
        img = Image(path, mask="auto")
        iw, ih = float(img.imageWidth or 1), float(img.imageHeight or 1)
        scale = min(max_w / iw, max_h / ih, 1.0)
        img.drawWidth = iw * scale
        img.drawHeight = ih * scale
        img.hAlign = h_align
        return img
    except Exception:
        return None


def _extract_align(style_str: str) -> int | None:
    if not style_str:
        return None
    m = re.search(r"text-align\s*:\s*(left|center|right|justify)", style_str, re.I)
    if not m:
        return None
    return {"left": TA_LEFT, "center": TA_CENTER, "right": TA_RIGHT, "justify": TA_JUSTIFY}.get(m.group(1).lower())


# ---------------------------------------------------------------------------
# Lightweight HTML -> ReportLab Flowable Parser (operates on sanitized HTML)
# ---------------------------------------------------------------------------

class _ClauseHTMLToFlowables(HTMLParser):
    def __init__(self, styles: dict, usable_w: float):
        super().__init__(convert_charrefs=True)
        self.styles = styles
        self.usable_w = usable_w
        self.flowables: list = []

        self._buf: list[str] = []
        self._block_tag: str | None = None
        self._block_align: int | None = None

        self._list_stack: list[dict] = []  # {"type": "ul"|"ol", "items": []}
        self._in_li = False
        self._li_buf: list[str] = []

        self._in_table = False
        self._table_rows: list[list[tuple[str, bool]]] = []
        self._current_row: list[tuple[str, bool]] = []
        self._in_cell = False
        self._cell_is_header = False
        self._cell_buf: list[str] = []

        self._in_blockquote = False

    def _target_buf(self) -> list[str]:
        if self._in_cell:
            return self._cell_buf
        if self._in_li:
            return self._li_buf
        return self._buf

    def _flush_paragraph(self, force_style=None):
        text = "".join(self._buf).strip()
        self._buf = []
        if not text:
            return
        base_style = force_style or self.styles["body"]
        if self._block_align is not None and self._block_align != base_style.alignment:
            base_style = ParagraphStyle(
                f"{base_style.name}_al_{self._block_align}", parent=base_style, alignment=self._block_align
            )
        if self._in_blockquote:
            tbl = Table([[Paragraph(text, self.styles["callout"])]], colWidths=[self.usable_w - 4 * mm])
            tbl.setStyle(
                TableStyle(
                    [
                        ("BACKGROUND", (0, 0), (-1, -1), GOLD_BG),
                        ("LINEBEFORE", (0, 0), (0, -1), 2.5, GOLD),
                        ("LEFTPADDING", (0, 0), (-1, -1), 8),
                        ("RIGHTPADDING", (0, 0), (-1, -1), 8),
                        ("TOPPADDING", (0, 0), (-1, -1), 5),
                        ("BOTTOMPADDING", (0, 0), (-1, -1), 5),
                    ]
                )
            )
            self.flowables.append(tbl)
            self.flowables.append(Spacer(1, 2.2 * mm))
        else:
            self.flowables.append(Paragraph(text, base_style))

    def _flush_list(self):
        if not self._list_stack:
            return
        lst = self._list_stack.pop()
        if not lst["items"]:
            return
        items = []
        for idx, item_html in enumerate(lst["items"], start=1):
            p = Paragraph(item_html.strip(), self.styles["list_item"])
            items.append(ListItem(p, leftIndent=14, spaceAfter=2.2))
        bullet_type = "1" if lst["type"] == "ol" else "bullet"
        kwargs = {
            "bulletType": bullet_type,
            "leftIndent": 14,
            "bulletFontName": _SANS_BOLD if bullet_type == "1" else _SERIF_REGULAR,
            "bulletFontSize": 8.5 if bullet_type == "1" else 9,
            "bulletColor": NAVY,
            "spaceBefore": 1,
            "spaceAfter": 3,
        }
        if bullet_type == "bullet":
            kwargs["bulletText"] = "•"
        lf = ListFlowable(items, **kwargs)
        self.flowables.append(lf)

    def _flush_table(self):
        if not self._table_rows:
            return
        max_cols = max(len(r) for r in self._table_rows)
        if max_cols == 0:
            return
        col_w = self.usable_w / max_cols
        data = []
        has_header = False
        for r_idx, row in enumerate(self._table_rows):
            padded = row + [("", False)] * (max_cols - len(row))
            if r_idx == 0 and any(is_h for _, is_h in padded):
                has_header = True
            rl_row = []
            for txt, is_h in padded:
                st = self.styles["th"] if is_h else self.styles["td"]
                rl_row.append(Paragraph(txt.strip() or "—", st))
            data.append(rl_row)
        tbl = Table(data, colWidths=[col_w] * max_cols, repeatRows=1 if has_header else 0)
        ts = [
            ("GRID", (0, 0), (-1, -1), 0.5, BORDER),
            ("VALIGN", (0, 0), (-1, -1), "TOP"),
            ("LEFTPADDING", (0, 0), (-1, -1), 6),
            ("RIGHTPADDING", (0, 0), (-1, -1), 6),
            ("TOPPADDING", (0, 0), (-1, -1), 4.5),
            ("BOTTOMPADDING", (0, 0), (-1, -1), 4.5),
        ]
        if has_header:
            ts.extend([("BACKGROUND", (0, 0), (-1, 0), NAVY), ("TEXTCOLOR", (0, 0), (-1, 0), WHITE)])
        tbl.setStyle(TableStyle(ts))
        self.flowables.append(Spacer(1, 1.5 * mm))
        self.flowables.append(tbl)
        self.flowables.append(Spacer(1, 2.5 * mm))
        self._table_rows = []

    def handle_starttag(self, tag: str, attrs):
        tag = tag.lower()
        attr_map = {k.lower(): (v or "") for k, v in attrs}

        if tag in ("p", "div", "h1", "h2", "h3", "h4"):
            if not self._in_li and not self._in_cell:
                self._flush_paragraph()
                self._block_tag = tag
                self._block_align = _extract_align(attr_map.get("style", ""))
        elif tag == "blockquote":
            self._flush_paragraph()
            self._in_blockquote = True
        elif tag in ("ul", "ol"):
            if not self._in_li and not self._in_cell:
                self._flush_paragraph()
            self._list_stack.append({"type": tag, "items": []})
        elif tag == "li":
            self._in_li = True
            self._li_buf = []
        elif tag == "table":
            self._flush_paragraph()
            self._in_table = True
            self._table_rows = []
        elif tag == "tr":
            self._current_row = []
        elif tag in ("th", "td"):
            self._in_cell = True
            self._cell_is_header = tag == "th"
            self._cell_buf = []
        elif tag == "br":
            self._target_buf().append("<br/>")
        elif tag in ("b", "strong"):
            self._target_buf().append("<b>")
        elif tag in ("i", "em"):
            self._target_buf().append("<i>")
        elif tag == "u":
            self._target_buf().append("<u>")
        elif tag == "mark":
            self._target_buf().append('<font backColor="#FEF3C7">')
        elif tag == "sub":
            self._target_buf().append("<sub>")
        elif tag == "sup":
            self._target_buf().append("<super>")

    def handle_endtag(self, tag: str):
        tag = tag.lower()
        if tag in ("b", "strong"):
            self._target_buf().append("</b>")
        elif tag in ("i", "em"):
            self._target_buf().append("</i>")
        elif tag == "u":
            self._target_buf().append("</u>")
        elif tag == "mark":
            self._target_buf().append("</font>")
        elif tag == "sub":
            self._target_buf().append("</sub>")
        elif tag == "sup":
            self._target_buf().append("</super>")
        elif tag in ("p", "div"):
            if self._in_li:
                self._li_buf.append("<br/>")
            elif self._in_cell:
                self._cell_buf.append("<br/>")
            else:
                self._flush_paragraph()
                self._block_tag = None
                self._block_align = None
        elif tag in ("h1", "h2", "h3", "h4"):
            if not self._in_li and not self._in_cell:
                self._flush_paragraph(force_style=self.styles["subheading"])
                self._block_tag = None
                self._block_align = None
        elif tag == "blockquote":
            self._flush_paragraph()
            self._in_blockquote = False
        elif tag == "li":
            item_html = "".join(self._li_buf).strip()
            self._li_buf = []
            self._in_li = False
            if self._list_stack and item_html:
                self._list_stack[-1]["items"].append(item_html)
        elif tag in ("ul", "ol"):
            self._flush_list()
        elif tag in ("th", "td"):
            cell_html = "".join(self._cell_buf).strip()
            self._cell_buf = []
            self._in_cell = False
            self._current_row.append((cell_html, self._cell_is_header))
        elif tag == "tr":
            if self._current_row:
                self._table_rows.append(self._current_row)
            self._current_row = []
        elif tag == "table":
            self._in_table = False
            self._flush_table()

    def handle_data(self, data: str):
        self._target_buf().append(escape(data))

    def get_flowables(self) -> list:
        self._flush_paragraph()
        while self._list_stack:
            self._flush_list()
        if self._table_rows:
            self._flush_table()
        return self.flowables


def _make_agreement_canvas(footer_left: str, tagline: str):
    class AgreementCanvas(canvas.Canvas):
        def __init__(self, *args, **kwargs):
            super().__init__(*args, **kwargs)
            self._saved_page_states = []

        def showPage(self):
            self._saved_page_states.append(dict(self.__dict__))
            self._startPage()

        def save(self):
            total_pages = len(self._saved_page_states)
            for state in self._saved_page_states:
                self.__dict__.update(state)
                self._draw_chrome(total_pages)
                super().showPage()
            super().save()

        def _draw_chrome(self, total_pages: int):
            w, h = A4
            self.saveState()

            # Subtle Navy + Gold top accent strip
            self.setFillColor(NAVY)
            self.rect(0, h - 4.5 * mm, w, 4.5 * mm, stroke=0, fill=1)
            self.setFillColor(GOLD)
            self.rect(0, h - 5.4 * mm, w, 0.9 * mm, stroke=0, fill=1)

            margin_x = 18 * mm
            # Tagline above footer rule
            if tagline:
                self.setFont(_SANS_BOLD, 6.8)
                self.setFillColor(SLATE)
                self.drawCentredString(w / 2, 14.5 * mm, tagline.upper()[:110])

            # Footer rule & labels
            self.setStrokeColor(BORDER)
            self.setLineWidth(0.6)
            self.line(margin_x, 12 * mm, w - margin_x, 12 * mm)

            self.setFont(_SERIF_REGULAR, 7.6)
            self.setFillColor(MUTED)
            self.drawString(margin_x, 7.6 * mm, footer_left[:95])
            self.drawRightString(w - margin_x, 7.6 * mm, f"Page {self._pageNumber} of {total_pages}")

            self.restoreState()

    return AgreementCanvas


def generate_agreement_pdf_bytes(agreement, *, allow_active_signature_fallback: bool = False) -> bytes:
    """
    Generate a crisp, selectable-text A4 portrait corporate legal agreement PDF.
    """
    _init_fonts()

    context = build_placeholder_context(agreement)
    party_a_obj = agreement.parties.filter(party_role="PARTY_A").first()
    party_b_obj = agreement.parties.filter(party_role="PARTY_B").first()

    pa = party_a_obj.to_snapshot() if party_a_obj else (agreement.party_a_snapshot or {})
    pb = party_b_obj.to_snapshot() if party_b_obj else (agreement.party_b_snapshot or {})
    sup_snap = agreement.party_a_snapshot or {}
    tagline = (sup_snap.get("tagline") or (agreement.business_profile.tagline if agreement.business_profile else "") or "").strip()

    pa_name = pa.get("display_name") or "Party A"
    pb_name = pb.get("display_name") or "Party B"
    short_type = agreement.get_agreement_type_display().split("(")[-1].rstrip(")") if "(" in agreement.get_agreement_type_display() else agreement.title
    footer_left = f"{pa_name} & {pb_name} - {short_type}  |  Ref: {agreement.agreement_number}"

    buf = io.BytesIO()
    page_w, _ = A4
    margin_x = 18 * mm
    usable_w = page_w - 2 * margin_x

    doc = SimpleDocTemplate(
        buf,
        pagesize=A4,
        leftMargin=margin_x,
        rightMargin=margin_x,
        topMargin=15 * mm,
        bottomMargin=19 * mm,
        title=f"{agreement.title} - {agreement.agreement_number}",
        author=pa_name,
        subject=f"{agreement.title} between {pa_name} and {pb_name}",
    )

    styles = {
        "brand": ParagraphStyle("Brand", fontName=_SANS_BOLD, fontSize=17, leading=20, textColor=NAVY, alignment=TA_CENTER),
        "brand_sub": ParagraphStyle("BrandSub", fontName=_SANS_REGULAR, fontSize=7.8, leading=11, textColor=MUTED, alignment=TA_CENTER),
        "doc_title": ParagraphStyle("DocTitle", fontName=_SANS_BOLD, fontSize=14.5, leading=18, textColor=NAVY, alignment=TA_CENTER, spaceAfter=2),
        "meta_bar": ParagraphStyle("MetaBar", fontName=_SANS_REGULAR, fontSize=8, leading=11, textColor=SLATE, alignment=TA_CENTER),
        "intro": ParagraphStyle("Intro", fontName=_SERIF_REGULAR, fontSize=9.6, leading=14.2, textColor=TEXT, alignment=TA_LEFT, spaceBefore=3, spaceAfter=8),
        "party_hdr": ParagraphStyle("PartyHdr", fontName=_SANS_BOLD, fontSize=8.0, leading=10.5, textColor=NAVY, spaceAfter=3),
        "party_name": ParagraphStyle("PartyName", fontName=_SERIF_BOLD, fontSize=10.0, leading=13, textColor=NAVY, spaceAfter=1.5),
        "party_body": ParagraphStyle("PartyBody", fontName=_SERIF_REGULAR, fontSize=8.7, leading=12.4, textColor=TEXT),
        "clause_title": ParagraphStyle("ClauseTitle", fontName=_SANS_BOLD, fontSize=9.6, leading=13, textColor=NAVY, spaceBefore=8, spaceAfter=3, keepWithNext=True),
        "subheading": ParagraphStyle("SubHeading", fontName=_SANS_BOLD, fontSize=9.0, leading=12.2, textColor=SLATE, spaceBefore=4, spaceAfter=2, keepWithNext=True),
        "body": ParagraphStyle("Body", fontName=_SERIF_REGULAR, fontSize=9.4, leading=14.0, textColor=TEXT, alignment=TA_LEFT, spaceAfter=4.2),
        "list_item": ParagraphStyle("ListItem", fontName=_SERIF_REGULAR, fontSize=9.3, leading=13.8, textColor=TEXT, alignment=TA_LEFT),
        "callout": ParagraphStyle("Callout", fontName=_SERIF_REGULAR, fontSize=9.1, leading=13.5, textColor=NAVY),
        "th": ParagraphStyle("TH", fontName=_SANS_BOLD, fontSize=8.0, leading=10.5, textColor=WHITE),
        "td": ParagraphStyle("TD", fontName=_SERIF_REGULAR, fontSize=8.4, leading=11.6, textColor=TEXT),
        "sig_hdr": ParagraphStyle("SigHdr", fontName=_SERIF_BOLD, fontSize=9.4, leading=12.5, textColor=NAVY),
        "sig_lbl": ParagraphStyle("SigLbl", fontName=_SERIF_BOLD, fontSize=8.8, leading=12, textColor=TEXT),
        "sig_meta": ParagraphStyle("SigMeta", fontName=_SANS_REGULAR, fontSize=7.9, leading=10.8, textColor=MUTED),
    }

    story: list = []

    # -----------------------------------------------------------------------
    # 1. HEADER & 2. DOCUMENT TITLE / METADATA STRIP
    # -----------------------------------------------------------------------
    logo_path = _resolve_logo_path(agreement)
    if agreement.agreement_type == "SLA":
        s_sla_title = ParagraphStyle(
            "SLATitle", fontName=_SANS_BOLD, fontSize=13.5, leading=16.5, textColor=NAVY, alignment=TA_RIGHT
        )
        s_sla_meta = ParagraphStyle(
            "SLAMeta", fontName=_SANS_REGULAR, fontSize=7.8, leading=10.8, textColor=SLATE, alignment=TA_RIGHT
        )
        s_sla_sub = ParagraphStyle(
            "SLASub", fontName=_SANS_REGULAR, fontSize=7.5, leading=10.2, textColor=MUTED, alignment=TA_LEFT
        )

        sla_left_rows = []
        if logo_path:
            img = _fit_image(logo_path, max_w=70 * mm, max_h=22 * mm, h_align="LEFT")
            if img:
                sla_left_rows.append([img])
        if not sla_left_rows:
            sla_left_rows.append([Paragraph(_safe(pa_name), ParagraphStyle("SLABrandFallback", fontName=_SANS_BOLD, fontSize=16, leading=19, textColor=NAVY))])

        contact_bits = []
        if pa.get("legal_name") and pa["legal_name"].lower() != pa_name.lower():
            contact_bits.append(pa["legal_name"])
        if pa.get("email"):
            contact_bits.append(pa["email"])
        if pa.get("phone"):
            contact_bits.append(pa["phone"])
        if contact_bits:
            sla_left_rows.append([Paragraph(_safe("  |  ".join(contact_bits)), s_sla_sub)])

        sla_left_tbl = Table(sla_left_rows, colWidths=[usable_w * 0.50])
        sla_left_tbl.setStyle(
            TableStyle(
                [
                    ("LEFTPADDING", (0, 0), (-1, -1), 0),
                    ("RIGHTPADDING", (0, 0), (-1, -1), 4),
                    ("TOPPADDING", (0, 0), (-1, -1), 1),
                    ("BOTTOMPADDING", (0, 0), (-1, -1), 1),
                    ("VALIGN", (0, 0), (-1, -1), "MIDDLE"),
                ]
            )
        )

        sla_right_rows = [
            [Paragraph(_safe(agreement.title.upper()), s_sla_title)],
            [Paragraph(f"<b>Agreement No.:</b> {_safe(agreement.agreement_number)}", s_sla_meta)],
            [Paragraph(f"<b>Date:</b> {_fmt_date(agreement.document_date)}", s_sla_meta)],
            [Paragraph(f"<b>Effective:</b> {_fmt_date(agreement.effective_date)}", s_sla_meta)],
        ]
        if agreement.expiry_date:
            sla_right_rows.append([Paragraph(f"<b>Expiry:</b> {_fmt_date(agreement.expiry_date)}", s_sla_meta)])
        sla_right_rows.append([Paragraph(f"<b>Version:</b> {_safe(agreement.version_number or '1.0')}", s_sla_meta)])

        sla_right_tbl = Table(sla_right_rows, colWidths=[usable_w * 0.50])
        sla_right_tbl.setStyle(
            TableStyle(
                [
                    ("LEFTPADDING", (0, 0), (-1, -1), 4),
                    ("RIGHTPADDING", (0, 0), (-1, -1), 0),
                    ("TOPPADDING", (0, 0), (-1, -1), 1),
                    ("BOTTOMPADDING", (0, 0), (-1, -1), 1),
                    ("VALIGN", (0, 0), (-1, -1), "TOP"),
                ]
            )
        )

        sla_hdr_tbl = Table([[sla_left_tbl, sla_right_tbl]], colWidths=[usable_w * 0.50, usable_w * 0.50])
        sla_hdr_tbl.setStyle(
            TableStyle(
                [
                    ("LEFTPADDING", (0, 0), (-1, -1), 0),
                    ("RIGHTPADDING", (0, 0), (-1, -1), 0),
                    ("TOPPADDING", (0, 0), (-1, -1), 0),
                    ("BOTTOMPADDING", (0, 0), (-1, -1), 0),
                    ("VALIGN", (0, 0), (-1, -1), "MIDDLE"),
                ]
            )
        )
        story.append(sla_hdr_tbl)
        story.append(Spacer(1, 3 * mm))
        story.append(HRFlowable(width="100%", thickness=1.4, color=NAVY, spaceAfter=1.2 * mm))
        story.append(HRFlowable(width="100%", thickness=0.6, color=GOLD, spaceAfter=4.5 * mm))
    else:
        logo_rendered = False
        if logo_path:
            img = _fit_image(logo_path, max_w=72 * mm, max_h=22 * mm, h_align="CENTER")
            if img:
                story.append(img)
                story.append(Spacer(1, 2 * mm))
                logo_rendered = True
        if not logo_rendered:
            story.append(Paragraph(_safe(pa_name), styles["brand"]))

        contact_bits = []
        if pa.get("legal_name") and pa["legal_name"].lower() != pa_name.lower():
            contact_bits.append(pa["legal_name"])
        if pa.get("email"):
            contact_bits.append(pa["email"])
        if pa.get("phone"):
            contact_bits.append(pa["phone"])
        if pa.get("website"):
            contact_bits.append(pa["website"])
        if contact_bits:
            story.append(Paragraph(_safe("  |  ".join(contact_bits)), styles["brand_sub"]))

        story.append(Spacer(1, 3 * mm))
        story.append(HRFlowable(width="100%", thickness=1.4, color=NAVY, spaceAfter=1.2 * mm))
        story.append(HRFlowable(width="100%", thickness=0.6, color=GOLD, spaceAfter=5 * mm))

        story.append(Paragraph(_safe(agreement.title.upper()), styles["doc_title"]))
        meta_parts = [
            f"<b>Agreement No.:</b> {_safe(agreement.agreement_number)}",
            f"<b>Date:</b> {_fmt_date(agreement.document_date)}",
            f"<b>Effective:</b> {_fmt_date(agreement.effective_date)}",
        ]
        if agreement.expiry_date:
            meta_parts.append(f"<b>Expiry:</b> {_fmt_date(agreement.expiry_date)}")
        meta_parts.append(f"<b>Version:</b> {_safe(agreement.version_number or '1.0')}")

        meta_tbl = Table([[Paragraph("   &bull;   ".join(meta_parts), styles["meta_bar"])]], colWidths=[usable_w])
        meta_tbl.setStyle(
            TableStyle(
                [
                    ("BACKGROUND", (0, 0), (-1, -1), LIGHT_BG),
                    ("BOX", (0, 0), (-1, -1), 0.5, BORDER),
                    ("TOPPADDING", (0, 0), (-1, -1), 4),
                    ("BOTTOMPADDING", (0, 0), (-1, -1), 4),
                    ("LEFTPADDING", (0, 0), (-1, -1), 6),
                    ("RIGHTPADDING", (0, 0), (-1, -1), 6),
                ]
            )
        )
        story.append(meta_tbl)
        story.append(Spacer(1, 4.5 * mm))

    # -----------------------------------------------------------------------
    # 3. INTRODUCTION STATEMENT
    # -----------------------------------------------------------------------
    intro_resolved, _ = resolve_placeholders(agreement.intro_statement or "", context, html_escape=True)
    if intro_resolved:
        story.append(Paragraph(intro_resolved, styles["intro"]))

    # -----------------------------------------------------------------------
    # 4. PARTY A & PARTY B BALANCED TWO-COLUMN CARDS
    # -----------------------------------------------------------------------
    def _build_party_lines(role_heading: str, pdata: dict) -> list:
        out = [Paragraph(role_heading, styles["party_hdr"])]
        out.append(Paragraph(_safe(pdata.get("display_name") or "—"), styles["party_name"]))
        if pdata.get("legal_name"):
            out.append(Paragraph(f"<b>Legal Name:</b> {_safe(pdata['legal_name'])}", styles["party_body"]))
        if pdata.get("organization_type"):
            out.append(Paragraph(f"<b>Type:</b> {_safe(pdata['organization_type'])}", styles["party_body"]))
        if pdata.get("affiliation_number"):
            out.append(Paragraph(f"<b>Affiliation No.:</b> {_safe(pdata['affiliation_number'])}", styles["party_body"]))
        for ln in _compose_address(pdata):
            out.append(Paragraph(_safe(ln), styles["party_body"]))
        ids = []
        if pdata.get("gstin"):
            ids.append(f"<b>GSTIN:</b> {_safe(pdata['gstin'])}")
        if pdata.get("pan"):
            ids.append(f"<b>PAN:</b> {_safe(pdata['pan'])}")
        if ids:
            out.append(Paragraph(" | ".join(ids), styles["party_body"]))
        if pdata.get("email") or pdata.get("phone"):
            contacts = [c for c in (pdata.get("email"), pdata.get("phone")) if c]
            out.append(Paragraph(_safe(" • ".join(contacts)), styles["party_body"]))
        if pdata.get("representative_name"):
            rep = pdata["representative_name"]
            if pdata.get("representative_designation"):
                rep = f"{rep} ({pdata['representative_designation']})"
            out.append(Paragraph(f"<b>Represented by:</b> {_safe(rep)}", styles["party_body"]))
        return out

    gap_w = 5 * mm
    card_w = (usable_w - gap_w) / 2
    parties_tbl = Table(
        [
            [
                _build_party_lines("PARTY A (SERVICE PROVIDER)", pa),
                "",
                _build_party_lines("PARTY B (CLIENT / INSTITUTION)", pb),
            ]
        ],
        colWidths=[card_w, gap_w, card_w],
    )
    parties_tbl.setStyle(
        TableStyle(
            [
                ("BACKGROUND", (0, 0), (0, 0), LIGHT_BG),
                ("BACKGROUND", (2, 0), (2, 0), LIGHT_BG),
                ("LINEABOVE", (0, 0), (0, 0), 2.0, NAVY),
                ("LINEABOVE", (2, 0), (2, 0), 2.0, GOLD),
                ("BOX", (0, 0), (0, 0), 0.5, BORDER),
                ("BOX", (2, 0), (2, 0), 0.5, BORDER),
                ("LEFTPADDING", (0, 0), (0, 0), 9),
                ("RIGHTPADDING", (0, 0), (0, 0), 9),
                ("LEFTPADDING", (2, 0), (2, 0), 9),
                ("RIGHTPADDING", (2, 0), (2, 0), 9),
                ("TOPPADDING", (0, 0), (0, 0), 7),
                ("BOTTOMPADDING", (0, 0), (0, 0), 7),
                ("TOPPADDING", (2, 0), (2, 0), 7),
                ("BOTTOMPADDING", (2, 0), (2, 0), 7),
                ("LEFTPADDING", (1, 0), (1, 0), 0),
                ("RIGHTPADDING", (1, 0), (1, 0), 0),
                ("VALIGN", (0, 0), (-1, -1), "TOP"),
            ]
        )
    )
    story.append(parties_tbl)
    story.append(Spacer(1, 5 * mm))

    # -----------------------------------------------------------------------
    # 5. DYNAMIC CLAUSES
    # -----------------------------------------------------------------------
    for clause in agreement.clauses.all().order_by("display_order", "id"):
        title_resolved, _ = resolve_placeholders(clause.title or "", context, html_escape=False)
        heading_txt = f"{clause.clause_number}. {title_resolved.upper()}" if clause.clause_number else title_resolved.upper()
        clause_heading = Paragraph(_safe(heading_txt), styles["clause_title"])

        raw_html = sanitize_clause_html(clause.content or "")
        content_resolved, _ = resolve_placeholders(raw_html, context, html_escape=True)

        parser = _ClauseHTMLToFlowables(styles, usable_w)
        parser.feed(content_resolved)
        parser.close()
        body_flowables = parser.get_flowables()

        if clause.is_highlighted and body_flowables:
            box_tbl = Table([[clause_heading] + body_flowables], colWidths=[usable_w])
            box_tbl.setStyle(
                TableStyle(
                    [
                        ("BACKGROUND", (0, 0), (-1, -1), GOLD_BG),
                        ("LINEBEFORE", (0, 0), (0, -1), 3, GOLD),
                        ("BOX", (0, 0), (-1, -1), 0.5, BORDER),
                        ("LEFTPADDING", (0, 0), (-1, -1), 9),
                        ("RIGHTPADDING", (0, 0), (-1, -1), 9),
                        ("TOPPADDING", (0, 0), (-1, -1), 6),
                        ("BOTTOMPADDING", (0, 0), (-1, -1), 6),
                    ]
                )
            )
            story.append(KeepTogether([Spacer(1, 2 * mm), box_tbl, Spacer(1, 2 * mm)]))
        else:
            story.append(clause_heading)
            story.extend(body_flowables)

    # -----------------------------------------------------------------------
    # 6. SIGNATURE SECTION (Two-column + optional witnesses)
    # -----------------------------------------------------------------------
    sigs_by_role = {s.party_role: s for s in agreement.signatures.all()}

    def _sig_cell(role: str, heading: str, fallback_name: str, fallback_desig: str) -> list:
        sig = sigs_by_role.get(role)
        cell: list = [Paragraph(_safe(heading), styles["sig_hdr"]), Spacer(1, 2.5 * mm)]

        img_row_items = []
        if sig and sig.signature_image and sig.signature_image.path and os.path.exists(sig.signature_image.path):
            s_img = _fit_image(sig.signature_image.path, max_w=42 * mm, max_h=15 * mm, h_align="LEFT")
            if s_img:
                img_row_items.append(s_img)
        elif role == "PARTY_A":
            official_sig_path = resolve_authorized_signature_file_path(
                agreement.party_a_snapshot or {},
                is_locked=bool(getattr(agreement, "is_locked", False)),
                allow_active_fallback=allow_active_signature_fallback,
            )
            if official_sig_path:
                s_img = _fit_image(official_sig_path, max_w=46 * mm, max_h=15 * mm, h_align="LEFT")
                if s_img:
                    img_row_items.append(s_img)
        if sig and sig.seal_image and sig.seal_image.path and os.path.exists(sig.seal_image.path):
            seal_img = _fit_image(sig.seal_image.path, max_w=18 * mm, max_h=15 * mm, h_align="RIGHT")
            if seal_img:
                img_row_items.append(seal_img)

        if len(img_row_items) == 2:
            img_tbl = Table([img_row_items], colWidths=[card_w * 0.65, card_w * 0.35])
            img_tbl.setStyle(TableStyle([("LEFTPADDING", (0, 0), (-1, -1), 0), ("RIGHTPADDING", (0, 0), (-1, -1), 0), ("VALIGN", (0, 0), (-1, -1), "BOTTOM")]))
            cell.append(img_tbl)
        elif len(img_row_items) == 1:
            cell.append(img_row_items[0])
        else:
            cell.append(Spacer(1, 14 * mm))

        cell.append(HRFlowable(width="92%", thickness=0.9, color=NAVY, hAlign="LEFT", spaceBefore=1.5 * mm, spaceAfter=2 * mm))
        name = (sig.signatory_name if sig else "") or fallback_name
        desig = (sig.designation if sig else "") or fallback_desig
        if name:
            cell.append(Paragraph(_safe(name), styles["sig_lbl"]))
        if desig:
            cell.append(Paragraph(_safe(desig), styles["sig_meta"]))
        if sig and sig.signature_date:
            cell.append(Paragraph(f"Date: {_fmt_date(sig.signature_date)}", styles["sig_meta"]))
        else:
            cell.append(Paragraph("Date: ____________________", styles["sig_meta"]))
        if sig and sig.is_signed and sig.signed_at:
            cell.append(Paragraph(f"Executed: {sig.signed_at.strftime('%d-%b-%Y %H:%M')}", styles["sig_meta"]))
        return cell

    sig_header = Paragraph("IN WITNESS WHEREOF, the parties hereto have executed this Agreement on the date first written above.", styles["body"])

    sig_tbl = Table(
        [
            [
                _sig_cell("PARTY_A", f"For {pa_name} (Party A)", pa.get("representative_name", ""), pa.get("representative_designation", "Authorized Signatory")),
                "",
                _sig_cell("PARTY_B", f"For {pb_name} (Party B)", pb.get("representative_name", ""), pb.get("representative_designation", "Authorized Signatory")),
            ]
        ],
        colWidths=[card_w, gap_w, card_w],
    )
    sig_tbl.setStyle(
        TableStyle(
            [
                ("LEFTPADDING", (0, 0), (-1, -1), 0),
                ("RIGHTPADDING", (0, 0), (-1, -1), 0),
                ("TOPPADDING", (0, 0), (-1, -1), 2),
                ("BOTTOMPADDING", (0, 0), (-1, -1), 2),
                ("VALIGN", (0, 0), (-1, -1), "TOP"),
            ]
        )
    )

    sig_block: list = [Spacer(1, 6 * mm), sig_header, Spacer(1, 4 * mm), sig_tbl]

    # Optional witnesses
    w1 = sigs_by_role.get("WITNESS_1")
    w2 = sigs_by_role.get("WITNESS_2")
    if (w1 and (w1.signatory_name or w1.signature_image)) or (w2 and (w2.signatory_name or w2.signature_image)):
        wit_tbl = Table(
            [
                [
                    _sig_cell("WITNESS_1", "Witness 1", "", "Signature & Name"),
                    "",
                    _sig_cell("WITNESS_2", "Witness 2", "", "Signature & Name"),
                ]
            ],
            colWidths=[card_w, gap_w, card_w],
        )
        wit_tbl.setStyle(
            TableStyle(
                [
                    ("LEFTPADDING", (0, 0), (-1, -1), 0),
                    ("RIGHTPADDING", (0, 0), (-1, -1), 0),
                    ("TOPPADDING", (0, 0), (-1, -1), 6),
                    ("BOTTOMPADDING", (0, 0), (-1, -1), 0),
                    ("VALIGN", (0, 0), (-1, -1), "TOP"),
                ]
            )
        )
        sig_block.append(wit_tbl)

    if agreement.signature_placement == "DEDICATED_PAGE":
        story.append(PageBreak())
    story.append(KeepTogether(sig_block))

    canvas_cls = _make_agreement_canvas(footer_left=footer_left, tagline=tagline)
    doc.build(story, canvasmaker=canvas_cls)
    return buf.getvalue()
