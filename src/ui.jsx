// ── shared UI bits: icons, modal, toast, helpers ────────────
var { useState, useEffect, useRef, useMemo } = React;

// ── ธีมสว่าง/มืด: อ่านค่าเก่าตั้งแต่ตอนโหลดไฟล์ (ก่อน render) กันจอกระพริบ ──
const THEME_KEY = 'wnvet_theme';
function applyTheme(t) {
  try { document.documentElement.setAttribute('data-theme', t === 'dark' ? 'dark' : 'light'); } catch (e) {}
}
try { applyTheme(localStorage.getItem(THEME_KEY) || 'light'); } catch (e) {}
function ThemeToggle() {
  const [theme, setTheme] = useState(() => {
    try { return localStorage.getItem(THEME_KEY) || 'light'; } catch (e) { return 'light'; }
  });
  useEffect(() => { applyTheme(theme); try { localStorage.setItem(THEME_KEY, theme); } catch (e) {} }, [theme]);
  const dark = theme === 'dark';
  return (
    <button className="theme-toggle no-print" onClick={() => setTheme(dark ? 'light' : 'dark')}
      title={dark ? 'โหมดสว่าง' : 'โหมดมืด'} aria-label={dark ? 'สลับเป็นโหมดสว่าง' : 'สลับเป็นโหมดมืด'}>
      {dark ? (
        <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
          <circle cx="12" cy="12" r="4.2" /><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4" />
        </svg>
      ) : (
        <svg width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
          <path d="M21 12.8A9 9 0 1 1 11.2 3a7 7 0 0 0 9.8 9.8z" />
        </svg>
      )}
    </button>
  );
}

const IconPaths = {
  search: <><circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/></>,
  plus: <path d="M12 5v14M5 12h14"/>,
  minus: <path d="M5 12h14"/>,
  x: <path d="M6 6l12 12M18 6L6 18"/>,
  check: <path d="m5 12 5 5 9-10"/>,
  chevL: <path d="m14 6-6 6 6 6"/>,
  chevR: <path d="m10 6 6 6-6 6"/>,
  clock: <><circle cx="12" cy="12" r="8.5"/><path d="M12 7.5V12l3 2"/></>,
  user: <><circle cx="12" cy="8" r="3.5"/><path d="M5 20c1.2-3.2 3.8-5 7-5s5.8 1.8 7 5"/></>,
  phone: <path d="M6 4c-1 0-2 1-2 2 0 7.5 6.5 14 14 14 1 0 2-1 2-2v-2.5l-4-1.5-1.6 1.6c-2.5-1.2-4.8-3.5-6-6L10 8 8.5 4H6Z"/>,
  paw: <><circle cx="8" cy="8" r="1.9"/><circle cx="16" cy="8" r="1.9"/><circle cx="4.8" cy="12.5" r="1.7"/><circle cx="19.2" cy="12.5" r="1.7"/><path d="M12 12c-2.6 0-5 2.2-5 4.6 0 1.4 1 2.4 2.4 2.4 1 0 1.8-.4 2.6-.4s1.6.4 2.6.4c1.4 0 2.4-1 2.4-2.4 0-2.4-2.4-4.6-5-4.6Z"/></>,
  pill: <><rect x="3.5" y="8.5" width="17" height="7" rx="3.5" transform="rotate(-30 12 12)"/><path d="m9 7.5 5 9"/></>,
  receipt: <><path d="M6 3h12v18l-2-1.4L14 21l-2-1.4L10 21l-2-1.4L6 21V3Z"/><path d="M9 8h6M9 12h6"/></>,
  printer: <><path d="M7 8V3h10v5"/><rect x="4" y="8" width="16" height="8" rx="2"/><path d="M7 13h10v8H7v-8Z"/></>,
  box: <><path d="M3.5 7.5 12 3l8.5 4.5v9L12 21l-8.5-4.5v-9Z"/><path d="M3.5 7.5 12 12l8.5-4.5M12 12v9"/></>,
  cart: <><circle cx="9.5" cy="19.5" r="1.6"/><circle cx="17" cy="19.5" r="1.6"/><path d="M3 4h2.5l2.2 11h10l2.3-8H7"/></>,
  home: <><path d="m4 11 8-7 8 7"/><path d="M6 9.5V20h12V9.5"/></>,
  stetho: <><path d="M5 3v5a5 5 0 0 0 10 0V3"/><path d="M10 13v3.5a4.5 4.5 0 0 0 9 0V13"/><circle cx="19" cy="10.5" r="2.2"/></>,
  arrowL: <path d="M19 12H5m6-6-6 6 6 6"/>,
  trash: <><path d="M4 7h16M9 7V4h6v3M7 7l1 13h8l1-13"/></>,
  edit: <path d="m4 20 1-4L16.5 4.5a2.1 2.1 0 0 1 3 3L8 19l-4 1Z"/>,
  alert: <><path d="M12 3 2.5 20h19L12 3Z"/><path d="M12 9.5V14m0 2.5v.5"/></>,
  syringe: <><path d="m17 3 4 4M19 5l-9.5 9.5L6 18l-3 3M6 18l3.5-3.5M13 7l4 4"/><path d="m9 11 4 4"/></>,
  bath: <><path d="M4 12h16v3a5 5 0 0 1-5 5H9a5 5 0 0 1-5-5v-3Z"/><path d="M6 12V6a2 2 0 0 1 4 0"/></>,
  scale: <><rect x="4" y="3" width="16" height="18" rx="3"/><path d="M12 8a4 4 0 0 1 4 4h-4V8Z"/><circle cx="12" cy="12" r="4"/></>,
  doc: <><path d="M7 3h7l4 4v14H7V3Z"/><path d="M14 3v4h4M10 12h5M10 16h5"/></>,
  cash: <><rect x="3" y="7" width="18" height="11" rx="2.5"/><circle cx="12" cy="12.5" r="2.6"/><path d="M6.5 10v.01M17.5 15v.01"/></>,
  camera: <><path d="M4 8h3l2-2.5h6L17 8h3v11H4V8Z"/><circle cx="12" cy="13" r="3.2"/></>,
  info: <><circle cx="12" cy="12" r="8.5"/><path d="M12 16v-5m0-2.5V8"/></>,
  heart: <path d="M12 20s-7.5-4.6-7.5-10A4.3 4.3 0 0 1 12 7.6 4.3 4.3 0 0 1 19.5 10c0 5.4-7.5 10-7.5 10Z"/>,
  calendar: <><rect x="4" y="5" width="16" height="16" rx="2.5"/><path d="M4 10h16M8 3v4m8-4v4"/></>,
  chart: <><path d="M4 4v16h16"/><path d="M8 16v-5m4 5V8m4 8v-3"/></>,
};

function Icon({ name, size = 18, stroke = 1.8, style }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor"
      strokeWidth={stroke} strokeLinecap="round" strokeLinejoin="round" style={style} aria-hidden="true">
      {IconPaths[name] || null}
    </svg>
  );
}

const SPECIES_EMOJI = { 'สุนัข': '🐶', 'แมว': '🐱', 'กระต่าย': '🐰', 'นก': '🐦', 'อื่นๆ': '🐾' };
const TYPE_CHIP = { 'ตรวจรักษา': 'chip-navy', 'วัคซีน': 'chip-mint', 'อาบน้ำตัดขน': 'chip-powder', 'ผ่าตัด': 'chip-blush', 'ซื้อสินค้า': 'chip-butter' };

const fmtB = (n) => '฿' + Number(n || 0).toLocaleString('th-TH', { maximumFractionDigits: 0 });
// วันที่วันนี้แบบ local (ห้ามใช้ toISOString — UTC+7 ทำให้ช่วง 00:00–07:00 ได้วันก่อนหน้า)
const todayISO = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
// ย่อรูปเป็น data URL เพื่อเก็บลง localStorage ได้ (รูปต้นฉบับใหญ่เกินโควต้า)
function imageToDataURL(file, maxPx, quality) {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      const scale = Math.min(1, maxPx / Math.max(img.width, img.height));
      const canvas = document.createElement('canvas');
      canvas.width = Math.max(1, Math.round(img.width * scale));
      canvas.height = Math.max(1, Math.round(img.height * scale));
      canvas.getContext('2d').drawImage(img, 0, 0, canvas.width, canvas.height);
      URL.revokeObjectURL(url);
      resolve(canvas.toDataURL('image/jpeg', quality || 0.72));
    };
    img.onerror = (e) => { URL.revokeObjectURL(url); reject(e); };
    img.src = url;
  });
}
const todayTH = () => new Date().toLocaleDateString('th-TH', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
const dateTH = (iso) => new Date(iso + 'T00:00:00').toLocaleDateString('th-TH', { day: 'numeric', month: 'short', year: '2-digit' });
const timeNow = () => new Date().toLocaleTimeString('th-TH', { hour: '2-digit', minute: '2-digit' });

// อายุแบบ ปี เดือน วัน (นับตามปฏิทินจริง) เช่น "4 ปี 2 เดือน 5 วัน" · หน่วยที่เป็น 0 ไม่แสดง
// until = นับถึงวันไหน (สัตว์ที่เสียชีวิตแล้ว = วันที่เสีย) ไม่ส่งมา = วันนี้
function calcAge(birth, until) {
  // แยกเป็นวันแบบ local (new Date('YYYY-MM-DD') เป็น UTC)
  const parse = (s) => { const [y, m, d] = String(s || '').slice(0, 10).split('-').map(Number); return y && m && d ? { y, m: m - 1, d } : null; };
  const b = parse(birth), n = parse(until || todayISO());
  if (!b || !n) return '';
  // วันครบรอบเดือนที่ k หลังเกิด — เดือนนั้นไม่มีวันที่นี้ (เกิด 31) ใช้วันสุดท้ายของเดือน
  const mark = (k) => { const last = new Date(b.y, b.m + k + 1, 0).getDate(); return Date.UTC(b.y, b.m + k, Math.min(b.d, last)); };
  const now = Date.UTC(n.y, n.m, n.d);
  // วันเกิดล้ำอนาคต (คีย์ผิด) หรือเกิดวันนี้
  if (mark(0) >= now) return 'แรกเกิด';
  let months = (n.y - b.y) * 12 + (n.m - b.m);
  if (mark(months) > now) months--;   // ยังไม่ถึงวันครบเดือน → ยังไม่นับเดือนนั้น
  const y = Math.floor(months / 12), m = months % 12, d = Math.round((now - mark(months)) / 86400000);
  return [y && `${y} ปี`, m && `${m} เดือน`, d && `${d} วัน`].filter(Boolean).join(' ');
}

// ── ป้ายบอกว่าสัตว์เสียชีวิตแล้ว — ใช้ทุกที่ที่แสดงชื่อสัตว์ ให้หน้าตาเหมือนกันหมด ──
// รับได้ทั้ง pet object และ queue/appt ที่ก๊อปฟิลด์ deceased มา
function DeceasedTag({ pet, size = 'sm' }) {
  if (!pet || !pet.deceased) return null;
  const small = size === 'sm';
  const title = 'เสียชีวิตแล้ว'
    + (pet.deceasedDate ? ` · ${dateTH(pet.deceasedDate)}` : '')
    + (pet.deceasedCause ? ` · ${pet.deceasedCause}` : '');
  return (
    <span title={title} style={{
      display: 'inline-flex', alignItems: 'center', gap: 4, flexShrink: 0,
      background: 'var(--line-soft)', color: 'var(--ink-soft)', border: '1px solid var(--line)',
      borderRadius: 99, padding: small ? '1px 8px' : '2px 11px',
      fontSize: small ? 11 : 12.5, fontWeight: 700, whiteSpace: 'nowrap',
    }}>🕊️ เสียชีวิตแล้ว</span>
  );
}

// ── ช่องจำนวนในตัวเพิ่ม/ลด — พิมพ์ตัวเลขลงไปตรงๆ ได้ (ไม่ต้องกด + ทีละครั้ง) ──
// ระหว่างพิมพ์ปล่อยให้ค่าว่างชั่วคราวได้ แต่ค่าที่ส่งออกเป็นตัวเลขเสมอ (กันยอดรวมกลายเป็น NaN)
// max = เพดาน (เช่น จำนวนคงเหลือในสต็อก) · ปล่อยว่างถ้าไม่จำกัด
// commitOnBlur = ไม่ส่งค่าระหว่างพิมพ์ ส่งครั้งเดียวตอน Enter/คลิกออก · ลบว่างแล้วออก = คืนค่าเดิม · Esc = ยกเลิก (ใช้กับยอดสต็อก)
function QtyInput({ value, onChange, min = 1, max, width = 30, commitOnBlur = false, title }) {
  const [raw, setRaw] = useState(String(value));
  const [editing, setEditing] = useState(false);
  useEffect(() => { if (!editing) setRaw(String(value)); }, [value, editing]);
  const clamp = (n) => {
    let v = n;
    if (min != null && v < min) v = min;
    if (max != null && v > max) v = max;
    return v;
  };
  return (
    <input
      className="qv qv-input" inputMode="numeric" value={editing ? raw : String(value)}
      onFocus={(e) => { setEditing(true); setRaw(String(value)); setTimeout(() => e.target.select(), 0); }}
      onChange={(e) => {
        const t = e.target.value.replace(/[^\d]/g, '');
        const n = parseInt(t, 10);
        if (commitOnBlur) { setRaw(t); return; }
        if (t !== '' && !isNaN(n)) {
          const v = clamp(n);
          // เกินเพดาน (เช่นพิมพ์เกินจำนวนคงเหลือ) → ตรึงที่เพดานทันที ให้เลขที่เห็น = เลขที่คิดเงินจริง
          setRaw(String(v)); onChange(v);
        } else setRaw(t);
      }}
      onBlur={() => {
        setEditing(false);
        const n = parseInt(raw, 10);
        if (commitOnBlur) { if (raw !== '' && !isNaN(n) && clamp(n) !== Number(value)) onChange(clamp(n)); return; }
        onChange((!raw || isNaN(n)) ? (min != null ? min : 0) : clamp(n));
      }}
      onKeyDown={(e) => {
        if (e.key === 'Enter') e.target.blur();
        if (e.key === 'Escape' && commitOnBlur) { setRaw(String(value)); e.stopPropagation(); setTimeout(() => e.target.blur(), 0); }
      }}
      title={title}
      style={{ width }}
    />
  );
}

function Modal({ title, onClose, children, footer, wide }) {
  useEffect(() => {
    const fn = (e) => { if (e.key === 'Escape') onClose && onClose(); };
    window.addEventListener('keydown', fn);
    return () => window.removeEventListener('keydown', fn);
  }, [onClose]);
  return (
    <div className="modal-veil" onMouseDown={(e) => { if (e.target === e.currentTarget && onClose) onClose(); }}>
      <div className={'modal-box' + (wide ? ' wide' : '')}>
        <div className="modal-head no-print">
          <span>{title}</span>
          <button className="icon-btn" onClick={onClose} aria-label="ปิด"><Icon name="x" /></button>
        </div>
        <div className="modal-body">{children}</div>
        {footer ? <div className="modal-foot no-print">{footer}</div> : null}
      </div>
    </div>
  );
}

function useToasts() {
  const [toasts, setToasts] = useState([]);
  const push = (msg) => {
    const id = Date.now() + Math.random();
    setToasts((t) => [...t, { id, msg }]);
    setTimeout(() => setToasts((t) => t.filter((x) => x.id !== id)), 2600);
  };
  const rack = (
    <div className="toast-rack" aria-live="polite">
      {toasts.map((t) => <div key={t.id} className="toast"><Icon name="check" size={15} /> {t.msg}</div>)}
    </div>
  );
  return [push, rack];
}

function Field({ label, children }) {
  return <div className="field"><label>{label}</label>{children}</div>;
}

// ── CountUp: ตัวเลขไล่นับขึ้น (ลูกเล่นหน้าหลัก/สรุป) — นับตอนโหลด และตอนค่าเปลี่ยน · เคารพ reduced-motion ──
// สำคัญ: requestAnimationFrame หยุดทำงานเมื่อแท็บถูกซ่อน (document.hidden) → ต้องมี setTimeout กันตัวเลขค้างที่ 0
function CountUp({ value, format, dur = 900 }) {
  const num = Number(value) || 0;
  const [disp, setDisp] = useState(num);   // เริ่มที่ค่าจริงไว้ก่อน กันค้าง 0 ถ้า rAF ไม่ทำงาน
  const prev = useRef(0);                   // แต่ครั้งแรกไล่นับจาก 0 → num
  useEffect(() => {
    const reduce = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const from = prev.current, to = num;
    prev.current = to;
    if (reduce || from === to) { setDisp(to); return; }
    let raf = 0, done = false;
    const start = performance.now();
    const tick = (now) => {
      const p = Math.min(1, (now - start) / dur);
      const e = 1 - Math.pow(1 - p, 3);         // ease-out
      setDisp(from + (to - from) * e);
      if (p < 1) raf = requestAnimationFrame(tick); else done = true;
    };
    setDisp(from);
    raf = requestAnimationFrame(tick);
    // กันเหนียว: ถ้า rAF ไม่ทำงาน (แท็บซ่อน/ถูก throttle) ให้เด้งไปค่าจริงเมื่อครบเวลา
    const safety = setTimeout(() => { if (!done) setDisp(to); }, dur + 220);
    return () => { cancelAnimationFrame(raf); clearTimeout(safety); };
  }, [num]);
  return <>{format ? format(disp) : Math.round(disp).toLocaleString('th-TH')}</>;
}

// ── ฉลอง: confetti + เสียงติ๊ง (ลูกเล่นตอนปิดเคส/ทำยอดถึงเป้า) ──────────
let _actx = null;
function playDing() {
  try {
    _actx = _actx || new (window.AudioContext || window.webkitAudioContext)();
    if (_actx.state === 'suspended') _actx.resume();
    const t = _actx.currentTime;
    [784, 1175].forEach((f, i) => {           // โน้ตนุ่มๆ 2 ตัว (G5→D6)
      const o = _actx.createOscillator(), g = _actx.createGain();
      o.type = 'sine'; o.frequency.value = f;
      const s = t + i * 0.09;
      g.gain.setValueAtTime(0, s);
      g.gain.linearRampToValueAtTime(0.10, s + 0.02);
      g.gain.exponentialRampToValueAtTime(0.0001, s + 0.33);
      o.connect(g); g.connect(_actx.destination); o.start(s); o.stop(s + 0.34);
    });
  } catch (e) {}
}
// เรียกฉลอง: celebrate() หรือ celebrate({ big:true, x, y, sound:false })
function celebrate(detail) {
  try { window.dispatchEvent(new CustomEvent('opd-celebrate', { detail: detail || {} })); } catch (e) {}
}
function ConfettiLayer() {
  const ref = useRef(null);
  useEffect(() => {
    const reduce = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const canvas = ref.current; if (!canvas) return;
    const ctx = canvas.getContext('2d');
    const colors = ['#C0685C', '#3E7D5C', '#2D4B72', '#C9A227', '#5E8A93', '#E0A96D', '#D98880'];
    let parts = [], raf = 0, running = false;
    const resize = () => { canvas.width = window.innerWidth; canvas.height = window.innerHeight; };
    resize(); window.addEventListener('resize', resize);
    function burst(n, o) {
      o = o || {};
      const cx = o.x != null ? o.x : window.innerWidth / 2;
      const cy = o.y != null ? o.y : window.innerHeight * 0.34;
      for (let i = 0; i < n; i++) {
        const a = Math.random() * Math.PI * 2, sp = 4 + Math.random() * 8;
        parts.push({ x: cx, y: cy, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp - 5,
          g: 0.16 + Math.random() * 0.12, life: 1, rot: Math.random() * 6, vr: (Math.random() - .5) * 0.5,
          size: 7 + Math.random() * 8, color: colors[i % colors.length], em: Math.random() < 0.22 ? '🐾' : null });
      }
      if (!running) { running = true; raf = requestAnimationFrame(loop); }
    }
    function loop() {
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      parts.forEach((p) => { p.vy += p.g; p.x += p.vx; p.y += p.vy; p.rot += p.vr; p.life -= 0.011; });
      parts = parts.filter((p) => p.life > 0 && p.y < canvas.height + 50);
      parts.forEach((p) => {
        ctx.save(); ctx.globalAlpha = Math.max(0, p.life); ctx.translate(p.x, p.y); ctx.rotate(p.rot);
        if (p.em) { ctx.font = (p.size * 1.7) + 'px serif'; ctx.textAlign = 'center'; ctx.fillText(p.em, 0, 0); }
        else { ctx.fillStyle = p.color; ctx.fillRect(-p.size / 2, -p.size / 2, p.size, p.size * 0.62); }
        ctx.restore();
      });
      if (parts.length) raf = requestAnimationFrame(loop);
      else { running = false; ctx.clearRect(0, 0, canvas.width, canvas.height); }
    }
    const onCel = (e) => { if (reduce) return; const d = (e && e.detail) || {}; burst(d.big ? 80 : 44, d); if (d.sound !== false) playDing(); };
    window.addEventListener('opd-celebrate', onCel);
    return () => { window.removeEventListener('opd-celebrate', onCel); window.removeEventListener('resize', resize); cancelAnimationFrame(raf); };
  }, []);
  return <canvas ref={ref} aria-hidden="true" style={{ position: 'fixed', inset: 0, width: '100%', height: '100%', pointerEvents: 'none', zIndex: 9999 }} />;
}

// ── แบนเนอร์ชวนติดตั้งแอป (PWA) — โผล่เฉพาะเครื่องที่ยังไม่ได้ติดตั้ง ──────
function isStandalone() {
  return (window.matchMedia && window.matchMedia('(display-mode: standalone)').matches) || window.navigator.standalone === true;
}
function InstallPrompt() {
  const [evt, setEvt] = useState(null);      // beforeinstallprompt ที่เก็บไว้ (Android/Chrome/Edge)
  const [show, setShow] = useState(false);
  const [iosHelp, setIosHelp] = useState(false);  // iOS ไม่มี event → ต้องบอกวิธีเอง
  const SNOOZE_KEY = 'wnvet_install_snooze';

  useEffect(() => {
    if (isStandalone()) return;                       // ติดตั้งแล้ว ไม่ต้องกวน
    const snooze = Number(localStorage.getItem(SNOOZE_KEY) || 0);
    if (snooze && Date.now() < snooze) return;        // กด "ไว้ก่อน" ยังไม่ครบกำหนด

    const onBip = (e) => { e.preventDefault(); setEvt(e); setShow(true); };
    window.addEventListener('beforeinstallprompt', onBip);

    // iOS/Safari ไม่ยิง beforeinstallprompt → ถ้าเป็น iOS และยังไม่ได้ติดตั้ง ให้โชว์วิธีทำ
    const ua = navigator.userAgent || '';
    const isIOS = /iPad|iPhone|iPod/.test(ua) && !window.MSStream;
    const isSafari = /Safari/.test(ua) && !/CriOS|FxiOS|EdgiOS/.test(ua);
    let t = 0;
    if (isIOS && isSafari) t = setTimeout(() => { setIosHelp(true); setShow(true); }, 2500);

    const onInstalled = () => { setShow(false); localStorage.removeItem(SNOOZE_KEY); };
    window.addEventListener('appinstalled', onInstalled);
    return () => { window.removeEventListener('beforeinstallprompt', onBip); window.removeEventListener('appinstalled', onInstalled); clearTimeout(t); };
  }, []);

  if (!show) return null;
  const snoozeDays = (d) => { localStorage.setItem(SNOOZE_KEY, String(Date.now() + d * 86400000)); setShow(false); };
  const doInstall = async () => {
    if (!evt) return;
    evt.prompt();
    try { const r = await evt.userChoice; if (r && r.outcome === 'dismissed') snoozeDays(3); } catch (e) {}
    setEvt(null); setShow(false);
  };

  return (
    <div className="install-bar" role="dialog" aria-label="ติดตั้งแอป">
      <img className="install-icon" src="/icons/icon-192.png" alt="" width="46" height="46" />
      <div className="install-text">
        <div className="install-title">ติดตั้ง OPD วังน้อยสัตวแพทย์</div>
        <div className="install-sub">
          {iosHelp
            ? <>กดปุ่ม <b>แชร์</b> <span aria-hidden="true">⎋</span> ด้านล่าง → เลือก <b>“เพิ่มไปยังหน้าจอโฮม”</b></>
            : 'เปิดเร็วขึ้น เต็มจอ ใช้งานเหมือนแอป'}
        </div>
      </div>
      {!iosHelp ? <button className="btn btn-primary btn-sm install-go" onClick={doInstall}>ติดตั้ง</button> : null}
      <button className="install-x" onClick={() => snoozeDays(7)} aria-label="ปิด (ไว้ก่อน)">✕</button>
    </div>
  );
}

// ── โหมดเทศกาล: สลับอีโมจิ/สีตามวันที่โดยอัตโนมัติ ──────────────────────
function getFestival(d) {
  d = d || new Date();
  const m = d.getMonth() + 1, day = d.getDate();
  if ((m === 12 && day >= 24) || (m === 1 && day <= 3)) return { key: 'newyear', label: 'สวัสดีปีใหม่', emojis: ['🎄', '🎁', '⛄', '✨', '🔔'], accent: '#C0685C' };
  if (m === 2 && day >= 13 && day <= 15) return { key: 'valentine', label: 'วาเลนไทน์', emojis: ['💕', '💖', '🌹', '💝'], accent: '#C0685C' };
  if (m === 4 && day >= 11 && day <= 16) return { key: 'songkran', label: 'สงกรานต์', emojis: ['💦', '🌊', '🐘', '🌸'], accent: '#5E8A93' };
  if (m === 10 && day >= 25) return { key: 'halloween', label: 'ฮาโลวีน', emojis: ['🎃', '👻', '🦇', '🕸️'], accent: '#A87B2F' };
  if (m === 11 && day >= 10 && day <= 20) return { key: 'loykrathong', label: 'ลอยกระทง', emojis: ['🪷', '🌕', '🕯️', '✨'], accent: '#A87B2F' };
  return null;
}
function FestivalFloat({ override }) {
  const fes = override || getFestival();
  if (!fes) return null;
  const reduce = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const items = [];
  for (let i = 0; i < 7; i++) items.push({ e: fes.emojis[i % fes.emojis.length], left: (8 + i * 13) + '%', dur: (9 + (i % 4) * 3), delay: (i * 1.3), size: 15 + (i % 3) * 6 });
  return (
    <div aria-hidden="true" style={{ position: 'fixed', inset: 0, pointerEvents: 'none', zIndex: 6, overflow: 'hidden' }}>
      {!reduce && items.map((it, i) => (
        <span key={i} className="festival-drift" style={{ left: it.left, fontSize: it.size, animationDuration: it.dur + 's', animationDelay: it.delay + 's' }}>{it.e}</span>
      ))}
    </div>
  );
}

// ════════ ข้อความจัดรูปแบบ (ตัวหนา / ไฮไลต์ / สีตัวอักษร) ในช่อง CC · PE · Dx · Plan ════════
// เก็บเป็น HTML ชุดเล็กที่ปลอดภัยเท่านั้น: <b>, <br>, <span class="rt-…"> (สีจากชุดที่กำหนด — ปรับตามโหมดมืดด้วย CSS)
// ไม่มีการจัดรูปแบบ → เก็บเป็นข้อความธรรมดาเหมือนเดิม (ข้อมูลเก่า/ที่อื่นที่ใช้ข้อความล้วนไม่กระทบ)
// แสดงผลผ่าน sanitize ทุกครั้ง (กันข้อมูลแปลกปลอมจากเครื่องอื่น) · จุดที่ต้องการข้อความล้วนใช้ richToPlain
// เรียงสีแบบสายรุ้ง (ค่าสีเดิมคงไว้ — ข้อความที่จัดรูปแบบไว้แล้วยังอ่านกลับได้)
const RT_TEXT = { red: '#c0392b', orange: '#b9650f', green: '#1e7b4a', blue: '#1f5fad', purple: '#7b3fb0' };
const RT_HL = { red: '#ffb3b3', orange: '#ffd1a3', yellow: '#ffe066', green: '#b7ebc6', blue: '#c3dcff', pink: '#ffc9d6', purple: '#e0c9ff' };
const RT_HL_TH = { red: 'แดง', orange: 'ส้ม', yellow: 'เหลือง', green: 'เขียว', blue: 'ฟ้า', pink: 'ชมพู', purple: 'ม่วง' };
const RT_TEXT_TH = { red: 'แดง', orange: 'ส้ม', green: 'เขียว', blue: 'น้ำเงิน', purple: 'ม่วง' };
// ขนาดตัวอักษร: execCommand('fontSize', n) → <font size> หรือ font-size: small/large/x-large → เก็บเป็น class
const RT_SIZES = [['sm', 2, 'เล็ก', 11], ['', 3, 'ปกติ', 13], ['lg', 5, 'ใหญ่', 16], ['xl', 6, 'ใหญ่มาก', 19]];
function _rtSize(n) {
  const fs = String((n.style && n.style.fontSize) || '').toLowerCase();
  const attr = n.tagName === 'FONT' ? Number(n.getAttribute('size')) : 0;
  if (/^(xx-small|x-small|small)$/.test(fs) || attr === 1 || attr === 2) return 'sm';
  if (/^(large)$/.test(fs) || attr === 4 || attr === 5) return 'lg';
  if (/^(x-large|xx-large|xxx-large)$/.test(fs) || attr >= 6) return 'xl';
  return null;
}
const RT_RICH_RE = /<(b|br|span)(\s|>|\/)/i;
const isRichText = (s) => typeof s === 'string' && RT_RICH_RE.test(s);
const rtEsc = (t) => String(t).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
function _rtHex(c) {
  const s = String(c || '').trim().toLowerCase();
  if (/^#[0-9a-f]{6}$/.test(s)) return s;
  const m = s.match(/rgba?\((\d+),\s*(\d+),\s*(\d+)/);
  return m ? '#' + [m[1], m[2], m[3]].map((n) => (+n).toString(16).padStart(2, '0')).join('') : '';
}
// สีที่ได้จาก execCommand → ชื่อในชุด (ไม่ตรงชุด = ทิ้ง)
const _rtName = (map, c) => { const h = _rtHex(c); return Object.keys(map).find((k) => map[k] === h) || null; };
// แปลง DOM (จาก editor หรือที่เก็บไว้) → HTML ชุดปลอดภัย
function rtSerialize(root) {
  const walk = (node, inBlockFirst) => {
    let out = '';
    node.childNodes.forEach((n, i) => {
      if (n.nodeType === 3) { out += rtEsc(n.nodeValue); return; }
      if (n.nodeType !== 1) return;
      const tag = n.tagName;
      if (/^(SCRIPT|STYLE|TEMPLATE|IFRAME|OBJECT|NOSCRIPT)$/.test(tag)) return;   // ทิ้งทั้งก้อน รวมเนื้อหา
      if (tag === 'BR') { out += '<br>'; return; }
      if (tag === 'DIV' || tag === 'P') {
        // บรรทัดใหม่ของ contentEditable (กด Enter) → <br> คั่น
        if (out && !out.endsWith('<br>')) out += '<br>';
        const inner = walk(n);
        out += inner === '<br>' ? '' : inner;
        return;
      }
      const inner = walk(n);
      if (!inner) return;
      const st = n.style || {};
      let bold = tag === 'B' || tag === 'STRONG' || /^(bold|[6-9]00)$/.test(String(st.fontWeight || ''));
      const classes = [];
      const tc = (tag === 'FONT' && n.getAttribute('color')) || st.color;
      const tn = tc ? _rtName(RT_TEXT, tc) : null; if (tn) classes.push('rt-c-' + tn);
      const hn = st.backgroundColor ? _rtName(RT_HL, st.backgroundColor) : null; if (hn) classes.push('rt-h-' + hn);
      const sz = _rtSize(n); if (sz) classes.push('rt-s-' + sz);
      // ข้อมูลที่เก็บไว้แล้ว (class เดิม) — อ่านกลับได้
      (n.getAttribute && (n.getAttribute('class') || '').split(/\s+/) || []).forEach((c) => {
        const ok = (c.startsWith('rt-c-') && RT_TEXT[c.slice(5)]) || (c.startsWith('rt-h-') && RT_HL[c.slice(5)]) || /^rt-s-(sm|lg|xl)$/.test(c);
        if (ok && !classes.includes(c)) classes.push(c);
      });
      let html = inner;
      if (classes.length) html = `<span class="${classes.join(' ')}">${html}</span>`;
      if (bold) html = `<b>${html}</b>`;
      out += html;
    });
    return out;
  };
  return walk(root).replace(/(<br>)+$/, '');
}
function _rtParse(html) {
  const doc = new DOMParser().parseFromString(`<div>${html}</div>`, 'text/html');
  return doc.body.firstChild;
}
// HTML (ที่ไหนก็ได้) → HTML ปลอดภัย · ถ้าไม่มีการจัดรูปแบบเหลือ → คืนข้อความธรรมดา
function rtNormalize(html) {
  const safe = rtSerialize(_rtParse(html));
  if (/<b>|class="rt-/.test(safe)) return safe;
  // ไม่มีการจัดรูปแบบ → ข้อความธรรมดา (ถอด &lt; &amp; กลับเป็นตัวอักษรจริง เช่น "T < 39")
  const el = _rtParse(safe.replace(/<br>/g, '\n'));
  return el ? el.textContent : '';
}
// ข้อความล้วน (สำหรับ Excel / หมายเหตุ / ค้นหา)
function richToPlain(s) {
  if (!isRichText(s)) return s == null ? '' : String(s);
  const el = _rtParse(String(s).replace(/<br\s*\/?>/gi, '\n'));
  return el ? el.textContent : '';
}
// แสดงผลข้อความ CC/PE/Dx/Plan (รองรับทั้งข้อความเดิมและแบบจัดรูปแบบ)
function RichText({ value, style, className }) {
  if (!value) return null;
  if (!isRichText(value)) return <span className={className} style={{ whiteSpace: 'pre-wrap', ...(style || {}) }}>{value}</span>;
  return <span className={'rt ' + (className || '')} style={style} dangerouslySetInnerHTML={{ __html: rtSerialize(_rtParse(value)) }} />;
}
// ช่องพิมพ์ที่จัดรูปแบบได้ — แถบเครื่องมือโผล่ตอนกำลังพิมพ์ (ไม่รก) · Ctrl+B = ตัวหนา · วางข้อความ = ข้อความล้วน
function RichTextArea({ value, onChange, placeholder, rows = 2, autoFocus }) {
  const ref = useRef(null);
  const [focus, setFocus] = useState(false);
  const lastOut = useRef(null);
  const toEditor = (v) => (isRichText(v) ? rtSerialize(_rtParse(v)) : rtEsc(v || '').replace(/\n/g, '<br>'));
  // ค่าจากภายนอกเปลี่ยน (เปิดเคสใหม่/โหลดร่าง) → เขียนลง editor (ไม่ทับตอนที่เรากำลังพิมพ์เอง)
  useEffect(() => {
    const el = ref.current; if (!el) return;
    if (value === lastOut.current) return;
    el.innerHTML = toEditor(value);
    lastOut.current = value;
  }, [value]);
  useEffect(() => { if (autoFocus && ref.current) ref.current.focus(); }, []);
  const emit = () => {
    const el = ref.current; if (!el) return;
    const out = rtNormalize(el.innerHTML);
    lastOut.current = out;
    onChange && onChange(out);
  };
  const cmd = (name, arg) => {
    const el = ref.current; if (!el) return;
    el.focus();
    try { document.execCommand('styleWithCSS', false, true); } catch (e) {}
    document.execCommand(name, false, arg);
    emit();
  };
  const tb = (label, title, fn, style) => (
    <button type="button" className="rt-btn" title={title} style={style}
      onMouseDown={(e) => { e.preventDefault(); fn(); }}>{label}</button>
  );
  return (
    <div className={'rt-wrap' + (focus ? ' focused' : '')}>
      <div className="rt-toolbar" aria-hidden={!focus}>
        {tb(<b>B</b>, 'ตัวหนา (Ctrl+B)', () => cmd('bold'))}
        <span className="rt-sep" />
        {RT_SIZES.map(([k, n, th, px]) => tb(<span style={{ fontSize: px, fontWeight: 700, lineHeight: 1 }}>ก</span>, `ขนาด${th}`, () => cmd('fontSize', n), { width: 22 }))}
        <span className="rt-sep" />
        {Object.keys(RT_HL).map((k) => tb('', `ไฮไลต์${RT_HL_TH[k]}`, () => cmd('hiliteColor', RT_HL[k]), { background: RT_HL[k], width: 18 }))}
        <span className="rt-sep" />
        {Object.keys(RT_TEXT).map((k) => tb(<span style={{ color: RT_TEXT[k], fontWeight: 800 }}>A</span>, `ตัวอักษรสี${RT_TEXT_TH[k]}`, () => cmd('foreColor', RT_TEXT[k])))}
        <span className="rt-sep" />
        {tb('ล้าง', 'ล้างรูปแบบของข้อความที่เลือก', () => { cmd('removeFormat'); cmd('hiliteColor', 'transparent'); }, { fontSize: 11, padding: '0 6px', width: 'auto' })}
      </div>
      <div ref={ref} className="textarea rt-edit" contentEditable suppressContentEditableWarning
        data-placeholder={placeholder || ''} style={{ minHeight: rows * 22 + 18 }}
        onFocus={() => setFocus(true)} onBlur={() => { setFocus(false); emit(); }}
        onInput={emit}
        onPaste={(e) => { e.preventDefault(); const t = (e.clipboardData || window.clipboardData).getData('text/plain'); document.execCommand('insertText', false, t); }} />
    </div>
  );
}

// ════════ เบอร์โทรหลายเบอร์ของเจ้าของ ════════
// owner.phone = เบอร์หลัก (ใช้ส่ง SMS/ค้นหา/จับบ้านเดียวกัน — ทุกระบบเดิมใช้ต่อได้)
// owner.altPhones = [{ phone, label }] เบอร์อื่น (เช่น แม่, ที่ทำงาน) — ข้อมูลเก่าไม่มีช่องนี้ = มีเบอร์เดียว
const phoneDigits = (x) => String(x || '').replace(/\D/g, '');
function fmtPhone(x) {
  const d = phoneDigits(x);
  if (/^0\d{9}$/.test(d)) return `${d.slice(0, 3)}-${d.slice(3, 6)}-${d.slice(6)}`;
  if (/^0\d{8}$/.test(d)) return `${d.slice(0, 2)}-${d.slice(2, 5)}-${d.slice(5)}`;
  return String(x || '');
}
// ทุกเบอร์ของเจ้าของ (เบอร์หลักก่อน · ตัดเบอร์ว่าง/ซ้ำ)
function ownerPhones(owner) {
  const o = owner || {}; const seen = new Set(); const out = [];
  const add = (phone, label, primary) => { const d = phoneDigits(phone); if (d.length < 6 || seen.has(d)) return; seen.add(d); out.push({ phone: String(phone).trim(), label: String(label || '').trim(), primary }); };
  add(o.phone, '', true);
  (Array.isArray(o.altPhones) ? o.altPhones : []).forEach((p) => add(p && p.phone, p && p.label, false));
  return out;
}
const ownerPhoneDigits = (owner) => ownerPhones(owner).map((p) => phoneDigits(p.phone));
// ล้างช่องที่กรอก → { phone, altPhones } พร้อมเก็บ (ช่องว่างหาย · ถ้าเบอร์หลักว่างแต่มีเบอร์อื่น เลื่อนขึ้นมาเป็นเบอร์หลัก)
function cleanOwnerPhones(primary, alts) {
  const list = [{ phone: primary, label: '' }, ...(alts || [])].map((p) => ({ phone: String((p && p.phone) || '').trim(), label: String((p && p.label) || '').trim() })).filter((p) => p.phone);
  const seen = new Set(); const uniq = list.filter((p) => { const d = phoneDigits(p.phone); if (!d || seen.has(d)) return false; seen.add(d); return true; });
  return { phone: uniq[0] ? uniq[0].phone : '', altPhones: uniq.slice(1) };
}

// ช่องกรอกเบอร์หลายเบอร์ — เบอร์หลัก + "+ เพิ่มเบอร์" (ใส่ชื่อกำกับได้ เช่น แม่/ที่ทำงาน)
function PhoneListInput({ phone, altPhones, onChange, autoFocus, max = 4 }) {
  const alts = altPhones || [];
  const setAlt = (i, k, v) => onChange(phone, alts.map((p, j) => (j === i ? { ...p, [k]: v } : p)));
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
      <input className="input" value={phone || ''} autoFocus={autoFocus} inputMode="tel" placeholder="08x-xxx-xxxx"
        onChange={(e) => onChange(e.target.value, alts)} />
      {alts.map((p, i) => (
        <div key={i} style={{ display: 'flex', gap: 6, alignItems: 'center' }}>
          <input className="input" style={{ flex: 1.3 }} value={p.phone || ''} inputMode="tel" placeholder={`เบอร์ที่ ${i + 2}`} onChange={(e) => setAlt(i, 'phone', e.target.value)} />
          <input className="input" style={{ flex: 1 }} value={p.label || ''} placeholder="ของใคร เช่น แม่" onChange={(e) => setAlt(i, 'label', e.target.value)} />
          <button type="button" className="btn btn-icon" title="ลบเบอร์นี้" style={{ color: 'var(--blush-deep)', fontSize: 18, lineHeight: 1 }}
            onClick={() => onChange(phone, alts.filter((_, j) => j !== i))}>×</button>
        </div>
      ))}
      {alts.length < max - 1 ? (
        <button type="button" className="btn btn-sm" style={{ alignSelf: 'flex-start', fontSize: 12, color: 'var(--navy)' }}
          onClick={() => onChange(phone, [...alts, { phone: '', label: '' }])}>+ เพิ่มเบอร์</button>
      ) : null}
      {alts.length ? <span style={{ fontSize: 11, color: 'var(--ink-faint)' }}>เบอร์แรก = เบอร์หลัก (ใช้ส่ง SMS เตือนนัด)</span> : null}
    </div>
  );
}
// แสดงทุกเบอร์ แตะเพื่อโทร (มือถือ/แท็บเล็ต)
function PhoneLinks({ owner, size = 13, gap = 6, wrap = true }) {
  const list = ownerPhones(owner);
  if (!list.length) return <span style={{ color: 'var(--ink-faint)' }}>— ไม่มีเบอร์ —</span>;
  return (
    <span style={{ display: 'inline-flex', flexWrap: wrap ? 'wrap' : 'nowrap', gap, alignItems: 'center' }}>
      {list.map((p) => (
        <a key={p.phone} href={`tel:${phoneDigits(p.phone)}`} className="appt-phone" style={{ fontSize: size }} onClick={(e) => e.stopPropagation()}
          title={p.primary ? 'เบอร์หลัก · แตะเพื่อโทร' : `${p.label || 'เบอร์สำรอง'} · แตะเพื่อโทร`}>
          📞 {fmtPhone(p.phone)}{p.label ? <span style={{ fontWeight: 500, opacity: .75 }}> ({p.label})</span> : null}
        </a>
      ))}
    </span>
  );
}

// ════════ เครื่องคิดเลข (ป้อปอัพกลางจอ ปุ่ม 🧮 มุมขวาล่าง + แบบวางไว้ข้างจอในหน้าบันทึกตรวจ) ════════
// คิดแบบเครื่องคิดเลขทั่วไปแต่ถูกลำดับ (× ÷ ก่อน + −) · ไม่ใช้ eval · ปัดทศนิยมกัน 0.1+0.2 = 0.30000000004
const calcRound = (x) => parseFloat(Number(x).toPrecision(12));   // ตัดเศษทศนิยมลอย (0.1+0.2) โดยไม่ทำเลขใหญ่เพี้ยน
const CALC_OPS = ['+', '−', '×', '÷'];
function calcTokens(s) {
  const out = []; let num = '';
  for (const ch of s) {
    if (CALC_OPS.includes(ch)) { if (num !== '') out.push(num); out.push(ch); num = ''; }
    else num += ch;
  }
  if (num !== '') out.push(num);
  while (out.length && CALC_OPS.includes(out[out.length - 1])) out.pop();
  return out;
}
function calcEval(s) {
  const t = calcTokens(s);
  if (!t.length) return null;
  const vals = [parseFloat(t[0])];
  const ops = [];
  for (let i = 1; i < t.length; i += 2) {
    const op = t[i], v = parseFloat(t[i + 1]);
    if (isNaN(v)) break;
    if (op === '×') vals[vals.length - 1] *= v;
    else if (op === '÷') { if (v === 0) return { error: 'หารด้วย 0 ไม่ได้' }; vals[vals.length - 1] /= v; }
    else { ops.push(op); vals.push(v); }
  }
  let r = vals[0];
  ops.forEach((op, i) => { r = op === '+' ? r + vals[i + 1] : r - vals[i + 1]; });
  if (!isFinite(r)) return { error: 'คำนวณไม่ได้' };
  return { value: calcRound(r) };
}
function calcFmt(n) {
  if (n == null) return '';
  const [i, d] = String(n).split('.');
  return Number(i).toLocaleString('en-US') + (d != null ? '.' + d : '');
}
function calcFmtExpr(s) { return s.replace(/\d+(\.\d*)?/g, (m) => { const [i, d] = m.split('.'); return Number(i).toLocaleString('en-US') + (d != null ? '.' + d : ''); }); }

// สถานะเครื่องคิดเลขแบบ reducer: กดถี่แค่ไหนก็คิดจากค่าล่าสุดเสมอ (ไม่อ่านค่าเก่าค้าง)
// s = นิพจน์ที่กำลังพิมพ์ เช่น "1200+350×2" · done = ผลหลังกด = { expr, value } หรือ { expr, error }
function calcReduce(st, k) {
  const { s, done } = st;
  const lastNum = (x) => { const m = x.match(/[\d.]*$/); return m ? m[0] : ''; };
  if (k === 'AC') return { s: '', done: null };
  if (k === '⌫') return done ? { s: done.value != null ? s : '', done: null } : { s: s.slice(0, -1), done: null };
  if (k === '=') {
    const r = calcEval(s);
    if (!r) return st;
    return r.error ? { s: '', done: { expr: s, error: r.error } } : { s: String(r.value), done: { expr: s, value: r.value } };
  }
  if (CALC_OPS.includes(k)) {
    if (!s) return st;
    return { s: CALC_OPS.includes(s.slice(-1)) ? s.slice(0, -1) + k : s + k, done: null };
  }
  if (k === '%') {
    // แบบเครื่องคิดเลขมือถือ: 750 − 10% = 750 − 75 (ลด 10%) · 200 × 10% = 200 × 0.1 · 10% เฉยๆ = 0.1
    const n = lastNum(s); if (!n) return st;
    const before = s.slice(0, s.length - n.length), op = before.slice(-1);
    const left = (op === '+' || op === '−') ? calcEval(before.slice(0, -1)) : null;
    const v = left && left.value != null ? left.value * parseFloat(n) / 100 : parseFloat(n) / 100;
    return { s: before + String(calcRound(v)), done: null };
  }
  // ตัวเลข / จุด — เพิ่งกด = แล้วพิมพ์เลขต่อ = เริ่มโจทย์ใหม่
  const base = done ? '' : s;
  const n = lastNum(base);
  if (k === '.') return n.includes('.') ? { s: base, done: null } : { s: base + (n === '' ? '0.' : '.'), done: null };
  if (n === '0') return { s: base.slice(0, -1) + k, done: null };
  if (n.replace('.', '').length >= 12) return { s: base, done: null };
  return { s: base + k, done: null };
}

function Calculator({ variant = 'popup', onClose, keyboardActive = true }) {
  const [st, dispatch] = React.useReducer(calcReduce, { s: '', done: null });
  const { s, done } = st;
  const [copied, setCopied] = useState(false);
  const live = s ? calcEval(s) : null;
  // เอฟเฟกต์ตอนกด: ปุ่มยุบ-เด้ง + วงแสง และตัวเลขบนจอเด้งเบาๆ (คลิกหรือพิมพ์จากคีย์บอร์ดก็เด้ง)
  const keysRef = useRef(null), valRef = useRef(null);
  // ใช้ data-fx แทน className — React เขียน className ทับตอนปุ่มเครื่องหมายเปลี่ยนสี ทำให้เอฟเฟกต์ขาดกลางทาง
  const replay = (el, fx) => { if (!el) return; el.removeAttribute('data-fx'); void el.offsetWidth; el.setAttribute('data-fx', fx); };
  const press = (k) => {
    setCopied(false); dispatch(k);
    const btn = keysRef.current && Array.from(keysRef.current.children).find((b) => b.dataset.k === k);
    replay(btn, 'pressed'); replay(valRef.current, 'bump');
  };
  // คีย์บอร์ด: ป้อปอัพ = ตลอดตอนเปิด · แบบวางข้างจอ = เฉพาะตอนเมาส์อยู่บนเครื่องคิดเลข (ไม่แย่งพิมพ์ช่องอื่น)
  const pressRef = useRef(press); pressRef.current = press;
  useEffect(() => {
    if (!keyboardActive) return undefined;
    const fn = (e) => {
      const tg = e.target, tag = (tg && tg.tagName) || '';
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || (tg && tg.isContentEditable)) return;
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      const map = { '*': '×', 'x': '×', 'X': '×', '/': '÷', '-': '−', '+': '+', 'Enter': '=', '=': '=', 'Backspace': '⌫', 'Delete': 'AC', '%': '%', '.': '.', ',': '.' };
      let k = /^\d$/.test(e.key) ? e.key : map[e.key];
      if (e.key === 'Escape') { if (onClose && variant === 'popup') { onClose(); e.preventDefault(); } return; }
      if (!k) return;
      e.preventDefault();
      pressRef.current(k);
    };
    window.addEventListener('keydown', fn);
    return () => window.removeEventListener('keydown', fn);
  }, [keyboardActive, onClose, variant]);

  const result = done ? done.value : (live && !live.error ? live.value : null);
  const copy = () => {
    if (result == null) return;
    const txt = String(result);
    try { navigator.clipboard.writeText(txt).then(() => { setCopied(true); setTimeout(() => setCopied(false), 1400); }); } catch (e) {}
  };
  const keys = [
    ['AC', 'fn'], ['⌫', 'fn'], ['%', 'fn'], ['÷', 'op'],
    ['7'], ['8'], ['9'], ['×', 'op'],
    ['4'], ['5'], ['6'], ['−', 'op'],
    ['1'], ['2'], ['3'], ['+', 'op'],
    ['0', 'zero'], ['.'], ['=', 'eq'],
  ];
  const lastOp = CALC_OPS.includes(s.slice(-1)) ? s.slice(-1) : null;
  return (
    <div className={'calc calc-' + variant}>
      <div className="calc-top">
        <span className="calc-title">🐾 เครื่องคิดเลข</span>
        {onClose ? <button className="calc-x" onClick={onClose} aria-label="ปิด">×</button> : null}
      </div>
      <div className="calc-screen" onClick={copy} title={result != null ? 'กดเพื่อคัดลอกผลลัพธ์' : ''}>
        <div className="calc-expr">{done ? calcFmtExpr(done.expr) + ' =' : (s ? calcFmtExpr(s) : ' ')}</div>
        <div ref={valRef} className={'calc-val' + (done ? ' is-done' : '')}>
          {done && done.error ? <span className="calc-err">{done.error}</span>
            : result != null ? calcFmt(result) : (s ? calcFmtExpr(s) : '0')}
        </div>
        <div className="calc-hint">{copied ? '✓ คัดลอกแล้ว' : result != null ? 'แตะจอเพื่อคัดลอก' : ' '}</div>
      </div>
      <div className="calc-keys" ref={keysRef}>
        {keys.map(([k, kind]) => (
          <button key={k} type="button" data-k={k} onAnimationEnd={(e) => { if (e.animationName === 'calcRing') e.currentTarget.removeAttribute('data-fx'); }} className={'calc-key' + (kind ? ' k-' + kind : '') + (kind === 'op' && lastOp === k ? ' on' : '')}
            onClick={() => press(k)}>{k}</button>
        ))}
      </div>
    </div>
  );
}

// ปุ่ม 🧮 ลอยมุมขวาล่าง (เหนือปุ่มธีม) → เครื่องคิดเลขป้อปอัพกลางจอ ใช้ได้ทุกหน้า
function CalcFloat() {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button className="calc-fab no-print" onClick={() => setOpen((v) => !v)} title="เครื่องคิดเลข" aria-label="เครื่องคิดเลข">🧮</button>
      {open ? (
        <div className="calc-veil no-print" onMouseDown={(e) => { if (e.target === e.currentTarget) setOpen(false); }}>
          <Calculator variant="popup" onClose={() => setOpen(false)} />
        </div>
      ) : null}
    </>
  );
}

// แบบวางไว้ข้างจอ (หน้าบันทึกตรวจ ใต้ประวัติ) — ย่อ/ขยายได้ จำค่าไว้ต่อเครื่อง
const CALC_DOCK_KEY = 'wnvet_calc_dock';
function CalcDock() {
  const [open, setOpen] = useState(() => { try { return localStorage.getItem(CALC_DOCK_KEY) !== 'closed'; } catch (e) { return true; } });
  const [hover, setHover] = useState(false);
  const toggle = () => setOpen((v) => { try { localStorage.setItem(CALC_DOCK_KEY, v ? 'closed' : 'open'); } catch (e) {} return !v; });
  if (!open) {
    return <button className="calc-dock-bar no-print" onClick={toggle}>🧮 เครื่องคิดเลข <span style={{ opacity: .6 }}>▾</span></button>;
  }
  return (
    <div className="calc-dock no-print" onMouseEnter={() => setHover(true)} onMouseLeave={() => setHover(false)}>
      <Calculator variant="dock" onClose={toggle} keyboardActive={hover} />
    </div>
  );
}

// ════════ เงินเข้าลิ้นชักรายวัน แยกช่องทาง (ไว้เช็คเงินสดกับเวชระเบียน) ════════
// = ใบเสร็จของวันนั้นทุกชนิด (OPD + เพ็ทช้อป) โดยหักมัดจำแอดมิดที่เคยรับไปแล้ว
//   + มัดจำแอดมิดที่ "รับในวันนั้น" (ทั้งเคสที่ยังนอนอยู่ และเคสที่จำหน่ายแล้ว — เก็บไว้ใน receipt.deposits)
// ช่องทางในระบบมีหลายสะกด (โอน/โอนเงิน, บัตร/บัตรเครดิต) → รวมเป็น 3 กลุ่ม
function normPayMethod(m) {
  const s = String(m || '');
  if (s.includes('โอน')) return 'โอน';
  if (s.includes('บัตร')) return 'บัตร';
  return 'เงินสด';
}
function moneyInOfDay(date, receipts, admitted) {
  const by = { 'เงินสด': 0, 'โอน': 0, 'บัตร': 0 };
  let deposits = 0, shop = 0, prior = 0;
  const addDep = (p) => {
    if (!p || p.date !== date) return;
    const a = Number(p.amount) || 0;
    by[normPayMethod(p.method)] += a; deposits += a;
  };
  (receipts || []).forEach((r) => {
    (r.deposits || []).forEach(addDep);
    if (r.date !== date) return;
    const pre = (r.deposits || []).reduce((s, p) => s + (Number(p.amount) || 0), 0);
    prior += (r.deposits || []).filter((p) => p.date !== date).reduce((s, p) => s + (Number(p.amount) || 0), 0);
    by[normPayMethod(r.method)] += (Number(r.total) || 0) - pre;
    if (r.type === 'shop') shop += Number(r.total) || 0;
  });
  (admitted || []).forEach((a) => (a.payments || []).forEach(addDep));
  return { by, total: by['เงินสด'] + by['โอน'] + by['บัตร'], deposits, shop, prior };
}
// แถบสรุป เงินสด / โอน / บัตร — ใช้ทั้งการ์ดหน้า OPD และประวัติรายวัน
function MoneyInBreakdown({ m, revenue, light }) {
  if (!m) return null;
  const parts = [['💵', 'เงินสด'], ['📲', 'โอน'], ['💳', 'บัตร']].filter(([, k]) => k !== 'บัตร' || m.by[k]);
  const diff = Math.round(m.total) !== Math.round(revenue || 0);
  const notes = [m.shop ? `เพ็ทช้อป ${fmtB(m.shop)}` : '', m.deposits ? `รับมัดจำแอดมิด ${fmtB(m.deposits)}` : '', m.prior ? `หักมัดจำที่รับไว้วันก่อน ${fmtB(m.prior)}` : ''].filter(Boolean).join(' · ');
  return (
    <div title="เงินที่รับเข้ามาจริงวันนี้ แยกตามช่องทาง — ไว้นับเงินสดในลิ้นชักให้ตรง" style={{ marginTop: 6, paddingTop: 6, borderTop: `1px solid ${light ? 'rgba(255,255,255,.25)' : 'var(--line)'}`, fontSize: 12.5, lineHeight: 1.55 }}>
      {parts.map(([ic, k]) => (
        <div key={k} style={{ display: 'flex', justifyContent: 'space-between', gap: 10 }}>
          <span>{ic} {k}</span><b>{fmtB(m.by[k])}</b>
        </div>
      ))}
      {diff ? <div style={{ fontSize: 11, opacity: .8, marginTop: 2 }}>รับจริงรวม {fmtB(m.total)}{notes ? ` (${notes})` : ''}</div> : null}
    </div>
  );
}

Object.assign(window, { Icon, Modal, useToasts, Field, QtyInput, DeceasedTag, SPECIES_EMOJI, TYPE_CHIP, fmtB, todayTH, dateTH, timeNow, calcAge, todayISO, imageToDataURL, CountUp, celebrate, playDing, ConfettiLayer, getFestival, FestivalFloat, ThemeToggle, InstallPrompt, isStandalone, normPayMethod, moneyInOfDay, MoneyInBreakdown, Calculator, CalcFloat, CalcDock, calcEval, phoneDigits, fmtPhone, ownerPhones, ownerPhoneDigits, cleanOwnerPhones, PhoneListInput, PhoneLinks, RichText, RichTextArea, richToPlain, isRichText, rtNormalize });
