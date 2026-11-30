"""
Generator chuẩn UML 2.5.1 (OMG) — Hệ thống AURALIÈ Haute Couture.
Xuất 5 sơ đồ máy trạng thái (State Machine Diagrams) sang:
- SVG vector chuẩn khổ A4 dọc (794 x 1123 px)
- PNG độ phân giải cao (2382 x 3369 px ~ 300 DPI)
- PDF khổ A4 dọc in ấn báo cáo đồ án

Phong cách: Học thuật đen trắng thuần túy (nền trắng, nét đen, chữ đen, không gradient, không đổ bóng).
"""

import html
import os
import subprocess
from pathlib import Path

ROOT_DIR = Path(__file__).resolve().parents[1]
OUT_DIR = ROOT_DIR
SVG_DIR = ROOT_DIR
PDF_DIR = ROOT_DIR

A4_W = 794
A4_H = 1123

CHROME_CANDIDATES = [
    r"C:\Program Files\Google\Chrome\Application\chrome.exe",
    r"C:\Program Files (x86)\Microsoft\Edge\Application\msedge.exe",
]


def find_browser():
    for path in CHROME_CANDIDATES:
        if os.path.exists(path):
            return path
    raise FileNotFoundError("Không tìm thấy Chrome hoặc Edge để render PNG/PDF.")


class UmlSvgBuilder:
    """Trình dựng SVG chuẩn UML 2.5.1 đen trắng khổ A4 dọc."""

    def __init__(self, frame_label: str, title: str, subtitle: str):
        self.elements = []
        self.frame_label = frame_label
        self.title = title
        self.subtitle = subtitle
        self._init_header()

    def _esc(self, text: str) -> str:
        return html.escape(str(text), quote=True)

    def _init_header(self):
        # Nền trắng tuyệt đối
        self.elements.append(f'<rect x="0" y="0" width="{A4_W}" height="{A4_H}" fill="#ffffff"/>')

        # Tiêu đề học thuật đầu trang A4
        self.elements.append(
            f'<text x="{A4_W // 2}" y="44" text-anchor="middle" '
            f'font-family="Times New Roman, Arial, serif" font-size="18" font-weight="bold" fill="#000000">'
            f'{self._esc(self.title)}</text>'
        )
        self.elements.append(
            f'<text x="{A4_W // 2}" y="66" text-anchor="middle" '
            f'font-family="Arial, sans-serif" font-size="11.5" fill="#000000">'
            f'{self._esc(self.subtitle)}</text>'
        )

        # Khung UML Frame (Boundary) chuẩn UML 2.5.1 với nhãn góc ngũ giác (pentagon)
        fx, fy, fw, fh = 34, 86, A4_W - 68, A4_H - 122
        self.elements.append(
            f'<rect x="{fx}" y="{fy}" width="{fw}" height="{fh}" fill="#ffffff" stroke="#000000" stroke-width="1.5"/>'
        )
        label_w = max(160, len(self.frame_label) * 7.6 + 28)
        lx, ly, lh = fx, fy, 26
        pts = f"{lx},{ly} {lx + label_w},{ly} {lx + label_w},{ly + lh - 8} {lx + label_w - 8},{ly + lh} {lx},{ly + lh}"
        self.elements.append(
            f'<polygon points="{pts}" fill="#ffffff" stroke="#000000" stroke-width="1.3"/>'
        )
        self.elements.append(
            f'<text x="{lx + 10}" y="{ly + 17}" font-family="Arial, sans-serif" font-size="11.5" '
            f'font-weight="bold" fill="#000000">{self._esc(self.frame_label)}</text>'
        )

    def add_initial(self, cx: float, cy: float, r: float = 9):
        self.elements.append(f'<circle cx="{cx}" cy="{cy}" r="{r}" fill="#000000" stroke="#000000" stroke-width="1"/>')

    def add_final(self, cx: float, cy: float, r_outer: float = 12, r_inner: float = 7):
        self.elements.append(
            f'<circle cx="{cx}" cy="{cy}" r="{r_outer}" fill="#ffffff" stroke="#000000" stroke-width="1.6"/>'
        )
        self.elements.append(f'<circle cx="{cx}" cy="{cy}" r="{r_inner}" fill="#000000"/>')

    def add_choice(self, cx: float, cy: float, size: float = 15):
        pts = f"{cx},{cy - size} {cx + size},{cy} {cx},{cy + size} {cx - size},{cy}"
        self.elements.append(
            f'<polygon points="{pts}" fill="#ffffff" stroke="#000000" stroke-width="1.6"/>'
        )

    def add_state(self, x: float, y: float, w: float, h: float, name: str, code: str = "", compartments=None):
        self.elements.append(
            f'<rect x="{x}" y="{y}" width="{w}" height="{h}" rx="10" ry="10" '
            f'fill="#ffffff" stroke="#000000" stroke-width="1.6"/>'
        )
        cx = x + w / 2
        if compartments:
            title_y = y + 21
            self.elements.append(
                f'<text x="{cx}" y="{title_y}" text-anchor="middle" font-family="Arial, sans-serif" '
                f'font-size="12" font-weight="bold" fill="#000000">{self._esc(name)}</text>'
            )
            if code:
                self.elements.append(
                    f'<text x="{cx}" y="{title_y + 15}" text-anchor="middle" font-family="Arial, sans-serif" '
                    f'font-size="10.5" fill="#000000">{self._esc(code)}</text>'
                )
                div_y = y + 43
            else:
                div_y = y + 29
            self.elements.append(
                f'<line x1="{x}" y1="{div_y}" x2="{x + w}" y2="{div_y}" stroke="#000000" stroke-width="1.1"/>'
            )
            cur_y = div_y + 16
            for line in compartments:
                self.elements.append(
                    f'<text x="{x + 10}" y="{cur_y}" text-anchor="start" font-family="Arial, sans-serif" '
                    f'font-size="10.2" fill="#000000">{self._esc(line)}</text>'
                )
                cur_y += 15
        else:
            if code:
                self.elements.append(
                    f'<text x="{cx}" y="{y + h / 2 - 4}" text-anchor="middle" font-family="Arial, sans-serif" '
                    f'font-size="12" font-weight="bold" fill="#000000">{self._esc(name)}</text>'
                )
                self.elements.append(
                    f'<text x="{cx}" y="{y + h / 2 + 13}" text-anchor="middle" font-family="Arial, sans-serif" '
                    f'font-size="10.5" fill="#000000">{self._esc(code)}</text>'
                )
            else:
                self.elements.append(
                    f'<text x="{cx}" y="{y + h / 2 + 4}" text-anchor="middle" font-family="Arial, sans-serif" '
                    f'font-size="12" font-weight="bold" fill="#000000">{self._esc(name)}</text>'
                )

    def add_composite_box(self, x: float, y: float, w: float, h: float, title: str, divider_y: float = None, subtitle: str = None, title_x: float = None):
        self.elements.append(
            f'<rect x="{x}" y="{y}" width="{w}" height="{h}" rx="12" ry="12" '
            f'fill="#ffffff" stroke="#000000" stroke-width="1.5"/>'
        )
        tx = title_x if title_x is not None else x + 14
        self.elements.append(
            f'<text x="{tx}" y="{y + 20}" text-anchor="start" font-family="Arial, sans-serif" '
            f'font-size="11.5" font-weight="bold" fill="#000000">{self._esc(title)}</text>'
        )
        header_h = 28
        if subtitle:
            self.elements.append(
                f'<text x="{tx}" y="{y + 36}" text-anchor="start" font-family="Arial, sans-serif" '
                f'font-size="10.2" fill="#000000">{self._esc(subtitle)}</text>'
            )
            header_h = 44
        self.elements.append(
            f'<line x1="{x}" y1="{y + header_h}" x2="{x + w}" y2="{y + header_h}" stroke="#000000" stroke-width="1.1"/>'
        )
        if divider_y is not None:
            self.elements.append(
                f'<line x1="{x}" y1="{divider_y}" x2="{x + w}" y2="{divider_y}" '
                f'stroke="#000000" stroke-width="1.3" stroke-dasharray="6,5"/>'
            )

    def add_region_label(self, x: float, y: float, text: str):
        self.elements.append(
            f'<text x="{x}" y="{y}" font-family="Arial, sans-serif" font-size="11" '
            f'font-weight="bold" font-style="italic" fill="#000000">{self._esc(text)}</text>'
        )

    def add_transition(self, points, label_lines=None, label_pos=None, anchor="middle", dashed=False):
        pts_str = " ".join(f"{px},{py}" for px, py in points)
        dash = ' stroke-dasharray="5,4"' if dashed else ""
        self.elements.append(
            f'<polyline points="{pts_str}" fill="none" stroke="#000000" stroke-width="1.35"{dash} '
            f'marker-end="url(#uml-open-arrow)"/>'
        )
        if label_lines and label_pos:
            lx, ly = label_pos
            if isinstance(label_lines, str):
                label_lines = [label_lines]
            line_h = 14
            max_chars = max(len(line) for line in label_lines)
            box_w = max_chars * 5.6 + 8
            box_h = len(label_lines) * line_h + 2
            if anchor == "middle":
                bx = lx - box_w / 2
            elif anchor == "end":
                bx = lx - box_w + 3
            else:
                bx = lx - 3
            by = ly - 11
            self.elements.append(
                f'<rect x="{bx:.1f}" y="{by:.1f}" width="{box_w:.1f}" height="{box_h:.1f}" fill="#ffffff" stroke="none"/>'
            )
            for idx, line in enumerate(label_lines):
                self.elements.append(
                    f'<text x="{lx}" y="{ly + idx * line_h}" text-anchor="{anchor}" '
                    f'font-family="Arial, sans-serif" font-size="10.3" fill="#000000">{self._esc(line)}</text>'
                )

    def add_note(self, x: float, y: float, w: float, h: float, lines, link_to=None):
        fold = 12
        pts = f"{x},{y} {x + w - fold},{y} {x + w},{y + fold} {x + w},{y + h} {x},{y + h}"
        self.elements.append(
            f'<polygon points="{pts}" fill="#ffffff" stroke="#000000" stroke-width="1.2"/>'
        )
        self.elements.append(
            f'<polyline points="{x + w - fold},{y} {x + w - fold},{y + fold} {x + w},{y + fold}" '
            f'fill="none" stroke="#000000" stroke-width="1.1"/>'
        )
        if link_to:
            (sx, sy), (tx, ty) = link_to
            self.elements.append(
                f'<line x1="{sx}" y1="{sy}" x2="{tx}" y2="{ty}" stroke="#000000" stroke-width="1.1" stroke-dasharray="4,4"/>'
            )
        cur_y = y + 18
        for idx, line in enumerate(lines):
            fw = "bold" if idx == 0 else "normal"
            self.elements.append(
                f'<text x="{x + 10}" y="{cur_y}" font-family="Arial, sans-serif" font-size="10.2" '
                f'font-weight="{fw}" fill="#000000">{self._esc(line)}</text>'
            )
            cur_y += 15

    def add_legend(self, y: float = 1046):
        self.elements.append(
            f'<text x="42" y="{y}" font-family="Arial, sans-serif" font-size="9.8" fill="#000000">'
            f'Chú giải UML 2.5.1: ● Initial  |  ◉ Final  |  ◇ Choice  |  Hộp bo góc: State  |  Nhãn chuyển: event [guard] / effect'
            f'</text>'
        )

    def to_svg(self) -> str:
        defs = """  <defs>
    <marker id="uml-open-arrow" viewBox="0 0 12 10" refX="10.5" refY="5" markerWidth="10" markerHeight="10" orient="auto-start-reverse">
      <path d="M 1.5 1.5 L 10.5 5 L 1.5 8.5" fill="none" stroke="#000000" stroke-width="1.4" stroke-linecap="round" stroke-linejoin="round"/>
    </marker>
  </defs>"""
        body = "\n  ".join(self.elements)
        return (
            f'<?xml version="1.0" encoding="UTF-8"?>\n'
            f'<svg xmlns="http://www.w3.org/2000/svg" width="{A4_W}" height="{A4_H}" viewBox="0 0 {A4_W} {A4_H}">\n'
            f'{defs}\n  {body}\n</svg>\n'
        )


def build_diagram_01() -> str:
    b = UmlSvgBuilder(
        frame_label="stm Trạng thái Đơn hàng (orders.status)",
        title="SƠ ĐỒ MÁY TRẠNG THÁI ĐƠN HÀNG",
        subtitle="Đối tượng: orders.status | Chuẩn OMG UML 2.5.1 — Hệ thống AURALIÈ Haute Couture",
    )

    # Initial -> single transition -> Choice
    b.add_initial(380, 146)
    b.add_choice(380, 212)
    b.add_transition([(380, 155), (380, 197)], ["createOrder"], (390, 180), anchor="start")

    # States
    b.add_state(58, 282, 186, 76, "Chờ thanh toán", "(PENDING)", ["entry / holdStock(15m)"])
    b.add_state(458, 282, 200, 76, "Đã xác nhận", "(CONFIRMED)", ["entry / reserveStock()"])

    b.add_transition(
        [(365, 212), (151, 212), (151, 282)],
        ["[method == SEPAY_QR && total > 0]"],
        (254, 204),
        anchor="middle",
    )
    b.add_transition(
        [(395, 212), (558, 212), (558, 282)],
        ["[method IN (COD, VISA) || total == 0]"],
        (518, 204),
        anchor="middle",
    )

    # PENDING -> CONFIRMED
    b.add_transition(
        [(244, 320), (458, 320)],
        ["sepayWebhook [totalPaid >= totalAmount]", "/ setPaid(); recordTransaction()"],
        (351, 298),
        anchor="middle",
    )

    # PROCESSING & SHIPPED
    b.add_state(358, 456, 184, 62, "Đang chuẩn bị hàng", "(PROCESSING)")
    b.add_state(458, 614, 200, 62, "Đang giao hàng", "(SHIPPED)")

    # CONFIRMED -> PROCESSING
    b.add_transition(
        [(516, 358), (516, 412), (450, 412), (450, 456)],
        ["prepareOrder [admin]"],
        (442, 434),
        anchor="end",
    )

    # CONFIRMED -> SHIPPED (direct) - keep label completely inside right margin
    b.add_transition(
        [(626, 358), (626, 614)],
        ["shipOrder", "[COD || PAID]"],
        (636, 482),
        anchor="start",
    )

    # PROCESSING -> SHIPPED
    b.add_transition(
        [(450, 518), (450, 566), (526, 566), (526, 614)],
        ["shipOrder [COD || PAID]"],
        (444, 560),
        anchor="end",
    )

    # COMPLETED & CANCELLED
    b.add_state(
        458,
        768,
        220,
        82,
        "Đã hoàn thành",
        "(COMPLETED)",
        ["entry / setCompletedAt()", "if (COD): recordCodPaid()"],
    )
    b.add_state(58, 768, 224, 78, "Đã hủy", "(CANCELLED)", ["entry / releaseStock()"])

    # SHIPPED -> COMPLETED
    b.add_transition(
        [(568, 676), (568, 768)],
        ["completeOrder [admin]"],
        (578, 724),
        anchor="start",
    )

    # 4 Cancellation transitions routed cleanly without crossing any state box or label
    b.add_transition(
        [(112, 358), (112, 768)],
        ["cancelOrExpire", "[customer || after(15m)]"],
        (118, 535),
        anchor="start",
    )
    b.add_transition(
        [(478, 358), (478, 390), (262, 390), (262, 768)],
        ["cancelOrder [admin || customer]"],
        (354, 384),
        anchor="middle",
    )
    b.add_transition(
        [(358, 487), (306, 487), (306, 718), (220, 718), (220, 768)],
        ["cancelOrder [admin]"],
        (306, 604),
        anchor="middle",
    )
    b.add_transition(
        [(458, 645), (344, 645), (344, 742), (170, 742), (170, 768)],
        ["rejectDelivery", "[customerRefused]"],
        (344, 694),
        anchor="middle",
    )

    # Final State
    b.add_final(397, 946)
    b.add_transition([(170, 846), (170, 946), (385, 946)])
    b.add_transition([(568, 850), (568, 946), (409, 946)])

    b.add_note(
        58,
        966,
        680,
        56,
        [
            "Ghi chú quy tắc nghiệp vụ (OrderStateMachine & OrderService):",
            "- Chuyển sang SHIPPED / COMPLETED bị chặn nếu phương thức là SEPAY_QR hoặc VISA nhưng chưa PAID.",
            "- Trạng thái COMPLETED và CANCELLED là trạng thái kết thúc; lịch sử chuyển được lưu vào order_status_history.",
        ],
    )
    b.add_legend(1062)
    return b.to_svg()


def build_diagram_02() -> str:
    b = UmlSvgBuilder(
        frame_label="stm Thanh toán & Đối soát SePay",
        title="SƠ ĐỒ MÁY TRẠNG THÁI THANH TOÁN & ĐỐI SOÁT SEPAY",
        subtitle="Phân vùng trực giao cho 2 vòng đời độc lập (UML 2.5.1 Orthogonal Regions) — AURALIÈ",
    )

    # Composite State with two Orthogonal Regions
    b.add_composite_box(
        48,
        126,
        698,
        894,
        "Hệ thống Tiếp nhận & Đối soát Thanh toán SePay (Composite State)",
        divider_y=720,
    )

    # Region 1: sepay_checkout_sessions
    b.add_region_label(66, 174, "Vùng 1: Phiên thanh toán VietQR (sepay_checkout_sessions)")
    b.add_initial(114, 224)
    b.add_state(
        180,
        188,
        208,
        74,
        "Chờ chuyển khoản",
        "(UNPAID)",
        ["entry / holdStock(15m); genQR()"],
    )
    b.add_transition([(123, 224), (180, 224)], ["createSession"], (151, 210), anchor="middle")

    # Choice after webhook
    b.add_choice(476, 224)
    b.add_transition(
        [(388, 224), (461, 224)],
        ["sepayWebhook", "[transferType == 'in']"],
        (424, 206),
        anchor="middle",
    )

    # PAID & PARTIALLY_PAID
    b.add_state(
        508,
        336,
        204,
        78,
        "Đã thanh toán đủ/thừa",
        "(PAID)",
        ["entry / createOrder(CONFIRMED)", "recordPaymentTransaction()"],
    )
    b.add_state(
        180,
        336,
        208,
        74,
        "Chuyển thiếu tiền",
        "(PARTIALLY_PAID)",
        ["entry / addReceivedAmount()"],
    )

    b.add_transition(
        [(491, 224), (610, 224), (610, 336)],
        ["[received + amount >= total]", "/ setOrderPaid()"],
        (600, 272),
        anchor="middle",
    )
    b.add_transition(
        [(476, 239), (476, 294), (284, 294), (284, 336)],
        ["[received + amount < total] / addTransfer()"],
        (380, 288),
        anchor="middle",
    )
    # PARTIALLY_PAID -> c_pay (bổ sung tiền)
    b.add_transition(
        [(388, 373), (442, 373), (442, 239), (461, 224)],
        ["sepayWebhook", "[amount > 0]"],
        (434, 342),
        anchor="middle",
    )

    # EXPIRED & LATE_PAYMENT
    b.add_state(
        180,
        498,
        208,
        74,
        "Phiên hết hạn",
        "(EXPIRED)",
        ["entry / releaseStock(); expired=1"],
    )
    b.add_transition(
        [(180, 240), (114, 240), (114, 520), (180, 520)],
        ["expireTimeout [after 15m]"],
        (114, 395),
        anchor="middle",
    )
    b.add_transition(
        [(284, 410), (284, 498)],
        ["expireTimeout [after 15m]"],
        (294, 454),
        anchor="start",
    )

    b.add_state(
        180,
        626,
        208,
        70,
        "Chuyển muộn sau hạn",
        "(LATE_PAYMENT)",
        ["entry / recordTransfer(late=1)"],
    )
    b.add_transition(
        [(284, 572), (284, 626)],
        ["sepayWebhook [amount > 0]"],
        (294, 602),
        anchor="start",
    )

    # Final State in Region 1
    b.add_final(610, 661)
    b.add_transition([(610, 414), (610, 649)])
    b.add_transition([(388, 535), (552, 535), (552, 661), (598, 661)], ["[noLateTransfer]"], (486, 528), anchor="middle")
    b.add_transition([(388, 661), (598, 661)], ["[reconciled]"], (493, 654), anchor="middle")

    # Region 2: sepay_unmatched_transactions — labels cleanly separated from state boxes
    b.add_region_label(66, 744, "Vùng 2: Giao dịch SePay chưa khớp mã đơn (sepay_unmatched_transactions)")
    b.add_initial(96, 858)
    b.add_state(
        148,
        822,
        204,
        74,
        "Tiền vào chưa khớp mã",
        "(UNMATCHED)",
        ["entry / recordUnmatchedTx()"],
    )
    b.add_transition(
        [(105, 858), (148, 858)],
        ["webhook", "[!matchOrder]"],
        (122, 838),
        anchor="middle",
    )

    b.add_choice(412, 858)
    b.add_transition(
        [(352, 858), (397, 858)],
        ["resolve", "[admin]"],
        (376, 840),
        anchor="middle",
    )

    b.add_state(526, 770, 152, 60, "Đã khớp đối soát", "(MATCHED)")
    b.add_state(526, 888, 152, 60, "Đã bỏ qua", "(IGNORED)")

    b.add_transition(
        [(412, 843), (412, 800), (526, 800)],
        ["[MATCHED] / linkOrder()"],
        (466, 790),
        anchor="middle",
    )
    b.add_transition(
        [(412, 873), (412, 918), (526, 918)],
        ["[IGNORED] / closeItem()"],
        (466, 908),
        anchor="middle",
    )

    b.add_final(714, 858)
    b.add_transition([(678, 800), (714, 800), (714, 846)])
    b.add_transition([(678, 918), (714, 918), (714, 870)])

    b.add_note(
        64,
        960,
        666,
        46,
        [
            "Ghi chú: Vùng 1 và Vùng 2 dùng hai Initial Pseudostate tách biệt trong Composite State theo chuẩn UML 2.5.1.",
            "Chuyển muộn (LATE_PAYMENT) không tự hồi sinh đơn nhằm chống âm kho; dữ liệu phục vụ API đối soát.",
        ],
    )
    b.add_legend(1062)
    return b.to_svg()


def build_diagram_03() -> str:
    b = UmlSvgBuilder(
        frame_label="stm Trạng thái Hoàn tiền (refund_records.status)",
        title="SƠ ĐỒ MÁY TRẠNG THÁI HOÀN TIỀN",
        subtitle="Đối tượng: refund_records.status | Chuẩn OMG UML 2.5.1 — Hệ thống AURALIÈ Haute Couture",
    )

    b.add_initial(397, 152)
    b.add_choice(397, 232)
    b.add_transition(
        [(397, 161), (397, 217)],
        ["createRefund [amount > 0 && sumRefunds + amount <= totalPaid]"],
        (408, 192),
        anchor="start",
    )

    # States
    b.add_state(
        76,
        326,
        244,
        78,
        "Chờ duyệt hoàn tiền",
        "(PENDING)",
        ["entry / insertRefund('PENDING')"],
    )
    b.add_state(
        474,
        326,
        244,
        82,
        "Đã xác nhận hoàn tiền",
        "(CONFIRMED)",
        ["entry / postCashOut(); deductNetRev()"],
    )

    b.add_transition(
        [(382, 232), (198, 232), (198, 326)],
        ["[initialStatus == PENDING]"],
        (285, 224),
        anchor="middle",
    )
    b.add_transition(
        [(412, 232), (596, 232), (596, 326)],
        ["[initialStatus == CONFIRMED]"],
        (506, 224),
        anchor="middle",
    )

    # PENDING -> CONFIRMED
    b.add_transition(
        [(320, 366), (474, 366)],
        ["approveRefund [admin]", "/ setStatus('CONFIRMED')"],
        (397, 344),
        anchor="middle",
    )

    # PENDING -> REJECTED
    b.add_state(
        76,
        558,
        244,
        78,
        "Từ chối hoàn tiền",
        "(REJECTED)",
        ["entry / keepRevenueUnchanged()"],
    )
    b.add_transition(
        [(198, 404), (198, 558)],
        ["rejectRefund [admin]", "/ setStatus('REJECTED')"],
        (208, 476),
        anchor="start",
    )

    # CONFIRMED -> Choice (Effect on orders.payment_status)
    b.add_choice(596, 536)
    b.add_transition(
        [(596, 408), (596, 521)],
        ["reconcileOrderPayment"],
        (606, 468),
        anchor="start",
    )

    # Final State
    b.add_final(397, 796)
    b.add_transition([(198, 636), (198, 796), (385, 796)], ["[completed]"], (208, 718), anchor="start")
    b.add_transition(
        [(581, 536), (446, 536), (446, 766), (407, 788)],
        ["[confirmedTotal < totalPaid]", "/ keepOrderStatus('PAID')"],
        (446, 636),
        anchor="middle",
    )
    b.add_transition(
        [(611, 536), (692, 536), (692, 796), (409, 796)],
        ["[confirmedTotal >= totalPaid]", "/ setOrderStatus('REFUNDED')"],
        (610, 650),
        anchor="middle",
    )

    b.add_note(
        76,
        884,
        642,
        92,
        [
            "Ghi chú thiết kế UML 2.5.1 & Nghiệp vụ tài chính (reports.repository.js):",
            "1. Bảng refund_records chỉ có 3 trạng thái thực tế: PENDING, CONFIRMED và REJECTED.",
            "2. Việc giữ orders.payment_status = PAID (khi hoàn một phần) hay chuyển sang REFUNDED (khi hoàn đủ)",
            "   là tác dụng phụ (effect) tại Choice sau CONFIRMED, không phải trạng thái riêng của phiếu hoàn.",
            "3. Chỉ các bản ghi ở trạng thái CONFIRMED mới được tính giảm trừ vào doanh thu sau hoàn và dòng tiền.",
        ],
    )
    b.add_legend(1062)
    return b.to_svg()


def build_diagram_04() -> str:
    b = UmlSvgBuilder(
        frame_label="stm Trạng thái Tồn kho Biến thể (inventory_movements)",
        title="SƠ ĐỒ MÁY TRẠNG THÁI TỒN KHO BIẾN THỂ",
        subtitle="Đối tượng: Đơn vị tồn kho (product_variants / inventory_movements) | Chuẩn OMG UML 2.5.1",
    )

    b.add_initial(397, 146)
    b.add_state(
        214,
        226,
        366,
        82,
        "Tồn khả dụng trên kệ",
        "(AVAILABLE)",
        ["entry / stock_quantity += qty; logMovement(IMPORT/RELEASE)"],
    )
    b.add_transition(
        [(397, 155), (397, 226)],
        ["importBatch [admin] / insertMovement('IMPORT')"],
        (408, 192),
        anchor="start",
    )

    # Self-transition on AVAILABLE
    b.add_transition(
        [(580, 248), (682, 248), (682, 292), (580, 292)],
        ["importAdjust [admin]", "/ stock += qty; log('IMPORT')"],
        (648, 226),
        anchor="middle",
    )

    # RESERVED
    b.add_state(
        118,
        476,
        266,
        86,
        "Đang giữ chỗ",
        "(RESERVED)",
        ["entry / stock_quantity -= qty", "do / logMovement('RESERVE')"],
    )
    b.add_transition(
        [(280, 308), (280, 476)],
        ["reserveCheckout [stock >= qty]", "/ linkRef(ORDER | SEPAY_SESSION)"],
        (290, 386),
        anchor="start",
    )

    # RESERVED -> AVAILABLE (RELEASE) — placed completely outside on the left without overlapping
    b.add_transition(
        [(118, 519), (58, 519), (58, 267), (214, 267)],
        ["cancelOrExpire", "[cancelled || after(15m)]", "/ logMovement('RELEASE')"],
        (132, 344),
        anchor="middle",
    )

    # EXPORTED
    b.add_state(
        444,
        674,
        266,
        82,
        "Đã xuất khỏi kho",
        "(EXPORTED)",
        ["entry / finalizeOut(); logMovement('EXPORT')"],
    )

    # AVAILABLE -> EXPORTED (manual EXPORT)
    b.add_transition(
        [(520, 308), (520, 444), (626, 444), (626, 674)],
        ["manualExport [admin && stock >= qty]", "/ stock -= qty; log('EXPORT')"],
        (626, 512),
        anchor="middle",
    )

    # RESERVED -> EXPORTED (completeOrder)
    b.add_transition(
        [(251, 562), (251, 715), (444, 715)],
        ["completeOrder [status == COMPLETED]", "/ confirmSale()"],
        (308, 692),
        anchor="middle",
    )

    # Final State
    b.add_final(577, 844)
    b.add_transition([(577, 756), (577, 832)])

    b.add_note(
        76,
        894,
        642,
        82,
        [
            "Ghi chú chuẩn hóa UML 2.5.1 (inventory.service.js & orders.repository.js):",
            "- Các sự kiện IMPORT, EXPORT, RESERVE, RELEASE được biểu diễn trên Transition và ghi vào inventory_movements.",
            "- Không tách hành động hoàn kho thành State riêng; khi hủy đơn hoặc hết hạn 15p, hàng quay trực tiếp về AVAILABLE.",
            "- Sử dụng khóa bi quan WITH (UPDLOCK, ROWLOCK) khi giữ chỗ nhằm đảm bảo tồn kho không bao giờ âm.",
        ],
    )
    b.add_legend(1062)
    return b.to_svg()


def build_diagram_05() -> str:
    b = UmlSvgBuilder(
        frame_label="stm Hạng Thành viên VIP (users.vip_tier)",
        title="SƠ ĐỒ MÁY TRẠNG THÁI HẠNG THÀNH VIÊN VIP",
        subtitle="Đối tượng: users.vip_tier & membership_history | Chuẩn OMG UML 2.5.1 — AURALIÈ",
    )

    # Composite superstate enclosing the 5 active membership tiers (title shifted right of entry line at x=112)
    b.add_composite_box(
        48,
        180,
        698,
        670,
        "ActiveMember (Hội viên Đang Hoạt động)",
        subtitle="internal: adminAdjustFloor [targetTier in tiers] / set vip_tier_floor; insert membership_history",
        title_x=144,
    )

    # Initial outside composite -> Choice -> enter tier (no text crossing at x=112)
    b.add_initial(112, 130)
    b.add_transition([(112, 139), (112, 240)], ["register / createUser()"], (122, 156), anchor="start")
    b.add_choice(112, 255)

    # 5 real states of users.vip_tier in clean A4 layout
    b.add_state(80, 326, 206, 68, "Thành viên Chuẩn", "(STANDARD: < 20M)")
    b.add_state(468, 326, 210, 68, "Hạng Bạc", "(SILVER: >= 20M)")
    b.add_state(468, 498, 210, 68, "Hạng Vàng", "(GOLD: >= 50M)")
    b.add_state(80, 498, 206, 68, "Bạch Kim", "(PLATINUM: >= 80M)")
    b.add_state(80, 682, 214, 74, "Thượng Lưu VIP", "(VIP: >= 110M)", ["entry / unlockVipPrivileges()"])

    b.add_transition(
        [(112, 270), (112, 326)],
        ["[floor == null || floor == STANDARD]"],
        (172, 298),
        anchor="middle",
    )
    b.add_transition(
        [(127, 255), (573, 255), (573, 326)],
        ["[floor == SILVER] / setFloor('SILVER')"],
        (418, 248),
        anchor="middle",
    )

    # Tier upgrades by total_spent
    b.add_transition(
        [(286, 360), (468, 360)],
        ["orderCompleted", "[total_spent >= 20M]"],
        (377, 340),
        anchor="middle",
    )
    b.add_transition(
        [(573, 394), (573, 498)],
        ["orderCompleted", "[total_spent >= 50M]"],
        (582, 440),
        anchor="start",
    )
    b.add_transition(
        [(468, 532), (286, 532)],
        ["orderCompleted", "[total_spent >= 80M]"],
        (377, 512),
        anchor="middle",
    )
    b.add_transition(
        [(183, 566), (183, 682)],
        ["orderCompleted", "[total_spent >= 110M]"],
        (194, 620),
        anchor="start",
    )

    # UML Note (pure B&W dog-ear) explaining effective tier computation & floor override
    b.add_note(
        368,
        660,
        352,
        118,
        [
            "Quy tắc tính hạng hiệu lực (membership.js):",
            "vip_tier = max(tier(spent.total_spent), vip_tier_floor)",
            "- Khách có thể được Admin nâng thẳng lên bất kỳ",
            "  hạng cao hơn (SILVER..VIP) thông qua PUT /users/:id.",
            "- Mọi lần đổi hạng đều ghi log vào membership_history",
            "  (from_tier, to_tier, reason, updated_by, changed_at).",
        ],
        link_to=((368, 718), (294, 718)),
    )

    # Final State: account deletion only when no orders exist
    b.add_final(397, 938)
    b.add_transition(
        [(397, 850), (397, 926)],
        ["deleteUser [admin && total_orders == 0] / removeAccount()"],
        (408, 892),
        anchor="start",
    )

    b.add_note(
        60,
        966,
        674,
        58,
        [
            "Ràng buộc toàn vẹn kế toán (users.routes.js):",
            "- Chỉ đơn hàng ở trạng thái COMPLETED và (PAID hoặc COD) mới được cộng vào spent.total_spent.",
            "- Tài khoản đã phát sinh đơn hàng (total_orders > 0) bị chặn xóa nhằm bảo toàn dữ liệu hóa đơn.",
        ],
    )
    b.add_legend(1062)
    return b.to_svg()


DIAGRAMS = {
    "01_so_do_trang_thai_don_hang": build_diagram_01,
    "02_so_do_trang_thai_thanh_toan_sepay": build_diagram_02,
    "03_so_do_trang_thai_hoan_tien": build_diagram_03,
    "04_so_do_trang_thai_ton_kho": build_diagram_04,
    "05_so_do_trang_thai_hang_thanh_vien": build_diagram_05,
}


def render_with_browser(browser_exe: str, svg_path: Path, png_path: Path, pdf_path: Path):
    # Tạo HTML wrapper nhúng SVG vừa khít khổ A4 (0 margin) để xuất PDF & PNG siêu nét
    html_wrapper = svg_path.with_suffix(".render.html")
    svg_content = svg_path.read_text(encoding="utf-8")
    html_doc = f"""<!DOCTYPE html>
<html lang="vi">
<head>
  <meta charset="utf-8">
  <style>
    @page {{ size: A4 portrait; margin: 0; }}
    html, body {{ margin: 0; padding: 0; width: 794px; height: 1123px; background: #fff; overflow: hidden; }}
    svg {{ display: block; width: 794px; height: 1123px; }}
  </style>
</head>
<body>{svg_content}</body>
</html>"""
    html_wrapper.write_text(html_doc, encoding="utf-8")
    try:
        file_url = html_wrapper.resolve().as_uri()
        subprocess.run(
            [
                browser_exe,
                "--headless",
                "--disable-gpu",
                "--no-sandbox",
                f"--screenshot={str(png_path)}",
                "--window-size=794,1123",
                "--force-device-scale-factor=3",
                file_url,
            ],
            check=True,
            stdout=subprocess.DEVNULL,
            stderr=subprocess.DEVNULL,
        )
        subprocess.run(
            [
                browser_exe,
                "--headless",
                "--disable-gpu",
                "--no-sandbox",
                "--print-to-pdf-no-header",
                f"--print-to-pdf={str(pdf_path)}",
                file_url,
            ],
            check=True,
            stdout=subprocess.DEVNULL,
            stderr=subprocess.DEVNULL,
        )
    finally:
        if html_wrapper.exists():
            html_wrapper.unlink()


def main():
    browser_exe = find_browser()
    print(f"[UML Renderer] Using browser: {browser_exe}")
    for name, builder in DIAGRAMS.items():
        svg_path = OUT_DIR / f"{name}.svg"
        png_path = OUT_DIR / f"{name}.png"
        pdf_path = OUT_DIR / f"{name}.pdf"

        svg_path.write_text(builder(), encoding="utf-8")
        render_with_browser(browser_exe, svg_path, png_path, pdf_path)
        print(
            f"[OK] {name} -> SVG ({svg_path.stat().st_size:,} B), "
            f"PNG ({png_path.stat().st_size:,} B), PDF ({pdf_path.stat().st_size:,} B)"
        )


if __name__ == "__main__":
    main()
