"""Shared look for the PDFs the app generates (data export, reports, loan lists)."""

from xml.sax.saxutils import escape

from reportlab.lib.colors import HexColor
from reportlab.lib.styles import ParagraphStyle
from reportlab.lib.units import mm
from reportlab.platypus import Paragraph, Table, TableStyle

INK = HexColor("#1F2232")
ACCENT = HexColor("#8E5F5B")
LINE = HexColor("#E3BAC6")


def data_table(
    header: list[str],
    rows: list[list[str]],
    widths_mm: list[float],
    style: ParagraphStyle,
    empty_text: str,
) -> Table | Paragraph:
    """A table with a bold header row repeated on each page, or `empty_text` when empty."""
    if not rows:
        return Paragraph(escape(empty_text), style)
    cells = [[Paragraph(f"<b>{escape(h)}</b>", style) for h in header]] + [
        [Paragraph(escape(str(c)), style) for c in row] for row in rows
    ]
    table = Table(cells, colWidths=[w * mm for w in widths_mm], repeatRows=1)
    table.setStyle(
        TableStyle(
            [
                ("LINEBELOW", (0, 0), (-1, 0), 0.8, ACCENT),
                ("LINEBELOW", (0, 1), (-1, -1), 0.3, LINE),
                ("VALIGN", (0, 0), (-1, -1), "TOP"),
                ("LEFTPADDING", (0, 0), (-1, -1), 3),
                ("RIGHTPADDING", (0, 0), (-1, -1), 3),
            ]
        )
    )
    return table
