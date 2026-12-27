// ── Case view: pet profile + today record + charges + history ──
var { useState, useEffect, useRef, useMemo } = React;

// ── กราฟน้ำหนักย้อนหลัง (เส้น) — จุดสุดท้ายคือน้ำหนักที่กำลังคีย์วันนี้ (ถ้ามี) ──
// rows = [{ date, w, today? }] เรียงเก่า→ใหม่แล้ว
function WeightChart({ rows, height = 190 }) {
  const ref = useRef(null);
  const [w, setW] = useState(560);
  const [hover, setHover] = useState(null);
  useEffect(() => {
    if (ref.current) setW(ref.current.offsetWidth);
    const ro = new ResizeObserver((e) => setW(e[0].contentRect.width));
    if (ref.current) ro.observe(ref.current);
    return () => ro.disconnect();
  }, []);
  const pad = { l: 44, r: 16, t: 14, b: 30 };
  const cw = Math.max(60, w - pad.l - pad.r), ch = height - pad.t - pad.b;
  const ws = rows.map((r) => r.w);
  // แกน Y เผื่อหัวท้าย 10% เพื่อไม่ให้เส้นแตะขอบ · น้ำหนักเท่ากันทุกครั้ง ให้เส้นอยู่กลาง
  const lo = Math.min(...ws), hi = Math.max(...ws);
  const span = hi - lo || Math.max(hi * 0.2, 1);
  const yMin = lo - span * 0.15, yMax = hi + span * 0.15;
  const X = (i) => pad.l + (rows.length === 1 ? cw / 2 : (cw * i) / (rows.length - 1));
  const Y = (v) => pad.t + ch * (1 - (v - yMin) / (yMax - yMin));
  const line = rows.map((r, i) => `${i === 0 ? 'M' : 'L'}${X(i).toFixed(1)},${Y(r.w).toFixed(1)}`).join(' ');
  const area = rows.length > 1 ? `${line} L${X(rows.length - 1).toFixed(1)},${pad.t + ch} L${X(0).toFixed(1)},${pad.t + ch} Z` : '';
  const ticks = [0, 0.5, 1].map((g) => yMin + (yMax - yMin) * g);
  const labelEvery = Math.max(1, Math.ceil(rows.length / 7));
  return (
    <div ref={ref} style={{ width: '100%', position: 'relative' }}>
      <svg width={w} height={height} style={{ overflow: 'visible', fontFamily: 'inherit', display: 'block' }}>
        {ticks.map((t, i) => (
          <g key={i}>
            <line x1={pad.l} x2={pad.l + cw} y1={Y(t)} y2={Y(t)} stroke="var(--line)" strokeWidth={1} />
            <text x={pad.l - 7} y={Y(t) + 4} textAnchor="end" fontSize={10.5} fill="var(--ink-faint)">{(Math.round(t * 10) / 10).toFixed(1)}</text>
          </g>
        ))}
        {area ? <path d={area} fill="var(--powder-soft)" opacity={0.75} /> : null}
        {rows.length > 1 ? <path d={line} fill="none" stroke="var(--powder-deep)" strokeWidth={2.4} strokeLinejoin="round" strokeLinecap="round" /> : null}
        {rows.map((r, i) => (
          <g key={i} onMouseEnter={() => setHover(i)} onMouseLeave={() => setHover(null)} style={{ cursor: 'pointer' }}>
            <circle cx={X(i)} cy={Y(r.w)} r={hover === i ? 6.5 : r.today ? 5.5 : 4}
              fill={r.today ? 'var(--mint-deep)' : 'var(--surface)'} stroke={r.today ? 'var(--mint-deep)' : 'var(--powder-deep)'} strokeWidth={2.2} />
            <circle cx={X(i)} cy={Y(r.w)} r={13} fill="transparent" />
            {i % labelEvery === 0 || i === rows.length - 1 ? (
              <text x={X(i)} y={height - 9} textAnchor="middle" fontSize={10.5} fill="var(--ink-faint)">
                {String(r.date || '').slice(8, 10)}/{String(r.date || '').slice(5, 7)}
              </text>
            ) : null}
          </g>
        ))}
      </svg>
      {hover != null ? (
        <div style={{ position: 'absolute', left: Math.min(Math.max(X(hover), 52), w - 52), top: Y(rows[hover].w) - 44, transform: 'translateX(-50%)',
          background: 'var(--ink)', color: '#fff', padding: '5px 10px', borderRadius: 8, fontSize: 12, whiteSpace: 'nowrap', pointerEvents: 'none', fontWeight: 600 }}>
          {rows[hover].w} kg · {dateTH(rows[hover].date)}{rows[hover].today ? ' (วันนี้)' : ''}
        </div>
      ) : null}
    </div>
  );
}

// ── Vet selector with inline "add" and per-vet delete ──
// ใช้เลือกได้ทั้ง "หมอ" และ "ผู้ช่วย" (เคสอาบน้ำตัดขน) — เปลี่ยนป้ายผ่าน personWord/addLabel
function VetSelector({ vets, value, onChange, onAddVet, onDeleteVet, personWord = 'สัตวแพทย์', addLabel = 'เพิ่มหมอ' }) {
  const [adding, setAdding] = useState(false);
  const [open, setOpen] = useState(false);
  const [name, setName] = useState('');
  const ref = useRef(null);

  // close dropdown when clicking outside
  useEffect(() => {
    if (!open) return;
    const handler = (e) => { if (ref.current && !ref.current.contains(e.target)) setOpen(false); };
    document.addEventListener('mousedown', handler);
    return () => document.removeEventListener('mousedown', handler);
  }, [open]);

  const doAdd = () => {
    if (!name.trim()) return;
    onAddVet(name.trim()); onChange(name.trim());
    setAdding(false); setName(''); setOpen(false);
  };
  const doDelete = (v, e) => {
    e.stopPropagation();
    if (!confirm(`ลบ${personWord} "${v}" ออกจากรายการ?`)) return;
    if (value === v && vets.length > 1) onChange(vets.find((x) => x !== v));
    onDeleteVet && onDeleteVet(v);
    setOpen(false);
  };

  return (
    <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
      {adding ? (
        <>
          <input className="input" value={name} autoFocus onChange={(e) => setName(e.target.value)}
            onKeyDown={(e) => { if (e.key === 'Enter') doAdd(); if (e.key === 'Escape') { setAdding(false); setName(''); } }}
            placeholder={`ชื่อ${personWord}ใหม่...`} style={{ flex: 1 }} />
          <button className="btn btn-primary btn-sm" onClick={doAdd} disabled={!name.trim()}>เพิ่ม</button>
          <button className="btn btn-sm" onClick={() => { setAdding(false); setName(''); }}>ยกเลิก</button>
        </>
      ) : (
        <>
          <div ref={ref} style={{ flex: 1, position: 'relative' }}>
            <button type="button" onClick={() => setOpen((o) => !o)}
              style={{ width: '100%', textAlign: 'left', background: 'var(--surface)', border: '1.5px solid var(--line)', borderRadius: 'var(--radius-sm)', padding: '8px 32px 8px 11px', fontSize: 14, cursor: 'pointer', color: 'var(--ink)', position: 'relative', lineHeight: 1.4 }}>
              {value || '—'}
              <span style={{ position: 'absolute', right: 10, top: '50%', transform: 'translateY(-50%)', pointerEvents: 'none', color: 'var(--ink-faint)', fontSize: 11 }}>▾</span>
            </button>
            {open && (
              <div style={{ position: 'absolute', zIndex: 999, top: 'calc(100% + 3px)', left: 0, right: 0, background: 'var(--surface)', border: '1.5px solid var(--line)', borderRadius: 'var(--radius-sm)', boxShadow: '0 4px 16px rgba(0,0,0,.12)', overflow: 'hidden' }}>
                {vets.map((v) => (
                  <div key={v} style={{ display: 'flex', alignItems: 'center', background: v === value ? 'var(--navy)' : 'transparent' }}>
                    <button type="button"
                      style={{ flex: 1, textAlign: 'left', background: 'none', border: 'none', padding: '9px 12px', cursor: 'pointer', fontSize: 14, color: v === value ? '#fff' : 'var(--ink)', lineHeight: 1.4 }}
                      onClick={() => { onChange(v); setOpen(false); }}>
                      {v}
                    </button>
                    {onDeleteVet && (
                      <button type="button" title={`ลบ ${v}`}
                        style={{ background: 'none', border: 'none', cursor: 'pointer', color: v === value ? 'rgba(255,255,255,.7)' : 'var(--ink-faint)', fontSize: 15, padding: '6px 10px', lineHeight: 1, flexShrink: 0 }}
                        onClick={(e) => doDelete(v, e)}>
                        ×
                      </button>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>
          <button className="btn btn-sm" onClick={() => setAdding(true)} title={`เพิ่ม${personWord}`}>
            <Icon name="plus" size={14} /> {addLabel}
          </button>
        </>
      )}
    </div>
  );
}

// ── Media upload ──
function MediaUpload({ media, onChange }) {
  const fileRef = useRef(null);
  const [drag, setDrag] = useState(false);
  const handleFiles = async (files) => {
    const picked = [...files].slice(0, 10 - media.length);
    const toAdd = [];
    for (const f of picked) {
      if (f.type.startsWith('video')) {
        // วิดีโอใหญ่เกินกว่าจะเก็บใน localStorage — ดูได้เฉพาะเซสชันนี้
        toAdd.push({ type: 'video', url: URL.createObjectURL(f), name: f.name, session: true });
      } else {
        try { toAdd.push({ type: 'image', url: await imageToDataURL(f, 900, 0.72), name: f.name }); }
        catch (e) { toAdd.push({ type: 'image', url: URL.createObjectURL(f), name: f.name, session: true }); }
      }
    }
    onChange([...media, ...toAdd]);
  };
  return (
    <div>
      <div className={'media-drop' + (drag ? ' dragging' : '')} onClick={() => fileRef.current.click()} onDragOver={(e) => { e.preventDefault(); setDrag(true); }} onDragLeave={() => setDrag(false)} onDrop={(e) => { e.preventDefault(); setDrag(false); handleFiles(e.dataTransfer.files); }}>
        <input ref={fileRef} type="file" multiple accept="image/*,video/*" style={{ display: 'none' }} onChange={(e) => handleFiles(e.target.files)} />
        <Icon name="camera" size={26} style={{ opacity: .4 }} />
        <div style={{ fontWeight: 600, fontSize: 14 }}>แตะหรือลากไฟล์มาวางตรงนี้</div>
        <div style={{ fontSize: 12.5, color: 'var(--ink-faint)' }}>รูปภาพ / วิดีโอ · สูงสุด 10 ไฟล์</div>
      </div>
      {media.length > 0 && (
        <div className="media-grid">
          {media.map((m, i) => (
            <div key={i} className="media-thumb">
              {m.type === 'video' ? <video src={m.url} controls style={{ width: '100%', height: '100%', objectFit: 'cover', display: 'block' }} /> : <img src={m.url} alt={m.name} style={{ width: '100%', height: '100%', objectFit: 'cover', display: 'block' }} />}
              <button className="media-del" onClick={(e) => { e.stopPropagation(); onChange(media.filter((_, j) => j !== i)); }}>×</button>
              <div className="media-label">{m.name}</div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

const SVC_CATS = ['บริการ','ยา','เวชภัณฑ์','อาหาร','ของใช้','แล็บ','วัคซีน','ผ่าตัด','ทั่วไป'];
// เลือกหมวด หรือพิมพ์หมวดใหม่เอง (กด "➕ เพิ่มหมวดใหม่..." → พิมพ์ชื่อได้ · กด ▼ กลับไปเลือกจากรายการ)
function CatSelect({ value, cats, onChange, style }) {
  const [adding, setAdding] = useState(false);
  const inList = cats.includes(value);
  if (adding || (value && !inList)) {
    return (
      <div style={{ display: 'flex', gap: 4, alignItems: 'center' }}>
        <input className="input" value={value} onChange={(e) => onChange(e.target.value)} placeholder="ชื่อหมวดใหม่..." style={style} autoFocus />
        <button type="button" className="btn btn-sm" style={{ fontSize: 11, padding: '3px 6px', flexShrink: 0 }} title="เลือกจากรายการ"
          onClick={() => { setAdding(false); onChange(cats[0] || 'บริการ'); }}>▼</button>
      </div>
    );
  }
  return (
    <select className="select" value={value} style={style}
      onChange={(e) => { if (e.target.value === '__new__') { setAdding(true); onChange(''); } else onChange(e.target.value); }}>
      {cats.map((c) => <option key={c} value={c}>{c}</option>)}
      <option value="__new__">➕ เพิ่มหมวดใหม่...</option>
    </select>
  );
}

// ── Service Manager Modal ──
function ServiceManagerModal({ services, stock, pins = [], onSavePins, onAdd, onSaveService, onDeleteService, onUpdateService, onClose }) {
  const [q, setQ] = useState('');
  const [catFilter, setCatFilter] = useState('ทั้งหมด');
  const [newItem, setNewItem] = useState({ name: '', cat: 'บริการ', price: '' });
  const [editId, setEditId] = useState(null);
  const [editForm, setEditForm] = useState(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState(null);
  const all = useMemo(() => [
    ...services.map((s) => ({ ...s, kind: 'svc', emoji: s.emoji || '💼' })),
    ...stock.map((s) => ({ ...s, kind: 'stk', emoji: s.emoji || '📦' })),
  ], [services, stock]);
  const categories = useMemo(() => {
    const cats = new Set(all.map(s => s.cat));
    return ['ทั้งหมด', ...Array.from(cats).sort()];
  }, [all]);
  // หมวดให้เลือกใน dropdown = หมวดตั้งต้น + หมวดที่เคยเพิ่มเองในข้อมูลจริง (โผล่ให้เลือกครั้งต่อไป)
  const svcCats = useMemo(() => {
    const set = new Set(SVC_CATS);
    all.forEach((s) => { if (s.cat) set.add(s.cat); });
    return Array.from(set);
  }, [all]);
  // ── ปักหมุด: รายการที่ให้ขึ้นบนสุดเวลากดช่องค้นหาในบิล (เรียงลำดับเองได้) ──
  const pinKind = (x) => (x.kind === 'svc' ? 'svc' : 'stock');
  const pinRes = useMemo(() => resolvePins(pins, services, stock), [pins, services, stock]);
  const isPinned = (x) => pinRes.seen.has(pinKind(x) + '|' + x.id);
  // บันทึกจากรายการที่หาเจอจริงเท่านั้น (ทิ้งหมุดของรายการที่ถูกลบไปแล้ว · ชื่อเป็นปัจจุบัน)
  const savePins = (list) => onSavePins && onSavePins(list.map((x) => ({ kind: pinKind(x), id: x.id, name: x.name })));
  const togglePin = (x) => (isPinned(x)
    ? savePins(pinRes.list.filter((p) => !(p.kind === pinKind(x) && p.id === x.id)))
    : savePins([...pinRes.list, { ...x, kind: pinKind(x) }]));
  const movePin = (i, d) => {
    const j = i + d; if (j < 0 || j >= pinRes.list.length) return;
    const list = [...pinRes.list]; [list[i], list[j]] = [list[j], list[i]]; savePins(list);
  };
  const filtered = all.filter((s) => {
    const matchCat = catFilter === 'ทั้งหมด' || s.cat === catFilter;
    const matchQ = !q || s.name.toLowerCase().includes(q.toLowerCase());
    return matchCat && matchQ;
  });
  return (
    <Modal title="📋 จัดการรายการ" onClose={onClose} wide>
      <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
        <input className="input" value={q} onChange={(e) => setQ(e.target.value)} placeholder="ค้นหารายการ..." autoFocus />
        <div className="seg" style={{ width: '100%', justifyContent: 'flex-start', overflowX: 'auto', gap: 2, padding: '2px' }}>
          {categories.map((c) => (
            <button key={c} className="btn btn-sm" style={{ fontSize: 12, whiteSpace: 'nowrap', background: catFilter === c ? 'var(--navy)' : 'transparent', color: catFilter === c ? '#fff' : 'var(--ink-soft)', border: 'none', borderRadius: 'var(--radius-sm)' }}
              onClick={() => setCatFilter(c)}>
              {c}
            </button>
          ))}
        </div>
        {onSavePins ? (
          <div style={{ border: '1.5px solid var(--butter)', background: 'var(--butter-soft)', borderRadius: 'var(--radius-sm)', padding: '8px 10px' }}>
            <div style={{ display: 'flex', alignItems: 'baseline', gap: 8, flexWrap: 'wrap', marginBottom: pinRes.list.length ? 7 : 0 }}>
              <b style={{ fontSize: 13.5 }}>📌 ขึ้นบนสุดเวลากดช่องค้นหา</b>
              <span style={{ fontSize: 11.5, color: 'var(--ink-faint)' }}>
                {pinRes.list.length ? 'เรียงตามลำดับนี้ · กด ▲ ▼ เพื่อเลื่อน' : 'กด 📌 ที่รายการด้านล่างเพื่อปักหมุด — แนะนำปักรายการ 📦 จากสต็อก (ตัดสต็อกให้อัตโนมัติ)'}
              </span>
            </div>
            {pinRes.list.length ? (
              <div style={{ maxHeight: 190, overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: 4 }}>
                {pinRes.list.map((p, i) => (
                  <div key={p.kind + '|' + p.id} style={{ display: 'flex', alignItems: 'center', gap: 8, background: 'var(--surface)', border: '1px solid var(--line)', borderRadius: 8, padding: '4px 8px', fontSize: 13 }}>
                    <span style={{ width: 22, textAlign: 'right', color: 'var(--ink-faint)', fontVariantNumeric: 'tabular-nums' }}>{i + 1}.</span>
                    <span>{p.emoji || (p.kind === 'svc' ? '💼' : '📦')}</span>
                    <b style={{ flex: 1, minWidth: 0, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{p.name}</b>
                    <span className={'chip ' + (p.kind === 'svc' ? '' : 'chip-mint')} style={{ fontSize: 10.5, whiteSpace: 'nowrap' }}>{p.kind === 'svc' ? '💼 บริการ · ไม่ตัดสต็อก' : '📦 ตัดสต็อก'}</span>
                    <span style={{ fontWeight: 700, color: 'var(--mint-deep)', minWidth: 52, textAlign: 'right' }}>{fmtB(p.price)}</span>
                    <button className="btn btn-sm" style={{ padding: '2px 8px' }} disabled={i === 0} title="เลื่อนขึ้น" onClick={() => movePin(i, -1)}>▲</button>
                    <button className="btn btn-sm" style={{ padding: '2px 8px' }} disabled={i === pinRes.list.length - 1} title="เลื่อนลง" onClick={() => movePin(i, 1)}>▼</button>
                    <button className="btn btn-sm" style={{ padding: '2px 8px', color: 'var(--blush-deep)' }} title="เอาออกจากปักหมุด" onClick={() => togglePin(p)}>✕</button>
                  </div>
                ))}
              </div>
            ) : null}
          </div>
        ) : null}
        <div style={{ maxHeight: 380, overflowY: 'auto', border: '1px solid var(--line)', borderRadius: 'var(--radius-sm)' }}>
          <table className="tbl">
            <thead><tr><th>รายการ</th><th>หมวด</th><th className="num">ราคา</th><th style={{ width: 90 }}>ข้อมูล</th><th style={{ width: 196 }}></th></tr></thead>
            <tbody>
              {filtered.length === 0 ? (
                <tr><td colSpan="5" style={{ textAlign: 'center', color: 'var(--ink-faint)', padding: 20 }}>ไม่พบรายการ</td></tr>
              ) : filtered.map((s) => {
                if (editId === s.id) {
                  return (
                    <tr key={s.id} style={{ background: 'var(--powder-soft, #f0f4ff)' }}>
                      <td><input className="input" value={editForm.name} onChange={(e) => setEditForm({ ...editForm, name: e.target.value })} style={{ fontSize: 13, padding: '4px 8px' }} /></td>
                      <td>
                        <CatSelect value={editForm.cat} cats={svcCats} onChange={(v) => setEditForm({ ...editForm, cat: v })} style={{ fontSize: 12, padding: '4px 6px' }} />
                      </td>
                      <td className="num"><input className="input" type="number" value={editForm.price} onChange={(e) => setEditForm({ ...editForm, price: e.target.value })} style={{ width: 72, fontSize: 13, padding: '4px 8px', textAlign: 'right' }} /></td>
                      <td></td>
                      <td>
                        <div style={{ display: 'flex', gap: 4 }}>
                          <button className="btn btn-sm btn-primary" style={{ fontSize: 12 }}
                            onClick={() => {
                              if (!editForm.name.trim()) return;
                              onUpdateService && onUpdateService({ ...s, name: editForm.name.trim(), price: parseFloat(editForm.price) || 0, cat: editForm.cat });
                              setEditId(null);
                            }}>บันทึก</button>
                          <button className="btn btn-sm" style={{ fontSize: 12 }} onClick={() => setEditId(null)}>ยกเลิก</button>
                        </div>
                      </td>
                    </tr>
                  );
                }
                return (
                  <tr key={s.id} style={{ background: s.kind === 'stk' ? 'var(--paper)' : 'transparent' }}>
                    <td><span style={{ marginRight: 7 }}>{s.emoji || '📦'}</span><b>{s.name}</b></td>
                    <td><span className="chip" style={{ fontSize: 11 }}>{s.cat}</span></td>
                    <td className="num" style={{ fontWeight: 700, color: 'var(--mint-deep)' }}>{fmtB(s.price)}</td>
                    <td style={{ fontSize: 12, color: 'var(--ink-faint)' }}>
                      {s.kind === 'stk' ? <>คงเหลือ {s.qty} {s.unit}</> : <>💼 บริการ</>}
                    </td>
                    <td>
                      <div style={{ display: 'flex', gap: 4, alignItems: 'center' }}>
                        {onSavePins ? (
                          <button className="btn btn-sm" title={isPinned(s) ? 'เอาออกจากปักหมุด' : 'ปักหมุด — ให้ขึ้นบนสุดเวลากดช่องค้นหา'} onClick={() => togglePin(s)}
                            style={{ fontSize: 13, padding: '3px 7px', opacity: isPinned(s) ? 1 : 0.45,
                              background: isPinned(s) ? 'var(--butter-soft)' : undefined, borderColor: isPinned(s) ? 'var(--butter-deep)' : undefined }}>📌</button>
                        ) : null}
                        <button className="btn btn-sm btn-primary" style={{ fontSize: 12 }} onClick={() => { onAdd(s); }}>+ เพิ่ม</button>
                        {s.kind === 'svc' && (
                          confirmDeleteId === s.id ? (
                            <>
                              <button className="btn btn-sm" style={{ fontSize: 11, background: 'var(--blush-soft)', color: 'var(--blush-deep)', borderColor: 'var(--blush-deep)', fontWeight: 700 }}
                                onClick={() => { onDeleteService && onDeleteService(s.id); setConfirmDeleteId(null); }}>ลบ?</button>
                              <button className="btn btn-sm" style={{ fontSize: 11 }} onClick={() => setConfirmDeleteId(null)}>ไม่</button>
                            </>
                          ) : (
                            <>
                              <button className="btn btn-sm" style={{ fontSize: 13, padding: '3px 7px' }} title="แก้ไข"
                                onClick={() => { setEditId(s.id); setEditForm({ name: s.name, cat: s.cat || 'บริการ', price: String(s.price) }); setConfirmDeleteId(null); }}>✏️</button>
                              <button className="btn btn-sm" style={{ fontSize: 13, padding: '3px 7px', color: 'var(--blush-deep)' }} title="ลบ"
                                onClick={() => { setConfirmDeleteId(s.id); setEditId(null); }}>🗑</button>
                            </>
                          )
                        )}
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
        <div style={{ borderTop: '2px solid var(--line)', paddingTop: 12 }}>
          <div style={{ fontWeight: 700, fontSize: 13, marginBottom: 8, color: 'var(--ink-soft)' }}>+ เพิ่มรายการใหม่</div>
          <div style={{ display: 'flex', gap: 8, alignItems: 'flex-end' }}>
            <div style={{ flex: 1, display: 'flex', flexDirection: 'column', gap: 4 }}>
              <label style={{ fontSize: 12, fontWeight: 600, color: 'var(--ink-soft)' }}>ชื่อรายการ</label>
              <input className="input" placeholder="เช่น ตรวจเลือด" value={newItem.name} onChange={(e) => setNewItem({ ...newItem, name: e.target.value })} />
            </div>
            <div style={{ width: 140, display: 'flex', flexDirection: 'column', gap: 4 }}>
              <label style={{ fontSize: 12, fontWeight: 600, color: 'var(--ink-soft)' }}>หมวด</label>
              <CatSelect value={newItem.cat} cats={svcCats} onChange={(v) => setNewItem({ ...newItem, cat: v })} />
            </div>
            <div style={{ width: 100, display: 'flex', flexDirection: 'column', gap: 4 }}>
              <label style={{ fontSize: 12, fontWeight: 600, color: 'var(--ink-soft)' }}>ราคา (฿)</label>
              <input className="input" type="number" placeholder="0" value={newItem.price} onChange={(e) => setNewItem({ ...newItem, price: e.target.value })} />
            </div>
            <button className="btn btn-primary" disabled={!newItem.name.trim() || !newItem.price}
              onClick={() => {
                const item = { id: 'svc_' + Date.now(), name: newItem.name.trim(), price: parseFloat(newItem.price) || 0, cat: newItem.cat, emoji: '💼', kind: 'svc' };
                onAdd(item);
                onSaveService && onSaveService(item);
                setNewItem({ name: '', cat: 'บริการ', price: '' });
              }}>
              เพิ่ม
            </button>
          </div>
        </div>
      </div>
    </Modal>
  );
}

// รายการปักหมุด (state.chargePins = [{ kind:'svc'|'stock', id, name }]) → ขึ้นบนสุดของช่องค้นหาตามลำดับที่จัดไว้
// id สต็อกเปลี่ยนได้ถ้าลบแล้วนำเข้าใหม่ → ผูกกลับด้วยชื่อในคลังเดียวกัน · หาไม่เจอ (ถูกลบ) = ข้าม
function resolvePins(pins, services, stock) {
  const out = [], seen = new Set();
  (pins || []).forEach((p) => {
    const pool = p.kind === 'svc' ? (services || []) : (stock || []);
    const x = pool.find((i) => i.id === p.id) || pool.find((i) => i.name === p.name);
    const kind = p.kind === 'svc' ? 'svc' : 'stock';
    if (x && !seen.has(kind + '|' + x.id)) { seen.add(kind + '|' + x.id); out.push({ ...x, kind, pinned: true }); }
  });
  return { list: out, seen };
}

function ChargePicker({ services, stock, shopStock = [], pins = [], onAdd }) {
  const [q, setQ] = useState('');
  const [open, setOpen] = useState(false);
  const ref = useRef(null);
  useEffect(() => {
    const fn = (e) => { if (ref.current && !ref.current.contains(e.target)) setOpen(false); };
    document.addEventListener('mousedown', fn);
    return () => document.removeEventListener('mousedown', fn);
  }, []);
  const results = useMemo(() => {
    const s = q.trim().toLowerCase();
    const hit = (x) => !s || String(x.name || '').toLowerCase().includes(s);
    const pin = resolvePins(pins, services, stock);
    const top = pin.list.filter(hit);   // ปักหมุดไว้ = ขึ้นก่อนเสมอ (ทั้งตอนเพิ่งกดช่อง และตอนพิมพ์ค้น)
    const svc = services.filter((x) => hit(x) && !pin.seen.has('svc|' + x.id)).map((x) => ({ ...x, kind: 'svc' }));
    const stk = stock.filter((x) => hit(x) && !pin.seen.has('stock|' + x.id)).map((x) => ({ ...x, kind: 'stock' }));
    const shop = (shopStock || []).filter(hit).map((x) => ({ ...x, kind: 'shop' }));
    return [...top, ...svc, ...stk, ...shop].slice(0, Math.max(12, top.length));
  }, [q, services, stock, shopStock, pins]);
  return (
    <div className="search-wrap" style={{ maxWidth: 'none' }} ref={ref}>
      <Icon name="search" size={16} />
      <input className="search-input" placeholder="ค้นหายา บริการ หรือสินค้า..." value={q} onChange={(e) => { setQ(e.target.value); setOpen(true); }} onFocus={() => setOpen(true)} />
      {open && (
        <div style={{ position: 'absolute', top: '100%', left: 0, right: 0, background: '#fff', border: '1px solid var(--line)', borderRadius: 'var(--radius-sm)', marginTop: 6, zIndex: 10, maxHeight: 280, overflowY: 'auto', boxShadow: '0 4px 12px rgba(0,0,0,.1)' }}>
          {results.length === 0 ? <div style={{ padding: 10, fontSize: 13, color: 'var(--ink-faint)', textAlign: 'center' }}>ไม่พบ</div> : results.map((x) => (
            <button key={x.kind + '|' + x.id} className="search-result" onClick={() => { onAdd(x); setQ(''); setOpen(false); }} style={{ display: 'flex', alignItems: 'center', gap: 10, padding: '10px 12px', borderBottom: '1px solid var(--line)', width: '100%', textAlign: 'left', background: 'none', border: 'none', cursor: 'pointer', fontSize: 13 }}>
              <span style={{ fontSize: 18 }}>{x.emoji || (x.kind === 'svc' ? '💼' : '📦')}</span>
              <div style={{ flex: 1 }}>
                <div style={{ fontWeight: 600 }}>
                  {x.pinned ? <span title="ปักหมุดไว้ (จัดลำดับได้ใน 📋 จัดการรายการ)" style={{ marginRight: 4 }}>📌</span> : null}
                  {x.name}
                  {x.kind === 'shop' ? <span className="chip chip-mint" style={{ fontSize: 10, marginLeft: 6, verticalAlign: 'middle' }}>เพ็ทช้อป · ไม่คิด VAT</span> : null}
                </div>
                <div style={{ fontSize: 11, color: 'var(--ink-faint)' }}>{x.cat}{(x.kind === 'shop' || x.kind === 'stock') && x.qty != null ? ` · คงเหลือ ${x.qty}` : ''}</div>
              </div>
              <div style={{ fontWeight: 700, color: 'var(--mint-deep)', textAlign: 'right' }}>{fmtB(x.price)}</div>
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

// ════════ ยาชุด — ชุดรายการสำเร็จรูป ════════
// เก็บใน state.chargeSets = [{ id, name, items: [[ชื่อ, จำนวน, ราคา, stockId, origin], ...] }]
// ใส่ในบิล = ต่อท้าย charges ตามรูปแบบเดิมทุกอย่าง → สต็อกถูกตัดตอนชำระเงิน/จำหน่าย (ไม่ตัดซ้ำ ไม่ตัดล่วงหน้า)
// ราคาตามราคาปัจจุบันในคลัง/บริการ ณ ตอนกด (ราคาที่เก็บในชุดใช้สำรองเมื่อหารายการไม่เจอ)
function resolveSetItem(c, stock, shopStock, services) {
  const name = String(c[0] || ''), qty = Math.max(1, Number(c[1]) || 1), origin = c[4] === 'shop' ? 'shop' : null;
  if (c[3]) {
    const pool = origin === 'shop' ? (shopStock || []) : (stock || []);
    // id หายได้ถ้าลบแล้วนำเข้าใหม่ → ผูกกลับด้วยชื่อในคลังเดียวกัน
    const st = pool.find((x) => x.id === c[3]) || pool.find((x) => x.name === name);
    if (st) return { name: st.name, qty, price: Number(st.price) || 0, stockId: st.id, origin, st, missing: false };
    return { name, qty, price: Number(c[2]) || 0, stockId: null, origin: null, st: null, missing: true };
  }
  // รายการพิมพ์เอง (หัตถการที่ไม่มีในสต็อก/รายการบริการ) — ใช้ชื่อ+ราคาที่พิมพ์ไว้ ไม่ตัดสต็อก
  if (c[5] === 'custom') return { name, qty, price: Number(c[2]) || 0, stockId: null, origin: null, st: null, missing: false, custom: true };
  const sv = (services || []).find((x) => x.name === name);
  return { name, qty, price: sv ? (Number(sv.price) || 0) : (Number(c[2]) || 0), stockId: null, origin: null, st: null, missing: false };
}

function ChargeSetModal({ sets, services, stock, shopStock, pins = [], onSave, onApply, onClose }) {
  const [editing, setEditing] = useState(null);   // null = หน้ารายการ · { id, name, items } = หน้าแก้ไข
  const [confirmDel, setConfirmDel] = useState(null);
  const [q, setQ] = useState('');
  const list = (sets || []).filter((s) => !q.trim() || s.name.toLowerCase().includes(q.trim().toLowerCase()));

  if (editing) {
    const rows = editing.items.map((c) => resolveSetItem(c, stock, shopStock, services));
    const sum = rows.reduce((a, r) => a + r.qty * r.price, 0);
    const nameTrim = editing.name.trim();
    const isNew = !(sets || []).some((s) => s.id === editing.id);
    const dupName = !!nameTrim && (sets || []).some((s) => s.id !== editing.id && s.name.trim() === nameTrim);
    const namedCount = editing.items.filter((c) => String(c[0] || '').trim()).length;
    const canSave = !!nameTrim && namedCount > 0 && !dupName;
    const setItems = (fn) => setEditing((e) => ({ ...e, items: fn(e.items) }));
    const setAt = (i, k, v) => setItems((items) => items.map((c, j) => { if (j !== i) return c; const x = [...c]; x[k] = v; return x; }));
    const setQtyAt = (i, n) => setAt(i, 1, Math.max(1, n));
    // + เพิ่มรายการ (พิมพ์เอง) — หัตถการ/ค่าบริการที่ไม่ได้ดึงจากสต็อก
    const addCustom = () => setItems((items) => [...items, ['', 1, 0, null, null, 'custom']]);
    const addItem = (item) => {
      const stockId = (item.kind === 'stock' || item.kind === 'stk' || item.kind === 'shop') ? item.id : null;
      const origin = item.kind === 'shop' ? 'shop' : null;
      setItems((items) => {
        // เลือกตัวเดิมซ้ำ = บวกจำนวน (ไม่แตกเป็นสองบรรทัด)
        const ix = items.findIndex((c) => (stockId ? c[3] === stockId && (c[4] || null) === origin : !c[3] && c[0] === item.name));
        if (ix >= 0) return items.map((c, j) => (j === ix ? [c[0], (Number(c[1]) || 1) + 1, c[2], c[3], c[4]] : c));
        return [...items, [item.name, 1, Number(item.price) || 0, stockId, origin]];
      });
    };
    const save = () => {
      if (!canSave) return;
      // เก็บชื่อ/ราคาปัจจุบันไว้เป็นค่าสำรอง + ผูก id ใหม่ถ้าผูกกลับด้วยชื่อได้
      const items = editing.items.map((c, i) => {
        const r = rows[i];
        if (r.custom) return String(r.name).trim() ? [String(r.name).trim(), r.qty, r.price, null, null, 'custom'] : null;   // ไม่ได้ตั้งชื่อ = ทิ้ง
        return r.stockId ? [r.name, r.qty, r.price, r.stockId, r.origin] : [r.name, r.qty, r.price, c[3] || null, c[4] || null];
      }).filter(Boolean);
      const set = { id: editing.id, name: nameTrim, items };
      onSave((prev) => (prev.some((s) => s.id === set.id) ? prev.map((s) => (s.id === set.id ? set : s)) : [...prev, set]),
        `${isNew ? 'สร้าง' : 'บันทึก'}ยาชุด “${set.name}” แล้ว (${items.length} รายการ)`);
      setEditing(null);
    };
    return (
      <Modal title={`💊 ยาชุด · ${isNew ? 'สร้างชุดใหม่' : 'แก้ไขชุด'}`} onClose={() => setEditing(null)} wide
        footer={<>
          <button className="btn" onClick={() => setEditing(null)}>← กลับ</button>
          <button className="btn btn-primary" disabled={!canSave} onClick={save}>บันทึกชุด</button>
        </>}>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
            <label style={{ fontSize: 12.5, fontWeight: 700, color: 'var(--ink-soft)' }}>ชื่อชุด</label>
            <input className="input" value={editing.name} autoFocus placeholder="เช่น วัคซีนแมว"
              onChange={(e) => { const v = e.target.value; setEditing((x) => ({ ...x, name: v })); }} />
            {dupName ? <span style={{ fontSize: 12, color: 'var(--blush-deep)' }}>มีชุดชื่อนี้อยู่แล้ว — ตั้งชื่ออื่น</span> : null}
          </div>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
            <label style={{ fontSize: 12.5, fontWeight: 700, color: 'var(--ink-soft)' }}>เพิ่มรายการเข้าชุด (ยา/สินค้าในสต็อก หรือบริการ)</label>
            <ChargePicker services={services || []} stock={stock || []} shopStock={shopStock || []} pins={pins} onAdd={addItem} />
            <button type="button" className="btn btn-sm" style={{ alignSelf: 'flex-start', marginTop: 2 }} onClick={addCustom}
              title="หัตถการ/ค่าบริการที่ไม่ได้อยู่ในสต็อก — พิมพ์ชื่อและราคาเอง (ไม่ตัดสต็อก)">+ เพิ่มรายการ (พิมพ์เอง)</button>
          </div>
          {rows.length === 0 ? (
            <div style={{ padding: 22, textAlign: 'center', color: 'var(--ink-faint)', fontSize: 13, border: '1.5px dashed var(--line)', borderRadius: 'var(--radius-sm)' }}>
              ยังไม่มีรายการ — ค้นหาแล้วกดเลือกจากช่องด้านบน
            </div>
          ) : (
            <div style={{ overflow: 'auto', border: '1px solid var(--line)', borderRadius: 'var(--radius-sm)' }}>
              <table className="tbl">
                <thead><tr><th>รายการ</th><th style={{ width: 120, textAlign: 'center' }}>จำนวน</th><th className="num" style={{ width: 90 }}>ราคา/หน่วย</th><th className="num" style={{ width: 90 }}>รวม</th><th style={{ width: 36 }}></th></tr></thead>
                <tbody>
                  {rows.map((r, i) => (
                    <tr key={i}>
                      <td>
                        {r.custom ? (
                          <input className="input" value={editing.items[i][0]} placeholder="ชื่อหัตถการ เช่น ล้างกระเพาะปัสสาวะ" autoFocus={!editing.items[i][0]}
                            onChange={(e) => setAt(i, 0, e.target.value)} style={{ fontSize: 13, padding: '4px 8px' }} />
                        ) : <b>{r.name}</b>}
                        <div style={{ fontSize: 11.5, marginTop: 2 }}>
                          {r.custom ? <span style={{ color: 'var(--ink-faint)' }}>✍️ พิมพ์เอง (ไม่ตัดสต็อก)</span>
                            : r.missing ? <span style={{ color: 'var(--blush-deep)', fontWeight: 700 }}>⚠️ ไม่พบในสต็อกแล้ว (จะไม่ตัดสต็อก)</span>
                            : r.stockId ? <span style={{ color: 'var(--mint-deep)' }}>📦 ตัดสต็อก{r.origin === 'shop' ? ' (เพ็ทช้อป)' : ''} · คงเหลือ {r.st.qty}{r.st.unit ? ` ${r.st.unit}` : ''}</span>
                            : <span style={{ color: 'var(--ink-faint)' }}>💼 บริการ (ไม่ตัดสต็อก)</span>}
                        </div>
                      </td>
                      <td style={{ textAlign: 'center' }}>
                        <div className="qty-stepper" style={{ width: 84, margin: '0 auto' }}>
                          <button onClick={() => setQtyAt(i, r.qty - 1)} disabled={r.qty <= 1}>−</button>
                          <QtyInput value={r.qty} onChange={(n) => setQtyAt(i, n)} min={1} width={34} />
                          <button onClick={() => setQtyAt(i, r.qty + 1)}>+</button>
                        </div>
                      </td>
                      <td className="num">{r.custom ? (
                        <input className="input" type="number" min="0" value={editing.items[i][2]} onChange={(e) => setAt(i, 2, Math.max(0, parseFloat(e.target.value) || 0))}
                          style={{ width: 84, fontSize: 13, padding: '4px 6px', textAlign: 'right' }} />
                      ) : fmtB(r.price)}</td>
                      <td className="num" style={{ fontWeight: 700 }}>{fmtB(r.qty * r.price)}</td>
                      <td><button className="btn btn-icon" title="เอาออกจากชุด" style={{ color: 'var(--blush-deep)', fontSize: 19, lineHeight: 1 }}
                        onClick={() => setItems((items) => items.filter((_, j) => j !== i))}>×</button></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
          {rows.length > 0 ? (
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 10, fontSize: 12.5, color: 'var(--ink-soft)', flexWrap: 'wrap' }}>
              <span>ราคาตามราคาปัจจุบันในคลัง/บริการ (แก้ในคลังแล้วชุดใช้ราคาใหม่อัตโนมัติ) · รายการพิมพ์เองใช้ราคาที่ตั้งไว้ในชุด</span>
              <span style={{ fontWeight: 800, fontSize: 16, color: 'var(--navy)', whiteSpace: 'nowrap' }}>รวม {fmtB(sum)}</span>
            </div>
          ) : null}
        </div>
      </Modal>
    );
  }

  return (
    <Modal title="💊 ยาชุด" onClose={onClose} wide
      footer={<>
        <button className="btn" onClick={onClose}>ปิด</button>
        <button className="btn btn-primary" onClick={() => { setConfirmDel(null); setEditing({ id: 'set_' + Date.now() + '_' + Math.random().toString(36).slice(2, 6), name: '', items: [] }); }}>+ สร้างชุดใหม่</button>
      </>}>
      <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
        {(sets || []).length > 4 ? <input className="input" value={q} onChange={(e) => setQ(e.target.value)} placeholder="ค้นหาชื่อชุด..." /> : null}
        {(sets || []).length === 0 ? (
          <div style={{ padding: '26px 16px', textAlign: 'center', color: 'var(--ink-soft)', fontSize: 13.5, lineHeight: 1.7, border: '1.5px dashed var(--line)', borderRadius: 'var(--radius-sm)' }}>
            ยังไม่มียาชุด<br />
            สร้างชุดที่ใช้บ่อย เช่น <b>“วัคซีนแมว”</b> = ค่าฉีดวัคซีน + วัคซีน + ยาถ่ายพยาธิ<br />
            แล้วกด <b>ใส่ในบิล</b> ครั้งเดียวได้ครบทั้งชุด · สต็อกถูกตัดตอนชำระเงินเหมือนรายการปกติ
          </div>
        ) : list.length === 0 ? (
          <div style={{ padding: 18, textAlign: 'center', color: 'var(--ink-faint)', fontSize: 13 }}>ไม่พบชุดที่ค้นหา</div>
        ) : list.map((s) => {
          const rows = (s.items || []).map((c) => resolveSetItem(c, stock, shopStock, services));
          const sum = rows.reduce((a, r) => a + r.qty * r.price, 0);
          const missing = rows.filter((r) => r.missing);
          const short = rows.filter((r) => r.st && Number(r.st.qty) < r.qty);
          return (
            <div key={s.id} style={{ border: '1.5px solid var(--line)', borderRadius: 'var(--radius-sm)', padding: '10px 12px', display: 'flex', flexDirection: 'column', gap: 7 }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                <span style={{ fontWeight: 800, fontSize: 15, color: 'var(--navy)' }}>💊 {s.name}</span>
                <span style={{ fontSize: 12.5, color: 'var(--ink-soft)' }}>{rows.length} รายการ · <b style={{ color: 'var(--mint-deep)' }}>{fmtB(sum)}</b></span>
                <span style={{ marginLeft: 'auto', display: 'flex', gap: 5, alignItems: 'center' }}>
                  {confirmDel === s.id ? (<>
                    <button className="btn btn-sm" style={{ fontSize: 12, background: 'var(--blush-soft)', color: 'var(--blush-deep)', borderColor: 'var(--blush-deep)', fontWeight: 700 }}
                      onClick={() => { onSave((prev) => prev.filter((x) => x.id !== s.id), `ลบยาชุด “${s.name}” แล้ว`); setConfirmDel(null); }}>ลบชุดนี้?</button>
                    <button className="btn btn-sm" style={{ fontSize: 12 }} onClick={() => setConfirmDel(null)}>ไม่</button>
                  </>) : (<>
                    <button className="btn btn-sm" title="แก้ไขชุด" style={{ fontSize: 13, padding: '3px 8px' }}
                      onClick={() => { setConfirmDel(null); setEditing({ id: s.id, name: s.name, items: (s.items || []).map((c) => (c[5] === 'custom' ? [c[0], c[1], c[2], null, null, 'custom'] : [c[0], c[1], c[2], c[3] || null, c[4] || null])) }); }}>✏️</button>
                    <button className="btn btn-sm" title="ลบชุด" style={{ fontSize: 13, padding: '3px 8px', color: 'var(--blush-deep)' }} onClick={() => setConfirmDel(s.id)}>🗑</button>
                    <button className="btn btn-sm btn-primary" style={{ fontWeight: 700 }} disabled={rows.length === 0} onClick={() => onApply(s)}>＋ ใส่ในบิล</button>
                  </>)}
                </span>
              </div>
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: 5 }}>
                {rows.map((r, i) => (
                  <span key={i} className="chip" style={{ fontSize: 11.5, ...(r.missing ? { background: 'var(--blush-soft)', color: 'var(--blush-deep)' } : {}) }}>
                    {r.stockId ? '📦' : r.missing ? '⚠️' : r.custom ? '✍️' : '💼'} {r.name} ×{r.qty}
                  </span>
                ))}
              </div>
              {missing.length || short.length ? (
                <div style={{ fontSize: 12, color: 'var(--blush-deep)' }}>
                  {missing.length ? <div>⚠️ ไม่พบในสต็อกแล้ว: {missing.map((r) => r.name).join(', ')}</div> : null}
                  {short.length ? <div>⚠️ สต็อกไม่พอ: {short.map((r) => `${r.name} (เหลือ ${r.st.qty})`).join(', ')}</div> : null}
                </div>
              ) : null}
            </div>
          );
        })}
      </div>
    </Modal>
  );
}

function CaseView({ pet, queueItem, vets, assistants = [], services, stock, shopStock = [], allPets, appointments = [], queue = [], onReassignVisitStaff, onBack, onFinish, onAddVet, onDeleteVet, onAddAssistant, onDeleteAssistant, onAddAdmitted, onUpdateAdmitted, onDischargeAdmitted, onAddAdmitPayment, onDeleteAdmitPayment, onAddAppointment, onUpdateAppointment, onDeleteAppointment, pushToast, onUpdatePet, onUpdateOwnerFor, onUpdateVisit, onAddService, onDeleteService, onUpdateService, onSaveDraft, onAutoDraft, onReload, previewReceiptNo, notePresets, onSavePresets, chargeSets = [], onSaveChargeSets, chargePins = [], onSaveChargePins }) {
  const latestWeight = pet.visits.length ? pet.visits[0].weight : pet.weight;
  // เคสที่ชำระแล้ว: ร่างที่ค้างจากก่อนปิดเคส (ไม่มีป้าย onDone) เก่ากว่าประวัติ/ใบเสร็จ → ไม่ใช้
  // ไม่งั้นเปิดเคสเดิมแล้วบิลว่าง กดบันทึก = ยกเลิกใบเสร็จทั้งใบ
  const draft = (queueItem?.status === 'done' && queueItem?.draft && !queueItem.draft.onDone) ? null : queueItem?.draft;
  // เคสที่บันทึกประวัติไปแล้ว (ส่งแคชเชียร์/ชำระแล้ว) เปิดกลับเข้ามาใหม่ ต้องเห็นของเดิมครบทุกช่อง
  // ไม่งั้นกดบันทึกซ้ำ = เขียนทับด้วยค่าว่าง และรายการในบิลหายทั้งใบ
  const savedVisit = queueItem?.q ? (pet.visits || []).find((v) => String(v.q || '') === String(queueItem.q)) : null;
  // เคสอาบน้ำตัดขน: ช่อง "สัตวแพทย์ผู้ตรวจ" เปลี่ยนเป็นเลือก "ผู้ช่วย" แทน (ยอดอาบน้ำจะสรุปรายคนในหน้ารายงาน)
  const isGroomCase = queueItem?.type === 'อาบน้ำตัดขน';
  const [rec, setRec] = useState({
    cc: draft?.cc ?? savedVisit?.cc ?? ((queueItem && queueItem.cc) || ''),
    pe: draft?.pe ?? savedVisit?.pe ?? '',
    dx: draft?.dx ?? savedVisit?.dx ?? '',
    plan: draft?.plan ?? savedVisit?.plan ?? '',
    vet: draft?.vet ?? savedVisit?.vet ?? (isGroomCase ? (assistants[0] || '') : vets[0]),
    // เคสอาบน้ำที่มีตรวจ/จ่ายยาเพิ่ม: เลือกหมอผู้ดูแลส่วนแพทย์ → ยอดที่ไม่ใช่ "อาบน้ำ" จะไปเข้าผลงานหมอคนนี้
    medVet: draft?.medVet ?? savedVisit?.medVet ?? '',
    weight: draft?.weight ?? savedVisit?.weight ?? (latestWeight || ''),
  });
  const [petAvatar, setPetAvatar] = useState(pet.avatar || null);
  const avatarRef = useRef(null);
  const [media, setMedia] = useState(draft?.media || savedVisit?.media || []);
  const [showOwnerPets, setShowOwnerPets] = useState(false);
  const ownerPets = useMemo(() => {
    const mine = ownerPhoneDigits(pet.owner).filter((d) => d.length >= 6);
    if (!mine.length) return (allPets || []).filter((p) => p.hn === pet.hn);
    return (allPets || []).filter((p) => p.hn === pet.hn || (p.owner && ownerPhoneDigits(p.owner).some((d) => mine.includes(d))));
  }, [allPets, pet.hn, pet.owner]);
  // "แก้ทั้งบ้าน" แตะเฉพาะตัวที่เป็นเจ้าของคนเดียวกันแน่ๆ (เบอร์หลักเดียวกัน + ชื่อเจ้าของเดียวกัน)
  // กันไปทับชื่อคนอื่นที่แค่ใส่เบอร์นี้เป็นเบอร์สำรอง (เช่น คู่สมรสที่มีประวัติแยก)
  const sameOwnerPets = useMemo(() => {
    const ph = phoneDigits(pet.owner && pet.owner.phone), nm = String((pet.owner && pet.owner.name) || '').trim();
    return ownerPets.filter((x) => x.hn !== pet.hn && ph.length >= 6 && phoneDigits(x.owner.phone) === ph && String(x.owner.name || '').trim() === nm);
  }, [ownerPets, pet.hn, pet.owner]);
  // charge = [ชื่อ, จำนวน, ราคา/หน่วย, stockId?, origin?] — stockId ไว้ตัดสต็อก/ปริ้นฉลาก, origin='shop' = สินค้าเพ็ทช้อป (ตัดสต็อกเพ็ทช้อป + ไม่คิด VAT)
  const [charges, setCharges] = useState(
    (draft?.charges || (queueItem && queueItem.charges) || savedVisit?.items || []).map((c) =>
      Array.isArray(c) ? [c[0] || '', Number(c[1]) || 1, Number(c[2]) || 0, c[3] || null, c[4] || null]
        : [String(c.name || ''), Number(c.qty) || 1, Number(c.price) || 0, c.stockId || null, c.origin || null]
    )
  );
  // ── กันของที่คีย์หายตอนออกจากหน้าเคสโดยไม่ได้กดจบ ──
  // คิวที่ยังเปิด: ออกทางไหนก็เก็บเป็นร่างให้ · เคสที่ไม่มีคิว/ชำระแล้ว/แอดมิด (ไม่มีที่เก็บร่าง): ปุ่มกลับจะถามก่อน
  const makeDraft = () => ({ cc: rec.cc, pe: rec.pe, dx: rec.dx, plan: rec.plan, vet: rec.vet, medVet: rec.medVet, weight: rec.weight, charges, media: media.filter((m) => !m.session) });
  const draftStr = JSON.stringify(makeDraft());
  const leaveRef = useRef({ start: draftStr });
  Object.assign(leaveRef.current, { now: draftStr, make: makeDraft, q: queueItem?.q, auto: onAutoDraft });
  useEffect(() => () => {
    const l = leaveRef.current;
    if (!l.done && l.q && l.auto && l.now !== l.start) l.auto(l.q, l.make());
  }, []);
  const goBack = () => {
    const canDraft = queueItem?.q && (queueItem.status === 'wait' || queueItem.status === 'exam');
    if (draftStr !== leaveRef.current.start && !canDraft && !window.confirm('ยังไม่ได้บันทึก — สิ่งที่แก้ในหน้านี้จะหาย\nออกจากหน้านี้เลยไหม?')) return;
    onBack();
  };
  const [labelFor, setLabelFor] = useState(null);
  const [showReceipt, setShowReceipt] = useState(false);
  const [showApptForm, setShowApptForm] = useState(false);
  const [editPetInfo, setEditPetInfo] = useState(null);
  const [editVisit, setEditVisit] = useState(null);
  const [editDaily, setEditDaily] = useState(null);   // บันทึกรายวันของเคสแอดมิดที่กำลังแก้ไข (มี _i = ลำดับวัน)
  const [delDaily, setDelDaily] = useState(null);     // ลำดับวันที่กำลังยืนยันลบ
  const [showWeightChart, setShowWeightChart] = useState(false); // ป๊อปอัพกราฟน้ำหนักย้อนหลัง
  const [showVaccineHistory, setShowVaccineHistory] = useState(false);
  const [newPay, setNewPay] = useState({ amount: '', method: 'เงินสด', note: 'มัดจำ' });   // มัดจำ/จ่ายล่วงหน้า (แอดมิด)
  const [showServiceMgr, setShowServiceMgr] = useState(false);
  const [showChargeSets, setShowChargeSets] = useState(false);
  const [lightbox, setLightbox] = useState(null);
  const [expandedVisits, setExpandedVisits] = useState({ 0: true });
  const [showAllHistory, setShowAllHistory] = useState(false);
  const [showApptHistory, setShowApptHistory] = useState(false);
  const [smsAppt, setSmsAppt] = useState(null); // นัดที่กำลังเปิด modal ส่ง SMS
  const [editApptData, setEditApptData] = useState(null); // นัดที่กำลังแก้ไข (เปิด ApptFormModal)
  const setR = (k) => (e) => setRec({ ...rec, [k]: e.target.value });
  const setRv = (k) => (v) => setRec((r) => ({ ...r, [k]: v }));   // ช่องจัดรูปแบบ (RichTextArea ส่งค่ามาตรงๆ)
  // เปิดหน้าต่างแก้ไขข้อมูลสัตว์ (รวมข้อควรระวัง/แพ้ยา)
  const petFormInit = useRef(null);
  const ownerForm = (pet) => ({ kind: 'owner', ownerName: pet.owner.name, phone: (pet.owner.phone && pet.owner.phone !== '-') ? pet.owner.phone : '', altPhones: (pet.owner.altPhones || []).map((x) => ({ ...x })) });
  const openForm = (v) => { petFormInit.current = v; setEditPetInfo(v); };
  const openPetEdit = () => openForm(petForm(pet));
  const petForm = (pet) => ({ kind: 'pet', name: pet.name, species: pet.species || 'สุนัข', breed: pet.breed || '', sex: pet.sex || 'ผู้', sterilized: pet.sterilized === true ? 'true' : pet.sterilized === false ? 'false' : '', color: pet.color || '', birth: pet.birth || '', caution: pet.caution || '', allergy: pet.allergy || '', deceased: !!pet.deceased, deceasedDate: pet.deceasedDate || todayISO(), deceasedCause: pet.deceasedCause || '' });
  // เปิด modal แก้ไขประวัติ visit (normalize รายการเป็น object พร้อม stockId/origin)
  // ประวัติเคสอาบน้ำตัดขน? — ยึดประเภทคิว (กติกาเดียวกับหน้าผลงานรายคน) · คิวเก่าไม่มีแล้วดูชื่อผู้ช่วย/รายการแรก
  const isGroomVisit = (v) => {
    const qi = v.q ? (queue || []).find((x) => String(x.q || '') === String(v.q) && x.hn === pet.hn) : null;
    if (qi && qi.type) return qi.type === 'อาบน้ำตัดขน';
    if (assistants.includes(String(v.vet || '').trim())) return true;
    const first = (v.items || [])[0];
    return /อาบน้ำ|ตัดขน|groom/i.test(String(first ? (Array.isArray(first) ? first[0] : first.name) : ''));
  };
  const openEditVisit = (v) => setEditVisit({
    date: v.date, weight: v.weight, cc: v.cc, pe: v.pe, dx: v.dx, plan: v.plan, media: v.media || [],
    // เคสอาบน้ำ: แก้ชื่อช่าง (ผู้ช่วยผู้ทำ) + หมอส่วนแพทย์ได้ — มีผลกับยอดอาบน้ำ/ค่าคอม
    ...(isGroomVisit(v) ? { _groom: true, vet: v.vet || '', medVet: v.medVet || '' } : {}),
    items: (v.items || []).map((it) => Array.isArray(it)
      ? { name: it[0] || '', qty: Number(it[1]) || 1, price: Number(it[2]) || 0, stockId: it[3] || null, origin: it[4] || null }
      : { name: (it && it.name) || '', qty: Number(it && it.qty) || 1, price: Number(it && it.price) || 0, stockId: (it && it.stockId) || null, origin: (it && it.origin) || null }),
    _orig: v,
  });
  const isEditMode = queueItem && (queueItem.status === 'cashier' || queueItem.status === 'done');
  const isAdmittedMode = queueItem?.status === 'admitted';
  // เปิดเคสนี้ค้างอยู่ แล้วอีกเครื่องจบ/ส่งแคชเชียร์/แอดมิด/ลบคิวไปก่อน → ห้ามบันทึกทับจากหน้านี้ (จะไปแก้หรือยกเลิกใบเสร็จที่เขาเพิ่งออก)
  const openedAs = useRef(queueItem ? queueItem.status : null);
  const taken = !openedAs.current ? '' : !queueItem ? 'คิวนี้ถูกยกเลิกจากอีกเครื่องแล้ว'
    : queueItem._gone ? 'เคสนี้จำหน่ายไปแล้วจากอีกเครื่อง'
    : (openedAs.current === 'done' || openedAs.current === 'admitted' || queueItem.status === openedAs.current) ? ''
    : queueItem.status === 'done' ? `อีกเครื่องจบเคสนี้ไปแล้ว${queueItem.paid ? ' ' + fmtB(queueItem.paid) : ''}`
    : queueItem.status === 'cashier' ? 'อีกเครื่องส่งเคสนี้ไปแคชเชียร์แล้ว' : queueItem.status === 'admitted' ? 'อีกเครื่องแอดมิดเคสนี้แล้ว' : '';
  const blocked = () => { if (taken) pushToast && pushToast(`⚠️ ${taken} — ไม่ได้บันทึกจากหน้านี้`); return !!taken; };
  // ── ประวัติน้ำหนัก (เรียงเก่า→ใหม่) — ใช้ทั้งกราฟและลูกศรเทียบครั้งก่อน ──
  // ตัด "ครั้งนี้" ออก (เปิดเคสเดิมกลับเข้ามาแก้) ไม่งั้นจะเทียบกับตัวเอง = ไม่เปลี่ยนแปลงเสมอ
  const weightHistory = useMemo(() => {
    const rows = [];
    (pet.visits || []).forEach((v) => {
      const n = parseFloat(v.weight);
      if (!n || !isFinite(n)) return;
      if (queueItem?.q && String(v.q || '') === String(queueItem.q)) return;
      rows.push({ date: v.date, w: n });
    });
    if (isAdmittedMode) (queueItem.dailyRecords || []).forEach((r) => {
      const n = parseFloat(r.weight);
      if (n && isFinite(n)) rows.push({ date: r.date, w: n });
    });
    return rows.sort((a, b) => String(a.date).localeCompare(String(b.date)));
  }, [pet.visits, queueItem, isAdmittedMode]);
  const prevWeight = weightHistory.length ? weightHistory[weightHistory.length - 1] : null;
  const curWeight = parseFloat(rec.weight);
  const hasCurWeight = !!curWeight && isFinite(curWeight);
  const weightDiff = (prevWeight && hasCurWeight) ? Math.round((curWeight - prevWeight.w) * 100) / 100 : null;
  // จุดบนกราฟ = ประวัติ + น้ำหนักที่กำลังคีย์วันนี้ (ถ้ายังไม่ได้บันทึก)
  const weightPoints = hasCurWeight ? [...weightHistory, { date: todayISO(), w: curWeight, today: true }] : weightHistory;
  const saveAdmittedRecord = () => {
    if (!onUpdateAdmitted || blocked()) return;
    const today = todayISO();
    const dailyRec = { rid: window.opdUid(), date: today, vet: rec.vet, weight: rec.weight, cc: rec.cc, pe: rec.pe, dx: rec.dx, plan: rec.plan, media: media.filter((m) => !m.session), charges: charges.map((c) => [c[0], c[1], c[2], c[3] || null, c[4] || null]) };
    onUpdateAdmitted(queueItem.id, { ...queueItem, dailyRecords: [...(queueItem.dailyRecords || []), dailyRec] });
    pushToast && pushToast(`บันทึกการรักษา ${pet.name} (${today}) เรียบร้อย`);
    onBack();
  };
  // เปิด modal แก้ไข "บันทึกรายวัน" ของเคสแอดมิด (ยังไม่จำหน่าย → ยังไม่ตัดสต็อก/ยังไม่ออกใบเสร็จ แก้ได้อิสระ)
  const openEditDaily = (r, i) => setEditDaily({
    _i: i, _rec: r, date: r.date || todayISO(), vet: r.vet || '', weight: r.weight ?? '',
    cc: r.cc || r.note || '', pe: r.pe || '', dx: r.dx || '', plan: r.plan || '', media: r.media || [],
    items: (r.charges || []).map((c) => Array.isArray(c)
      ? { name: c[0] || '', qty: Number(c[1]) || 1, price: Number(c[2]) || 0, stockId: c[3] || null, origin: c[4] || null }
      : { name: (c && c.name) || '', qty: Number(c && c.qty) || 1, price: Number(c && c.price) || 0, stockId: (c && c.stockId) || null, origin: (c && c.origin) || null }),
  });
  const dailyAt = (rec) => { const l = queueItem.dailyRecords || []; const i = l.indexOf(rec); return i >= 0 ? i : l.findIndex((x) => (rec.rid ? x.rid === rec.rid : window.opdSame(x, rec))); };
  // เขียนทับ dailyRecords ทั้งชุด (แก้/ลบวันใดวันหนึ่ง)
  const putDailyRecords = (list) => onUpdateAdmitted && onUpdateAdmitted(queueItem.id, { ...queueItem, dailyRecords: list });
  // ใบเสร็จตอนจำหน่าย = รายการสะสมทุกวัน + รายการที่คีย์ค้างอยู่วันนี้ (ยังไม่กดบันทึก)
  const pendingCharges = charges.filter((c) => String(c[0] || '').trim());
  const admittedItems = isAdmittedMode ? [
    ...((queueItem.dailyRecords || []).flatMap((r) => (r.charges || []).map((c) => ({ name: `${c[0]} (${r.date})`, qty: Number(c[1]) || 1, price: Number(c[2]) || 0, noVat: c[4] === 'shop' })))),
    ...pendingCharges.map((c) => ({ name: c[0], qty: Number(c[1]) || 1, price: Number(c[2]) || 0, noVat: c[4] === 'shop' })),
  ] : null;
  const dischargeAdmitted = (method, paidTotal, billEdits) => {
    if (blocked()) { setShowReceipt(false); return; }
    const extraRec = pendingCharges.length > 0
      ? { date: todayISO(), vet: rec.vet, weight: rec.weight, cc: rec.cc, pe: rec.pe, dx: rec.dx, plan: rec.plan, media: media.filter((m) => !m.session), charges: pendingCharges.map((c) => [c[0], c[1], c[2], c[3] || null, c[4] || null]) }
      : null;
    onDischargeAdmitted && onDischargeAdmitted(queueItem.id, method, extraRec, paidTotal, billEdits);
    setShowReceipt(false);
    onBack();
  };
  // ยาชุด → ต่อท้ายบิล (ราคาปัจจุบัน · ผูก stockId เดิมให้ตัดสต็อกตอนชำระเงิน)
  const applyChargeSet = (set) => {
    const rows = (set.items || []).map((c) => resolveSetItem(c, stock, shopStock, services));
    if (!rows.length) return;
    setCharges((prev) => [...prev, ...rows.map((r) => [r.name, r.qty, r.price, r.stockId, r.origin])]);
    // เทียบสต็อกกับจำนวนรวมในบิล (รวมรายการเดิมที่ใช้ตัวเดียวกัน)
    const inBill = (r) => charges.filter((c) => c[3] === r.stockId && (c[4] === 'shop' ? 'shop' : null) === r.origin).reduce((a, c) => a + (Number(c[1]) || 0), 0);
    const short = rows.filter((r) => r.st && Number(r.st.qty) < r.qty + inBill(r)).map((r) => `${r.name} (เหลือ ${r.st.qty})`);
    const missing = rows.filter((r) => r.missing).map((r) => r.name);
    const warn = [missing.length ? `ไม่พบในสต็อก: ${missing.join(', ')}` : '', short.length ? `สต็อกไม่พอ: ${short.join(', ')}` : ''].filter(Boolean).join(' · ');
    pushToast && pushToast(`💊 ใส่ยาชุด “${set.name}” ${rows.length} รายการแล้ว${warn ? ' — ⚠️ ' + warn : ' — ตัดสต็อกตอนชำระเงิน'}`);
    setShowChargeSets(false);
  };
  const patchCharge = (i, k, v) => setCharges((prev) => prev.map((x, ix) => {
    if (ix !== i) return x;
    const a = [x[0], x[1], x[2], x[3], x[4]]; a[k] = v; return a;
  }));
  const total = charges.reduce((s, c) => s + c[1] * c[2], 0);
  // สถานะทำหมัน: "ทำหมันแล้ว" ถ้าตั้งค่าไว้ หรือเคยมีรายการ "ทำหมัน" ในประวัติที่บันทึกแล้ว
  const neuteredByHistory =
    (pet.visits || []).some((v) => (v.items || []).some((it) => String(Array.isArray(it) ? it[0] : (it && it.name) || '').includes('ทำหมัน')));
  const neuterLabel = (neuteredByHistory || pet.sterilized === true) ? 'ทำหมันแล้ว'
    : pet.sterilized === false ? 'ยังไม่ทำหมัน' : 'ไม่ระบุ';
  // ประวัติการนัดของสัตว์ตัวนี้ (เรียงตามวัน) — นัดที่ผ่านมาแล้วจะขีดฆ่าแดงจางๆ
  const petAppts = (appointments || [])
    .filter((a) => a.hn === pet.hn && a.status !== 'cancelled')
    .sort((a, b) => (a.date + (a.time || '')).localeCompare(b.date + (b.time || '')));
  // ประวัติเรียงล่าสุดบนสุด → บันทึกใหม่ใส่หน้าสุดของ visits
  const buildVisit = () => ({
    date: todayISO(), vet: rec.vet, medVet: (isGroomCase && rec.medVet) ? rec.medVet : undefined,
    cc: rec.cc, pe: rec.pe, dx: rec.dx, plan: rec.plan,
    weight: parseFloat(rec.weight) || latestWeight, items: charges,
    media: media.filter((m) => !m.session),
    q: queueItem?.q,  // ผูกกับเลขคิว เพื่อกันบันทึกประวัติซ้ำเมื่อบันทึกรอบเดิมซ้ำ
  });
  const save = (status, method, paidTotal, billEdits) => {
    if (blocked()) { setShowReceipt(false); return; }
    onFinish && onFinish({ ...pet, visits: [buildVisit(), ...pet.visits] }, queueItem, status, method, paidTotal, billEdits);
  };

  return (
    <div>
      <div style={{ display: 'flex', alignItems: 'center', gap: 12, marginBottom: 16, flexWrap: 'wrap' }}>
        <button className="btn btn-ghost" onClick={goBack}><Icon name="arrowL" size={17} /> กลับหน้าคิว</button>
        <h1 style={{ fontSize: 20, margin: 0, flex: 1, display: 'inline-flex', alignItems: 'center', gap: 9, flexWrap: 'wrap' }}>
          🐾 {pet.name} ({pet.species} {pet.breed}) <DeceasedTag pet={pet} size="lg" />
        </h1>
      </div>

      {/* ── แถบเตือน: ข้อควรระวัง (เหลืองเข้ม) + แพ้ยา (แดงเข้ม) — กดเพื่อแก้ไข ── */}
      {(pet.caution || pet.allergy) ? (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 8, marginBottom: 16 }}>
          {pet.caution ? (
            <div onClick={openPetEdit} title="กดเพื่อแก้ไข" style={{ display: 'flex', alignItems: 'center', gap: 10, padding: '11px 15px', background: '#FFF3CC', border: '2px solid #D9A400', borderRadius: 'var(--radius)', cursor: 'pointer' }}>
              <span style={{ fontSize: 21, lineHeight: 1 }}>⚠️</span>
              <span style={{ fontWeight: 800, color: '#8A6500', fontSize: 13, whiteSpace: 'nowrap', textTransform: 'uppercase', letterSpacing: '.02em' }}>ข้อควรระวัง</span>
              <span style={{ color: '#5C4400', fontSize: 14.5, fontWeight: 600, flex: 1, lineHeight: 1.4 }}>{pet.caution}</span>
              <Icon name="edit" size={14} style={{ color: '#A87B2F', flexShrink: 0 }} />
            </div>
          ) : null}
          {pet.allergy ? (
            <div onClick={openPetEdit} title="กดเพื่อแก้ไข" style={{ display: 'flex', alignItems: 'center', gap: 10, padding: '11px 15px', background: '#FBDED9', border: '2px solid #C0392B', borderRadius: 'var(--radius)', cursor: 'pointer' }}>
              <span style={{ fontSize: 21, lineHeight: 1 }}>🚫</span>
              <span style={{ fontWeight: 800, color: '#A01F12', fontSize: 13, whiteSpace: 'nowrap', textTransform: 'uppercase', letterSpacing: '.02em' }}>แพ้ยา</span>
              <span style={{ color: '#7A1A10', fontSize: 14.5, fontWeight: 600, flex: 1, lineHeight: 1.4 }}>{pet.allergy}</span>
              <Icon name="edit" size={14} style={{ color: '#C0392B', flexShrink: 0 }} />
            </div>
          ) : null}
        </div>
      ) : (
        <button onClick={openPetEdit} className="btn btn-sm" style={{ marginBottom: 16, color: 'var(--ink-faint)', borderStyle: 'dashed' }}>
          ⚠️ + เพิ่มข้อควรระวัง / แพ้ยา
        </button>
      )}

      <div className="case-grid">
        {/* ── left: pet info ── */}
        <div>
          <div className="card">
            <div className="card-head" style={{ background: 'var(--mint-soft)', borderBottom: '2.5px solid var(--mint-deep)' }}>
              <span style={{ fontWeight: 800, fontSize: 14.5, color: 'var(--mint-deep)', display: 'inline-flex', alignItems: 'center', gap: 8 }}>
                <span style={{ background: 'var(--mint-deep)', color: '#fff', borderRadius: 8, width: 30, height: 30, display: 'inline-flex', alignItems: 'center', justifyContent: 'center' }}><Icon name="info" size={16} /></span>
                ข้อมูลสัตว์เลี้ยง
              </span>
            </div>
            <div className="card-pad" style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
              {/* ── Pet name highlight ── */}
              {/* เสียชีวิตแล้ว → การ์ดชื่อเปลี่ยนเป็นสีเทา ไม่ใช้เขียวสดใส */}
              <div style={{ display: 'flex', alignItems: 'center', gap: 10, padding: '8px 12px', borderRadius: 'var(--radius-sm)',
                background: pet.deceased ? 'var(--line-soft)' : 'var(--mint-soft)', border: '1.5px solid ' + (pet.deceased ? 'var(--line)' : 'var(--mint-deep)') }}>
                <span style={{ fontSize: 32, lineHeight: 1, filter: pet.deceased ? 'grayscale(1)' : 'none', opacity: pet.deceased ? .75 : 1 }}>{SPECIES_EMOJI[pet.species] || '🐾'}</span>
                <div style={{ minWidth: 0 }}>
                  <div style={{ fontWeight: 900, fontSize: 22, letterSpacing: '-0.01em', color: 'var(--ink)', lineHeight: 1.1, display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                    {pet.name} <DeceasedTag pet={pet} />
                  </div>
                  <div style={{ fontSize: 13, color: 'var(--ink-soft)', marginTop: 2 }}>{pet.species} · {pet.breed}</div>
                  {pet.deceased ? (
                    <div style={{ fontSize: 12, color: 'var(--ink-soft)', marginTop: 3 }}>
                      {pet.deceasedDate ? dateTH(pet.deceasedDate) : ''}{pet.deceasedCause ? ' · ' + pet.deceasedCause : ''}
                    </div>
                  ) : null}
                </div>
              </div>
              <div style={{ display: 'flex', gap: 16, alignItems: 'flex-start' }}>
                <div style={{ position: 'relative', width: 100, height: 100, borderRadius: 'var(--radius)', overflow: 'hidden', border: '2px solid var(--line)', background: 'var(--paper)', display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0, cursor: 'pointer' }} onClick={() => avatarRef.current?.click()}>
                  {petAvatar ? (
                    <img src={petAvatar} alt={pet.name} style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
                  ) : (
                    <div style={{ fontSize: 40, textAlign: 'center' }}>{SPECIES_EMOJI[pet.species] || '🐾'}</div>
                  )}
                </div>
                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10, fontSize: 13, flex: 1 }}>
                  <div><span style={{ color: 'var(--ink-faint)', fontSize: 11, fontWeight: 700, textTransform: 'uppercase' }}>เลขที่</span><div style={{ fontWeight: 700 }}>{pet.hn}</div></div>
                  <div><span style={{ color: 'var(--ink-faint)', fontSize: 11, fontWeight: 700, textTransform: 'uppercase' }}>เพศ</span><div style={{ fontWeight: 700 }}>{pet.sex}</div></div>
                  <div style={{ gridColumn: '1 / -1' }}><span style={{ color: 'var(--ink-faint)', fontSize: 11, fontWeight: 700, textTransform: 'uppercase' }}>อายุ</span><div style={{ fontWeight: 700 }}>{pet.birth ? calcAge(pet.birth, pet.deceased ? pet.deceasedDate : null) : '—'}</div></div>
                  <div><span style={{ color: 'var(--ink-faint)', fontSize: 11, fontWeight: 700, textTransform: 'uppercase' }}>สี/ตำหนิ</span><div style={{ fontWeight: 700 }}>{pet.color || '—'}</div></div>
                  <div style={{ gridColumn: '1 / -1' }}>
                    <span style={{ color: 'var(--ink-faint)', fontSize: 11, fontWeight: 700, textTransform: 'uppercase' }}>ทำหมัน</span>
                    <div style={{ fontWeight: 700, marginTop: 2 }}>
                      {neuterLabel === 'ทำหมันแล้ว'
                        ? <span className="chip chip-mint" style={{ fontSize: 12 }}>✓ ทำหมันแล้ว</span>
                        : neuterLabel === 'ยังไม่ทำหมัน'
                          ? <span className="chip chip-butter" style={{ fontSize: 12 }}>ยังไม่ทำหมัน</span>
                          : <span style={{ color: 'var(--ink-faint)' }}>ไม่ระบุ</span>}
                    </div>
                  </div>
                </div>
              </div>
              <input ref={avatarRef} type="file" accept="image/*" style={{ display: 'none' }} onChange={async (e) => { const f = e.target.files[0]; if (f) { try { const url = await imageToDataURL(f, 260, 0.78); setPetAvatar(url); onUpdatePet && onUpdatePet({ ...pet, avatar: url }); } catch (err) { pushToast && pushToast('อ่านไฟล์รูปไม่สำเร็จ'); } } }} />
              <button className="btn btn-sm" onClick={openPetEdit}><Icon name="edit" size={14} /> แก้ไข</button>
            </div>
          </div>

          <div className="card card-pad" style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
            <div style={{ flex: 1 }}>
              <div style={{ fontWeight: 700, fontSize: 13.5, color: 'var(--ink-soft)', marginBottom: 8 }}>เจ้าของ</div>
              <div style={{ display: 'flex', flexDirection: 'column', gap: 6, fontSize: 14 }}>
                <span style={{ display: 'flex', gap: 8, alignItems: 'center' }}><Icon name="user" size={15} style={{ color: 'var(--ink-faint)' }} /> {pet.owner.name}</span>
                <span style={{ display: 'flex', gap: 8, alignItems: 'flex-start' }}><Icon name="phone" size={15} style={{ color: 'var(--ink-faint)', marginTop: 3, flexShrink: 0 }} /> <PhoneLinks owner={pet.owner} size={13} gap={5} /></span>
              </div>
              <button className="btn btn-sm" style={{ marginTop: 8, alignSelf: 'flex-start', fontSize: 12, color: 'var(--navy)' }} onClick={() => setShowOwnerPets(true)}>
                🐾 สัตว์เลี้ยงทั้งหมด ({ownerPets.length} ตัว)
              </button>
            </div>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 7 }}>
              <button className="btn btn-sm" onClick={() => openForm({ ...ownerForm(pet), allHouse: true })}><Icon name="edit" size={14} /> แก้ไข</button>
              <button className="btn btn-sm" style={{ color: 'var(--blush-deep)', fontSize: 12 }} onClick={() => setShowVaccineHistory(!showVaccineHistory)}><Icon name="syringe" size={14} /> ประวัติวัคซีน</button>
            </div>
          </div>

          {/* ── ประวัติการนัดของสัตว์ตัวนี้ (กล่องสีเหลืองอ่อน · กดเพื่อดูย้อนหลัง) ── */}
          <button onClick={() => petAppts.length > 0 && setShowApptHistory(true)} title={petAppts.length > 0 ? 'กดเพื่อดูประวัติการนัดย้อนหลัง' : ''}
            className="card card-pad" style={{ background: 'var(--butter-soft)', border: '1.5px solid #E5C97E', width: '100%', textAlign: 'left', display: 'block', cursor: petAppts.length > 0 ? 'pointer' : 'default' }}>
            <div style={{ fontWeight: 800, fontSize: 14.5, color: '#7A5E00', marginBottom: 8, display: 'flex', alignItems: 'center', gap: 6 }}>
              <Icon name="clock" size={15} /> ประวัติการนัด
              {petAppts.length > 0 ? <span style={{ fontSize: 11, fontWeight: 600, color: '#A87B2F', textDecoration: 'underline', textUnderlineOffset: 2 }}>ดูย้อนหลัง ›</span> : null}
              <span className="chip chip-butter" style={{ fontSize: 11, marginLeft: 'auto' }}>{petAppts.length}</span>
            </div>
            {petAppts.length === 0 ? (
              <div style={{ fontSize: 12.5, color: 'var(--ink-faint)' }}>ยังไม่มีนัด — กด “นัดครั้งถัดไป” ด้านล่างเพื่อสร้างนัด</div>
            ) : (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                {petAppts.map((a) => {
                  const past = a.date < todayISO();
                  const isToday = a.date === todayISO();
                  return (
                    <div key={a.id} style={{ fontSize: 12.5, lineHeight: 1.45, display: 'flex', gap: 6, alignItems: 'baseline',
                      opacity: past ? 0.6 : 1,
                      textDecoration: past ? 'line-through' : 'none',
                      textDecorationColor: 'var(--blush-deep)',
                      color: past ? 'var(--ink-faint)' : 'var(--ink)' }}>
                      <span style={{ width: 7, height: 7, borderRadius: '50%', background: APPT_COLORS[a.type] || 'var(--line)', flexShrink: 0, marginTop: 5, textDecoration: 'none' }} />
                      <span>
                        <b>{dateTHShort(a.date)}</b>{a.time ? ` ${a.time}` : ''}
                        {isToday ? <span className="chip chip-blush" style={{ fontSize: 10, marginLeft: 5, textDecoration: 'none' }}>วันนี้</span> : null}
                        {' · '}{a.type}{a.note ? ` — ${a.note}` : ''}
                        {(a.reschedules || []).length ? <span style={{ fontSize: 10.5, color: 'var(--powder-deep)', fontWeight: 700, marginLeft: 5, textDecoration: 'none' }}>(เลื่อนจาก {dateTHShort(a.reschedules[a.reschedules.length - 1].from)})</span> : null}
                        {past && typeof apptOutcome !== 'undefined' && apptOutcome(a) ? <span style={{ fontSize: 10.5, marginLeft: 5, fontWeight: 700, textDecoration: 'none', display: 'inline-block' }}>{apptOutcome(a).label}</span> : null}
                      </span>
                    </div>
                  );
                })}
              </div>
            )}
          </button>
        </div>

        {/* ── center: record + charges ── */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
          <div className="card">
            <div className="card-head" style={{ background: 'var(--powder-soft)', borderBottom: '2.5px solid var(--powder-deep)', padding: '12px 16px' }}>
              <span style={{ fontWeight: 800, fontSize: 15.5, color: 'var(--powder-deep)', display: 'inline-flex', alignItems: 'center', gap: 8 }}>
                <span style={{ background: 'var(--powder-deep)', color: '#fff', borderRadius: 8, width: 30, height: 30, display: 'inline-flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}><Icon name="stetho" size={17} /></span>
                บันทึกการตรวจวันนี้
              </span>
              <span className="chip chip-powder" style={{ fontWeight: 700 }}>{todayTH()}</span>
            </div>
            <div className="card-pad" style={{ display: 'flex', flexDirection: 'column', gap: 13 }}>
              <div className="form-grid">
                <Field label={isGroomCase ? 'ผู้ช่วยผู้ทำ (อาบน้ำตัดขน)' : 'สัตวแพทย์ผู้ตรวจ'}>
                  {isGroomCase ? (
                    <VetSelector vets={assistants} value={rec.vet} onChange={(v) => setRec({ ...rec, vet: v })}
                      onAddVet={onAddAssistant || (() => {})} onDeleteVet={onDeleteAssistant}
                      personWord="ผู้ช่วย" addLabel="เพิ่มผู้ช่วย" />
                  ) : (
                    <VetSelector vets={vets} value={rec.vet} onChange={(v) => setRec({ ...rec, vet: v })} onAddVet={onAddVet || (() => {})} onDeleteVet={onDeleteVet} />
                  )}
                </Field>
                {isGroomCase ? (
                  <Field label="สัตวแพทย์ (ถ้ามีตรวจ/จ่ายยาเพิ่ม)">
                    <select className="select" value={rec.medVet} onChange={(e) => setRec({ ...rec, medVet: e.target.value })}>
                      <option value="">— ไม่มี (อาบน้ำอย่างเดียว) —</option>
                      {vets.map((v) => <option key={v} value={v}>{v}</option>)}
                    </select>
                    <div style={{ fontSize: 11.5, color: 'var(--ink-faint)', marginTop: 4 }}>
                      ยอดรายการที่ไม่ใช่ “อาบน้ำ” (ยา/ตรวจ) จะเข้าผลงานหมอคนนี้ · ค่าอาบน้ำยังเป็นของผู้ช่วย
                    </div>
                  </Field>
                ) : null}
                <Field label="น้ำหนักวันนี้ (kg)">
                  <div style={{ display: 'flex', alignItems: 'center', gap: 7 }}>
                    <input className="input" type="number" step="0.1" value={rec.weight} onChange={setR('weight')} style={{ flex: 1, minWidth: 0 }} />
                    {/* ปุ่มกราฟ — มีประวัติน้ำหนักเมื่อไหร่ถึงกดได้ */}
                    {weightHistory.length > 0 ? (
                      <button type="button" onClick={() => setShowWeightChart(true)} title="ดูกราฟน้ำหนักย้อนหลัง"
                        style={{ flexShrink: 0, width: 38, height: 38, display: 'inline-flex', alignItems: 'center', justifyContent: 'center', cursor: 'pointer',
                          borderRadius: 'var(--radius-sm)', border: '1.5px solid var(--powder-deep)', background: 'var(--powder-soft)', color: 'var(--powder-deep)' }}>
                        <svg width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
                          <polyline points="3 17 9 11 13 15 21 7" /><polyline points="15 7 21 7 21 13" />
                        </svg>
                      </button>
                    ) : null}
                  </div>
                  {/* ลูกศรเทียบครั้งก่อน — ขึ้น/ลง/เท่าเดิม */}
                  {weightDiff != null ? (
                    <div style={{ marginTop: 5, fontSize: 12, display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                      {weightDiff === 0 ? (
                        <span style={{ fontWeight: 700, color: 'var(--ink-faint)' }}>= เท่าเดิม</span>
                      ) : (
                        <span style={{ fontWeight: 800, color: weightDiff > 0 ? 'var(--mint-deep)' : 'var(--blush-deep)' }}>
                          {weightDiff > 0 ? '▲' : '▼'} {weightDiff > 0 ? '+' : ''}{weightDiff} kg
                        </span>
                      )}
                      <span style={{ color: 'var(--ink-faint)' }}>จากครั้งก่อน {prevWeight.w} kg · {dateTH(prevWeight.date)}</span>
                    </div>
                  ) : weightHistory.length === 0 ? (
                    // ยังไม่เคยบันทึกน้ำหนัก → บอกให้รู้ว่าระบบกราฟ/ลูกศรมีอยู่ (ไม่ใช่หาย) จะขึ้นครั้งหน้า
                    <div style={{ marginTop: 5, fontSize: 11.5, color: 'var(--ink-faint)' }}>
                      📈 ยังไม่มีน้ำหนักครั้งก่อน — ใส่น้ำหนักวันนี้ไว้ ครั้งหน้าจะมีกราฟและลูกศรเทียบ ▲▼
                    </div>
                  ) : null}
                </Field>
              </div>
              <Field label="อาการสำคัญ (CC)"><RichTextArea value={rec.cc} onChange={setRv('cc')} placeholder="อาการที่เจ้าของพามา..." /></Field>
              <Field label="ผลการตรวจร่างกาย (PE)"><RichTextArea value={rec.pe} onChange={setRv('pe')} placeholder="T, P, R, ผลตรวจตามระบบ..." /></Field>
              <div className="form-grid">
                <Field label="การวินิจฉัย (Dx)"><RichTextArea value={rec.dx} onChange={setRv('dx')} placeholder="โรค / ภาวะที่สงสัย..." /></Field>
                <Field label="แผนการรักษา / นัดครั้งถัดไป"><RichTextArea value={rec.plan} onChange={setRv('plan')} placeholder="เช่น กินยา 7 วัน นัดดูอาการ..." /></Field>
              </div>
            </div>
          </div>

          {/* รายการที่บันทึกไว้แล้ว (แอดมิด) — โชว์ dailyRecords สะสม ให้เห็นว่าบันทึกจริง ไม่ต้องคีย์ซ้ำ */}
          {isAdmittedMode && (queueItem.dailyRecords || []).length > 0 ? (() => {
            const savedTotal = (queueItem.dailyRecords || []).reduce((s, r) => s + (r.charges || []).reduce((ss, c) => ss + (Number(c[1]) || 1) * (Number(c[2]) || 0), 0), 0);
            return (
              <div className="card">
                <div className="card-head" style={{ background: '#FFF8EC', borderBottom: '2px solid #E6A040' }}>
                  <span style={{ fontWeight: 800, fontSize: 14.5, color: '#A05A00', display: 'inline-flex', alignItems: 'center', gap: 8 }}>
                    <span style={{ background: '#E6A040', color: '#fff', borderRadius: 8, width: 30, height: 30, display: 'inline-flex', alignItems: 'center', justifyContent: 'center' }}>📋</span>
                    รายการที่บันทึกไว้แล้ว
                  </span>
                  <span className="chip" style={{ fontWeight: 700 }}>{(queueItem.dailyRecords || []).length} วัน · รวม {fmtB(savedTotal)}</span>
                </div>
                <div className="card-pad" style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                  {(queueItem.dailyRecords || []).map((r, i) => (
                    <div key={i} style={{ background: '#FFFAF4', border: '1px solid #F0D0A0', borderRadius: 'var(--radius-sm)', padding: '8px 11px' }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 3 }}>
                        <div style={{ fontWeight: 700, color: '#7A5500', fontSize: 13, flex: 1, minWidth: 0 }}>
                          {typeof dateTH !== 'undefined' ? dateTH(r.date) : r.date}{r.vet ? ` · ${r.vet}` : ''}
                        </div>
                        {/* แก้ไข/ลบบันทึกรายวันได้ก่อนจำหน่าย — ยังไม่ออกใบเสร็จ ยังไม่ตัดสต็อก จึงไม่กระทบอะไร */}
                        <button className="btn btn-sm no-print" style={{ padding: '2px 8px', fontSize: 12 }} onClick={() => openEditDaily(r, i)}>แก้ไข</button>
                        {delDaily && dailyAt(delDaily) === i ? (
                          <button className="btn btn-sm no-print" style={{ padding: '2px 8px', fontSize: 12, background: 'var(--blush-deep)', color: '#fff', fontWeight: 700 }}
                            onClick={() => { putDailyRecords((queueItem.dailyRecords || []).filter((x) => x !== r)); setDelDaily(null); pushToast && pushToast(`ลบบันทึกวันที่ ${r.date} แล้ว`); }}>ยืนยันลบ</button>
                        ) : (
                          <button className="btn btn-sm no-print" style={{ padding: '2px 8px', fontSize: 12, color: 'var(--blush-deep)' }} onClick={() => setDelDaily(i)}>🗑</button>
                        )}
                      </div>
                      {[r.cc, r.dx].filter(Boolean).length ? <div style={{ fontSize: 12.5, color: 'var(--ink-soft)', marginBottom: 3 }}>{r.cc ? <RichText value={r.cc} /> : null}{r.cc && r.dx ? ' · ' : ''}{r.dx ? <RichText value={r.dx} /> : null}</div> : null}
                      {(r.charges || []).length === 0 ? <div style={{ fontSize: 12.5, color: 'var(--ink-faint)' }}>— ไม่มีค่าใช้จ่าย —</div> : null}
                      {(r.charges || []).map((c, j) => (
                        <div key={j} style={{ display: 'flex', justifyContent: 'space-between', fontSize: 13 }}>
                          <span>{c[0]} ×{c[1]}</span><span style={{ fontWeight: 600 }}>{fmtB((Number(c[1]) || 1) * (Number(c[2]) || 0))}</span>
                        </div>
                      ))}
                    </div>
                  ))}
                  <div style={{ fontSize: 11.5, color: 'var(--ink-faint)' }}>💡 รายการด้านล่างที่คีย์ใหม่ กด “บันทึกการรักษาวันนี้” แล้วจะมาต่อท้ายตรงนี้ · กด “แก้ไข” เพื่อแก้วันที่คีย์ไปแล้ว · ยอดทั้งหมดคิดรวมทุกวันตอนจำหน่าย</div>
                </div>
              </div>
            );
          })() : null}

          <div className="card">
            <div className="card-head" style={{ background: 'var(--blush-soft)', borderBottom: '2.5px solid var(--blush-deep)' }}>
              <span style={{ fontWeight: 800, fontSize: 15.5, color: 'var(--blush-deep)', display: 'inline-flex', alignItems: 'center', gap: 8 }}>
                <span style={{ background: 'var(--blush-deep)', color: '#fff', borderRadius: 8, width: 30, height: 30, display: 'inline-flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}><Icon name="cash" size={17} /></span>
                {isAdmittedMode ? 'เพิ่มรายการวันนี้' : 'บันทึกรายการ / บริการ'}
              </span>
              <span className="chip chip-blush" style={{ fontWeight: 700 }}>{charges.length} รายการ</span>
            </div>
            <div className="card-pad" style={{ display: 'flex', flexDirection: 'column', gap: 13 }}>
              <ChargePicker services={services} stock={stock} shopStock={shopStock} pins={chargePins} onAdd={(item) => setCharges((prev) => [...prev, [item.name, 1, item.price, (item.kind === 'stock' || item.kind === 'stk' || item.kind === 'shop') ? item.id : null, item.kind === 'shop' ? 'shop' : null]])} />
              {/* charges table */}
              {charges.length > 0 && (
                <div style={{ overflow: 'auto' }}>
                  <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 13.5 }}>
                    <thead>
                      <tr style={{ borderBottom: '2px solid var(--line)' }}>
                        <th style={{ textAlign: 'left', padding: '5px 8px 5px 0', fontSize: 11.5, fontWeight: 700, color: 'var(--ink-faint)', textTransform: 'uppercase', letterSpacing: '.04em' }}>รายการ</th>
                        <th style={{ textAlign: 'center', padding: '5px 8px', fontSize: 11.5, fontWeight: 700, color: 'var(--ink-faint)', textTransform: 'uppercase', letterSpacing: '.04em', width: 90 }}>จำนวน</th>
                        <th style={{ textAlign: 'right', padding: '5px 8px', fontSize: 11.5, fontWeight: 700, color: 'var(--ink-faint)', textTransform: 'uppercase', letterSpacing: '.04em', width: 100 }}>ราคา/หน่วย</th>
                        <th style={{ textAlign: 'right', padding: '5px 8px', fontSize: 11.5, fontWeight: 700, color: 'var(--ink-faint)', textTransform: 'uppercase', letterSpacing: '.04em', width: 80 }}>รวม</th>
                        <th style={{ width: 32 }}></th>
                      </tr>
                    </thead>
                    <tbody>
                      {charges.map((c, i) => (
                        <tr key={i} style={{ borderBottom: '1px solid var(--line)' }}>
                          <td style={{ padding: '6px 8px 6px 0' }}>
                            <input className="input" value={c[0]}
                              onChange={(e) => patchCharge(i, 0, e.target.value)}
                              style={{ fontSize: 13, padding: '4px 8px' }} />
                          </td>
                          <td style={{ padding: '6px 8px', textAlign: 'center' }}>
                            <div className="qty-stepper" style={{ width: 84, margin: '0 auto' }}>
                              <button onClick={() => patchCharge(i, 1, Math.max(1, c[1] - 1))} disabled={c[1] <= 1}>−</button>
                              <QtyInput value={c[1]} onChange={(n) => patchCharge(i, 1, n)} min={1} width={34} />
                              <button onClick={() => patchCharge(i, 1, c[1] + 1)}>+</button>
                            </div>
                          </td>
                          <td style={{ padding: '6px 8px', textAlign: 'right' }}>
                            <input className="input" type="number" value={c[2]}
                              onChange={(e) => patchCharge(i, 2, parseFloat(e.target.value) || 0)}
                              style={{ fontSize: 13, padding: '4px 6px', textAlign: 'right', width: 90 }} />
                          </td>
                          <td style={{ padding: '6px 8px', textAlign: 'right', fontWeight: 700, color: 'var(--navy)', fontSize: 14.5, whiteSpace: 'nowrap' }}>
                            {fmtB(c[1] * c[2])}
                          </td>
                          <td style={{ padding: '6px 0', whiteSpace: 'nowrap' }}>
                            {(() => {
                              const stk = c[3] ? stock.find((s) => s.id === c[3]) : null;
                              return stk && stk.dose ? (
                                <button className="btn btn-icon" title="พิมพ์ฉลากยา"
                                  onClick={() => setLabelFor({ ...stk, qty: c[1] })}
                                  style={{ color: 'var(--powder-deep)', fontSize: 15, lineHeight: 1 }}>🏷</button>
                              ) : null;
                            })()}
                            <button className="btn btn-icon" onClick={() => setCharges((prev) => prev.filter((_, j) => j !== i))}
                              style={{ color: 'var(--blush-deep)', fontSize: 19, lineHeight: 1 }}>×</button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
              {/* action buttons */}
              <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center' }}>
                <button className="btn btn-sm" onClick={() => setCharges((prev) => [...prev, ['', 1, 0, null]])}>
                  + เพิ่มรายการ
                </button>
                <button className="btn btn-sm" onClick={() => setShowServiceMgr(true)}>
                  📋 จัดการรายการ
                </button>
                <button className="btn btn-sm" onClick={() => setShowChargeSets(true)}
                  style={{ color: 'var(--mint-deep)', borderColor: 'var(--mint-deep)', fontWeight: 700 }}>
                  💊 ยาชุด{chargeSets.length ? ` (${chargeSets.length})` : ''}
                </button>
                {charges.length > 0 && (
                  <div style={{ marginLeft: 'auto', fontWeight: 700, fontSize: 16.5, color: 'var(--navy)' }}>
                    ยอดรวม <b style={{ fontSize: 20 }}>{fmtB(total)}</b>
                  </div>
                )}
              </div>
            </div>
          </div>

          {/* ── media card ── */}
          <div className="card">
            <div className="card-head" style={{ background: '#F6F0FA', borderBottom: '2px solid #C9B8E8' }}>
              <span style={{ fontWeight: 800, fontSize: 14.5, color: '#6A4FA0', display: 'inline-flex', alignItems: 'center', gap: 8 }}>
                <span style={{ background: '#6A4FA0', color: '#fff', borderRadius: 8, width: 30, height: 30, display: 'inline-flex', alignItems: 'center', justifyContent: 'center' }}><Icon name="camera" size={16} /></span>
                รูปภาพ / วิดีโอประกอบเคส
              </span>
              <span style={{ fontSize: 12, color: '#9E8ABF' }}>รูปบันทึกลงประวัติ · วิดีโอดูได้เฉพาะวันนี้</span>
            </div>
            <div className="card-pad">
              <MediaUpload media={media} onChange={setMedia} />
            </div>
          </div>

          {/* ── มัดจำ / จ่ายล่วงหน้า (เฉพาะเคสแอดมิด) ── */}
          {isAdmittedMode && onAddAdmitPayment ? (() => {
            const paid = (queueItem.payments || []).reduce((s, p) => s + (Number(p.amount) || 0), 0);
            const charged = (admittedItems || []).reduce((s, it) => s + it.qty * it.price, 0);
            return (
              <div className="card">
                <div className="card-head" style={{ background: 'var(--mint-soft)', borderBottom: '2px solid var(--mint)' }}>
                  <span style={{ fontWeight: 800, fontSize: 14.5, color: 'var(--mint-deep)', display: 'inline-flex', alignItems: 'center', gap: 8 }}>
                    <span style={{ background: 'var(--mint-deep)', color: '#fff', borderRadius: 8, width: 30, height: 30, display: 'inline-flex', alignItems: 'center', justifyContent: 'center' }}><Icon name="cash" size={16} /></span>
                    มัดจำ / จ่ายล่วงหน้า
                  </span>
                  <span style={{ fontSize: 12.5, color: 'var(--mint-deep)', fontWeight: 700 }}>รับแล้ว {fmtB(paid)}</span>
                </div>
                <div className="card-pad" style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                  {(queueItem.payments || []).length > 0 ? (
                    <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
                      {(queueItem.payments || []).map((p) => (
                        <div key={p.id} style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 13, padding: '5px 8px', background: 'var(--paper)', borderRadius: 'var(--radius-sm)' }}>
                          <span style={{ color: 'var(--mint-deep)', fontWeight: 700 }}>💵 {fmtB(p.amount)}</span>
                          <span style={{ color: 'var(--ink-faint)', fontSize: 12 }}>{p.note || 'จ่ายล่วงหน้า'} · {p.date} · {p.method}</span>
                          {onDeleteAdmitPayment ? <button title="ลบ" style={{ marginLeft: 'auto', background: 'none', border: 'none', cursor: 'pointer', color: 'var(--ink-faint)', fontSize: 15 }} onClick={() => onDeleteAdmitPayment(queueItem.id, p.id)}>×</button> : null}
                        </div>
                      ))}
                    </div>
                  ) : null}
                  <div style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
                    <input className="input" style={{ width: 120 }} type="number" min="0" placeholder="จำนวนเงิน ฿" value={newPay.amount} onChange={(e) => setNewPay({ ...newPay, amount: e.target.value })} />
                    <input className="input" style={{ width: 160 }} placeholder="หมายเหตุ (มัดจำ/รายวัน)" value={newPay.note} onChange={(e) => setNewPay({ ...newPay, note: e.target.value })} />
                    {['เงินสด', 'โอน', 'บัตร'].map((m) => (
                      <button key={m} className={'btn btn-sm' + (newPay.method === m ? ' btn-primary' : '')} onClick={() => setNewPay({ ...newPay, method: m })}>{m}</button>
                    ))}
                    <button className="btn btn-primary btn-sm" disabled={!(Number(newPay.amount) > 0)}
                      onClick={() => { onAddAdmitPayment(queueItem.id, newPay); setNewPay({ amount: '', method: newPay.method, note: 'มัดจำ' }); }}>
                      <Icon name="check" size={14} /> รับเงิน
                    </button>
                  </div>
                  {(charged > 0 || paid > 0) ? (
                    <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 13, borderTop: '1px solid var(--line-soft)', paddingTop: 8 }}>
                      <span style={{ color: 'var(--ink-soft)' }}>ค่ารักษาสะสม {fmtB(charged)} · รับล่วงหน้าแล้ว {fmtB(paid)}</span>
                      <b style={{ color: charged - paid > 0 ? '#A05A00' : 'var(--mint-deep)' }}>คงเหลือเก็บตอนจำหน่าย {fmtB(Math.max(0, charged - paid))}</b>
                    </div>
                  ) : null}
                </div>
              </div>
            );
          })() : null}

          {taken ? (
            <div style={{ display: 'flex', gap: 10, alignItems: 'center', flexWrap: 'wrap', padding: '12px 16px', borderRadius: 'var(--radius-sm)', background: 'var(--blush-soft)', border: '1.5px solid var(--blush-deep)' }}>
              <b style={{ flex: 1, minWidth: 220, color: 'var(--blush-deep)' }}>⚠️ {taken} — บันทึกจากหน้านี้ไม่ได้ กันข้อมูลทับกัน</b>
              {queueItem && !queueItem._gone && onReload ? <button className="btn" onClick={onReload}>ดูข้อมูลล่าสุดของเคสนี้</button> : null}
              <button className="btn btn-primary" onClick={onBack}>กลับหน้าคิว</button>
            </div>
          ) : (
          <div style={{ display: 'flex', gap: 10, justifyContent: 'flex-end', flexWrap: 'wrap' }}>
            <button className="btn btn-lg" onClick={() => {
              if (queueItem?.q && onSaveDraft) {
                leaveRef.current.done = true;
                onSaveDraft(queueItem.q, makeDraft());
                pushToast && pushToast(`📝 เก็บไว้แล้ว — ${queueItem.q} ${pet.name} ยังไม่จบเคส (ยังไม่ออกใบเสร็จ)`);
              }
              onBack();
            }}>เก็บไว้ก่อน</button>
            {isAdmittedMode ? (
              <>
                <button className="btn btn-primary btn-lg" onClick={saveAdmittedRecord}><Icon name="check" size={17} /> บันทึกการรักษาวันนี้</button>
                <button className="btn btn-lg" style={{ color: '#A05A00', borderColor: '#E6A040', background: '#FFF3E0' }} onClick={() => setShowReceipt(true)}><Icon name="cash" size={17} /> คิดค่าใช้จ่าย + จำหน่าย</button>
              </>
            ) : (
              <>
                {onAddAdmitted ? (
                  <button className="btn btn-lg" style={{ color: '#7A3D35', borderColor: '#C0685C', background: '#FCF0E8' }}
                    onClick={() => {
                      // เก็บสิ่งที่คีย์ไว้ (CC/PE/Dx/แผน/รายการ/รูป/น้ำหนัก/หมอ) เป็น "บันทึกวันแรก" ของการแอดมิด — ไม่ให้หาย
                      onAddAdmitted(pet.hn, 'กำลังรักษา', richToPlain(rec.dx || rec.cc), queueItem?.q, {
                        date: todayISO(), vet: rec.vet, weight: rec.weight,
                        cc: rec.cc, pe: rec.pe, dx: rec.dx, plan: rec.plan,
                        note: richToPlain(rec.dx || rec.cc || '').trim(),
                        media: media.filter((m) => !m.session),
                        charges: charges.map((c) => [c[0], c[1], c[2], c[3] || null, c[4] || null]),
                      });
                      onBack && onBack();
                    }}><Icon name="heart" size={17} /> เข้าแอดมิด</button>
                ) : null}
                <button className="btn btn-soft btn-lg" style={{ color: 'var(--powder-deep)', borderColor: 'var(--powder-deep)' }} onClick={() => setShowApptForm(true)}><Icon name="clock" size={17} /> นัดครั้งถัดไป</button>
                {!isEditMode ? (
                  <button className="btn btn-soft btn-lg" onClick={() => save('cashier')}><Icon name="cash" size={17} /> บันทึก + ส่งแคชเชียร์</button>
                ) : null}
                <button className="btn btn-primary btn-lg" onClick={() => { charges.length > 0 ? setShowReceipt(true) : save('paid', ''); }}>
                  <Icon name="printer" size={17} />
                  {charges.length === 0 ? 'ปิดเคส (ไม่มีค่าใช้จ่าย)' : queueItem?.status === 'done' ? 'อัปเดตใบเสร็จ' : isEditMode ? 'ออกใบเสร็จ' : 'ชำระเงิน + ใบเสร็จ'}
                </button>
              </>
            )}
          </div>
          )}
        </div>

        {/* ── right: history + เครื่องคิดเลข (วางไว้ใต้ประวัติ) ── */}
        <div className="case-right" style={{ display: 'flex', flexDirection: 'column', gap: 16, minWidth: 0 }}>
        <div className="card">
          <button onClick={() => pet.visits.length > 0 && setShowAllHistory(true)} title={pet.visits.length > 0 ? 'กดเพื่อดูประวัติแบบเต็ม' : ''}
            className="card-head" style={{ background: 'var(--butter-soft)', width: '100%', border: 'none', borderBottom: '2px solid #E5C97E', cursor: pet.visits.length > 0 ? 'pointer' : 'default', textAlign: 'left' }}>
            <span style={{ fontWeight: 800, fontSize: 14.5, color: '#7A5E00', display: 'inline-flex', alignItems: 'center', gap: 8 }}>
              <span style={{ background: '#A87B2F', color: '#fff', borderRadius: 8, width: 30, height: 30, display: 'inline-flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}><Icon name="doc" size={16} /></span>
              ประวัติการรักษา
              {pet.visits.length > 0 ? <span style={{ fontSize: 11, fontWeight: 600, color: '#A87B2F', textDecoration: 'underline', textUnderlineOffset: 2 }}>ดูแบบเต็ม ›</span> : null}
            </span>
            <span className="chip chip-butter">{pet.visits.length} ครั้ง</span>
          </button>
          <div className="card-pad" style={{ paddingTop: 8, maxHeight: 620, overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: 14 }}>
            {pet.visits.length === 0 ? <div className="queue-empty">ยังไม่มีประวัติ</div> :
              [...pet.visits].map((v, i) => {
                const isExpanded = expandedVisits[i] ?? (i === 0);
                const vTotal = v.items.reduce((s, [, q, p]) => s + q * p, 0);
                const isFirst = i === pet.visits.length - 1;
                return (
                  <div key={i} style={{ borderLeft: '3px solid #E5C97E', paddingLeft: 13 }}>
                    <button onClick={() => setExpandedVisits((prev) => ({ ...prev, [i]: !isExpanded }))}
                      style={{ width: '100%', textAlign: 'left', background: 'none', border: 'none', cursor: 'pointer', padding: 0, display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8, marginBottom: isExpanded ? 6 : 3 }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 7, minWidth: 0, flexWrap: 'wrap' }}>
                        <span style={{ fontWeight: 800, fontSize: 15, color: '#7A5E00' }}>{dateTH(v.date)}</span>
                        {isFirst && <span className="chip chip-butter" style={{ fontSize: 10.5 }}>ครั้งแรก</span>}
                      </div>
                      <span style={{ fontSize: 11, color: 'var(--ink-faint)', display: 'inline-block', flexShrink: 0, transition: 'transform .2s', transform: isExpanded ? 'rotate(180deg)' : 'none' }}>▼</span>
                    </button>
                    {!isExpanded && (
                      <div style={{ fontSize: 12, color: 'var(--ink-soft)', marginBottom: 4, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                        {richToPlain(v.cc) || richToPlain(v.dx) || '—'}
                      </div>
                    )}
                    {isExpanded && (
                      <>
                        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8, fontSize: 12.5, marginBottom: 8 }}>
                          <div><span style={{ color: 'var(--ink-faint)', fontSize: 10, fontWeight: 700, textTransform: 'uppercase' }}>CC</span><div><RichText value={v.cc} /></div></div>
                          <div><span style={{ color: 'var(--ink-faint)', fontSize: 10, fontWeight: 700, textTransform: 'uppercase' }}>Dx</span><div><RichText value={v.dx} /></div></div>
                        </div>
                        {v.items.length > 0 && (
                          <div>
                            <table style={{ width: '100%', fontSize: 11.5, borderCollapse: 'collapse', marginBottom: 8 }}>
                              <tbody>
                                {v.items.map((it, j) => (
                                  <tr key={j} style={{ borderBottom: j < v.items.length - 1 ? '1px solid #E8E0F5' : 'none' }}>
                                    <td style={{ padding: '4px 0', fontWeight: 600 }}>{it[0]}</td>
                                    <td style={{ padding: '4px 6px 4px 0', textAlign: 'right', color: 'var(--ink-faint)' }}>x{it[1]}</td>
                                    <td style={{ padding: '4px 0', textAlign: 'right', fontWeight: 700 }}>{fmtB(it[1] * it[2])}</td>
                                  </tr>
                                ))}
                              </tbody>
                            </table>
                            <div style={{ display: 'flex', justifyContent: 'space-between', paddingTop: 6, borderTop: '1px solid #E8E0F5', fontSize: 12.5, fontWeight: 700 }}>
                              <span>รวม</span> <span>{fmtB(vTotal)}</span>
                            </div>
                          </div>
                        )}
                        {v.media && v.media.length > 0 && (
                          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 6, marginBottom: 8 }}>
                            {v.media.map((m, j) => (
                              <div key={j} style={{ borderRadius: 'var(--radius-sm)', overflow: 'hidden', background: 'var(--paper)', aspectRatio: '1', border: '1px solid var(--line)', cursor: m.type !== 'video' ? 'zoom-in' : 'default' }}
                                onClick={() => m.type !== 'video' && setLightbox({ url: m.url, name: m.name })}>
                                {m.type === 'video'
                                  ? <video src={m.url} controls style={{ width: '100%', height: '100%', objectFit: 'cover', display: 'block' }} />
                                  : <img src={m.url} alt={m.name} style={{ width: '100%', height: '100%', objectFit: 'cover', display: 'block' }} />}
                              </div>
                            ))}
                          </div>
                        )}
                        <div style={{ fontSize: 12, color: 'var(--ink-faint)', display: 'flex', alignItems: 'center', gap: 5 }}>
                          <Icon name="user" size={13} /> {v.vet}
                        </div>
                        <button className="btn btn-sm" onClick={() => openEditVisit(v)} style={{ marginTop: 8 }}><Icon name="edit" size={13} /> แก้ไข</button>
                      </>
                    )}
                  </div>
                );
              })}
          </div>
        </div>
        <CalcDock />
        </div>
      </div>

      {isEditMode ? (
        <div style={{ padding: '10px 14px', background: '#FFF8E0', border: '1.5px solid #E5C97E', borderRadius: 'var(--radius-sm)', fontSize: 13, color: '#7A5E00', display: 'flex', alignItems: 'center', gap: 8, marginTop: 16 }}>
          <Icon name="alert" size={15} /> {queueItem.status === 'done'
            ? 'กำลังแก้ไขเคสที่ชำระแล้ว — บันทึกจะอัปเดตรายการและใบเสร็จใบเดิม (เลขที่เดิม) พร้อมปรับสต็อกตามส่วนต่าง'
            : 'กำลังแก้ไขเคสที่รอชำระ — บันทึกจะอัปเดตรายการและออกใบเสร็จ'}
        </div>
      ) : null}

      {labelFor ? <LabelModal drug={labelFor} pet={{ ...pet, weight: rec.weight }} onClose={() => setLabelFor(null)} /> : null}
      {/* ── ป๊อปอัพประวัติการรักษาแบบเต็ม — อ่านรายละเอียดชัด + กดแก้ไขแต่ละครั้งได้ ── */}
      {showAllHistory ? (
        <Modal title={`📋 ประวัติการรักษา — ${pet.name}`} onClose={() => setShowAllHistory(false)} wide footer={
          <button className="btn" onClick={() => setShowAllHistory(false)}>ปิด</button>
        }>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
            {pet.visits.length === 0 ? <div className="queue-empty">ยังไม่มีประวัติ</div> : [...pet.visits].map((v, i) => {
              const isFirst = i === pet.visits.length - 1;
              const items = (v.items || []).map((it) => Array.isArray(it)
                ? { name: it[0] || '', qty: Number(it[1]) || 1, price: Number(it[2]) || 0 }
                : { name: (it && it.name) || '', qty: Number(it && it.qty) || 1, price: Number(it && it.price) || 0 });
              const vTotal = items.reduce((s, it) => s + it.qty * it.price, 0);
              const field = (label, val) => (
                <div>
                  <div style={{ fontSize: 10.5, fontWeight: 700, color: 'var(--ink-faint)', textTransform: 'uppercase', marginBottom: 2 }}>{label}</div>
                  <div style={{ fontSize: 13.5, whiteSpace: 'pre-wrap', color: val ? 'var(--ink)' : 'var(--ink-faint)' }}>{val ? <RichText value={val} /> : '—'}</div>
                </div>
              );
              return (
                <div key={i} style={{ border: '1px solid var(--line)', borderRadius: 'var(--radius)', overflow: 'hidden' }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 10, padding: '10px 14px', background: 'var(--butter-soft)', borderBottom: '1px solid #E5C97E', flexWrap: 'wrap' }}>
                    <div style={{ fontWeight: 800, fontSize: 15.5, color: '#7A5E00', display: 'inline-flex', alignItems: 'center', gap: 8 }}>
                      {dateTH(v.date)}
                      {isFirst ? <span className="chip chip-butter" style={{ fontSize: 10.5 }}>ครั้งแรก</span> : null}
                    </div>
                    <button className="btn btn-sm btn-primary" onClick={() => openEditVisit(v)}><Icon name="edit" size={13} /> แก้ไขครั้งนี้</button>
                  </div>
                  <div style={{ padding: '12px 14px', display: 'flex', flexDirection: 'column', gap: 12 }}>
                    <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 }}>
                      {field('อาการสำคัญ (CC)', v.cc)}
                      {field('ผลตรวจร่างกาย (PE)', v.pe)}
                      {field('การวินิจฉัย (Dx)', v.dx)}
                      {field('แผนการรักษา (Plan)', v.plan)}
                      {field('น้ำหนัก (kg)', v.weight != null && v.weight !== '' ? String(v.weight) : '')}
                      {field('สัตวแพทย์', v.vet)}
                    </div>
                    {items.length > 0 ? (
                      <div>
                        <div style={{ fontSize: 11, fontWeight: 700, color: 'var(--ink-soft)', marginBottom: 6 }}>💊 ค่าใช้จ่ายที่คีย์ไว้</div>
                        <table className="tbl">
                          <thead><tr><th>รายการ</th><th className="num" style={{ width: 70 }}>จำนวน</th><th className="num" style={{ width: 90 }}>ราคา/หน่วย</th><th className="num" style={{ width: 90 }}>รวม</th></tr></thead>
                          <tbody>
                            {items.map((it, j) => (
                              <tr key={j}>
                                <td>{it.name}</td>
                                <td className="num">{it.qty}</td>
                                <td className="num">{fmtB(it.price)}</td>
                                <td className="num" style={{ fontWeight: 700 }}>{fmtB(it.qty * it.price)}</td>
                              </tr>
                            ))}
                          </tbody>
                          <tfoot><tr style={{ background: 'var(--paper)' }}><td colSpan={3} style={{ textAlign: 'right', fontWeight: 700, padding: '7px 12px' }}>รวม</td><td className="num" style={{ fontWeight: 800 }}>{fmtB(vTotal)}</td></tr></tfoot>
                        </table>
                      </div>
                    ) : <div style={{ fontSize: 12.5, color: 'var(--ink-faint)' }}>— ไม่มีรายการค่าใช้จ่าย —</div>}
                    {v.media && v.media.length > 0 ? (
                      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(5, 1fr)', gap: 8 }}>
                        {v.media.map((m, j) => (
                          <div key={j} style={{ borderRadius: 'var(--radius-sm)', overflow: 'hidden', background: 'var(--paper)', aspectRatio: '1', border: '1px solid var(--line)', cursor: m.type !== 'video' ? 'zoom-in' : 'default' }}
                            onClick={() => m.type !== 'video' && setLightbox({ url: m.url, name: m.name })}>
                            {m.type === 'video'
                              ? <video src={m.url} controls style={{ width: '100%', height: '100%', objectFit: 'cover', display: 'block' }} />
                              : <img src={m.url} alt={m.name} style={{ width: '100%', height: '100%', objectFit: 'cover', display: 'block' }} />}
                          </div>
                        ))}
                      </div>
                    ) : null}
                  </div>
                </div>
              );
            })}
          </div>
        </Modal>
      ) : null}
      {/* ── ป๊อปอัพประวัติการนัด — แยกนัดที่กำลังจะถึง / ย้อนหลัง ── */}
      {showApptHistory ? (
        <Modal title={`🗓️ ประวัติการนัด — ${pet.name}`} onClose={() => setShowApptHistory(false)} footer={
          <button className="btn" onClick={() => setShowApptHistory(false)}>ปิด</button>
        }>
          {(() => {
            const upcoming = petAppts.filter((a) => a.date >= todayISO());
            const past = petAppts.filter((a) => a.date < todayISO()).reverse(); // ล่าสุดก่อน
            const row = (a, isPast) => {
              const isToday = a.date === todayISO();
              return (
                <div key={a.id} style={{ display: 'flex', gap: 10, alignItems: 'flex-start', padding: '10px 12px', border: '1px solid var(--line)', borderRadius: 'var(--radius-sm)', background: '#fff',
                  // นัดที่ผ่านมาแล้ว: ตัวอักษรจาง + ขีดกลางเส้นแดง
                  color: isPast ? 'var(--ink-faint)' : 'var(--ink)',
                  textDecoration: isPast ? 'line-through' : 'none',
                  textDecorationColor: isPast ? 'var(--blush-deep)' : undefined }}>
                  <span style={{ width: 9, height: 9, borderRadius: '50%', background: APPT_COLORS[a.type] || 'var(--line)', flexShrink: 0, marginTop: 5, textDecoration: 'none' }} />
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <div style={{ fontWeight: 700, fontSize: 14 }}>
                      {dateTH(a.date)}{a.time ? <span style={{ color: isPast ? 'var(--ink-faint)' : 'var(--ink-soft)', fontWeight: 600 }}> · {a.time}</span> : null}
                      {isToday ? <span className="chip chip-blush" style={{ fontSize: 10.5, marginLeft: 6, textDecoration: 'none' }}>วันนี้</span> : null}
                    </div>
                    <div style={{ display: 'flex', gap: 6, marginTop: 4, flexWrap: 'wrap', alignItems: 'center' }}>
                      <span className="chip" style={{ fontSize: 11.5, background: (APPT_COLORS[a.type] || 'var(--line)') + '22', textDecoration: 'none' }}>{a.type}</span>
                      {a.note ? <span style={{ fontSize: 13, color: isPast ? 'var(--ink-faint)' : 'var(--ink-soft)' }}>{a.note}</span> : null}
                      {typeof ApptSmsStatus !== 'undefined' ? <span style={{ textDecoration: 'none' }}><ApptSmsStatus a={a} past={isPast} onToggle={() => onUpdateAppointment && onUpdateAppointment({ ...a, smsAuto: a.smsAuto === false })} /></span> : null}
                      {(a.reschedules || []).length ? <span className="chip" style={{ fontSize: 10.5, color: 'var(--powder-deep)', textDecoration: 'none' }} title={(a.reschedules || []).map((r) => `${r.from} → ${r.to} (เลื่อนเมื่อ ${r.at})`).join('\n')}>📅 เลื่อนจาก {dateTHShort(a.reschedules[a.reschedules.length - 1].from)}</span> : null}
                      {isPast && typeof apptOutcome !== 'undefined' && apptOutcome(a) ? <span className={'chip ' + apptOutcome(a).cls} style={{ fontSize: 10.5, textDecoration: 'none' }}>{apptOutcome(a).label}</span> : null}
                    </div>
                  </div>
                  {/* ปุ่มส่ง SMS + แก้ไข + ลบนัด — ลิงก์กับหน้านัดหมาย/หน้าหลัก (ลบที่นี่ = หายทั้ง 2 ที่) */}
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 5, flexShrink: 0, textDecoration: 'none', alignSelf: 'center' }}>
                    {!isPast && typeof SmsComposerModal !== 'undefined' ? (
                      <button className="btn btn-sm" style={{ textDecoration: 'none',
                        ...(a.reminderSent
                          ? { color: 'var(--mint-deep)', borderColor: 'var(--mint-deep)', background: 'var(--mint-soft)', fontWeight: 700 }
                          : { color: 'var(--navy)', borderColor: 'var(--navy)' }) }}
                        onClick={() => setSmsAppt(a)}>
                        {a.reminderSent ? '✓ ส่งแล้ว' : '📱 ส่ง SMS'}
                      </button>
                    ) : null}
                    {!isPast && typeof ApptFormModal !== 'undefined' ? (
                      <button className="btn btn-sm" style={{ textDecoration: 'none' }} onClick={() => setEditApptData(a)}>
                        <Icon name="edit" size={13} /> แก้ไข
                      </button>
                    ) : null}
                    {onDeleteAppointment ? (
                      <button className="btn btn-sm" style={{ textDecoration: 'none', color: 'var(--blush-deep)', borderColor: 'var(--blush-deep)' }}
                        onClick={() => { if (window.confirm(`ลบนัด ${dateTH(a.date)} (${a.type})?\nนัดนี้จะหายทั้งในหน้านัดหมายและ OPD ถาวร`)) onDeleteAppointment(a.id); }}>
                        🗑 ลบนัด
                      </button>
                    ) : null}
                  </div>
                </div>
              );
            };
            return (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
                <div>
                  <div style={{ fontWeight: 800, fontSize: 13, color: 'var(--mint-deep)', marginBottom: 8 }}>● นัดที่กำลังจะถึง ({upcoming.length})</div>
                  {upcoming.length === 0 ? <div style={{ fontSize: 12.5, color: 'var(--ink-faint)' }}>— ไม่มีนัดที่กำลังจะถึง —</div>
                    : <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>{upcoming.map((a) => row(a, false))}</div>}
                </div>
                <div>
                  <div style={{ fontWeight: 800, fontSize: 13, color: 'var(--ink-faint)', marginBottom: 8 }}>● นัดย้อนหลัง ({past.length})</div>
                  {past.length === 0 ? <div style={{ fontSize: 12.5, color: 'var(--ink-faint)' }}>— ยังไม่มีนัดย้อนหลัง —</div>
                    : <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>{past.map((a) => row(a, true))}</div>}
                </div>
              </div>
            );
          })()}
        </Modal>
      ) : null}
      {smsAppt && typeof SmsComposerModal !== 'undefined' ? (
        <SmsComposerModal
          title={`ส่ง SMS เตือนนัด — ${smsAppt.petName || pet.name}`}
          appt={smsAppt}
          notePresets={notePresets} onSavePresets={onSavePresets}
          initPhone={smsAppt.phone || pet.owner?.phone || ''}
          initMsg={typeof buildReminderMsg !== 'undefined' ? buildReminderMsg(smsAppt) : ''}
          onClose={() => setSmsAppt(null)}
          onSaveAppt={(d) => { onUpdateAppointment && onUpdateAppointment(d); pushToast && pushToast('บันทึกนัดแล้ว'); }}
          onSend={(phone, msgList, draft, result) => {
            if (result && result.ok) {
              onUpdateAppointment && onUpdateAppointment({ ...(draft || smsAppt), reminderSent: true, reminderSentAt: todayISO(), reminderVia: 'manual' });
              pushToast && pushToast(`✅ ส่ง SMS สำเร็จ ${result.sent} ข้อความ ถึง ${phone}`);
              setSmsAppt(null);
            } else {
              pushToast && pushToast(`❌ ส่งไม่สำเร็จ: ${(result && result.error) || 'ลองใหม่อีกครั้ง'}`);
            }
          }}
        />
      ) : null}
      {editVisit ? (
        <Modal title="แก้ไขประวัติการรักษา" onClose={() => setEditVisit(null)} footer={<>
          <button className="btn" onClick={() => setEditVisit(null)}>ยกเลิก</button>
          <button className="btn btn-primary" onClick={() => {
            const { _orig, _groom, ...patch } = editVisit;
            // แปลงรายการเป็นรูปแบบมาตรฐาน [ชื่อ, จำนวน, ราคา, stockId, origin] (ตัดรายการชื่อว่างทิ้ง)
            const cleanItems = (patch.items || []).filter((it) => String(it.name || '').trim())
              .map((it) => [String(it.name).trim(), Number(it.qty) || 1, Number(it.price) || 0, it.stockId || null, it.origin || null]);
            const nextPatch = { ...patch, items: cleanItems };
            const to = { ..._orig, ...nextPatch, weight: parseFloat(nextPatch.weight) || _orig.weight };
            const visits = pet.visits.map((x) => x === _orig ? to : x);
            const updatedPet = { ...pet, visits };
            // ซิงก์กลับใบเสร็จที่ผูกกัน (hn|q|วันที่เดิม) ผ่าน onUpdateVisit ถ้ามี ไม่งั้น fallback เป็น onUpdatePet
            const oldItems = (_orig.items || []).map((it) => Array.isArray(it)
              ? [it[0] || '', Number(it[1]) || 1, Number(it[2]) || 0, it[3] || null, it[4] || null]
              : [it.name || '', Number(it.qty) || 1, Number(it.price) || 0, it.stockId || null, it.origin || null]);
            if (onUpdateVisit) { if (onUpdateVisit(updatedPet, { hn: pet.hn, q: _orig.q || '', oldDate: _orig.date, newDate: nextPatch.date || _orig.date, items: cleanItems, oldItems, from: _orig, to }) === false) return; }
            else onUpdatePet && onUpdatePet(updatedPet);
            // เปลี่ยนชื่อช่าง/หมอ → ซิงก์ draft ในคิวด้วย (ประวัติถูกแก้ไปแล้วข้างบน · เรียกซ้ำได้ผลเท่าเดิม)
            if (_groom && onReassignVisitStaff && (String(patch.vet || '') !== String(_orig.vet || '') || String(patch.medVet || '') !== String(_orig.medVet || ''))) {
              onReassignVisitStaff({ hn: pet.hn, q: _orig.q || '', date: nextPatch.date || _orig.date }, { vet: patch.vet, medVet: patch.medVet });            }
            setEditVisit(null);
          }}>บันทึก</button>
        </>}>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 13 }}>
            <div className="form-grid" style={{ gridTemplateColumns: '1fr 1fr', gap: 13 }}>
              <Field label="วันที่"><input className="input" type="date" value={editVisit.date || ''} onChange={(e) => setEditVisit({ ...editVisit, date: e.target.value })} /></Field>
              <Field label="น้ำหนัก (kg)"><input className="input" type="number" value={editVisit.weight ?? ''} step="0.1" onChange={(e) => setEditVisit({ ...editVisit, weight: e.target.value })} /></Field>
              {editVisit._groom ? (
                <>
                  <Field label="ผู้ช่วยผู้ทำ (อาบน้ำตัดขน)">
                    <select className="select" value={editVisit.vet || ''} onChange={(e) => setEditVisit({ ...editVisit, vet: e.target.value })}>
                      {!editVisit.vet || !assistants.includes(editVisit.vet) ? <option value={editVisit.vet || ''}>{editVisit.vet || '— ไม่ระบุ —'}</option> : null}
                      {assistants.map((n) => <option key={n} value={n}>{n}</option>)}
                    </select>
                  </Field>
                  <Field label="สัตวแพทย์ (ถ้ามีตรวจ/จ่ายยาเพิ่ม)">
                    <select className="select" value={editVisit.medVet || ''} onChange={(e) => setEditVisit({ ...editVisit, medVet: e.target.value })}>
                      <option value="">— ไม่มี (อาบน้ำอย่างเดียว) —</option>
                      {editVisit.medVet && !vets.includes(editVisit.medVet) ? <option value={editVisit.medVet}>{editVisit.medVet}</option> : null}
                      {vets.map((v) => <option key={v} value={v}>{v}</option>)}
                    </select>
                  </Field>
                  {String(editVisit.vet || '') !== String(editVisit._orig.vet || '') ? (
                    <div style={{ gridColumn: '1/-1', fontSize: 12.5, padding: '7px 11px', borderRadius: 'var(--radius-sm)', background: 'var(--butter-soft, #FFF6DA)', border: '1px solid var(--butter, #F0D68A)' }}>
                      ⚠️ ยอดอาบน้ำและค่าคอมของเคสนี้จะย้ายจาก <b>{editVisit._orig.vet || '(ไม่ระบุ)'}</b> → <b>{editVisit.vet || '(ไม่ระบุ)'}</b> เมื่อกดบันทึก
                    </div>
                  ) : null}
                </>
              ) : null}
              <Field label="อาการสำคัญ (CC)" style={{ gridColumn: '1/-1' }}><RichTextArea value={editVisit.cc || ''} onChange={(v) => setEditVisit((x) => ({ ...x, cc: v }))} placeholder="อาการที่เจ้าของบอก..." /></Field>
              <Field label="ผลการตรวจร่างกาย (PE)" style={{ gridColumn: '1/-1' }}><RichTextArea value={editVisit.pe || ''} onChange={(v) => setEditVisit((x) => ({ ...x, pe: v }))} placeholder="T, P, R, ผลตรวจ..." /></Field>
              <Field label="การวินิจฉัย (Dx)" style={{ gridColumn: '1/-1' }}><RichTextArea value={editVisit.dx || ''} onChange={(v) => setEditVisit((x) => ({ ...x, dx: v }))} placeholder="การวินิจฉัย..." /></Field>
              <Field label="แผนการรักษา (Plan)" style={{ gridColumn: '1/-1' }}><RichTextArea value={editVisit.plan || ''} onChange={(v) => setEditVisit((x) => ({ ...x, plan: v }))} placeholder="ขั้นตอนการรักษา..." /></Field>
            </div>
            {/* รายการค่าใช้จ่าย — แก้ไขได้ (เพิ่ม/ลบ/แก้จำนวน·ราคา) เมื่อบันทึกจะซิงก์ไปใบเสร็จที่ผูกกันด้วย */}
            <div>
              <div style={{ fontWeight: 700, fontSize: 13, color: 'var(--ink-soft)', marginBottom: 8 }}>💊 รายการค่าใช้จ่าย</div>
              <div className="no-print" style={{ marginBottom: 10 }}>
                <ChargePicker services={services || []} stock={stock || []} shopStock={shopStock || []} pins={chargePins}
                  onAdd={(x) => setEditVisit((ev) => ({ ...ev, items: [...(ev.items || []), { name: x.name, qty: 1, price: Number(x.price) || 0, stockId: (x.kind === 'svc' ? null : x.id) || null, origin: x.kind === 'shop' ? 'shop' : null }] }))} />
              </div>
              <table className="tbl">
                <thead><tr><th>รายการ</th><th className="num" style={{ width: 78 }}>จำนวน</th><th className="num" style={{ width: 96 }}>ราคา/หน่วย</th><th className="num" style={{ width: 96 }}>รวม</th><th style={{ width: 36 }}></th></tr></thead>
                <tbody>
                  {(editVisit.items || []).length === 0 ? (
                    <tr><td colSpan={5} style={{ textAlign: 'center', color: 'var(--ink-faint)', fontSize: 12.5, padding: '10px 0' }}>ยังไม่มีรายการ — ค้นหาด้านบนหรือกด “เพิ่มรายการ”</td></tr>
                  ) : (editVisit.items || []).map((it, i) => (
                    <tr key={i}>
                      <td><input className="input" style={{ padding: '5px 8px', fontSize: 13 }} value={it.name} onChange={(e) => setEditVisit((ev) => ({ ...ev, items: ev.items.map((x, ix) => ix === i ? { ...x, name: e.target.value } : x) }))} placeholder="ชื่อรายการ" /></td>
                      <td><input className="input" style={{ padding: '5px 8px', fontSize: 13, textAlign: 'right' }} type="number" value={it.qty} onChange={(e) => setEditVisit((ev) => ({ ...ev, items: ev.items.map((x, ix) => ix === i ? { ...x, qty: e.target.value } : x) }))} /></td>
                      <td><input className="input" style={{ padding: '5px 8px', fontSize: 13, textAlign: 'right' }} type="number" value={it.price} onChange={(e) => setEditVisit((ev) => ({ ...ev, items: ev.items.map((x, ix) => ix === i ? { ...x, price: e.target.value } : x) }))} /></td>
                      <td className="num" style={{ fontWeight: 700 }}>{fmtB((Number(it.qty) || 0) * (Number(it.price) || 0))}</td>
                      <td style={{ textAlign: 'center' }}><button className="btn btn-sm" style={{ color: 'var(--blush-deep)', padding: '2px 7px' }} onClick={() => setEditVisit((ev) => ({ ...ev, items: ev.items.filter((_, ix) => ix !== i) }))}>🗑</button></td>
                    </tr>
                  ))}
                </tbody>
                <tfoot><tr style={{ background: 'var(--paper)' }}><td colSpan={3} style={{ fontWeight: 700, textAlign: 'right', padding: '7px 12px' }}>รวม</td><td className="num" style={{ fontWeight: 800 }}>{fmtB((editVisit.items || []).reduce((s, it) => s + (Number(it.qty) || 0) * (Number(it.price) || 0), 0))}</td><td></td></tr></tfoot>
              </table>
              <button className="btn btn-sm" style={{ marginTop: 8 }} onClick={() => setEditVisit((ev) => ({ ...ev, items: [...(ev.items || []), { name: '', qty: 1, price: 0, stockId: null, origin: null }] }))}><Icon name="plus" size={13} /> เพิ่มรายการ</button>
              <div style={{ fontSize: 11.5, color: 'var(--ink-faint)', marginTop: 5 }}>* การแก้ที่นี่จะอัปเดตใบเสร็จที่ผูกกัน (รวมบิล PDF/Excel) ด้วย แต่<b>ไม่ตัดสต็อกซ้ำ</b></div>
            </div>
            <div>
              <div style={{ fontWeight: 700, fontSize: 13, color: 'var(--ink-soft)', marginBottom: 8 }}>📷 รูปภาพ / วิดีโอ</div>
              <MediaUpload media={editVisit.media || []} onChange={(m) => setEditVisit({ ...editVisit, media: m })} />
            </div>
          </div>
        </Modal>
      ) : null}
      {showWeightChart ? (() => {
        const first = weightPoints[0], last = weightPoints[weightPoints.length - 1];
        const netto = Math.round((last.w - first.w) * 100) / 100;
        return (
          <Modal title={`📈 กราฟน้ำหนัก — ${pet.name}`} onClose={() => setShowWeightChart(false)}
            footer={<button className="btn" onClick={() => setShowWeightChart(false)}>ปิด</button>}>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
              <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                <span className="chip">{weightPoints.length} ครั้ง</span>
                <span className="chip">ต่ำสุด {Math.min(...weightPoints.map((r) => r.w))} kg</span>
                <span className="chip">สูงสุด {Math.max(...weightPoints.map((r) => r.w))} kg</span>
                {weightPoints.length > 1 ? (
                  <span className="chip" style={{ fontWeight: 700, color: netto > 0 ? 'var(--mint-deep)' : netto < 0 ? 'var(--blush-deep)' : 'var(--ink-faint)' }}>
                    ตลอดช่วง {netto > 0 ? '▲ +' : netto < 0 ? '▼ ' : '= '}{netto !== 0 ? netto + ' kg' : 'เท่าเดิม'}
                  </span>
                ) : null}
              </div>
              <WeightChart rows={weightPoints} />
              <div style={{ maxHeight: 200, overflowY: 'auto', border: '1px solid var(--line-soft)', borderRadius: 'var(--radius-sm)' }}>
                {[...weightPoints].reverse().map((r, i, arr) => {
                  const before = arr[i + 1];   // รายการถัดไปในลิสต์ที่กลับด้าน = ครั้งก่อนหน้า
                  const d = before ? Math.round((r.w - before.w) * 100) / 100 : null;
                  return (
                    <div key={i} style={{ display: 'flex', alignItems: 'center', gap: 10, padding: '7px 12px', borderBottom: '1px solid var(--line-soft)', fontSize: 13 }}>
                      <span style={{ color: 'var(--ink-faint)', width: 96, flexShrink: 0 }}>{dateTH(r.date)}</span>
                      {r.today ? <span className="chip chip-mint" style={{ fontSize: 10.5 }}>วันนี้ (ยังไม่บันทึก)</span> : null}
                      <span style={{ flex: 1 }} />
                      <span style={{ fontWeight: 800, fontVariantNumeric: 'tabular-nums' }}>{r.w} kg</span>
                      <span style={{ width: 78, textAlign: 'right', fontSize: 12, fontWeight: 700, fontVariantNumeric: 'tabular-nums',
                        color: d == null ? 'var(--ink-faint)' : d > 0 ? 'var(--mint-deep)' : d < 0 ? 'var(--blush-deep)' : 'var(--ink-faint)' }}>
                        {d == null ? '—' : d === 0 ? 'เท่าเดิม' : (d > 0 ? '▲ +' : '▼ ') + d}
                      </span>
                    </div>
                  );
                })}
              </div>
            </div>
          </Modal>
        );
      })() : null}
      {editDaily ? (
        <Modal title={`แก้ไขบันทึกวันที่ ${typeof dateTH !== 'undefined' ? dateTH(editDaily.date) : editDaily.date}`} onClose={() => setEditDaily(null)} footer={<>
          <button className="btn" onClick={() => setEditDaily(null)}>ยกเลิก</button>
          <button className="btn btn-primary" onClick={() => {
            const d = editDaily;
            const cleanCharges = (d.items || []).filter((it) => String(it.name || '').trim())
              .map((it) => [String(it.name).trim(), Number(it.qty) || 1, Number(it.price) || 0, it.stockId || null, it.origin || null]);
            const at = dailyAt(d._rec);
            if (at < 0) { pushToast && pushToast('❌ บันทึกวันนี้เพิ่งถูกแก้หรือลบจากอีกเครื่อง — กรุณาเปิดแก้ใหม่'); setEditDaily(null); return; }
            const next = (queueItem.dailyRecords || []).map((r, ix) => ix === at
              ? { ...r, date: d.date || r.date, vet: d.vet, weight: d.weight, cc: d.cc, pe: d.pe, dx: d.dx, plan: d.plan, media: d.media || [], charges: cleanCharges }
              : r);
            putDailyRecords(next);
            setEditDaily(null);
            pushToast && pushToast(`แก้ไขบันทึกวันที่ ${d.date} แล้ว`);
          }}>บันทึก</button>
        </>}>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 13 }}>
            <div className="form-grid" style={{ gridTemplateColumns: '1fr 1fr', gap: 13 }}>
              <Field label="วันที่"><input className="input" type="date" value={editDaily.date || ''} onChange={(e) => setEditDaily({ ...editDaily, date: e.target.value })} /></Field>
              <Field label="น้ำหนัก (kg)"><input className="input" type="number" step="0.1" value={editDaily.weight ?? ''} onChange={(e) => setEditDaily({ ...editDaily, weight: e.target.value })} /></Field>
              <Field label="สัตวแพทย์" style={{ gridColumn: '1/-1' }}>
                <select className="select" value={editDaily.vet || ''} onChange={(e) => setEditDaily({ ...editDaily, vet: e.target.value })}>
                  <option value="">— ไม่ระบุ —</option>
                  {vets.map((v) => <option key={v} value={v}>{v}</option>)}
                  {editDaily.vet && !vets.includes(editDaily.vet) ? <option value={editDaily.vet}>{editDaily.vet}</option> : null}
                </select>
              </Field>
              <Field label="อาการสำคัญ (CC)" style={{ gridColumn: '1/-1' }}><RichTextArea value={editDaily.cc || ''} onChange={(v) => setEditDaily((x) => ({ ...x, cc: v }))} /></Field>
              <Field label="ผลการตรวจร่างกาย (PE)" style={{ gridColumn: '1/-1' }}><RichTextArea value={editDaily.pe || ''} onChange={(v) => setEditDaily((x) => ({ ...x, pe: v }))} /></Field>
              <Field label="การวินิจฉัย (Dx)" style={{ gridColumn: '1/-1' }}><RichTextArea value={editDaily.dx || ''} onChange={(v) => setEditDaily((x) => ({ ...x, dx: v }))} /></Field>
              <Field label="แผนการรักษา (Plan)" style={{ gridColumn: '1/-1' }}><RichTextArea value={editDaily.plan || ''} onChange={(v) => setEditDaily((x) => ({ ...x, plan: v }))} /></Field>
            </div>
            <div>
              <div style={{ fontWeight: 700, fontSize: 13, color: 'var(--ink-soft)', marginBottom: 8 }}>💊 รายการค่าใช้จ่ายของวันนี้</div>
              <div className="no-print" style={{ marginBottom: 10 }}>
                <ChargePicker services={services || []} stock={stock || []} shopStock={shopStock || []} pins={chargePins}
                  onAdd={(x) => setEditDaily((ed) => ({ ...ed, items: [...(ed.items || []), { name: x.name, qty: 1, price: Number(x.price) || 0, stockId: (x.kind === 'svc' ? null : x.id) || null, origin: x.kind === 'shop' ? 'shop' : null }] }))} />
              </div>
              <table className="tbl">
                <thead><tr><th>รายการ</th><th className="num" style={{ width: 78 }}>จำนวน</th><th className="num" style={{ width: 96 }}>ราคา/หน่วย</th><th className="num" style={{ width: 96 }}>รวม</th><th style={{ width: 36 }}></th></tr></thead>
                <tbody>
                  {(editDaily.items || []).length === 0 ? (
                    <tr><td colSpan={5} style={{ textAlign: 'center', color: 'var(--ink-faint)', fontSize: 12.5, padding: '10px 0' }}>ไม่มีค่าใช้จ่ายในวันนี้</td></tr>
                  ) : (editDaily.items || []).map((it, i) => (
                    <tr key={i}>
                      <td><input className="input" style={{ padding: '5px 8px', fontSize: 13 }} value={it.name} onChange={(e) => setEditDaily((ed) => ({ ...ed, items: ed.items.map((x, ix) => ix === i ? { ...x, name: e.target.value } : x) }))} placeholder="ชื่อรายการ" /></td>
                      <td><input className="input" style={{ padding: '5px 8px', fontSize: 13, textAlign: 'right' }} type="number" value={it.qty} onChange={(e) => setEditDaily((ed) => ({ ...ed, items: ed.items.map((x, ix) => ix === i ? { ...x, qty: e.target.value } : x) }))} /></td>
                      <td><input className="input" style={{ padding: '5px 8px', fontSize: 13, textAlign: 'right' }} type="number" value={it.price} onChange={(e) => setEditDaily((ed) => ({ ...ed, items: ed.items.map((x, ix) => ix === i ? { ...x, price: e.target.value } : x) }))} /></td>
                      <td className="num" style={{ fontWeight: 700 }}>{fmtB((Number(it.qty) || 0) * (Number(it.price) || 0))}</td>
                      <td style={{ textAlign: 'center' }}><button className="btn btn-sm" style={{ color: 'var(--blush-deep)', padding: '2px 7px' }} onClick={() => setEditDaily((ed) => ({ ...ed, items: ed.items.filter((_, ix) => ix !== i) }))}>🗑</button></td>
                    </tr>
                  ))}
                </tbody>
                <tfoot><tr style={{ background: 'var(--paper)' }}><td colSpan={3} style={{ fontWeight: 700, textAlign: 'right', padding: '7px 12px' }}>รวมวันนี้</td><td className="num" style={{ fontWeight: 800 }}>{fmtB((editDaily.items || []).reduce((s, it) => s + (Number(it.qty) || 0) * (Number(it.price) || 0), 0))}</td><td></td></tr></tfoot>
              </table>
              <button className="btn btn-sm" style={{ marginTop: 8 }} onClick={() => setEditDaily((ed) => ({ ...ed, items: [...(ed.items || []), { name: '', qty: 1, price: 0, stockId: null, origin: null }] }))}><Icon name="plus" size={13} /> เพิ่มรายการ</button>
              <div style={{ fontSize: 11.5, color: 'var(--ink-faint)', marginTop: 5 }}>* เคสยังไม่จำหน่าย → ยังไม่ออกใบเสร็จและยังไม่ตัดสต็อก แก้ตรงนี้ได้เลย ยอดจะไปคิดรวมทุกวันตอนจำหน่าย</div>
            </div>
            <div>
              <div style={{ fontWeight: 700, fontSize: 13, color: 'var(--ink-soft)', marginBottom: 8 }}>📷 รูปภาพ / วิดีโอ</div>
              <MediaUpload media={editDaily.media || []} onChange={(m) => setEditDaily({ ...editDaily, media: m })} />
            </div>
          </div>
        </Modal>
      ) : null}
      {editPetInfo ? (
        <Modal title={editPetInfo.kind === 'pet' ? 'แก้ไขข้อมูลสัตว์เลี้ยง' : 'แก้ไขข้อมูลเจ้าของ'} onClose={() => setEditPetInfo(null)} footer={<>
          <button className="btn" onClick={() => setEditPetInfo(null)}>ยกเลิก</button>
          <button className="btn btn-primary" onClick={() => {
            const f = { ...editPetInfo }, init = petFormInit.current || {};
            // ช่องที่ไม่ได้แตะ → ใช้ค่าล่าสุด (อีกเครื่องอาจเพิ่งแก้ระหว่างที่ฟอร์มนี้เปิดอยู่)
            const fresh = f.kind === 'pet' ? petForm(pet) : ownerForm(pet);
            Object.keys(fresh).forEach((k) => { if (window.opdSame(f[k], init[k])) f[k] = fresh[k]; });
            if (f.kind === 'pet') onUpdatePet && onUpdatePet({ ...pet, name: f.name.trim() || pet.name, species: f.species || pet.species, breed: f.breed, sex: f.sex, sterilized: f.sterilized === 'true' ? true : f.sterilized === 'false' ? false : null, color: f.color, birth: f.birth, caution: (f.caution || '').trim(), allergy: (f.allergy || '').trim(),
              // เสียชีวิต — ไม่ลบข้อมูลใดๆ แค่ทำเครื่องหมาย · ยกเลิกเครื่องหมายได้ถ้ากดผิด
              deceased: !!f.deceased, deceasedDate: f.deceased ? (f.deceasedDate || todayISO()) : undefined, deceasedCause: f.deceased ? (f.deceasedCause || '').trim() : undefined });
            else {
              // หลายเบอร์ → ล้างช่องว่าง/ซ้ำ · เบอร์แรก = เบอร์หลัก (ส่ง SMS) · เลือกได้ว่าแก้ให้สัตว์ทุกตัวในบ้านนี้ด้วย
              const cp = cleanOwnerPhones(f.phone, f.altPhones);
              const owner = { name: f.ownerName.trim() || pet.owner.name, phone: cp.phone || '-', altPhones: cp.altPhones };
              const others = sameOwnerPets;
              if (f.allHouse && others.length && onUpdateOwnerFor) onUpdateOwnerFor([pet.hn, ...others.map((x) => x.hn)], owner);
              else if (onUpdateOwnerFor) onUpdateOwnerFor([pet.hn], owner);
              else onUpdatePet && onUpdatePet({ ...pet, owner: { ...pet.owner, ...owner } });
              setEditPetInfo(null); return;
            }
            setEditPetInfo(null); pushToast && pushToast('บันทึกข้อมูลแล้ว');
          }}>บันทึก</button>
        </>}>
          {editPetInfo.kind === 'pet' ? (
            <div className="form-grid" style={{ gridTemplateColumns: '1fr 1fr', gap: 13 }}>
              <Field label="ชื่อสัตว์เลี้ยง"><input className="input" value={editPetInfo.name} onChange={(e) => setEditPetInfo({ ...editPetInfo, name: e.target.value })} placeholder="ชื่อสัตว์" /></Field>
              {/* ชนิด — แก้ได้เผื่อกดผิดตอนรับเคส (เปลี่ยนแล้วอีโมจิ/รูปแทนตัวเปลี่ยนตามทุกหน้า) */}
              <Field label="ชนิด">
                <select className="select" value={editPetInfo.species || 'สุนัข'} onChange={(e) => setEditPetInfo({ ...editPetInfo, species: e.target.value })}>
                  {['สุนัข', 'แมว', 'กระต่าย', 'นก', 'อื่นๆ'].map((sp) => <option key={sp} value={sp}>{(SPECIES_EMOJI[sp] || '🐾') + ' ' + sp}</option>)}
                </select>
              </Field>
              <Field label="สายพันธุ์"><input className="input" value={editPetInfo.breed} onChange={(e) => setEditPetInfo({ ...editPetInfo, breed: e.target.value })} placeholder="เช่น ปอมเมอเรเนียน" /></Field>
              <Field label="เพศ"><select className="select" value={editPetInfo.sex} onChange={(e) => setEditPetInfo({ ...editPetInfo, sex: e.target.value })}><option value="ผู้">ผู้</option><option value="เมีย">เมีย</option><option value="ไม่ระบุ">ไม่ระบุ</option></select></Field>
              <Field label="ทำหมันแล้ว?"><select className="select" value={editPetInfo.sterilized} onChange={(e) => setEditPetInfo({ ...editPetInfo, sterilized: e.target.value })}><option value="">ไม่ระบุ</option><option value="false">ยังไม่ได้ทำหมัน</option><option value="true">ทำหมันแล้ว</option></select></Field>
              <Field label="สี/ตำหนิ"><input className="input" value={editPetInfo.color} onChange={(e) => setEditPetInfo({ ...editPetInfo, color: e.target.value })} placeholder="เช่น สีขาว มีจุดดำ" /></Field>
              {/* max = วันนี้ — กันเลือกวันเกิดล้ำอนาคต (ทำให้อายุที่แสดงเพี้ยน) */}
              <Field label="วันเกิด (ถ้ามี)"><input className="input" type="date" max={todayISO()} value={editPetInfo.birth || ''} onChange={(e) => setEditPetInfo({ ...editPetInfo, birth: e.target.value })} /></Field>
              <div style={{ gridColumn: '1 / -1' }}>
                <Field label="⚠️ ข้อควรระวัง (สีเหลือง)"><input className="input" value={editPetInfo.caution || ''} onChange={(e) => setEditPetInfo({ ...editPetInfo, caution: e.target.value })} placeholder="เช่น ป้อนยายาก, ดุ ต้องใส่ปลอกปาก" /></Field>
              </div>
              <div style={{ gridColumn: '1 / -1' }}>
                <Field label="🚫 แพ้ยา (สีแดง)"><input className="input" value={editPetInfo.allergy || ''} onChange={(e) => setEditPetInfo({ ...editPetInfo, allergy: e.target.value })} placeholder="เช่น แพ้วัคซีนยี่ห้อ Nobivac" /></Field>
              </div>
              {/* บันทึกการเสียชีวิต — ประวัติทั้งหมดยังอยู่ครบ แค่ทำเครื่องหมายและหยุดการตามนัด/วัคซีน */}
              <div style={{ gridColumn: '1 / -1', borderTop: '1px solid var(--line)', paddingTop: 12, marginTop: 2 }}>
                <label style={{ display: 'inline-flex', alignItems: 'center', gap: 9, cursor: 'pointer', fontWeight: 700, fontSize: 14 }}>
                  <input type="checkbox" style={{ width: 17, height: 17, cursor: 'pointer' }}
                    checked={!!editPetInfo.deceased}
                    onChange={(e) => setEditPetInfo({ ...editPetInfo, deceased: e.target.checked })} />
                  <span>🕊️ บันทึกว่าเสียชีวิตแล้ว</span>
                </label>
                {editPetInfo.deceased ? (
                  <div className="form-grid" style={{ gridTemplateColumns: '1fr 2fr', gap: 13, marginTop: 11 }}>
                    <Field label="วันที่เสียชีวิต">
                      <input className="input" type="date" max={todayISO()} value={editPetInfo.deceasedDate || todayISO()}
                        onChange={(e) => setEditPetInfo({ ...editPetInfo, deceasedDate: e.target.value })} />
                    </Field>
                    <Field label="สาเหตุ">
                      <input className="input" value={editPetInfo.deceasedCause || ''}
                        onChange={(e) => setEditPetInfo({ ...editPetInfo, deceasedCause: e.target.value })}
                        placeholder="เช่น ไตวายเรื้อรัง, อุบัติเหตุ" />
                    </Field>
                    <div style={{ gridColumn: '1 / -1', fontSize: 11.5, color: 'var(--ink-faint)' }}>
                      ประวัติการรักษาและใบเสร็จทั้งหมดยังอยู่ครบ · ระบบจะหยุดเตือนวัคซีนและไม่ตามนัดของตัวนี้ · ติ๊กออกได้ถ้ากดผิด
                    </div>
                  </div>
                ) : null}
              </div>
            </div>
          ) : (
            <div className="form-grid" style={{ gridTemplateColumns: '1fr 1fr', gap: 13 }}>
              <Field label="ชื่อเจ้าของ *"><input className="input" value={editPetInfo.ownerName} onChange={(e) => setEditPetInfo({ ...editPetInfo, ownerName: e.target.value })} placeholder="ชื่อ-นามสกุล" /></Field>
              <Field label="เบอร์โทรศัพท์ *">
                <PhoneListInput phone={editPetInfo.phone} altPhones={editPetInfo.altPhones}
                  onChange={(ph, alts) => setEditPetInfo((x) => ({ ...x, phone: ph, altPhones: alts }))} />
              </Field>
              {sameOwnerPets.length > 0 ? (
                <label style={{ gridColumn: '1 / -1', display: 'flex', alignItems: 'flex-start', gap: 8, fontSize: 13, cursor: 'pointer', background: 'var(--paper)', borderRadius: 'var(--radius-sm)', padding: '9px 11px' }}>
                  <input type="checkbox" style={{ marginTop: 2 }} checked={!!editPetInfo.allHouse} onChange={(e) => setEditPetInfo({ ...editPetInfo, allHouse: e.target.checked })} />
                  <span>แก้ให้สัตว์ตัวอื่นของเจ้าของคนนี้ด้วย ({sameOwnerPets.length} ตัว: {sameOwnerPets.map((x) => x.name).join(', ')})
                    <span style={{ display: 'block', fontSize: 11.5, color: 'var(--ink-faint)' }}>นัดที่ยังไม่ถึงวันของทุกตัวจะเปลี่ยนเป็นเบอร์ใหม่ด้วย (SMS ไปเบอร์หลัก)</span></span>
                </label>
              ) : null}
            </div>
          )}
        </Modal>
      ) : null}
      {showVaccineHistory ? (
        <Modal title="ประวัติวัคซีน" onClose={() => setShowVaccineHistory(false)} wide>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
            {pet.visits.filter((v) => v.items.some((it) => it[0].includes('วัคซีน'))).length === 0 ? (
              <div className="queue-empty">ยังไม่มีประวัติวัคซีน</div>
            ) : (
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 }}>
                {[...pet.visits].filter((v) => v.items.some((it) => it[0].includes('วัคซีน'))).map((v, i) => {
                  const vaccines = v.items.filter((it) => it[0].includes('วัคซีน'));
                  return (
                    <div key={i} style={{ border: '1px solid #D4B8E8', borderRadius: 'var(--radius)', padding: '12px 13px', background: '#F9F6FE' }}>
                      <div style={{ fontWeight: 800, fontSize: 15, color: '#6A4FA0', marginBottom: 6 }}>{dateTH(v.date)}</div>
                      <div style={{ fontSize: 13, color: 'var(--ink-soft)', marginBottom: 8 }}>
                        <span style={{ color: 'var(--ink-faint)', fontSize: 11, fontWeight: 700, textTransform: 'uppercase' }}>สัตวแพทย์</span>
                        <span style={{ marginLeft: 6 }}>{v.vet}</span>
                      </div>
                      <div style={{ fontSize: 12.5, color: 'var(--ink)', lineHeight: 1.6 }}>
                        {vaccines.map((vac, j) => (
                          <div key={j} style={{ marginBottom: 4, paddingBottom: 4, borderBottom: j < vaccines.length - 1 ? '1px solid #E0D0F0' : 'none' }}>
                            💉 <b>{vac[0]}</b>
                          </div>
                        ))}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </Modal>
      ) : null}
      {showReceipt && typeof ReceiptModal !== 'undefined' ? (
        <ReceiptModal
          defaultVatMode="included"
          items={isAdmittedMode ? admittedItems : charges.filter((c) => c[0]).map((c) => ({ name: String(c[0] || ''), qty: Number(c[1]) || 1, price: Number(c[2]) || 0, noVat: c[4] === 'shop' }))}
          petName={pet.name} ownerName={pet.owner.name} ownerPhone={pet.owner.phone}
          receiptNo={previewReceiptNo}
          onClose={() => setShowReceipt(false)}
          onConfirm={(method, grandTotal, billEdits) => { setShowReceipt(false); isAdmittedMode ? dischargeAdmitted(method, grandTotal, billEdits) : save('paid', method, grandTotal, billEdits); }}
          confirmLabel={isAdmittedMode ? 'จำหน่าย + ออกใบเสร็จ' : 'รับชำระ + ปิดเคส'}
        />
      ) : null}
      {showChargeSets ? (
        <ChargeSetModal sets={chargeSets} services={services || []} stock={stock || []} shopStock={shopStock || []} pins={chargePins}
          onSave={(fn, msg) => onSaveChargeSets && onSaveChargeSets(fn, msg)} onApply={applyChargeSet} onClose={() => setShowChargeSets(false)} />
      ) : null}
      {showServiceMgr ? (
        <ServiceManagerModal
          services={services} stock={stock} pins={chargePins} onSavePins={onSaveChargePins}
          onAdd={(item) => { setCharges((prev) => [...prev, [item.name, 1, item.price, (item.kind === 'stk' || item.kind === 'stock' || item.kind === 'shop') ? item.id : null, item.kind === 'shop' ? 'shop' : null]]); }}
          onSaveService={onAddService}
          onDeleteService={onDeleteService}
          onUpdateService={onUpdateService}
          onClose={() => setShowServiceMgr(false)}
        />
      ) : null}
      {showApptForm && typeof ApptFormModal !== 'undefined' ? (
        <ApptFormModal
          pets={allPets || []}
          defaultPet={pet}
          notePresets={notePresets} onSavePresets={onSavePresets}
          onClose={() => setShowApptForm(false)}
          onSave={(appt) => {
            setShowApptForm(false);
            onAddAppointment && onAddAppointment({ ...appt, status: appt.status || 'scheduled' });
            pushToast && pushToast(`บันทึกนัด ${appt.petName} — ${appt.date} เรียบร้อย`);
          }} />
      ) : null}
      {editApptData && typeof ApptFormModal !== 'undefined' ? (
        <ApptFormModal
          pets={allPets || []}
          editAppt={editApptData}
          notePresets={notePresets} onSavePresets={onSavePresets}
          onClose={() => setEditApptData(null)}
          onSave={(appt) => {
            setEditApptData(null);
            onUpdateAppointment && onUpdateAppointment(appt);
            pushToast && pushToast(`อัปเดตนัด ${appt.petName} เรียบร้อย`);
          }} />
      ) : null}
      {lightbox && (
        <div onClick={() => setLightbox(null)} style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,.88)', zIndex: 9999, display: 'flex', alignItems: 'center', justifyContent: 'center', cursor: 'zoom-out' }}>
          <img src={lightbox.url} alt={lightbox.name} style={{ maxWidth: '92vw', maxHeight: '88vh', objectFit: 'contain', borderRadius: 8, boxShadow: '0 4px 32px rgba(0,0,0,.6)' }} onClick={(e) => e.stopPropagation()} />
          <button onClick={() => setLightbox(null)} style={{ position: 'absolute', top: 16, right: 20, background: 'rgba(255,255,255,.18)', border: 'none', color: '#fff', fontSize: 24, cursor: 'pointer', borderRadius: 6, width: 36, height: 36, display: 'flex', alignItems: 'center', justifyContent: 'center', lineHeight: 1 }}>×</button>
        </div>
      )}
      {showOwnerPets ? (
        <Modal title={`🐾 สัตว์เลี้ยงของ ${pet.owner.name}`} onClose={() => setShowOwnerPets(false)}>
          <div style={{ marginBottom: 12, color: 'var(--ink-soft)', fontSize: 13 }}>
            📞 {ownerPhones(pet.owner).map((x) => fmtPhone(x.phone) + (x.label ? ` (${x.label})` : '')).join(', ') || '-'} &nbsp;·&nbsp; สัตว์เลี้ยง {ownerPets.length} ตัว
          </div>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
            {ownerPets.map((p) => (
              <div key={p.hn} style={{ display: 'flex', alignItems: 'center', gap: 14, padding: '10px 14px', background: p.hn === pet.hn ? 'var(--navy-soft)' : 'var(--paper)', borderRadius: 'var(--radius-sm)', border: p.hn === pet.hn ? '2px solid var(--navy)' : '1.5px solid var(--line)' }}>
                <div style={{ fontSize: 34, lineHeight: 1 }}>{SPECIES_EMOJI[p.species] || '🐾'}</div>
                <div style={{ flex: 1 }}>
                  <div style={{ fontWeight: 700, fontSize: 14.5 }}>{p.name} {p.hn === pet.hn ? <span style={{ fontSize: 11, color: 'var(--navy)', fontWeight: 600 }}>(ตัวนี้)</span> : null}</div>
                  <div style={{ fontSize: 12.5, color: 'var(--ink-soft)', marginTop: 2 }}>{p.species} · {p.breed} · {p.sex} · HN {p.hn}</div>
                  <div style={{ fontSize: 12, color: 'var(--ink-faint)', marginTop: 2 }}>มา {p.visits.length} ครั้ง · ล่าสุด: {p.visits.length ? p.visits[0].date : '—'}</div>
                </div>
                {p.hn !== pet.hn ? (
                  <div style={{ fontSize: 12, color: 'var(--ink-faint)', textAlign: 'right' }}>
                    น้ำหนัก {p.weight} kg
                  </div>
                ) : null}
              </div>
            ))}
          </div>
        </Modal>
      ) : null}
    </div>
  );
}

Object.assign(window, { CaseView });
