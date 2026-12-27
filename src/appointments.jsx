// ── Appointment System — Calendar + List + Forms ────────────
var { useState, useEffect, useRef, useMemo, useCallback } = React;

const THAI_MONTHS = ['มกราคม','กุมภาพันธ์','มีนาคม','เมษายน','พฤษภาคม','มิถุนายน','กรกฎาคม','สิงหาคม','กันยายน','ตุลาคม','พฤศจิกายน','ธันวาคม'];
const THAI_MONTHS_SHORT = ['ม.ค.','ก.พ.','มี.ค.','เม.ย.','พ.ค.','มิ.ย.','ก.ค.','ส.ค.','ก.ย.','ต.ค.','พ.ย.','ธ.ค.'];
const DAYS_SHORT = ['อา','จ','อ','พ','พฤ','ศ','ส'];
const APPT_TYPES = ['ติดตามอาการ','วัคซีน','ตรวจเลือด','ผ่าตัด','อาบน้ำตัดขน','ทำฟัน','ยาถ่ายพยาธิ','อื่นๆ'];
const APPT_COLORS = {
  'ติดตามอาการ': '#E5C97E', 'วัคซีน': '#5E8A93', 'ตรวจเลือด': '#C0685C',
  'ผ่าตัด': '#9B2335', 'อาบน้ำตัดขน': '#3E7D5C', 'ทำฟัน': '#6A4FA0',
  'ยาถ่ายพยาธิ': '#A87B2F', 'อื่นๆ': '#93A0AC',
};
const APPT_CHIP = {
  'ติดตามอาการ': 'chip-butter', 'วัคซีน': 'chip-powder',
  'ตรวจเลือด': 'chip-blush', 'ผ่าตัด': 'chip-alert',
  'อาบน้ำตัดขน': 'chip-mint',
};
// ── ตัวเลือกหมายเหตุด่วน (ตามประเภทนัด) — แตะแล้วเติมลงช่องหมายเหตุ ทำให้ข้อความ SMS เป็นมาตรฐาน ──
// แก้ไข/เพิ่ม/เปลี่ยนสี/เลื่อนตำแหน่งได้จากปุ่ม ⚙️ ในฟอร์มนัด → เก็บใน state.notePresets (sync ทุกเครื่อง)
// ค่าด้านล่างเป็นค่าเริ่มต้น ใช้เมื่อประเภทนั้นยังไม่เคยถูกแก้
const PRESET_COLORS = {
  yellow: { on: '#E0A400', offBg: '#FFF3CC', border: '#E6C25A', text: '#8A6500' },
  blue:   { on: '#3E7CB1', offBg: '#E3EEF7', border: '#9DC1DE', text: '#2C5A82' },
  red:    { on: '#C0392B', offBg: '#FBDED9', border: '#D98B82', text: '#A01F12' },
  green:  { on: '#2E7D5B', offBg: '#DFF2E9', border: '#93CDB2', text: '#1F5C41' },
  purple: { on: '#6A4FA0', offBg: '#ECE6F6', border: '#B8A6DD', text: '#4E3A78' },
  navy:   { on: '#2D4B72', offBg: '#E4EBF4', border: '#9FB4CE', text: '#2D4B72' },
};
const DEFAULT_NOTE_PRESETS = {
  'วัคซีน': [
    // แมว: ชุดลูกแมว (เข็มแรก/2/3) → กระตุ้น/ประจำปี (สัตว์โต)
    { text: 'วัคซีนรวมไข้หัดหวัดแมว เข็มแรก', color: 'yellow' },
    { text: 'วัคซีนรวมไข้หัดหวัดแมว เข็ม 2/3', color: 'yellow' },
    { text: 'วัคซีนรวมไข้หัดหวัดแมว เข็ม 3/3', color: 'yellow' },
    { text: 'วัคซีนรวมไข้หัดหวัดแมว เข็มกระตุ้น', color: 'yellow' },
    { text: 'วัคซีนรวมไข้หัดหวัดแมวประจำปี', color: 'yellow' },
    // สุนัข: ชุดลูกสุนัข → กระตุ้น/ประจำปี
    { text: 'วัคซีนรวม 5 โรคสุนัข เข็มแรก', color: 'blue' },
    { text: 'วัคซีนรวม 5 โรคสุนัข เข็ม 2/3', color: 'blue' },
    { text: 'วัคซีนรวม 5 โรคสุนัข เข็ม 3/3', color: 'blue' },
    { text: 'วัคซีนรวม 5 โรคสุนัข เข็มกระตุ้น', color: 'blue' },
    { text: 'วัคซีนรวม 5 โรคสุนัขประจำปี', color: 'blue' },
    // พิษสุนัขบ้า (ชุดลูกสัตว์ = เข็ม 2/2 · สัตว์โต = ประจำปี)
    { text: 'วัคซีนพิษสุนัขบ้า เข็ม 2/2', color: 'red' },
    { text: 'วัคซีนพิษสุนัขบ้า ประจำปี', color: 'red' },
  ],
};
// แปลง entry เก่า (string) → {text, color} เผื่อข้อมูลเก่าค้างใน state
const normPreset = (p) => typeof p === 'string' ? { text: p, color: 'navy' } : { text: p.text || '', color: p.color || 'navy' };

function dateTHShort(isoDate) {
  if (!isoDate) return '';
  const d = new Date(isoDate + 'T00:00:00');
  return `${d.getDate()} ${THAI_MONTHS_SHORT[d.getMonth()]} ${d.getFullYear() + 543}`;
}

// ── เตรียมหมายเหตุสำหรับ SMS — ใช้ข้อความ "ตามที่กดเลือก/พิมพ์" ตรงๆ (ไม่ย่ออัตโนมัติ) ──
// นัดวัคซีน (vaxOnly): เอาเฉพาะส่วนที่เป็นวัคซีน (ขึ้นต้น "วัคซีน") · ตัดหมายเหตุอื่นทิ้ง (เช่น "+ หยดยา", "ตัดขน")
function noteForSms(note, vaxOnly) {
  if (!note) return '';
  const segs = String(note).split(' และ ').map((s) => s.trim()).filter(Boolean);
  if (!vaxOnly) return segs.join(' และ ');
  const kept = [];
  for (let seg of segs) {
    const plus = seg.indexOf(' + ');        // ตัดข้อความที่พิมพ์ต่อท้ายด้วย " + ..." ออก
    if (plus >= 0) seg = seg.slice(0, plus).trim();
    if (seg.indexOf('วัคซีน') === 0) kept.push(seg);   // เก็บเฉพาะที่เป็นวัคซีน
  }
  return kept.join(' และ ');
}
// วันที่แบบ SMS: "1 กค 70" (ปกติ) หรือ "1/7/70" (สั้นกว่า) — ปี พ.ศ. 2 หลัก
function smsDate(iso, numeric) {
  const p = String(iso || '').split('-').map(Number);
  if (!p[1] || !p[2]) return iso || '';
  const be2 = String((p[0] + 543) % 100).padStart(2, '0');
  return numeric ? `${p[2]}/${p[1]}/${be2}` : `${p[2]} ${THAI_MONTHS_SHORT[p[1] - 1].replace(/\./g, '')} ${be2}`;
}

// ── ย่อชื่อวัคซีนแบบ rule-based (ใช้เมื่อชื่อเต็มยาวเกิน 70 เช่นเลือก 2 ตัว) ──
// ตัด species: "วัคซีนรวมไข้หัดหวัดแมว"/"วัคซีนรวม 5 โรคสุนัข" → "วัคซีนรวม" · "วัคซีนพิษสุนัขบ้า" → "พิษสุนัขบ้า"
const SHORTEN_BASE = [
  ['วัคซีนรวมไข้หัดหวัดแมว', 'วัคซีนรวม'],
  ['วัคซีนรวม 5 โรคสุนัข', 'วัคซีนรวม'],
  ['วัคซีนพิษสุนัขบ้า', 'พิษสุนัขบ้า'],
];
// แยก [ชื่อฐาน, คำท้ายแสดงผล] — เก็บคำเต็ม "เข็มแรก"/"เข็มกระตุ้น" ไว้ก่อน · "ประจำปี"→ประจำปี · "เข็ม X"→X
function splitSuffix(seg) {
  if (seg.endsWith('ประจำปี')) return [seg.slice(0, -('ประจำปี'.length)).trim(), 'ประจำปี'];
  if (seg.endsWith('เข็มกระตุ้น')) return [seg.slice(0, -('เข็มกระตุ้น'.length)).trim(), 'เข็มกระตุ้น'];
  if (seg.endsWith('เข็มแรก')) return [seg.slice(0, -('เข็มแรก'.length)).trim(), 'เข็มแรก'];
  const i = seg.indexOf('เข็ม');
  if (i >= 0) return [seg.slice(0, i).trim(), seg.slice(i + 'เข็ม'.length).trim()];
  return [seg, ''];
}
// ขั้นสุดท้ายเมื่อยังเกิน 70: เปลี่ยนคำท้ายเต็มเป็นเลข — เข็มแรก→1/2 · เข็มกระตุ้น→2/2
const SUFFIX_NUM = [['เข็มกระตุ้น', '2/2'], ['เข็มแรก', '1/2']];
function toNumericSuffix(s) { let x = String(s || ''); for (const [a, b] of SUFFIX_NUM) x = x.split(a).join(b); return x; }
// tight = ตัดเว้นวรรคระหว่างชื่อกับเลขชุด (ใช้เมื่อแบบเว้นวรรคยังเกิน 70)
function shortenDetail(detail, tight) {
  if (!detail) return detail;
  const parsed = detail.split(' และ ').map((s) => {
    let x = s.trim();
    for (const [a, b] of SHORTEN_BASE) if (x.indexOf(a) === 0) { x = (b + x.slice(a.length)).trim(); break; }
    return splitSuffix(x);
  });
  const dsuf = [...new Set(parsed.map((p) => p[1]))];
  const sep = tight ? '' : ' ';
  // หลายตัว + คำท้ายเดียวกัน → ยุบเหลือครั้งเดียวท้ายประโยค: ประจำปี=ติดเสมอ (ตาม spec) · ตัวเลข (เช่น 2/2)=เว้นวรรคก่อน เกินค่อยติด
  if (parsed.length > 1 && dsuf.length === 1 && dsuf[0]) {
    const bases = parsed.map((p) => p[0]);
    return bases.join('และ') + (dsuf[0] === 'ประจำปี' ? '' : sep) + dsuf[0];
  }
  // ตัวเดียว/คำท้ายต่างกัน → "ฐาน{เว้นวรรค}คำท้าย" คั่นด้วย "และ" (ไม่มีเว้นวรรครอบ "และ")
  return parsed.map((p) => p[1] ? `${p[0]}${sep}${p[1]}` : p[0]).join('และ');
}

// สร้าง 1 ข้อความ — สไตล์อบอุ่น: "น้อง{ชื่อ} ถึงนัด{รายละเอียด} {วันที่} นี้นะครับ"
// ลำดับ auto-fit: วันไทย→วันตัวเลข→ตัดท้าย · ถ้าวัคซีนยังเกิน ค่อยย่อชื่อวัคซีน(เว้นวรรค→ติดกัน)
function buildOneMsg(name, isVax, effType, detailFull, date) {
  const detailSpaced = isVax ? shortenDetail(detailFull, false) : detailFull;
  const detailTight = isVax ? shortenDetail(detailFull, true) : detailFull;
  const detailNum = isVax ? toNumericSuffix(detailTight) : detailFull; // ขั้นสุดท้าย: คำท้ายเป็นเลข (เข็มแรก→1/2, กระตุ้น→2/2)
  const bodyOf = (detail) => isVax
    ? 'ฉีด' + (detail || 'วัคซีน')
    : (effType && effType !== 'อื่นๆ') ? effType + (detail ? ' ' + detail : '') : (detail || '');
  const mk = (detail, numericDate, withTail) => {
    let s = `น้อง${name} ถึงนัด${bodyOf(detail)} ${smsDate(date, numericDate)}`;
    if (withTail) s += ' นี้นะครับ';
    return s.replace(/\s+/g, ' ').trim();
  };
  const attempts = [
    mk(detailFull, false, true), mk(detailFull, true, true), mk(detailFull, true, false),       // ชื่อเต็ม + คำเต็ม
    mk(detailSpaced, false, true), mk(detailSpaced, true, true), mk(detailSpaced, true, false), // ย่อชื่อ + คำเต็ม + เว้นวรรค
    mk(detailTight, true, true), mk(detailTight, true, false),                                  // ย่อชื่อ + คำเต็ม + ติดกัน
    mk(detailNum, true, true), mk(detailNum, true, false),                                      // คำท้ายเป็นเลข (เกินจริงๆ)
  ];
  for (const m of attempts) if (m.length <= 70) return m;
  return attempts[attempts.length - 1];
}

// คืน "อาเรย์ข้อความ" 1–2 ข้อความ — แยกคนละหมวด (ฉีดวัคซีน ↔ ยา/อื่นๆ) = คนละข้อความ
// วัคซีนหลายตัว (วัคซีนรวม+พิษ) = รวมอยู่ข้อความเดียว · ตัด " + ..." ที่พิมพ์ต่อท้ายวัคซีนทิ้ง
function buildReminderMsgs(a) {
  const name = a.petName || '';
  const isVaxType = a.type === 'วัคซีน';
  const segs = String(a.note || '').split(' และ ').map((s) => s.trim()).filter(Boolean);
  const vaxSegs = [], otherSegs = [];
  for (const seg of segs) {
    const plus = seg.indexOf(' + ');
    const core = plus >= 0 ? seg.slice(0, plus).trim() : seg;
    if (core.indexOf('วัคซีน') === 0) vaxSegs.push(core);      // เป็นวัคซีน → กลุ่มฉีดวัคซีน
    else otherSegs.push(seg);                                  // อื่นๆ → กลุ่มยา/อื่นๆ
  }
  const msgs = [];
  if (vaxSegs.length) msgs.push(buildOneMsg(name, true, 'วัคซีน', vaxSegs.join(' และ '), a.date));
  if (otherSegs.length) {
    // หมวดอื่น: ถ้านัดเป็น "วัคซีน" ให้เนื้อหาเป็นหมายเหตุล้วน (อื่นๆ) · ถ้าเป็นประเภทอื่นใช้ประเภทนำหน้า
    const effType = isVaxType ? 'อื่นๆ' : a.type;
    msgs.push(buildOneMsg(name, false, effType, otherSegs.join(' และ '), a.date));
  }
  if (!msgs.length) msgs.push(buildOneMsg(name, isVaxType, a.type, '', a.date)); // ไม่มีหมายเหตุ → ข้อความเดียวตามประเภท
  return msgs;
}

// ข้อความเดียว (รวมทุกข้อความด้วยขึ้นบรรทัดใหม่) — เผื่อที่เดิมที่ต้องการสตริงเดียว
function buildReminderMsg(a) { return buildReminderMsgs(a).join('\n'); }

// ข้อความจริงที่จะส่งของนัด — ถ้ามี smsText (เจ้าหน้าที่แก้เอง) ใช้อันนั้น · ไม่งั้นสร้างอัตโนมัติ
function messagesForAppt(a) {
  const custom = a && Array.isArray(a.smsText) ? a.smsText.map((m) => String(m || '').trim()).filter(Boolean) : [];
  return custom.length ? custom : buildReminderMsgs(a);
}

// ── ช่องพรีวิว/แก้ข้อความ SMS ในฟอร์มนัด — โชว์ข้อความที่จะส่ง + ตัวนับ 70 · แก้เองเก็บลง smsText ──
// appt = ออบเจ็กต์นัด (มี petName/type/note/date/smsText) · onChangeSmsText(arr|null) = อัปเดต smsText
function SmsPreviewField({ appt, onChangeSmsText }) {
  const auto = useMemo(() => buildReminderMsgs(appt), [appt.petName, appt.type, appt.note, appt.date]);
  const editing = Array.isArray(appt.smsText) && appt.smsText.filter(Boolean).length > 0;
  const msgs = editing ? appt.smsText : auto;
  const multi = msgs.length > 1;
  const creditsOf = (m) => m.length > 70 ? Math.ceil(m.length / 67) : 1;
  const total = msgs.reduce((s, m) => s + (m.trim() ? creditsOf(m) : 0), 0);
  const setMsgAt = (i, v) => { const base = [...msgs]; base[i] = v; onChangeSmsText(base); };
  return (
    <Field label="ตัวอย่างข้อความ SMS ที่จะส่ง — แก้ได้">
      {multi ? <div style={{ fontSize: 12, fontWeight: 700, color: 'var(--navy)', background: 'var(--navy-soft)', borderRadius: 'var(--radius-sm)', padding: '6px 10px', marginBottom: 7 }}>📨 นัดนี้มี {msgs.length} หมวด → ส่งแยก {msgs.length} ข้อความ</div> : null}
      {msgs.map((m, i) => {
        const len = m.length, over = len > 70, pct = Math.min(100, Math.round((len / 70) * 100));
        return (
          <div key={i} style={{ marginBottom: 9 }}>
            {multi ? <div style={{ fontSize: 11.5, fontWeight: 700, color: 'var(--ink-soft)', marginBottom: 3 }}>ข้อความ {i + 1}/{msgs.length}</div> : null}
            <textarea className="textarea" rows="2" value={m} onChange={(e) => setMsgAt(i, e.target.value)} style={{ minHeight: 52 }} />
            <div style={{ height: 7, borderRadius: 99, background: 'var(--line)', overflow: 'hidden', marginTop: 5 }}>
              <div style={{ height: '100%', width: pct + '%', background: over ? 'var(--blush-deep)' : 'var(--mint-deep)', transition: 'width .15s' }} />
            </div>
            <div style={{ fontSize: 12, fontWeight: 700, marginTop: 3, color: over ? 'var(--blush-deep)' : 'var(--mint-deep)' }}>
              {len}/70 ตัวอักษร · {over ? `${creditsOf(m)} ข้อความ = ${creditsOf(m)} เครดิต (เกิน 70)` : '1 เครดิต ✓'}
            </div>
          </div>
        );
      })}
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8, marginTop: 2 }}>
        <span style={{ fontSize: 11.5, color: 'var(--ink-faint)' }}>
          {editing ? '✏️ แก้ข้อความเอง · กด ↺ หรือแก้ประเภท/หมายเหตุ/วันที่ = กลับเป็นอัตโนมัติ' : `สร้างอัตโนมัติจากหมายเหตุ · รวม ${total} เครดิต`}
        </span>
        {editing ? <button type="button" className="btn btn-sm" style={{ flexShrink: 0, fontSize: 11.5, padding: '3px 9px' }} onClick={() => onChangeSmsText(null)}>↺ กลับไปอัตโนมัติ</button> : null}
      </div>
    </Field>
  );
}

// เลื่อนนัด (วันเปลี่ยน) ทั้งที่เคยส่ง SMS แล้ว → ล้างสถานะส่ง ให้ระบบกลับมาเตือนวันนัดใหม่ได้อีกครั้ง
// (ถ้าไม่ล้าง cron จะข้ามเพราะ reminderSent=true และป้ายยังโชว์ "✓ ส่งแล้ว" ทั้งที่วันใหม่ยังไม่เคยเตือน)
function resetReminderIfMoved(orig, next) {
  if (orig && next && orig.date !== next.date && next.reminderSent) {
    const { reminderSent, reminderSentAt, reminderVia, ...rest } = next;
    return rest;
  }
  return next;
}

// ── ข้อความสำเร็จรูป (template) สำหรับหน้าส่ง SMS เอง — แตะเพื่อใส่ + แก้/เพิ่มเองได้ (sync คลาวด์) ──
const DEFAULT_SMS_PRESETS = [
  'ยาของน้องพร้อมแล้ว แวะรับได้เลยนะครับ',
  'ผลตรวจออกแล้ว ติดต่อกลับคลินิกได้เลยครับ',
  'ถึงกำหนดนัดของน้องแล้วนะครับ',
  'ขอบคุณที่ใช้บริการวังน้อยสัตวแพทย์ครับ',
];
function SmsTemplateField({ presets, onPick, onSavePresets }) {
  const list = (presets || []).map((p) => typeof p === 'string' ? p : (p && p.text) || '').filter(Boolean);
  const [editing, setEditing] = useState(null); // null=ปิด | array=กำลังแก้
  const miniBtn = { padding: '0 6px', height: 16, lineHeight: '14px', fontSize: 9, border: '1px solid var(--line)', borderRadius: 4, background: '#fff', cursor: 'pointer', color: 'var(--ink-soft)' };
  if (editing) {
    const rows = editing;
    const setRow = (i, v) => setEditing(rows.map((r, j) => j === i ? v : r));
    const move = (i, d) => { const j = i + d; if (j < 0 || j >= rows.length) return; const n = [...rows]; const t = n[i]; n[i] = n[j]; n[j] = t; setEditing(n); };
    return (
      <Field label="แก้ไขข้อความสำเร็จรูป">
        <div style={{ display: 'flex', flexDirection: 'column', gap: 8, border: '1.5px dashed var(--navy)', borderRadius: 'var(--radius-sm)', padding: '11px 13px', background: 'var(--paper)' }}>
          {rows.map((r, i) => (
            <div key={i} style={{ display: 'flex', gap: 7, alignItems: 'flex-start' }}>
              <div style={{ display: 'flex', flexDirection: 'column', gap: 2, flexShrink: 0, paddingTop: 3 }}>
                <button type="button" disabled={i === 0} onClick={() => move(i, -1)} style={{ ...miniBtn, opacity: i === 0 ? .35 : 1 }}>▲</button>
                <button type="button" disabled={i === rows.length - 1} onClick={() => move(i, 1)} style={{ ...miniBtn, opacity: i === rows.length - 1 ? .35 : 1 }}>▼</button>
              </div>
              <textarea className="textarea" style={{ flex: 1, minHeight: 44, fontSize: 13 }} value={r} onChange={(e) => setRow(i, e.target.value)} placeholder="พิมพ์ข้อความสำเร็จรูป..." />
              <button type="button" onClick={() => setEditing(rows.filter((_, j) => j !== i))} style={{ background: 'none', border: 'none', color: 'var(--blush-deep)', fontSize: 15, cursor: 'pointer', padding: '3px 4px', flexShrink: 0 }} title="ลบ">✕</button>
            </div>
          ))}
          <button type="button" className="btn btn-sm" style={{ alignSelf: 'flex-start' }} onClick={() => setEditing([...rows, ''])}>+ เพิ่มข้อความ</button>
          <div style={{ display: 'flex', gap: 8, justifyContent: 'flex-end' }}>
            <button type="button" className="btn btn-sm" onClick={() => setEditing(null)}>ยกเลิก</button>
            <button type="button" className="btn btn-primary btn-sm" onClick={() => { const clean = rows.map((r) => String(r || '').trim()).filter(Boolean); onSavePresets && onSavePresets(clean); setEditing(null); }}>💾 บันทึก</button>
          </div>
        </div>
      </Field>
    );
  }
  return (
    <Field label="ข้อความสำเร็จรูป — แตะเพื่อใส่">
      <div style={{ display: 'flex', gap: 7, flexWrap: 'wrap', alignItems: 'center' }}>
        {list.map((t, i) => (
          <button key={i} type="button" onClick={() => onPick(t)} title={t}
            style={{ padding: '6px 12px', borderRadius: 'var(--radius-sm)', border: '1.5px solid var(--powder-deep)', background: 'var(--powder-soft)', color: 'var(--powder-deep)', fontWeight: 600, fontSize: 12.5, cursor: 'pointer' }}>
            {t.length > 30 ? t.slice(0, 30) + '…' : t}
          </button>
        ))}
        {onSavePresets ? (
          <button type="button" className="btn btn-sm" style={{ fontSize: 11.5, padding: '3px 9px', color: 'var(--ink-soft)' }}
            onClick={() => setEditing(list.length ? [...list] : [''])}>⚙️ แก้ไข</button>
        ) : null}
      </div>
    </Field>
  );
}

// ── Modal ส่ง SMS: แก้เบอร์/ข้อความได้ก่อนส่ง (ใช้ทั้งเตือนนัด และส่งเอง) ──
// ถ้าส่ง appt เข้ามา → โหมดแก้นัด: แก้ประเภท/หมายเหตุ/วันที่ได้ในนี้เลย ข้อความ SMS สร้างใหม่อัตโนมัติ
//   · onSaveAppt(draft) = บันทึกนัด (ลิงก์ทั้งนัดหมาย + OPD) · onSend(phone,msg,draft) = ส่ง (บันทึกนัดด้วย)
function SmsComposerModal({ title, initPhone, initMsg, appt, notePresets, onSavePresets, onSaveAppt, smsPresets, onSaveSmsPresets, onClose, onSend }) {
  const editMode = !!appt;
  const [draft, setDraft] = useState(appt ? { ...appt } : null);
  const [phone, setPhone] = useState(initPhone || (appt && appt.phone) || '');
  // msgs = อาเรย์ข้อความ · เริ่มจากข้อความที่แก้เอง (smsText) ถ้ามี ไม่งั้นสร้างอัตโนมัติ
  const [msgs, setMsgs] = useState(() => editMode ? messagesForAppt(appt) : [initMsg || '']);

  // โหมดแก้นัด: เปลี่ยนประเภท/หมายเหตุ/วันที่ แล้วสร้างข้อความใหม่ — แต่ข้าม mount แรก (คงข้อความที่แก้เองไว้)
  const mounted = useRef(false);
  useEffect(() => {
    if (!editMode) return;
    if (!mounted.current) { mounted.current = true; return; }
    setMsgs(buildReminderMsgs(draft));
  }, [editMode, draft && draft.type, draft && draft.note, draft && draft.date, draft && draft.petName]);

  const clean = phone.replace(/[^0-9+]/g, '');
  // แก้ข้อความในช่อง → อัปเดตพรีวิว + เก็บลง draft.smsText (โหมดแก้นัด) ให้บันทึก/ส่งอัตโนมัติใช้ตาม
  const setMsgAt = (i, v) => {
    const next = msgs.map((m, j) => j === i ? v : m);
    setMsgs(next);
    if (editMode) setDraft((d) => d ? { ...d, smsText: next } : d);
  };
  // นับเครดิต: ไทย 1 ข้อความ = 70 ตัว · เกินคิด 67 ตัว/ท่อน · รวมทุกข้อความ
  const creditsOf = (m) => m.length > 70 ? Math.ceil(m.length / 67) : 1;
  const totalCredits = msgs.reduce((s, m) => s + (m.trim() ? creditsOf(m) : 0), 0);
  const canSend = msgs.some((m) => m.trim());
  const copyAll = () => { try { navigator.clipboard && navigator.clipboard.writeText(msgs.filter((m) => m.trim()).join('\n\n')); } catch (e) {} };
  const copyOne = (m) => { try { navigator.clipboard && navigator.clipboard.writeText(m); } catch (e) {} };

  // ── ส่งจริงผ่าน SMS2PRO (server ถือ key) — ยืนยันก่อนเพราะใช้เครดิตจริง ──
  const [sending, setSending] = useState(false);
  const doSend = async () => {
    const list = msgs.map((m) => m.trim()).filter(Boolean);
    if (!list.length) return;
    if (!clean) { alert('กรุณากรอกเบอร์โทร'); return; }
    const credits = list.reduce((s, m) => s + creditsOf(m), 0);
    if (!window.confirm(`ส่ง SMS ${list.length} ข้อความ (${credits} เครดิต) ไปที่ ${clean} ผ่าน WangNoiVet?`)) return;
    setSending(true);
    let result;
    try {
      const resp = await fetch('/api/send-sms', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ phone: clean, messages: list }),
      });
      const data = await resp.json().catch(() => ({}));
      if (resp.ok && data.ok) {
        result = { ok: true, sent: data.sent };
      } else {
        // ดึงสาเหตุจริงจาก SMS2PRO (เช่น "Invalid Phone Number Format") มาโชว์แทนแค่รหัส
        const fail = Array.isArray(data.results) ? data.results.find((r) => !r.ok) : null;
        const reason = (fail && fail.body && (fail.body.system_message || fail.body.message))
          || data.error || `ส่งไม่สำเร็จ (${resp.status})`;
        result = { ok: false, error: reason, data };
      }
    } catch (e) {
      result = { ok: false, error: 'เชื่อมต่อไม่ได้: ' + e.message };
    } finally {
      setSending(false);
    }
    onSend(clean, list, draft, result);
  };

  // แก้ประเภท/หมายเหตุ/วันที่ → ล้าง smsText เดิม (ให้ข้อความสร้างใหม่ตามฟิลด์ ไม่ค้างข้อความเก่า)
  const setField = (patch) => setDraft((d) => ({ ...d, ...patch, ...(('type' in patch || 'note' in patch || 'date' in patch) ? { smsText: undefined } : {}) }));
  // ปุ่มนัดเร็ว — นับจากวันนี้แบบ local (ไม่ใช้ toISOString กันวันเพี้ยน UTC+7)
  const setDateFromToday = (addDays, addYears) => {
    const t = new Date();
    const d = new Date(t.getFullYear() + (addYears || 0), t.getMonth(), t.getDate() + (addDays || 0));
    setField({ date: `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}` });
  };
  const quickDateBtn = { padding: '5px 11px', borderRadius: 'var(--radius-sm)', border: '1.5px solid #F0B97D', background: '#FFF1DF', color: '#B5651D', fontWeight: 700, fontSize: 12, cursor: 'pointer' };
  const multi = msgs.length > 1;

  return (
    <Modal title={title || 'ส่ง SMS'} onClose={onClose} footer={<>
      <button className="btn" onClick={onClose}>ปิด</button>
      {editMode && onSaveAppt ? <button className="btn" onClick={() => { onSaveAppt(resetReminderIfMoved(appt, draft)); onClose(); }}>💾 บันทึกนัด</button> : null}
      <button className="btn" onClick={copyAll}>📋 คัดลอก{multi ? 'ทั้งหมด' : 'ข้อความ'}</button>
      <button className="btn btn-primary" disabled={!canSend || sending} onClick={doSend}>
        {sending ? '⏳ กำลังส่ง...' : `📲 ส่ง SMS${multi ? ` ${msgs.filter((m) => m.trim()).length} ข้อความ` : ''}`}
      </button>
    </>}>
      <div style={{ display: 'flex', flexDirection: 'column', gap: 13 }}>
        <Field label="เบอร์โทร">
          <input className="input" value={phone} onChange={(e) => setPhone(e.target.value)} placeholder="08x-xxx-xxxx" inputMode="tel" />
        </Field>

        {editMode ? (
          <div style={{ border: '1.5px solid var(--line)', borderRadius: 'var(--radius-sm)', padding: '11px 13px', display: 'flex', flexDirection: 'column', gap: 11, background: 'var(--paper)' }}>
            <div style={{ fontWeight: 800, fontSize: 12.5, color: 'var(--navy)' }}>✏️ แก้รายละเอียดนัด — ข้อความ SMS ด้านล่างอัปเดตอัตโนมัติ</div>
            <Field label="วันที่นัด">
              <input className="input" type="date" value={draft.date || ''} onChange={(e) => setField({ date: e.target.value })} />
              <div style={{ display: 'flex', gap: 7, marginTop: 8, flexWrap: 'wrap' }}>
                <button type="button" onClick={() => setDateFromToday(28, 0)} style={quickDateBtn}>+ นัด 4 สัปดาห์</button>
                <button type="button" onClick={() => setDateFromToday(0, 1)} style={quickDateBtn}>+ นัด 1 ปี</button>
              </div>
            </Field>
            <Field label="ประเภทการนัด">
              <div style={{ display: 'flex', gap: 7, flexWrap: 'wrap' }}>
                {APPT_TYPES.map((tp) => (
                  <button key={tp} type="button" onClick={() => setField({ type: tp })} style={{
                    padding: '7px 13px', borderRadius: 'var(--radius-sm)',
                    border: draft.type === tp ? '2px solid var(--navy)' : '1.5px solid var(--line)',
                    background: draft.type === tp ? 'var(--navy-soft)' : '#fff',
                    fontWeight: draft.type === tp ? 700 : 500, fontSize: 13.5,
                    color: draft.type === tp ? 'var(--navy)' : 'var(--ink-soft)', cursor: 'pointer',
                  }}>{tp}</button>
                ))}
              </div>
            </Field>
            <NotePresetField type={draft.type} note={draft.note || ''}
              onChange={(v) => setField({ note: v })}
              notePresets={notePresets} onSavePresets={onSavePresets} rows={2} />
          </div>
        ) : null}

        {/* หน้าส่งเอง: ข้อความสำเร็จรูป แตะแล้วใส่ในช่องข้อความ (ไม่ต้องพิมใหม่) */}
        {!editMode ? (
          <SmsTemplateField
            presets={smsPresets && smsPresets.length ? smsPresets : DEFAULT_SMS_PRESETS}
            onPick={(t) => setMsgs([t])}
            onSavePresets={onSaveSmsPresets} />
        ) : null}

        {multi ? (
          <div style={{ fontSize: 12, fontWeight: 700, color: 'var(--navy)', background: 'var(--navy-soft)', borderRadius: 'var(--radius-sm)', padding: '7px 11px' }}>
            📨 นัดนี้มี {msgs.length} หมวด → ส่งแยก {msgs.length} ข้อความ (คนละ 1 เครดิต)
          </div>
        ) : null}

        {msgs.map((m, i) => {
          const len = m.length, over = len > 70, pct = Math.min(100, Math.round((len / 70) * 100));
          return (
            <Field key={i} label={
              multi ? `ข้อความ ${i + 1}/${msgs.length}` : (editMode ? 'ข้อความ SMS (สร้างอัตโนมัติ · แก้เพิ่มได้)' : 'ข้อความ (แก้ไขได้)')
            }>
              <textarea className="textarea" rows={editMode ? '3' : '5'} value={m} onChange={(e) => setMsgAt(i, e.target.value)} placeholder="พิมพ์ข้อความที่จะส่ง..." />
              <div style={{ marginTop: 6 }}>
                <div style={{ height: 8, borderRadius: 99, background: 'var(--line)', overflow: 'hidden' }}>
                  <div style={{ height: '100%', width: pct + '%', background: over ? 'var(--blush-deep)' : 'var(--mint-deep)', transition: 'width .15s' }} />
                </div>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginTop: 5, gap: 8 }}>
                  <span style={{ fontSize: 12.5, fontWeight: 700, color: over ? 'var(--blush-deep)' : 'var(--mint-deep)' }}>
                    {len}/70 ตัวอักษร · {over ? `${creditsOf(m)} ข้อความ = ${creditsOf(m)} เครดิต (เกิน 70)` : '1 เครดิต ✓'}
                  </span>
                  {multi ? <button type="button" className="btn btn-sm" style={{ flexShrink: 0, fontSize: 11.5, padding: '2px 8px' }} onClick={() => copyOne(m)}>📋 คัดลอก</button> : null}
                </div>
              </div>
            </Field>
          );
        })}

        {multi ? (
          <div style={{ fontSize: 12.5, fontWeight: 800, color: 'var(--ink)', textAlign: 'right' }}>รวม {totalCredits} เครดิต</div>
        ) : null}

        <div style={{ fontSize: 12, color: 'var(--ink-soft)', background: 'var(--paper)', borderRadius: 'var(--radius-sm)', padding: '8px 11px' }}>
          📲 กด "ส่ง SMS" = ส่งเข้าเบอร์จริงทันทีผ่าน WangNoiVet (ใช้เครดิต) · หรือกด "คัดลอก" ไปส่งเองก็ได้
        </div>
      </div>
    </Modal>
  );
}

// ── Mini Calendar ────────────────────────────────────────────
function MiniCalendar({ appointments, selectedDay, onSelectDay }) {
  const [viewDate, setViewDate] = useState(() => {
    const d = new Date(selectedDay + 'T00:00:00');
    return new Date(d.getFullYear(), d.getMonth(), 1);
  });

  const year = viewDate.getFullYear();
  const month = viewDate.getMonth();
  const firstDow = new Date(year, month, 1).getDay();
  const daysInMonth = new Date(year, month + 1, 0).getDate();
  const today = todayISO();

  // Build appointment map for this month
  const apptMap = useMemo(() => {
    const prefix = `${year}-${String(month + 1).padStart(2, '0')}-`;
    const m = {};
    appointments.filter((a) => a.date.startsWith(prefix) && a.status !== 'cancelled').forEach((a) => {
      const d = parseInt(a.date.slice(8));
      if (!m[d]) m[d] = [];
      m[d].push(a);
    });
    return m;
  }, [appointments, year, month]);

  const cells = [];
  for (let i = 0; i < firstDow; i++) cells.push(null);
  for (let d = 1; d <= daysInMonth; d++) cells.push(d);

  const iso = (d) => `${year}-${String(month + 1).padStart(2, '0')}-${String(d).padStart(2, '0')}`;

  return (
    <div className="cal-wrap">
      <div className="cal-nav">
        <button className="btn btn-sm" onClick={() => setViewDate(new Date(year, month - 1))}>‹</button>
        <span style={{ fontWeight: 800, fontSize: 15.5 }}>{THAI_MONTHS[month]} {year + 543}</span>
        <button className="btn btn-sm" onClick={() => setViewDate(new Date(year, month + 1))}>›</button>
      </div>
      <div className="cal-grid">
        {DAYS_SHORT.map((d) => <div key={d} className="cal-dayname">{d}</div>)}
        {cells.map((d, i) =>
          d === null ? <div key={`e${i}`} /> : (
            <div key={d}
              className={`cal-day${iso(d) === today ? ' today' : ''}${iso(d) === selectedDay ? ' selected' : ''}${apptMap[d] ? ' has-appt' : ''}`}
              onClick={() => onSelectDay(iso(d))}>
              <span className="cal-num">{d}</span>
              {apptMap[d] ? (
                <div className="cal-dots">
                  {apptMap[d].slice(0, 4).map((a, j) => (
                    <span key={j} className="cal-dot" style={{ background: APPT_COLORS[a.type] || '#93A0AC' }} />
                  ))}
                </div>
              ) : null}
            </div>
          )
        )}
      </div>
    </div>
  );
}

// ── ป้ายสถานะ SMS ของนัด (ใช้ร่วมกันทุกหน้า: นัดหมาย / OPD / หน้าหลัก) ──
// ส่งอัตโนมัติ (cron 8โมง) → ✓ เขียว · ส่งเอง → ✓ ฟ้า · ปิดส่ง → 🔕 เทา · รอส่งอัตโนมัติ → ⏳ เหลือง · ผ่านมาแล้วยังไม่ส่ง → ซ่อน
// onToggle (ถ้ามี) = กดป้ายเพื่อสลับเปิด/ปิดส่ง SMS อัตโนมัติของนัดนี้ (ลิงก์ทุกหน้าผ่าน updateAppointment)
function ApptSmsStatus({ a, past, style, onToggle }) {
  if (!a) return null;
  const clickable = !!onToggle && !a.reminderSent;
  const base = { fontSize: 11, fontWeight: 700, ...(clickable ? { cursor: 'pointer' } : {}), ...(style || {}) };
  const onClk = clickable ? (e) => { e.stopPropagation(); onToggle(); } : undefined;
  const title = clickable ? 'แตะเพื่อเปิด/ปิดส่ง SMS อัตโนมัติของนัดนี้' : undefined;
  if (a.reminderSent) {
    // แสดงวันที่ส่งบน hover (reminderSentAt = YYYY-MM-DD จาก cron 8โมง หรือ ส่งเอง)
    const at = a.reminderSentAt ? String(a.reminderSentAt).split('-') : null;
    const when = at && at[2] ? ` · ${+at[2]}/${+at[1]}/${String((+at[0] + 543) % 100).padStart(2, '0')}` : '';
    // แยกสี: ส่งอัตโนมัติ (cron 8โมง) = เขียว · ส่งเอง = ฟ้า · เก่า (ไม่มี via) = เขียว
    if (a.reminderVia === 'manual')
      return <span className="chip chip-powder" style={base} title={`ส่ง SMS เอง${when}`}>✓ ส่ง SMS เอง</span>;
    if (a.reminderVia === 'auto')
      return <span className="chip chip-mint" style={base} title={`ส่ง SMS อัตโนมัติ (ระบบ 8โมง)${when}`}>✓ ส่งอัตโนมัติ</span>;
    return <span className="chip chip-mint" style={base} title={`ส่ง SMS แล้ว${when}`}>✓ ส่ง SMS แล้ว</span>;
  }
  if (a.smsAuto === false) return <span className="chip" style={{ ...base, color: 'var(--ink-faint)', border: clickable ? '1px dashed var(--ink-faint)' : undefined }} onClick={onClk} title={title}>🔕 ไม่ส่ง SMS{clickable ? ' · แตะเปิด' : ''}</span>;
  if (past) return null;
  return <span className="chip chip-butter" style={base} onClick={onClk} title={title}>⏳ ส่ง SMS อัตโนมัติ{clickable ? ' · แตะปิด' : ''}</span>;
}

// ── ผลนัด (ระบบตัดสินจากการมาจริง — ดู judgeAppointment ใน app.jsx) ──
// มาตามนัด = มาตรงวัน หรือมาก่อนนัด · มาช้า = 1–7 วัน · ไม่มา = ไม่มา/เกิน 7 วัน
function apptOutcome(a) {
  if (!a) return null;
  if (a.status === 'cancelled') return { key: 'cancelled', label: a.cancelReason ? `🚫 ยกเลิก · ${a.cancelReason}` : 'ยกเลิก', cls: '' };
  if (a.status === 'missed') return { key: 'missed', label: '✕ ไม่มาตามนัด', cls: 'chip-blush' };
  if (a.status === 'done') {
    if (a.attend === 'late') return { key: 'late', label: `⏱ มาช้า ${a.offsetDays || ''} วัน`.replace('  ', ' '), cls: 'chip-butter' };
    if (a.attend === 'early') return { key: 'ontime', label: `✓ มาก่อนนัด ${Math.abs(a.offsetDays || 0)} วัน`, cls: 'chip-mint' };
    return { key: 'ontime', label: '✓ มาตามนัด', cls: 'chip-mint' };
  }
  return null;
}

// ── รายงานผลการนัด (เฉพาะโหมดเจ้าของ) — ใช้ประเมินงานโทรนัดของเวชระเบียน ──
// นับเฉพาะนัดที่ "ผ่านวันนัดแล้ว" (ระบบตัดสินผลแล้ว) · ไม่นับนัดที่ยกเลิก และสัตว์ที่เสียชีวิต
function _monthKeyAdd(ym, n) { const [y, m] = ym.split('-').map(Number); const d = new Date(y, m - 1 + n, 1); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`; }
function apptStats(list, todayStr) {
  const st = { total: 0, judged: 0, ontime: 0, early: 0, late: 0, missed: 0, pending: 0, moved: 0, movedCame: 0, movedLate: 0, called: 0 };
  list.forEach((a) => {
    if (!a || a.status === 'cancelled' || a.deceased) return;
    st.total++;
    if (a.date >= todayStr || (a.status !== 'done' && a.status !== 'missed')) { st.pending++; return; }
    st.judged++;
    const o = apptOutcome(a);
    if (a.status === 'done' && a.attend === 'early') st.early++;
    if (o && o.key === 'ontime') st.ontime++; else if (o && o.key === 'late') st.late++; else st.missed++;
    if ((a.reschedules || []).length) {
      st.moved++;
      if (o && o.key === 'ontime') st.movedCame++;
      if ((a.reschedules || []).some((r) => r.at >= r.from)) st.movedLate++;   // เลื่อนในวันนัด/หลังวันนัด (กระชั้น)
    }
    if (a.calledAt) st.called++;
  });
  st.rate = st.judged ? Math.round(st.ontime / st.judged * 100) : null;
  st.cameRate = st.judged ? Math.round((st.ontime + st.late) / st.judged * 100) : null;
  return st;
}
// สีสถานะ (validated: เขียว/เหลือง/แดง ΔE ≥ 11 แม้ตาบอดสี) — มาพร้อมไอคอน+ป้ายเสมอ ไม่ใช้สีอย่างเดียว
const ST_COL = { ontime: '#0ca30c', late: '#fab219', missed: '#d03b3b' };
const ST_LABEL = { ontime: '✓ มาตามนัด', late: '⏱ มาช้า', missed: '✕ ไม่มา' };
function _weekStart(iso) { const [y, m, d] = iso.split('-').map(Number); const dt = new Date(y, m - 1, d); const wd = (dt.getDay() + 6) % 7; dt.setDate(dt.getDate() - wd); return `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, '0')}-${String(dt.getDate()).padStart(2, '0')}`; }
function _isoPlus(iso, n) { const [y, m, d] = iso.split('-').map(Number); const dt = new Date(y, m - 1, d + n); return `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, '0')}-${String(dt.getDate()).padStart(2, '0')}`; }
const _calledBefore = (a) => !!a.calledAt && String(a.calledAt).slice(0, 10) <= a.date;
// ผลการโทรล่าสุดของนัด (ตรงกับ apptCallState ในหน้าหลัก) — ติ๊กแบบเดิม (calledAt) = คุยแล้ว/ยืนยัน
const _callState = (a) => (a ? (a.callResult || (a.calledAt ? 'called' : null)) : null);
const CALL_TXT = { confirmed: '✅ ยืนยัน', rescheduled: '📅 เลื่อน', noanswer: '📵 ไม่รับสาย', called: '☑ โทรแล้ว' };

// แผนภูมิแท่งซ้อน (มาตามนัด / มาช้า / ไม่มา) + ตัวเลข % มาตามนัดบนแท่ง + tooltip ตอนชี้ + เส้นวันเริ่มเวชระเบียน
function ApptStackBars({ buckets, selectedKey, onPick, markerKey }) {
  const [tip, setTip] = useState(null);
  const max = Math.max(1, ...buckets.map((b) => b.judged));
  const H = 130;
  return (
    <div style={{ position: 'relative' }} onMouseLeave={() => setTip(null)}>
      <div style={{ display: 'flex', gap: 6, alignItems: 'flex-end', height: H + 34, padding: '0 2px', borderBottom: '1px solid var(--line)' }}>
        {buckets.map((b) => {
          const sel = b.key === selectedKey;
          const segs = ['missed', 'late', 'ontime'];   // วาดบน→ล่าง: มาตามนัดอยู่ฐาน
          return (
            <div key={b.key} style={{ flex: 1, minWidth: 0, display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'flex-end', height: '100%', cursor: onPick ? 'pointer' : 'default', position: 'relative' }}
              onClick={() => onPick && onPick(b.key)}
              onMouseEnter={(e) => { const r = e.currentTarget.getBoundingClientRect(), pr = e.currentTarget.parentElement.getBoundingClientRect(); setTip({ x: r.left - pr.left + r.width / 2, b }); }}>
              {markerKey && b.key === markerKey ? <div title="เวชระเบียนเริ่มโทรนัด" style={{ position: 'absolute', left: -4, top: 0, bottom: 0, borderLeft: '2px dashed var(--navy)', opacity: .55 }} /> : null}
              <span style={{ fontSize: 11, fontWeight: 700, color: 'var(--ink-soft)', marginBottom: 3, fontVariantNumeric: 'tabular-nums' }}>{b.judged ? b.rate + '%' : ''}</span>
              <div style={{ width: '100%', maxWidth: 34, display: 'flex', flexDirection: 'column', gap: 2, outline: sel ? '2px solid var(--navy)' : 'none', outlineOffset: 2, borderRadius: 5 }}>
                {segs.map((k, i) => b[k] ? (
                  <div key={k} style={{ height: Math.max(2, b[k] / max * H), background: ST_COL[k], borderRadius: i === segs.findIndex((x) => b[x]) ? '4px 4px 0 0' : 0 }} />
                ) : null)}
                {!b.judged ? <div style={{ height: 2, background: 'var(--line)' }} /> : null}
              </div>
            </div>
          );
        })}
      </div>
      <div style={{ display: 'flex', gap: 6, padding: '4px 2px 0' }}>
        {buckets.map((b) => <span key={b.key} style={{ flex: 1, minWidth: 0, textAlign: 'center', fontSize: 11, color: b.key === selectedKey ? 'var(--navy)' : 'var(--ink-faint)', fontWeight: b.key === selectedKey ? 800 : 500, whiteSpace: 'nowrap', overflow: 'hidden' }}>{b.label}</span>)}
      </div>
      {tip ? (
        <div style={{ position: 'absolute', top: 0, left: Math.min(Math.max(tip.x - 80, 0), 9999), width: 160, pointerEvents: 'none', background: 'var(--surface)', border: '1px solid var(--line)', borderRadius: 8, boxShadow: 'var(--shadow)', padding: '7px 9px', fontSize: 12, zIndex: 3 }}>
          <div style={{ fontWeight: 800, marginBottom: 3 }}>{tip.b.title || tip.b.label}</div>
          {['ontime', 'late', 'missed'].map((k) => (
            <div key={k} style={{ display: 'flex', justifyContent: 'space-between', gap: 8 }}>
              <span><span style={{ display: 'inline-block', width: 8, height: 8, borderRadius: 2, background: ST_COL[k], marginRight: 5 }} />{ST_LABEL[k]}</span><b>{tip.b[k]}</b>
            </div>
          ))}
          <div style={{ borderTop: '1px solid var(--line)', marginTop: 4, paddingTop: 3, color: 'var(--ink-soft)' }}>{tip.b.judged ? `${tip.b.judged} นัด · มาตามนัด ${tip.b.rate}%` : 'ไม่มีนัดที่ตัดสินแล้ว'}</div>
        </div>
      ) : null}
    </div>
  );
}
function ApptLegend() {
  return (
    <div style={{ display: 'flex', gap: 14, flexWrap: 'wrap', fontSize: 12, color: 'var(--ink-soft)' }}>
      {['ontime', 'late', 'missed'].map((k) => <span key={k} style={{ display: 'inline-flex', alignItems: 'center', gap: 5 }}><span style={{ width: 10, height: 10, borderRadius: 3, background: ST_COL[k] }} />{ST_LABEL[k]}{k === 'late' ? ' (≤7 วัน)' : ''}</span>)}
    </div>
  );
}
// แถบแนวนอน (ใช้เทียบ % ระหว่างกลุ่ม)
function HBar({ label, pct, sub, color }) {
  return (
    <div style={{ display: 'grid', gridTemplateColumns: '150px 1fr 52px', gap: 8, alignItems: 'center', fontSize: 12.5 }}>
      <span style={{ color: 'var(--ink-soft)' }}>{label}</span>
      <div style={{ height: 14, background: 'var(--paper)', borderRadius: 4, overflow: 'hidden' }} title={sub}>
        <div style={{ width: `${pct == null ? 0 : pct}%`, height: '100%', background: color || 'var(--navy)', borderRadius: '0 4px 4px 0' }} />
      </div>
      <b style={{ textAlign: 'right', fontVariantNumeric: 'tabular-nums' }}>{pct == null ? '–' : pct + '%'}</b>
    </div>
  );
}

function ApptOutcomeReport({ appointments, todayStr, staffStart, onSaveStaffStart }) {
  const [ym, setYm] = useState(todayStr.slice(0, 7));
  const [view, setView] = useState('month');   // month | week
  const [showTable, setShowTable] = useState(false);
  const [showMissed, setShowMissed] = useState(false);
  const [startDraft, setStartDraft] = useState(staffStart || '');
  const all = useMemo(() => (appointments || []).filter((a) => a && a.date && a.status !== 'cancelled' && !a.deceased), [appointments]);
  const inMonth = useMemo(() => all.filter((a) => a.date.startsWith(ym)), [all, ym]);
  const st = useMemo(() => apptStats(inMonth, todayStr), [inMonth, todayStr]);
  const prevSt = useMemo(() => apptStats(all.filter((a) => a.date.startsWith(_monthKeyAdd(ym, -1))), todayStr), [all, ym, todayStr]);
  const mkBucket = (key, label, title, list) => { const x = apptStats(list, todayStr); return { key, label, title, judged: x.judged, ontime: x.ontime, late: x.late, missed: x.missed, rate: x.rate }; };
  const monthBuckets = useMemo(() => {
    const out = [];
    for (let i = 11; i >= 0; i--) {
      const k = _monthKeyAdd(todayStr.slice(0, 7), -i); const [yy, mm] = k.split('-').map(Number);
      out.push(mkBucket(k, THAI_MONTHS_SHORT[mm - 1], `${THAI_MONTHS[mm - 1]} ${yy + 543}`, all.filter((a) => a.date.startsWith(k))));
    }
    return out;
  }, [all, todayStr]);
  const weekBuckets = useMemo(() => {
    const out = []; const w0 = _weekStart(todayStr);
    for (let i = 11; i >= 0; i--) {
      const ws = _isoPlus(w0, -7 * i), we = _isoPlus(ws, 6);
      out.push(mkBucket(ws, `${+ws.slice(8)}/${+ws.slice(5, 7)}`, `สัปดาห์ ${dateTHShort(ws)} – ${dateTHShort(we)}`, all.filter((a) => a.date >= ws && a.date <= we)));
    }
    return out;
  }, [all, todayStr]);
  const buckets = view === 'month' ? monthBuckets : weekBuckets;
  const markerKey = staffStart ? (view === 'month' ? staffStart.slice(0, 7) : _weekStart(staffStart)) : null;
  const byType = useMemo(() => {
    const g = {};
    inMonth.forEach((a) => { (g[a.type || 'อื่นๆ'] = g[a.type || 'อื่นๆ'] || []).push(a); });
    return Object.entries(g).map(([t, l]) => [t, apptStats(l, todayStr)]).filter(([, x]) => x.judged > 0).sort((a, b) => b[1].judged - a[1].judged);
  }, [inMonth, todayStr]);
  // ก่อน/หลังเวชระเบียนเริ่มโทร: 90 วันก่อนวันเริ่ม เทียบกับตั้งแต่วันเริ่ม (เฉพาะนัดที่ตัดสินแล้ว)
  const beforeAfter = useMemo(() => {
    if (!staffStart) return null;
    const from = _isoPlus(staffStart, -90);
    return { before: apptStats(all.filter((a) => a.date >= from && a.date < staffStart), todayStr), after: apptStats(all.filter((a) => a.date >= staffStart), todayStr) };
  }, [all, staffStart, todayStr]);
  // ผลการโทร → มาจริงไหม (เดือนที่เลือก · นัดที่ตัดสินแล้ว) — แยกตามผลการโทรล่าสุด
  const callFx = useMemo(() => {
    const judged = inMonth.filter((a) => a.date < todayStr && (a.status === 'done' || a.status === 'missed'));
    const g = (k) => apptStats(judged.filter((a) => _callState(a) === k), todayStr);
    const out = { confirmed: g('confirmed'), rescheduled: g('rescheduled'), noanswer: g('noanswer'), called: g('called'), none: apptStats(judged.filter((a) => !_callState(a)), todayStr) };
    out.reached = out.confirmed.judged + out.rescheduled.judged + out.called.judged;
    return out;
  }, [inMonth, todayStr]);
  // มาช้ากี่วัน (เดือนที่เลือก)
  const lateDist = useMemo(() => {
    const d = [0, 0, 0, 0, 0, 0, 0];
    inMonth.forEach((a) => { if (a.status === 'done' && a.attend === 'late' && a.offsetDays >= 1 && a.offsetDays <= 7) d[a.offsetDays - 1]++; });
    return d;
  }, [inMonth]);
  // งานโทร 7 วันข้างหน้า: นัดที่ยังเปิด + ติ๊กโทรแล้วกี่นัด (ดูว่าตอนนี้โทรทันไหม)
  const upcoming = useMemo(() => {
    const out = [];
    for (let i = 0; i < 7; i++) {
      const d = _isoPlus(todayStr, i);
      const l = all.filter((a) => a.date === d && (a.status === 'scheduled' || a.status === 'arrived'));
      const ok = l.filter((a) => ['confirmed', 'rescheduled', 'called'].includes(_callState(a))).length;
      const retry = l.filter((a) => _callState(a) === 'noanswer').length;
      out.push({ d, n: l.length, called: ok, retry });
    }
    return out;
  }, [all, todayStr]);
  const missedList = inMonth.filter((a) => a.status === 'missed').sort((a, b) => a.date.localeCompare(b.date));
  const [y, m] = ym.split('-').map(Number);
  const pct = (n) => (st.judged ? Math.round(n / st.judged * 100) : 0);
  const delta = st.rate != null && prevSt.rate != null ? st.rate - prevSt.rate : null;
  const tile = (label, n, sub, color) => (
    <div style={{ flex: '1 1 120px', background: 'var(--paper)', borderRadius: 'var(--radius-sm)', padding: '10px 12px', borderTop: `3px solid ${color}` }}>
      <div style={{ fontSize: 12, color: 'var(--ink-soft)', fontWeight: 600 }}>{label}</div>
      <div style={{ fontSize: 22, fontWeight: 800, color: 'var(--ink)' }}>{n}</div>
      {sub ? <div style={{ fontSize: 11.5, color: 'var(--ink-faint)' }}>{sub}</div> : null}
    </div>
  );
  const section = (title, children, right) => (
    <div style={{ borderTop: '1px solid var(--line)', paddingTop: 12 }}>
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8, marginBottom: 8, flexWrap: 'wrap' }}>
        <span style={{ fontSize: 13, fontWeight: 800, color: 'var(--ink-soft)' }}>{title}</span>{right || null}
      </div>
      {children}
    </div>
  );
  const maxUp = Math.max(1, ...upcoming.map((u) => u.n));
  const maxLate = Math.max(1, ...lateDist);
  return (
    <div className="card" style={{ marginBottom: 16 }}>
      <div className="card-head" style={{ background: 'var(--navy-soft)', borderBottom: '2px solid var(--navy)' }}>
        <span style={{ fontWeight: 800, fontSize: 14.5, color: 'var(--navy)' }}>📊 ผลการนัด — ประเมินการโทรนัด <span style={{ fontSize: 11.5, fontWeight: 600, opacity: .7 }}>(เห็นเฉพาะเจ้าของ)</span></span>
        <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
          <button className="btn btn-sm" onClick={() => setYm(_monthKeyAdd(ym, -1))}>‹</button>
          <b style={{ fontSize: 13.5, minWidth: 110, textAlign: 'center' }}>{THAI_MONTHS[m - 1]} {y + 543}</b>
          <button className="btn btn-sm" disabled={ym >= todayStr.slice(0, 7)} onClick={() => setYm(_monthKeyAdd(ym, 1))}>›</button>
        </span>
      </div>
      <div className="card-pad" style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
        {/* ── ตัวเลขหลักของเดือน ── */}
        {st.judged === 0 ? (
          <div style={{ fontSize: 13, color: 'var(--ink-faint)' }}>ยังไม่มีนัดที่ผ่านวันในเดือนนี้{st.pending ? ` (รอผล ${st.pending} นัด)` : ''}</div>
        ) : (<>
          <div style={{ display: 'flex', alignItems: 'baseline', gap: 10, flexWrap: 'wrap' }}>
            <span style={{ fontSize: 34, fontWeight: 800, color: 'var(--ink)' }}>{st.rate}%</span>
            <span style={{ fontSize: 13.5, color: 'var(--ink-soft)' }}>มาตามนัด ({st.ontime} จาก {st.judged} นัด) · รวมมาช้า = {st.cameRate}%</span>
            {delta != null ? <span className="chip" style={{ fontSize: 12, fontWeight: 800, color: delta >= 0 ? 'var(--mint-deep)' : 'var(--blush-deep)' }}>{delta >= 0 ? '▲' : '▼'} {Math.abs(delta)} จุด จากเดือนก่อน</span> : null}
          </div>
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
            {tile('✓ มาตามนัด', st.ontime, `${pct(st.ontime)}%${st.early ? ` · มาก่อน ${st.early}` : ''}`, ST_COL.ontime)}
            {tile('⏱ มาช้า (≤7 วัน)', st.late, `${pct(st.late)}%`, ST_COL.late)}
            {tile('✕ ไม่มา', st.missed, `${pct(st.missed)}%`, ST_COL.missed)}
            {tile('📅 เลื่อนนัด', st.moved, st.moved ? `มาตามนัด ${st.movedCame}${st.movedLate ? ` · เลื่อนกระชั้น ${st.movedLate}` : ''}` : '', 'var(--powder-deep)')}
            {tile('📞 โทรถึงตัว', callFx.reached, `ไม่รับสาย ${callFx.noanswer.judged} · ไม่ได้โทร ${callFx.none.judged}`, 'var(--navy)')}
          </div>
          {st.pending ? <div style={{ fontSize: 12, color: 'var(--ink-faint)' }}>ยังรอผลอีก {st.pending} นัด (ยังไม่ถึงวัน/วันนี้) — ระบบตัดสินให้อัตโนมัติวันถัดไป</div> : null}
        </>)}

        {/* ── แผนภูมิแท่ง: รายเดือน 12 เดือน / รายสัปดาห์ 12 สัปดาห์ ── */}
        {section(view === 'month' ? 'แนวโน้มรายเดือน (12 เดือน) — กดแท่งเพื่อดูเดือนนั้น' : 'แนวโน้มรายสัปดาห์ (12 สัปดาห์)', (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
            <ApptStackBars buckets={buckets} selectedKey={view === 'month' ? ym : null} markerKey={markerKey} onPick={view === 'month' ? setYm : null} />
            <div style={{ display: 'flex', justifyContent: 'space-between', gap: 8, flexWrap: 'wrap', alignItems: 'center' }}>
              <ApptLegend />
              <button className="btn btn-sm" style={{ fontSize: 11.5 }} onClick={() => setShowTable((v) => !v)}>{showTable ? 'ซ่อนตาราง' : 'ดูเป็นตาราง'}</button>
            </div>
            {showTable ? (
              <table className="tbl" style={{ fontSize: 12.5 }}>
                <thead><tr><th>{view === 'month' ? 'เดือน' : 'สัปดาห์'}</th><th className="num">นัด</th><th className="num">มาตามนัด</th><th className="num">มาช้า</th><th className="num">ไม่มา</th><th className="num">% มาตามนัด</th></tr></thead>
                <tbody>{buckets.map((b) => <tr key={b.key}><td>{b.title}</td><td className="num">{b.judged}</td><td className="num">{b.ontime}</td><td className="num">{b.late}</td><td className="num">{b.missed}</td><td className="num">{b.judged ? b.rate + '%' : '–'}</td></tr>)}</tbody>
              </table>
            ) : null}
          </div>
        ), (
          <span className="seg" style={{ display: 'inline-flex' }}>
            <button className={view === 'month' ? 'on' : ''} onClick={() => setView('month')}>รายเดือน</button>
            <button className={view === 'week' ? 'on' : ''} onClick={() => setView('week')}>รายสัปดาห์</button>
          </span>
        ))}

        {/* ── ก่อน/หลังเวชระเบียนเริ่มโทรนัด ── */}
        {section('ก่อน / หลัง เวชระเบียนเริ่มโทรนัด', (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap', fontSize: 12.5 }}>
              <span style={{ color: 'var(--ink-soft)' }}>วันที่เริ่มโทรนัด</span>
              <input type="date" className="input" style={{ width: 160, padding: '4px 8px', fontSize: 13 }} value={startDraft} max={todayStr} onChange={(e) => setStartDraft(e.target.value)} />
              <button className="btn btn-sm btn-primary" disabled={!startDraft || startDraft === staffStart} onClick={() => onSaveStaffStart && onSaveStaffStart(startDraft)}>บันทึก</button>
              {staffStart ? <span style={{ color: 'var(--ink-faint)' }}>(เส้นประในกราฟ = วันเริ่ม)</span> : null}
            </div>
            {beforeAfter ? (<>
              <HBar label={`ก่อนเริ่ม (90 วัน · ${beforeAfter.before.judged} นัด)`} pct={beforeAfter.before.rate} color="var(--ink-faint)" sub={`มาตามนัด ${beforeAfter.before.ontime}`} />
              <HBar label={`หลังเริ่ม (${beforeAfter.after.judged} นัด)`} pct={beforeAfter.after.rate} color={ST_COL.ontime} sub={`มาตามนัด ${beforeAfter.after.ontime}`} />
              {beforeAfter.after.judged && beforeAfter.before.judged ? (
                <div style={{ fontSize: 12.5, fontWeight: 700, color: beforeAfter.after.rate >= beforeAfter.before.rate ? 'var(--mint-deep)' : 'var(--blush-deep)' }}>
                  {beforeAfter.after.rate >= beforeAfter.before.rate ? '▲' : '▼'} {Math.abs(beforeAfter.after.rate - beforeAfter.before.rate)} จุด (มาตามนัด) · ไม่มา {beforeAfter.before.judged ? Math.round(beforeAfter.before.missed / beforeAfter.before.judged * 100) : 0}% → {Math.round(beforeAfter.after.missed / beforeAfter.after.judged * 100)}%
                  {beforeAfter.after.judged < 30 ? <span style={{ fontWeight: 500, color: 'var(--ink-faint)' }}> · ข้อมูลหลังเริ่มยังน้อย ({beforeAfter.after.judged} นัด) รอสะสมก่อนตัดสิน</span> : null}
                </div>
              ) : <div style={{ fontSize: 12, color: 'var(--ink-faint)' }}>ยังไม่มีนัดหลังวันเริ่มที่ตัดสินผลแล้ว</div>}
            </>) : <div style={{ fontSize: 12, color: 'var(--ink-faint)' }}>ใส่วันที่เวชระเบียนเริ่มโทรนัด เพื่อเทียบผลก่อน/หลัง</div>}
          </div>
        ))}

        {/* ── ข้อมูลประกอบ 3 ส่วน ── */}
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(260px, 1fr))', gap: 14 }}>
          {section('📞 ผลการโทร → มาตามนัดจริงไหม (เดือนนี้)', (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
              <HBar label={`✅ ยืนยันมา (${callFx.confirmed.judged})`} pct={callFx.confirmed.rate} color={ST_COL.ontime} />
              <HBar label={`📅 เลื่อนตอนโทร (${callFx.rescheduled.judged})`} pct={callFx.rescheduled.rate} color="var(--powder-deep)" />
              <HBar label={`📵 ไม่รับสาย (${callFx.noanswer.judged})`} pct={callFx.noanswer.rate} color={ST_COL.missed} />
              {callFx.called.judged ? <HBar label={`☑ โทรแล้ว·แบบเดิม (${callFx.called.judged})`} pct={callFx.called.rate} color="var(--navy)" /> : null}
              <HBar label={`☐ ไม่ได้โทร (${callFx.none.judged})`} pct={callFx.none.rate} color="var(--ink-faint)" />
              <div style={{ fontSize: 11.5, color: 'var(--ink-faint)' }}>% = มาตามนัด (วัดจากการมาจริง) · เลื่อนตอนโทร = วัดกับวันใหม่</div>
            </div>
          ))}
          {section('⏱ มาช้ากี่วัน (เดือนนี้)', (
            <div style={{ display: 'flex', gap: 5, alignItems: 'flex-end', height: 84 }}>
              {lateDist.map((n, i) => (
                <div key={i} title={`ช้า ${i + 1} วัน: ${n} นัด`} style={{ flex: 1, display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 2 }}>
                  <span style={{ fontSize: 11, color: 'var(--ink-soft)', fontWeight: 700 }}>{n || ''}</span>
                  <div style={{ width: '100%', maxWidth: 26, height: Math.max(2, n / maxLate * 52), background: n ? ST_COL.late : 'var(--line)', borderRadius: '4px 4px 0 0' }} />
                  <span style={{ fontSize: 11, color: 'var(--ink-faint)' }}>{i + 1}ว.</span>
                </div>
              ))}
            </div>
          ))}
          {section('📋 งานโทร 7 วันข้างหน้า (ตอนนี้)', (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
              {upcoming.map((u, i) => (
                <div key={u.d} style={{ display: 'grid', gridTemplateColumns: '78px 1fr 60px', gap: 6, alignItems: 'center', fontSize: 12 }}>
                  <span style={{ color: i === 1 ? 'var(--blush-deep)' : 'var(--ink-soft)', fontWeight: i <= 1 ? 800 : 500 }}>{i === 0 ? 'วันนี้' : i === 1 ? 'พรุ่งนี้' : dateTHShort(u.d).replace(/ \d{4}$/, '')}</span>
                  <div style={{ height: 12, background: 'var(--paper)', borderRadius: 4, overflow: 'hidden', display: 'flex', gap: 1, width: `${Math.max(8, u.n / maxUp * 100)}%` }} title={`${u.n} นัด · คุยแล้ว ${u.called} · ไม่รับสาย ${u.retry} · ยังไม่โทร ${u.n - u.called - u.retry}`}>
                    <div style={{ width: u.n ? `${u.called / u.n * 100}%` : 0, height: '100%', background: ST_COL.ontime }} />
                    <div style={{ width: u.n ? `${u.retry / u.n * 100}%` : 0, height: '100%', background: ST_COL.missed }} />
                  </div>
                  <span style={{ textAlign: 'right', fontVariantNumeric: 'tabular-nums', color: u.retry ? ST_COL.missed : 'var(--ink-soft)', fontWeight: u.retry ? 800 : 500 }}>{u.called}/{u.n}{u.retry ? ` · 📵${u.retry}` : ''}</span>
                </div>
              ))}
              <div style={{ fontSize: 11.5, color: 'var(--ink-faint)' }}>เขียว = คุยแล้ว (ยืนยัน/เลื่อน) · แดง = ไม่รับสาย ต้องโทรซ้ำ · เทา = ยังไม่โทร</div>
            </div>
          ))}
        </div>

        {/* ── แยกตามประเภทนัด ── */}
        {byType.length ? section('แยกตามประเภทนัด (เดือนนี้)', (
          <table className="tbl" style={{ fontSize: 13 }}>
            <thead><tr><th>ประเภทนัด</th><th className="num">นัด</th><th className="num">มาตามนัด</th><th className="num">มาช้า</th><th className="num">ไม่มา</th><th style={{ width: '32%' }}>% มาตามนัด</th></tr></thead>
            <tbody>
              {byType.map(([t, x]) => (
                <tr key={t}><td><span className={`chip ${APPT_CHIP[t] || ''}`} style={{ fontSize: 11.5 }}>{t}</span></td>
                  <td className="num">{x.judged}</td><td className="num">{x.ontime}</td><td className="num">{x.late}</td><td className="num">{x.missed}</td>
                  <td><div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                    <div style={{ flex: 1, height: 10, background: 'var(--paper)', borderRadius: 4, overflow: 'hidden' }}><div style={{ width: `${x.rate}%`, height: '100%', background: ST_COL.ontime }} /></div>
                    <b style={{ minWidth: 36, textAlign: 'right' }}>{x.rate}%</b></div></td></tr>
              ))}
            </tbody>
          </table>
        )) : null}

        {missedList.length ? (
          <div>
            <button className="btn btn-sm" onClick={() => setShowMissed((v) => !v)}>{showMissed ? '▴' : '▾'} รายชื่อที่ไม่มาตามนัด ({missedList.length})</button>
            {showMissed ? (
              <table className="tbl" style={{ fontSize: 12.5, marginTop: 8 }}>
                <thead><tr><th>วันนัด</th><th>สัตว์</th><th>เจ้าของ / เบอร์</th><th>ประเภท</th><th>ผลการโทร</th></tr></thead>
                <tbody>
                  {missedList.map((a) => (
                    <tr key={a.id}><td>{dateTHShort(a.date)}</td><td><b>{a.petName}</b> <span style={{ color: 'var(--ink-faint)' }}>HN {a.hn}</span></td>
                      <td>{a.ownerName} · {a.phone}</td><td>{a.type}</td><td>{_callState(a) ? CALL_TXT[_callState(a)] + (a.noAnswerCount > 1 && _callState(a) === 'noanswer' ? ` ×${a.noAnswerCount}` : '') : '—'}</td></tr>
                  ))}
                </tbody>
              </table>
            ) : null}
          </div>
        ) : null}
        <div style={{ fontSize: 11.5, color: 'var(--ink-faint)', lineHeight: 1.6 }}>
          ระบบตัดสินจากการมาจริง (ประวัติรักษา/แอดมิด/กดรับเข้าคิว) ไม่ใช่จากการติ๊กโทร · มาตามนัด = มาตรงวันหรือมาก่อนนัด · เลื่อนนัดแล้วมาตามวันใหม่ = มาตามนัด · มาช้าเกิน 7 วัน = ไม่มา
          · "มาก่อนนัด" นับเฉพาะนัดที่สร้างหลังอัปเดตนี้
        </div>
      </div>
    </div>
  );
}

// ── Appointment Card ─────────────────────────────────────────
function ApptCard({ appt, onUpdate, onEdit, onOpenPet, onSendSms, onDelete }) {
  const statusCls = { scheduled: 'chip-butter', arrived: 'chip-mint', done: 'chip-mint', missed: '', cancelled: '' };
  const statusLabel = { scheduled: 'นัด', arrived: 'มาแล้ว', done: '✓ มาแล้ว', missed: '— ไม่มาตามนัด', cancelled: 'ยกเลิก' };
  // นัดที่ปิดแล้ว (เลยวันนัด) = จบ ไม่ตามต่อ → ซ่อนปุ่มที่ใช้ตามลูกค้า
  // สัตว์ที่เสียชีวิตแล้วก็เช่นกัน — ห้ามส่ง SMS เตือนนัดไปหาเจ้าของอีก
  const closed = appt.status === 'done' || appt.status === 'missed' || appt.status === 'cancelled' || !!appt.deceased;
  const [cancelling, setCancelling] = useState(false);
  return (
    <div className="appt-card" style={{ borderLeft: `4px solid ${APPT_COLORS[appt.type] || 'var(--line)'}` }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 10 }}>
        <div style={{ flex: 1, minWidth: 0 }}>
          <div style={{ fontWeight: 800, fontSize: 15.5, display: 'flex', alignItems: 'center', gap: 7, flexWrap: 'wrap' }}>
            {SPECIES_EMOJI[appt.species] || '🐾'} {appt.petName}
            {appt.hn ? <span className="chip" style={{ fontSize: 11 }}>HN {appt.hn}</span> : null}
            <DeceasedTag pet={appt} />
          </div>
          <div style={{ fontSize: 13, color: 'var(--ink-soft)', marginTop: 2 }}>{appt.ownerName} · {appt.phone}</div>
        </div>
        <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-end', gap: 4, flexShrink: 0 }}>
          {appt.time ? <span style={{ fontWeight: 800, fontSize: 16, fontVariantNumeric: 'tabular-nums' }}>{appt.time}</span> : null}
          {(() => { const o = apptOutcome(appt); return o ? <span className={`chip ${o.cls}`} style={{ fontSize: 11 }}>{o.label}</span>
            : <span className={`chip ${statusCls[appt.status] || ''}`} style={{ fontSize: 11 }}>{statusLabel[appt.status] || 'นัด'}</span>; })()}
          {_callState(appt) && appt.status !== 'cancelled' ? <span className={'chip' + (_callState(appt) === 'noanswer' ? ' chip-blush' : '')} style={{ fontSize: 10.5, ...(_callState(appt) === 'noanswer' ? {} : { color: 'var(--ink-faint)' }) }}
            title={(appt.callLog || []).map((c) => `${c.at} ${c.result}`).join('\n') || `โทรแล้ว ${appt.calledAt}`}>{CALL_TXT[_callState(appt)]}{_callState(appt) === 'noanswer' ? ' · โทรใหม่' : ''}</span> : null}
        </div>
      </div>
      <div style={{ display: 'flex', gap: 6, marginTop: 8, flexWrap: 'wrap', alignItems: 'center' }}>
        <span className={`chip ${APPT_CHIP[appt.type] || ''}`}>{appt.type}</span>
        {appt.note ? <span style={{ fontSize: 13, color: 'var(--ink-soft)' }}>{appt.note}</span> : null}
        {!closed ? <ApptSmsStatus a={appt} onToggle={() => onUpdate({ ...appt, smsAuto: appt.smsAuto === false })} /> : null}
        {appt.closedAuto ? <span className="chip" style={{ fontSize: 10.5, color: 'var(--ink-faint)' }}>ปิดอัตโนมัติ (เลยวันนัด)</span> : null}
      </div>
      <div style={{ display: 'flex', gap: 7, marginTop: 10, flexWrap: 'wrap' }}>
        {!closed && appt.status === 'scheduled' ? (
          <button className="btn btn-primary btn-sm" onClick={() => onUpdate({ ...appt, status: 'arrived' })}>
            <Icon name="check" size={14} /> มาแล้ว
          </button>
        ) : null}
        {/* เข้าหน้า OPD ของสัตว์ตัวนี้เพื่ออ่าน/แก้ประวัติ (เฉพาะที่มี HN) */}
        {appt.hn && onOpenPet ? (
          <button className="btn btn-sm btn-soft" style={{ color: 'var(--mint-deep)', borderColor: 'var(--mint-deep)' }} onClick={() => onOpenPet(appt.hn)}>
            <Icon name="doc" size={14} /> ดูประวัติ (OPD)
          </button>
        ) : null}
        {/* ส่ง SMS เตือน — เฉพาะนัดที่ยังไม่ถึง/ยังเปิดอยู่ (เลยวันนัดแล้วไม่ตาม) */}
        {!closed && onSendSms ? (
          appt.reminderSent ? (
            <button className="btn btn-sm" style={{ color: 'var(--mint-deep)', borderColor: 'var(--mint-deep)', background: 'var(--mint-soft)', fontWeight: 700 }} onClick={() => onSendSms(appt)}>
              ✓ ส่ง SMS แล้ว · ส่งอีกครั้ง
            </button>
          ) : (
            <button className="btn btn-sm btn-primary" onClick={() => onSendSms(appt)}>
              📱 ส่ง SMS เตือน
            </button>
          )
        ) : null}
        {!closed ? <button className="btn btn-sm" onClick={onEdit}><Icon name="edit" size={14} /> แก้ไข</button> : null}
        {!closed ? <button className="btn btn-sm" style={{ color: 'var(--blush-deep)' }} onClick={() => setCancelling((v) => !v)}>🚫 ยกเลิกนัด</button> : null}
        {/* กดยกเลิกผิด / ลูกค้ากลับมานัดเดิม → คืนนัด (กลับเป็นนัดปกติ · SMS เตือนกลับมาทำงาน) */}
        {appt.status === 'cancelled' && !appt.deceased ? (
          <button className="btn btn-sm" style={{ color: 'var(--mint-deep)', borderColor: 'var(--mint-deep)' }}
            title={appt.cancelledAt ? `ยกเลิกเมื่อ ${appt.cancelledAt}` : ''} onClick={() => onUpdate(apptRestorePatch(appt))}>↩ คืนนัด</button>
        ) : null}
        {/* ลบถาวร (เผื่อทำนัดผิด) — ลบตาม id หายทั้งนัดหมาย+OPD */}
        {onDelete ? <button className="btn btn-sm" style={{ color: 'var(--blush-deep)', borderColor: 'var(--blush-deep)' }} onClick={() => { if (window.confirm(`ลบนัด ${appt.petName} (${appt.date})?\nนัดนี้จะหายถาวรทั้งในนัดหมายและ OPD`)) onDelete(appt.id); }}>🗑 ลบ</button> : null}
      </div>
      {cancelling && !closed ? (
        <div className="call-menu" style={{ marginTop: 8 }}>
          <ApptCancelForm a={appt} hint="ไม่ส่ง SMS เตือน · ไม่นับในสถิติมา/ไม่มาตามนัด · กดคืนนัดได้ภายหลัง" onBack={() => setCancelling(false)} onConfirm={(reason) => { onUpdate(apptCancelPatch(appt, reason)); setCancelling(false); }} />
        </div>
      ) : null}
    </div>
  );
}

// ── ช่องหมายเหตุ + ปุ่มตัวเลือกด่วน (chips) + โหมดแก้ไขตัวเลือก ⚙️ ──
// ใช้ร่วมกันทั้งฟอร์มนัด และ modal ส่ง SMS — เลือกได้หลายอัน (คั่นด้วย "และ")
function NotePresetField({ type, note, onChange, notePresets, onSavePresets, rows }) {
  // ตัวเลือกหมายเหตุของประเภทที่เลือก: ใช้ที่แก้ไว้ใน state ก่อน ถ้ายังไม่เคยแก้ใช้ค่าเริ่มต้น
  const presetList = ((notePresets && notePresets[type] !== undefined)
    ? notePresets[type] : (DEFAULT_NOTE_PRESETS[type] || [])).map(normPreset);
  // โหมดแก้ไขตัวเลือก: null = ปิด | array = รายการที่กำลังแก้ (ยังไม่บันทึก)
  const [editingPresets, setEditingPresets] = useState(null);
  useEffect(() => { setEditingPresets(null); }, [type]);
  const miniBtn = {
    padding: '0 6px', height: 16, lineHeight: '14px', fontSize: 9,
    border: '1px solid var(--line)', borderRadius: 4, background: '#fff',
    cursor: 'pointer', color: 'var(--ink-soft)',
  };
  const SEP = ' และ ';
  const segs = (note || '').split(SEP).map((s) => s.trim()).filter(Boolean);
  const texts = presetList.map((p) => p.text);
  // เลือกได้หลายอัน — เรียงตามลำดับ preset, เก็บข้อความที่พิมพ์เองไว้ท้าย, คั่นด้วย "และ"
  const toggle = (opt) => {
    let next;
    if (segs.includes(opt)) {
      next = segs.filter((s) => s !== opt);
    } else {
      const customs = segs.filter((s) => !texts.includes(s));
      const chosen = texts.filter((t) => segs.includes(t) || t === opt);
      next = [...chosen, ...customs];
    }
    onChange(next.join(SEP));
  };

  return (
    <Field label="หมายเหตุ (ถ้ามี)">
      <textarea className="textarea" rows={rows || 2} value={note} onChange={(e) => onChange(e.target.value)}
        placeholder="เช่น ฉีดยา 3 เข็ม, เตรียมตัวผ่าตัด งดน้ำงดอาหาร..." style={{ resize: 'vertical', minHeight: 58 }} />
      {(() => {
        // ── โหมดแก้ไขตัวเลือก: แก้ข้อความ / เปลี่ยนสี / เลื่อนตำแหน่ง / เพิ่ม / ลบ ──
        if (editingPresets) {
          const rowsE = editingPresets;
          const setRow = (i, patch) => setEditingPresets(rowsE.map((r, j) => j === i ? { ...r, ...patch } : r));
          const move = (i, d) => {
            const j = i + d; if (j < 0 || j >= rowsE.length) return;
            const next = [...rowsE]; const t = next[i]; next[i] = next[j]; next[j] = t;
            setEditingPresets(next);
          };
          return (
            <div style={{ marginTop: 9, border: '1.5px dashed var(--navy)', borderRadius: 'var(--radius-sm)', padding: '11px 13px', display: 'flex', flexDirection: 'column', gap: 8, background: 'var(--paper)' }}>
              <div style={{ fontWeight: 800, fontSize: 13, color: 'var(--navy)' }}>⚙️ แก้ไขตัวเลือกของ “{type}” — ▲▼ เลื่อนตำแหน่ง · แตะจุดสีเพื่อเปลี่ยนสี</div>
              {rowsE.map((r, i) => (
                <div key={i} style={{ display: 'flex', gap: 7, alignItems: 'center' }}>
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 2, flexShrink: 0 }}>
                    <button type="button" disabled={i === 0} onClick={() => move(i, -1)} style={{ ...miniBtn, opacity: i === 0 ? .35 : 1 }}>▲</button>
                    <button type="button" disabled={i === rowsE.length - 1} onClick={() => move(i, 1)} style={{ ...miniBtn, opacity: i === rowsE.length - 1 ? .35 : 1 }}>▼</button>
                  </div>
                  <input className="input" style={{ flex: 1, padding: '7px 11px', fontSize: 13 }} value={r.text}
                    onChange={(e) => setRow(i, { text: e.target.value })} placeholder="ข้อความตัวเลือก..." />
                  <div style={{ display: 'flex', gap: 4, flexShrink: 0 }}>
                    {Object.keys(PRESET_COLORS).map((c) => (
                      <button key={c} type="button" onClick={() => setRow(i, { color: c })} style={{
                        width: 20, height: 20, borderRadius: 99, cursor: 'pointer', padding: 0,
                        background: PRESET_COLORS[c].on,
                        border: r.color === c ? '2.5px solid var(--ink)' : '2px solid #fff',
                        boxShadow: '0 0 0 1px var(--line)',
                      }} />
                    ))}
                  </div>
                  <button type="button" onClick={() => setEditingPresets(rowsE.filter((_, j) => j !== i))}
                    style={{ background: 'none', border: 'none', color: 'var(--blush-deep)', fontSize: 15, cursor: 'pointer', padding: '0 4px', flexShrink: 0 }} title="ลบตัวเลือกนี้">✕</button>
                </div>
              ))}
              <button type="button" className="btn btn-sm" style={{ alignSelf: 'flex-start' }}
                onClick={() => setEditingPresets([...rowsE, { text: '', color: 'navy' }])}>+ เพิ่มตัวเลือก</button>
              <div style={{ display: 'flex', gap: 8, justifyContent: 'flex-end' }}>
                <button type="button" className="btn btn-sm" onClick={() => setEditingPresets(null)}>ยกเลิก</button>
                <button type="button" className="btn btn-primary btn-sm" onClick={() => {
                  const clean = rowsE.map((r) => ({ text: String(r.text || '').trim(), color: r.color || 'navy' })).filter((r) => r.text);
                  onSavePresets && onSavePresets(type, clean);
                  setEditingPresets(null);
                }}>💾 บันทึกตัวเลือก</button>
              </div>
            </div>
          );
        }

        // ── โหมดปกติ: ปุ่ม chips + ปุ่ม ⚙️ แก้ไข ──
        return (
          <div style={{ marginTop: 9 }}>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8, marginBottom: 6 }}>
              <div style={{ fontSize: 11.5, color: 'var(--ink-faint)' }}>
                {presetList.length
                  ? 'แตะเพื่อใส่ในหมายเหตุ — เลือกได้หลายอัน (คั่นด้วย “และ”) · ข้อความ SMS จะตรงกันทุกครั้ง'
                  : `ประเภท “${type}” ยังไม่มีตัวเลือกด่วน — กด ⚙️ เพื่อเพิ่ม`}
              </div>
              {onSavePresets ? (
                <button type="button" className="btn btn-sm" style={{ flexShrink: 0, fontSize: 11.5, padding: '3px 9px', color: 'var(--ink-soft)' }}
                  onClick={() => setEditingPresets(presetList.map((p) => ({ ...p })))}>
                  ⚙️ {presetList.length ? 'แก้ไขตัวเลือก' : 'เพิ่มตัวเลือก'}
                </button>
              ) : null}
            </div>
            {presetList.length ? (
              <div style={{ display: 'flex', gap: 7, flexWrap: 'wrap' }}>
                {presetList.map((p, i) => {
                  const active = segs.includes(p.text);
                  const c = PRESET_COLORS[p.color] || PRESET_COLORS.navy;
                  return (
                    <button key={i} type="button" onClick={() => toggle(p.text)} style={{
                      padding: '6px 12px', borderRadius: 'var(--radius-sm)',
                      border: active ? `2px solid ${c.on}` : `1.5px solid ${c.border}`,
                      background: active ? c.on : c.offBg,
                      color: active ? '#fff' : c.text,
                      fontWeight: active ? 700 : 600, fontSize: 12.5, cursor: 'pointer',
                    }}>{active ? '✓ ' : ''}{p.text}</button>
                  );
                })}
              </div>
            ) : null}
          </div>
        );
      })()}
    </Field>
  );
}

// ── ตามวัคซีน (recall) ───────────────────────────────────────
// นับเฉพาะตัวที่ "ยังไม่ได้นัด" — ตัวที่นัดไว้แล้วแต่ไม่มา (เลยวันนัด) ปล่อยไป ไม่ตาม (นโยบายคลินิก)
const VAX_RE = /วัคซีน|vaccine|nobivac|rabisin|defensor|felocell|purevax|canigen|leucogen/i;
function vaxRecallList(pets, appointments, todayStr) {
  const dayDiff = (a, b) => Math.round((new Date(a + 'T00:00:00') - new Date(b + 'T00:00:00')) / 86400000);
  const apptByHn = {};
  (appointments || []).forEach((a) => {
    if (!a || !a.hn || a.status === 'cancelled') return;
    (apptByHn[a.hn] = apptByHn[a.hn] || []).push(a);
  });
  const out = [];
  (pets || []).forEach((p) => {
    if (p.deceased) return;   // เสียชีวิตแล้ว — ห้ามขึ้นรายการตามวัคซีน/ส่ง SMS หาเจ้าของ
    const vaxDates = (p.visits || [])
      .filter((v) => (v.items || []).some((it) => VAX_RE.test(String(Array.isArray(it) ? it[0] : (it && it.name) || ''))))
      .map((v) => v.date).filter(Boolean).sort();
    if (!vaxDates.length) return;
    const last = vaxDates[vaxDates.length - 1];
    const shots = vaxDates.length;
    const days = dayDiff(todayStr, last);
    const appts = apptByHn[p.hn] || [];
    // นัดล่วงหน้าอยู่แล้ว → ไม่ต้องตาม
    if (appts.some((a) => a.date >= todayStr)) return;
    // เคยนัดไว้หลังฉีดเข็มล่าสุดแล้วเลยวันนัด (ไม่มา) → ปล่อยไป ไม่ตาม
    if (appts.some((a) => a.date < todayStr && a.date >= last)) return;
    let cat = null;
    if (days >= 365) cat = 'annual';                             // ครบรอบปี
    else if (days >= 335) cat = 'soon';                          // ใกล้ครบรอบปี (เตือนล่วงหน้า ~1 เดือน)
    else if (shots < 3 && days >= 28 && days <= 120) cat = 'series';  // ชุดลูกสัตว์ยังไม่ครบ (เลย 4 สัปดาห์)
    if (!cat) return;
    out.push({ cat, hn: p.hn, pet: p.name, species: p.species, owner: (p.owner || {}).name || '-', phone: (p.owner || {}).phone || '', last, shots, days });
  });
  return out;
}
function VaccineRecallPanel({ pets, appointments, todayStr, onOpenPet, onSms, onCreateAppt }) {
  const [open, setOpen] = useState(true);
  const [tab, setTab] = useState('series');
  const rows = useMemo(() => vaxRecallList(pets, appointments, todayStr), [pets, appointments, todayStr]);
  const groups = useMemo(() => {
    const inTab = rows.filter((r) => r.cat === tab);
    const m = {};
    inTab.forEach((r) => { const k = r.phone || ('ไม่มีเบอร์|' + r.owner); (m[k] = m[k] || { owner: r.owner, phone: r.phone, pets: [] }).pets.push(r); });
    return Object.values(m).sort((a, b) => b.pets.length - a.pets.length || (b.pets[0].days - a.pets[0].days));
  }, [rows, tab]);
  const cnt = (c) => rows.filter((r) => r.cat === c).length;
  const TABS = [
    { id: 'series', label: '🔵 ชุดยังไม่ครบ', hint: 'ลูกสัตว์ที่เลย 4 สัปดาห์แล้วยังไม่มาเข็มต่อไป' },
    { id: 'annual', label: '🔴 ครบรอบปี', hint: 'ฉีดล่าสุดเกิน 1 ปี — ควรกระตุ้นประจำปี' },
    { id: 'soon', label: '🟡 ใกล้ครบรอบปี', hint: 'อีกไม่เกิน 1 เดือนจะครบรอบปี' },
  ];
  const msgFor = (g) => {
    const names = g.pets.map((p) => p.pet).join(' และ ');
    return tab === 'series'
      ? `สวัสดีค่ะ คลินิกวังน้อยสัตวแพทย์ ขอแจ้งว่า ${names} ถึงกำหนดฉีดวัคซีนเข็มต่อไปแล้วค่ะ สะดวกเข้ามาวันไหนแจ้งได้เลยค่ะ โทร ${CLINIC.phone}`
      : `สวัสดีค่ะ คลินิกวังน้อยสัตวแพทย์ ขอแจ้งว่า ${names} ถึงกำหนดฉีดวัคซีนกระตุ้นประจำปีแล้วค่ะ สะดวกเข้ามาวันไหนแจ้งได้เลยค่ะ โทร ${CLINIC.phone}`;
  };
  return (
    <div className="card">
      <div className="card-head" style={{ background: 'var(--powder-soft)', borderBottom: '2px solid var(--powder-deep)', cursor: 'pointer' }} onClick={() => setOpen((v) => !v)}>
        <span style={{ fontWeight: 800, fontSize: 14.5, color: 'var(--powder-deep)', display: 'inline-flex', alignItems: 'center', gap: 8 }}>
          <span style={{ background: 'var(--powder-deep)', color: '#fff', borderRadius: 8, width: 28, height: 28, display: 'inline-flex', alignItems: 'center', justifyContent: 'center' }}>💉</span>
          ตามวัคซีน
        </span>
        <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
          {rows.length ? <span className="chip chip-powder" style={{ fontWeight: 700 }}>{rows.length} ตัว</span> : <span className="chip" style={{ color: 'var(--ink-faint)' }}>ไม่มีตัวต้องตาม</span>}
          <span style={{ color: 'var(--ink-faint)', fontSize: 12 }}>{open ? '▲' : '▼'}</span>
        </span>
      </div>
      {open ? (
        <div className="card-pad" style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
          <div className="seg" style={{ alignSelf: 'flex-start', flexWrap: 'wrap' }}>
            {TABS.map((t) => (
              <button key={t.id} className={tab === t.id ? 'on' : ''} onClick={() => setTab(t.id)} title={t.hint} style={{ fontSize: 12.5 }}>
                {t.label} {cnt(t.id) ? <b>({cnt(t.id)})</b> : '(0)'}
              </button>
            ))}
          </div>
          <div style={{ fontSize: 11.5, color: 'var(--ink-faint)' }}>
            {TABS.find((t) => t.id === tab).hint} · แสดงเฉพาะตัวที่<b>ยังไม่ได้นัด</b> (ตัวที่นัดแล้วไม่มาตามนัด ไม่ตามต่อ)
          </div>
          {groups.length === 0 ? (
            <div className="queue-empty">ไม่มีตัวที่ต้องตามในกลุ่มนี้</div>
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 7, maxHeight: 420, overflowY: 'auto' }}>
              {groups.map((g, gi) => (
                <div key={gi} style={{ border: '1px solid var(--line)', borderRadius: 'var(--radius-sm)', padding: '9px 11px', background: 'var(--surface)' }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap', marginBottom: 6 }}>
                    <span style={{ fontWeight: 700, fontSize: 13.5 }}>👤 {g.owner}</span>
                    <span style={{ fontSize: 12.5, color: 'var(--ink-soft)' }}>{g.phone || '— ไม่มีเบอร์ —'}</span>
                    {g.pets.length > 1 ? <span className="chip chip-butter" style={{ fontSize: 11 }}>{g.pets.length} ตัวในบ้านเดียวกัน</span> : null}
                    <div style={{ flex: 1 }} />
                    {g.phone && onSms ? (
                      <button className="btn btn-sm btn-primary" style={{ fontSize: 12 }} onClick={() => onSms(g.phone, msgFor(g))}>📱 ส่ง SMS</button>
                    ) : null}
                  </div>
                  {g.pets.map((r) => (
                    <div key={r.hn} style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 13, padding: '3px 0', flexWrap: 'wrap' }}>
                      <span style={{ fontSize: 15 }}>{SPECIES_EMOJI[r.species] || '🐾'}</span>
                      <span style={{ fontWeight: 700 }}>{r.pet}</span>
                      <span style={{ color: 'var(--ink-faint)', fontSize: 11.5 }}>HN {r.hn}</span>
                      <span className="chip" style={{ fontSize: 11 }}>ฉีดมา {r.shots} เข็ม</span>
                      <span style={{ fontSize: 12, color: 'var(--ink-soft)' }}>ล่าสุด {dateTH(r.last)} · {r.days} วันก่อน</span>
                      <div style={{ flex: 1 }} />
                      {onCreateAppt ? <button className="btn btn-sm" style={{ fontSize: 11.5, padding: '3px 9px' }} onClick={() => onCreateAppt(r.hn)}>+ นัด</button> : null}
                      {onOpenPet ? <button className="btn btn-sm" style={{ fontSize: 11.5, padding: '3px 9px' }} onClick={() => onOpenPet(r.hn)}>ประวัติ</button> : null}
                    </div>
                  ))}
                </div>
              ))}
            </div>
          )}
        </div>
      ) : null}
    </div>
  );
}

// ── Appointment Form Modal ───────────────────────────────────
function ApptFormModal({ pets, defaultDate, defaultPet, defaultType, editAppt, onClose, onSave, notePresets, onSavePresets }) {
  const initPet = defaultPet || (editAppt ? { hn: editAppt.hn, name: editAppt.petName, species: editAppt.species, owner: { name: editAppt.ownerName, phone: editAppt.phone } } : null);
  const [f, setF] = useState(editAppt ? { ...editAppt } : {
    hn: initPet?.hn || '', petName: initPet?.name || '',
    species: initPet?.species || 'สุนัข',
    ownerName: initPet?.owner?.name || '', phone: initPet?.owner?.phone || '',
    date: defaultDate || todayISO(),
    time: '09:00', type: defaultType || 'ติดตามอาการ', note: '', status: 'scheduled', smsAuto: true,
  });
  const smsOn = f.smsAuto !== false; // ค่าเริ่มต้น = เปิด
  // แก้ประเภท/หมายเหตุ/วันที่ → ล้าง smsText ที่แก้เอง (กันข้อความค้างวันเก่า/เนื้อหาเก่า)
  const setFClearSms = (patch) => setF((prev) => ({ ...prev, ...patch, smsText: undefined }));
  const [petQ, setPetQ] = useState(initPet ? `${initPet.name} — ${initPet.owner.name}` : '');
  const [petResults, setPetResults] = useState([]);
  const [ptOpen, setPtOpen] = useState(false);
  const pRef = useRef(null);

  useEffect(() => {
    const fn = (e) => { if (pRef.current && !pRef.current.contains(e.target)) setPtOpen(false); };
    document.addEventListener('mousedown', fn);
    return () => document.removeEventListener('mousedown', fn);
  }, []);

  const searchPet = (q) => {
    setPetQ(q); setPtOpen(true);
    const s = q.toLowerCase().trim();
    setPetResults(s ? pets.filter((p) =>
      p.name.toLowerCase().includes(s) || p.hn.includes(s) || p.owner.name.toLowerCase().includes(s)
    ).slice(0, 6) : []);
  };

  const selectPet = (p) => {
    setF({ ...f, hn: p.hn, petName: p.name, species: p.species, ownerName: p.owner.name, phone: p.owner.phone });
    setPetQ(`${p.name} — ${p.owner.name}`);
    setPetResults([]); setPtOpen(false);
  };

  const times = [];
  for (let h = 8; h <= 18; h++) { times.push(`${String(h).padStart(2,'0')}:00`); if (h < 18) times.push(`${String(h).padStart(2,'0')}:30`); }

  // ปุ่มนัดเร็ว — นับจากวันนี้ (local ไม่ใช้ toISOString กันวันเพี้ยน): +4 สัปดาห์ = วันเดิมของสัปดาห์, +1 ปี = วันเดิม
  const setDateFromToday = (addDays, addYears) => {
    const t = new Date();
    const d = new Date(t.getFullYear() + (addYears || 0), t.getMonth(), t.getDate() + (addDays || 0));
    setF((prev) => ({ ...prev, date: `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`, smsText: undefined }));
  };
  const quickDateBtn = {
    padding: '5px 11px', borderRadius: 'var(--radius-sm)',
    border: '1.5px solid #F0B97D', background: '#FFF1DF',
    color: '#B5651D', fontWeight: 700, fontSize: 12, cursor: 'pointer',
  };
  const canSave = f.petName.trim() && f.date;

  return (
    <Modal title={editAppt ? 'แก้ไขนัดหมาย' : 'เพิ่มนัดหมายใหม่'} onClose={onClose}
      footer={<>
        <button className="btn" onClick={onClose}>ยกเลิก</button>
        <button className="btn btn-primary" disabled={!canSave}
          onClick={() => {
            const full = resetReminderIfMoved(editAppt, { ...f, id: f.id || 'apt' + Date.now() });
            if (!editAppt) { onSave(full); return; }
            // แก้นัดเดิม: ส่งเฉพาะช่องที่แก้ — ฟอร์มเปิดค้างอยู่ ผลการโทร/สถานะ SMS ที่อีกเครื่องเพิ่งบันทึกต้องไม่ถูกทับ
            const patch = { id: editAppt.id, hn: full.hn, petName: full.petName };
            Object.keys(full).forEach((k) => { if (!window.opdSame(full[k], editAppt[k])) patch[k] = full[k]; });
            onSave(patch);
          }}>
          <Icon name="check" size={16} /> บันทึกนัด
        </button>
      </>}
    >
      <div className="form-grid">
        <Field label="ค้นหาสัตว์เลี้ยง *">
          <div ref={pRef} style={{ position: 'relative' }}>
            <input className="input" value={petQ}
              onChange={(e) => searchPet(e.target.value)}
              onFocus={() => setPtOpen(true)}
              placeholder="ชื่อสัตว์ / HN / ชื่อเจ้าของ..."
              autoFocus={!initPet} />
            {ptOpen && petResults.length > 0 ? (
              <div className="search-pop">
                {petResults.map((p) => (
                  <button key={p.hn} className="search-row" onClick={() => selectPet(p)}>
                    <div className="pet-avatar" style={{ width: 36, height: 36, fontSize: 18 }}>{SPECIES_EMOJI[p.species] || '🐾'}</div>
                    <div>
                      <div style={{ fontWeight: 700 }}>{p.name} <span style={{ color: 'var(--ink-faint)', fontWeight: 400, fontSize: 12 }}>HN {p.hn}</span></div>
                      <div style={{ fontSize: 12.5, color: 'var(--ink-soft)' }}>{p.owner.name} · {p.owner.phone}</div>
                    </div>
                  </button>
                ))}
              </div>
            ) : null}
          </div>
        </Field>

        {f.hn ? (
          <div style={{ padding: '9px 13px', background: 'var(--mint-soft)', borderRadius: 'var(--radius-sm)', fontSize: 13, color: 'var(--mint-deep)', display: 'flex', alignItems: 'center', gap: 8 }}>
            <Icon name="check" size={15} /> {SPECIES_EMOJI[f.species] || '🐾'} {f.petName} · HN {f.hn} · {f.ownerName} · {f.phone}
          </div>
        ) : null}
        {/* เจ้าของมีหลายเบอร์ → เลือกได้ว่าจะส่ง SMS เตือนนัดไปเบอร์ไหน (ค่าเริ่มต้น = เบอร์หลัก) */}
        {(() => {
          const po = f.hn ? ((pets || []).find((p) => p.hn === f.hn) || {}).owner : null;
          const list = po ? ownerPhones(po) : [];
          if (list.length < 2) return null;
          const cur = phoneDigits(f.phone);
          return (
            <Field label="ส่ง SMS ไปเบอร์">
              <select className="select" value={list.some((x) => phoneDigits(x.phone) === cur) ? cur : ''}
                onChange={(e) => { const x = list.find((y) => phoneDigits(y.phone) === e.target.value); if (x) setF((prev) => ({ ...prev, phone: x.phone })); }}>
                {list.some((x) => phoneDigits(x.phone) === cur) ? null : <option value="">{fmtPhone(f.phone) || '—'} (เบอร์ในนัดเดิม)</option>}
                {list.map((x) => <option key={x.phone} value={phoneDigits(x.phone)}>{fmtPhone(x.phone)}{x.primary ? ' (เบอร์หลัก)' : x.label ? ` (${x.label})` : ''}</option>)}
              </select>
            </Field>
          );
        })()}

        <div className="form-grid" style={{ gridTemplateColumns: '1fr 1fr', gap: 13 }}>
          <Field label="วันที่นัด *">
            <input className="input" type="date" value={f.date} onChange={(e) => setFClearSms({ date: e.target.value })} />
            <div style={{ display: 'flex', gap: 7, marginTop: 8, flexWrap: 'wrap' }}>
              <button type="button" onClick={() => setDateFromToday(28, 0)} style={quickDateBtn}>+ นัด 4 สัปดาห์</button>
              <button type="button" onClick={() => setDateFromToday(0, 1)} style={quickDateBtn}>+ นัด 1 ปี</button>
            </div>
          </Field>
          <Field label="เวลา">
            <select className="select" value={f.time} onChange={(e) => setF({ ...f, time: e.target.value })}>
              {times.map((t) => <option key={t}>{t}</option>)}
            </select>
          </Field>
        </div>

        <Field label="ประเภทการนัด">
          <div style={{ display: 'flex', gap: 7, flexWrap: 'wrap' }}>
            {APPT_TYPES.map((tp) => (
              <button key={tp} onClick={() => setFClearSms({ type: tp })} style={{
                padding: '7px 13px', borderRadius: 'var(--radius-sm)',
                border: f.type === tp ? '2px solid var(--navy)' : '1.5px solid var(--line)',
                background: f.type === tp ? 'var(--navy-soft)' : '#fff',
                fontWeight: f.type === tp ? 700 : 500, fontSize: 13.5,
                color: f.type === tp ? 'var(--navy)' : 'var(--ink-soft)', cursor: 'pointer',
              }}>{tp}</button>
            ))}
          </div>
        </Field>

        <div className="span2">
          <NotePresetField type={f.type} note={f.note}
            onChange={(v) => setFClearSms({ note: v })}
            notePresets={notePresets} onSavePresets={onSavePresets} rows={2} />
        </div>

        {/* ปุ่มเปิด/ปิดส่ง SMS เตือนอัตโนมัติ — เปิดไว้เป็นหลัก กดแล้วปิด (สีจาง) */}
        <div className="span2">
        <Field label="การแจ้งเตือน SMS">
          <button type="button" onClick={() => setF({ ...f, smsAuto: !smsOn })} style={{
            width: '100%', padding: '12px 16px', borderRadius: 'var(--radius-sm)',
            border: '2px solid var(--navy)',
            background: smsOn ? 'var(--navy)' : '#fff',
            color: smsOn ? '#fff' : 'var(--ink-faint)',
            fontWeight: 800, fontSize: 14.5, cursor: 'pointer',
            display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 8,
            opacity: smsOn ? 1 : 0.6, transition: 'all .15s',
          }}>
            📱 {smsOn ? 'ส่ง SMS เตือนอัตโนมัติ — เปิดอยู่' : 'ปิดส่ง SMS อัตโนมัติ (แตะเพื่อเปิด)'}
          </button>
          <div style={{ fontSize: 11.5, color: 'var(--ink-faint)', marginTop: 6 }}>
            ระบบจะเตือนลูกค้าก่อนวันนัด 1 วัน เวลา 8 โมงเช้า
          </div>
        </Field>
        </div>

        {/* พรีวิว/แก้ข้อความ SMS — โชว์เมื่อเปิดส่ง SMS · เก็บที่แก้เองลง smsText (ลิงก์ทุกหน้า) */}
        {smsOn && f.petName ? (
          <div className="span2">
            <SmsPreviewField appt={f} onChangeSmsText={(v) => setF({ ...f, smsText: v && v.length ? v : undefined })} />
          </div>
        ) : null}
      </div>
    </Modal>
  );
}

// ── Appointments Page ────────────────────────────────────────
// ── ป้ายเครดิต SMS คงเหลือ (ดึงจาก SMS2PRO ผ่าน /api/sms-credit) ──
function SmsCreditBadge() {
  const [st, setSt] = useState({ loading: true });
  const load = () => {
    setSt({ loading: true });
    fetch('/api/sms-credit')
      .then((r) => r.json())
      .then((d) => setSt({ loading: false, ...d }))
      .catch((e) => setSt({ loading: false, error: e.message }));
  };
  useEffect(() => { load(); }, []);

  const has = st.remaining != null;
  const low = has && st.remaining <= 50; // เครดิตต่ำ → เตือนสีแดง
  const box = {
    display: 'inline-flex', alignItems: 'center', gap: 8, padding: '7px 13px',
    borderRadius: 'var(--radius-sm)', fontWeight: 700, fontSize: 13,
    border: `1.5px solid ${low ? 'var(--blush-deep)' : 'var(--mint-deep)'}`,
    background: low ? 'var(--blush-soft)' : 'var(--mint-soft)',
    color: low ? 'var(--blush-deep)' : 'var(--mint-deep)',
  };
  return (
    <div style={box} title={st.error ? ('ดึงเครดิตไม่ได้: ' + st.error) : 'เครดิต SMS จาก SMS2PRO'}>
      <span>💳</span>
      {st.loading ? <span>กำลังโหลด...</span>
        : has ? <span>เครดิต {st.remaining.toLocaleString()}{st.used != null ? ` · ใช้ไป ${st.used.toLocaleString()}` : ''}</span>
        : <span>เครดิต —</span>}
      <button type="button" onClick={load} title="รีเฟรชเครดิต"
        style={{ background: 'none', border: 'none', cursor: 'pointer', fontSize: 13, padding: 0, color: 'inherit', opacity: st.loading ? .4 : 1 }}>↻</button>
    </div>
  );
}

function AppointmentsView({ appointments, pets, onAdd, onUpdate, onDelete, onOpenPet, pushToast, notePresets, onSavePresets, smsPresets, onSaveSmsPresets, ownerMode = false, staffStart, onSaveStaffStart }) {
  const todayStr = todayISO();
  const [selectedDay, setSelectedDay] = useState(todayStr);
  const [showForm, setShowForm] = useState(false);
  const [editAppt, setEditAppt] = useState(null);
  const [prefillPet, setPrefillPet] = useState(null);   // สัตว์ที่กด "+ นัด" มาจากรายการตามวัคซีน
  // วันพรุ่งนี้ (local — ไม่ใช้ toISOString กัน UTC+7 เพี้ยน)
  const tmr = new Date(); tmr.setDate(tmr.getDate() + 1);
  const tomorrowStr = `${tmr.getFullYear()}-${String(tmr.getMonth() + 1).padStart(2, '0')}-${String(tmr.getDate()).padStart(2, '0')}`;
  // smsModal = { appt } (เตือนนัด) หรือ {} (ส่งเอง) | null
  const [smsModal, setSmsModal] = useState(null);
  const sendSms = (a) => setSmsModal({ appt: a });            // เปิด modal เตือนนัด (แก้ข้อความได้)
  const openFreeSms = () => setSmsModal({ appt: null });      // เปิด modal ส่งเอง (กรอกเบอร์+ข้อความ)

  const dayAppts = useMemo(() =>
    appointments.filter((a) => a.date === selectedDay).sort((a, b) => (a.time || '').localeCompare(b.time || '')),
    [appointments, selectedDay]);

  const upcoming = useMemo(() =>
    appointments
      .filter((a) => a.date >= todayStr && a.status !== 'cancelled')
      .sort((a, b) => a.date.localeCompare(b.date) || (a.time || '').localeCompare(b.time || ''))
      .slice(0, 20),
    [appointments, todayStr]);

  const thisWeek = useMemo(() => {
    const end = new Date(); end.setDate(end.getDate() + 7);
    // format แบบ local (toISOString ทำให้วันเพี้ยนใน UTC+7)
    const endISO = `${end.getFullYear()}-${String(end.getMonth() + 1).padStart(2, '0')}-${String(end.getDate()).padStart(2, '0')}`;
    return upcoming.filter((a) => a.date <= endISO).length;
  }, [upcoming]);

  const openAdd = () => { setEditAppt(null); setPrefillPet(null); setShowForm(true); };
  const openEdit = (a) => { setEditAppt(a); setPrefillPet(null); setShowForm(true); };

  return (
    <div>
      {/* summary bar */}
      <div style={{ display: 'flex', gap: 12, marginBottom: 18, flexWrap: 'wrap', alignItems: 'center' }}>
        <div style={{ display: 'flex', gap: 10 }}>
          <div className="stat-tile tint-powder" style={{ minWidth: 0, flex: 1 }}>
            <div className="v">{appointments.filter((a) => a.date === todayStr && a.status !== 'cancelled').length}</div>
            <div className="l">นัดวันนี้</div>
          </div>
          <div className="stat-tile tint-butter" style={{ minWidth: 0, flex: 1 }}>
            <div className="v">{thisWeek}</div>
            <div className="l">สัปดาห์นี้</div>
          </div>
          {/* สถิติเดือนนี้ (นัดที่เลยวันแล้วถูกปิดอัตโนมัติ → ตัวเลขนี้สะท้อนของจริง) */}
          <div className="stat-tile tint-mint" style={{ minWidth: 0, flex: 1 }}>
            <div className="v">{appointments.filter((a) => a.date.startsWith(todayStr.slice(0, 7)) && (a.status === 'done' || a.status === 'arrived')).length}</div>
            <div className="l">มาแล้ว (เดือนนี้)</div>
          </div>
          <div className="stat-tile" style={{ minWidth: 0, flex: 1 }}>
            <div className="v">{appointments.filter((a) => a.date.startsWith(todayStr.slice(0, 7)) && a.status === 'missed').length}</div>
            <div className="l">ไม่มาตามนัด (เดือนนี้)</div>
          </div>
        </div>
        <div style={{ flex: 1 }}></div>
        <SmsCreditBadge />
        <button className="btn btn-lg btn-soft" style={{ color: 'var(--navy)', borderColor: 'var(--navy)' }} onClick={openFreeSms}>
          📱 ส่ง SMS เอง
        </button>
        <button className="btn btn-primary btn-lg" onClick={openAdd}>
          <Icon name="plus" size={18} /> เพิ่มนัดใหม่
        </button>
      </div>

      {ownerMode ? <ApptOutcomeReport appointments={appointments} todayStr={todayStr} staffStart={staffStart} onSaveStaffStart={onSaveStaffStart} /> : null}

      <div style={{ display: 'grid', gridTemplateColumns: '1fr 360px', gap: 16, alignItems: 'start' }}>
        {/* left: calendar + day detail */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
          {/* ตามวัคซีน — ดึงลูกค้ากลับมาฉีดเข็มที่ค้าง (เฉพาะตัวที่ยังไม่ได้นัด) */}
          <VaccineRecallPanel
            pets={pets} appointments={appointments} todayStr={todayStr}
            onOpenPet={onOpenPet}
            onSms={(phone, msg) => setSmsModal({ appt: null, phone, msg })}
            onCreateAppt={(hn) => { const p = (pets || []).find((x) => x.hn === hn); if (p) { setEditAppt(null); setPrefillPet(p); setShowForm(true); } }}
          />
          <div className="card card-pad">
            <MiniCalendar appointments={appointments} selectedDay={selectedDay} onSelectDay={setSelectedDay} />
          </div>

          <div className="card">
            <div className="card-head"
              style={{ background: 'var(--powder-soft)', borderBottom: '2.5px solid var(--powder-deep)', padding: '11px 16px' }}>
              <span style={{ fontWeight: 800, fontSize: 14.5, color: 'var(--powder-deep)', display: 'inline-flex', alignItems: 'center', gap: 8 }}>
                <span style={{ background: 'var(--powder-deep)', color: '#fff', borderRadius: 8, width: 30, height: 30, display: 'inline-flex', alignItems: 'center', justifyContent: 'center' }}>
                  <Icon name="clock" size={16} />
                </span>
                นัด — {dateTHShort(selectedDay)}
              </span>
              <span className="chip chip-powder">{dayAppts.length} รายการ</span>
            </div>
            <div className="card-pad" style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
              {dayAppts.length === 0 ? (
                <div className="queue-empty" style={{ textAlign: 'center' }}>
                  <div style={{ fontSize: 28, marginBottom: 6 }}>📭</div>
                  ไม่มีนัดวันนี้
                  <div style={{ marginTop: 10 }}>
                    <button className="btn btn-primary btn-sm" onClick={openAdd}><Icon name="plus" size={14} /> เพิ่มนัด</button>
                  </div>
                </div>
              ) : dayAppts.map((a) => (
                <ApptCard key={a.id} appt={a} onUpdate={onUpdate} onEdit={() => openEdit(a)} onOpenPet={onOpenPet} onSendSms={sendSms} onDelete={onDelete} />
              ))}
            </div>
          </div>
        </div>

        {/* right: upcoming list + ปุ่มส่ง SMS เตือน */}
        <div className="card case-right">
          <div className="card-head">
            <span>📱 ส่ง SMS เตือนนัด</span>
            <span className="chip chip-navy">{upcoming.length}</span>
          </div>
          <div className="card-pad" style={{ maxHeight: 620, overflowY: 'auto' }}>
            {upcoming.length === 0 ? (
              <div className="queue-empty">ยังไม่มีนัด</div>
            ) : upcoming.map((a) => {
              const isTomorrow = a.date === tomorrowStr;
              const phone = String(a.phone || '').replace(/[^0-9+]/g, '');
              return (
                <div key={a.id} className="hist-item" style={{ borderLeft: isTomorrow ? '3px solid var(--blush-deep)' : undefined, paddingLeft: isTomorrow ? 9 : undefined }}>
                  <div className="hist-date" style={{ cursor: 'pointer' }} onClick={() => setSelectedDay(a.date)}>
                    <span className="chip chip-powder" style={{ fontSize: 11.5 }}>{dateTHShort(a.date)}</span>
                    {a.time ? <span style={{ color: 'var(--ink-faint)', fontWeight: 600, fontSize: 12 }}>{a.time}</span> : null}
                    {a.date === todayStr ? <span className="chip chip-blush" style={{ fontSize: 11 }}>วันนี้!</span>
                      : isTomorrow ? <span className="chip chip-blush" style={{ fontSize: 11 }}>พรุ่งนี้</span> : null}
                  </div>
                  <div style={{ fontWeight: 700, fontSize: 14.5, cursor: 'pointer' }} onClick={() => setSelectedDay(a.date)}>{SPECIES_EMOJI[a.species] || '🐾'} {a.petName}</div>
                  <div style={{ display: 'flex', gap: 6, marginTop: 3, flexWrap: 'wrap', alignItems: 'center' }}>
                    <span className={`chip ${APPT_CHIP[a.type] || ''}`} style={{ fontSize: 12 }}>{a.type}</span>
                    <span style={{ fontSize: 12.5, color: 'var(--ink-soft)' }}>{a.ownerName}</span>
                    <ApptSmsStatus a={a} onToggle={() => onUpdate({ ...a, smsAuto: a.smsAuto === false })} />
                  </div>
                  <div style={{ fontSize: 12.5, color: 'var(--ink-soft)', marginTop: 2, display: 'flex', alignItems: 'center', gap: 5 }}>
                    <Icon name="phone" size={12} style={{ color: 'var(--ink-faint)' }} /> {phone || '— ไม่มีเบอร์ —'}
                  </div>
                  {a.note ? <div className="hist-items" style={{ marginTop: 3 }}>{a.note}</div> : null}
                  {/* ปุ่มส่ง SMS + แก้ไขนัด */}
                  <div style={{ marginTop: 8, display: 'flex', gap: 6 }}>
                    {a.reminderSent ? (
                      <button className="btn btn-sm" style={{ flex: 1, color: 'var(--mint-deep)', borderColor: 'var(--mint-deep)', background: 'var(--mint-soft)', fontWeight: 700 }} onClick={() => sendSms(a)}>
                        ✓ ส่งแล้ว · ส่งอีกครั้ง
                      </button>
                    ) : (
                      <button className="btn btn-sm btn-primary" style={{ flex: 1 }} onClick={() => sendSms(a)}>
                        📱 ส่ง SMS เตือน
                      </button>
                    )}
                    <button className="btn btn-sm" style={{ flexShrink: 0 }} onClick={() => openEdit(a)} title="แก้ไขรายละเอียดนัด">
                      <Icon name="edit" size={14} /> แก้ไข
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </div>

      {showForm ? (
        <ApptFormModal
          pets={pets} defaultDate={selectedDay} editAppt={editAppt} defaultPet={prefillPet || undefined}
          defaultType={prefillPet ? 'วัคซีน' : undefined}
          notePresets={notePresets} onSavePresets={onSavePresets}
          onClose={() => { setShowForm(false); setEditAppt(null); setPrefillPet(null); }}
          onSave={(appt) => {
            if (editAppt) onUpdate(appt); else onAdd(appt);
            setShowForm(false); setEditAppt(null); setPrefillPet(null);
          }}
        />
      ) : null}

      {smsModal ? (
        <SmsComposerModal
          title={smsModal.appt ? `ส่ง SMS เตือนนัด — ${smsModal.appt.petName}` : 'ส่ง SMS'}
          appt={smsModal.appt || undefined}
          notePresets={notePresets} onSavePresets={onSavePresets}
          smsPresets={smsPresets} onSaveSmsPresets={onSaveSmsPresets}
          initPhone={smsModal.appt ? smsModal.appt.phone : (smsModal.phone || '')}
          initMsg={smsModal.appt ? buildReminderMsg(smsModal.appt) : (smsModal.msg || '')}
          onClose={() => setSmsModal(null)}
          onSaveAppt={(d) => { onUpdate(d); pushToast && pushToast('บันทึกนัดแล้ว'); }}
          onSend={(phone, msgList, draft, result) => {
            if (result && result.ok) {
              if (smsModal.appt) onUpdate({ ...(draft || smsModal.appt), reminderSent: true, reminderSentAt: todayISO(), reminderVia: 'manual' });
              pushToast && pushToast(`✅ ส่ง SMS สำเร็จ ${result.sent} ข้อความ ถึง ${phone}`);
              setSmsModal(null);
            } else {
              pushToast && pushToast(`❌ ส่งไม่สำเร็จ: ${(result && result.error) || 'ลองใหม่อีกครั้ง'}`);
            }
          }}
        />
      ) : null}
    </div>
  );
}

Object.assign(window, { AppointmentsView, ApptFormModal, ApptSmsStatus, APPT_TYPES, APPT_COLORS, APPT_CHIP, apptOutcome, apptStats, dateTHShort, ApptOutcomeReport });
