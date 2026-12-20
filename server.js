// Bot kiem tra trang web - Node >=18, khong can thu vien ngoai.
// Kiem tra moi 5 phut (doi bang bien CHECK_INTERVAL_MS), loi 2 lan lien tiep moi coi la sap.
// Trang thai: GET / (trang HTML), GET /api/status (JSON), GET /healthz (song).
// Khong chua token nao. Viec gui Zalo do phia Muse doc /api/status roi gui bang connector san co.
'use strict';
const http = require('http');

const PORT = process.env.PORT || 3000;
const INTERVAL = Number(process.env.CHECK_INTERVAL_MS || 5 * 60 * 1000);
const TIMEOUT = Number(process.env.CHECK_TIMEOUT_MS || 15000);
const FAIL_THRESHOLD = 2;

const SITES = (process.env.SITES || [
  'https://pinoenglish.tech/',
  'https://be-on-gioi.vercel.app/',
  'https://ctv.vdtech.io.vn/',
  'https://ksk.vdtech.io.vn/',
  'https://medit.vdtech.io.vn/',
  'https://thietbi.vdtech.io.vn/',
  'https://tragia.vdtech.io.vn/',
].join(',')).split(',').map(s => s.trim()).filter(Boolean);

const state = new Map(SITES.map(url => [url, {
  url, status: 'unknown', httpCode: null, ms: null,
  consecutiveFails: 0, lastCheckedAt: null, lastOkAt: null, downSince: null, error: null,
}]));
let lastRunAt = null;
let events = []; // su kien sap/hoi phuc gan nhat, toi da 50

function logEvent(type, url, detail) {
  events.unshift({ type, url, at: new Date().toISOString(), detail });
  events = events.slice(0, 50);
  console.log(`[${type}] ${url} ${detail || ''}`);
}

async function checkOne(url) {
  const s = state.get(url);
  const t0 = Date.now();
  let ok = false, code = null, err = null;
  try {
    const res = await fetch(url, {
      method: 'GET', redirect: 'follow',
      signal: AbortSignal.timeout(TIMEOUT),
      headers: { 'user-agent': 'AltareWebCheck/1.0' },
    });
    code = res.status;
    ok = code >= 200 && code < 400;
    // Doc bo noi dung de dong ket noi sach
    try { await res.arrayBuffer(); } catch {}
  } catch (e) {
    err = e && e.name === 'TimeoutError' ? 'timeout' : String(e && e.message || e);
  }
  s.ms = Date.now() - t0;
  s.httpCode = code;
  s.error = err;
  s.lastCheckedAt = new Date().toISOString();
  if (ok) {
    if (s.status === 'down') logEvent('recovered', url, `HTTP ${code}, ${s.ms}ms`);
    s.status = 'up';
    s.consecutiveFails = 0;
    s.lastOkAt = s.lastCheckedAt;
    s.downSince = null;
  } else {
    s.consecutiveFails += 1;
    if (s.consecutiveFails >= FAIL_THRESHOLD && s.status !== 'down') {
      s.status = 'down';
      s.downSince = s.lastCheckedAt;
      logEvent('down', url, err || `HTTP ${code}`);
    } else if (s.status !== 'down') {
      s.status = 'failing'; // loi 1 lan, chua coi la sap
    }
  }
}

async function runChecks() {
  lastRunAt = new Date().toISOString();
  await Promise.allSettled(SITES.map(checkOne));
}

function statusJson() {
  const sites = [...state.values()];
  return {
    ok: sites.every(s => s.status !== 'down'),
    checkedAt: lastRunAt,
    intervalMs: INTERVAL,
    failThreshold: FAIL_THRESHOLD,
    down: sites.filter(s => s.status === 'down').map(s => s.url),
    sites,
    events,
  };
}

function esc(s) { return String(s ?? '').replace(/[&<>"]/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c])); }

function statusHtml() {
  const j = statusJson();
  const rows = j.sites.map(s => {
    const label = { up: '🟢 Hoạt động', down: '🔴 Sập', failing: '🟠 Lỗi 1 lần', unknown: '⚪ Chưa kiểm' }[s.status];
    return `<tr><td>${esc(s.url)}</td><td>${label}</td><td>${s.httpCode ?? '—'}</td><td>${s.ms ?? '—'} ms</td><td>${esc(s.lastCheckedAt || '—')}</td></tr>`;
  }).join('');
  const ev = j.events.map(e => `<li>${esc(e.at)} — ${e.type === 'down' ? '🔴 Sập' : '🟢 Hồi phục'}: ${esc(e.url)} ${esc(e.detail || '')}</li>`).join('');
  return `<!doctype html><html lang="vi"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>Trạng thái trang web</title><style>body{font-family:system-ui,sans-serif;margin:16px;line-height:1.5}table{border-collapse:collapse;width:100%}td,th{border:1px solid #ccc;padding:6px 8px;text-align:left;word-break:break-all}</style></head>
<body><h1>Trạng thái trang web</h1><p>Kiểm tra mỗi ${Math.round(INTERVAL/60000)} phút, lỗi ${FAIL_THRESHOLD} lần liên tiếp mới coi là sập. Lượt gần nhất: ${esc(j.checkedAt || 'chưa có')}</p>
<table><tr><th>Trang</th><th>Trạng thái</th><th>HTTP</th><th>Thời gian</th><th>Kiểm lúc</th></tr>${rows}</table>
<h2>Sự kiện gần nhất</h2><ul>${ev || '<li>Chưa có sự kiện</li>'}</ul>
<p>JSON: <a href="/api/status">/api/status</a></p></body></html>`;
}

const server = http.createServer((req, res) => {
  const path = (req.url || '/').split('?')[0];
  if (path === '/healthz') { res.writeHead(200, {'content-type':'text/plain'}); return res.end('ok'); }
  if (path === '/api/status') { res.writeHead(200, {'content-type':'application/json; charset=utf-8','cache-control':'no-store'}); return res.end(JSON.stringify(statusJson(), null, 2)); }
  if (path === '/') { res.writeHead(200, {'content-type':'text/html; charset=utf-8','cache-control':'no-store'}); return res.end(statusHtml()); }
  res.writeHead(404, {'content-type':'text/plain'}); res.end('not found');
});

server.listen(PORT, () => {
  console.log(`Bot kiem tra web chay o cong ${PORT}, ${SITES.length} trang, moi ${INTERVAL}ms`);
  runChecks();
  setInterval(runChecks, INTERVAL);
});
