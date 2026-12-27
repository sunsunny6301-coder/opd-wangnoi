// ── App root: state, nav, routing ───────────────────────────
var { useState, useEffect, useRef, useMemo } = React;
const LS_KEY = 'wnvet_opd_v1';
const BACKUP_AT_KEY = 'wnvet_backup_at';   // วันที่กดสำรองข้อมูลล่าสุด (เก็บต่อเครื่อง ไม่ขึ้นคลาวด์)
// จำนวนวันตั้งแต่วันที่ (YYYY-MM-DD) — คำนวณแบบ local ไม่ใช้ toISOString (กันวันเพี้ยนเพราะ timezone)
function daysSince(ymd) {
  if (!ymd) return null;
  const [y, m, d] = String(ymd).split('-').map(Number);
  if (!y || !m || !d) return null;
  const then = new Date(y, m - 1, d), now = new Date();
  return Math.max(0, Math.round((new Date(now.getFullYear(), now.getMonth(), now.getDate()) - then) / 86400000));
}
const SB_URL = 'https://lvybmnzuzsefsizgszaf.supabase.co';
const SB_KEY = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6Imx2eWJtbnp1enNlZnNpemdzemFmIiwicm9sZSI6ImFub24iLCJpYXQiOjE3ODEyMTk1NjAsImV4cCI6MjA5Njc5NTU2MH0.h2lu10nj9z8aZwREVUsU8b5cnooQSScZ_QhbfC2kuTQ';
const supa = (typeof supabase !== 'undefined') ? supabase.createClient(SB_URL, SB_KEY) : null;
let sbSaveTimer = null;

// ════════ กันข้อมูลชนกันหลายเครื่อง: 3-way merge (base / mine / theirs) ════════
// หลักการ: รวมของทั้งสองเครื่องโดยดูจาก "ฐาน" (สถานะที่ sync ล่าสุด) เพื่อแยกว่าอันไหน "เพิ่มใหม่" (เก็บ)
// กับ "ถูกลบ" (เอาออก) — เคสจริงส่วนใหญ่คือคนละเครื่องเพิ่มคนละรายการ → เก็บครบทั้งคู่ ไม่ทับกัน
function _indexBy(arr, keyFn) { const m = {}; (arr || []).forEach((x) => { const k = keyFn(x); if (k != null && k !== '') m[String(k)] = x; }); return m; }
// รวม object แบบ 3-way ระดับ field: ถ้า "เราไม่ได้แก้ field นี้ (เท่าฐาน) แต่เขาแก้" → เอาของเขา
// (กันเครื่องที่ค่าเก่าไป revert ค่าใหม่ของอีกเครื่อง เช่น สถานะคิว exam ทับ done)
function merge3obj(b, m, t) {
  b = b || {}; const out = { ...m };
  const keys = new Set([...Object.keys(m || {}), ...Object.keys(t || {})]);
  keys.forEach((k) => {
    const mv = JSON.stringify(m[k]), bv = JSON.stringify(b[k]), tv = JSON.stringify(t[k]);
    if (mv === bv && tv !== bv) out[k] = t[k];   // เราไม่แตะ field นี้ · เขาแก้ → เอาของเขา
  });
  return out;
}
// เท่ากันไหม โดยไม่สนลำดับ key — ฐานข้อมูลคืน object ที่เรียง key ใหม่ เทียบ string ตรงๆ จะนึกว่าถูกแก้
function _canon(v) { return JSON.stringify(v, (k, x) => (x && typeof x === 'object' && !Array.isArray(x)) ? Object.keys(x).sort().reduce((o, y) => { o[y] = x[y]; return o; }, {}) : x); }
function _same(a, b) { return a === b || JSON.stringify(a) === JSON.stringify(b) || _canon(a) === _canon(b); }
// ตัวระบุถาวรของสิ่งที่สร้างใหม่ (สัตว์/คิว/ใบเสร็จ) — HN/เลขคิว/เลขใบเสร็จ สองเครื่องออกพร้อมกันได้เลขเดียวกัน จึงใช้แยกว่าใครเป็นใครไม่ได้
const TAB_ID = Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
let _uidN = 0;
// ใบเสร็จของคิวหนึ่งมี uid เดียวเสมอ ไม่ว่าเครื่องไหนกดจบ → สองเครื่องกดจบเคสเดียวกัน จะเหลือใบเดียว
const _finUid = (qItem) => (qItem && qItem.q ? 'fin-' + (qItem.uid || `${qItem.q}-${qItem.hn || ''}`) : _uid());
const _uid = () => `${TAB_ID}-${(++_uidN).toString(36)}`;
// key ซ้ำใน array เดียวกัน (เช่นประวัติไม่มีเลขคิว 2 รายการวันเดียวกัน) → ต่อท้ายลำดับ ไม่ให้ทับกันเหลืออันเดียว
function _keyed(arr, keyFn) {
  const m = new Map(), n = {};
  (arr || []).forEach((x) => { const k = keyFn(x); if (k == null || k === '') return; const c = n[k] = (n[k] || 0) + 1; m.set(c > 1 ? `${k}#${c}` : String(k), x); });
  return m;
}
// รวม array ที่มี key แบบ 3-way: ฝ่ายเดียวแก้ → เอาฝ่ายที่แก้ · แก้ทั้งคู่ → รวมราย field (mergeItem ถ้ามี)
// ฝ่ายหนึ่งลบ: อีกฝ่ายไม่ได้แตะ → ลบ · อีกฝ่ายแก้ไว้ → เก็บ (ของที่เพิ่งมีคนทำงานอยู่ ห้ามหาย)
function mergeArrayById(base, mine, theirs, keyFn, mergeItem) {
  const b = _keyed(base, keyFn), m = _keyed(mine, keyFn), t = _keyed(theirs, keyFn);
  const out = [];
  // ลำดับยึดของเขา (คลาวด์) แล้วต่อท้ายด้วยของใหม่ของเรา → ถ้าเราไม่มีอะไรใหม่ ผลจะเหมือนคลาวด์ทุกตัวอักษร ไม่ต้องเซฟวนไปมา
  new Set([...t.keys(), ...m.keys()]).forEach((k) => {
    const bi = b.get(k), mi = m.get(k), ti = t.get(k);
    if (mi && ti) {
      if (mi === ti || (bi && _same(mi, bi))) out.push(ti);
      else if (bi && _same(ti, bi)) out.push(mi);
      else if (mergeItem !== mergeStock && _same(mi, ti)) out.push(ti);   // สต็อก: สองเครื่องขายเท่ากันพอดี ค่าเหมือนกันแต่ต้องหักทั้งคู่
      else out.push(mergeItem ? mergeItem(bi, mi, ti) : bi ? merge3obj(bi, mi, ti) : ti);   // ไม่มีฐาน (สร้างพร้อมกันทั้งคู่) → ของที่ขึ้นคลาวด์ก่อน
    } else if (!bi || !_same(mi || ti, bi)) out.push(mi || ti);
  });
  return out;
}
// สต็อก: สองเครื่องขายของชิ้นเดียวกันพร้อมกัน → หักรวมทั้งคู่ (จำนวน = ของเขา + ส่วนที่เราเปลี่ยน)
function mergeStock(b, m, t) {
  const out = b ? merge3obj(b, m, t) : { ...m };
  if (b) { const q = (Number(t.qty) || 0) + (Number(m.qty) || 0) - (Number(b.qty) || 0); if (isFinite(q)) out.qty = Math.max(0, q); }
  return out;
}
// ใบเสร็จแก้พร้อมกันสองเครื่อง: รายการ/ยอด/VAT ต้องมาจากฝ่ายเดียวกันทั้งชุด ไม่งั้นยอดไม่ตรงรายการ
const _MONEY = ['items', 'total', 'noVat', 'vatMode'];
function mergeRcpt(b, m, t) {
  const out = merge3obj(b, m, t);
  const src = _MONEY.some((k) => !_same(m[k], b[k])) ? m : t;
  _MONEY.forEach((k) => { if (src[k] === undefined) delete out[k]; else out[k] = src[k]; });
  return out;
}
// จำนวนที่ใบเสร็จใบนี้ตัดจากคลัง { 'c|stockId': n, 's|stockId': n }
function _rcptUse(r, sign, acc) {
  ((r && r.items) || []).forEach((c) => { if (Array.isArray(c) && c[3]) { const k = (c[4] === 'shop' ? 's|' : 'c|') + c[3]; acc[k] = (acc[k] || 0) + sign * (Number(c[1]) || 1); } });
}
// ชื่อหมอ/ผู้ช่วย: รวมแบบ 3-way — เดิมรวมแบบ union ลบชื่อแล้วเครื่องอื่นเติมกลับมาตลอด
function _mergeNames(b, m, t) {
  if (!m && !t) return undefined;
  const bs = new Set(b || []), ms = new Set(m || t), ts = new Set(t || m);
  return [...new Set([...ts, ...ms])].filter((n) => (ms.has(n) && ts.has(n)) || !bs.has(n));
}
// คิว: แก้พร้อมกันคนละ field → รวม · สถานะชนกัน → เอาขั้นที่ไปไกลกว่า (จบแล้วต้องไม่เด้งกลับ)
const _Q_RANK = { wait: 0, exam: 1, cashier: 2, admitted: 3, done: 4 };
function mergeQueueItem(b, m, t) {
  const out = merge3obj(b, m, t);
  if (!b || (m.status !== b.status && t.status !== b.status)) {   // เปลี่ยนทั้งคู่ · ขั้นเท่ากัน (จบทั้งสองเครื่อง) → ของที่ขึ้นคลาวด์ก่อน ให้ตรงกับใบเสร็จที่เก็บไว้
    const win = (_Q_RANK[t.status] || 0) >= (_Q_RANK[m.status] || 0) ? t : m;
    ['status', 'paid', 'doneDate', 'charges'].forEach((k) => { if (win[k] === undefined) delete out[k]; else out[k] = win[k]; });
  }
  return out.status === 'done' && out.draft && !out.draft.onDone ? _noDraft(out) : out;
}
// ประวัติที่ไม่มีเลขคิว: ใช้เนื้อหาเป็น key (วันเดียวกันมีหลายรายการได้)
function _visitKey(v) { return v.q ? `${v.q}|${v.date || ''}` : `|${v.date || ''}|${_canon([v.items || [], v.cc || '', v.dx || ''])}`; }
function mergePet(b, m, t) {
  const visits = mergeArrayById((b && b.visits) || [], m.visits || [], t.visits || [], _visitKey)
    .sort((a, x) => (a.date < x.date ? 1 : a.date > x.date ? -1 : 0));   // ล่าสุดอยู่บนสุดเสมอ (กัน visit ที่ merge มาจมท้าย)
  return { ...merge3obj(b, m, t), visits };
}
const _dailyKey = (r) => r.rid || _canon(r);
function mergeAdmitted(b, m, t) {
  return { ...merge3obj(b, m, t),
    // rid = ตัวระบุของบันทึกแต่ละอัน · ของเก่าไม่มี → ใช้เนื้อหาทั้งอัน (เดิมใช้วันที่+จำนวนรายการ สองเครื่องลงคนละอย่างแต่จำนวนเท่ากัน หายไปหนึ่ง)
    dailyRecords: mergeArrayById((b && b.dailyRecords) || [], m.dailyRecords || [], t.dailyRecords || [], _dailyKey),
    payments: mergeArrayById((b && b.payments) || [], m.payments || [], t.payments || [], (p) => p.id),
  };
}
function _mergeSeq(m, t) { const out = { ...(t || {}) }; Object.keys(m || {}).forEach((y) => { out[y] = Math.max(Number(out[y] || 0), Number((m || {})[y] || 0)); }); return out; }
function _mergeVoids(m, t) { const out = {}; const ys = new Set([...Object.keys(m || {}), ...Object.keys(t || {})]); ys.forEach((y) => { out[y] = [...new Set([...(((m || {})[y]) || []), ...(((t || {})[y]) || [])])]; }); return out; }
// void pool แบบ 3-way: เลขที่ "ฝ่ายหนึ่งหยิบไปใช้แล้ว" (เคยอยู่ในฐาน แต่หายจากฝ่ายนั้น) ต้องหายจาก pool ด้วย
// เดิมใช้ union → เครื่องที่ยังเห็นเลขค้างใน pool เติมกลับเข้าไปทุกครั้ง แล้ว mergeReceipts ตัดใบใหม่ที่ใช้เลขนั้นทิ้ง
// (ต้นเหตุ 4 พ.ย. 69: ใบเสร็จหาย 6 ใบ ทุกใบหยิบเลข 03206 ซ้ำแล้วโดนตัด · เลขรันค้างที่ 03207)
function _mergeVoids3(b, m, t) {
  const out = {}; const ys = new Set([...Object.keys(m || {}), ...Object.keys(t || {})]);
  ys.forEach((y) => {
    const bs = new Set((((b || {})[y]) || []).map(Number)), ms = new Set((((m || {})[y]) || []).map(Number)), ts = new Set((((t || {})[y]) || []).map(Number));
    const all = new Set([...ms, ...ts]);
    // อยู่ทั้งสองฝ่าย = คงไว้ · อยู่ฝ่ายเดียว = เก็บเฉพาะที่ฝ่ายนั้นเพิ่งยกเลิกเพิ่ม (ไม่อยู่ในฐาน) · อยู่ในฐานแต่อีกฝ่ายเอาออก = ถูกใช้แล้ว → ตัด
    out[y] = [...all].filter((n) => (ms.has(n) && ts.has(n)) || !bs.has(n)).sort((p, q) => p - q);   // เรียงเสมอ — ลำดับต่างกันจะทำให้สองเครื่องเซฟทับกันวนไม่จบ
  });
  return out;
}
// ซ่อมอัตโนมัติ: คิวที่ "ออกใบเสร็จแล้ว" ต้องเป็นสถานะเสร็จแล้วเสมอ
// กันกรณีเครื่องที่ยังรันโค้ดเก่า/ข้อมูลเก่า ไป revert สถานะกลับเป็นกำลังตรวจ
// → พนักงานเห็นการ์ดไม่หาย เลยกดจบซ้ำ กลายเป็นใบเสร็จซ้ำ/เก็บเงินซ้ำ
function healQueue(queue, receipts) {
  const paid = {};
  // ถ้าคิวเดียวมีหลายใบ (เคยกดจบซ้ำ) → ยึดใบที่ยอดสูงสุด ไม่ให้ใบ ฿0 ที่กดพลาดมาบังยอดจริง
  (receipts || []).forEach((r) => {
    if ((r.type || 'opd') !== 'opd' || !r.q) return;
    const cur = paid[r.q];
    if (!cur || (Number(r.total) || 0) > (Number(cur.total) || 0)) paid[r.q] = r;
  });
  let changed = false;
  const out = (queue || []).map((q) => {
    const r = paid[q.q];
    if (r && (q.status === 'wait' || q.status === 'exam' || q.status === 'cashier')) {
      changed = true;
      return { ...q, status: 'done', doneDate: q.doneDate || r.date, paid: (q.paid != null ? q.paid : r.total) };
    }
    return q;
  });
  return changed ? out : (queue || []);
}
// ปิดเคส/ส่งแคชเชียร์แล้ว → ทิ้งร่าง "เก็บไว้ก่อน" ของคิวนั้น (ร่างเก่ามาก่อนประวัติตอนเปิดเคส → บิลกลายเป็นว่าง)
function _noDraft(x) { if (!x || !('draft' in x)) return x; const { draft, ...rest } = x; return rest; }
// ── ตัวช่วยเรื่องเลขใบเสร็จ ──
function _voidSetOf(voids) { const s = {}; Object.keys(voids || {}).forEach((y) => { s[y] = new Set((voids[y] || []).map(Number)); }); return s; }
function _parseNo(no) { const p = String(no).split('-'); return { year: parseInt(p[1], 10) || 0, seq: parseInt(p[2], 10) || 0 }; }
function _rcptNatKey(r) { return `${r.hn}|${r.q || ''}|${r.date}|${r.type || 'opd'}`; }
// ใบเดียวกันไหม: มี uid → ดู uid · ใบเก่าไม่มี uid → ดูเคส (ใบที่ไม่มีเลขคิว เช่นขายหน้าร้าน ต้องรายการตรงกันด้วย ไม่งั้นสองเครื่องขายพร้อมกันเหลือใบเดียว)
function _sameRcpt(a, b, known) {
  if (!a || !b) return false;
  if (a.uid || b.uid) return a.uid === b.uid;
  return _rcptNatKey(a) === _rcptNatKey(b) && (!!a.q || !!known || (a.total === b.total && _same(a.items, b.items)));
}
function _fmtNo(year, seq) { return `RCP-${year}-${String(seq).padStart(5, '0')}`; }
// เดินเลขถัดไปที่ยังไม่ถูกใช้ (ข้ามเลขที่ used) แล้วอัปเดต seq
function _nextFreeNo(year, seq, used) {
  let n = Math.max(Number(seq[year] || 0), 0) + 1, no = _fmtNo(year, n);
  while (used.has(no)) { n += 1; no = _fmtNo(year, n); }
  seq[year] = n; used.add(no); return no;
}

// รวมใบเสร็จแบบกันหาย (hardened): ใบเสร็จหายได้เฉพาะ "ถูกยกเลิกจริง" (เลขอยู่ใน void pool) เท่านั้น
// - เพิ่มใหม่คนละใบสองเครื่อง → เก็บครบทั้งคู่
// - หายจากเครื่องหนึ่งแต่ไม่ได้อยู่ใน void → ถือว่าหลุด ไม่ใช่ตั้งใจลบ → เก็บไว้ (นี่คือจุดที่เคยทำใบตกหล่น)
// - เลขซ้ำคนละเคส (สองเครื่องดึงเลขเดียวกันจาก pool) → เก็บทั้งคู่ ออกเลขใหม่ให้ใบหลัง
// คืน { receipts, seq, log }
function mergeReceipts(base, mine, theirs, voids, seqIn) {
  const mi = _indexBy(mine, (r) => r.no), ti = _indexBy(theirs, (r) => r.no), bi = _indexBy(base, (r) => r.no);
  const vset = _voidSetOf(voids);
  const isVoided = (no) => { const { year, seq } = _parseNo(no); return !!(vset[year] && vset[year].has(seq)); };
  const nos = []; const seen = {};
  (theirs || []).concat(mine || []).forEach((r) => { if (r && r.no && !seen[r.no]) { seen[r.no] = 1; nos.push(r.no); } });
  const kept = [], collisions = [], log = [];
  nos.forEach((no) => {
    const m = mi[no], t = ti[no], b = bi[no];
    if (m && t) {
      if (_sameRcpt(m, t, b)) kept.push(_same(m, t) || !b ? t : _same(m, b) ? t : _same(t, b) ? m : mergeRcpt(b, m, t)); // ใบเดียวกัน → 3-way
      // เลขเดียวกันแต่คนละเคส และฝ่ายหนึ่งยังเหมือนฐาน = อีกฝ่ายยกเลิกแล้วใช้เลขซ้ำ (หรือแก้วันที่ในใบ) → เอาฝ่ายที่เปลี่ยน
      // ไม่งั้นใบที่ยกเลิกไปแล้วจะฟื้นกลับมาเป็นบิลซ้ำเลขใหม่
      else if (_sameRcpt(b, t, true)) kept.push(m);
      else if (_sameRcpt(b, m, true)) kept.push(t);
      else { kept.push(t); collisions.push(m); }                                                                // เลขซ้ำคนละเคส (ปกติ resolveIds แก้ให้ก่อนแล้ว)
    } else {                                    // มีข้างเดียว: ยกเลิกจริง(อยู่ใน void)→ตัด · ไม่งั้นเก็บ (กันหลุด)
      // ใบที่ไม่อยู่ในฐาน = เพิ่งออกใหม่ (อาจหยิบเลขจาก pool มาใช้) → เก็บเสมอ ห้ามตัดเพราะเลขยังค้างใน pool ของอีกเครื่อง
      // ตัดได้เฉพาะใบที่ "เคยมีในฐาน" แล้วฝ่ายหนึ่งยกเลิก (เลขเข้า pool)
      if (b && isVoided(no)) log.push(`ยกเลิก ${no}`); else kept.push(t || m);
    }
  });
  const seq = { ...(seqIn || {}) };
  const used = new Set(kept.map((r) => r.no));
  collisions.forEach((r) => { const { year } = _parseNo(r.no); const no = _nextFreeNo(year, seq, used); kept.push({ ...r, no }); log.push(`เลขซ้ำ ${r.no}(${r.petName || '-'})→${no}`); });
  kept.forEach((r) => { const { year, seq: sq } = _parseNo(r.no); if (sq > (seq[year] || 0)) seq[year] = sq; }); // seq ต้องครอบเลขสูงสุดเสมอ
  return { receipts: kept, seq, log };
}
// ซ่อมตอนโหลด: ใบเสร็จเลขซ้ำคนละเคส → ออกเลขใหม่ให้ใบหลัง · seq ครอบเลขสูงสุด · void pool ไม่ทับเลขที่ใช้อยู่
function healReceipts(receipts, seqIn, voids) {
  const seq = { ...(seqIn || {}) }; const used = new Set(); const out = []; let changed = false;
  (receipts || []).forEach((r) => {
    if (!r || !r.no) { out.push(r); return; }
    if (!used.has(r.no)) { used.add(r.no); out.push(r); const { year, seq: sq } = _parseNo(r.no); if (sq > (seq[year] || 0)) seq[year] = sq; return; }
    const { year } = _parseNo(r.no); const no = _nextFreeNo(year, seq, used); out.push({ ...r, no }); changed = true;
  });
  // void pool ต้องไม่มีเลขที่มีใบเสร็จใช้งานอยู่ (กันใบที่ยังใช้อยู่โดน merge ตัดเพราะ pool ค้าง)
  const active = new Set(out.map((r) => r && r.no));
  const voidsOut = {}; let vChanged = false;
  Object.keys(voids || {}).forEach((y) => { const f = (voids[y] || []).filter((sq) => !active.has(_fmtNo(y, sq))); voidsOut[y] = f; if (f.length !== (voids[y] || []).length) vChanged = true; });
  return { receipts: out, seq, voids: voidsOut, changed: changed || vChanged };
}

// ── ตัดสินผลนัดที่เลยวันแล้ว (อัตโนมัติ · ใช้ประเมินงานโทรนัดของเวชระเบียน) ──
// นโยบายคลินิก: เลยวันนัดแล้วถือว่าจบ ไม่ตามต่อ · วัดจาก "การมาจริง" (ประวัติรักษา/แอดมิด/กดรับเข้าคิว) เท่านั้น
//   attend 'ontime' = มาวันนัด · 'early' = มาก่อนนัด (หลังวันที่ทำนัด ไม่เกิน 7 วันก่อน) → ทั้งสองนับ "มาตามนัด"
//   attend 'late'   = มาช้า 1–7 วัน → status 'done' แต่นับแยกเป็น "มาช้า"
//   ไม่มาเลย หรือมาช้าเกิน 7 วัน → status 'missed'
//   เลื่อนนัด = วัดกับวันนัดล่าสุดเสมอ → เลื่อนแล้วมาตามวันใหม่ = มาตามนัด
//   offsetDays = วันที่มาจริง − วันนัด (ลบ = มาก่อน, 0 = ตรงวัน, บวก = ช้า)
const ATTEND_WINDOW = 7;
function _isoAddDays(iso, n) {
  const [y, m, d] = String(iso).split('-').map(Number);
  // บวกวันแบบ local (อย่าใช้ toISOString — UTC+7 ทำวันเพี้ยน)
  const dt = new Date(y, m - 1, d + n);
  return `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, '0')}-${String(dt.getDate()).padStart(2, '0')}`;
}
function _isoDiffDays(a, b) {
  const p = (x) => { const [y, m, d] = String(x).split('-').map(Number); return Date.UTC(y, m - 1, d); };
  return Math.round((p(a) - p(b)) / 86400000);
}
function judgeAppointment(a, dates) {
  const ds = dates || new Set();
  const lo = _isoAddDays(a.date, -ATTEND_WINDOW), hi = _isoAddDays(a.date, ATTEND_WINDOW);
  const cands = [];
  ds.forEach((d) => { if (d >= lo && d <= hi) cands.push(d); });
  // กด "รับเข้าคิว" จากนัด = มาแล้วจริงในวันที่กด
  if (a.arrivedAt && a.arrivedAt >= lo && a.arrivedAt <= hi) cands.push(a.arrivedAt);
  // มาก่อนนัด: นับเฉพาะหลังวันที่ทำนัด (วันที่ทำนัดคือวันที่หมอสั่งนัด ไม่ใช่การมาตามนัด) · นัดเก่าไม่มีวันที่ทำนัด → ไม่นับมาก่อน
  const ok = cands.filter((d) => d >= a.date || (a.createdAt && d > a.createdAt));
  if (!ok.length) {
    // นัดเก่าที่เคยปิด "มาแล้ว" ไว้ (กดมาแล้ว/ข้อมูลก่อนมีระบบนี้) แต่หาวันที่มาไม่เจอ → คงไว้ ไม่ลดเป็นไม่มา
    if (a.status === 'done' || a.status === 'arrived') return { status: 'done', attend: 'ontime', offsetDays: 0, arrivedDate: a.arrivedDate || a.date };
    return { status: 'missed', attend: 'missed', offsetDays: null, arrivedDate: null };
  }
  // ใกล้วันนัดที่สุดชนะ (ตรงวัน > มาก่อน/ช้า ที่ใกล้กว่า · เสมอกัน = เอามาก่อน)
  ok.sort((x, y) => (Math.abs(_isoDiffDays(x, a.date)) - Math.abs(_isoDiffDays(y, a.date))) || (x < y ? -1 : 1));
  const d = ok[0], off = _isoDiffDays(d, a.date);
  return { status: 'done', attend: off === 0 ? 'ontime' : off < 0 ? 'early' : 'late', offsetDays: off, arrivedDate: d };
}
function healAppointments(appointments, pets, todayStr, admitted) {
  if (!(appointments || []).length) return appointments || [];
  // วันที่มาจริงของแต่ละ HN: ประวัติรักษา + วันที่นอนแอดมิดอยู่ (ยังไม่จำหน่าย visit ยังไม่ถูกเขียน)
  const datesByHn = {};
  const add = (hn, d) => { if (!hn || !d) return; (datesByHn[hn] = datesByHn[hn] || new Set()).add(d); };
  (pets || []).forEach((p) => (p.visits || []).forEach((v) => add(p.hn, v.date)));
  (admitted || []).forEach((ad) => { add(ad.hn, ad.admittedDate); (ad.dailyRecords || []).forEach((r) => add(ad.hn, r.date)); });
  let changed = false;
  const out = (appointments || []).map((a) => {
    if (!a || !a.date || a.date >= todayStr) return a;
    if (a.status === 'cancelled' || a.deceased) return a;
    const want = judgeAppointment(a, datesByHn[a.hn]);
    const same = a.status === want.status && a.attend === want.attend &&
      (a.offsetDays == null ? null : a.offsetDays) === want.offsetDays &&
      (a.arrivedDate || null) === want.arrivedDate && a.closedAuto === true;
    if (same) return a;
    changed = true;
    return { ...a, ...want, closedAuto: true };
  });
  return changed ? out : appointments;
}
if (typeof window !== 'undefined') { window.__healAppointments = healAppointments; window.judgeAppointment = judgeAppointment; }

// ════════ เลขชนกันระหว่างเครื่อง (HN / คิว / ใบเสร็จ) ════════
// สองเครื่องรับลูกค้าใหม่พร้อมกันได้ HN+คิวเดียวกัน → เดิม merge นึกว่าเป็นตัวเดียวกัน ลูกค้าหายไปหนึ่งราย/ประวัติลงผิดตัว
// กติกา: เลขที่ขึ้นคลาวด์แล้วเป็นของคนนั้น · ฝ่ายเราเลื่อนไปเลขถัดไป แล้วตามแก้ทุกที่ที่อ้างถึง
const _numOf = { hn: (h) => parseInt(String(h).slice(2), 10) || 0, q: (q) => parseInt(String(q || '').replace(/\D/g, ''), 10) || 0 };
const _mkNo = { hn: (n, like) => String(like).slice(0, 2) + String(n).padStart(5, '0'), q: (n) => 'Q' + String(n).padStart(3, '0') };
function _sameEnt(a, b, known) {
  if (a.uid || b.uid) return a.uid === b.uid;
  return !!known || (a.petName || a.name) === (b.petName || b.name);
}
function _idMap(kind, bArr, mArr, tArr) {
  const map = {}; const b = _indexBy(bArr, (x) => x[kind]), t = _indexBy(tArr, (x) => x[kind]), tu = _indexBy(tArr, (x) => x.uid);
  let top = -1;
  const fresh = (like) => { if (top < 0) top = [...(mArr || []), ...(tArr || [])].reduce((n, x) => Math.max(n, _numOf[kind](x[kind])), 0); top += 1; return _mkNo[kind](top, like); };
  (mArr || []).forEach((x) => {
    const id = x[kind], bi = b[id], ti = t[id];
    if (bi && ti && bi.uid === x.uid && ti.uid === x.uid) return;
    const dup = x.uid && tu[x.uid];                    // ตัวนี้ขึ้นคลาวด์ไปแล้วด้วยเลขอื่น → ใช้เลขนั้น ไม่สร้างซ้ำ
    if (dup) { if (dup[kind] !== id) map[id] = dup[kind]; return; }
    if (!ti || _sameEnt(x, ti, bi)) return;
    if (bi && _sameEnt(bi, ti, true)) return;          // เราลบตัวเดิมแล้วใช้เลขซ้ำ
    if (bi && _sameEnt(bi, x, true) && _same(bi, x)) return;   // เขาลบตัวเดิมแล้วใช้เลขซ้ำ เราไม่ได้แตะ
    map[id] = fresh(id);
  });
  return map;
}
function _rcptMap(base, M, T) {
  const b = _indexBy(base.receipts, (r) => r.no), t = _indexBy(T.receipts, (r) => r.no), tu = _indexBy(T.receipts, (r) => r.uid);
  const top = {}; const out = [];
  (M.receipts || []).forEach((r) => {
    if (!r || !r.no || (b[r.no] && _sameRcpt(b[r.no], r, true))) return;
    const id = { no: r.no, uid: r.uid, key: `${r.hn}|${r.q || ''}|${r.type || 'opd'}` };
    let dup = r.uid && tu[r.uid];
    if (dup && b[dup.no] && _sameRcpt(b[dup.no], dup, true)) dup = null;   // ใบเดิมของคิวนี้ที่เรายกเลิกแล้วออกใหม่ ไม่ใช่ใบเดียวกัน
    if (dup) { if (dup.no !== r.no) out.push({ ...id, to: dup.no }); return; }
    const ti = t[r.no];
    if (!ti || _sameRcpt(r, ti) || (b[r.no] && _sameRcpt(b[r.no], ti, true))) return;
    const { year } = _parseNo(r.no);
    if (top[year] == null) top[year] = [...(M.receipts || []), ...(T.receipts || [])].reduce((n, x) => { const p = _parseNo(x.no); return p.year === year ? Math.max(n, p.seq) : n; }, Math.max(Number((M.receiptSeq || {})[year]) || 0, Number((T.receiptSeq || {})[year]) || 0));
    top[year] += 1; out.push({ ...id, to: _fmtNo(year, top[year]) });
  });
  return out;
}
// เปลี่ยนเลขใน state ตาม map { hn, q, rc } ทุกที่ที่อ้างถึง · เลขปลายทางมีคนใช้อยู่ใน state นี้ → เลื่อนคนนั้นไปเลขว่างก่อน
function applyRemap(s, map) {
  let out = s;
  const full = {};
  [['hn', s.pets], ['q', s.queue]].forEach(([kind, arr]) => {
    const m = { ...((map && map[kind]) || {}) }; const to = new Set(Object.values(m));
    if (to.size) {
      let top = [...(arr || []).map((x) => x[kind]), ...to].reduce((n, x) => Math.max(n, _numOf[kind](x)), 0);
      (arr || []).forEach((x) => { if (to.has(x[kind]) && !(x[kind] in m)) { top += 1; m[x[kind]] = _mkNo[kind](top, x[kind]); } });
    }
    full[kind] = m;
  });
  const H = full.hn, Q = full.q, hasH = Object.keys(H).length > 0, hasQ = Object.keys(Q).length > 0;
  if (hasH || hasQ) {
    const fix = (x) => { const h = x.hn in H, q = x.q in Q; return h || q ? { ...x, ...(h ? { hn: H[x.hn] } : {}), ...(q ? { q: Q[x.q] } : {}) } : x; };
    const each = (l) => (l ? l.map(fix) : l);
    out = { ...s, queue: each(s.queue), receipts: each(s.receipts), appointments: each(s.appointments), admitted: each(s.admitted),
      pets: (s.pets || []).map((p) => { const y = fix(p); return hasQ && (y.visits || []).some((v) => v.q in Q) ? { ...y, visits: y.visits.map((v) => (v.q in Q ? { ...v, q: Q[v.q] } : v)) } : y; }) };
  }
  const rc = (map && map.rc) || [];
  if (rc.length) {
    let list = [...(out.receipts || [])]; const voids = {}; const seq = { ...(out.receiptSeq || {}) };
    Object.keys(out.receiptVoids || {}).forEach((y) => { voids[y] = (out.receiptVoids[y] || []).map(Number); });
    const isIt = (r, e) => r.no === e.no && (e.uid || r.uid ? r.uid === e.uid : `${r.hn}|${r.q || ''}|${r.type || 'opd'}` === e.key);
    const hit = rc.map((e) => list.findIndex((r) => isIt(r, e)));
    const moving = new Set(hit.filter((i) => i >= 0)); const to = new Set(rc.map((e) => e.to));
    list = list.map((r, i) => {   // เลขปลายทางถูกใช้อยู่โดยใบอื่นของเรา → เลื่อนใบนั้น
      if (moving.has(i) || !to.has(r.no)) return r;
      const { year } = _parseNo(r.no);
      const top = [...list.map((x) => x.no), ...to].reduce((n, x) => { const p = _parseNo(x); return p.year === year ? Math.max(n, p.seq) : n; }, Number(seq[year]) || 0) + 1;
      seq[year] = top; return { ...r, no: _fmtNo(year, top) };
    });
    rc.forEach((e, k) => {
      const { year, seq: from } = _parseNo(e.no), n = _parseNo(e.to).seq;
      seq[year] = Math.max(Number(seq[year]) || 0, n);
      if (hit[k] >= 0) { list[hit[k]] = { ...list[hit[k]], no: e.to }; return; }
      // ใบนั้นถูกยกเลิกไปแล้วใน state นี้ → เลขที่ว่างคือเลขใหม่ ไม่ใช่เลขเดิม (เลขเดิมเป็นของอีกเครื่อง)
      voids[year] = [...new Set([...(voids[year] || []).filter((x) => x !== from), n])];
    });
    out = { ...out, receipts: list, receiptSeq: seq, receiptVoids: voids };
  }
  return out;
}
// ดึงของเครื่องอื่นมารวม — ถ้าในนั้นมีเซฟของเราที่นึกว่าล้มเหลว (เน็ตหลุดก่อนได้คำตอบ) ให้เริ่มจากรอบนั้น ไม่งั้นนับซ้ำ (หักสต็อก 2 รอบ)
function pullState(base, cur, cloud, tries, tab) {
  const hit = (tries || []).find((x) => ((cloud || {})._saves || {})[tab] === x.id);
  return hit ? mergeState(hit.state, rebaseState(hit.mine, cur, hit.state, hit.remaps), cloud) : mergeState(base, cur, cloud);
}
// หลังเซฟ: เอาผลบนคลาวด์ (done) มารวมกับหน้าจอตอนนี้ (cur) โดยไม่ทับสิ่งที่กดระหว่างเซฟ · remaps = เลขที่ถูกเลื่อนระหว่างเซฟ
function rebaseState(mine, cur, done, remaps) {
  if (cur === mine) return done;
  let m = mine, c = cur;
  (remaps || []).forEach((r) => { m = applyRemap(m, r); c = applyRemap(c, r); });
  return mergeState(m, c, done);
}

// รวมทั้ง state: scalar/ตั้งค่า = ของเราชนะ · collection = 3-way merge · เลขใบเสร็จ = กันหาย/กันซ้ำ · voids = union (ลบเลขที่ใช้อยู่)
// remaps (ถ้าส่งมา) = ที่จดว่าเลื่อนเลขอะไรของเราไปบ้าง
function mergeState(base, mine, theirs, remaps) {
  base = base || {}; let M = mine || {}; const T = theirs || {};
  const map = { hn: _idMap('hn', base.pets, M.pets, T.pets), q: _idMap('q', base.queue, M.queue, T.queue), rc: [] };
  if (Object.keys(map.hn).length || Object.keys(map.q).length) M = applyRemap(M, map);
  map.rc = _rcptMap(base, M, T);
  if (map.rc.length) M = applyRemap(M, { rc: map.rc });
  if (Object.keys(map.hn).length || Object.keys(map.q).length || map.rc.length) {
    if (remaps) remaps.push(map);
    console.warn('[SB] เลขชนกับอีกเครื่อง → เลื่อนเลขของเรา', JSON.stringify(map));
  }
  const voidsMerged = _mergeVoids3(base.receiptVoids, M.receiptVoids, T.receiptVoids);
  const seqMerged = _mergeSeq(M.receiptSeq, T.receiptSeq);
  const mr = mergeReceipts(base.receipts, M.receipts, T.receipts, voidsMerged, seqMerged);
  const mergedReceipts = mr.receipts;
  if (mr.log.length && typeof console !== 'undefined') console.warn('[SB] merge ซ่อมใบเสร็จ: ' + mr.log.join(' · '));
  // void pool: เอาเลขที่มีใบเสร็จใช้งานจริงออก (เลขเดียวกันจะเป็นได้อย่างเดียว: ใช้อยู่ หรือรอใช้ซ้ำ)
  const activeNos = new Set(mergedReceipts.map((r) => r.no));
  const voidsClean = {};
  Object.keys(voidsMerged).forEach((y) => { voidsClean[y] = (voidsMerged[y] || []).filter((sq) => !activeNos.has(_fmtNo(y, sq))); });
  // เลขที่เราออกไว้แต่ไม่ได้ใช้ (ใบนั้นไปใช้เลขของอีกเครื่อง) → คืนเข้า pool ไม่ให้เลขเว้นช่วง
  map.rc.forEach((e) => { const { year, seq: n } = _parseNo(e.no); if (!activeNos.has(e.no)) voidsClean[year] = [...new Set([...(voidsClean[year] || []), n])].sort((a, b) => a - b); });
  const mergedPets = mergeArrayById(base.pets, M.pets, T.pets, (p) => p.hn, mergePet);
  // จำหน่ายไปแล้วที่เครื่องหนึ่ง แต่อีกเครื่องเพิ่งลงบันทึก/รับมัดจำเพิ่ม → เหลือเคสไว้เฉพาะส่วนที่ยังไม่ได้คิดเงิน (ไม่งั้นจำหน่ายซ้ำ = เก็บเงินซ้ำ)
  const inM = _indexBy(M.admitted, (a) => a.id), inT = _indexBy(T.admitted, (a) => a.id), inB = _indexBy(base.admitted, (a) => a.id);
  const mergedAdmitted = mergeArrayById(base.admitted, M.admitted, T.admitted, (a) => a.id, mergeAdmitted).map((a) => {
    const b = inB[a.id];
    if (!b || (inM[a.id] && inT[a.id])) return a;
    const gone = inM[a.id] ? T : M;
    if (!mergedReceipts.some((r) => r.admId === a.id) && !(a.q && (gone.queue || []).some((x) => x.q === a.q && x.status === 'done'))) return a;
    const recs = new Set((b.dailyRecords || []).map(_dailyKey)), pays = new Set((b.payments || []).map((p) => p.id));
    const dailyRecords = (a.dailyRecords || []).filter((r) => !recs.has(_dailyKey(r))), payments = (a.payments || []).filter((p) => !pays.has(p.id));
    return dailyRecords.length || payments.length ? { ...a, dailyRecords, payments, late: true, note: `⚠️ บันทึกเพิ่มหลังจำหน่าย${a.note ? ' · ' + a.note : ''}` } : null;
  }).filter(Boolean);
  // อีกเครื่องลบสัตว์ (ยกเลิกคิวลูกค้าใหม่) แต่เรายังมีงานของตัวนั้นค้างอยู่ → คืนสัตว์ ไม่ให้คิวลอยไม่มีเจ้าของ
  // ยอดบนการ์ดคิว = ยอดใบเสร็จของคิวนั้น · แก้เฉพาะตัวที่เดิมตรงอยู่แล้วแต่รวมกันแล้วเพี้ยน (ไม่ไปยุ่งข้อมูลเก่า)
  const sumQ = (l) => { const o = {}; (l || []).forEach((r) => { if (r.q && (r.type || 'opd') === 'opd') o[r.q] = (o[r.q] || 0) + (Number(r.total) || 0); }); return o; };
  const sF = sumQ(mergedReceipts), sM = sumQ(M.receipts), sT = sumQ(T.receipts), qM = _indexBy(M.queue, (x) => x.q), qT = _indexBy(T.queue, (x) => x.q);
  const okIn = (x, sums) => !!x && x.status === 'done' && (Number(x.paid) || 0) === (sums[x.q] || 0);
  const mergedQueue = healQueue(mergeArrayById(base.queue, M.queue, T.queue, (q) => q.q, mergeQueueItem), mergedReceipts).map((x) =>
    (x.status === 'done' && sF[x.q] != null && (Number(x.paid) || 0) !== sF[x.q] && (okIn(qM[x.q], sM) || okIn(qT[x.q], sT)) ? { ...x, paid: sF[x.q] } : x));
  const haveHn = new Set(mergedPets.map((p) => p.hn));
  [...mergedQueue, ...mergedAdmitted].forEach((x) => {
    if (!x.hn || haveHn.has(x.hn)) return;
    const p = [M, T, base].map((l) => (l.pets || []).find((y) => y.hn === x.hn)).find(Boolean);
    if (p) { mergedPets.push(p); haveHn.add(p.hn); }
  });
  // ใบเสร็จใบเดียวกันถูกออก/แก้ทั้งสองเครื่อง: เก็บผลเดียว แต่สต็อกถูกหักไปแล้วทั้งคู่ → คืนส่วนที่ไม่ได้ใช้
  const over = {}, bR = _indexBy(base.receipts, (r) => r.no), tR = _indexBy(T.receipts, (r) => r.no), fR = _indexBy(mergedReceipts, (r) => r.no); let twice = null;
  (M.receipts || []).forEach((m) => {
    const t = tR[m.no], f = fR[m.no]; if (!t || !f || m === t || !_sameRcpt(m, t, bR[m.no])) return;
    const b = _sameRcpt(bR[m.no], m, true) ? bR[m.no] : null;
    if (b && (_same(m, b) || _same(t, b))) return;
    [[m, 1], [t, 1], [b, -1], [f, -1]].forEach(([r, sg]) => _rcptUse(r, sg, over));
    if (!b && !_same(m, t)) twice = f;
  });
  const giveBack = (l, p) => (Object.keys(over).some((k) => over[k] && k.startsWith(p)) ? l.map((x) => (over[p + x.id] ? { ...x, qty: Math.max(0, (Number(x.qty) || 0) + over[p + x.id]) } : x)) : l);
  if (twice && typeof window !== 'undefined') setTimeout(() => { try { window.dispatchEvent(new CustomEvent('opd-double-finish', { detail: twice })); } catch (e) {} }, 0);
  const res = {
    ...merge3obj(base, M, T),   // scalar/ตั้งค่า: เราไม่แก้ → เอาของเขา (กัน revert)
    _saves: { ...(M._saves || {}), ...(T._saves || {}) },
    pets: mergedPets,
    // heal: คิวที่มีใบเสร็จแล้วต้องปิดเสมอ (กันสถานะถูก revert แล้วพนักงานกดจบซ้ำ)
    queue: mergedQueue,
    receipts: mergedReceipts,
    appointments: healAppointments(mergeArrayById(base.appointments, M.appointments, T.appointments, (a) => a.id), mergedPets, todayISO(), mergedAdmitted),
    admitted: mergedAdmitted,
    stock: giveBack(mergeArrayById(base.stock, M.stock, T.stock, (s) => s.id, mergeStock), 'c|'),
    shopStock: giveBack(mergeArrayById(base.shopStock, M.shopStock, T.shopStock, (s) => s.id, mergeStock), 's|'),
    services: mergeArrayById(base.services, M.services, T.services, (s) => s.id),
    chargeSets: mergeArrayById(base.chargeSets, M.chargeSets, T.chargeSets, (x) => x.id),
    vets: _mergeNames(base.vets, M.vets, T.vets),
    assistants: _mergeNames(base.assistants, M.assistants, T.assistants),
    ...(M.notePresets && T.notePresets ? { notePresets: merge3obj(base.notePresets, M.notePresets, T.notePresets) } : {}),
    receiptSeq: mr.seq,
    receiptVoids: voidsClean,
  };
  const out = {};
  [...Object.keys(T), ...Object.keys(res)].forEach((k) => { if (res[k] !== undefined) out[k] = _same(res[k], T[k]) ? T[k] : res[k]; });
  return out;
}
if (typeof window !== 'undefined') { window.__mergeState = mergeState; window.opdUid = _uid; window.opdSame = _same; }

// ════════ เซฟขึ้นคลาวด์แบบกันชน (optimistic lock) ════════
// เขียนทับได้เฉพาะเมื่อ updated_at บนคลาวด์ยังตรงกับที่เรารู้ (expectedTs) — ถ้ามีเครื่องอื่นเขียนแซง
// (0 แถวถูกอัปเดต) → ดึงของเขามา merge กับของเรา แล้วลองเขียนใหม่ (retry) จนสำเร็จ → ไม่มีใครโดนทับ
// คืน { ok, state (ผลสุดท้ายที่อยู่บนคลาวด์), ts (updated_at รูปแบบ canonical จากคลาวด์) }
function _withTimeout(p, ms) { return new Promise((resolve, reject) => { const t = setTimeout(() => reject(new Error('หมดเวลาเชื่อมต่อ')), ms); Promise.resolve(p).then((v) => { clearTimeout(t); resolve(v); }, (e) => { clearTimeout(t); reject(e); }); }); }
// opt.tries = เซฟที่ส่งไปแล้วแต่ไม่รู้ผล (เน็ตหลุดก่อนได้คำตอบ) — แต่ละรอบประทับ _saves[แท็บ] = id ไว้ในข้อมูล
// ถ้าเจอ id นั้นบนคลาวด์ = รอบนั้นเข้าไปแล้ว → คืน landed ให้ผู้เรียกตั้งฐานใหม่ (ไม่งั้น merge ซ้ำ หักสต็อก 2 รอบ)
let _saveN = 0;
async function cloudSave(client, expectedTs, baseState, myState, opt) {
  opt = opt || {};
  const depth = opt.depth || 0, remaps = opt.remaps || [], tries = opt.tries || [], first = opt.first || myState;
  // ด่านสุดท้ายก่อนเขียน: ใบเสร็จที่มีบนคลาวด์ (ฐาน) ต้องไม่หายไปเฉยๆ — หายได้เฉพาะที่ยกเลิกจริง (เลขอยู่ใน pool)
  const g = guardReceipts(baseState, myState);
  if (g.restored.length) { myState = g.state; _notifyReceiptGuard(g.restored); }
  // ไม่รู้เวอร์ชันบนคลาวด์ (expectedTs ว่าง) → ห้ามเขียนทับแบบไม่ล็อก · ข้ามไปดึงของจริงมา merge ก่อน
  if (expectedTs) {
    const id = `${Date.now().toString(36)}.${++_saveN}`, ts = new Date().toISOString();
    const saves = { ...(myState._saves || {}), [TAB_ID]: id };
    const keep = Object.keys(saves).sort((a, b) => (saves[a] < saves[b] ? 1 : -1)).slice(0, 40);
    myState = { ...myState, _saves: keep.reduce((o, k) => { o[k] = saves[k]; return o; }, {}) };
    const t = { id, mine: first, state: myState, remaps: [...remaps] };
    tries.push(t); if (opt.onTry) opt.onTry();
    const { data: rows, error } = await client.from('app_state').update({ data: myState, updated_at: ts }).eq('id', 'main').eq('updated_at', expectedTs).select('updated_at');
    if (error) return { ok: false, error };                        // ไม่รู้ผล → ค้างไว้ใน tries
    if (rows && rows.length >= 1) return { ok: true, state: myState, ts: rows[0].updated_at || ts, remaps };
    tries.splice(tries.indexOf(t), 1);                             // ชนกับเครื่องอื่น = ไม่ได้เขียนแน่นอน
  }
  // 0 แถว → คลาวด์ไม่มีแถว (เขียนครั้งแรก) หรือมีเครื่องอื่นเขียนแซง
  const { data: cur, error: e1 } = await client.from('app_state').select('data, updated_at').eq('id', 'main').maybeSingle();
  if (e1) return { ok: false, error: e1 };
  if (!cur) {
    const insTs = new Date().toISOString();
    const { data: ins, error: e2 } = await client.from('app_state').insert({ id: 'main', data: myState, updated_at: insTs }).select('updated_at');
    return e2 ? { ok: false, error: e2 } : { ok: true, state: myState, ts: (ins && ins[0] && ins[0].updated_at) || insTs, remaps };
  }
  const hit = tries.find((x) => ((cur.data || {})._saves || {})[TAB_ID] === x.id);
  if (hit) return { ok: false, landed: hit };
  tries.length = 0;   // คลาวด์ขยับไปแล้ว รอบเก่าที่ค้างไม่มีทางเข้าได้อีก
  if (depth >= 8) return { ok: false, error: new Error('merge retry เกินกำหนด') };  // กันวนไม่จบ
  const merged = mergeState(baseState, myState, cur.data || {}, remaps);
  return cloudSave(client, cur.updated_at, cur.data || {}, merged, { ...opt, depth: depth + 1, remaps, tries, first });  // base = ของเขา, mine = merged
}
if (typeof window !== 'undefined') window.__cloudSave = cloudSave;

// ════════ ตัวกันใบเสร็จหาย (ก่อนเขียนคลาวด์ทุกครั้ง) ════════
// ใบที่อยู่ในฐาน (คลาวด์ล่าสุดที่เครื่องนี้รู้) แต่หายจาก state ที่จะเขียน และเลขไม่ได้อยู่ใน void pool = หลุด ไม่ใช่ยกเลิก
// → ใส่กลับก่อนเขียนเสมอ (ยกเว้นตอนกู้ข้อมูลจากไฟล์สำรอง ที่ตั้งใจเขียนทับทั้งระบบ)
let _allowReceiptDrop = false, _importAt = 0;
function guardReceipts(base, mine) {
  if (_allowReceiptDrop || !base || !mine || !Array.isArray(base.receipts)) return { state: mine, restored: [] };
  const have = new Set((mine.receipts || []).map((r) => r && r.no));
  const vset = _voidSetOf(mine.receiptVoids);
  const restored = base.receipts.filter((r) => {
    if (!r || !r.no || have.has(r.no)) return false;
    const { year, seq } = _parseNo(r.no);
    return !(vset[year] && vset[year].has(seq));
  });
  if (!restored.length) return { state: mine, restored };
  const seq = { ...(mine.receiptSeq || {}) };
  restored.forEach((r) => { const { year, seq: sq } = _parseNo(r.no); if (sq > (seq[year] || 0)) seq[year] = sq; });
  return { state: { ...mine, receipts: [...(mine.receipts || []), ...restored], receiptSeq: seq }, restored };
}
function _notifyReceiptGuard(list) {
  const nos = list.map((r) => r.no);
  console.warn('[SB] 🛡️ กันใบเสร็จหาย — ใส่กลับก่อนเขียนคลาวด์: ' + nos.join(', '));
  try { window.dispatchEvent(new CustomEvent('opd-receipt-guard', { detail: nos })); } catch (e) {}
}
if (typeof window !== 'undefined') window.__guardReceipts = guardReceipts;

// ════════ เฝ้าระวัง: เคสชำระแล้วแต่ไม่มีใบเสร็จ (ย้อนหลัง 14 วัน) ════════
// คิว done + paid>0 แต่ไม่มีใบเสร็จ OPD ของคิวนั้น = เงินเข้าแต่ใบหาย → ยอดรายรับต่ำกว่าจริง
// match = รายการในประวัติรักษาของคิวนั้นรวมได้เท่ายอดที่เก็บ → ออกใบคืนได้อัตโนมัติ · ไม่เท่า = ให้คนตรวจเอง
function findOrphanCases(queue, receipts, pets, today, days) {
  const lo = _isoAddDays(today, -(days || 14));
  const hasQ = new Set((receipts || []).filter((r) => (r.type || 'opd') === 'opd' && r.q).map((r) => String(r.q)));
  const out = [];
  (queue || []).forEach((x) => {
    if (x.status !== 'done' || !(Number(x.paid) > 0) || !x.q || hasQ.has(String(x.q))) return;
    if (!x.doneDate || x.doneDate < lo || x.doneDate > today) return;
    const pet = (pets || []).find((p) => p.hn === x.hn);
    const vs = (pet && pet.visits) || [];
    const v = vs.find((vv) => String(vv.q || '') === String(x.q) && vv.date === x.doneDate) || vs.find((vv) => String(vv.q || '') === String(x.q));
    const items = ((v && v.items) || []).map((c) => Array.isArray(c)
      ? [c[0] || '', Number(c[1]) || 1, Number(c[2]) || 0, c[3] || null, c[4] || null]
      : [String(c.name || ''), Number(c.qty) || 1, Number(c.price) || 0, c.stockId || null, c.origin || null]);
    const sum = items.reduce((s, c) => s + c[1] * c[2], 0);
    out.push({ q: x.q, hn: x.hn, date: x.doneDate, petName: x.petName || (pet && pet.name) || '-', ownerName: (pet && pet.owner && pet.owner.name) || '-',
      svcType: x.type || null, paid: Number(x.paid), items, sum, match: items.length > 0 && sum === Number(x.paid) });
  });
  return out.sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : String(a.q).localeCompare(String(b.q))));
}
if (typeof window !== 'undefined') window.__findOrphanCases = findOrphanCases;

// ════════ สำรองอัตโนมัติบนคลาวด์ (แถวแยกในตาราง app_state — ไม่แตะแถว main) ════════
// หมุนช่องเก็บ: รายวัน 14 ช่อง (bk_d0..13) + รายชั่วโมง 6 ช่อง (bk_h0..5) → เขียนทับช่องเก่าเอง ไม่ต้องลบ · ขนาดรวมคงที่
const BK_DAILY = 14, BK_HOURLY = 6;
function _localDayIndex(d) { return Math.floor(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) / 86400000); }
function _localDateOf(iso) { const d = new Date(iso); if (isNaN(d)) return ''; return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; }

// ════════ สำเนาในเครื่อง (IndexedDB) วันละ 1 ชุด เก็บ 7 วัน — เผื่อคลาวด์มีปัญหา ════════
const LOCAL_BK_DB = 'opd-wangnoi-backups', LOCAL_BK_KEEP = 7;
function _bkDb() {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') { reject(new Error('no indexedDB')); return; }
    const rq = indexedDB.open(LOCAL_BK_DB, 1);
    rq.onupgradeneeded = () => { rq.result.createObjectStore('snaps', { keyPath: 'date' }); };
    rq.onsuccess = () => resolve(rq.result); rq.onerror = () => reject(rq.error);
  });
}
// ════════ งานที่ยังไม่ขึ้นคลาวด์ (กันหายตอนรีเฟรช/ปิดแท็บ/เน็ตหลุด) ════════
// เก็บ { base, state } ไว้ในเครื่องระหว่างที่ยังเซฟไม่สำเร็จ → เปิดเว็บรอบหน้า merge ต่อกับคลาวด์ให้เอง
// owner = แท็บที่เขียน: ลบได้เฉพาะของแท็บตัวเอง (แท็บอื่นเซฟเสร็จ ห้ามลบงานค้างของเรา)
const PENDING_DB = 'opd-wangnoi-pending', PENDING_MAX_MS = 7 * 86400000;
let _pendingDb = null;
function _openPending() {
  if (!_pendingDb) _pendingDb = new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') { reject(new Error('no indexedDB')); return; }
    const rq = indexedDB.open(PENDING_DB, 1);
    rq.onupgradeneeded = () => { rq.result.createObjectStore('p', { keyPath: 'owner' }); };
    rq.onsuccess = () => resolve(rq.result); rq.onerror = () => { _pendingDb = null; reject(rq.error); };
  });
  return _pendingDb;
}
async function _pendingTx(fn) {
  const db = await _openPending();
  return new Promise((resolve, reject) => { const tx = db.transaction('p', 'readwrite'); const rq = fn(tx.objectStore('p')); tx.oncomplete = () => resolve(rq && rq.result); tx.onerror = tx.onabort = () => reject(tx.error); });
}
const pendingSave = (base, state, tries) => _pendingTx((st) => st.put({ owner: TAB_ID, at: Date.now(), base, state, tries: tries || [] })).catch((e) => console.warn('[SB] เก็บงานค้างในเครื่องไม่ได้:', e && e.message));
const pendingClear = (owner) => _pendingTx((st) => st.delete(owner || TAB_ID)).catch(() => {});
const pendingList = () => _pendingTx((st) => st.getAll()).then((l) => (l || []).filter((x) => x && x.base && x.state && x.state.pets).sort((a, b) => a.at - b.at)).catch(() => []);

async function localBackupList() {
  const db = await _bkDb();
  return new Promise((resolve, reject) => {
    const out = []; const cur = db.transaction('snaps').objectStore('snaps').openCursor();
    cur.onsuccess = () => { const c = cur.result; if (c) { const v = c.value; out.push({ date: v.date, at: v.at, receipts: v.receipts, pets: v.pets }); c.continue(); } else resolve(out.sort((a, b) => (a.date < b.date ? 1 : -1))); };
    cur.onerror = () => reject(cur.error);
  });
}
async function localBackupGet(date) {
  const db = await _bkDb();
  return new Promise((resolve, reject) => { const g = db.transaction('snaps').objectStore('snaps').get(date); g.onsuccess = () => resolve(g.result ? g.result.state : null); g.onerror = () => reject(g.error); });
}
async function localBackupSave(date, state) {
  const db = await _bkDb();
  await new Promise((resolve, reject) => {
    const tx = db.transaction('snaps', 'readwrite');
    tx.objectStore('snaps').put({ date, at: new Date().toISOString(), receipts: (state.receipts || []).length, pets: (state.pets || []).length, state });
    tx.oncomplete = resolve; tx.onerror = () => reject(tx.error);
  });
  const all = await localBackupList();
  const old = all.slice(LOCAL_BK_KEEP);
  if (old.length) await new Promise((resolve) => { const tx = db.transaction('snaps', 'readwrite'); old.forEach((x) => tx.objectStore('snaps').delete(x.date)); tx.oncomplete = resolve; tx.onerror = resolve; });
}

function loadState() {
  try {
    const raw = localStorage.getItem(LS_KEY);
    if (raw) {
      const s = JSON.parse(raw);
      if (s && s.pets && s.queue && s.stock) return s;
    }
  } catch (e) {/* ignore */}
  return {
    pets: JSON.parse(JSON.stringify(VetData.pets)),
    queue: JSON.parse(JSON.stringify(VetData.queue)),
    stock: JSON.parse(JSON.stringify(VetData.stock)),
    vets: [...VetData.vets],
    assistants: [],
    receipts: [],
    receiptSeq: {},
    receiptVoids: {},
    appointments: [],
    admitted: [],
  };
}

function App() {
  const [state, setState] = useState(loadState);
  const [navOpen, setNavOpen] = useState(false);
  const [page, setPage] = useState('dashboard');
  const [caseCtx, setCaseCtx] = useState(null);
  const [payForRaw, setPayFor] = useState(null);
  const [showBackup, setShowBackup] = useState(false);
  const [backupAt, setBackupAt] = useState(() => { try { return localStorage.getItem(BACKUP_AT_KEY) || ''; } catch (e) { return ''; } });
  const [booted, setBooted] = useState(false);   // โหลดคลาวด์ครั้งแรกเสร็จหรือยัง (ใช้โชว์ skeleton ตอนเครื่องใหม่)
  const [pushToast, toastRack] = useToasts();
  // ── โหมดเจ้าของ: ตั้ง PIN แล้ว ผู้ที่ยังไม่ปลดล็อกจะไม่เห็นเมนูสรุปรายรับ/ยอดเงินสด-โอน ──
  // ปลดล็อก = เก็บ hash ไว้ในเครื่อง (session = ปิดแท็บแล้วล็อกเอง · จำเครื่อง = localStorage)
  // เปลี่ยน PIN จากเครื่องใดก็ตาม → hash ไม่ตรง → ทุกเครื่องล็อกใหม่หมด
  const [showOwnerLock, setShowOwnerLock] = useState(false);
  const [ownerTok, setOwnerTok] = useState(() => {
    try { return sessionStorage.getItem(OWNER_UNLOCK_KEY) || localStorage.getItem(OWNER_UNLOCK_KEY) || ''; } catch (e) { return ''; }
  });
  const ownerPinHash = state.ownerPinHash || '';
  const isOwner = !ownerPinHash || ownerTok === ownerPinHash;
  const storeOwnerTok = (h, remember) => {
    try {
      sessionStorage.removeItem(OWNER_UNLOCK_KEY); localStorage.removeItem(OWNER_UNLOCK_KEY);
      if (h) (remember ? localStorage : sessionStorage).setItem(OWNER_UNLOCK_KEY, h);
    } catch (e) {}
    setOwnerTok(h || '');
  };
  const unlockOwner = (h, remember) => { storeOwnerTok(h, remember); setShowOwnerLock(false); pushToast('👑 ปลดล็อกโหมดเจ้าของแล้ว' + (remember ? ' (จำเครื่องนี้)' : '')); };
  const lockOwner = () => { storeOwnerTok('', false); setShowOwnerLock(false); pushToast('🔒 ล็อกแล้ว — ซ่อนสรุปรายรับและยอดเงินสด/โอน'); };
  const setOwnerPin = (h, remember) => {
    setState((s) => ({ ...s, ownerPinHash: h }));
    storeOwnerTok(h, remember);
    setShowOwnerLock(false);
    pushToast(h ? '🔑 ตั้ง PIN เจ้าของแล้ว — เครื่องอื่นจะถูกล็อก' : 'ยกเลิก PIN แล้ว — ทุกเครื่องเห็นสรุปรายรับ');
  };
  // หลุดโหมดเจ้าของระหว่างเปิดหน้าสรุปรายรับ (ล็อก/เครื่องอื่นเปลี่ยน PIN) → เด้งกลับหน้า OPD
  useEffect(() => { if (!isOwner && page === 'reports') setPage('dashboard'); }, [isOwner, page]);

  const { pets, queue, stock } = state;
  // หน้าชำระเงินที่เปิดค้าง: เลขคิว/HN ถูกเลื่อนระหว่างนั้นได้ → อ่านเลขล่าสุดจากคิวจริง
  const payFor = (() => {
    if (!payForRaw) return null;
    const live = payForRaw.uid ? queue.find((x) => x.uid === payForRaw.uid) : null;
    return live ? { ...payForRaw, q: live.q, hn: live.hn } : payForRaw;
  })();
  const appointments = state.appointments || [];
  const admitted = state.admitted || [];
  const vets = state.vets || VetData.vets;
  const assistants = state.assistants || [];
  const commissionPct = state.commissionPct != null ? state.commissionPct : 10;   // % ค่าคอมอาบน้ำของผู้ช่วย
  const receipts = state.receipts || [];
  const receiptSeq = state.receiptSeq || {};
  const receiptVoids = state.receiptVoids || {};
  // คลังเพ็ทช้อปแยกจากคลังคลินิก (stock) — ครั้งแรกถ้ายังไม่มีให้ก๊อปจาก stock มาตั้งต้น แล้วต่อไปไม่ลิ้งกัน
  const shopStock = state.shopStock || stock;
  useEffect(() => {
    if (state.shopStock === undefined) {
      setState((s) => s.shopStock === undefined ? { ...s, shopStock: JSON.parse(JSON.stringify(s.stock || [])) } : s);
    }
  }, [state.shopStock]);

  // createdAt = วันที่ทำนัด (ใช้แยก "มาก่อนนัด" ออกจากวันที่หมอสั่งนัด)
  const addAppointment = (appt) => {
    const a = { ...appt, createdAt: appt.createdAt || todayISO() };
    // กันนัดซ้ำ: สัตว์ตัวเดิม วันเดิม ประเภท+รายละเอียดเดิม (ที่ยังไม่ยกเลิก) → ไม่สร้างซ้ำ (ไม่งั้น SMS เตือนส่ง 2 รอบ)
    const sameKey = (x) => x.hn === a.hn && x.date === a.date && x.type === a.type && String(x.note || '').trim() === String(a.note || '').trim() && x.status !== 'cancelled';
    if ((appointments || []).some(sameKey)) {
      pushToast(`มีนัดนี้อยู่แล้ว — ${appt.petName} ${appt.date} (${appt.type}) · ไม่ได้สร้างซ้ำ`);
      return;
    }
    setState((s) => ({ ...s, appointments: (s.appointments || []).some(sameKey) ? (s.appointments || []) : [...(s.appointments || []), a] }));
    pushToast(`บันทึกนัด ${appt.petName} — ${appt.date} ${appt.time} (ประเภท: ${appt.type})`);
  };
  // อัปเดตนัด + จดข้อมูลไว้วัดผล:
  //   เลื่อนวันนัดขณะนัดยังเปิด → reschedules [{ from, to, at }] (ผลวัดกับวันใหม่)
  //   เปลี่ยนเป็น "มาแล้ว" (กดรับเข้าคิว) → arrivedAt = วันที่มาจริง
  const updateAppointment = (appt) => {
    setState((s) => ({ ...s, appointments: (s.appointments || []).map((a) => {
      if (a.id !== appt.id) return a;
      const next = { ...a, ...appt };
      // นัดที่ปิดผลแล้ว (มา/ไม่มา) ห้ามเปลี่ยนวัน — กันย้ายนัดที่ไม่มาไปวันใหม่แล้วผลกลายเป็นมาตามนัด
      if ((a.status === 'done' || a.status === 'missed') && appt.date && appt.date !== a.date) next.date = a.date;
      if (appt.date && a.date && appt.date !== a.date && (a.status === 'scheduled' || a.status === 'arrived')) {
        next.reschedules = [...(a.reschedules || []), { from: a.date, to: appt.date, at: todayISO() }];
        // มาแล้วแต่เลื่อน (เช่น มาวันนี้แต่หมอให้เลื่อนฉีดไปสัปดาห์หน้า) → นัดวันใหม่ยังไม่มา ต้องรอผลของวันใหม่
        if (a.status === 'arrived' && next.status === 'arrived') { next.status = 'scheduled'; next.arrivedAt = null; }
        // เลื่อนวัน → SMS ที่เคยส่งเป็นวันเก่า ต้องส่งใหม่ของวันใหม่ (ล้างตรงนี้ เพราะ {...a, ...appt} จะคงค่าเก่าไว้ถ้าฝั่งเรียกแค่ลบ key)
        // ยกเว้น: กดส่ง SMS เอง (ของวันใหม่) มาในจังหวะเดียวกัน (หน้าต่างส่ง SMS แก้วันแล้วส่งเลย) → ส่งแล้วจริง คงไว้ กันส่งซ้ำ
        const justSent = !!appt.reminderSent && !!appt.reminderSentAt && appt.reminderSentAt !== a.reminderSentAt;
        if (!justSent) { next.reminderSent = false; next.reminderSentAt = null; next.reminderVia = null; }
        // เลื่อนผ่านปุ่ม ✏️ แก้ไขนัด (ไม่ได้มาจากเมนูผลการโทร) → สถานะการโทรต้องตามด้วย = "เลื่อนแล้ว"
        // (เลื่อนนัดคือได้คุย/ตกลงกับเจ้าของแล้ว) · เมนูผลการโทรจดบันทึกเองอยู่แล้ว จึงไม่จดซ้ำ
        const callerLogged = (appt.callLog || []).length > (a.callLog || []).length;
        if (!callerLogged) {
          const at = `${todayISO()} ${timeNow()}`;
          next.callResult = 'rescheduled';
          next.calledAt = at;
          next.callLog = [...(a.callLog || []), { at, result: 'rescheduled', from: a.date, to: appt.date, via: 'edit' }];
        }
      }
      if (next.status === 'arrived' && a.status !== 'arrived' && !next.arrivedAt) next.arrivedAt = todayISO();
      if (next.status === 'scheduled' && a.status === 'arrived') next.arrivedAt = null;
      return next;
    }) }));
  };
  // ลบนัดถาวร (เผื่อทำนัดผิด) — ลบตาม id ในข้อมูลก้อนเดียว → หายทั้งหน้านัดหมายและ OPD พร้อมกัน
  const deleteAppointment = (id) => {
    const appt = (appointments || []).find((a) => a.id === id);
    setState((s) => ({ ...s, appointments: (s.appointments || []).filter((a) => a.id !== id) }));
    pushToast(`ลบนัด${appt ? ` ${appt.petName} (${appt.date})` : ''}แล้ว`);
  };
  // ตัวเลือกหมายเหตุด่วนของฟอร์มนัด (แก้ไข/เพิ่ม/สี/ตำแหน่ง ได้จากปุ่ม ⚙️) — เก็บต่อประเภทนัด
  const notePresets = state.notePresets || {};
  const saveNotePresets = (type, list) => {
    setState((s) => ({ ...s, notePresets: { ...(s.notePresets || {}), [type]: list } }));
    pushToast(`บันทึกตัวเลือกของ “${type}” แล้ว (${list.length} อัน)`);
  };
  // ยาชุด — ชุดรายการสำเร็จรูป (เช่น “วัคซีนแมว”) กดทีเดียวได้ทั้งชุดในบิล · ตัดสต็อกตอนชำระเงินตามปกติ
  const chargeSets = state.chargeSets || [];
  const saveChargeSets = (list, msg) => {
    setState((s) => ({ ...s, chargeSets: typeof list === 'function' ? list(s.chargeSets || []) : list }));
    if (msg) pushToast(msg);
  };
  // รายการปักหมุด — ขึ้นบนสุดเวลากดช่องค้นหาค่าใช้จ่าย เรียงตามที่จัดใน "จัดการรายการ" [{ kind:'svc'|'stock', id, name }]
  const chargePins = state.chargePins || [];
  const saveChargePins = (list) => setState((s) => ({ ...s, chargePins: list }));
  // ข้อความสำเร็จรูปของหน้าส่ง SMS เอง (แก้/เพิ่มได้ · sync คลาวด์)
  const smsPresets = state.smsPresets;
  const saveSmsPresets = (list) => {
    setState((s) => ({ ...s, smsPresets: list }));
    pushToast(`บันทึกข้อความสำเร็จรูปแล้ว (${list.length} ข้อความ)`);
  };
  const addAdmitted = (petHn, type, note, qNo, firstRec) => {
    const p = pets.find((x) => x.hn === petHn);
    // ข้อมูลที่คีย์ไว้ตอนกดแอดมิด → เก็บเป็น "บันทึกวันแรก" (ไม่ให้หาย) ถ้ามีเนื้อหาจริง
    const hasContent = firstRec && ((firstRec.charges && firstRec.charges.length) || firstRec.cc || firstRec.pe || firstRec.dx || firstRec.plan || firstRec.weight || (firstRec.media && firstRec.media.length));
    const dailyRecords = hasContent ? [{ rid: _uid(), ...firstRec, date: firstRec.date || todayISO() }] : [];
    setState((s) => ({
      ...s,
      admitted: [...(s.admitted || []), { id: 'adm' + Date.now(), hn: petHn, q: qNo || null, petName: p?.name, species: p?.species, owner: p?.owner, admittedDate: todayISO(), type, note, dailyRecords, payments: [] }],
      queue: qNo ? (s.queue || []).map((x) => x.q === qNo ? { ...x, status: 'admitted' } : x) : (s.queue || []),
    }));
    pushToast(`แอดมิด ${p?.name} — ${type}` + (hasContent ? ' · เก็บบันทึกวันแรกแล้ว' : ''));
  };
  // มัดจำ / จ่ายล่วงหน้าระหว่างแอดมิด — เก็บเป็นรายการชำระบนเคสแอดมิด (ไปหักตอนจำหน่าย)
  const addAdmitPayment = (admId, payment) => {
    const amt = Number(payment && payment.amount) || 0;
    if (amt <= 0) return;
    const entry = { id: 'pay' + Date.now(), date: todayISO(), amount: amt, method: (payment.method || 'เงินสด'), note: (payment.note || '').trim() };
    setState((s) => ({ ...s, admitted: (s.admitted || []).map((a) => a.id === admId ? { ...a, payments: [...(a.payments || []), entry] } : a) }));
    pushToast(`รับชำระล่วงหน้า ${fmtB(amt)}` + (entry.note ? ` — ${entry.note}` : ''));
  };
  const deleteAdmitPayment = (admId, payId) => {
    setState((s) => ({ ...s, admitted: (s.admitted || []).map((a) => a.id === admId ? { ...a, payments: (a.payments || []).filter((x) => x.id !== payId) } : a) }));
  };
  const updateAdmitted = (admId, data) => {
    if (!(stateRef.current.admitted || []).some((a) => a.id === admId)) { pushToast('⚠️ บันทึกไม่ได้ — เคสนี้จำหน่ายไปแล้วจากอีกเครื่อง'); return false; }
    setState((s) => ({ ...s, admitted: (s.admitted || []).map((a) => a.id === admId ? { ...a, ...data } : a) }));
  };
  const cancelAdmit = (admId) => {
    const adm = admitted.find((a) => a.id === admId);
    if (!adm) return;
    setState((s) => ({
      ...s,
      admitted: (s.admitted || []).filter((a) => a.id !== admId),
      queue: adm.q ? (s.queue || []).map((x) => x.q === adm.q ? { ...x, status: 'wait' } : x) : (s.queue || []),
    }));
    pushToast(`ยกเลิกแอดมิด ${adm.petName} — กลับเข้ารอตรวจ`);
  };
  // จำหน่าย: บันทึกทุกวันที่แอดมิดลงประวัติสัตว์ + ออกใบเสร็จรวม + ปิดคิว
  const dischargeAdmitted = (admId, method, extraRec, paidTotal, billEdits) => {
    const adm = (stateRef.current.admitted || []).find((a) => a.id === admId);   // ล่าสุดจริง (อีกเครื่องอาจเพิ่งลงบันทึกเพิ่ม)
    if (!adm) { pushToast('⚠️ เคสนี้จำหน่ายไปแล้วจากอีกเครื่อง — ไม่ได้ออกใบเสร็จซ้ำ'); return; }
    const records = [...(adm.dailyRecords || []), ...(extraRec ? [extraRec] : [])];
    const newVisits = records.map((r) => ({
      date: r.date, vet: r.vet || vets[0], cc: r.cc || r.note || `แอดมิด (${adm.type})`,
      pe: r.pe, dx: r.dx, plan: r.plan, weight: parseFloat(r.weight) || undefined,
      media: r.media || [], items: (r.charges || []).map((c) => [c[0], Number(c[1]) || 1, Number(c[2]) || 0, c[3] || null, c[4] || null]),
    })).reverse(); // ล่าสุดอยู่หน้าสุด
    // เก็บ stockId/origin ในรายการใบเสร็จด้วย (5-tuple) เพื่อให้แก้ใบเสร็จภายหลังตัด/คืนสต็อกได้
    const allItems = records.flatMap((r) => (r.charges || []).map((c) => [`${c[0]} (${r.date})`, Number(c[1]) || 1, Number(c[2]) || 0, c[3] || null, c[4] || null]));
    // ยอดจริงที่เก็บเงิน (รวม VAT แล้วถ้าเลือกบวก VAT) — ไม่ส่งมาก็ใช้ยอดรวมรายการตามเดิม
    const total = (paidTotal != null) ? paidTotal : allItems.reduce((s, c) => s + c[1] * c[2], 0);
    const noVatAmt = records.flatMap((r) => (r.charges || [])).filter((c) => c[4] === 'shop').reduce((s, c) => s + (Number(c[1]) || 1) * (Number(c[2]) || 0), 0);
    const receipt = total > 0 ? nextReceiptNo() : null;
    // มัดจำที่รับไว้ระหว่างแอดมิด → เก็บติดใบเสร็จ (ไม่งั้นหายไปพร้อมเคส) ใช้แยกเงินสด/โอนตามวันที่รับเงินจริง
    const deposits = (adm.payments || []).map((p) => ({ id: p.id, date: p.date, amount: Number(p.amount) || 0, method: p.method || 'เงินสด', note: p.note || '' }));
    // ตัดสต็อกจากรายการแอดมิดทุกวัน (เดิมไม่ตัดเลย) — เพ็ทช้อปตัดคลังเพ็ทช้อป, ที่เหลือตัดคลังคลินิก
    const allCharges = records.flatMap((r) => (r.charges || []));
    const clinicCharges = allCharges.filter((c) => c[3] && c[4] !== 'shop').map((c) => ({ stockId: c[3], qty: Number(c[1]) || 1 }));
    const shopCharges = allCharges.filter((c) => c[3] && c[4] === 'shop').map((c) => ({ stockId: c[3], qty: Number(c[1]) || 1 }));
    const deducted = allCharges.filter((c) => c[3]).length;
    setState((s) => {
      const con = consumeReceipt(receipt, s);
      const [newStock] = deductStock(s.stock || [], clinicCharges);
      const [newShopStock] = deductStock(s.shopStock || s.stock || [], shopCharges);
      return {
        ...s,
        stock: newStock,
        shopStock: newShopStock,
        pets: s.pets.map((p) => p.hn === adm.hn ? { ...p, visits: [...newVisits, ...p.visits] } : p),
        admitted: (s.admitted || []).filter((a) => a.id !== admId),
        queue: adm.q ? (s.queue || []).map((x) => x.q === adm.q ? { ...x, status: 'done', paid: (adm.late ? Number(x.paid) || 0 : 0) + total, doneDate: todayISO() } : x) : (s.queue || []),
        receipts: receipt ? [...(s.receipts || []), applyBillEdits({ uid: `adm-${admId}${adm.late ? '-late' : ''}`, admId, no: receipt.no, date: todayISO(), type: 'opd', svcType: adm.type || null, petName: adm.petName, ownerName: adm.owner?.name || '-', hn: adm.hn, q: adm.q || '', items: allItems, method: method || 'เงินสด', total, noVat: noVatAmt, ...(deposits.length ? { deposits } : {}) }, billEdits)] : (s.receipts || []),
        receiptSeq: con.receiptSeq,
        receiptVoids: con.receiptVoids,
      };
    });
    pushToast((total > 0 ? `จำหน่าย ${adm.petName} — รับชำระ ${fmtB(total)}` : `จำหน่าย ${adm.petName} แล้ว`) + (deducted > 0 ? ` · ตัดสต็อก ${deducted} รายการ` : ''));
    if (total > 0) celebrate({ big: total >= 3000 });
  };
  // opts.quiet = ไม่ขึ้นแจ้งเตือนเอง (ใช้ตอนอัปเดตทั้งบ้าน แล้วสรุปแจ้งครั้งเดียว) · คืน { receipts, appts } ที่อัปเดตตาม
  const updatePet = (updated, opts) => {
    const quiet = !!(opts && opts.quiet);
    // ชื่อเจ้าของเปลี่ยน → ให้ใบเสร็จเก่าของ HN นี้ตามไปด้วย (ลิ้งกัน ไม่ค้างชื่อเดิม)
    // แตะเฉพาะใบที่ยังใช้ "ชื่อเดิม" อยู่ — ใบที่พิมพ์ชื่อผู้ซื้อเองไว้ (เช่นออกในนามบริษัท) จะไม่ถูกทับ
    const prevPet = (pets || []).find((p) => p.hn === updated.hn);
    const oldName = String((prevPet && prevPet.owner && prevPet.owner.name) || '').trim();
    const newName = String((updated.owner && updated.owner.name) || '').trim();
    const renamed = oldName && newName && oldName !== newName;
    const affected = renamed ? (receipts || []).filter((r) => r.hn === updated.hn && String(r.ownerName || '').trim() === oldName).length : 0;
    // ชื่อสัตว์/ชนิดเปลี่ยน → คิว·นัด·เคสแอดมิด เก็บสำเนาไว้ตอนสร้าง ต้องอัปเดตตาม
    // ไม่งั้นการ์ดคิวยังโชว์ชื่อเดิม/อีโมจิสัตว์เดิม (เช่นแก้หมาเป็นแมวแล้วการ์ดยังเป็น 🐶)
    const petRenamed = String((prevPet && prevPet.name) || '').trim() !== String(updated.name || '').trim();
    const speciesChanged = String((prevPet && prevPet.species) || '') !== String(updated.species || '');
    const deceasedChanged = !!(prevPet && prevPet.deceased) !== !!updated.deceased;
    // เบอร์/ชื่อเจ้าของเปลี่ยน → นัดที่ยังไม่ถึง (และเคสแอดมิด) ต้องได้ข้อมูลใหม่ด้วย ไม่งั้น SMS เตือนนัดไปเบอร์เก่า
    // แตะเฉพาะนัดที่ยังใช้ "เบอร์/ชื่อเดิม" อยู่ — นัดที่ตั้งใจใส่เบอร์อื่นไว้จะไม่ถูกทับ
    const digitsOf = (x) => String(x || '').replace(/\D/g, '');
    const oldPhone = digitsOf(prevPet && prevPet.owner && prevPet.owner.phone);
    const newPhone = String((updated.owner && updated.owner.phone) || '');
    const phoneChanged = oldPhone !== digitsOf(newPhone);
    const today = todayISO();
    const openAppt = (a) => a.hn === updated.hn && a.date >= today && (a.status === 'scheduled' || a.status === 'arrived');
    const contactChanged = renamed || phoneChanged;
    const syncCopies = petRenamed || speciesChanged || deceasedChanged || contactChanged;
    setState((s) => {
      const nextPets = s.pets.map((p) => {
        if (p.hn !== updated.hn) return p;
        const out = { ...p };
        Object.keys(updated).forEach((k) => { if (k !== 'visits' && (!prevPet || updated[k] !== prevPet[k])) out[k] = updated[k]; });
        return out;
      });
      const nextReceipts = renamed
        ? (s.receipts || []).map((r) => (r.hn === updated.hn && String(r.ownerName || '').trim() === oldName) ? { ...r, ownerName: newName } : r)
        : (s.receipts || []);
      if (!syncCopies) return { ...s, pets: nextPets, receipts: nextReceipts };
      const contact = (a) => {
        if (!contactChanged || !openAppt(a)) return a;
        const out = { ...a };
        if (phoneChanged && digitsOf(a.phone) === oldPhone) out.phone = newPhone;
        if (renamed && String(a.ownerName || '').trim() === oldName) out.ownerName = newName;
        return out;
      };
      // deceased ติดไปด้วย เพื่อให้การ์ดนัด/คิวขึ้นป้ายและหยุดปุ่มตาม SMS ได้ทันที
      const patch = (x) => (x.hn === updated.hn
        ? { ...x, petName: updated.name, species: updated.species, deceased: !!updated.deceased, deceasedDate: updated.deceasedDate, deceasedCause: updated.deceasedCause }
        : x);
      return {
        ...s, pets: nextPets, receipts: nextReceipts,
        queue: (s.queue || []).map(patch),
        appointments: (s.appointments || []).map((a) => contact(patch(a))),
        admitted: (s.admitted || []).map((x) => (contactChanged && x.hn === updated.hn ? { ...patch(x), owner: { ...(x.owner || {}), ...(updated.owner || {}) } } : patch(x))),
      };
    });
    if (affected > 0 && !quiet) pushToast(`อัปเดตชื่อเจ้าของในใบเสร็จ ${affected} ใบแล้ว`);
    const apptSynced = contactChanged ? (appointments || []).filter((a) => openAppt(a) && ((phoneChanged && digitsOf(a.phone) === oldPhone) || (renamed && String(a.ownerName || '').trim() === oldName))).length : 0;
    if (apptSynced > 0 && !quiet) pushToast(`อัปเดตเบอร์/ชื่อเจ้าของในนัดที่ยังไม่ถึง ${apptSynced} นัดแล้ว`);
    return { receipts: affected, appts: apptSynced };
  };
  // แก้ข้อมูลเจ้าของทีเดียวทั้งบ้าน (สัตว์หลายตัวของเจ้าของคนเดียวกัน เก็บสำเนาเจ้าของแยกตัว)
  const updateOwnerFor = (hns, owner) => {
    let rc = 0, ac = 0;
    (hns || []).forEach((hn) => {
      const p = (pets || []).find((x) => x.hn === hn); if (!p) return;
      const r = updatePet({ ...p, owner: { ...(p.owner || {}), ...owner } }, { quiet: true });
      rc += r.receipts; ac += r.appts;
    });
    pushToast(`บันทึกข้อมูลเจ้าของแล้ว${hns.length > 1 ? ` (สัตว์ ${hns.length} ตัวในบ้านนี้)` : ''}${ac ? ` · อัปเดตเบอร์ในนัด ${ac} นัด` : ''}${rc ? ` · ชื่อในใบเสร็จ ${rc} ใบ` : ''}`);
  };

  const services = state.services || VetData.services;
  const addService = (item) => {
    const svc = { ...item, id: item.id || ('svc_' + Date.now()), emoji: item.emoji || '💼', kind: 'svc' };
    setState((s) => ({ ...s, services: [...(s.services || VetData.services), svc] }));
    pushToast(`บันทึกรายการ "${svc.name}" แล้ว`);
  };
  const deleteService = (id) => {
    setState((s) => ({ ...s, services: (s.services || VetData.services).filter((x) => x.id !== id) }));
    pushToast('ลบรายการแล้ว');
  };
  const updateService = (updated) => {
    setState((s) => ({ ...s, services: (s.services || VetData.services).map((x) => x.id === updated.id ? { ...x, ...updated } : x) }));
    pushToast(`อัปเดต "${updated.name}" แล้ว`);
  };
  const saveDraft = (qNo, draft) => {
    // ร่างที่เก็บ "หลังปิดเคสแล้ว" (กำลังแก้เคสที่ชำระแล้ว) ติดป้าย onDone — หน้าเคสจะใช้เฉพาะร่างแบบนี้กับเคสที่เสร็จแล้ว
    setState((s) => ({ ...s, queue: s.queue.map((x) => x.q === qNo ? { ...x, draft: x.status === 'done' ? { ...draft, onDone: true } : draft } : x) }));
  };

  // ร่างอัตโนมัติ: ออกจากหน้าเคสโดยไม่ได้กดจบ (กลับหน้าคิว/กดเมนูอื่น) → เก็บสิ่งที่คีย์ไว้ ไม่ให้หายเงียบ
  // เฉพาะคิวที่ยังเปิดอยู่จริง (กดจบ/ส่งแคชเชียร์/แอดมิดไปแล้ว = สถานะเปลี่ยนแล้ว → ไม่เก็บ)
  const autoSaveDraft = (qNo, draft) => {
    const cur = (stateRef.current.queue || []).find((x) => x.q === qNo);
    if (!cur || (cur.status !== 'wait' && cur.status !== 'exam')) return;
    saveDraft(qNo, draft);
    pushToast(`📝 เก็บที่คีย์ไว้ให้แล้ว — ${qNo} ${cur.petName} ยังไม่จบเคส`);
  };

  const cancelQueue = (item) => {
    setState((s) => {
      const queue = s.queue.filter((x) => x.q !== item.q);
      // ลูกค้าใหม่ที่เพิ่งลงทะเบียน ยังไม่มีข้อมูลอะไรเลย → ลบออกด้วย
      // ถ้ามีประวัติ/ใบเสร็จ/คิวอื่น/นัด/แอดมิดแล้ว ห้ามลบ (เช่นยกเลิกคิวซ้ำของตัวที่รักษาจบไปแล้ว — ไม่งั้นประวัติหายทั้งตัว)
      const pet = s.pets.find((p) => p.hn === item.hn);
      const used = !!(pet && (pet.visits || []).length) || queue.some((x) => x.hn === item.hn)
        || [s.receipts, s.appointments, s.admitted].some((l) => (l || []).some((x) => x.hn === item.hn));
      return { ...s, queue, pets: item.isNew && !used ? s.pets.filter((p) => p.hn !== item.hn) : s.pets };
    });
    pushToast(`ยกเลิกคิว ${item.q} — ${item.petName} เรียบร้อย`);
  };

  // กันเขียนทับข้อมูลคลาวด์: ห้าม save ขึ้น Supabase จนกว่าจะโหลดข้อมูลจากคลาวด์เสร็จก่อน
  const hydrated = useRef(false);
  // เวลาอัปเดตล่าสุดที่เครื่องนี้รับรู้/เขียนเอง — ใช้เทียบว่ามีเครื่องอื่นแก้มาใหม่ไหม
  const lastSyncedAt = useRef(null);
  // "ฐาน" = สถานะที่ sync ตรงกับคลาวด์ล่าสุด — ใช้ทำ 3-way merge เวลาชนกัน (กันข้อมูลหาย)
  const baseRef = useRef(null);
  const baseStrRef = useRef(null);   // เก็บ JSON ของฐานไว้ เทียบเร็ว ไม่ต้อง stringify ซ้ำทุกครั้ง
  const savingRef = useRef(false);   // กันเซฟซ้อนกันเอง
  const triesRef = useRef([]);       // เซฟที่ส่งไปแล้วยังไม่รู้ผล (ดู cloudSave)
  const saveGen = useRef(0);         // +1 ทุกครั้งที่เริ่มเซฟ — ใช้ทิ้งข้อมูลที่ดึงมาก่อนเซฟรอบนั้น
  const setBase = (obj) => { baseRef.current = obj; try { baseStrRef.current = JSON.stringify(obj); } catch (e) { baseStrRef.current = null; } };

  // state ล่าสุดที่แสดงอยู่ (อ่านจาก timer/callback ได้ ไม่ติด closure เก่า)
  const stateRef = useRef(state);
  stateRef.current = state;
  const bootRef = useRef(state);     // state ตอนเปิดหน้า ก่อนโหลดคลาวด์ — ใช้หาว่าผู้ใช้แก้อะไรไประหว่างรอโหลด
  // setState แบบให้แสดงผลเสร็จทันที → stateRef/ฐาน/เวอร์ชัน ตรงกันเสมอ ไม่มีจังหวะที่ timer เซฟหยิบ state เก่าไปเขียน
  const commit = (fn) => { try { ReactDOM.flushSync(() => setState(fn)); } catch (e) { setState(fn); } };
  // สถานะบันทึกที่โชว์มุมขวาบน: ok · saving · error (ยังไม่ขึ้นคลาวด์ กำลังลองใหม่)
  const [syncState, setSyncState] = useState('ok');

  // sync Supabase → local on first load (โหลดไม่ได้ → ลองใหม่เรื่อยๆ · ห้ามเซฟขึ้นคลาวด์จนกว่าจะโหลดสำเร็จ
  // ไม่งั้นข้อมูลเก่าในเครื่องจะไปทับของจริงบนคลาวด์)
  useEffect(() => {
    if (!supa) { console.warn('[SB] supabase client not available'); hydrated.current = true; setBooted(true); return; }
    let stop = false, retry = null;
    const load = async () => {
      let data = null, error = null;
      try { ({ data, error } = await _withTimeout(supa.from('app_state').select('data, updated_at').eq('id', 'main').maybeSingle(), 60000)); } catch (e) { error = e; }
      if (stop) return;
      if (error) {
        console.warn('[SB] load error:', error.message);
        setSyncState('error'); setBooted(true);
        retry = setTimeout(load, 5000);
        return;
      }
      if (data?.data?.pets && data?.data?.queue) {
        console.log('[SB] loaded state from Supabase ✓');
        // งานที่ค้างจากรอบก่อน (รีเฟรช/ปิดไปก่อนเซฟเสร็จ) → merge ต่อเข้ากับคลาวด์
        let src = data.data;
        const left = (await pendingList()).filter((p) => p.owner !== TAB_ID);
        for (const p of left) {
          if (Date.now() - p.at < PENDING_MAX_MS) {
            try {
              // รอบเซฟที่ส่งไปก่อนปิดหน้า เข้าคลาวด์ไปแล้ว → เริ่มจากตรงนั้น ไม่ทำซ้ำ
              src = pullState(p.base, p.state, src, p.tries, p.owner);
              console.log('[SB] กู้งานที่ยังไม่ได้บันทึกจากรอบก่อน ✓');
            } catch (e) { console.warn('[SB] กู้งานค้างไม่ได้:', e.message); }
          }
        }
        if (stop) return;
        const recovered = src !== data.data;
        // ซ่อมตอนเปิดแอป: (1) คิวที่ออกใบเสร็จแล้วแต่ยังไม่ปิด (2) ใบเสร็จเลขซ้ำ/void ทับเลขที่ใช้อยู่
        const healed = healQueue(src.queue, src.receipts);
        const hr = healReceipts(src.receipts, src.receiptSeq, src.receiptVoids);
        const ha = healAppointments(src.appointments, src.pets, todayISO(), src.admitted);
        let loaded = src;
        if (healed !== src.queue || hr.changed || ha !== src.appointments) {
          loaded = { ...src, queue: healed, receipts: hr.receipts, receiptSeq: hr.seq, receiptVoids: hr.voids, appointments: ha };
          if (healed !== src.queue) console.log('[SB] ซ่อมคิวที่ออกใบเสร็จแล้วแต่ยังไม่ปิด ✓');
          if (hr.changed) console.log('[SB] ซ่อมใบเสร็จเลขซ้ำ/void ✓');
          if (ha !== src.appointments) console.log('[SB] ปิดนัดที่เลยวันแล้วอัตโนมัติ ✓');
        }
        lastSyncedAt.current = data.updated_at || null;
        setBase(data.data);                          // ฐาน = สิ่งที่อยู่บนคลาวด์จริง (ถ้า heal/กู้งานค้าง แล้วต่างจากฐาน → save effect จะ push ให้)
        hydrated.current = true;
        // ผู้ใช้กดอะไรไประหว่างรอโหลด → merge เก็บไว้ ไม่ทับทิ้ง
        commit((cur) => {
          if (cur === bootRef.current) return loaded;
          try { return mergeState(bootRef.current, cur, loaded); } catch (e) { return loaded; }
        });
        left.forEach((p) => {   // ย้ายงานค้างมาเป็นของแท็บนี้แล้ว (save effect เก็บไว้ในชื่อเราก่อน) → ลบของเดิม
          pendingSave(data.data, stateRef.current).then(() => pendingClear(p.owner));
        });
        if (recovered) pushToast('💾 กู้งานที่ยังไม่ได้บันทึกจากรอบก่อนให้แล้ว');
      } else {
        console.log('[SB] no data in Supabase yet, using localStorage');
        hydrated.current = true;
      }
      setSyncState((v) => (v === 'error' ? 'ok' : v));
      setBooted(true);
    };
    load();
    return () => { stop = true; clearTimeout(retry); };
  }, []);

  // save to localStorage + Supabase on every state change (แบบกันชน)
  useEffect(() => {
    let stateStr = null;
    try { stateStr = JSON.stringify(state); localStorage.setItem(LS_KEY, stateStr); } catch (e) {}
    if (!supa) return;
    if (!hydrated.current) {   // ยังโหลดคลาวด์ไม่ได้: เก็บงานไว้ในเครื่องก่อน
      if (state !== bootRef.current) pendingSave(bootRef.current, state);
      return;
    }
    clearTimeout(sbSaveTimer);   // ต้องล้างก่อนเช็ค — timer เก่าที่ค้างจะหยิบจังหวะผิดไปเขียน
    // ไม่มีอะไรใหม่จากฐาน (เช่นเพิ่งโหลด/merge เสร็จ) → ไม่ต้องเซฟซ้ำ
    if (stateStr && baseStrRef.current && stateStr === baseStrRef.current) {
      if (!savingRef.current) { pendingClear(); setSyncState('ok'); }
      return;
    }
    pendingSave(baseRef.current || bootRef.current, state, triesRef.current);
    setSyncState((v) => (v === 'error' ? v : 'saving'));
    const run = async () => {
      if (savingRef.current) { sbSaveTimer = setTimeout(run, 800); return; } // มีเซฟค้างอยู่ → เลื่อนไปก่อน
      savingRef.current = true; saveGen.current += 1;
      const mine = stateRef.current;   // ล่าสุดจริง ณ ตอนเริ่มเซฟ
      const saveStartedAt = Date.now();
      let res;
      // ทุกทางต้องปลด savingRef — ถ้าค้าง true (เน็ตหลุด/เครื่องหลับกลางคัน) จะไม่เซฟอีกเลยจนกว่าจะรีเฟรช
      try {
        res = await _withTimeout(cloudSave(supa, lastSyncedAt.current, baseRef.current || {}, mine,
          { tries: triesRef.current, onTry: () => pendingSave(baseRef.current || bootRef.current, stateRef.current, triesRef.current) }), 90000);
      }
      catch (e) { res = { ok: false, error: e }; }
      savingRef.current = false;
      if (res.landed) {   // เซฟรอบก่อนที่นึกว่าล้มเหลว จริงๆ เข้าคลาวด์แล้ว → ตั้งฐานตามนั้น แล้วค่อยส่งเฉพาะของใหม่
        const l = res.landed; triesRef.current = [];
        lastSyncedAt.current = null; setBase(l.state);
        commit((cur) => { try { return rebaseState(l.mine, cur, l.state, l.remaps); } catch (e) { return cur; } });
        clearTimeout(sbSaveTimer); sbSaveTimer = setTimeout(run, 100);
        return;
      }
      if (!res.ok) {
        console.error('[SB] save error:', res.error && res.error.message);
        setSyncState('error');
        clearTimeout(sbSaveTimer); sbSaveTimer = setTimeout(run, 6000);   // ลองใหม่เอง ไม่รอให้มีคนกดอะไร
        return;
      }
      // กู้จากไฟล์สำรองขึ้นคลาวด์แล้ว → เปิดตัวกันใบเสร็จหายกลับ (เฉพาะรอบเซฟที่เริ่มหลังกดกู้ — รอบที่ค้างอยู่ก่อนหน้าไม่นับ)
      if (_allowReceiptDrop && saveStartedAt > _importAt) _allowReceiptDrop = false;
      lastSyncedAt.current = res.ts; triesRef.current = [];
      setBase(res.state);
      // เอาผลที่อยู่บนคลาวด์มาแสดง — แต่ห้ามทับสิ่งที่ผู้ใช้กดระหว่างเซฟ (การเซฟใช้เวลาหลายวินาที)
      // เดิม setState(res.state) ตรงๆ → กดจบเคสระหว่างเซฟแล้วคิวเด้งกลับ "กำลังตรวจ" ใบเสร็จหาย ไม่เหลือร่องรอย (ลีโอ Q3466, 27 ธ.ค. 69)
      // ต้อง merge เสมอ: ฐาน = ที่ส่งไปเซฟ · ของเรา = หน้าจอตอนนี้ · ของเขา = ผลบนคลาวด์
      commit((cur) => { try { return rebaseState(mine, cur, res.state, res.remaps); } catch (e) { console.error('[SB] rebase error:', e.message); return cur; } });
      const clean = stateRef.current === res.state;
      if (clean) pendingClear();
      setSyncState(clean ? 'ok' : 'saving');   // ไม่ clean = มีของที่กดระหว่างเซฟ รอบถัดไปจะเซฟต่อเอง
      console.log('[SB] saved to Supabase ✓');
    };
    sbSaveTimer = setTimeout(run, 2000);
  }, [state]);

  // ปิด/รีเฟรชทั้งที่ยังเซฟไม่เสร็จ → เบราว์เซอร์ถามยืนยันก่อน (ถ้ายืนยันออก งานยังอยู่ในเครื่อง เปิดใหม่กู้ให้เอง)
  useEffect(() => {
    const fn = (e) => {
      let clean = !hydrated.current; try { clean = clean || (!savingRef.current && JSON.stringify(stateRef.current) === baseStrRef.current); } catch (er) {}
      if (!clean) { e.preventDefault(); e.returnValue = ''; }
    };
    window.addEventListener('beforeunload', fn);
    return () => window.removeEventListener('beforeunload', fn);
  }, []);

  // live-sync หลายเครื่อง: ดึงข้อมูลจากเครื่องอื่นมาแสดงทุก 12 วิ (เฉพาะเมื่อมีการแก้ใหม่จริง)
  useEffect(() => {
    if (!supa) return;
    const iv = setInterval(() => {
      if (!hydrated.current) return;
      supa.from('app_state').select('updated_at').eq('id', 'main').maybeSingle().then(({ data, error }) => {
        if (error || !data || !data.updated_at) return;
        // เวอร์ชันเดียวกับที่เรารู้ (รวมถึงงานที่เราเพิ่งเขียนเอง) → ข้าม
        // เทียบแค่ "ต่างกันไหม" ไม่เทียบว่าใครใหม่กว่า — เวลานี้มาจากนาฬิกาของแต่ละเครื่อง ซึ่งอาจเดินไม่ตรงกัน
        if (data.updated_at === lastSyncedAt.current) return;
        if (savingRef.current) return;   // กำลังเซฟอยู่ → รอบนี้ข้ามไปก่อน (เดี๋ยว cloudSave merge ให้เอง)
        const gen = saveGen.current;
        // มีเครื่องอื่นแก้มาใหม่ → ดึงของเขามา "merge" กับของเรา (ไม่ทับงานที่เรายังไม่เซฟ)
        supa.from('app_state').select('data, updated_at').eq('id', 'main').maybeSingle().then(({ data: full }) => {
          if (!full?.data?.pets || !full?.data?.queue) return;
          // ระหว่างดึง มีเซฟเริ่ม/เพิ่งเสร็จ → ของที่ดึงมาอาจเก่ากว่าที่เราเพิ่งเขียน (ใบใหม่ของเราจะดูเหมือนถูกลบ) → ทิ้ง รอรอบหน้า
          if (savingRef.current || gen !== saveGen.current || full.updated_at === lastSyncedAt.current) return;
          commit((cur) => {
            let next;
            try { next = pullState(baseRef.current || cur, cur, full.data, triesRef.current, TAB_ID); } catch (e) { console.error('[SB] merge error:', e.message); return cur; }
            triesRef.current = [];
            setBase(full.data);                        // ฐานใหม่ = เวอร์ชันคลาวด์ที่เพิ่ง merge ด้วย
            lastSyncedAt.current = full.updated_at || lastSyncedAt.current;
            try { if (JSON.stringify(cur) === JSON.stringify(next)) return cur; } catch (e) {}
            try { localStorage.setItem(LS_KEY, JSON.stringify(next)); } catch (e) {}
            console.log('[SB] merged changes from another device ✓');
            return next;   // ถ้ามีของเราที่ยังไม่เซฟ → save effect จะ push ขึ้นคลาวด์ต่อเอง
          });
        });
      });
    }, 12000);
    return () => clearInterval(iv);
  }, []);

  // มีเวอร์ชันใหม่ขึ้นเว็บ → แท็บที่เปิดค้างไว้ต้องได้โค้ดใหม่ (โค้ดเก่าที่ค้างอยู่ merge ผิดแบบเดิมต่อได้)
  // เช็ค version.json ทุก 1 นาที · รีเฟรชเองเมื่อปลอดภัย (ข้อมูลเซฟขึ้นคลาวด์แล้ว + อยู่หน้าคิว ไม่ได้เปิดเคส/ไม่มีคนใช้งาน 3 นาที หรือสลับไปแท็บอื่น)
  const [newBuild, setNewBuild] = useState(false);
  const lastInputAt = useRef(Date.now());
  // กดรีเฟรชเอง: รอให้งานล่าสุดเซฟขึ้นคลาวด์ก่อน (เปิดใหม่จะโหลดจากคลาวด์ — ของที่ยังไม่เซฟจะหาย)
  const reloadWhenSaved = () => {
    const go = () => {
      let same = false; try { same = JSON.stringify(stateRef.current) === baseStrRef.current; } catch (e) {}
      if (!savingRef.current && same) window.location.reload(); else setTimeout(go, 500);
    };
    go();
  };
  const safeToReloadRef = useRef(false);
  safeToReloadRef.current = page === 'dashboard' && !caseCtx && !payFor;
  useEffect(() => {
    const mine = window.__BUILD;
    if (!mine) return;   // เปิดจากไฟล์ทดสอบ/ไม่มีเลขเวอร์ชัน → ไม่เช็ค
    const touch = () => { lastInputAt.current = Date.now(); };
    ['pointerdown', 'keydown'].forEach((e) => window.addEventListener(e, touch, true));
    let found = false;
    const settled = () => !savingRef.current && baseStrRef.current != null && (() => { try { return JSON.stringify(stateRef.current) === baseStrRef.current; } catch (e) { return false; } })();
    const tryReload = () => {
      if (!found || !settled() || !safeToReloadRef.current) return;
      if (document.hidden || Date.now() - lastInputAt.current > 3 * 60000) window.location.reload();
    };
    const check = () => fetch('/version.json?t=' + Date.now(), { cache: 'no-store' })
      .then((r) => (r.ok ? r.json() : null))
      .then((v) => { if (v && v.build && v.build !== mine) { found = true; setNewBuild(true); tryReload(); } })
      .catch(() => {});
    const iv = setInterval(() => { if (found) tryReload(); else check(); }, 60000);
    const onVis = () => { if (document.hidden) tryReload(); };
    document.addEventListener('visibilitychange', onVis);
    return () => { clearInterval(iv); document.removeEventListener('visibilitychange', onVis); ['pointerdown', 'keydown'].forEach((e) => window.removeEventListener(e, touch, true)); };
  }, []);

  // ตัวกันใบเสร็จหายทำงาน (ใส่ใบกลับก่อนเขียนคลาวด์) → บอกให้รู้ + จดไว้ในคอนโซล
  useEffect(() => {
    const fn = (e) => { const nos = (e && e.detail) || []; if (nos.length) pushToast(`🛡️ กันใบเสร็จหาย ${nos.length} ใบ — ใส่กลับให้แล้ว (${nos.slice(0, 3).join(', ')}${nos.length > 3 ? '…' : ''})`); };
    window.addEventListener('opd-receipt-guard', fn);
    return () => window.removeEventListener('opd-receipt-guard', fn);
  }, []);

  // สองเครื่องกดจบเคสเดียวกัน → เหลือใบเดียว (ใบที่ขึ้นคลาวด์ก่อน) · บอกให้ตรวจยอด
  useEffect(() => {
    const fn = (e) => { const r = e.detail || {}; pushToast(`⚠️ ${r.petName || ''} ถูกกดจบจาก 2 เครื่องพร้อมกัน — เก็บใบเดียว ${r.no} ${fmtB(r.total)} กรุณาตรวจรายการ`); };
    window.addEventListener('opd-double-finish', fn);
    return () => window.removeEventListener('opd-double-finish', fn);
  }, []);

  // สำรองอัตโนมัติ: ทุก 10 นาทีเช็คว่าช่องของวันนี้/ชั่วโมงนี้สำรองแล้วหรือยัง (เครื่องไหนเช็คก่อนเป็นคนสำรอง)
  // สำรอง "ข้อมูลบนคลาวด์ล่าสุดที่เครื่องนี้รู้" (ฐาน) ไม่ใช่ของที่ยังไม่เซฟ · + สำเนาในเครื่องวันละชุด
  const [bkStatus, setBkStatus] = useState(null);
  useEffect(() => {
    if (!supa) return;
    let busy = false;
    const run = async () => {
      if (busy || !hydrated.current || savingRef.current) return;
      const snap = baseRef.current;
      if (!snap || !Array.isArray(snap.pets) || !snap.pets.length || !Array.isArray(snap.receipts)) return;   // ยังไม่ได้ข้อมูลจริง → ไม่สำรอง
      busy = true;
      const today = todayISO();
      try { const list = await localBackupList(); if (!list.some((x) => x.date === today)) await localBackupSave(today, snap); }
      catch (e) { console.warn('[BK] สำเนาในเครื่องไม่สำเร็จ:', e && e.message); }
      try {
        const now = new Date();
        const dId = 'bk_d' + (_localDayIndex(now) % BK_DAILY);
        const hId = 'bk_h' + (Math.floor(now.getTime() / 3600000) % BK_HOURLY);
        const { data: rows, error } = await supa.from('app_state').select('id, updated_at').in('id', [dId, hId]);
        if (error) throw error;
        const ts = {}; (rows || []).forEach((r) => { ts[r.id] = r.updated_at; });
        const hourStart = new Date(now); hourStart.setMinutes(0, 0, 0);
        const jobs = [];
        if (!ts[dId] || _localDateOf(ts[dId]) !== today) jobs.push([dId, 'daily']);
        if (!ts[hId] || new Date(ts[hId]) < hourStart) jobs.push([hId, 'hourly']);
        for (const [id, kind] of jobs) {
          const at = new Date().toISOString();
          const { error: e2 } = await supa.from('app_state').upsert({ id, updated_at: at,
            data: { _backup: { at, date: today, kind, build: window.__BUILD || '', receipts: snap.receipts.length, pets: snap.pets.length }, state: snap } });
          if (e2) throw e2;
          console.log(`[BK] สำรองอัตโนมัติ (${kind}) → ${id} ✓`);
        }
        setBkStatus({ ok: true, at: new Date().toISOString() });
      } catch (e) {
        console.warn('[BK] สำรองอัตโนมัติบนคลาวด์ไม่สำเร็จ:', e && e.message);
        setBkStatus({ ok: false, at: new Date().toISOString(), err: (e && e.message) || String(e) });
      }
      busy = false;
    };
    const t0 = setTimeout(run, 45000);
    const iv = setInterval(run, 10 * 60000);
    return () => { clearTimeout(t0); clearInterval(iv); };
  }, []);

  // Close nav on ESC
  useEffect(() => {
    const fn = (e) => {if (e.key === 'Escape') setNavOpen(false);};
    document.addEventListener('keydown', fn);
    return () => document.removeEventListener('keydown', fn);
  }, []);

  // เลขคิวถัดไป = เลขมากสุดที่มีอยู่ + 1 (กันเลขซ้ำหลังยกเลิกคิว — เดิมใช้ length+1 ทำให้ชนกัน)
  const nextQ = () => {
    const nums = (queue || []).map((x) => parseInt(String(x.q || '').replace(/\D/g, ''), 10) || 0);
    return 'Q' + String((nums.length ? Math.max(...nums) : 0) + 1).padStart(3, '0');
  };

  // HN: [last 2 digits of Thai year] + [5-digit seq] → e.g. 6900001
  const nextHN = () => {
    const prefix = String(new Date().getFullYear() + 543).slice(-2);
    const seqs = pets.
    map((p) => p.hn).
    filter((hn) => hn.startsWith(prefix) && hn.length === prefix.length + 5).
    map((hn) => parseInt(hn.slice(prefix.length)) || 0);
    return prefix + String((seqs.length ? Math.max(...seqs) : 0) + 1).padStart(5, '0');
  };

  // Receipt no: RCP-{CE year}-{5-digit seq per year}
  // หยิบเลขที่ถูกยกเลิก (pool) มาใช้ซ้ำก่อน เลขเล็กสุดก่อน — ถ้าไม่มีค่อยรันเลขถัดไป
  const nextReceiptNo = () => {
    const year = new Date().getFullYear();
    const pool = (receiptVoids[year] || []);
    if (pool.length) {
      const seq = Math.min(...pool);
      return { no: `RCP-${year}-${String(seq).padStart(5, '0')}`, year, seq, fromPool: true, uid: _uid() };
    }
    const next = (receiptSeq[year] || 0) + 1;
    return { no: `RCP-${year}-${String(next).padStart(5, '0')}`, year, seq: next, fromPool: false, uid: _uid() };
  };
  // คำนวณ receiptSeq/receiptVoids ใหม่หลังใช้เลขใบเสร็จ 1 ใบ (เรียกภายใน setState ด้วย state ล่าสุด s)
  const consumeReceipt = (r, s) => {
    if (r && r.fromPool) {
      const cur = (s.receiptVoids || {})[r.year] || [];
      return { receiptSeq: s.receiptSeq || {}, receiptVoids: { ...(s.receiptVoids || {}), [r.year]: cur.filter((n) => n !== r.seq) } };
    }
    if (r) return { receiptSeq: { ...(s.receiptSeq || {}), [r.year]: r.seq }, receiptVoids: s.receiptVoids || {} };
    return { receiptSeq: s.receiptSeq || {}, receiptVoids: s.receiptVoids || {} };
  };
  // ยกเลิกใบเสร็จ: ลบออกจากรายการ (จึงไม่ถูกนับใน PDF/Excel) + คืนเลขเข้า pool เพื่อใช้ซ้ำ
  // ยอดบนการ์ดคิว (paid) ต้องตามใบเสร็จเสมอ — เรียกหลังแก้/ยกเลิกใบเสร็จ หรือแก้ประวัติ
  // ไม่งั้นการ์ดหน้าคิวค้างยอดเก่า → ยอดรวม "เสร็จแล้ว" ไม่ตรงกับใบเสร็จ
  // (คิวเดียวอาจมีหลายใบ เช่นแยกบิล → รวมทุกใบของคิวนั้น)
  const syncQueuePaid = (queue, receipts, hn, q) => {
    if (!q) return queue || [];
    const total = (receipts || [])
      .filter((r) => (r.type || 'opd') === 'opd' && String(r.q || '') === String(q) && (!hn || r.hn === hn))
      .reduce((sum, r) => sum + (Number(r.total) || 0), 0);
    return (queue || []).map((x) => (String(x.q || '') === String(q) && x.status === 'done' && (Number(x.paid) || 0) !== total)
      ? { ...x, paid: total } : x);
  };
  // เลขใบเสร็จถูกใช้ซ้ำ/เลื่อนได้ → ref = ใบที่ผู้ใช้เห็นบนจอ ต้องหาใบเดียวกันจริง ไม่ใช่แค่เลขตรง
  const liveReceipt = (no, ref) => (stateRef.current.receipts || []).find((r) => (!ref ? r.no === no
    : ref.uid || r.uid ? r.uid === ref.uid : r.no === no && r.hn === ref.hn && (r.q || '') === (ref.q || '')));
  const cancelReceipt = (no, ref) => {
    const rcp = liveReceipt(no, ref);
    if (!rcp) { pushToast(`⚠️ ใบเสร็จ ${no} ถูกยกเลิกหรือเปลี่ยนไปแล้วจากอีกเครื่อง`); return; }
    no = rcp.no;
    const parts = String(no).split('-');
    const year = parseInt(parts[1], 10) || new Date().getFullYear();
    const seq = parseInt(parts[2], 10) || 0;
    setState((s) => {
      const receipts = (s.receipts || []).filter((r) => r.no !== no);
      // การ์ดคิวต้องลดยอดตามใบที่ยกเลิก (ไม่งั้นหน้าคิวยังโชว์ว่าเก็บเงินแล้ว ทั้งที่ใบถูกยกเลิก)
      const queue = rcp.q ? syncQueuePaid(s.queue, receipts, rcp.hn, rcp.q) : (s.queue || []);
      return {
        ...s, receipts, queue,
        receiptVoids: { ...(s.receiptVoids || {}), [year]: [...new Set([...(((s.receiptVoids || {})[year]) || []), seq])] },
      };
    });
    pushToast(`ยกเลิกใบเสร็จ ${no} แล้ว — เลขนี้จะถูกนำกลับมาใช้ครั้งถัดไป`);
  };
  // แก้ไขใบเสร็จถาวร (ชื่อ/รายการ/ยอด ฯลฯ) — สะท้อนใน export PDF/Excel และยอดทันที
  // และถ้าเป็นใบเสร็จ OPD ที่ผูกกับเคส → อัปเดต "รายการในประวัติการรักษา" ให้ตรงกับใบเสร็จที่แก้ด้วย
  // แก้ไขประวัติ visit (รวมถึงรายการค่าใช้จ่าย) + ซิงก์กลับใบเสร็จ OPD ที่ผูกกัน (hn|q|วันที่เดิม)
  // sync = { hn, q, oldDate, newDate, items:[ชื่อ,จำนวน,ราคา,stockId,origin] } — ไม่ตัดสต็อกซ้ำ
  // sync.from/to = ประวัติก่อน/หลังแก้ — หาอันเดิมจากเนื้อหา ไม่ใช่ตำแหน่ง/ตัว object (ซิงก์กับเครื่องอื่นแล้วเป็น object ใหม่)
  const updateVisit = (updatedPet, sync) => {
    const from = sync && sync.from;
    const idxOf = (p) => { const l = (p && p.visits) || []; const i = l.indexOf(from); if (i >= 0) return i; return from.q ? l.findIndex((v) => v.q === from.q && v.date === from.date) : l.findIndex((v) => _visitKey(v) === _visitKey(from)); };
    if (from) {
      const live = (stateRef.current.pets || []).find((p) => p.hn === updatedPet.hn), i = idxOf(live);
      if (i < 0) { pushToast('❌ ประวัตินี้เพิ่งถูกแก้หรือลบจากอีกเครื่อง — ยังไม่ได้บันทึก กรุณาปิดแล้วเปิดแก้ใหม่'); return false; }
      const now = live.visits[i];
      // ผู้ใช้ไม่ได้แตะรายการ → ใช้รายการล่าสุด (อีกเครื่องอาจเพิ่งแก้) · แตะ → คิดส่วนต่างสต็อกจากของล่าสุด
      sync = { ...sync, oldDate: now.date, oldItems: norm5(now.items), items: _same(norm5(from.items), norm5(sync.items)) ? norm5(now.items) : sync.items };
    }
    // นับจำนวนสต็อกที่จะปรับ — คำนวณก่อน setState (updater รันตอน render จึงอ่านค่าหลัง setState ไม่ได้)
    let deducted = 0;
    if (sync && Array.isArray(sync.items)) {
      const oT = tallyStock(sync.oldItems || []), nT = tallyStock(sync.items);
      deducted = stockDeltaCharges(oT.clinic, nT.clinic).length + stockDeltaCharges(oT.shop, nT.shop).length;
    }
    // เผื่อต้องออกใบเสร็จให้เคสที่ปิดแล้วแต่ยังไม่มีใบ (ดึงเลขไว้ก่อน ใช้จริงเฉพาะตอนจำเป็น)
    const spareReceipt = nextReceiptNo();
    let issuedNo = null;
    setState((s) => {
      const pets = (s.pets || []).map((p) => {
        if (p.hn !== updatedPet.hn) return p;
        if (!from) return updatedPet;
        const i = idxOf(p); if (i < 0) return p;
        return { ...p, visits: p.visits.map((v, ix) => {
          if (ix !== i) return v;
          const out = { ...v }; Object.keys(sync.to).forEach((k) => { if (!_same(sync.to[k], from[k])) out[k] = sync.to[k]; });
          out.items = sync.items; return out;
        }) };
      });
      let receipts = s.receipts || [];
      let stock = s.stock || [], shopStock = s.shopStock || s.stock || [];
      let con = { receiptSeq: s.receiptSeq || {}, receiptVoids: s.receiptVoids || {} };
      if (sync && Array.isArray(sync.items)) {
        // ตัด/คืนสต็อกตามส่วนต่างรายการเดิม→ใหม่ (รายการเพ็ทช้อปตัดคลังเพ็ทช้อป)
        const d = applyItemDelta(s, sync.oldItems || [], sync.items);
        stock = d.stock; shopStock = d.shopStock;
        // ซิงก์รายการ (พร้อม stockId/origin) ไปใบเสร็จ OPD ที่ผูกกัน
        let matched = false;
        receipts = receipts.map((r) => {
          if ((r.type || 'opd') !== 'opd' || r.hn !== sync.hn || (r.q || '') !== (sync.q || '') || r.date !== sync.oldDate) return r;
          const rItems = sync.items.map((it) => Array.isArray(it)
            ? [it[0] || '', Number(it[1]) || 1, Number(it[2]) || 0, it[3] || null, it[4] || null]
            : [it.name || '', Number(it.qty) || 1, Number(it.price) || 0, it.stockId || null, it.origin || null]);
          const itemsSum = rItems.reduce((sum, c) => sum + c[1] * c[2], 0);
          // ใบที่ออกแบบ "บวก VAT เพิ่ม" ยอดเก็บจริงรวม VAT — คิดใหม่ตามโหมดเดิม (ไม่งั้นแก้ประวัติแล้ว VAT หายจากยอด)
          const total = r.vatMode === 'added'
            ? calcVatItems(rItems.map((c) => ({ qty: c[1], price: c[2], noVat: c[4] === 'shop' })), 'added').grandTotal
            : itemsSum;
          // noVat = ยอดรายการเพ็ทช้อป (origin='shop') คำนวณใหม่จากรายการจริง
          const noVat = rItems.filter((c) => c[4] === 'shop').reduce((sum, c) => sum + c[1] * c[2], 0);
          matched = true;
          return { ...r, items: rItems, total, noVat, date: sync.newDate };
        });
        // ไม่มีใบเสร็จผูกอยู่ + เคสปิดไปแล้ว + ตอนนี้มีค่าใช้จ่าย → ต้องออกใบเสร็จ
        // (เช่นปิดเคสแบบ "ไม่มีค่าใช้จ่าย" ไว้ แล้วมาเพิ่มรายการในประวัติทีหลัง — เดิมเงินหายจากทุกหน้า)
        if (!matched && sync.q) {
          const rItems = norm5(sync.items);
          const total = rItems.reduce((sum, c) => sum + c[1] * c[2], 0);
          const qItem = (s.queue || []).find((x) => String(x.q || '') === String(sync.q));
          if (total > 0 && qItem && qItem.status === 'done') {
            con = consumeReceipt(spareReceipt, s);
            issuedNo = spareReceipt.no;
            receipts = [...receipts, {
              uid: _finUid(qItem), no: spareReceipt.no, date: sync.newDate || sync.oldDate, type: 'opd', svcType: qItem.type || null,
              petName: updatedPet.name, ownerName: (updatedPet.owner && updatedPet.owner.name) || '-',
              hn: sync.hn, q: sync.q, items: rItems, method: 'เงินสด', total,
              noVat: rItems.filter((c) => c[4] === 'shop').reduce((sum, c) => sum + c[1] * c[2], 0),
            }];
          }
        }
      }
      // การ์ดคิวต้องตามใบเสร็จที่เพิ่งซิงก์ (ไม่งั้นยอดบนหน้าคิวค้างค่าเก่า)
      const queue = (sync && sync.q) ? syncQueuePaid(s.queue, receipts, sync.hn, sync.q) : (s.queue || []);
      return { ...s, pets, receipts, queue, stock, shopStock, receiptSeq: con.receiptSeq, receiptVoids: con.receiptVoids };
    });
    pushToast('บันทึกประวัติแล้ว' + (deducted > 0 ? ` · ปรับสต็อก ${deducted} รายการ` : '')
      + (issuedNo ? ` · ออกใบเสร็จ ${issuedNo} ให้เคสนี้` : ''));
    return true;
  };
  // normalize รายการ → 5-tuple [ชื่อ,จำนวน,ราคา,stockId,origin]
  const norm5 = (arr) => (arr || []).map((it) => Array.isArray(it)
    ? [it[0] || '', Number(it[1]) || 1, Number(it[2]) || 0, it[3] || null, it[4] || null]
    : [it.name || '', Number(it.qty) || 1, Number(it.price) || 0, it.stockId || null, it.origin || null]);
  // ผสานข้อมูลบิลที่แก้ (ชื่อ/เบอร์/ที่อยู่/เลขผู้เสียภาษี) ลงใบเสร็จ — เซ็ตเฉพาะช่องที่กรอกมา
  const applyBillEdits = (rcpt, be) => {
    if (!be) return rcpt;
    const out = { ...rcpt };
    if (be.ownerName) out.ownerName = be.ownerName;
    if (be.ownerPhone) out.ownerPhone = be.ownerPhone;
    if (be.ownerAddr) out.ownerAddr = be.ownerAddr;
    if (be.ownerTaxId) out.ownerTaxId = be.ownerTaxId;
    if (be.vatMode) out.vatMode = be.vatMode;   // โหมด VAT ที่เลือกตอนออกใบเสร็จ (ใช้ตอนพิมพ์ซ้ำ/แก้ใบเสร็จ)
    return out;
  };
  const updateReceipt = (no, patch, ref) => {
    const live = liveReceipt(no, ref);
    if (!live) { pushToast(`❌ ใบเสร็จ ${no} ถูกยกเลิกหรือเปลี่ยนไปแล้วจากอีกเครื่อง — ไม่ได้บันทึก`); return; }
    no = live.no;
    // นับจำนวนสต็อกที่จะปรับ — คำนวณก่อน setState (updater รันตอน render)
    let deducted = 0;
    if (Array.isArray(patch.items)) {
      const origC = (receipts || []).find((r) => r.no === no);
      if (origC) {
        const oT = tallyStock(origC.items || []), nT = tallyStock(norm5(patch.items));
        deducted = stockDeltaCharges(oT.clinic, nT.clinic).length + stockDeltaCharges(oT.shop, nT.shop).length;
      }
    }
    setState((s) => {
      const orig = (s.receipts || []).find((r) => r.no === no);
      const normNew = Array.isArray(patch.items) ? norm5(patch.items) : null;
      // คำนวณ noVat ใหม่จากรายการเพ็ทช้อปจริง (origin='shop') — ไม่ใช่แค่ clamp ของเดิม
      const recomputedNoVat = normNew ? normNew.filter((c) => c[4] === 'shop').reduce((sum, c) => sum + c[1] * c[2], 0) : null;
      const nextPatch = normNew ? { ...patch, items: normNew, noVat: recomputedNoVat } : patch;
      const receipts = (s.receipts || []).map((r) => r.no === no ? { ...r, ...nextPatch } : r);
      let pets = s.pets || [];
      let stock = s.stock || [], shopStock = s.shopStock || s.stock || [];
      if (orig && normNew) {
        // ตัด/คืนสต็อกตามส่วนต่าง — ทำได้ทั้งใบ OPD และใบเพ็ทช้อป (shop)
        const d = applyItemDelta(s, orig.items || [], normNew);
        stock = d.stock; shopStock = d.shopStock;
        // ซิงก์รายการกลับประวัติการรักษา เฉพาะใบ OPD ที่ผูกกับเคส (มี HN)
        if ((orig.type || 'opd') === 'opd' && orig.hn) {
          const newDate = patch.date || orig.date;
          const q = orig.q || '';
          pets = pets.map((p) => {
            if (p.hn !== orig.hn) return p;
            let matched = false;
            const visits = (p.visits || []).map((v) => {
              if (matched || (v.q || '') !== q || v.date !== orig.date) return v;
              matched = true;
              return { ...v, items: normNew, date: newDate };
            });
            return { ...p, visits };
          });
        }
      }
      // การ์ดคิวต้องตามยอดใบเสร็จที่แก้ (ไม่งั้นหน้าคิวโชว์ยอดเก่า — ยอดรวมการ์ดไม่ตรงใบเสร็จ)
      const queue = (orig && orig.q) ? syncQueuePaid(s.queue, receipts, orig.hn, orig.q) : (s.queue || []);
      return { ...s, receipts, pets, queue, stock, shopStock };
    });
    pushToast(`บันทึกการแก้ไขใบเสร็จ ${no} แล้ว` + (deducted > 0 ? ` · ปรับสต็อก ${deducted} รายการ` : ''));
  };

  /* ── actions ── */
  const [dupWalkIn, setDupWalkIn] = useState(null);   // { payload, open } รอเลือก: เปิดคิวเดิม / ออกคิวใหม่
  const walkIn = (payload, force) => {
    let hn = payload.existingHn, isNew = false, petName, species;
    // ตัวนี้มีคิวเปิดค้างอยู่ → ถามก่อน (ไม่งั้นจบเคสที่คิวใหม่ แล้วคิวเก่าค้าง "กำลังตรวจ" ตลอด — ไทเกอร์ Q3457/Q3459)
    if (hn && !force) {
      const open = (queue || []).filter((x) => x.hn === hn && ['wait', 'exam', 'cashier'].includes(x.status));
      if (open.length) { setDupWalkIn({ payload, open: open[open.length - 1] }); return; }
    }
    let newPet = null;
    if (!hn) {
      const f = payload.newPet;
      hn = nextHN(); isNew = true; petName = f.pet; species = f.species;
      // อายุติดลบ = วันเกิดล้ำอนาคต → อายุที่แสดงเพี้ยน · บังคับไม่ต่ำกว่า 0
      const d = new Date();
      d.setFullYear(d.getFullYear() - Math.max(0, parseInt(f.ageY) || 0));
      d.setMonth(d.getMonth() - Math.max(0, parseInt(f.ageM) || 0));
      // keepOwner = สัตว์ใหม่ให้เจ้าของเดิม → ใช้ข้อมูลเจ้าของที่ส่งมา
      // หลายเบอร์: เบอร์หลักอยู่ phone (ใช้ส่ง SMS) · เบอร์อื่นอยู่ altPhones
      const ko = payload.keepOwner;
      const cp = ko ? { phone: ko.phone, altPhones: Array.isArray(ko.altPhones) ? ko.altPhones : [] } : cleanOwnerPhones(f.phone, f.altPhones);
      const ownerObj = { name: ko ? ko.name : f.owner, phone: cp.phone || '-', ...(cp.altPhones.length ? { altPhones: cp.altPhones } : {}) };
      newPet = {
        uid: _uid(), hn, name: f.pet, species: f.species, breed: '-', sex: f.sex,
        birth: `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`, color: '-',
        weight: parseFloat(f.weight) || null, sterilized: null,
        owner: ownerObj, allergies: [], visits: []
      };
    } else {
      const p = pets.find((x) => x.hn === hn);
      petName = p.name; species = p.species;
    }
    const entry = { uid: _uid(), q: nextQ(), hn, petName, species, type: payload.type, status: 'wait', time: timeNow(), cc: payload.cc, isNew };
    setState((s) => ({ ...s, pets: newPet ? [...s.pets, newPet] : s.pets, queue: [...s.queue, entry], appointments: markApptArrived(s.appointments, hn) }));
    pushToast(`ออกบัตรคิว ${entry.q} — ${petName} เรียบร้อย`);
  };

  // เปลี่ยนบริการของคิว (กดผิดตอนรับเคส) → ตามไปทุกที่ที่เก็บประเภทไว้:
  // คิว (หน้า OPD/ประวัติรายวันใช้ type ของคิว) + ใบเสร็จของคิวนี้ (สรุปรายรับใช้ svcType ก่อน)
  const changeQueueType = (qNo, type) => {
    const item = (queue || []).find((x) => x.q === qNo);
    if (!item || !type || item.type === type) return;
    setState((s) => ({
      ...s,
      queue: (s.queue || []).map((x) => x.q === qNo ? { ...x, type } : x),
      receipts: (s.receipts || []).map((r) => (r.q === qNo && r.hn === item.hn && (r.type || 'opd') === 'opd') ? { ...r, svcType: type } : r),
    }));
    pushToast(`เปลี่ยนบริการ ${qNo} ${item.petName}: ${item.type || '-'} → ${type}`);
  };

  // สัตว์มาถึงคลินิกวันนี้ (เข้าคิวทางไหนก็ได้ / บันทึกเคส) → นัดวันนี้ของตัวนั้นขึ้น "มาแล้ว" ทันที
  const markApptArrived = (appts, hn) => {
    const t = todayISO();
    return (appts || []).map((a) => (a.hn === hn && a.date === t && a.status === 'scheduled' && !a.deceased) ? { ...a, status: 'arrived', arrivedAt: t } : a);
  };

  const moveQ = (qNo, status) =>
  setState((s) => ({ ...s, queue: s.queue.map((x) => x.q === qNo ? { ...x, status } : x) }));

  const openCase = (item) => {
    if (item.status === 'wait') moveQ(item.q, 'exam');
    setCaseCtx({ hn: item.hn, q: item.q, quid: item.uid });
    setPage('case');
  };
  const openAdmittedCase = (adm) => {
    setCaseCtx({ hn: adm.hn, admItem: adm });
    setPage('case');
  };
  // เปิดจากค้นหา/หน้านัด/ประวัติ: ถ้าสัตว์ตัวนี้อยู่ในคิว (รอตรวจ/กำลังตรวจ/รอชำระ) → ผูกกับคิวนั้นเลย
  // ไม่งั้นกดปิดเคสแล้วคิวไม่ปิด (ค้างกำลังตรวจ) และประวัติไม่มีเลขคิว — เคยเกิดกับ นับตังค์ Q2022
  const openPet = (hn) => {
    const active = (queue || []).filter((x) => x.hn === hn && ['wait', 'exam', 'cashier'].includes(x.status));
    const qi = active.length ? active[active.length - 1] : null;
    if (qi && qi.status === 'wait') moveQ(qi.q, 'exam');
    setCaseCtx({ hn, q: qi ? qi.q : null, quid: qi && qi.uid, puid: (pets.find((p) => p.hn === hn) || {}).uid });
    setPage('case');
  };

  const addVet = (name) => {
    if (!name.trim() || vets.includes(name.trim())) return;
    setState((s) => ({ ...s, vets: [...(s.vets || VetData.vets), name.trim()] }));
    pushToast(`เพิ่มสัตวแพทย์ "${name.trim()}" แล้ว`);
  };
  const deleteVet = (name) => {
    setState((s) => ({ ...s, vets: (s.vets || VetData.vets).filter((v) => v !== name) }));
    pushToast(`ลบสัตวแพทย์ "${name}" แล้ว`);
  };
  // ผู้ช่วย (เคสอาบน้ำตัดขน): เพิ่ม/ลบชื่อได้เหมือนหมอ — ใช้แสดงแทนช่องสัตวแพทย์ผู้ตรวจ
  const addAssistant = (name) => {
    if (!name.trim() || assistants.includes(name.trim())) return;
    setState((s) => ({ ...s, assistants: [...(s.assistants || []), name.trim()] }));
    pushToast(`เพิ่มผู้ช่วย "${name.trim()}" แล้ว`);
  };
  const deleteAssistant = (name) => {
    setState((s) => ({ ...s, assistants: (s.assistants || []).filter((v) => v !== name) }));
    pushToast(`ลบผู้ช่วย "${name}" แล้ว`);
  };
  // เปลี่ยนคนทำของประวัติที่บันทึกไปแล้ว (กดชื่อช่างผิด) — ยอดอาบน้ำ/ค่าคอมย้ายตามทันที
  // จับ visit ด้วย hn + เลขคิว + วันที่ (+ ชื่อเดิม ถ้าส่งมา) แก้แค่ตัวแรกที่ตรง
  // ซิงก์ draft ในคิวด้วย — draft มาก่อนประวัติตอนเปิดเคสเดิม ไม่งั้นเปิดแล้วบันทึกซ้ำจะกลับเป็นชื่อเก่า
  const reassignVisitStaff = ({ hn, q, date, oldVet }, patch) => {
    const qs = String(q || '');
    const sameVisit = (v) => String(v.q || '') === qs && v.date === date
      && (oldVet == null || String(v.vet || '').trim() === String(oldVet).trim());
    // ส่งชื่อเดิมมา (จากหน้าสรุป) = เช็คก่อนว่ายังตรงอยู่ · จากหน้าแก้ประวัติ ประวัติเพิ่งถูกแก้ในรอบเดียวกัน ข้ามการเช็ค
    const pet = (pets || []).find((p) => p.hn === hn);
    if (oldVet != null && (!pet || !(pet.visits || []).some(sameVisit))) { pushToast('❌ ไม่พบประวัติเคสนี้ (อาจถูกแก้จากอีกเครื่อง) — ลองรีเฟรช'); return false; }
    setState((s) => {
      let hit = false;
      const nextPets = (s.pets || []).map((p) => {
        if (p.hn !== hn) return p;
        const visits = (p.visits || []).map((v) => {
          if (hit || !sameVisit(v)) return v;
          hit = true;
          return { ...v, ...patch };
        });
        return hit ? { ...p, visits } : p;
      });
      if (!hit) return s;
      const queue = qs ? (s.queue || []).map((x) => (String(x.q || '') === qs && x.hn === hn && x.draft) ? { ...x, draft: { ...x.draft, ...patch } } : x) : (s.queue || []);
      return { ...s, pets: nextPets, queue };
    });
    if (patch.vet != null) pushToast(`🛁 เคสนี้เป็นของ ${patch.vet || '(ไม่ระบุ)'} แล้ว — ยอดอาบน้ำ/ค่าคอมย้ายตาม`);
    return true;
  };
  // % ค่าคอมอาบน้ำ — จำไว้ในระบบ ไม่ต้องพิมพ์ใหม่ทุกครั้ง
  const saveCommissionPct = (pct) => {
    const n = Math.max(0, Math.min(100, Number(pct) || 0));
    setState((s) => ({ ...s, commissionPct: n }));
  };

  const deductStock = (stockArr, charges) => {
    let n = 0;
    const next = stockArr.map((s) => {
      // รวมทุกบรรทัดที่ stockId เดียวกัน (กันกรณีรายการเดิมซ้ำหลายบรรทัด — เดิมตัดแค่บรรทัดแรก)
      const lines = charges.filter((c) => c.stockId === s.id);
      if (lines.length) { n++; const q = lines.reduce((a, c) => a + (Number(c.qty) || 0), 0); return { ...s, qty: Math.max(0, s.qty - q) }; }
      return s;
    });
    return [next, n];
  };
  // รวมจำนวนต่อ stockId แยกตามคลัง (คลินิก/เพ็ทช้อป) จากรายการ [ชื่อ,จำนวน,ราคา,stockId,origin]
  const tallyStock = (items) => {
    const clinic = {}, shop = {};
    (items || []).forEach((it) => {
      const arr = Array.isArray(it) ? it : [it.name, it.qty, it.price, it.stockId, it.origin];
      const sid = arr[3]; if (!sid) return;
      const qty = Number(arr[1]) || 0;
      const bucket = arr[4] === 'shop' ? shop : clinic;
      bucket[sid] = (bucket[sid] || 0) + qty;
    });
    return { clinic, shop };
  };
  // delta = ใหม่ - เก่า ต่อ stockId → charges สำหรับ deductStock (qty บวก = ตัดเพิ่ม, ลบ = คืนสต็อก)
  const stockDeltaCharges = (oldMap, newMap) => {
    const out = [];
    new Set([...Object.keys(oldMap), ...Object.keys(newMap)]).forEach((sid) => {
      const d = (newMap[sid] || 0) - (oldMap[sid] || 0);
      if (d !== 0) out.push({ stockId: sid, qty: d });
    });
    return out;
  };
  // ตัด/คืนสต็อกตามส่วนต่างของรายการเดิม→ใหม่ (ใช้ตอนแก้ใบเสร็จ/แก้ประวัติ) คืน {stock, shopStock, changed}
  const applyItemDelta = (s, oldItems, newItems) => {
    const oldT = tallyStock(oldItems), newT = tallyStock(newItems);
    const clinicDelta = stockDeltaCharges(oldT.clinic, newT.clinic);
    const shopDelta = stockDeltaCharges(oldT.shop, newT.shop);
    let stock = s.stock || [], shopStock = s.shopStock || s.stock || [];
    if (clinicDelta.length) [stock] = deductStock(stock, clinicDelta);
    if (shopDelta.length) [shopStock] = deductStock(shopStock, shopDelta);
    return { stock, shopStock, changed: clinicDelta.length + shopDelta.length };
  };

  const finishCase = (updatedPet, queueItem, status, payMethod, paidTotal, billEdits) => {
    // บันทึกใหม่ถูกใส่ไว้หน้าสุดของ visits (ล่าสุดบนสุด)
    const visit = updatedPet.visits[0];
    if (!visit) return;

    // เคสที่ชำระและปิดแล้ว + กดบันทึกอีกครั้ง = "แก้ไขเคสที่ชำระแล้ว"
    // → อัปเดตใบเสร็จ "ใบเดิม" (เลขที่เดิม) + ปรับสต็อกตามส่วนต่าง
    //   ไม่ออกใบใหม่/ไม่ตัดสต็อกซ้ำ เพื่อกันรายได้นับซ้ำ (เจตนาเดิมของตัวกันกดซ้ำ)
    const prevReceipt = (queueItem && queueItem.status === 'done' && status === 'paid')
      ? (receipts || []).find((r) => (r.type || 'opd') === 'opd' && r.hn === updatedPet.hn && String(r.q || '') === String(queueItem.q || ''))
      : null;
    const isRepay = !!prevReceipt;

    // charge = [ชื่อ, จำนวน, ราคา, stockId?, origin?] — stockId ตัดสต็อก, origin='shop' = สินค้าเพ็ทช้อป (ตัดคลังเพ็ทช้อป)
    const charges = (visit.items || []).map((c) =>
      Array.isArray(c) ? [c[0] || '', Number(c[1]) || 1, Number(c[2]) || 0, c[3] || null, c[4] || null]
        : [String(c.name || ''), Number(c.qty) || 1, Number(c.price) || 0, c.stockId || null, c.origin || null]
    );
    // เก็บ stockId/origin ในใบเสร็จด้วย (5-tuple) เพื่อให้แก้ใบเสร็จแล้วตัด/คืนสต็อกได้ — ส่วนแสดงผลใช้แค่ [0..2]
    const receiptItems = charges.map((c) => [c[0], c[1], c[2], c[3] || null, c[4] || null]);
    // ยอดสินค้าเพ็ทช้อปในบิลนี้ (ไม่คิด VAT) — เก็บไว้ให้หน้าภาษีหักออกจากฐาน VAT
    const noVatAmt = charges.filter((c) => c[4] === 'shop').reduce((s, c) => s + (Number(c[1]) || 1) * (Number(c[2]) || 0), 0);
    const computedTotal = charges.reduce((s, c) => s + (Number(c[1]) || 1) * (Number(c[2]) || 0), 0);
    // ยอดจริงที่เก็บเงิน (รวม VAT แล้วถ้าเลือกบวก VAT) — ถ้าไม่ได้ส่งมาใช้ยอดรวมรายการตามเดิม
    const total = (paidTotal != null) ? paidTotal : computedTotal;
    // ผูกบันทึกกับเลขคิว (q): ถ้าคิวนี้เคยบันทึกประวัติไปแล้ว (เช่น เคยส่งแคชเชียร์/กดย้อนกลับ)
    // ให้แทนที่บันทึกเดิม ไม่เพิ่มซ้ำ
    const encId = queueItem?.q;
    // ปิดเคสที่ไม่มีค่าใช้จ่าย = ไม่ออกใบเสร็จ (ไม่งั้นได้ใบเปล่ายอด ฿0 ค้างระบบ + กินเลขที่ฟรีๆ)
    const noCharge = charges.length === 0;
    // เลขใบเสร็จดึงครั้งเดียว (เหมือน payFromBoard) แล้วค่อย apply กับ state ล่าสุดใน setState
    // แก้ไขเคสที่ชำระแล้ว (isRepay) = ใช้เลขใบเดิม ไม่กินเลขใหม่
    const receipt = (status === 'paid' && !isRepay && !noCharge) ? nextReceiptNo() : null;
    // จำนวนรายการที่ตัดสต็อก — ใช้แสดง toast เท่านั้น
    const deducted = status !== 'paid' ? 0
      : isRepay
        ? (() => { const o = tallyStock(prevReceipt.items || []), n = tallyStock(receiptItems);
                   return stockDeltaCharges(o.clinic, n.clinic).length + stockDeltaCharges(o.shop, n.shop).length; })()
        : charges.filter((c) => c[3]).length;

    // อัปเดตทุกอย่างจาก state ล่าสุด (s) ไม่ใช่ closure — กันข้อมูลอีกเครื่องที่ sync เข้ามาหาย/เลขใบเสร็จซ้ำ
    setState((s) => {
      // ประวัติเดิมต้องเอาจาก state ล่าสุด (s) ไม่ใช่ snapshot ตอนเปิดเคส
      // ไม่งั้น visit ที่ถูกบันทึกระหว่างเปิดเคสอยู่ (เคสอื่นของสัตว์ตัวเดียวกัน / อีกเครื่อง) จะถูกทับหาย
      const curPet = (s.pets || []).find((p) => p.hn === updatedPet.hn);
      const baseVisits = curPet ? (curPet.visits || []) : (updatedPet.visits || []).slice(1);
      const prevVisits = encId ? baseVisits.filter((v) => (v.q || '') !== encId) : baseVisits;
      const mergedVisits = [updatedPet.visits[0], ...prevVisits];
      const newPets = (s.pets || []).map((p) => p.hn === updatedPet.hn ? { ...updatedPet, visits: mergedVisits } : p);
      let newQueue = s.queue || [];
      let newReceipts = s.receipts || [];
      let newStock = s.stock || [];
      let newShopStock = s.shopStock || s.stock || [];
      let con = { receiptSeq: s.receiptSeq || {}, receiptVoids: s.receiptVoids || {} };
      if (status === 'paid' && isRepay) {
        // ── แก้ไขเคสที่ชำระแล้ว: อัปเดตใบเดิม + ปรับสต็อกตามส่วนต่าง (ไม่ออกใบใหม่/ไม่ตัดซ้ำ) ──
        const cur = newReceipts.find((r) => r.no === prevReceipt.no) || prevReceipt;
        const d = applyItemDelta(s, cur.items || [], receiptItems);
        newStock = d.stock; newShopStock = d.shopStock;
        if (noCharge) {
          // ลบรายการออกหมด = ไม่มีค่าใช้จ่ายแล้ว → ยกเลิกใบเดิม คืนเลขเข้า pool (ไม่ทิ้งใบ ฿0 ไว้)
          newReceipts = newReceipts.filter((r) => r.no !== prevReceipt.no);
          const parts = String(prevReceipt.no).split('-');
          const yr = parseInt(parts[1], 10) || new Date().getFullYear();
          const sq = parseInt(parts[2], 10) || 0;
          con = { receiptSeq: s.receiptSeq || {}, receiptVoids: { ...(s.receiptVoids || {}), [yr]: [...new Set([...(((s.receiptVoids || {})[yr]) || []), sq])] } };
        } else {
          // อัปเดตใบเดิม — แต่ถ้าใบเดิมหลุดหายจาก state ล่าสุด (โดน merge หลายเครื่อง/ยกเลิกไปแล้ว)
          // ห้าม map เฉยๆ เพราะจะกลายเป็น no-op → คิวเป็น "ชำระแล้ว" แต่ไม่มีใบเสร็จ (ต้นเหตุยอด 3 หน้าไม่ตรง)
          // → ถ้าไม่เจอ ให้ออกใบใหม่ด้วยเลขเดิม (เคสนี้จ่ายเงินแล้ว ต้องมีใบเสร็จเสมอ)
          const exists = newReceipts.some((r) => r.no === prevReceipt.no);
          const built = applyBillEdits({ no: prevReceipt.no, date: prevReceipt.date || todayISO(), type: 'opd', svcType: queueItem?.type || prevReceipt.svcType || null, petName: updatedPet.name, ownerName: (prevReceipt.ownerName && prevReceipt.ownerName !== '-') ? prevReceipt.ownerName : updatedPet.owner.name, hn: updatedPet.hn, q: queueItem?.q || '', items: receiptItems, method: payMethod || prevReceipt.method || 'เงินสด', total, noVat: noVatAmt }, billEdits);
          newReceipts = exists
            ? newReceipts.map((r) => r.no === prevReceipt.no ? { ...r, ...built } : r)
            : [...newReceipts, built];
          // ออกใบใหม่ด้วยเลขเดิม → เลขนี้ต้องไม่ค้างใน pool (ไม่งั้นเครื่องอื่นหยิบไปซ้ำ/merge ตัดทิ้ง)
          if (!exists) {
            const { year: ry, seq: rs } = _parseNo(prevReceipt.no);
            const cur = (s.receiptVoids || {})[ry] || [];
            if (cur.includes(rs)) con = { receiptSeq: s.receiptSeq || {}, receiptVoids: { ...(s.receiptVoids || {}), [ry]: cur.filter((n) => n !== rs) } };
          }
        }
        newQueue = queueItem?.q ? newQueue.map((x) => x.q === queueItem.q ? { ..._noDraft(x), paid: noCharge ? 0 : total } : x) : newQueue;
      } else if (status === 'paid' && noCharge) {
        // ── ปิดเคสแบบไม่มีค่าใช้จ่าย: เข้า "เสร็จแล้ว" ตามปกติ แต่ไม่ออกใบเสร็จ ──
        newQueue = queueItem?.q ? newQueue.map((x) => x.q === queueItem.q ? { ..._noDraft(x), status: 'done', paid: 0, doneDate: todayISO() } : x) : newQueue;
      } else if (status === 'paid') {
        con = consumeReceipt(receipt, s);
        newReceipts = [...newReceipts, applyBillEdits({ uid: _finUid(queueItem), no: receipt.no, date: todayISO(), type: 'opd', svcType: queueItem?.type || null, petName: updatedPet.name, ownerName: updatedPet.owner.name, hn: updatedPet.hn, q: queueItem?.q || '', items: receiptItems, method: payMethod || 'เงินสด', total, noVat: noVatAmt }, billEdits)];
        newQueue = queueItem?.q ? newQueue.map((x) => x.q === queueItem.q ? { ..._noDraft(x), status: 'done', paid: total, doneDate: todayISO() } : x) : newQueue;
        // ตัดสต็อก: รายการเพ็ทช้อป (origin='shop') ตัดจากคลังเพ็ทช้อป, ที่เหลือตัดจากคลังคลินิก
        [newStock] = deductStock(newStock, charges.filter((c) => c[3] && c[4] !== 'shop').map((c) => ({ stockId: c[3], qty: c[1] })));
        [newShopStock] = deductStock(newShopStock, charges.filter((c) => c[3] && c[4] === 'shop').map((c) => ({ stockId: c[3], qty: c[1] })));
      } else if (status === 'cashier') {
        newQueue = queueItem?.q ? newQueue.map((x) => x.q === queueItem.q ? { ..._noDraft(x), status: 'cashier', charges } : x) : newQueue;
      }
      return { ...s, pets: newPets, queue: newQueue, receipts: newReceipts, receiptSeq: con.receiptSeq, receiptVoids: con.receiptVoids, stock: newStock, shopStock: newShopStock,
        appointments: visit.date === todayISO() ? markApptArrived(s.appointments, updatedPet.hn) : s.appointments };
    });
    setPage('dashboard');
    setCaseCtx(null);
    pushToast(status !== 'paid' ? 'บันทึกเรียบร้อย'
      : isRepay
        ? (noCharge
            ? `ไม่มีค่าใช้จ่ายแล้ว — ยกเลิกใบเสร็จ ${prevReceipt.no}` + (deducted > 0 ? ` · คืนสต็อก ${deducted} รายการ` : '')
            : `อัปเดตใบเสร็จ ${prevReceipt.no} — ${fmtB(total)}` + (deducted > 0 ? ` · ปรับสต็อก ${deducted} รายการ` : ''))
        : noCharge
          ? 'ปิดเคสแล้ว — ไม่มีค่าใช้จ่าย (ไม่ออกใบเสร็จ)'
          : `รับชำระ ${fmtB(total)} แล้ว` + (deducted > 0 ? ` · ตัดสต็อก ${deducted} รายการ` : ''));
    if (status === 'paid' && !noCharge) celebrate({ big: total >= 3000 });
  };

  const payFromBoard = (method, total, billEdits) => {
    const liveQ = (stateRef.current.queue || []).find((x) => (payFor.uid ? x.uid === payFor.uid : x.q === payFor.q));
    if (!liveQ || liveQ.status !== 'cashier') {
      pushToast(`⚠️ ${payFor.petName} ถูก${liveQ && liveQ.status === 'done' ? 'เก็บเงินไปแล้ว' : 'ย้ายออกจากรอชำระ'}จากอีกเครื่อง — ไม่ได้ออกใบเสร็จซ้ำ`);
      setPayFor(null); return;
    }
    const petObj = pets.find((p) => p.hn === payFor.hn) || { owner: {} };
    const charges = (payFor.charges || []).map((c) =>
      Array.isArray(c) ? [c[0] || '', Number(c[1]) || 1, Number(c[2]) || 0, c[3] || null, c[4] || null]
        : [String(c.name || ''), Number(c.qty) || 1, Number(c.price) || 0, c.stockId || null, c.origin || null]
    );
    // ไม่มีรายการ = ไม่ออกใบเสร็จ (กันใบเปล่ายอด ฿0 เหมือนเส้นทางปิดเคสในหน้าตรวจ)
    const noCharge = charges.length === 0;
    const receipt = noCharge ? null : nextReceiptNo();
    const no = receipt ? receipt.no : null;
    const clinicCharges = charges.filter((c) => c[3] && c[4] !== 'shop').map((c) => ({ stockId: c[3], qty: c[1] }));
    const shopCharges = charges.filter((c) => c[3] && c[4] === 'shop').map((c) => ({ stockId: c[3], qty: c[1] }));
    // นับจำนวนรายการที่ตัดสต็อก — ใช้แสดง toast เท่านั้น (คำนวณก่อน setState เพราะ updater รันตอน render)
    const deducted = charges.filter((c) => c[3]).length;
    setState((s) => {
      const con = receipt ? consumeReceipt(receipt, s) : { receiptSeq: s.receiptSeq || {}, receiptVoids: s.receiptVoids || {} };
      // ตัดสต็อกจาก state ล่าสุด (s) ไม่ใช่ closure — กันข้อมูลอีกเครื่องที่ sync เข้ามาหาย
      const [newStock] = deductStock(s.stock || [], clinicCharges);
      const [newShopStock] = deductStock(s.shopStock || s.stock || [], shopCharges);
      return {
        ...s,
        stock: newStock,
        shopStock: newShopStock,
        queue: s.queue.map((x) => x.q === payFor.q ? { ..._noDraft(x), status: 'done', paid: noCharge ? 0 : total, doneDate: todayISO() } : x),
        receipts: noCharge ? (s.receipts || []) : [...(s.receipts || []), applyBillEdits({
          uid: _finUid(payFor), no, date: todayISO(), type: 'opd',
          petName: payFor.petName, ownerName: petObj.owner?.name || '-',
          hn: payFor.hn, q: payFor.q,
          items: charges.map((c) => [c[0], c[1], c[2], c[3] || null, c[4] || null]),
          method, total,
          noVat: charges.filter((c) => c[4] === 'shop').reduce((s, c) => s + (Number(c[1]) || 1) * (Number(c[2]) || 0), 0)
        }, billEdits)],
        receiptSeq: con.receiptSeq,
        receiptVoids: con.receiptVoids,
      };
    });
    pushToast(noCharge
      ? `ปิดเคสแล้ว — ไม่มีค่าใช้จ่าย (ไม่ออกใบเสร็จ) — ${payFor.petName}`
      : `รับชำระ ${fmtB(total)} (${method}) — ${payFor.petName}` + (deducted > 0 ? ` · ตัดสต็อก ${deducted} รายการ` : ''));
    if (!noCharge) celebrate({ big: total >= 3000 });
    setPayFor(null);
  };

  const shopCheckout = (cart, method, total, billEdits) => {
    const charges = cart.map((c) => ({ stockId: c.id, qty: c.qty }));
    const [, deducted] = deductStock(shopStock, charges);   // นับไว้แสดงข้อความ
    const receipt = nextReceiptNo();
    const { no } = receipt;
    setState((s) => {
      const con = consumeReceipt(receipt, s);
      return {
        ...s, shopStock: deductStock(s.shopStock || s.stock || [], charges)[0],   // จาก state ล่าสุด กันทับของที่เพิ่งซิงก์เข้ามา
        receipts: [...(s.receipts || []), applyBillEdits({
          uid: receipt.uid, no, date: todayISO(), type: 'shop',
          petName: '-', ownerName: '-', items: cart.map((c) => [c.name, c.qty, c.price, c.id || null, 'shop']),
          method, total
        }, billEdits)],
        receiptSeq: con.receiptSeq,
        receiptVoids: con.receiptVoids,
      };
    });
    pushToast(`ขายสินค้า ${fmtB(total)} (${method}) · ตัดสต็อก ${deducted} รายการ`);
    celebrate({ big: total >= 3000 });
  };

  const adjustStock = (id, d) =>
  setState((s) => ({ ...s, stock: s.stock.map((x) => x.id === id ? { ...x, qty: Math.max(0, x.qty + d) } : x) }));
  const deleteStockItem = (id) => {
    const name = stock.find((x) => x.id === id)?.name || '';
    setState((s) => ({ ...s, stock: s.stock.filter((x) => x.id !== id) }));
    pushToast(`ลบ "${name}" ออกจากสต็อกแล้ว`);
  };
  const clearStock = () => {
    setState((s) => ({ ...s, stock: [] }));
    pushToast('ล้างสต็อกทั้งหมดแล้ว');
  };
  const addStockItem = (item) => {
    setState((s) => ({ ...s, stock: [...s.stock, { ...item, id: 'st' + Date.now(), emoji: { 'ยา': '💊', 'เวชภัณฑ์': '🩹', 'อาหาร': '🥫', 'ของใช้': '🧸' }[item.cat] || '📦' }] }));
    pushToast(`เพิ่ม "${item.name}" เข้าสต็อกแล้ว`);
  };
  // ฟอร์มแก้สินค้าเปิดค้างอยู่ แล้วมีคนขายไประหว่างนั้น → จำนวน = ของล่าสุด + ส่วนที่แก้ในฟอร์ม · ช่องที่ไม่ได้แก้ไม่ทับ
  const itemPatch = (x, patch, orig) => {
    if (!orig) return patch;
    const out = {}; Object.keys(patch).forEach((k) => { if (!_same(patch[k], orig[k])) out[k] = patch[k]; });
    if ('qty' in out) out.qty = Math.max(0, (Number(x.qty) || 0) + (Number(patch.qty) || 0) - (Number(orig.qty) || 0));
    return out;
  };
  const updateStockItem = (id, patch, orig) => {
    const CAT_EMOJIS = { 'ยา': '💊', 'เวชภัณฑ์': '🩹', 'อาหาร': '🥫', 'ของใช้': '🧸' };
    setState((s) => ({ ...s, stock: s.stock.map((x) => x.id === id ? { ...x, ...itemPatch(x, patch, orig), emoji: CAT_EMOJIS[patch.cat] || x.emoji || '📦' } : x) }));
    pushToast(`อัปเดต "${patch.name}" แล้ว`);
  };
  // รวมไฟล์ import เข้าคลังเดิม: ชื่อซ้ำ → จำนวนบวกเพิ่ม, ต้นทุนเอาสูงสุด, ราคาขายคงเดิม · ชื่อใหม่ → เพิ่มรายการ
  const mergeImport = (existing, incoming, idPrefix) => {
    const EMO = { 'ยา': '💊', 'เวชภัณฑ์': '🩹', 'อาหาร': '🥫', 'ของใช้': '🧸' };
    const result = (existing || []).map((x) => ({ ...x }));
    const byName = new Map();
    result.forEach((x) => byName.set(String(x.name || '').trim(), x));
    let added = 0, merged = 0;
    (incoming || []).forEach((inc) => {
      const key = String(inc.name || '').trim();
      const cur = key && byName.get(key);
      if (cur) {
        cur.qty = (Number(cur.qty) || 0) + (Number(inc.qty) || 0);          // บวกจำนวน
        cur.cost = Math.max(Number(cur.cost) || 0, Number(inc.cost) || 0);  // ต้นทุนสูงสุด
        if ((cur.min == null || cur.min === '') && inc.min != null) cur.min = inc.min;
        // ราคาขาย (price) คงเดิม — ไม่แตะ
        merged++;
      } else {
        const ni = { ...inc, id: idPrefix + Date.now() + Math.random().toString(36).slice(2), emoji: inc.emoji || EMO[inc.cat] || '📦' };
        result.push(ni); if (key) byName.set(key, ni); added++;
      }
    });
    return { result, added, merged };
  };
  const importStockItems = (items) => {
    const res = mergeImport(stock, items, 'st');   // นับไว้แสดงข้อความ (updater ยังไม่รันตรงนี้ อ่านผลจากในนั้นไม่ได้)
    setState((s) => ({ ...s, stock: mergeImport(s.stock, items, 'st').result }));
    pushToast(`นำเข้าสต็อกคลินิก — เพิ่มใหม่ ${res.added}` + (res.merged ? ` · รวมของเดิม ${res.merged} (บวกจำนวน/ต้นทุนสูงสุด)` : '') + ' รายการ');
  };
  /* ── เพ็ทช้อป: คลังแยกของตัวเอง (shopStock) ── */
  const addShopItem = (item) => {
    const EMO = { 'ยา': '💊', 'เวชภัณฑ์': '🩹', 'อาหาร': '🥫', 'ของใช้': '🧸' };
    setState((s) => ({ ...s, shopStock: [...(s.shopStock || s.stock || []), { ...item, id: 'sh' + Date.now(), emoji: EMO[item.cat] || '📦' }] }));
    pushToast(`เพิ่ม "${item.name}" เข้าเพ็ทช้อปแล้ว`);
  };
  const updateShopItem = (id, patch, orig) => {
    const EMO = { 'ยา': '💊', 'เวชภัณฑ์': '🩹', 'อาหาร': '🥫', 'ของใช้': '🧸' };
    setState((s) => ({ ...s, shopStock: (s.shopStock || s.stock || []).map((x) => x.id === id ? { ...x, ...itemPatch(x, patch, orig), emoji: EMO[patch.cat] || x.emoji || '📦' } : x) }));
    pushToast(`อัปเดต "${patch.name}" แล้ว`);
  };
  const deleteShopItem = (id) => {
    const name = (shopStock.find((x) => x.id === id) || {}).name || '';
    setState((s) => ({ ...s, shopStock: (s.shopStock || s.stock || []).filter((x) => x.id !== id) }));
    pushToast(`ลบ "${name}" ออกจากเพ็ทช้อปแล้ว`);
  };
  const adjustShop = (id, d) =>
  setState((s) => ({ ...s, shopStock: (s.shopStock || s.stock || []).map((x) => x.id === id ? { ...x, qty: Math.max(0, x.qty + d) } : x) }));
  const clearShop = () => { setState((s) => ({ ...s, shopStock: [] })); pushToast('ล้างสินค้าเพ็ทช้อปทั้งหมดแล้ว'); };
  const importShopItems = (items) => {
    const res = mergeImport(shopStock, items, 'sh');
    setState((s) => ({ ...s, shopStock: mergeImport(s.shopStock || s.stock || [], items, 'sh').result }));
    pushToast(`นำเข้าเพ็ทช้อป — เพิ่มใหม่ ${res.added}` + (res.merged ? ` · รวมของเดิม ${res.merged} (บวกจำนวน/ต้นทุนสูงสุด)` : '') + ' รายการ');
  };

  /* ── เฝ้าระวังใบเสร็จหาย: เคสชำระแล้วแต่ไม่มีใบเสร็จ (14 วันล่าสุด) → แถบเตือน + ออกใบคืน ── */
  const orphanCases = useMemo(() => findOrphanCases(queue, receipts, pets, todayISO()), [queue, receipts, pets]);
  const [showOrphans, setShowOrphans] = useState(false);
  const [orphanHideSig, setOrphanHideSig] = useState('');
  const orphanSig = orphanCases.map((o) => o.q).join(',');
  // ออกใบเสร็จคืนจากรายการในประวัติรักษา (ยอดต้องตรงกับที่เก็บเงิน) · ไม่ตัดสต็อก (ตัดไปแล้วตอนเก็บเงิน)
  // เลขใบเสร็จใช้เลขใน pool ก่อน (เลขเรียงครบ ไม่เว้น) แล้วค่อยรันต่อ · วันที่ = วันที่เก็บเงินจริง · วิธีชำระ = เงินสด (แก้ได้ในหน้าสรุปรายรับ)
  const restoreOrphans = (qs) => {
    const want = new Set(qs);
    const n = orphanCases.filter((o) => o.match && want.has(o.q)).length;
    if (!n) return;
    setState((s) => {
      const list = findOrphanCases(s.queue, s.receipts, s.pets, todayISO()).filter((o) => o.match && want.has(o.q));
      if (!list.length) return s;
      const year = new Date().getFullYear();
      const used = new Set((s.receipts || []).map((r) => r.no));
      const pool = ((s.receiptVoids || {})[year] || []).map(Number).sort((a, b) => a - b);
      let seq = Number((s.receiptSeq || {})[year] || 0);
      const add = list.map((o) => {
        let num = null;
        while (pool.length && num == null) { const c = pool.shift(); if (!used.has(_fmtNo(year, c))) num = c; }
        if (num == null) { do { seq += 1; } while (used.has(_fmtNo(year, seq))); num = seq; }
        const no = _fmtNo(year, num); used.add(no);
        return { uid: _finUid((s.queue || []).find((x) => x.q === o.q) || o), no, date: o.date, type: 'opd', svcType: o.svcType, petName: o.petName, ownerName: o.ownerName, hn: o.hn, q: o.q,
          items: o.items, method: 'เงินสด', total: o.paid, noVat: o.items.filter((c) => c[4] === 'shop').reduce((t, c) => t + c[1] * c[2], 0), restoredAt: todayISO() };
      });
      return { ...s, receipts: [...(s.receipts || []), ...add], receiptSeq: { ...(s.receiptSeq || {}), [year]: seq }, receiptVoids: { ...(s.receiptVoids || {}), [year]: pool } };
    });
    pushToast(`ออกใบเสร็จคืน ${n} ใบแล้ว — ใส่เป็นเงินสด (ถ้าลูกค้าโอน แก้ได้ในหน้าสรุปรายรับ)`);
  };

  /* ── สำรอง / กู้ข้อมูลทั้งระบบ (JSON — ครบทุกอย่าง: สัตว์/ประวัติ/ใบเสร็จ/สต็อก/นัด) ── */
  const exportAllData = () => {
    try {
      const json = JSON.stringify(state, null, 2);
      const blob = new Blob([json], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url; a.download = `OPD-วังน้อย-สำรองข้อมูล-${todayISO()}.json`;
      document.body.appendChild(a); a.click(); a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
      try { localStorage.setItem(BACKUP_AT_KEY, todayISO()); setBackupAt(todayISO()); } catch (e) {}  // จำวันที่สำรองล่าสุด (เครื่องนี้)
      pushToast('ส่งออกข้อมูลทั้งหมดแล้ว (.json) — เก็บไฟล์นี้ไว้สำรอง');
    } catch (e) { pushToast('ส่งออกไม่สำเร็จ: ' + e.message); }
  };
  // เขียนทับข้อมูลทั้งระบบด้วยไฟล์ที่กู้ (ยืนยันใน BackupModal แล้ว) — auto-save จะ sync ขึ้นคลาวด์เอง
  const applyImport = (data) => {
    _allowReceiptDrop = true; _importAt = Date.now();   // ตั้งใจเขียนทับทั้งระบบ → ใบเสร็จที่ไม่มีในไฟล์สำรองหายได้ (ปิดตัวกันจนกว่าจะเซฟสำเร็จ)
    setState(data);
    try { localStorage.setItem(LS_KEY, JSON.stringify(data)); } catch (e) {}
    setShowBackup(false); setCaseCtx(null); setPayFor(null); setPage('dashboard');
    pushToast('กู้ข้อมูลสำเร็จ — โหลดข้อมูลจากไฟล์เรียบร้อย');
  };

  /* ── nav ── */
  const NAV = [
  { id: 'dashboard', label: 'หน้า OPD / คิวตรวจ', icon: 'home' },
  { id: 'history', label: 'ประวัติรายวัน', icon: 'calendar' },
  { id: 'appointments', label: 'นัดหมาย', icon: 'clock' },
  { id: 'shop', label: 'เพ็ทช้อป', icon: 'cart' },
  { id: 'stock', label: 'สต็อกสินค้า', icon: 'box' },
  { id: 'reports', label: 'สรุปรายรับ', icon: 'chart' },
  { id: 'tax', label: 'เอกสารภาษี', icon: 'doc' }];

  const titles = { dashboard: 'หน้า OPD — คิววันนี้', case: 'บันทึกตรวจรักษา', shop: 'เพ็ทช้อป (POS)', stock: 'สต็อกสินค้า', reports: 'สรุปรายรับ & วิเคราะห์', appointments: 'นัดหมาย', history: 'ประวัติรายวัน', tax: 'เอกสารภาษี' };
  // เลข HN/คิวอาจถูกเลื่อนระหว่างเปิดเคสอยู่ (ชนกับอีกเครื่อง) → ตามด้วย uid ไม่ใช่เลข ไม่งั้นหน้าเคสสลับเป็นตัวอื่น
  const caseQItem = caseCtx
    ? (caseCtx.admItem
        ? { ...(admitted.find((a) => a.id === caseCtx.admItem.id) || { ...caseCtx.admItem, _gone: true }), status: 'admitted' }
        : caseCtx.quid ? queue.find((x) => x.uid === caseCtx.quid) : (caseCtx.q ? queue.find((x) => x.q === caseCtx.q) : null))
    : null;
  const caseHn = caseCtx ? ((caseQItem && caseQItem.hn) || caseCtx.hn) : null;
  const casePet = caseCtx ? ((!caseQItem && caseCtx.puid && pets.find((p) => p.uid === caseCtx.puid)) || pets.find((p) => p.hn === caseHn)) : null;
  const lowCount = stock.filter((s) => s.qty <= s.min).length;

  return (
    <div className="app-shell">
      {newBuild ? (
        <div className="no-print" style={{ position: 'fixed', top: 0, left: 0, right: 0, zIndex: 9999, background: 'var(--navy)', color: '#fff', padding: '8px 14px', display: 'flex', gap: 10, alignItems: 'center', justifyContent: 'center', flexWrap: 'wrap', fontSize: 14 }}>
          <span>🔄 มีเวอร์ชันใหม่ของระบบ — กรุณารีเฟรชเพื่อให้ข้อมูลตรงกันทุกเครื่อง</span>
          <button className="btn btn-sm" style={{ background: '#fff', color: 'var(--navy)' }} onClick={reloadWhenSaved}>รีเฟรชตอนนี้</button>
        </div>
      ) : null}
      {/* backdrop */}
      <div className={'nav-backdrop' + (navOpen ? ' nav-open' : '')} onClick={() => setNavOpen(false)} />

      <nav className={'side-nav no-print' + (navOpen ? ' nav-open' : '')}>
        <div className="side-brand">
          <img src={window.LOGO_SRC} alt="โลโก้วังน้อยสัตวแพทย์" />
          <div className="nav-label">
            <div className="brand-name">วังน้อยสัตวแพทย์</div>
            <div className="brand-sub">OPD SYSTEM</div>
          </div>
        </div>
        {NAV.filter((n) => n.id !== 'reports' || isOwner).map((n) =>
        <button key={n.id}
        className={'nav-item' + (page === n.id || n.id === 'dashboard' && page === 'case' ? ' active' : '')}
        onClick={() => {setPage(n.id);setCaseCtx(null);setNavOpen(false);}}>
            <Icon name={n.icon} size={19} />
            <span className="nav-label">{n.label}</span>
            {n.id === 'stock' && lowCount > 0 ? <span className="chip chip-butter nav-label" style={{ marginLeft: 'auto', fontSize: 11 }}>{lowCount}</span> : null}
            {n.id === 'appointments' ? (() => {const cnt = appointments.filter((a) => a.date === todayISO() && a.status === 'scheduled').length;return cnt > 0 ? <span className="chip chip-blush nav-label" style={{ marginLeft: 'auto', fontSize: 11 }}>{cnt}</span> : null;})() : null}
          </button>
        )}
        <div className="nav-spacer"></div>
        {/* โหมดเจ้าของ — ปุ่มเล็กๆ ท้ายเมนู (ไม่ตั้ง PIN = ทุกคนเห็นทุกอย่างเหมือนเดิม) */}
        <button className="nav-item" onClick={() => { setShowOwnerLock(true); setNavOpen(false); }}
          title={!ownerPinHash ? 'ตั้ง PIN เจ้าของ เพื่อซ่อนสรุปรายรับจากพนักงาน' : isOwner ? 'โหมดเจ้าของ (กดเพื่อล็อก)' : 'ปลดล็อกโหมดเจ้าของ'}
          style={{ opacity: isOwner && ownerPinHash ? 1 : .55, fontSize: 13 }}>
          <span style={{ width: 19, textAlign: 'center', fontSize: 15 }}>{!ownerPinHash ? '🔓' : isOwner ? '👑' : '🔒'}</span>
          <span className="nav-label">{!ownerPinHash ? 'ตั้ง PIN เจ้าของ' : isOwner ? 'โหมดเจ้าของ · ล็อก' : 'เจ้าของ'}</span>
        </button>
        <div className="nav-foot">ระบบ OPD วังน้อยสัตวแพทย์<br />ข้อมูลบันทึกในเครื่องนี้</div>
      </nav>

      <div className="main-col">
        <header className="top-bar no-print">
          <button className={'hamburger-btn' + (navOpen ? ' open' : '')}
          onClick={() => setNavOpen((v) => !v)} aria-label="เมนู">
            <span></span><span></span><span></span>
          </button>
          <span className="page-title" style={{ fontSize: "21px" }}>{titles[page]}</span>
          <span className="date-chip" style={{ fontSize: "15px" }}>{todayTH()}</span>
          <div style={{ flex: 1 }}></div>
          {(() => {
            // เตือนสำรองข้อมูล: เกิน 7 วัน = ส้ม · เกิน 14 วัน = แดง (กันลืมสำรองลงคอม)
            const dz = daysSince(backupAt);
            const stale = dz == null || dz >= 7;
            const urgent = dz == null ? false : dz >= 14;
            const col = urgent ? 'var(--blush-deep)' : stale ? '#A05A00' : 'var(--navy)';
            const label = dz == null ? 'ยังไม่เคยสำรอง' : dz === 0 ? 'สำรองแล้ววันนี้' : `สำรองล่าสุด ${dz} วันก่อน`;
            return (
              <button className="btn btn-sm no-print" onClick={() => setShowBackup(true)}
                style={{ color: col, borderColor: col, marginRight: 10, fontWeight: stale ? 800 : 600,
                  background: urgent ? 'var(--blush-soft)' : stale ? 'var(--butter-soft)' : undefined }}
                title={`สำรอง / กู้ข้อมูลทั้งระบบ — ${label}`}>
                {stale ? '⚠️' : '💾'} <span className="nav-label">สำรอง/กู้ข้อมูล</span>
                <span className="nav-label" style={{ fontSize: 11, opacity: .85, marginLeft: 5 }}>· {label}</span>
              </button>
            );
          })()}
          {(() => {
            // ทักทายตามเทศกาล (อัตโนมัติตามวันที่) — โผล่เฉพาะช่วงเทศกาล นอกนั้นซ่อน
            const fes = getFestival();
            if (!fes) return null;
            return (
              <span className="chip nav-label" title={`ช่วง${fes.label}`}
                style={{ marginRight: 10, fontWeight: 700, background: 'var(--butter-soft)', color: fes.accent, border: '1px solid var(--butter)' }}>
                {fes.emojis[0]} {fes.label}
              </span>
            );
          })()}
          {syncState === 'error' ? (
            <span className="chip chip-blush" style={{ fontWeight: 800 }} title="เน็ตหลุดหรือคลาวด์ไม่ตอบ — งานเก็บอยู่ในเครื่องนี้ ระบบกำลังลองบันทึกใหม่เอง อย่าเพิ่งปิดหน้า">⚠️ ยังไม่ขึ้นคลาวด์ · กำลังลองใหม่</span>
          ) : syncState === 'saving' ? (
            <span className="chip chip-butter nav-label">⏳ กำลังบันทึก…</span>
          ) : (
            <span className="chip chip-mint nav-label">
              <span style={{ width: 7, height: 7, borderRadius: 99, background: 'var(--mint-deep)', display: 'inline-block' }}></span>
              บันทึกแล้ว
            </span>
          )}
        </header>

        <main className="main-body" data-screen-label={titles[page]}>
          {page === 'dashboard' && orphanCases.length > 0 && orphanHideSig !== orphanSig ? (
            <div className="no-print" style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap', marginBottom: 12, padding: '10px 14px', borderRadius: 'var(--radius-sm)',
              background: 'var(--blush-soft, #FBDED9)', border: '1.5px solid var(--blush-deep)', color: 'var(--blush-deep)' }}>
              <b style={{ fontSize: 14 }}>⚠️ มี {orphanCases.length} เคสที่ชำระเงินแล้วแต่ไม่มีใบเสร็จ (รวม {fmtB(orphanCases.reduce((t, o) => t + o.paid, 0))})</b>
              <span style={{ fontSize: 12.5, color: 'var(--ink-soft)' }}>ยอดรายรับจะต่ำกว่าจริงจนกว่าจะออกใบคืน</span>
              <span style={{ flex: 1 }} />
              <button className="btn btn-sm btn-primary" style={{ background: 'var(--blush-deep)', borderColor: 'var(--blush-deep)' }} onClick={() => setShowOrphans(true)}>ตรวจ / ออกใบเสร็จคืน</button>
            </div>
          ) : null}
          {page === 'dashboard' ?
          <Dashboard pets={pets} queue={queue} appointments={appointments} admitted={admitted} receipts={receipts}
          loading={!booted && (pets || []).length === 0}
          onOpenCase={openCase} onOpenPet={openPet}
          onMove={moveQ} onPay={setPayFor} onWalkIn={walkIn}
          onUpdateAppointment={updateAppointment} onDischargeAdmitted={dischargeAdmitted} onUpdateAdmitted={updateAdmitted} onOpenAdmittedCase={openAdmittedCase} onCancelQueue={cancelQueue} onCancelAdmit={cancelAdmit} onChangeQueueType={changeQueueType}
          notePresets={notePresets} onSavePresets={saveNotePresets} pushToast={pushToast} ownerMode={isOwner} /> :
          null}
          {page === 'case' && casePet ?
          <CaseView key={caseCtx.v || 0} pet={casePet} queueItem={caseQItem} onReload={() => setCaseCtx((c) => c && { ...c, v: (c.v || 0) + 1 })}
          vets={vets} assistants={assistants} services={services} stock={stock} shopStock={shopStock} allPets={pets} appointments={appointments}
          queue={queue} onReassignVisitStaff={reassignVisitStaff}
          onBack={() => {setPage('dashboard');setCaseCtx(null);}}
          onFinish={finishCase} onAddVet={addVet} onDeleteVet={deleteVet} onAddAssistant={addAssistant} onDeleteAssistant={deleteAssistant}
          onAddAppointment={addAppointment} onUpdateAppointment={updateAppointment} onDeleteAppointment={deleteAppointment}
          onUpdateAdmitted={updateAdmitted} onDischargeAdmitted={dischargeAdmitted}
          onAddAdmitted={addAdmitted} onAddAdmitPayment={addAdmitPayment} onDeleteAdmitPayment={deleteAdmitPayment} pushToast={pushToast}
          onUpdatePet={updatePet} onUpdateOwnerFor={updateOwnerFor} onUpdateVisit={updateVisit} onAddService={addService} onDeleteService={deleteService} onUpdateService={updateService} onSaveDraft={saveDraft} onAutoDraft={autoSaveDraft} previewReceiptNo={nextReceiptNo().no}
          notePresets={notePresets} onSavePresets={saveNotePresets} chargeSets={chargeSets} onSaveChargeSets={saveChargeSets} chargePins={chargePins} onSaveChargePins={saveChargePins} /> :
          null}
          {page === 'appointments' ? <AppointmentsView appointments={appointments} pets={pets} onAdd={addAppointment} onUpdate={updateAppointment} onDelete={deleteAppointment} onOpenPet={openPet} pushToast={pushToast} notePresets={notePresets} onSavePresets={saveNotePresets} smsPresets={smsPresets} onSaveSmsPresets={saveSmsPresets} ownerMode={isOwner}
            staffStart={state.apptStaffStart || ''} onSaveStaffStart={(d) => { setState((st) => ({ ...st, apptStaffStart: d })); pushToast(`บันทึกวันที่เวชระเบียนเริ่มโทรนัด: ${d}`); }} /> : null}
          {page === 'shop' ? <PetShop stock={shopStock} onCheckout={shopCheckout} previewReceiptNo={nextReceiptNo().no} onDeleteItem={deleteShopItem} onAddItem={addShopItem} onImportStock={importShopItems} onUpdateItem={updateShopItem} /> : null}
          {page === 'stock' ? <StockView stock={stock} onAdjust={adjustStock} onAddItem={addStockItem} onImportStock={importStockItems} onDeleteItem={deleteStockItem} onClearAll={clearStock} onUpdateItem={updateStockItem} /> : null}
          {page === 'reports' ? <ReportsView pets={pets} queue={queue} stock={stock} shopStock={shopStock} services={services} receipts={receipts} appointments={appointments} vets={vets} assistants={assistants} commissionPct={commissionPct} onSaveCommissionPct={saveCommissionPct} onReassignStaff={reassignVisitStaff} chargePins={chargePins} onCancelReceipt={cancelReceipt} onUpdateReceipt={updateReceipt} onOpenPet={openPet} /> : null}
          {page === 'history' ? <HistoryView pets={pets} receipts={receipts} queue={queue} admitted={admitted} ownerMode={isOwner} onOpenPet={openPet} /> : null}
          {page === 'tax' ? <TaxView pets={pets} receipts={receipts} /> : null}
        </main>
      </div>

      {payFor ?
      <ReceiptModal
        defaultVatMode="included"
        items={(payFor.charges || [['ค่าบริการ', 1, 0]]).map((it) => Array.isArray(it) ? { name: it[0], qty: it[1], price: it[2] } : it)}
        petName={payFor.petName}
        ownerName={(pets.find((p) => p.hn === payFor.hn) || { owner: {} }).owner?.name}
        ownerPhone={(pets.find((p) => p.hn === payFor.hn) || { owner: {} }).owner?.phone}
        receiptNo={nextReceiptNo().no}
        onClose={() => setPayFor(null)}
        onConfirm={payFromBoard}
        confirmLabel="รับชำระเงิน" /> :

      null}

      {dupWalkIn ? (
        <Modal title="มีคิวเปิดค้างอยู่แล้ว" onClose={() => setDupWalkIn(null)} footer={<>
          <button className="btn" onClick={() => { const p = dupWalkIn.payload; setDupWalkIn(null); walkIn(p, true); }}>ออกคิวใหม่อีกใบ</button>
          <button className="btn btn-primary" onClick={() => { const o = dupWalkIn.open; setDupWalkIn(null); openPet(o.hn); }}>เปิดเคสเดิม {dupWalkIn.open.q}</button>
        </>}>
          <div style={{ fontSize: 14.5, lineHeight: 1.7 }}>
            <b>{dupWalkIn.open.petName}</b> อยู่ในคิว <b>{dupWalkIn.open.q}</b> ({{ wait: 'รอตรวจ', exam: 'กำลังตรวจ', cashier: 'รอชำระเงิน' }[dupWalkIn.open.status]} · {dupWalkIn.open.type} · {dupWalkIn.open.time})
            <div style={{ color: 'var(--ink-soft)', fontSize: 13.5 }}>ถ้าเป็นเคสเดียวกัน ให้เปิดเคสเดิมแล้วกดจบที่นั่น — ออกคิวใหม่แล้วคิวเดิมจะค้างอยู่</div>
          </div>
        </Modal>
      ) : null}
      {showOwnerLock ? (
        <OwnerLockModal pinHash={ownerPinHash} isOwner={isOwner} onUnlock={unlockOwner} onLock={lockOwner} onSetPin={setOwnerPin} onClose={() => setShowOwnerLock(false)} />
      ) : null}
      {showBackup ? (
        <BackupModal state={state} backupAt={backupAt} bkStatus={bkStatus} onClose={() => setShowBackup(false)} onExport={exportAllData} onImport={applyImport} />
      ) : null}
      {showOrphans ? (
        <OrphanReceiptsModal cases={orphanCases} onClose={() => setShowOrphans(false)}
          onRestore={(qs) => { restoreOrphans(qs); }}
          onOpenPet={(hn) => { setShowOrphans(false); openPet(hn); }}
          onHide={() => { setOrphanHideSig(orphanSig); setShowOrphans(false); }} />
      ) : null}

      {toastRack}
      <InstallPrompt />
      <ConfettiLayer />
      <FestivalFloat />
      <CalcFloat />
      <ThemeToggle />
    </div>);

}

// ── โหมดเจ้าของ (PIN) ──────────────────────────
// ล็อกแบบเบาๆ กันพนักงานเห็นสรุปรายรับ/ยอดเงินสด — ไม่ใช่ระบบความปลอดภัยเต็มรูปแบบ (ข้อมูลยังอยู่ในเครื่อง)
// เก็บเฉพาะค่า hash ของ PIN บนคลาวด์ (ownerPinHash) → ตั้งครั้งเดียวใช้ได้ทุกเครื่อง
const OWNER_UNLOCK_KEY = 'wnvet_owner_unlock';
async function hashOwnerPin(pin) {
  const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode('wnvet-owner:' + String(pin)));
  return Array.from(new Uint8Array(buf)).map((b) => b.toString(16).padStart(2, '0')).join('');
}
function OwnerLockModal({ pinHash, isOwner, onUnlock, onLock, onSetPin, onClose }) {
  const [mode, setMode] = useState(!pinHash ? 'set' : isOwner ? 'menu' : 'unlock');
  const [pin, setPin] = useState('');
  const [pin2, setPin2] = useState('');
  const [remember, setRemember] = useState(false);
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);
  const pinOk = /^\d{4,8}$/.test(pin);
  const pinInput = (val, set, ph, auto) => (
    <input className="input" type="password" inputMode="numeric" autoComplete="off" maxLength={8} autoFocus={auto}
      value={val} placeholder={ph} style={{ fontSize: 20, letterSpacing: 6, textAlign: 'center' }}
      onChange={(e) => { set(e.target.value.replace(/\D/g, '')); setErr(''); }}
      onKeyDown={(e) => { if (e.key === 'Enter') submit(); }} />
  );
  const submit = async () => {
    if (busy) return;
    if (mode === 'unlock') {
      if (!pin) return;
      setBusy(true);
      const h = await hashOwnerPin(pin);
      setBusy(false);
      if (h !== pinHash) { setErr('PIN ไม่ถูกต้อง'); setPin(''); return; }
      onUnlock(h, remember);
    } else if (mode === 'set') {
      if (!pinOk) { setErr('PIN ต้องเป็นตัวเลข 4–8 หลัก'); return; }
      if (pin !== pin2) { setErr('PIN สองช่องไม่ตรงกัน'); return; }
      setBusy(true);
      const h = await hashOwnerPin(pin);
      setBusy(false);
      onSetPin(h, remember);
    }
  };
  const title = mode === 'unlock' ? '🔒 ปลดล็อกโหมดเจ้าของ' : mode === 'set' ? (pinHash ? '🔑 เปลี่ยน PIN เจ้าของ' : '🔑 ตั้ง PIN เจ้าของ') : '👑 โหมดเจ้าของ';
  const rememberBox = (
    <label style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 13, color: 'var(--ink-soft)', cursor: 'pointer' }}>
      <input type="checkbox" checked={remember} onChange={(e) => setRemember(e.target.checked)} />
      จำเครื่องนี้ไว้ (ติ๊กเฉพาะเครื่องส่วนตัวของเจ้าของ)
    </label>
  );
  return (
    <Modal title={title} onClose={onClose}
      footer={mode === 'menu' ? <button className="btn" onClick={onClose}>ปิด</button> : <>
        <button className="btn" onClick={() => (mode === 'set' && pinHash ? setMode('menu') : onClose())}>ยกเลิก</button>
        <button className="btn btn-primary" disabled={busy || !pin || (mode === 'set' && !pin2)} onClick={submit}>{mode === 'unlock' ? 'ปลดล็อก' : 'บันทึก PIN'}</button>
      </>}>
      <div style={{ display: 'flex', flexDirection: 'column', gap: 12, minWidth: 280 }}>
        {mode === 'unlock' ? (<>
          <div style={{ fontSize: 13.5, color: 'var(--ink-soft)' }}>ใส่ PIN เพื่อดูสรุปรายรับและยอดเงินสด/โอน</div>
          {pinInput(pin, setPin, 'PIN', true)}
          {rememberBox}
        </>) : mode === 'set' ? (<>
          <div style={{ fontSize: 13.5, color: 'var(--ink-soft)', lineHeight: 1.6 }}>
            ตั้งแล้ว ทุกเครื่องจะ<b>ซ่อนเมนูสรุปรายรับ</b>และยอดเงินสด/โอน จนกว่าจะใส่ PIN<br />
            ใช้ตัวเลข 4–8 หลัก · <b>อย่าลืม PIN</b> (ลืมแล้วต้องให้ผู้ดูแลระบบล้างให้)
          </div>
          {pinInput(pin, setPin, 'PIN ใหม่', true)}
          {pinInput(pin2, setPin2, 'พิมพ์ PIN อีกครั้ง', false)}
          {rememberBox}
        </>) : (<>
          <div style={{ fontSize: 13.5, color: 'var(--ink-soft)' }}>ตอนนี้ปลดล็อกอยู่ — เห็นสรุปรายรับและยอดเงินสด/โอน</div>
          <button className="btn btn-primary" onClick={onLock}>🔒 ล็อกตอนนี้ (ให้พนักงานใช้ต่อ)</button>
          <button className="btn" onClick={() => { setMode('set'); setPin(''); setPin2(''); setErr(''); }}>🔑 เปลี่ยน PIN</button>
          <button className="btn" style={{ color: 'var(--blush-deep)' }}
            onClick={() => { if (window.confirm('ยกเลิก PIN? ทุกเครื่องจะเห็นสรุปรายรับเหมือนเดิม')) onSetPin('', false); }}>ยกเลิก PIN</button>
        </>)}
        {err ? <div style={{ color: 'var(--blush-deep)', fontSize: 13, fontWeight: 700 }}>{err}</div> : null}
      </div>
    </Modal>
  );
}

// ── เคสชำระแล้วแต่ไม่มีใบเสร็จ: ตรวจ + ออกใบคืน ──────────────────
function OrphanReceiptsModal({ cases, onClose, onRestore, onOpenPet, onHide }) {
  const ok = cases.filter((o) => o.match);
  const bad = cases.filter((o) => !o.match);
  return (
    <Modal title="⚠️ เคสที่ชำระเงินแล้วแต่ไม่มีใบเสร็จ" onClose={onClose} footer={<>
      {bad.length && !ok.length ? <button className="btn" onClick={onHide}>ซ่อนแถบเตือนไว้ก่อน</button> : null}
      <button className="btn" onClick={onClose}>ปิด</button>
      {ok.length ? <button className="btn btn-primary" onClick={() => { onRestore(ok.map((o) => o.q)); if (!bad.length) onClose(); }}>ออกใบเสร็จคืนทั้งหมด {ok.length} ใบ ({fmtB(ok.reduce((t, o) => t + o.paid, 0))})</button> : null}
    </>}>
      <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
        <div style={{ fontSize: 13, color: 'var(--ink-soft)', lineHeight: 1.55 }}>
          เคสเหล่านี้ขึ้นว่า "ชำระแล้ว" และตัดสต็อกไปแล้ว แต่ไม่มีใบเสร็จในระบบ (ยอดรายรับทุกหน้าจึงขาดไป) — ออกใบคืนจากรายการในประวัติรักษา
          <b> ไม่ตัดสต็อกซ้ำ</b> · ลงวันที่ตามวันที่เก็บเงินจริง · วิธีชำระใส่เป็น <b>เงินสด</b> (ถ้าลูกค้าโอน แก้ได้ในหน้าสรุปรายรับ)
        </div>
        {!cases.length ? <div style={{ padding: '14px', textAlign: 'center', fontWeight: 700, color: 'var(--mint-deep)', background: 'var(--mint-soft)', borderRadius: 'var(--radius-sm)' }}>✓ ทุกเคสมีใบเสร็จครบแล้ว</div> : null}
        <div style={{ border: cases.length ? '1px solid var(--line)' : 'none', borderRadius: 'var(--radius-sm)', maxHeight: 380, overflowY: 'auto' }}>
          {cases.map((o) => (
            <div key={o.q} style={{ display: 'flex', alignItems: 'center', gap: 10, padding: '8px 12px', borderBottom: '1px solid var(--line)', fontSize: 13.5, flexWrap: 'wrap' }}>
              <span style={{ color: 'var(--ink-faint)', minWidth: 86 }}>{dateTH(o.date)} · {o.q}</span>
              <b style={{ flex: 1, minWidth: 120 }}>{o.petName} <span style={{ fontWeight: 500, color: 'var(--ink-faint)' }}>· {o.ownerName}</span></b>
              <b style={{ color: 'var(--mint-deep)' }}>{fmtB(o.paid)}</b>
              {o.match ? (
                <>
                  <span className="chip chip-mint" style={{ fontSize: 11 }}>✓ รายการ {o.items.length} อย่าง ยอดตรง</span>
                  <button className="btn btn-sm" onClick={() => onRestore([o.q])}>ออกใบคืน</button>
                </>
              ) : (
                <>
                  <span className="chip" style={{ fontSize: 11, color: 'var(--blush-deep)' }}>{o.items.length ? `ยอดในประวัติ ${fmtB(o.sum)} ไม่ตรง` : 'ไม่พบรายการในประวัติ'} — ตรวจเอง</span>
                  <button className="btn btn-sm" onClick={() => onOpenPet(o.hn)}>เปิดประวัติ</button>
                </>
              )}
            </div>
          ))}
        </div>
      </div>
    </Modal>
  );
}

// ── ดาวน์โหลด object เป็นไฟล์ .json ──
function downloadJson(obj, name) {
  const blob = new Blob([JSON.stringify(obj, null, 2)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a'); a.href = url; a.download = name;
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
const _fmtStamp = (iso) => { const d = new Date(iso); return isNaN(d) ? '-' : d.toLocaleString('th-TH', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }); };

// ── สำรอง / กู้ข้อมูลทั้งระบบ (JSON) ──────────────────────────
function BackupModal({ state, onClose, onExport, onImport, backupAt, bkStatus }) {
  const [pending, setPending] = useState(null); // ข้อมูลจากไฟล์ที่รอยืนยันเขียนทับ
  const [err, setErr] = useState('');
  const fileRef = useRef(null);
  const [pendingFrom, setPendingFrom] = useState('');
  // ชุดสำรองอัตโนมัติ: บนคลาวด์ (ดึงเฉพาะข้อมูลสรุป ไม่โหลดทั้งก้อน) + ในเครื่องนี้
  const [cloudBk, setCloudBk] = useState(null);
  const [localBk, setLocalBk] = useState(null);
  const [bkBusy, setBkBusy] = useState('');
  useEffect(() => {
    if (supa) supa.from('app_state').select('id, updated_at, meta:data->_backup').like('id', 'bk_%').then(({ data, error }) => {
      if (error) { setCloudBk({ err: error.message }); return; }
      setCloudBk({ list: (data || []).filter((r) => r.meta && r.meta.at).sort((a, b) => (a.meta.at < b.meta.at ? 1 : -1)) });
    });
    localBackupList().then((l) => setLocalBk({ list: l })).catch((e) => setLocalBk({ err: e.message }));
  }, []);
  const loadCloud = async (id) => {
    const { data, error } = await supa.from('app_state').select('data').eq('id', id).maybeSingle();
    if (error || !data || !data.data || !data.data.state) throw new Error((error && error.message) || 'ไม่พบข้อมูลชุดนี้');
    return data.data.state;
  };
  const takeSnap = async (key, label, loader, mode) => {
    setBkBusy(key); setErr('');
    try {
      const d = await loader();
      if (!d || !Array.isArray(d.pets) || !Array.isArray(d.queue) || !Array.isArray(d.stock)) throw new Error('ข้อมูลชุดนี้ไม่ครบ');
      if (mode === 'download') downloadJson(d, `OPD-วังน้อย-สำรองอัตโนมัติ-${label.replace(/[^\w฀-๿-]+/g, '_')}.json`);
      else { setPending(d); setPendingFrom(label); }
    } catch (e) { setErr('โหลดชุดสำรองไม่สำเร็จ: ' + e.message); }
    setBkBusy('');
  };

  const counts = (d) => ({
    pets: (d.pets || []).length,
    visits: (d.pets || []).reduce((s, p) => s + ((p.visits || []).length), 0),
    receipts: (d.receipts || []).length,
    appts: (d.appointments || []).length,
    stock: (d.stock || []).length + (d.shopStock || []).length,
  });
  const cur = counts(state);

  const pickFile = (e) => {
    const f = e.target.files && e.target.files[0];
    e.target.value = ''; // ให้เลือกไฟล์เดิมซ้ำได้
    if (!f) return;
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const d = JSON.parse(reader.result);
        if (!d || !Array.isArray(d.pets) || !Array.isArray(d.queue) || !Array.isArray(d.stock)) {
          setErr('ไฟล์นี้ไม่ใช่ไฟล์สำรองของระบบ (ไม่พบข้อมูลสัตว์/คิว/สต็อก)'); setPending(null); return;
        }
        setErr(''); setPending(d); setPendingFrom('ไฟล์ ' + f.name);
      } catch (ex) { setErr('อ่านไฟล์ไม่ได้ — ต้องเป็นไฟล์ .json ที่ส่งออกจากระบบนี้'); setPending(null); }
    };
    reader.readAsText(f);
  };

  const Row = ({ label, n }) => (
    <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 13.5, padding: '3px 0' }}>
      <span style={{ color: 'var(--ink-soft)' }}>{label}</span><b>{n}</b>
    </div>
  );

  return (
    <Modal title="💾 สำรอง / กู้ข้อมูลทั้งระบบ" onClose={onClose} footer={<>
      <button className="btn" onClick={onClose}>ปิด</button>
    </>}>
      <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
        {/* แถบเตือน: สำรองล่าสุดเมื่อไหร่ */}
        {(() => {
          const dz = daysSince(backupAt);
          const stale = dz == null || dz >= 7;
          if (!stale) return <div style={{ background: 'var(--mint-soft)', border: '1px solid var(--mint)', borderRadius: 'var(--radius-sm)', padding: '9px 13px', fontSize: 13, color: 'var(--mint-deep)', fontWeight: 700 }}>✓ สำรองข้อมูลล่าสุด {dz === 0 ? 'วันนี้' : `${dz} วันก่อน`} — เรียบร้อยดี</div>;
          const urgent = dz != null && dz >= 14;
          return (
            <div style={{ background: urgent ? 'var(--blush-soft)' : 'var(--butter-soft)', border: `1px solid ${urgent ? 'var(--blush)' : 'var(--butter)'}`, borderRadius: 'var(--radius-sm)', padding: '10px 13px', fontSize: 13, color: urgent ? 'var(--blush-deep)' : 'var(--butter-deep)' }}>
              <b>⚠️ {dz == null ? 'เครื่องนี้ยังไม่เคยสำรองข้อมูล' : `สำรองข้อมูลล่าสุด ${dz} วันก่อน`}</b>
              <div style={{ marginTop: 3, opacity: .9 }}>แนะนำสำรองสัปดาห์ละครั้ง แล้วเก็บไฟล์ไว้ 2 ที่ (คอม + ไดรฟ์/แฟลชไดรฟ์)</div>
            </div>
          );
        })()}
        {/* ── ส่งออก ── */}
        <div style={{ border: '1.5px solid var(--line)', borderRadius: 'var(--radius)', padding: '14px 16px' }}>
          <div style={{ fontWeight: 800, marginBottom: 4 }}>📤 ส่งออก (สำรองข้อมูล)</div>
          <div style={{ fontSize: 12.5, color: 'var(--ink-faint)', marginBottom: 10 }}>
            ดาวน์โหลดข้อมูลทั้งหมดเป็นไฟล์ .json ครบทุกอย่าง — สัตว์ {cur.pets} · ประวัติรักษา {cur.visits} · ใบเสร็จ {cur.receipts} · นัด {cur.appts} · สต็อก {cur.stock}
          </div>
          <button className="btn btn-primary" onClick={onExport}>📥 ดาวน์โหลดไฟล์สำรอง (.json)</button>
        </div>

        {/* ── สำรองอัตโนมัติ ── */}
        <div style={{ border: '1.5px solid var(--line)', borderRadius: 'var(--radius)', padding: '14px 16px' }}>
          <div style={{ fontWeight: 800, marginBottom: 4 }}>☁️ สำรองอัตโนมัติ</div>
          <div style={{ fontSize: 12.5, color: 'var(--ink-faint)', marginBottom: 8, lineHeight: 1.5 }}>
            ระบบสำรองให้เองระหว่างเปิดเว็บ — บนคลาวด์ทุกชั่วโมง (เก็บ 6 ชั่วโมงล่าสุด) + รายวัน (เก็บ 14 วัน) · และสำเนาในเครื่องนี้วันละชุด (เก็บ 7 วัน)
          </div>
          {bkStatus ? (
            <div style={{ fontSize: 12.5, marginBottom: 8, fontWeight: 700, color: bkStatus.ok ? 'var(--mint-deep)' : 'var(--blush-deep)' }}>
              {bkStatus.ok ? `✓ เช็ค/สำรองบนคลาวด์ล่าสุด ${_fmtStamp(bkStatus.at)}` : `⚠️ สำรองบนคลาวด์ไม่สำเร็จ (${_fmtStamp(bkStatus.at)}): ${bkStatus.err}`}
            </div>
          ) : null}
          {(() => {
            const rows = [
              ...((cloudBk && cloudBk.list) || []).map((r) => ({ key: 'c:' + r.id, where: '☁️ คลาวด์', kind: r.meta.kind === 'daily' ? 'รายวัน' : 'รายชั่วโมง', at: r.meta.at, receipts: r.meta.receipts, load: () => loadCloud(r.id) })),
              ...((localBk && localBk.list) || []).map((r) => ({ key: 'l:' + r.date, where: '💻 เครื่องนี้', kind: 'รายวัน', at: r.at, receipts: r.receipts, load: () => localBackupGet(r.date) })),
            ].sort((a, b) => (a.at < b.at ? 1 : -1));
            if (!cloudBk || !localBk) return <div style={{ fontSize: 13, color: 'var(--ink-faint)' }}>กำลังโหลดรายการ…</div>;
            return (
              <>
                {cloudBk.err ? <div style={{ fontSize: 12.5, color: 'var(--blush-deep)', marginBottom: 6 }}>โหลดรายการบนคลาวด์ไม่ได้: {cloudBk.err}</div> : null}
                {!rows.length ? <div style={{ fontSize: 13, color: 'var(--ink-faint)' }}>ยังไม่มีชุดสำรองอัตโนมัติ — ระบบจะเริ่มสำรองภายในไม่กี่นาทีหลังเปิดเว็บ</div> : (
                  <div style={{ maxHeight: 220, overflowY: 'auto', border: '1px solid var(--line)', borderRadius: 'var(--radius-sm)' }}>
                    {rows.map((r) => (
                      <div key={r.key} style={{ display: 'flex', alignItems: 'center', gap: 8, padding: '6px 10px', borderBottom: '1px solid var(--line)', fontSize: 13, flexWrap: 'wrap' }}>
                        <span style={{ minWidth: 92 }}>{r.where}</span>
                        <b style={{ minWidth: 110 }}>{_fmtStamp(r.at)}</b>
                        <span style={{ color: 'var(--ink-faint)', flex: 1 }}>{r.kind} · ใบเสร็จ {r.receipts != null ? Number(r.receipts).toLocaleString() : '-'} ใบ</span>
                        <button className="btn btn-sm" disabled={!!bkBusy} onClick={() => takeSnap(r.key, `${r.where.replace(/^\S+\s/, '')}-${_localDateOf(r.at)}-${new Date(r.at).getHours()}h`, r.load, 'download')}>{bkBusy === r.key ? '…' : '📥 ดาวน์โหลด'}</button>
                        <button className="btn btn-sm" disabled={!!bkBusy} style={{ color: 'var(--blush-deep)' }} onClick={() => takeSnap(r.key, `${r.where} ${_fmtStamp(r.at)}`, r.load, 'restore')}>กู้คืน…</button>
                      </div>
                    ))}
                  </div>
                )}
              </>
            );
          })()}
        </div>

        {/* ── นำเข้า / กู้คืน ── */}
        <div style={{ border: '1.5px solid var(--blush-deep)', borderRadius: 'var(--radius)', padding: '14px 16px', background: 'var(--blush-soft, #FBDED9)' }}>
          <div style={{ fontWeight: 800, marginBottom: 4, color: 'var(--blush-deep)' }}>📂 นำเข้า / กู้คืนข้อมูล</div>
          <div style={{ fontSize: 12.5, color: 'var(--ink-soft)', marginBottom: 10 }}>
            ⚠️ การกู้คืนจะ <b>เขียนทับข้อมูลปัจจุบันทั้งหมด</b> (และ sync ขึ้นคลาวด์ทุกเครื่อง) แนะนำให้กดส่งออกสำรองของปัจจุบันไว้ก่อน
          </div>
          <input ref={fileRef} type="file" accept="application/json,.json" style={{ display: 'none' }} onChange={pickFile} />
          <button className="btn" style={{ borderColor: 'var(--blush-deep)', color: 'var(--blush-deep)' }} onClick={() => fileRef.current && fileRef.current.click()}>
            เลือกไฟล์ .json…
          </button>
          {err ? <div style={{ color: 'var(--blush-deep)', fontSize: 13, marginTop: 8, fontWeight: 600 }}>{err}</div> : null}

          {pending ? (() => { const n = counts(pending); return (
            <div ref={(el) => { if (el && el.dataset.scrolled !== pendingFrom) { el.dataset.scrolled = pendingFrom; el.scrollIntoView({ behavior: 'smooth', block: 'center' }); } }}
              style={{ marginTop: 12, background: '#fff', borderRadius: 'var(--radius-sm)', padding: '12px 14px' }}>
              <div style={{ fontWeight: 700, marginBottom: 6 }}>ข้อมูลที่จะกู้คืน{pendingFrom ? ` (${pendingFrom})` : ''}:</div>
              <Row label="สัตว์เลี้ยง" n={n.pets} />
              <Row label="ประวัติการรักษา" n={n.visits} />
              <Row label="ใบเสร็จ" n={`${n.receipts} (ตอนนี้ ${cur.receipts})`} />
              <Row label="นัดหมาย" n={n.appts} />
              <Row label="รายการสต็อก" n={n.stock} />
              <button className="btn btn-primary" style={{ width: '100%', marginTop: 12, background: 'var(--blush-deep)', borderColor: 'var(--blush-deep)' }}
                onClick={() => onImport(pending)}>
                ⚠️ ยืนยันเขียนทับข้อมูลทั้งหมดด้วยชุดนี้
              </button>
            </div>
          ); })() : null}
        </div>
      </div>
    </Modal>
  );
}

ReactDOM.createRoot(document.getElementById('root')).render(<App />);