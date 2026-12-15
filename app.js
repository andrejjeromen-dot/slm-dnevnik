'use strict';
const TYPES=['Print','Maintenance','Service','Material change'];
const STOCK={Plates:'Base plates',Powder:'Powder',Argon:'Argon'};
const isStock=t=>t in STOCK;
const PLATE_STATES=['Ready','Printed','Cut off','Heat treated','Resurfacing','Terminated'];
const PLATE_MATS=['Aluminum','Titan','Stainless steel'];
const POWDER_KINDS=['Nakup','Inventura','Polnjenje rePluga','Druga sprememba'];
const KIND_L={'Nakup':'Purchase','Inventura':'Inventory','Polnjenje rePluga':'rePLUG refill','Druga sprememba':'Other change'};
const ARGON_L={'Naročilo':'Order','Dostava':'Delivery'};
const MATERIALS=['1.4404 (AISI 316L stainless steel)','1.2709 (M300 tool steel)','3.2381 (AlSi10Mg)','3.7165 (Ti6Al4V)'];
const PLATES=[['A',4],['T',4],['S',10]].flatMap(([p,n])=>Array.from({length:n},(_,i)=>p+String(i+1).padStart(2,'0')));
const CHECKS=[['k1','Chamber vacuumed'],['k2','Recoater lip changed'],['k3','Lip height checked'],['k4','Laser window cleaned'],['k5','Baseplate fixed'],['k6','Extraction hose fixed']];
const ACT=[['a','Preparation'],['b','Print start'],['e','Print end'],['z','Cleaning end']];
const ACT_MC=[['b','Start'],['e','End']];
const PARAMS=[['d','Date','date','abez'],['t','Time','time','abez'],['L','p Ar left [bar]','num','abez'],['R','p Ar right [bar]','num','abez'],
  ['m','Plate mass [g]','num','az'],['lv','Powder level [%]','num','abez'],['gp','Gas pump [%]','num','be']];
const WASTE=[['s','Sieve'],['c','Cyclone']];
const START_NUM=83, KEY='slm-log-v1', VER='v15';

const $=s=>document.querySelector(s);
const pad=n=>String(n).padStart(2,'0');
const today=()=>{const d=new Date();return `${d.getFullYear()}-${pad(d.getMonth()+1)}-${pad(d.getDate())}`;};
const nowT=()=>{const d=new Date();return `${pad(d.getHours())}:${pad(d.getMinutes())}`;};
const esc=s=>String(s??'').replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
const num=s=>{if(s===''||s==null)return null;const x=Number(String(s).replace(',','.').trim());return Number.isFinite(x)?x:null;};

let store={records:[],current:null,cur:{}}, rec;
try{store=JSON.parse(localStorage.getItem(KEY))||store;}catch(e){}
if(!store.cur)store.cur={};
function slotRec(t){const r=store.records.find(x=>x.id===store.cur[t]);return r&&r.v.type===t?r:null;}
function hasData(r){if(!r||r.shared)return false;const skip=/^(type|oper|entry|num|akind|date)$/;
  return Object.entries(r.v).some(([k,x])=>!skip.test(k)&&x!==''&&x!=null&&x!==false)||(r.plates||[]).some(p=>(p.ids||[]).length||p.state||p.note)||(r.powder||[]).length>0;}
(function migrate(){const c=store.records.find(r=>r.id===store.current);
  if(c&&!store.cur[c.v.type])store.cur[c.v.type]=c.id;
  if(c&&c.v.type!=='Plates'&&!c.shared&&(c.plates||[]).length&&!store.cur.Plates){
    const n={id:Date.now().toString(36)+'mg',created:c.created,shared:null,v:{type:'Plates',oper:c.v.oper||'',entry:c.created},powder:[],plates:c.plates};
    c.plates=[];store.records.push(n);store.cur.Plates=n.id;}
})();

function persist(){
  try{localStorage.setItem(KEY,JSON.stringify(store));$('#saved').textContent=VER+' · saved '+nowT();}
  catch(e){$('#saved').textContent='NOT SAVED';}
}
function nextNum(){return Math.max(START_NUM-1,...store.records.filter(r=>r.v.type==='Print').map(r=>num(r.v.num)||0))+1;}
function lastValue(k){for(let i=store.records.length-1;i>=0;i--){const x=store.records[i].v[k];if(x)return x;}return '';}
function newRecord(type='Print'){
  const r={id:Date.now().toString(36)+Math.random().toString(36).slice(2,6),created:today(),shared:null,v:{type,oper:lastValue('oper'),entry:today()},powder:[],plates:[]};
  if(type==='Argon')r.v.akind='Naročilo';
  if(type==='Print') r.v.num=String(nextNum());
  return r;
}
function open(r){rec=r;r.plates=r.plates||[];r.plates.forEach(p=>{if(!p.ids)p.ids=p.id?[p.id]:[];});r.powder=r.powder||[];store.current=r.id;store.cur[r.v.type]=r.id;if(!store.records.includes(r))store.records.push(r);persist();render();window.scrollTo(0,0);}

// izračuni
function hours(v){
  if(!(v.bd&&v.bt&&v.ed&&v.et))return null;
  const h=(Date.parse(`${v.ed}T${v.et}Z`)-Date.parse(`${v.bd}T${v.bt}Z`))/3.6e6;
  return Math.round(h*100)/100;
}
const diff=(a,b)=>{const x=num(a),y=num(b);return x==null||y==null?null:Math.round((x-y)*100)/100;};
function waste(v){const s=diff(v.sg,v.st),c=diff(v.cg,v.ct);return {sn:s,cn:c,wn:s==null&&c==null?null:Math.round(((s||0)+(c||0))*100)/100};}
const show=x=>x==null?'–':String(x);

// obrazec
function field(k,label,o={}){
  const val=esc(rec.v[k]);
  let c;
  if(o.options) c=`<select data-k="${k}"><option value=""></option>${o.options.map(x=>`<option ${rec.v[k]===x?'selected':''}>${esc(x)}</option>`).join('')}</select>`;
  else if(o.area) c=`<textarea data-k="${k}">${val}</textarea>`;
  else c=`<input data-k="${k}" type="${o.type||'text'}" value="${val}" ${o.num?'inputmode="decimal"':''} ${o.list?`list="${o.list}"`:''} ${o.ph?`placeholder="${o.ph}"`:''}>`;
  return `<label class="${o.wide?'wide':''}">${label}${c}</label>`;
}
const datalist=(id,k)=>`<datalist id="${id}">${[...new Set(store.records.map(r=>r.v[k]).filter(Boolean))].map(x=>`<option value="${esc(x)}">`).join('')}</datalist>`;
function actTable(acts){
  let h='<div class="scroll"><table><tr><th>Parameter</th>'+acts.map(([p,n])=>`<th>${n}<br><button type="button" data-now="${p}">Now</button></th>`).join('')+'</tr>';
  for(const [s,label,type,where] of PARAMS){
    const used=acts.map(([p])=>where.includes(p)&&!(rec.v.type==='Material change'&&(s==='m'||s==='gp')));
    if(!used.some(Boolean))continue;
    h+=`<tr><th>${label}</th>`+acts.map(([p],i)=>used[i]?`<td><input data-k="${p+s}" type="${type==='num'?'text':type}" ${type==='num'?'inputmode="decimal"':''} value="${esc(rec.v[p+s])}"></td>`:'<td class="na"></td>').join('')+'</tr>';
  }
  return h+'</table></div>';
}
function wasteBlock(){
  return `<section><h2>Waste (Cleaning end)</h2><div class="grid">`+WASTE.map(([p,n])=>
    field(p+'g',n+' gross [g]',{num:1})+field(p+'t',n+' tare [g]',{num:1})+`<label>${n} net [g]<output id="${p}n"></output></label>`).join('')+
    `<label>Total waste [g]<output id="wn"></output></label></div></section>`;
}
function arAuto(v){
  const [a,b,c,d]=[v.aL,v.aR,v.zL,v.zR].map(num);
  return [a,b,c,d].some(x=>x==null)?null:Math.round(((a-c)+(b-d))*10)/10;
}
function costBlock(){
  return `<section><h2>Cost data</h2><div class="grid">`+
    field('c_share','Share of print [%]',{num:1,ph:'empty = 100'})+field('c_mc','Material change [h]',{num:1})+field('c_parts','Part preparation [h]',{num:1})+
    field('c_prep','Printer preparation [h]',{num:1})+field('c_clean','Cleaning after print [h]',{num:1})+field('c_saw','Saw cuts [no.]',{num:1})+
    field('c_supp','Support removal, grinding [h]',{num:1})+field('c_ar','Ar consumption, manual [bar]',{num:1,ph:'empty = automatic'})+
    `<label>Ar consumption [bar]<output id="arc"></output></label><label>Non-recycled powder [kg]<output id="wkg"></output></label></div>
    <p>Hours of work are entered by hand. Printer hours come from Print start and Print end. Ar is calculated from the pressures at Preparation and Cleaning end (left + right drop). If you changed cylinders during the job, enter the consumption manually. Prices are in the Cenik sheet of the job diary.</p></section>`;
}
const POWDER=[['bottles0','Bottles BEFORE [kg]'],['replug0','rePLUG BEFORE [%]'],['bottles','Bottles AFTER [kg]'],['replug','rePLUG AFTER [%]']];
function powderBlock(){
  return `<section><h2>Powder stock before and after the change</h2>${rec.powder.map((p,i)=>`<div class="grid" style="margin-bottom:12px">
    <label>Material<select data-p="${i}.mat"><option value=""></option>${[...MATERIALS,'Cu'].map(m=>`<option ${p.mat===m?'selected':''}>${m}</option>`).join('')}</select></label>
    ${POWDER.map(([k,n])=>`<label>${n}<input data-p="${i}.${k}" inputmode="decimal" value="${esc(p[k])}"></label>`).join('')}
    <label class="wide">Description<input data-p="${i}.note" value="${esc(p.note)}"></label>
    <label><button type="button" data-delp="${i}">Remove</button></label></div>`).join('')}
    <button type="button" id="addP">Add material</button></section>`;
}
const plateIds=()=>[...new Set([...PLATES,...store.records.flatMap(r=>(r.plates||[]).flatMap(p=>p.ids||[p.id])).filter(Boolean)])];
function plateBlock(){
  const all=plateIds();
  return `<datalist id="lpl">${all.map(x=>`<option value="${x}">`).join('')}</datalist><section><h2>Base plate changes</h2>${rec.plates.map((p,i)=>{
    const ids=[...new Set([...all,...p.ids])];
    return `<div class="grid" style="margin-bottom:12px">
    <div class="wide"><span class="lbl">Plates in this change (tap to select, several allowed)</span><div class="chips">${ids.map(x=>`<button type="button" data-chip="${i}|${x}" class="${p.ids.includes(x)?'on':''}">${esc(x)}</button>`).join('')}</div></div>
    <label>Other / new plate ID<input data-newid="${i}" list="lpl" placeholder="e.g. S11"></label>
    <label><button type="button" data-addid="${i}">Add ID</button></label>
    <label>Date<input type="date" data-a="plates.${i}.date" value="${esc(p.date)}"></label>
    <label>State<select data-a="plates.${i}.state"><option value=""></option>${PLATE_STATES.map(x=>`<option ${p.state===x?'selected':''}>${x}</option>`).join('')}</select></label>
    <label>Thickness [mm]<input data-a="plates.${i}.thick" inputmode="decimal" value="${esc(p.thick)}"></label>
    <label class="wide">Note<input data-a="plates.${i}.note" value="${esc(p.note)}"></label>
    <label class="checks"><span><input type="checkbox" data-ac="plates.${i}.isNew" ${p.isNew?'checked':''}> New plate (ID not yet in the plate list; one ID only)</span></label>
    ${p.isNew?`<label>Material<select data-a="plates.${i}.mat"><option value=""></option>${PLATE_MATS.map(x=>`<option ${p.mat===x?'selected':''}>${x}</option>`).join('')}</select></label>
      <label>DMG MORI Nr.<input data-a="plates.${i}.nr" value="${esc(p.nr)}"></label><label>DMG MORI Type<input data-a="plates.${i}.ptype" value="${esc(p.ptype)}"></label>
      <label>Description<input data-a="plates.${i}.pdesc" value="${esc(p.pdesc)}"></label>
      <label>Heat treated<select data-a="plates.${i}.ht"><option></option><option ${p.ht==='YES'?'selected':''}>YES</option><option ${p.ht==='NO'?'selected':''}>NO</option></select></label>`:''}
    <label><button type="button" data-delpl="${i}">Remove</button></label></div>`;}).join('')}
    <button type="button" id="addPl">Add plate change</button></section>`;
}
function powderStockBlock(){
  return `<section><h2>Powder</h2>${rec.powder.map((p,i)=>`<div class="grid" style="margin-bottom:12px">
    <label>Material<select data-p="${i}.mat"><option value=""></option>${[...MATERIALS,'Cu'].map(m=>`<option ${p.mat===m?'selected':''}>${m}</option>`).join('')}</select></label>
    <label>Type<select data-p="${i}.kind"><option value=""></option>${POWDER_KINDS.map(m=>`<option value="${m}" ${p.kind===m?'selected':''}>${KIND_L[m]}</option>`).join('')}</select></label>
    ${POWDER.map(([k,n])=>`<label>${n}<input data-p="${i}.${k}" inputmode="decimal" value="${esc(p[k])}"></label>`).join('')}
    <label class="wide">Description<input data-p="${i}.note" value="${esc(p.note)}"></label>
    <label><button type="button" data-delp="${i}">Remove</button></label></div>`).join('')}
    <button type="button" id="addP">Add material</button></section>`;
}
function argonBlock(){
  const v=rec.v,o=v.akind==='Naročilo';
  return `<section><h2>Argon</h2><div class="types" style="margin-bottom:10px">${['Naročilo','Dostava'].map(x=>`<button type="button" data-akind="${x}" class="${v.akind===x?'on':''}">${ARGON_L[x]}</button>`).join('')}</div><div class="grid">
    ${field('aod','Order date',{type:'date'})}
    ${o?field('atype','Type',{ph:'Ar 4.6 T50 200B'})+field('aslm','Cylinders for SLM',{num:1})+field('aded','Cylinders for DED',{num:1})
       :field('adel','Delivery date',{type:'date'})+field('aprice','Amount incl. VAT',{num:1})}
    </div>${o?'':'<p>A delivery is added to the order with the same order date. If the quantity differs from the order, write it in the remarks.</p>'}</section>`;
}
function stockForm(t){
  let h='<section><h2>General</h2><div class="grid">'+field('entry','Entry date',{type:'date'})+field('oper','Operator',{list:'lo'})+'</div>'+datalist('lo','oper')+'</section>';
  h+=t==='Plates'?plateBlock():t==='Powder'?powderStockBlock():argonBlock();
  return h+'<section><h2>Remarks</h2>'+field('rem','Remarks',{area:1,wide:1})+'</section>';
}
const stateBanner=()=>rec.shared
  ?`<div class="state st-done">✓ SHARED (version ${rec.rev||1}) on ${esc(rec.shared)} – locked. <button type="button" id="btnUnlock">Unlock to edit</button> or press New entry for another one.</div>`
  :rec.rev?`<div class="state st-edit">✎ EDITING – already shared as version ${rec.rev}. Share again to replace the files (same names) and update the diary row. Plates, powder and argon tables are not updated automatically.</div>`
  :`<div class="state st-open">● OPEN – not shared yet. Sharing sends only the ${esc(STOCK[rec.v.type]||rec.v.type)} data of this entry.</div>`;
function decorate(){
  const t=rec.v.type,n=STOCK[t]||t;
  $('#btnShare').textContent=(rec.shared?'Share again: ':rec.rev?'Share update: ':'Finish and share: ')+n;
  $('#btnDl').textContent='Download files: '+n;
  if(rec.shared)document.querySelectorAll('#main input,#main select,#main textarea,#main button:not(#btnUnlock)').forEach(e=>e.disabled=true);
}
function render(){renderInner();decorate();}
function renderInner(){
  const v=rec.v, t=v.type;
  let h=stateBanner()+`<section><div class="types">${TYPES.map(x=>`<button type="button" data-type="${x}" class="${x===t?'on':''}">${x}${x!==t&&hasData(slotRec(x))?' <b class="dot">●</b>':''}</button>`).join('')}<span style="width:16px"></span>${Object.entries(STOCK).map(([k,n])=>`<button type="button" data-type="${k}" class="${k===t?'on':''}">${n}${k!==t&&hasData(slotRec(k))?' <b class="dot">●</b>':''}</button>`).join('')}</div></section>`;
  if(isStock(t)){h+=stockForm(t);$('#main').innerHTML=h;refresh();return;}
  h+='<section><h2>General</h2><div class="grid">';
  if(t==='Print') h+=field('num','Print no.',{num:1})+field('title','Title')+field('cust','Customer',{list:'lc'})+field('oper','Operator',{list:'lo'})+field('entry','Entry date',{type:'date'})+field('desc','Description',{wide:1});
  else if(t==='Material change') h+=field('entry','Date',{type:'date'})+field('oper','Operator',{list:'lo'})+field('matFrom','Material before',{options:MATERIALS})+field('mat','Material after',{options:MATERIALS});
  else h+=field('entry','Date',{type:'date'})+field('oper','Operator',{list:'lo'})+field('title','Title')+field('desc','Description',{wide:1});
  h+='</div>'+datalist('lc','cust')+datalist('lo','oper')+'</section>';
  if(t==='Print'){
    h+='<section><h2>Job</h2><div class="row"><div class="grid grow">'+field('mat','Material',{options:MATERIALS})+field('lh','Layer thickness [µm]',{num:1})+field('hmax','Max. height [mm]',{num:1})+field('np','No. of parts',{num:1})+
      field('vp','V parts [cm3]',{num:1})+field('vs','V supports [cm3]',{num:1})+field('tpred','t planned [hh:mm]',{ph:'hh:mm'})+`<label>t actual [h]<output id="th"></output></label>`+field('bp','Base plate code',{options:PLATES})+field('ep','Starting elevator position [mm]',{num:1})+
      `</div><label>Coolant water level<canvas id="gauge" width="260" height="460"></canvas></label></div></section>`;
    h+='<section><h2>Checks</h2><div class="checks">'+CHECKS.map(([k,n])=>`<label><input type="checkbox" data-c="${k}" ${v[k]?'checked':''}>${n}</label>`).join('')+'</div></section>';
    h+='<section><h2>Activities</h2>'+actTable(ACT)+'</section>'+statusBlock()+wasteBlock()+costBlock();
  }
  if(t==='Material change') h+='<section><h2>Status</h2>'+actTable(ACT_MC)+'</section>'+wasteBlock()+powderBlock();
  h+='<section><h2>Remarks</h2>'+field('rem','Remarks',{area:1,wide:1})+'</section>';
  $('#main').innerHTML=h;
  refresh();
  if($('#gauge')) setupGauge();
}
const OPTIONAL=['rem','c_ar','c_share'];
function markEmpty(){
  const on=rec.v.type==='Print',q=s=>document.querySelectorAll(s);
  q('#main [data-k]').forEach(e=>e.classList.toggle('empty',on&&!OPTIONAL.includes(e.dataset.k)&&!String(e.value||'').trim()));
  q('#main [data-c]').forEach(e=>e.closest('label').classList.toggle('empty',on&&!e.checked));
  const g=$('#gauge');if(g)g.classList.toggle('empty',on&&(rec.v.water==null||rec.v.water===''));
  const b=$('#stbox');if(b)b.classList.toggle('empty',on&&!rec.v.status);
}
function refresh(){
  if(isStock(rec.v.type))return;
  markEmpty();
  if($('#th')) $('#th').textContent=show(hours(rec.v));
  if($('#wn')) for(const [k,x] of Object.entries(waste(rec.v))) $('#'+k).textContent=show(x);
  if($('#arc')){const v=rec.v,m=num(v.c_ar),a=arAuto(v),w=waste(v).wn;
    $('#arc').textContent=m!=null?m+' (manual)':a==null?'–':a<0?a+' (pressure rose: enter manually)':String(a);
    $('#wkg').textContent=w==null?'–':String(Math.round(w)/1000);}
}
function drawGauge(ctx,x,y,w,h,level){
  ctx.strokeStyle='#000';ctx.fillStyle='#000';ctx.lineWidth=2;ctx.textAlign='center';
  ctx.font=`${Math.round(w*.18)}px sans-serif`;
  ctx.fillText('MAX',x+w/2,y+w*.18);ctx.fillText('MIN',x+w/2,y+h-4);
  const top=y+w*.3, bot=y+h-w*.3;
  ctx.strokeRect(x+w*.3,top,w*.4,bot-top);
  if(level!=null&&level!==''){const ly=bot-(bot-top)*level/100;ctx.fillStyle='#cfe6ff';ctx.fillRect(x+w*.3+2,ly,w*.4-4,bot-ly-2);
    ctx.strokeStyle='#c00';ctx.lineWidth=5;ctx.beginPath();ctx.moveTo(x+w*.15,ly);ctx.lineTo(x+w*.85,ly);ctx.stroke();}
}
function setupGauge(){
  const c=$('#gauge'),ctx=c.getContext('2d');
  const draw=()=>{ctx.clearRect(0,0,c.width,c.height);drawGauge(ctx,0,0,c.width,c.height,rec.v.water);};
  const set=e=>{if(rec.shared)return;const r=c.getBoundingClientRect(),y=(e.clientY-r.top)*c.height/r.height,top=c.width*.3,bot=c.height-c.width*.3;
    rec.v.water=Math.round(Math.min(100,Math.max(0,(bot-y)/(bot-top)*100)));persist();draw();markEmpty();};
  c.onpointerdown=e=>{c.setPointerCapture(e.pointerId);set(e);};
  c.onpointermove=e=>{if(e.buttons)set(e);};
  draw();
}

// PDF
function drawPage(r){
  const v=r.v,t=v.type,c=document.createElement('canvas');c.width=1240;c.height=1754;
  const g=c.getContext('2d');g.fillStyle='#fff';g.fillRect(0,0,c.width,c.height);
  const M=60,W=c.width-2*M;let y=50;
  const text=(s,x,yy,o={})=>{g.fillStyle=o.color||'#000';g.textAlign=o.align||'left';let size=o.size||22;
    const set=()=>g.font=`${o.bold?'bold ':''}${size}px sans-serif`;set();
    s=String(s??'');while(o.max&&g.measureText(s).width>o.max&&size>12){size--;set();}
    g.fillText(s,x,yy,o.max);};
  const box=(x,yy,w,h)=>{g.strokeStyle='#000';g.lineWidth=1.5;g.strokeRect(x,yy,w,h);};
  const cell=(label,val,x,yy,w,h=74)=>{box(x,yy,w,h);text(label,x+8,yy+22,{size:17,max:w-16});text(val,x+8,yy+h-18,{size:28,bold:true,max:w-16});};
  const stCell=(x,yy,w)=>{box(x,yy,w,74);text('Job end status',x+8,yy+22,{size:17,max:w-16});text(v.status||'',x+8,yy+56,{size:28,bold:true,max:w-16,color:v.status==='Failed'?'#c00000':'#0a7a3d'});};
  const dmy=s=>s?s.split('-').reverse().join('.'):'';
  text('SLM – '+t,M,y,{size:34,bold:true});text('DMG MORI Lasertec 30 SLM',M+W,y,{align:'right'});y+=20;
  const four=(arr,width=W)=>{arr.forEach(([l,val],i)=>cell(l,val,M+(i%4)*width/4,y+Math.floor(i/4)*74,width/4));y+=Math.ceil(arr.length/4)*74;};
  if(t==='Print'){
    cell('Print no.',v.num,M,y,160);cell('Title',v.title,M+160,y,W-160-260);stCell(M+W-260,y,260);y+=74;
    four([['Customer',v.cust],['Operator',v.oper],['Print start date',dmy(v.bd)],['Entry date',dmy(v.entry)]]);
  } else if(t==='Material change'){four([['Date',dmy(v.entry)],['Operator',v.oper],['Material before',v.matFrom],['Material after',v.mat]]);}
  else {cell('Title',v.title,M,y,W);y+=74;cell('Date',dmy(v.entry),M,y,W/2);cell('Operator',v.oper,M+W/2,y,W/2);y+=74;}
  if(t!=='Material change'&&v.desc){cell('Description',v.desc,M,y,W);y+=74;}
  if(t==='Print'){
    const top=y, jw=W-170;
    four([['Material',v.mat],['Layer thickness [µm]',v.lh],['Max. height [mm]',v.hmax],['No. of parts',v.np],
      ['V parts [cm3]',v.vp],['V supports [cm3]',v.vs],['t planned [hh:mm]',v.tpred],['t actual [h]',hours(v)??'']],jw);
    cell('Base plate code',v.bp,M,y,jw/2);cell('Starting elevator position [mm]',v.ep,M+jw/2,y,jw/2);y+=74;
    box(M+jw,top,170,y-top);text('Coolant water',M+jw+85,top+24,{align:'center',size:18});drawGauge(g,M+jw+35,top+36,100,y-top-46,v.water);
    y+=14;
    CHECKS.forEach(([k,n],i)=>{const x=M+(i%3)*W/3,yy=y+Math.floor(i/3)*40;box(x+4,yy+6,24,24);if(v[k])text('✓',x+7,yy+27,{size:26,bold:true});text(n,x+40,yy+27);});
    y+=90;
  }
  if(t==='Print'||t==='Material change'){
    y+=14;const acts=t==='Print'?ACT:ACT_MC,lw=260,cw=(W-lw)/acts.length;
    box(M,y,lw,48);acts.forEach(([p,n],i)=>{box(M+lw+i*cw,y,cw,48);text(n,M+lw+i*cw+cw/2,y+32,{align:'center',bold:true});});y+=48;
    for(const [s,label,type,where] of PARAMS){
      const used=p=>where.includes(p)&&!(t==='Material change'&&(s==='m'||s==='gp'));
      if(!acts.some(([p])=>used(p)))continue;
      box(M,y,lw,50);text(label,M+8,y+33,{bold:true});
      acts.forEach(([p],i)=>{const x=M+lw+i*cw;if(!used(p)){g.fillStyle='#e4e4e4';g.fillRect(x,y,cw,50);}box(x,y,cw,50);
        if(used(p))text(type==='date'?dmy(v[p+s]):v[p+s],x+cw/2,y+34,{align:'center',size:24,max:cw-10});});
      y+=50;
    }
    y+=14;const w=waste(v);
    WASTE.forEach(([p,n])=>{cell(n+' gross [g]',v[p+'g'],M,y,W/4);cell(n+' tare [g]',v[p+'t'],M+W/4,y,W/4);cell(n+' net [g]',w[p+'n']??'',M+W/2,y,W/4);
      if(p==='c')cell('Total waste [g]',w.wn??'',M+3*W/4,y,W/4);y+=74;});
  }
  if(t==='Material change'&&r.powder.length){y+=14;text('Powder stock before and after the change',M,y+20,{bold:true});y+=30;
    r.powder.forEach(p=>{cell('Material',p.mat,M,y,W*.32);POWDER.forEach(([k,n],i)=>cell(n,p[k],M+W*.32+i*W*.17,y,W*.17));y+=74;
      if(p.note){cell('Description',p.note,M,y,W);y+=74;}});}
  y+=14;const h=Math.max(150,c.height-50-y);box(M,y,W,h);text('Remarks',M+8,y+28,{bold:true});
  g.font='22px sans-serif';let ly=y+60;
  for(const para of String(v.rem||'').split('\n')){let line='';
    for(const word of para.split(' ')){const test=line?line+' '+word:word;
      if(g.measureText(test).width>W-24&&line){if(ly<y+h-8)text(line,M+12,ly,{max:W-24});ly+=30;line=word;}else line=test;}
    if(ly<y+h-8)text(line,M+12,ly,{max:W-24});ly+=30;}
  c.truncated=ly-30>y+h-8;
  return c;
}

// izvoz
function title(r){if(isStock(r.v.type))return STOCK[r.v.type];return r.v.type==='Material change'?`menjava ${short(r.v.matFrom)} -> ${short(r.v.mat)}`:(r.v.title||'').trim();}
function short(m){const x=/\(([^)]*)\)/.exec(m||'');return x?x[1].replace(' stainless steel','').replace(' tool steel',''):'?';}
function baseName(r){if(r.fname&&r.fnameT===r.v.type)return r.fname;if(isStock(r.v.type))return `${r.created}_${r.v.type}_${r.id.slice(-4)}`;return `${r.v.type==='Print'&&r.v.bd?r.v.bd:r.created}_${r.v.type==='Print'&&r.v.num?r.v.num+'_':''}${title(r).replace(/^menjava /,'material change ').replace(/->/g,'-').replace(/[\\/:*?"<>|#%]+/g,' ').replace(/\s+/g,' ').trim()||'untitled'}`;}
const STATUS=['Successful','Failed'];
function statusBlock(){return `<section><h2>Job end status</h2><div class="types" id="stbox">${STATUS.map(x=>`<button type="button" data-status="${x}" class="stbtn ${x==='Failed'?'bad':'ok'} ${rec.v.status===x?'on':''}">${x}</button>`).join('')}</div></section>`;}
const COMMON='type|oper|entry|rem|title|desc';
const KEYS={
  Print:COMMON+'|num|cust|mat|lh|hmax|np|vp|vs|tpred|bp|ep|water|k[1-6]|[abez](d|t|L|R|m|lv|gp)|[sc][gt]|c_(share|mc|parts|prep|clean|saw|supp|ar)|status',
  'Material change':COMMON+'|mat|matFrom|[be](d|t|L|R|lv)|[sc][gt]',
  Maintenance:COMMON,Service:COMMON,Plates:COMMON,Powder:COMMON,
  Argon:COMMON+'|akind|aod|atype|aslm|aded|adel|aprice'};
// samo vrednosti, ki sodijo k trenutni vrsti vnosa; ostalo ostane v vnosu, a se ne pošlje
function vals(r){const re=new RegExp('^('+KEYS[r.v.type]+')$');return Object.fromEntries(Object.entries(r.v).filter(([k])=>re.test(k)));}
function payload(r,rev,name){
  const t=r.v.type,v={...vals(r),title:title(r)};
  if(t==='Print'){v.date=v.bd||'';}
  else v.date=v.entry||'';
  delete v.matFrom;
  if(t==='Print'||t==='Material change'){const w=waste(v);v.sn=w.sn;v.cn=w.cn;}
  const plates=t==='Plates'?r.plates.flatMap(p=>p.ids.map(id=>{const {ids,...q}=p;return {...q,id,isNew:!!p.isNew&&p.ids.length===1};})):[];
  return {format:'slm-log-1',rev:rev||(r.rev||0)+1,id:r.id,created:r.created,pdf:isStock(t)?null:(name||baseName(r))+'.pdf',values:v,powder:(t==='Material change'||t==='Powder')?r.powder:[],plates};
}
function missing(r){
  const v=r.v,m=[];
  if(v.type==='Plates'){if(!r.plates.length)m.push('No plate changes');
    r.plates.forEach((p,i)=>{const n=p.ids.join(', ')||('change '+(i+1));if(!p.ids.length)m.push(`change ${i+1}: no plate selected`);
      if(!p.state&&!p.thick&&!p.note)m.push(`${n}: state`);if(!p.date)m.push(`${n}: date`);
      if(p.isNew&&p.ids.length!==1)m.push(`${n}: a new plate needs exactly one ID`);
      if(p.isNew&&!p.mat)m.push(`${n}: material`);if(p.thick&&num(p.thick)==null)m.push('invalid thickness: '+p.thick);});return m;}
  if(v.type==='Powder'){if(!r.powder.length)m.push('No material');r.powder.forEach(p=>{if(!p.mat)m.push('material');if(!p.kind)m.push('entry type ('+(p.mat||'?')+')');POWDER.forEach(([k])=>{if(p[k]&&num(p[k])==null)m.push('invalid number: '+p[k]);});});return m;}
  if(v.type==='Argon'){if(!v.aod)m.push('Order date');
    if(v.akind==='Naročilo'&&num(v.aslm)==null&&num(v.aded)==null)m.push('Number of cylinders');
    if(v.akind==='Dostava'&&!v.adel)m.push('Delivery date');return m;}
  if(v.type!=='Material change'&&!title(r))m.push('Title');
  if(v.type==='Print'){if(!v.mat)m.push('Material');if(num(v.c_ar)==null&&(arAuto(v)??0)<0)m.push('Ar consumption: pressure rose, enter it manually');if(!v.bd)m.push('Print start date');if(!v.status)m.push('Job end status');
    const h=hours(v);if(h!=null&&h<0)m.push('Print end is before Print start');}
  if(v.type==='Material change'&&(!v.mat||!v.matFrom))m.push('Material before/after');
  if(v.type==='Material change')r.powder.forEach(p=>POWDER.forEach(([k])=>{if(p[k]&&num(p[k])==null)m.push('invalid number: '+p[k]);}));
  for(const k of Object.keys(vals(r))){if(/^([abez](L|R|m|lv|gp)|[sc][gt]|lh|hmax|np|vp|vs|ep|c_(share|mc|parts|prep|clean|saw|supp|ar))$/.test(k)&&v[k]!==''&&num(v[k])==null)m.push('invalid number: '+v[k]);}
  return m;
}
function files(r,rev,name){
  name=name||baseName(r);
  const data=new File([JSON.stringify(payload(r,rev,name),null,1)],name+'_data.txt',{type:'text/plain'});
  if(isStock(r.v.type))return {page:{},files:[data]};
  const page=drawPage(r);
  return {page,files:[new File([canvasToPdf(page)],name+'.pdf',{type:'application/pdf'}),data]};
}
function dialog(html){const d=$('#dlg');d.innerHTML=html+'<div class="item"><span></span><button type="button" data-close>Close</button></div>';if(!d.open)d.showModal();}
function download(f){const a=document.createElement('a');a.href=URL.createObjectURL(f);a.download=f.name;a.click();setTimeout(()=>URL.revokeObjectURL(a.href),5000);}
async function share(dl){
  const m=missing(rec);
  if(m.length&&!confirm('Missing or incorrect:\n- '+m.join('\n- ')+'\n\nContinue anyway?'))return;
  const rev=(rec.rev||0)+1,name=baseName(rec);
  const {page,files:fs}=files(rec,rev,name);
  if(page.truncated&&!confirm('The remarks are too long for the PDF and will be cut off there (the data file keeps them in full). Continue?'))return;
  if(!dl&&navigator.canShare&&navigator.canShare({files:fs})){
    try{await navigator.share({files:fs});rec.shared=today();rec.rev=rev;rec.fname=name;rec.fnameT=rec.v.type;persist();render();}catch(e){if(e.name!=='AbortError')alert('Sharing failed: '+e.message);}
  }else{fs.forEach((f,i)=>setTimeout(()=>download(f),i*700));rec.shared=today();rec.rev=rev;rec.fname=name;rec.fnameT=rec.v.type;persist();render();}
}

document.addEventListener('input',e=>{
  const d=e.target.dataset;
  if(d.k){rec.v[d.k]=e.target.value;}
  else if(d.c){rec.v[d.c]=e.target.checked;}
  else if(d.p){const [i,k]=d.p.split('.');rec.powder[i][k]=e.target.value;}
  else if(d.a){const [arr,i,k]=d.a.split('.');rec[arr][i][k]=e.target.value;}
  else if(d.ac){const [arr,i,k]=d.ac.split('.');rec[arr][i][k]=e.target.checked;rec.shared=null;persist();render();return;}
  else return;
  rec.shared=null;persist();refresh();
});
document.addEventListener('click',e=>{
  const b=e.target.closest('button');if(!b)return;const d=b.dataset;
  if(d.type){if(d.type!==rec.v.type)open(slotRec(d.type)||newRecord(d.type));}
  else if(b.id==='btnUnlock'){rec.rev=rec.rev||1;rec.shared=null;persist();render();}
  else if(d.status){rec.v.status=rec.v.status===d.status?'':d.status;rec.shared=null;persist();render();}
  else if(d.akind){rec.v.akind=d.akind;persist();render();}
  else if(b.id==='addPl'){rec.plates.push({ids:[],date:today(),state:'',thick:'',note:''});persist();render();}
  else if(d.chip){const [i,id]=d.chip.split('|'),a=rec.plates[i].ids,j=a.indexOf(id);if(j<0)a.push(id);else a.splice(j,1);rec.shared=null;persist();render();}
  else if(d.addid){const el=document.querySelector(`[data-newid="${d.addid}"]`),id=(el.value||'').trim().toUpperCase(),a=rec.plates[d.addid].ids;if(id&&!a.includes(id))a.push(id);rec.shared=null;persist();render();}
  else if(d.delpl){rec.plates.splice(d.delpl,1);persist();render();}
  else if(d.now){rec.v[d.now+'d']=today();rec.v[d.now+'t']=nowT();rec.shared=null;persist();render();}
  else if(b.id==='addP'){rec.powder.push({mat:rec.v.mat||'',kind:rec.v.type==='Material change'?'Menjava materiala':'',bottles0:'',replug0:'',bottles:'',replug:'',note:''});persist();render();}
  else if(d.delp){rec.powder.splice(d.delp,1);persist();render();}
  else if(b.id==='btnNew'){open(newRecord(rec.v.type));}
  else if(b.id==='btnList'){dialog('<h2>Entries on this tablet</h2>'+[...store.records].reverse().map(r=>
    `<div class="item"><span>${esc(r.created)} · ${esc(r.v.type)} · ${esc(title(r)||'untitled')} ${r.shared?'✓ shared':'(not shared)'}</span><button type="button" data-open="${r.id}">Open</button></div>`).join(''));}
  else if(d.open){$('#dlg').close();open(store.records.find(r=>r.id===d.open));}
  else if(d.close!==undefined){$('#dlg').close();}
  else if(b.id==='btnPreview'){if(isStock(rec.v.type)){alert('This entry type has no PDF; only the data file is shared.');return;}dialog(`<img alt="PDF preview" src="${drawPage(rec).toDataURL()}">`);}
  else if(b.id==='btnShare'){share();}
  else if(b.id==='btnDl'){share(true);}
});

const cur=store.records.find(r=>r.id===store.current);
open(cur||newRecord());
if('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js');
if(navigator.storage&&navigator.storage.persist) navigator.storage.persist();
