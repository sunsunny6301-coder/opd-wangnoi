// ตรวจระบบซิงก์หลายเครื่อง: 4 เครื่องทำงานสุ่มพร้อมกัน (เซฟชนกัน เน็ตหลุด คำตอบหาย) ด้วยฟังก์ชันจริงจาก src/app.jsx บนคลาวด์ปลอม — ไม่ต่อเน็ต
// รันทุกครั้งที่แก้ mergeState/cloudSave/rebaseState:  node tests/sync-sim.js   (ต้องได้ ✓ ไม่มีอะไรหายหรือผิดเลย)
const fs=require('fs');const src=fs.readFileSync(process.argv[2]||require('path').join(__dirname,'../src/app.jsx'),'utf8').replace(/\r\n/g,'\n');
const head=src.slice(src.indexOf('function _indexBy'),src.indexOf('function loadState()'));
const warn=console.warn;console.warn=()=>{};
const D='2026-12-27';
const mk=()=>new Function('todayISO','React','supa',head+`;return {mergeState,cloudSave,_noDraft,_fmtNo,rebaseState,pullState,TAB_ID,_finUid,_uid}`)(()=>D,{},null);
const L=mk();const ROUNDS=+process.argv[3]||200,N=4;
let seedv=1;const rnd=()=>{seedv=(seedv*1103515245+12345)&0x7fffffff;return seedv/0x7fffffff};const ri=n=>Math.floor(rnd()*n);
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
// jsonb ของ Postgres เรียง key ใหม่ (สั้นก่อน แล้วตามตัวอักษร)
const jb=o=>Array.isArray(o)?o.map(jb):o&&typeof o==='object'?Object.fromEntries(Object.keys(o).filter(k=>o[k]!==undefined).sort((a,b)=>a.length-b.length||(a<b?-1:1)).map(k=>[k,jb(o[k])])):o;
const err={};const bad=(k,r,m)=>{(err[k]=err[k]||[]).push('รอบ'+r+' '+m)};
async function round(R){seedv=R*7919+1;
 const init=jb({pets:[{hn:'6900001',name:'เก่า',owner:{name:'o',phone:'1'},visits:[]}],queue:[],stock:[{id:'s1',qty:1000},{id:'s2',qty:1000}],shopStock:[{id:'h1',qty:1000}],receipts:[],receiptSeq:{2026:0},receiptVoids:{2026:[]},appointments:[{id:'a0',hn:'6900001',date:D,status:'scheduled'}],admitted:[],vets:['v'],assistants:[],services:[],chargeSets:[]});
 const C={data:init,ts:'0'};let tick=0;
 const client={from:()=>({update:(p)=>{const w={};const q={eq:(k,v)=>{w[k]=v;return q},select:async()=>{const data=JSON.parse(JSON.stringify(p.data));await sleep(ri(4));if(rnd()<.05)return{data:null,error:{message:'เน็ตหลุดก่อนเขียน'}};if(w.updated_at!==undefined&&w.updated_at!==C.ts)return{data:[],error:null};C.data=jb(data);C.ts='t'+(++tick);if(rnd()<.08)return{data:null,error:{message:'เขียนเข้าแล้วแต่คำตอบหาย'}};return{data:[{updated_at:C.ts}],error:null}}};return q},
  select:()=>({eq:()=>({maybeSingle:async()=>{const r={data:JSON.parse(JSON.stringify(C.data)),updated_at:C.ts};await sleep(ri(3));return{data:r,error:null}}})})})};
 const truth={cust:[],fin:[],closed0:[],cancel:new Set(),st:{s1:0,s2:0,h1:0},appt:[],shop:[],zero:new Set(),edited:new Set(),adm:[],dep:[],vet:{},phone:{}};
 let gid=0;
 class Dev{constructor(i){this.i=i;this.L=mk();this.base=JSON.parse(JSON.stringify(C.data));this.ts=C.ts;this.s=this.base;this.saving=false;this.gen=0;this.ctx=null;this.tries=[]}
  set(f){this.s=f(this.s)}
  async save(){if(this.saving||(this.ts&&JSON.stringify(this.s)===JSON.stringify(this.base)))return;this.saving=true;this.gen++;const mine=this.s;let r;
   // แท็บแต่ละเครื่องต้องมีชื่อของตัวเอง: ใช้ตัวแปรร่วมใน module ไม่ได้ จึงสร้างชุดฟังก์ชันแยกเครื่อง
   try{r=await this.L.cloudSave(client,this.ts,this.base,mine,{tries:this.tries})}catch(e){r={ok:false,error:e}}this.saving=false;
   if(r.landed){const l=r.landed;this.tries=[];this.ts=null;this.base=l.state;this.s=this.L.rebaseState(l.mine,this.s,l.state,l.remaps);return}
   if(!r.ok)return;this.tries=[];this.ts=r.ts;this.base=r.state;this.s=this.L.rebaseState(mine,this.s,r.state,r.remaps)}
  async poll(){if(this.saving||C.ts===this.ts)return;const g=this.gen;const f=(await client.from().select().eq().maybeSingle()).data;if(this.saving||g!==this.gen||f.updated_at===this.ts)return;const n=this.L.pullState(this.base,this.s,f.data,this.tries,this.L.TAB_ID);this.tries=[];this.base=f.data;this.ts=f.updated_at;this.s=n}
  nextQ(){return 'Q'+String(Math.max(0,...this.s.queue.map(x=>+x.q.slice(1)))+1).padStart(3,'0')}
  nextHN(){return '69'+String(Math.max(...this.s.pets.map(p=>+p.hn.slice(2)))+1).padStart(5,'0')}
  newCust(){const tag='C'+R+'_'+(++gid),hn=this.nextHN(),q=this.nextQ();truth.cust.push(tag);const uid='u'+gid;
   this.set(s=>({...s,pets:[...s.pets,{uid,hn,name:tag,owner:{name:tag,phone:tag},visits:[]}],queue:[...s.queue,{uid:uid+'q',q,hn,petName:tag,status:'exam',type:'x'}]}))}
  open(){const l=this.s.queue.filter(x=>x.status==='exam');if(!l.length)return;const x=l[ri(l.length)];if(BUSY.has(x.petName)&&rnd()<.6)return;BUSY.add(x.petName);this.ctx={uid:x.uid};this.tag=x.petName}
  finish(){if(!this.ctx)return;const tag=this.tag,x=this.s.queue.find(z=>z.uid===this.ctx.uid),hn=x&&x.hn,q=x&&x.q,p=this.s.pets.find(z=>z.hn===hn);this.ctx=null;
   if(x&&x.status!=='exam')return;   // หน้าเคสขึ้นแถบ "อีกเครื่องจบไปแล้ว" กดไม่ได้
   if(!x||x.petName!==tag||!p||p.name!==tag){bad('เปิดเคสอยู่แล้วกลายเป็นคนละตัว',R,tag);return}
   if(rnd()<.15){if(truth.fin.some(f=>f.tag===tag)||truth.closed0.includes(tag))return;truth.zero.add(tag);this.set(s=>({...s,queue:s.queue.map(z=>z.q===q?{...z,status:'done',paid:0,doneDate:D}:z)}));truth.closed0.push(tag);return}
   const amt=++gid*10,id=['s1','s2'][ri(2)],qty=1+ri(3);const pool=(this.s.receiptVoids[2026]||[]);let sq,fp=false;if(pool.length){sq=Math.min(...pool);fp=true}else sq=(this.s.receiptSeq[2026]||0)+1;const no=L._fmtNo(2026,sq);
   truth.fin.push({tag,amt});
   this.set(s=>({...s,receiptSeq:fp?s.receiptSeq:{...s.receiptSeq,2026:sq},receiptVoids:fp?{...s.receiptVoids,2026:s.receiptVoids[2026].filter(n=>n!==sq)}:s.receiptVoids,
    pets:s.pets.map(z=>z.hn===hn?{...z,visits:[{date:D,q,items:[[tag,1,amt]]},...z.visits]}:z),receipts:[...s.receipts,{uid:this.L._finUid(x),no,q,hn,petName:tag,date:D,type:'opd',total:amt,items:[[tag,qty,amt/qty,id,null]]}],stock:s.stock.map(z=>z.id===id?{...z,qty:z.qty-qty}:z),
    queue:s.queue.map(z=>z.q===q?{...z,status:'done',paid:amt,doneDate:D}:z)}))}
  cancel(){if(R%2)return;const l=this.s.receipts.filter(r=>r.type==='opd'&&!truth.cancel.has(r.petName));if(!l.length)return;const r=l[ri(l.length)];truth.cancel.add(r.petName);const sq=+r.no.split('-')[2];this.set(s=>({...s,receipts:s.receipts.filter(z=>z.no!==r.no),queue:s.queue.map(z=>z.q===r.q?{...z,paid:0}:z),receiptVoids:{2026:[...new Set([...s.receiptVoids[2026],sq])]}}))}
  misc(){const k=ri(9);
   const cut=(s,items,sg)=>({stock:s.stock.map(z=>({...z,qty:z.qty-sg*items.filter(i=>i[3]===z.id&&i[4]!=='shop').reduce((a,i)=>a+i[1],0)}))});
   if(k===4){const l=this.s.receipts.filter(r=>r.type==='opd'&&!r.admId&&!truth.cancel.has(r.petName));if(!l.length)return;const r=l[ri(l.length)],n=1+ri(4),items=[[r.petName,n,r.total/n,['s1','s2'][ri(2)],null]];truth.edited.add(r.petName);
     this.set(s=>({...s,...cut({stock:cut(s,r.items,-1).stock},items,1),receipts:s.receipts.map(z=>z.no===r.no?{...z,items}:z)}));return}
   if(k===5){if(rnd()<.35&&this.s.admitted.length<3){const id='ad'+(++gid);this.set(s=>({...s,admitted:[...s.admitted,{id,hn:'6900001',q:null,petName:id,dailyRecords:[],payments:[]}]}))}
     else if(this.s.admitted.length){const m=this.s.admitted[ri(this.s.admitted.length)],amt=(++gid)*10;truth.adm.push(amt);this.set(s=>({...s,admitted:s.admitted.map(z=>z.id===m.id?{...z,dailyRecords:[...z.dailyRecords,{rid:this.L._uid(),date:D,note:'',charges:[['a',1,amt,null,null]]}]}:z)}))}return}
   if(k===6){const l=this.s.admitted;if(!l.length)return;const m=l[ri(l.length)],amt=++gid;truth.dep.push(amt);this.set(s=>({...s,admitted:s.admitted.map(z=>z.id===m.id?{...z,payments:[...z.payments,{id:'p'+amt,amount:amt}]}:z)}));return}
   if(k===7){const l=this.s.admitted.filter(z=>z.dailyRecords.length);if(!l.length||rnd()<.5)return;const m=l[ri(l.length)],items=m.dailyRecords.flatMap(r=>r.charges),sq=(this.s.receiptSeq[2026]||0)+1;
     this.set(s=>({...s,receiptSeq:{...s.receiptSeq,2026:sq},admitted:s.admitted.filter(z=>z.id!==m.id),pets:s.pets.map(p=>p.hn===m.hn?{...p,visits:[...m.dailyRecords.map(r=>({date:D,cc:'แอดมิด',items:r.charges})),...p.visits]}:p),receipts:[...s.receipts,{uid:'adm-'+m.id+(m.late?'-late':''),admId:m.id,no:L._fmtNo(2026,sq),hn:m.hn,petName:'-',date:D,type:'opd',total:items.reduce((a,i)=>a+i[2],0),items,deposits:m.payments}]}));return}
   if(k===8){if(rnd()<.5){const v='หมอ'+(++gid);truth.vet[v]=1;this.set(s=>({...s,vets:[...s.vets,v]}))}else{const l=this.s.vets.filter(v=>v!=='v');if(l.length){const v=l[ri(l.length)];truth.vet[v]=0;this.set(s=>({...s,vets:s.vets.filter(z=>z!==v)}))}}return}if(k===0){const id='ap'+(++gid);truth.appt.push(id);this.set(s=>({...s,appointments:[...s.appointments,{id,hn:'6900001',date:'2027-01-01',status:'scheduled'}]}))}
   else if(k===1){const n=1+ri(2);const amt=++gid*10,sq=(this.s.receiptSeq[2026]||0)+1;truth.shop.push(amt);this.set(s=>({...s,receiptSeq:{...s.receiptSeq,2026:sq},receipts:[...s.receipts,{uid:'r'+amt,no:L._fmtNo(2026,sq),petName:'-',date:D,type:'shop',total:amt,items:[['x',n,amt/n,'h1','shop']]}],shopStock:s.shopStock.map(z=>({...z,qty:z.qty-n}))}))}
   else if(k===2){const l=this.s.queue.filter(x=>x.status==='exam');if(l.length){const x=l[ri(l.length)];this.set(s=>({...s,queue:s.queue.map(z=>z.q===x.q?{...z,type:'t'+gid}:z)}))}}
   else{const l=this.s.pets.filter(p=>p.name!=='เก่า'&&!truth.phone[p.name]);if(l.length){const p=l[ri(l.length)];truth.phone[p.name]='P'+(++gid);this.set(s=>({...s,pets:s.pets.map(z=>z.hn===p.hn?{...z,owner:{...z.owner,phone:truth.phone[p.name]}}:z)}))}}}
 }
 const BUSY=new Set();const dev=[];for(let i=0;i<N;i++)dev.push(new Dev(i));
 await Promise.all(dev.map(async d=>{for(let k=0;k<45;k++){const r=rnd();if(r<.16)d.newCust();else if(r<.34)d.open();else if(r<.55)d.finish();else if(r<.58)d.cancel();else if(r<.7)d.misc();else if(r<.86)d.save();else d.poll();await sleep(ri(3))}d.finish()}));
 for(let k=0;k<24;k++){for(const d of dev){while(d.saving)await sleep(1);await d.save();await d.poll()}}
 const last=C.ts;for(let k=0;k<3;k++)for(const d of dev){await d.save();await d.poll()}if(C.ts!==last){const a=C.data;const d=dev.find(z=>JSON.stringify(jb(z.s))!==JSON.stringify(a))||dev[0];bad('เขียนวน',R,Object.keys(a).filter(k=>JSON.stringify(jb(d.s[k]))!==JSON.stringify(a[k])).join())}
 const F=C.data;
 dev.forEach(d=>{if(JSON.stringify(jb(d.s))!==JSON.stringify(F))bad('หน้าจอแต่ละเครื่องไม่ตรงคลาวด์',R,'เครื่อง'+d.i)});
 truth.cust.forEach(t=>{const p=F.pets.filter(x=>x.name===t),q=F.queue.filter(x=>x.petName===t);if(p.length!==1)bad('ลูกค้าใหม่หาย/ซ้ำ',R,t+' ×'+p.length);if(q.length!==1)bad('คิวหาย/ซ้ำ',R,t+' ×'+q.length);if(p.length&&q.length&&p[0].hn!==q[0].hn)bad('คิวชี้ผิดตัว',R,t)});
 const byTag={};truth.fin.forEach(f=>(byTag[f.tag]=byTag[f.tag]||[]).push(f.amt));
 Object.entries(byTag).forEach(([tag,amts])=>{const c=truth.cancel.has(tag),r=F.receipts.filter(x=>x.petName===tag),z=truth.zero.has(tag);if(!c&&r.length!==1)bad(amts.length>1?'จบซ้ำสองเครื่องแล้วใบไม่เท่ากับ 1':'ใบเสร็จหาย/ซ้ำ',R,tag+' ×'+r.length);if(r[0]&&!amts.includes(r[0].total))bad('ยอดใบเพี้ยน',R,tag);
  const q=F.queue.find(x=>x.petName===tag);if(q&&q.status!=='done')bad('กดจบแล้วเด้งกลับ',R,tag+':'+q.status);const p=F.pets.find(x=>x.name===tag);if(!p||p.visits.length!==1&&!z)bad('ประวัติหาย/ซ้ำ/ปน',R,tag+' '+(p&&p.visits.length));
  if(r[0]&&p&&(r[0].hn!==p.hn||(q&&r[0].q!==q.q)))bad('ใบเสร็จชี้ผิดตัว',R,tag);if(r[0]&&!c&&!z&&q&&q.paid!==r[0].total)bad('ยอดการ์ดไม่ตรงใบ',R,tag+' '+q.paid+'/'+r[0].total);if(r[0]&&Math.abs(r[0].items.reduce((s,i)=>s+i[1]*i[2],0)-r[0].total)>.01)bad('ยอดไม่ตรงรายการ',R,tag)});
 {const billed={};F.receipts.filter(r=>r.admId).forEach(r=>r.items.forEach(i=>billed[i[2]]=(billed[i[2]]||0)+1));F.admitted.forEach(a=>a.dailyRecords.forEach(r=>r.charges.forEach(i=>billed[i[2]]=(billed[i[2]]||0)+1)));truth.adm.forEach(x=>{if(billed[x]!==1)bad('ค่าแอดมิดหาย/คิดซ้ำ',R,x+' ×'+(billed[x]||0))});
  const dep={};[...F.receipts.flatMap(r=>r.deposits||[]),...F.admitted.flatMap(a=>a.payments)].forEach(p=>dep[p.amount]=(dep[p.amount]||0)+1);truth.dep.forEach(x=>{if(dep[x]!==1)bad('มัดจำหาย/ซ้ำ',R,x+' ×'+(dep[x]||0))})}
 Object.entries(truth.vet).forEach(([v,on])=>{if(F.vets.includes(v)!==!!on)bad(on?'ชื่อหมอหาย':'ลบชื่อหมอแล้วกลับมา',R,v)});
 truth.shop.forEach(a=>{const n=F.receipts.filter(r=>r.total===a).length;if(n!==1)bad('บิลหน้าร้านหาย/ซ้ำ',R,a+' ×'+n)});
 truth.closed0.filter(t=>!byTag[t]).forEach(t=>{const q=F.queue.find(x=>x.petName===t);if(q&&q.status!=='done')bad('ปิดเคสฟรีเด้งกลับ',R,t)});
 F.receipts.forEach(r=>r.items.forEach(i=>{if(i[3])truth.st[i[3]]+=i[1]}));
 if(R%2)for(const k of ['s1','s2','h1']){const z=[...F.stock,...F.shopStock].find(x=>x.id===k);if(1000-z.qty!==truth.st[k])bad('สต็อกเพี้ยน',R,k+' ควรลด '+truth.st[k]+' ลดจริง '+(1000-z.qty))}
 truth.appt.forEach(a=>{if(!F.appointments.some(x=>x.id===a))bad('นัดหาย',R,a)});Object.entries(truth.phone).forEach(([t,v])=>{const p=F.pets.find(x=>x.name===t);if(p&&p.owner.phone!==v)bad('แก้เบอร์แล้วหาย',R,t)});
 for(const [l,a] of [['เลขใบเสร็จซ้ำ',F.receipts.map(r=>r.no)],['HN ซ้ำ',F.pets.map(p=>p.hn)],['คิวซ้ำ',F.queue.map(q=>q.q)]])if(new Set(a).size!==a.length)bad(l,R,'');
 const act=new Set(F.receipts.map(r=>+r.no.split('-')[2])),v=new Set(F.receiptVoids[2026]||[]);for(let i=1;i<=F.receiptSeq[2026];i++)if(!act.has(i)&&!v.has(i))bad('เลขใบเสร็จขาดช่วงถาวร',R,''+i);
 return [truth.cust.length,truth.fin.length];
}
(async()=>{const t=Date.now();let c=0,f=0;let b=0;await Promise.all(Array.from({length:20},async()=>{while(b<ROUNDS&&Date.now()-t<45000){const r=await round(++b);c+=r[0];f+=r[1]}}));console.log('รอบ',b,'เซฟนิ่ง (รอบสุดท้ายไม่มีใครเขียนวน):',!err['เขียนวน']);
 console.log('ลูกค้าใหม่',c,'จบเคส',f,'เวลา',Math.round((Date.now()-t)/1000)+'s');if(!Object.keys(err).length)console.log('✓ ไม่มีอะไรหายหรือผิดเลย');Object.entries(err).forEach(([k,v])=>console.log('✗',k,v.length,'ครั้ง  เช่น',v.slice(0,3).join(' ; ')))})();
