'use strict';
const TYPES=['Print','Maintenance','Service','Material change'];
const STOCK={Plates:'Osnovne plošče',Powder:'Prah',Argon:'Argon'};
const isStock=t=>t in STOCK;
const PLATE_STATES=['Ready','Printed','Cut off','Heat treated','Resurfacing','Terminated'];
const PLATE_MATS=['Aluminum','Titan','Stainless steel'];
const POWDER_KINDS=['Nakup','Inventura','Polnjenje rePluga','Druga sprememba'];
const MATERIALS=['1.4404 (AISI 316L stainless steel)','1.2709 (M300 tool steel)','3.2381 (AlSi10Mg)','3.7165 (Ti6Al4V)'];
const PLATES=[['A',4],['T',4],['S',10]].flatMap(([p,n])=>Array.from({length:n},(_,i)=>p+String(i+1).padStart(2,'0')));
const CHECKS=[['k1','Chamber vacuumed'],['k2','Recoater lip changed'],['k3','Lip height checked'],['k4','Laser window cleaned'],['k5','Baseplate fixed'],['k6','Extraction hose fixed']];
const ACT=[['a','Preparation'],['b','Print start'],['e','Print end'],['z','Cleaning end']];
const ACT_MC=[['b','Začetek'],['e','Konec']];
const PARAMS=[['d','Datum','date','abez'],['t','Čas','time','abez'],['L','p Ar levo [bar]','num','abez'],['R','p Ar desno [bar]','num','abez'],
  ['m','Masa plošče [g]','num','az'],['lv','Nivo prahu [%]','num','abez'],['gp','Gas pump [%]','num','be']];
const WASTE=[['s','Sito'],['c','Ciklon']];
const START_NUM=83, KEY='slm-log-v1';

const $=s=>document.querySelector(s);
const pad=n=>String(n).padStart(2,'0');
const today=()=>{const d=new Date();return `${d.getFullYear()}-${pad(d.getMonth()+1)}-${pad(d.getDate())}`;};
const nowT=()=>{const d=new Date();return `${pad(d.getHours())}:${pad(d.getMinutes())}`;};
const esc=s=>String(s??'').replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
const num=s=>{if(s===''||s==null)return null;const x=Number(String(s).replace(',','.').trim());return Number.isFinite(x)?x:null;};

let store={records:[],current:null}, rec;
try{store=JSON.parse(localStorage.getItem(KEY))||store;}catch(e){}

function persist(){
  try{localStorage.setItem(KEY,JSON.stringify(store));$('#saved').textContent='shranjeno '+nowT();}
  catch(e){$('#saved').textContent='NI SHRANJENO';}
}
function nextNum(){return Math.max(START_NUM-1,...store.records.filter(r=>r.v.type==='Print').map(r=>num(r.v.num)||0))+1;}
function lastValue(k){for(let i=store.records.length-1;i>=0;i--){const x=store.records[i].v[k];if(x)return x;}return '';}
function newRecord(type='Print'){
  const r={id:Date.now().toString(36)+Math.random().toString(36).slice(2,6),created:today(),shared:null,v:{type,oper:lastValue('oper'),entry:today()},powder:[],plates:[]};
  if(type==='Argon')r.v.akind='Naročilo';
  if(type==='Print') r.v.num=String(nextNum());
  return r;
}
function open(r){rec=r;r.plates=r.plates||[];r.powder=r.powder||[];store.current=r.id;if(!store.records.includes(r))store.records.push(r);persist();render();window.scrollTo(0,0);}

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
  let h='<div class="scroll"><table><tr><th>Parameter</th>'+acts.map(([p,n])=>`<th>${n}<br><button type="button" data-now="${p}">Zdaj</button></th>`).join('')+'</tr>';
  for(const [s,label,type,where] of PARAMS){
    const used=acts.map(([p])=>where.includes(p)&&!(rec.v.type==='Material change'&&(s==='m'||s==='gp')));
    if(!used.some(Boolean))continue;
    h+=`<tr><th>${label}</th>`+acts.map(([p],i)=>used[i]?`<td><input data-k="${p+s}" type="${type==='num'?'text':type}" ${type==='num'?'inputmode="decimal"':''} value="${esc(rec.v[p+s])}"></td>`:'<td class="na"></td>').join('')+'</tr>';
  }
  return h+'</table></div>';
}
function wasteBlock(){
  return `<section><h2>Odpad (Cleaning end)</h2><div class="grid">`+WASTE.map(([p,n])=>
    field(p+'g',n+' bruto [g]',{num:1})+field(p+'t',n+' tara [g]',{num:1})+`<label>${n} neto [g]<output id="${p}n"></output></label>`).join('')+
    `<label>Odpad skupaj [g]<output id="wn"></output></label></div></section>`;
}
const POWDER=[['bottles0','Plastenke PRED [kg]'],['replug0','rePLUG PRED [%]'],['bottles','Plastenke PO [kg]'],['replug','rePLUG PO [%]']];
function powderBlock(){
  return `<section><h2>Zaloga prahu pred in po spremembi</h2>${rec.powder.map((p,i)=>`<div class="grid" style="margin-bottom:12px">
    <label>Material<select data-p="${i}.mat"><option value=""></option>${[...MATERIALS,'Cu'].map(m=>`<option ${p.mat===m?'selected':''}>${m}</option>`).join('')}</select></label>
    ${POWDER.map(([k,n])=>`<label>${n}<input data-p="${i}.${k}" inputmode="decimal" value="${esc(p[k])}"></label>`).join('')}
    <label class="wide">Opis<input data-p="${i}.note" value="${esc(p.note)}"></label>
    <label><button type="button" data-delp="${i}">Odstrani</button></label></div>`).join('')}
    <button type="button" id="addP">Dodaj material</button></section>`;
}
const plateIds=()=>[...new Set([...PLATES,...store.records.flatMap(r=>(r.plates||[]).map(p=>p.id)).filter(Boolean)])];
function plateBlock(){
  return `<datalist id="lpl">${plateIds().map(x=>`<option value="${x}">`).join('')}</datalist><section><h2>Spremembe osnovnih plošč</h2>${rec.plates.map((p,i)=>`<div class="grid" style="margin-bottom:12px">
    <label>ID plošče<input data-a="plates.${i}.id" list="lpl" value="${esc(p.id)}"></label>
    <label>Datum<input type="date" data-a="plates.${i}.date" value="${esc(p.date)}"></label>
    <label>Stanje<select data-a="plates.${i}.state"><option value=""></option>${PLATE_STATES.map(x=>`<option ${p.state===x?'selected':''}>${x}</option>`).join('')}</select></label>
    <label>Debelina [mm]<input data-a="plates.${i}.thick" inputmode="decimal" value="${esc(p.thick)}"></label>
    <label class="wide">Opomba<input data-a="plates.${i}.note" value="${esc(p.note)}"></label>
    <label class="checks"><span><input type="checkbox" data-ac="plates.${i}.isNew" ${p.isNew?'checked':''}> Nova plošča (šifre še ni v šifrantu)</span></label>
    ${p.isNew?`<label>Material<select data-a="plates.${i}.mat"><option value=""></option>${PLATE_MATS.map(x=>`<option ${p.mat===x?'selected':''}>${x}</option>`).join('')}</select></label>
      <label>DMG MORI Nr.<input data-a="plates.${i}.nr" value="${esc(p.nr)}"></label><label>DMG MORI Type<input data-a="plates.${i}.ptype" value="${esc(p.ptype)}"></label>
      <label>Opis<input data-a="plates.${i}.pdesc" value="${esc(p.pdesc)}"></label>
      <label>Toplotno obdelana<select data-a="plates.${i}.ht"><option></option><option ${p.ht==='YES'?'selected':''}>YES</option><option ${p.ht==='NO'?'selected':''}>NO</option></select></label>`:''}
    <label><button type="button" data-delpl="${i}">Odstrani</button></label></div>`).join('')}
    <button type="button" id="addPl">Dodaj ploščo</button></section>`;
}
function powderStockBlock(){
  return `<section><h2>Prah</h2>${rec.powder.map((p,i)=>`<div class="grid" style="margin-bottom:12px">
    <label>Material<select data-p="${i}.mat"><option value=""></option>${[...MATERIALS,'Cu'].map(m=>`<option ${p.mat===m?'selected':''}>${m}</option>`).join('')}</select></label>
    <label>Vrsta<select data-p="${i}.kind"><option value=""></option>${POWDER_KINDS.map(m=>`<option ${p.kind===m?'selected':''}>${m}</option>`).join('')}</select></label>
    ${POWDER.map(([k,n])=>`<label>${n}<input data-p="${i}.${k}" inputmode="decimal" value="${esc(p[k])}"></label>`).join('')}
    <label class="wide">Opis<input data-p="${i}.note" value="${esc(p.note)}"></label>
    <label><button type="button" data-delp="${i}">Odstrani</button></label></div>`).join('')}
    <button type="button" id="addP">Dodaj material</button></section>`;
}
function argonBlock(){
  const v=rec.v,o=v.akind==='Naročilo';
  return `<section><h2>Argon</h2><div class="types" style="margin-bottom:10px">${['Naročilo','Dostava'].map(x=>`<button type="button" data-akind="${x}" class="${v.akind===x?'on':''}">${x}</button>`).join('')}</div><div class="grid">
    ${field('aod','Datum naročila',{type:'date'})}
    ${o?field('atype','Vrsta',{ph:'Ar 4.6 T50 200B'})+field('aslm','Jeklenke za SLM',{num:1})+field('aded','Jeklenke za DED',{num:1})
       :field('adel','Datum dostave',{type:'date'})+field('aprice','Znesek z DDV',{num:1})}
    </div>${o?'':'<p>Dostava se pripiše naročilu z istim datumom naročila. Če se količina razlikuje od naročene, to zapiši v opombe.</p>'}</section>`;
}
function stockForm(t){
  let h='<section><h2>Splošno</h2><div class="grid">'+field('entry','Datum vnosa',{type:'date'})+field('oper','Operater',{list:'lo'})+'</div>'+datalist('lo','oper')+'</section>';
  h+=t==='Plates'?plateBlock():t==='Powder'?powderStockBlock():argonBlock();
  return h+'<section><h2>Opombe</h2>'+field('rem','Opombe',{area:1,wide:1})+'</section>';
}
function render(){
  const v=rec.v, t=v.type;
  let h=`<section><div class="types">${TYPES.map(x=>`<button type="button" data-type="${x}" class="${x===t?'on':''}">${x}</button>`).join('')}<span style="width:16px"></span>${Object.entries(STOCK).map(([k,n])=>`<button type="button" data-type="${k}" class="${k===t?'on':''}">${n}</button>`).join('')}</div></section>`;
  if(isStock(t)){h+=stockForm(t);$('#main').innerHTML=h;refresh();return;}
  h+='<section><h2>Splošno</h2><div class="grid">';
  if(t==='Print') h+=field('num','Št. tiska',{num:1})+field('title','Naslov')+field('cust','Naročnik',{list:'lc'})+field('oper','Operater',{list:'lo'})+field('entry','Datum vnosa',{type:'date'})+field('desc','Opis',{wide:1});
  else if(t==='Material change') h+=field('entry','Datum',{type:'date'})+field('oper','Operater',{list:'lo'})+field('matFrom','Material prej',{options:MATERIALS})+field('mat','Material potem',{options:MATERIALS});
  else h+=field('entry','Datum',{type:'date'})+field('oper','Operater',{list:'lo'})+field('title','Naslov')+field('desc','Opis',{wide:1});
  h+='</div>'+datalist('lc','cust')+datalist('lo','oper')+'</section>';
  if(t==='Print'){
    h+='<section><h2>Job</h2><div class="row"><div class="grid grow">'+field('mat','Material',{options:MATERIALS})+field('lh','Debelina plasti [µm]',{num:1})+field('hmax','Max. višina [mm]',{num:1})+field('np','Št. kosov',{num:1})+
      field('vp','V kosov [cm3]',{num:1})+field('vs','V podpor [cm3]',{num:1})+field('tpred','t predviden [hh:mm]',{ph:'hh:mm'})+`<label>t dejanski [h]<output id="th"></output></label>`+field('bp','Koda osnovne plošče',{options:PLATES})+
      `</div><label>Nivo hladilne vode<canvas id="gauge" width="260" height="460"></canvas></label></div></section>`;
    h+='<section><h2>Kontrole</h2><div class="checks">'+CHECKS.map(([k,n])=>`<label><input type="checkbox" data-c="${k}" ${v[k]?'checked':''}>${n}</label>`).join('')+'</div></section>';
    h+='<section><h2>Aktivnosti</h2>'+actTable(ACT)+'</section>'+wasteBlock();
  }
  if(t==='Material change') h+='<section><h2>Stanje</h2>'+actTable(ACT_MC)+'</section>'+wasteBlock()+powderBlock();
  h+='<section><h2>Opombe</h2>'+field('rem','Opombe',{area:1,wide:1})+'</section>';
  $('#main').innerHTML=h;
  refresh();
  if($('#gauge')) setupGauge();
}
function refresh(){
  if(isStock(rec.v.type))return;
  if($('#th')) $('#th').textContent=show(hours(rec.v));
  if($('#wn')) for(const [k,x] of Object.entries(waste(rec.v))) $('#'+k).textContent=show(x);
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
  const set=e=>{const r=c.getBoundingClientRect(),y=(e.clientY-r.top)*c.height/r.height,top=c.width*.3,bot=c.height-c.width*.3;
    rec.v.water=Math.round(Math.min(100,Math.max(0,(bot-y)/(bot-top)*100)));persist();draw();};
  c.onpointerdown=e=>{c.setPointerCapture(e.pointerId);set(e);};
  c.onpointermove=e=>{if(e.buttons)set(e);};
  draw();
}

// PDF
function drawPage(r){
  const v=r.v,t=v.type,c=document.createElement('canvas');c.width=1240;c.height=1754;
  const g=c.getContext('2d');g.fillStyle='#fff';g.fillRect(0,0,c.width,c.height);
  const M=60,W=c.width-2*M;let y=50;
  const text=(s,x,yy,o={})=>{g.fillStyle='#000';g.textAlign=o.align||'left';let size=o.size||22;
    const set=()=>g.font=`${o.bold?'bold ':''}${size}px sans-serif`;set();
    s=String(s??'');while(o.max&&g.measureText(s).width>o.max&&size>12){size--;set();}
    g.fillText(s,x,yy,o.max);};
  const box=(x,yy,w,h)=>{g.strokeStyle='#000';g.lineWidth=1.5;g.strokeRect(x,yy,w,h);};
  const cell=(label,val,x,yy,w,h=74)=>{box(x,yy,w,h);text(label,x+8,yy+22,{size:17,max:w-16});text(val,x+8,yy+h-18,{size:28,bold:true,max:w-16});};
  const dmy=s=>s?s.split('-').reverse().join('.'):'';
  text('SLM – '+t,M,y,{size:34,bold:true});text('DMG MORI Lasertec 30 SLM',M+W,y,{align:'right'});y+=20;
  const four=(arr,width=W)=>{arr.forEach(([l,val],i)=>cell(l,val,M+(i%4)*width/4,y+Math.floor(i/4)*74,width/4));y+=Math.ceil(arr.length/4)*74;};
  if(t==='Print'){
    cell('Št. tiska',v.num,M,y,160);cell('Naslov',v.title,M+160,y,W-160);y+=74;
    four([['Naročnik',v.cust],['Operater',v.oper],['Datum print start',dmy(v.bd)],['Datum vnosa',dmy(v.entry)]]);
  } else if(t==='Material change'){four([['Datum',dmy(v.entry)],['Operater',v.oper],['Material prej',v.matFrom],['Material potem',v.mat]]);}
  else {cell('Naslov',v.title,M,y,W);y+=74;cell('Datum',dmy(v.entry),M,y,W/2);cell('Operater',v.oper,M+W/2,y,W/2);y+=74;}
  if(t!=='Material change'&&v.desc){cell('Opis',v.desc,M,y,W);y+=74;}
  if(t==='Print'){
    const top=y, jw=W-170;
    four([['Material',v.mat],['Debelina plasti [µm]',v.lh],['Max. višina [mm]',v.hmax],['Št. kosov',v.np],
      ['V kosov [cm3]',v.vp],['V podpor [cm3]',v.vs],['t predviden [hh:mm]',v.tpred],['t dejanski [h]',hours(v)??'']],jw);
    cell('Koda osnovne plošče',v.bp,M,y,jw);y+=74;
    box(M+jw,top,170,y-top);text('Hladilna voda',M+jw+85,top+24,{align:'center',size:18});drawGauge(g,M+jw+35,top+36,100,y-top-46,v.water);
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
    WASTE.forEach(([p,n])=>{cell(n+' bruto [g]',v[p+'g'],M,y,W/4);cell(n+' tara [g]',v[p+'t'],M+W/4,y,W/4);cell(n+' neto [g]',w[p+'n']??'',M+W/2,y,W/4);
      if(p==='c')cell('Odpad skupaj [g]',w.wn??'',M+3*W/4,y,W/4);y+=74;});
  }
  if(t==='Material change'&&r.powder.length){y+=14;text('Zaloga prahu pred in po spremembi',M,y+20,{bold:true});y+=30;
    r.powder.forEach(p=>{cell('Material',p.mat,M,y,W*.32);POWDER.forEach(([k,n],i)=>cell(n,p[k],M+W*.32+i*W*.17,y,W*.17));y+=74;
      if(p.note){cell('Opis',p.note,M,y,W);y+=74;}});}
  y+=14;const h=Math.max(150,c.height-50-y);box(M,y,W,h);text('Opombe',M+8,y+28,{bold:true});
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
function baseName(r){if(isStock(r.v.type))return `${r.created}_${r.v.type}_${r.id.slice(-4)}`;return `${r.created}_${r.v.type==='Print'&&r.v.num?r.v.num+'_':''}${title(r).replace(/->/g,'-').replace(/[\\/:*?"<>|#%]+/g,' ').replace(/\s+/g,' ').trim()||'brez naslova'}`;}
function payload(r){
  const v={...r.v,title:title(r)};
  if(v.type==='Print'){v.date=v.bd||'';}
  else v.date=v.entry||'';
  delete v.matFrom;
  const w=waste(v);v.sn=w.sn;v.cn=w.cn;
  return {format:'slm-log-1',id:r.id,created:r.created,pdf:isStock(v.type)?null:baseName(r)+'.pdf',values:v,powder:r.powder,plates:r.plates};
}
function missing(r){
  const v=r.v,m=[];
  if(v.type==='Plates'){if(!r.plates.length)m.push('Ni nobene plošče');
    r.plates.forEach((p,i)=>{if(!p.id)m.push(`plošča ${i+1}: ID`);if(!p.state&&!p.thick&&!p.note)m.push(`plošča ${p.id||i+1}: stanje`);if(!p.date)m.push(`plošča ${p.id||i+1}: datum`);
      if(p.isNew&&!p.mat)m.push(`plošča ${p.id}: material`);if(p.thick&&num(p.thick)==null)m.push('neveljavna debelina: '+p.thick);});return m;}
  if(v.type==='Powder'){if(!r.powder.length)m.push('Ni nobenega materiala');r.powder.forEach(p=>{if(!p.mat)m.push('material');if(!p.kind)m.push('vrsta vnosa ('+(p.mat||'?')+')');POWDER.forEach(([k])=>{if(p[k]&&num(p[k])==null)m.push('neveljavno število: '+p[k]);});});return m;}
  if(v.type==='Argon'){if(!v.aod)m.push('Datum naročila');
    if(v.akind==='Naročilo'&&num(v.aslm)==null&&num(v.aded)==null)m.push('Količina jeklenk');
    if(v.akind==='Dostava'&&!v.adel)m.push('Datum dostave');return m;}
  if(v.type!=='Material change'&&!title(r))m.push('Naslov');
  if(v.type==='Print'){if(!v.mat)m.push('Material');if(!v.bd)m.push('datum Print start');
    const h=hours(v);if(h!=null&&h<0)m.push('Print end je pred Print start');}
  if(v.type==='Material change'&&(!v.mat||!v.matFrom))m.push('Material prej/potem');
  r.powder.forEach(p=>POWDER.forEach(([k])=>{if(p[k]&&num(p[k])==null)m.push('neveljavno število: '+p[k]);}));
  for(const k of Object.keys(v)){if(/^([abez](L|R|m|lv|gp)|[sc][gt]|lh|hmax|np|vp|vs)$/.test(k)&&v[k]!==''&&num(v[k])==null)m.push('neveljavno število: '+v[k]);}
  return m;
}
function files(r){
  if(isStock(r.v.type))return {page:{},files:[new File([JSON.stringify(payload(r),null,1)],baseName(r)+'_data.txt',{type:'text/plain'})]};
  const page=drawPage(r);
  return {page,files:[new File([canvasToPdf(page)],baseName(r)+'.pdf',{type:'application/pdf'}),
    new File([JSON.stringify(payload(r),null,1)],baseName(r)+'_data.txt',{type:'text/plain'})]};
}
function dialog(html){const d=$('#dlg');d.innerHTML=html+'<div class="item"><span></span><button type="button" data-close>Zapri</button></div>';if(!d.open)d.showModal();}
function download(f){const a=document.createElement('a');a.href=URL.createObjectURL(f);a.download=f.name;a.click();setTimeout(()=>URL.revokeObjectURL(a.href),5000);}
async function share(){
  const m=missing(rec);
  if(m.length&&!confirm('Manjka ali ni v redu:\n- '+m.join('\n- ')+'\n\nVseeno nadaljujem?'))return;
  const {page,files:fs}=files(rec);
  if(page.truncated&&!confirm('Opombe so predolge za PDF in bodo v njem odrezane (v podatkih ostanejo cele). Nadaljujem?'))return;
  if(navigator.canShare&&navigator.canShare({files:fs})){
    try{await navigator.share({files:fs});rec.shared=today();persist();}catch(e){if(e.name!=='AbortError')alert('Deljenje ni uspelo: '+e.message);}
  }else{fs.forEach(download);rec.shared=today();persist();}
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
  if(d.type){rec.v.type=d.type;if(d.type==='Print'){if(!rec.v.num)rec.v.num=String(nextNum());}else delete rec.v.num;if(d.type==='Argon'&&!rec.v.akind)rec.v.akind='Naročilo';persist();render();}
  else if(d.akind){rec.v.akind=d.akind;persist();render();}
  else if(b.id==='addPl'){rec.plates.push({id:'',date:today(),state:'',thick:'',note:''});persist();render();}
  else if(d.delpl){rec.plates.splice(d.delpl,1);persist();render();}
  else if(d.now){rec.v[d.now+'d']=today();rec.v[d.now+'t']=nowT();rec.shared=null;persist();render();}
  else if(b.id==='addP'){rec.powder.push({mat:rec.v.mat||'',kind:rec.v.type==='Material change'?'Menjava materiala':'',bottles0:'',replug0:'',bottles:'',replug:'',note:''});persist();render();}
  else if(d.delp){rec.powder.splice(d.delp,1);persist();render();}
  else if(b.id==='btnNew'){open(newRecord());}
  else if(b.id==='btnList'){dialog('<h2>Vnosi na tej tablici</h2>'+[...store.records].reverse().map(r=>
    `<div class="item"><span>${esc(r.created)} · ${esc(r.v.type)} · ${esc(title(r)||'brez naslova')} ${r.shared?'✓ deljeno':'(ni deljeno)'}</span><button type="button" data-open="${r.id}">Odpri</button></div>`).join(''));}
  else if(d.open){$('#dlg').close();open(store.records.find(r=>r.id===d.open));}
  else if(d.close!==undefined){$('#dlg').close();}
  else if(b.id==='btnPreview'){if(isStock(rec.v.type)){alert('Za to vrsto vnosa PDF ni; deli se samo datoteka s podatki.');return;}dialog(`<img alt="Predogled PDF" src="${drawPage(rec).toDataURL()}">`);}
  else if(b.id==='btnShare'){share();}
});

const cur=store.records.find(r=>r.id===store.current);
open(cur||newRecord());
if('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js');
if(navigator.storage&&navigator.storage.persist) navigator.storage.persist();
