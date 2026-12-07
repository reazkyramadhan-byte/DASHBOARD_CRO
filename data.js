// Vercel Serverless Function: membaca Google Sheet (CSV) lalu mengirim JSON ke dashboard.
// Sheet harus dibagikan: "Siapa saja yang memiliki link" -> Viewer.
const SHEET_ID  = process.env.SHEET_ID  || '1u26Qm6mUdaohVifZDDmNfLbIyaHiSlW_iDZA8oV_Xds';
const SHEET_GID = process.env.SHEET_GID || '0';
const TZ = 'Asia/Makassar'; // WITA

function parseCSV(t) {
  const out = []; let row = [], f = '', q = false;
  for (let i = 0; i < t.length; i++) {
    const c = t[i];
    if (q) { if (c === '"') { if (t[i + 1] === '"') { f += '"'; i++; } else q = false; } else f += c; }
    else if (c === '"') q = true;
    else if (c === ',') { row.push(f); f = ''; }
    else if (c === '\n') { row.push(f); out.push(row); row = []; f = ''; }
    else if (c !== '\r') f += c;
  }
  if (f !== '' || row.length) { row.push(f); out.push(row); }
  return out;
}

function toNum(v) {
  let s = String(v || '').replace(/[^0-9.,\-]/g, '');
  if (!s) return 0;
  const d = s.lastIndexOf('.'), k = s.lastIndexOf(',');
  if (d >= 0 && k >= 0) s = d > k ? s.replace(/,/g, '') : s.replace(/\./g, '').replace(',', '.');
  else if (k >= 0) s = /,\d{3}$/.test(s) || (s.match(/,/g) || []).length > 1 ? s.replace(/,/g, '') : s.replace(',', '.');
  else if (d >= 0 && ((s.match(/\./g) || []).length > 1 || /\.\d{3}$/.test(s))) s = s.replace(/\./g, '');
  const n = parseFloat(s);
  return isNaN(n) ? 0 : n;
}

function bulan(v) {
  v = String(v || '').trim();
  const m = v.match(/^(\d{4})-(\d{1,2})/);
  if (m) return m[1] + '-' + m[2].padStart(2, '0');
  const d = new Date(v);
  return isNaN(d) ? '' : d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0');
}

function foto(v) {
  const m = String(v || '').match(/(?:\/d\/|id=)([\w-]{20,})/);
  return m ? 'https://drive.google.com/thumbnail?id=' + m[1] + '&sz=w200' : '';
}

function toRows(csv) {
  return parseCSV(csv).slice(1).map(r => ({
    bulan: bulan(r[0]), nama: (r[1] || '').trim(),
    target: toNum(r[2]), realisasi: toNum(r[3]), foto: foto(r[4])
  })).filter(r => r.bulan && r.nama);
}

async function handler(req, res) {
  try {
    const url = `https://docs.google.com/spreadsheets/d/${SHEET_ID}/export?format=csv&gid=${SHEET_GID}`;
    const r = await fetch(url, { redirect: 'follow' });
    if (!r.ok) throw new Error('Sheet tidak bisa dibaca (HTTP ' + r.status + '). Cek pengaturan berbagi.');
    const csv = await r.text();
    if (csv.trim().startsWith('<')) throw new Error('Sheet belum dibagikan sebagai "Siapa saja yang memiliki link".');
    res.setHeader('Cache-Control', 's-maxage=10, stale-while-revalidate=20');
    res.status(200).json({ rows: toRows(csv), updated: new Date().toLocaleTimeString('en-GB', { timeZone: TZ }) });
  } catch (e) {
    res.status(500).json({ error: e.message });
  }
}
module.exports = handler;
module.exports.toRows = toRows;
