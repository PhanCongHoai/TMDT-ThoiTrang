const fs = require('fs');
const path = require('path');

const OUT_DIR = __dirname;
const GOLD = '#9a6b1f';
const INK = '#1b1b1b';
const MUTED = '#6b7280';
const PAPER = '#fffdf8';

function esc(value) {
  return String(value)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function lines(value) {
  return String(value).split('\n');
}

function textBlock(x, y, value, className = 'node-label', lineHeight = 24) {
  return lines(value).map((line, index) =>
    `<text x="${x}" y="${y + index * lineHeight}" class="${className}" text-anchor="middle">${esc(line)}</text>`
  ).join('');
}

function actor(x, y, label) {
  return [
    `<circle cx="${x}" cy="${y - 54}" r="25" class="actor-stroke"/>`,
    `<line x1="${x}" y1="${y - 29}" x2="${x}" y2="${y + 48}" class="actor-stroke"/>`,
    `<line x1="${x - 42}" y1="${y - 4}" x2="${x + 42}" y2="${y - 4}" class="actor-stroke"/>`,
    `<line x1="${x}" y1="${y + 48}" x2="${x - 35}" y2="${y + 103}" class="actor-stroke"/>`,
    `<line x1="${x}" y1="${y + 48}" x2="${x + 35}" y2="${y + 103}" class="actor-stroke"/>`,
    textBlock(x, y + 145, label, 'actor-label', 25)
  ].join('');
}

function externalSystem(x, y, width, height, label) {
  return [
    `<rect x="${x}" y="${y}" width="${width}" height="${height}" rx="8" class="external"/>`,
    textBlock(x + width / 2, y + height / 2 - (lines(label).length - 1) * 13, label, 'external-label', 26)
  ].join('');
}

function useCase(node) {
  const cx = node.x + node.w / 2;
  const cy = node.y + node.h / 2;
  const firstY = cy - (lines(node.label).length - 1) * 12;
  return [
    `<ellipse cx="${cx}" cy="${cy}" rx="${node.w / 2}" ry="${node.h / 2}" class="use-case"/>`,
    textBlock(cx, firstY + 5, node.label, 'node-label', 24)
  ].join('');
}

function association(x1, y1, x2, y2) {
  return `<line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" class="association"/>`;
}

function dashedArrow(x1, y1, x2, y2, label, labelX, labelY) {
  return [
    `<line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" class="dependency" marker-end="url(#open-arrow)"/>`,
    `<text x="${labelX}" y="${labelY}" class="relation-label" text-anchor="middle">&lt;&lt;${esc(label)}&gt;&gt;</text>`
  ].join('');
}

function nodeCenter(nodes, id) {
  const node = nodes.find(item => item.id === id);
  if (!node) throw new Error(`Unknown node: ${id}`);
  return { x: node.x + node.w / 2, y: node.y + node.h / 2, left: node.x, right: node.x + node.w };
}

function render({ file, title, systemTitle, actorLabel, nodes, actorLinks, external, relations }) {
  const width = 1600;
  const height = 1350;
  const boundary = { x: 360, y: 145, w: 1130, h: 1050 };
  const nodeMap = nodes;
  const parts = [];

  parts.push(`<?xml version="1.0" encoding="UTF-8"?>`);
  parts.push(`<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}" role="img" aria-labelledby="title desc">`);
  parts.push(`<title id="title">${esc(title)}</title><desc id="desc">Sơ đồ use case ${esc(title)} của hệ thống AURALIE.</desc>`);
  parts.push(`<defs>
    <marker id="open-arrow" markerWidth="12" markerHeight="12" refX="10" refY="6" orient="auto" markerUnits="strokeWidth">
      <path d="M1,1 L10,6 L1,11" fill="none" stroke="${INK}" stroke-width="1.5"/>
    </marker>
  </defs>`);
  parts.push(`<style>
    .page { fill: ${PAPER}; stroke: ${INK}; stroke-width: 2; }
    .boundary { fill: #fffefa; stroke: ${INK}; stroke-width: 2.5; }
    .boundary-title { font: 700 23px Georgia, serif; fill: ${INK}; }
    .title { font: 700 30px Georgia, serif; fill: ${INK}; }
    .subtitle { font: italic 18px Georgia, serif; fill: ${MUTED}; }
    .use-case { fill: #fff; stroke: ${INK}; stroke-width: 2.4; }
    .node-label { font: 600 18px Georgia, serif; fill: ${INK}; }
    .actor-stroke { fill: none; stroke: ${INK}; stroke-width: 2.5; }
    .actor-label { font: 700 18px Georgia, serif; fill: ${INK}; }
    .association { stroke: ${INK}; stroke-width: 2; }
    .dependency { stroke: ${INK}; stroke-width: 2; stroke-dasharray: 9 7; fill: none; }
    .relation-label { font: 15px Arial, sans-serif; fill: ${MUTED}; }
    .external { fill: #f5f0e6; stroke: ${GOLD}; stroke-width: 2.2; }
    .external-label { font: 700 17px Arial, sans-serif; fill: ${INK}; }
    .legend { font: 15px Arial, sans-serif; fill: ${INK}; }
  </style>`);
  parts.push(`<rect x="30" y="30" width="1540" height="1290" class="page"/>`);
  parts.push(`<text x="800" y="75" class="title" text-anchor="middle">${esc(title)}</text>`);
  parts.push(`<text x="800" y="108" class="subtitle" text-anchor="middle">Đặc tả sơ đồ ca sử dụng (UML 2.x)</text>`);
  parts.push(`<line x1="75" y1="130" x2="1525" y2="130" stroke="${INK}" stroke-width="2"/>`);
  parts.push(`<rect x="${boundary.x}" y="${boundary.y}" width="${boundary.w}" height="${boundary.h}" class="boundary"/>`);
  parts.push(`<text x="${boundary.x + 22}" y="${boundary.y + 35}" class="boundary-title">${esc(systemTitle)}</text>`);
  parts.push(`<line x1="${boundary.x + 20}" y1="${boundary.y + 52}" x2="${boundary.x + 630}" y2="${boundary.y + 52}" stroke="${GOLD}" stroke-width="2"/>`);

  parts.push(actor(165, 620, actorLabel));
  if (external) parts.push(externalSystem(external.x, external.y, external.w, external.h, external.label));

  for (const link of actorLinks) {
    const target = nodeCenter(nodeMap, link);
    parts.push(association(205, 620, target.left, target.y));
  }
  for (const node of nodeMap) parts.push(useCase(node));
  for (const relation of relations) {
    const from = nodeCenter(nodeMap, relation.from);
    const to = nodeCenter(nodeMap, relation.to);
    parts.push(dashedArrow(from.x, from.y, to.x, to.y, relation.label, relation.labelX, relation.labelY));
  }
  if (external) {
    const target = nodeCenter(nodeMap, external.to);
    parts.push(association(external.x, external.y + external.h / 2, target.right, target.y));
  }

  parts.push(`<line x1="75" y1="1235" x2="1525" y2="1235" stroke="${INK}" stroke-width="2"/>`);
  parts.push(`<line x1="105" y1="1270" x2="190" y2="1270" class="association"/><text x="210" y="1275" class="legend">Tương tác</text>`);
  parts.push(`<line x1="350" y1="1270" x2="435" y2="1270" class="dependency"/><text x="455" y="1275" class="legend">&lt;&lt;bao gồm&gt;&gt; / &lt;&lt;mở rộng&gt;&gt;</text>`);
  parts.push(`<ellipse cx="790" cy="1270" rx="45" ry="18" class="use-case"/><text x="855" y="1275" class="legend">Ca sử dụng</text>`);
  parts.push(`<circle cx="1085" cy="1252" r="15" class="actor-stroke"/><line x1="1085" y1="1267" x2="1085" y2="1292" class="actor-stroke"/><text x="1115" y="1275" class="legend">Tác nhân</text>`);
  parts.push(`</svg>`);

  fs.writeFileSync(path.join(OUT_DIR, file), parts.join('\n'), 'utf8');
}

const common = { w: 275, h: 86 };

render({
  file: 'UC_05_ADMIN_CATALOG_INVENTORY.svg',
  title: 'SƠ ĐỒ USE CASE: QUẢN TRỊ DANH MỤC, SẢN PHẨM & KHO',
  systemTitle: 'Hệ thống AURALIE – Danh mục, sản phẩm và kho',
  actorLabel: 'Quản trị viên',
  nodes: [
    { id: 'products', label: 'Quản lý sản phẩm\nvà biến thể', x: 430, y: 245, ...common },
    { id: 'categories', label: 'Quản lý\ndanh mục', x: 760, y: 245, ...common },
    { id: 'visibility', label: 'Bật / tắt hiển thị\nsản phẩm', x: 1090, y: 245, ...common },
    { id: 'inventory', label: 'Tra cứu\ntồn kho', x: 430, y: 425, ...common },
    { id: 'adjust', label: 'Điều chỉnh\ntồn kho', x: 760, y: 425, ...common },
    { id: 'importBatch', label: 'Nhập\nlô hàng', x: 1090, y: 425, ...common },
    { id: 'units', label: 'Theo dõi từng\nđơn vị hàng', x: 430, y: 605, ...common },
    { id: 'history', label: 'Tra cứu lịch sử\nbiến động kho', x: 760, y: 605, ...common },
    { id: 'returns', label: 'Xử lý hàng\nhoàn về kho', x: 1090, y: 605, ...common }
  ],
  actorLinks: ['products', 'categories', 'inventory', 'adjust', 'importBatch', 'units', 'history', 'returns'],
  relations: [
    { from: 'visibility', to: 'products', label: 'mở rộng', labelX: 940, labelY: 230 }
  ]
});

render({
  file: 'UC_06_ADMIN_ORDERS_PAYMENTS.svg',
  title: 'SƠ ĐỒ USE CASE: QUẢN TRỊ ĐƠN HÀNG, THANH TOÁN & HOÀN TIỀN',
  systemTitle: 'Hệ thống AURALIE – Vận hành đơn hàng',
  actorLabel: 'Quản trị viên',
  external: { x: 1240, y: 875, w: 260, h: 105, label: 'SePay /\nNgân hàng', to: 'reconcile' },
  nodes: [
    { id: 'manageOrders', label: 'Tra cứu và lọc\nđơn hàng', x: 430, y: 245, ...common },
    { id: 'status', label: 'Cập nhật trạng thái\nđơn hàng', x: 760, y: 245, ...common },
    { id: 'release', label: 'Giải phóng đơn\nhết hạn', x: 1090, y: 245, ...common },
    { id: 'reconcile', label: 'Đối soát giao dịch\nthanh toán', x: 430, y: 425, ...common },
    { id: 'resolve', label: 'Xử lý giao dịch SePay\nchưa khớp', x: 760, y: 425, ...common },
    { id: 'refundReport', label: 'Tra cứu yêu cầu\nhoàn tiền', x: 1090, y: 425, ...common },
    { id: 'approveRefund', label: 'Duyệt / từ chối\nhoàn tiền', x: 430, y: 605, ...common },
    { id: 'cashflow', label: 'Xem báo cáo\ndòng tiền', x: 760, y: 605, ...common },
    { id: 'export', label: 'Xuất báo cáo\ndoanh thu', x: 1090, y: 605, ...common }
  ],
  actorLinks: ['manageOrders', 'status', 'release', 'reconcile', 'refundReport', 'approveRefund', 'cashflow', 'export'],
  relations: [
    { from: 'resolve', to: 'reconcile', label: 'mở rộng', labelX: 620, labelY: 390 }
  ]
});

render({
  file: 'UC_07_ADMIN_CUSTOMERS_MARKETING.svg',
  title: 'SƠ ĐỒ USE CASE: QUẢN TRỊ KHÁCH HÀNG, NỘI DUNG & MARKETING',
  systemTitle: 'Hệ thống AURALIE – Khách hàng và marketing',
  actorLabel: 'Quản trị viên',
  nodes: [
    { id: 'customers', label: 'Quản lý tài khoản\nkhách hàng', x: 430, y: 205, ...common },
    { id: 'membership', label: 'Điều chỉnh hạng\nhội viên', x: 760, y: 205, ...common },
    { id: 'accountStatus', label: 'Khóa / mở\ntài khoản', x: 1090, y: 205, ...common },
    { id: 'reviews', label: 'Duyệt và xóa\nđánh giá', x: 430, y: 375, ...common },
    { id: 'inquiries', label: 'Xử lý liên hệ\nkhách hàng', x: 760, y: 375, ...common },
    { id: 'newsletter', label: 'Xem danh sách\nđăng ký bản tin', x: 1090, y: 375, ...common },
    { id: 'templates', label: 'Quản lý mẫu\nvoucher', x: 430, y: 545, ...common },
    { id: 'campaigns', label: 'Quản lý chiến dịch\nvoucher', x: 760, y: 545, ...common },
    { id: 'issue', label: 'Phát voucher thủ công\n/ theo chiến dịch', x: 1090, y: 545, ...common },
    { id: 'revoke', label: 'Thu hồi voucher\nchưa sử dụng', x: 430, y: 715, ...common },
    { id: 'audit', label: 'Tra cứu lịch sử\nvoucher', x: 760, y: 715, ...common }
  ],
  actorLinks: ['customers', 'membership', 'accountStatus', 'reviews', 'inquiries', 'newsletter', 'templates', 'campaigns', 'issue', 'revoke', 'audit'],
  relations: [
    { from: 'membership', to: 'customers', label: 'mở rộng', labelX: 590, labelY: 190 },
    { from: 'accountStatus', to: 'customers', label: 'mở rộng', labelX: 760, labelY: 165 },
    { from: 'issue', to: 'campaigns', label: 'mở rộng', labelX: 950, labelY: 520 },
    { from: 'revoke', to: 'audit', label: 'mở rộng', labelX: 590, labelY: 690 }
  ]
});

render({
  file: 'UC_08_ADMIN_ANALYTICS_AI.svg',
  title: 'SƠ ĐỒ USE CASE: PHÂN TÍCH HÀNH VI & AI',
  systemTitle: 'Hệ thống AURALIE – Phân tích và AI',
  actorLabel: 'Quản trị viên',
  external: { x: 1240, y: 875, w: 260, h: 105, label: 'AI Service', to: 'forecast' },
  nodes: [
    { id: 'dashboard', label: 'Xem dashboard\ntổng quan', x: 430, y: 205, ...common },
    { id: 'analytics', label: 'Phân tích hành vi\nvà phễu chuyển đổi', x: 760, y: 205, ...common },
    { id: 'realtime', label: 'Theo dõi dữ liệu\nthời gian thực', x: 1090, y: 205, ...common },
    { id: 'journey', label: 'Xem hành trình\nkhách hàng', x: 430, y: 375, ...common },
    { id: 'forecast', label: 'Xem dự báo nhu cầu\nsản phẩm', x: 760, y: 375, ...common },
    { id: 'lowStock', label: 'Phát hiện rủi ro\nsắp hết hàng', x: 1090, y: 375, ...common },
    { id: 'quality', label: 'Đánh giá chất lượng\ntư vấn AI', x: 430, y: 545, ...common },
    { id: 'train', label: 'Huấn luyện\nmô hình', x: 760, y: 545, ...common },
    { id: 'evaluate', label: 'Đánh giá\nmô hình', x: 1090, y: 545, ...common },
    { id: 'rollback', label: 'Rollback\nmô hình', x: 430, y: 715, ...common },
    { id: 'aiAudit', label: 'Tra cứu\naudit AI', x: 760, y: 715, ...common }
  ],
  actorLinks: ['dashboard', 'analytics', 'realtime', 'journey', 'forecast', 'quality', 'train', 'evaluate', 'rollback', 'aiAudit'],
  relations: [
    { from: 'lowStock', to: 'forecast', label: 'bao gồm', labelX: 950, labelY: 340 }
  ]
});

console.log('Generated admin use-case SVG files.');
