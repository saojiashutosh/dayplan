const KEY='dayplan.v1',$=id=>document.getElementById(id);
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const pad=n=>String(n).padStart(2,'0');
const iso=d=>d.getFullYear()+'-'+pad(d.getMonth()+1)+'-'+pad(d.getDate());
const parse=s=>{const[y,m,d]=s.split('-').map(Number);return new Date(y,m-1,d)};
const add=(d,n)=>new Date(d.getFullYear(),d.getMonth(),d.getDate()+n);
const nice=d=>d.toLocaleDateString(undefined,{weekday:'short',day:'numeric',month:'short'});
const DN=['Sun','Mon','Tue','Wed','Thu','Fri','Sat'];
const uid=()=>Date.now().toString(36)+Math.random().toString(36).slice(2,6);
const empty=()=>({goal:{name:'',date:''},sessions:[],status:{},logs:[],vacs:[],plan:[],agenda:{},ticks:{},edits:{}});
const color=a=>{let h=0;for(const c of String(a))h=(h*31+c.charCodeAt(0))%360;return`hsl(${h} 55% 48%)`};
let editT=null,editL=null,openC={},track='All',openW=new Set(),S=empty(),view=new Date(),editing=null,actx,beep,rang={};

function load(){try{const raw=localStorage.getItem(KEY);if(raw)S={...empty(),...JSON.parse(raw)}}catch(e){$('backupMsg').textContent='Saved data could not be read.'}}
function save(){try{localStorage.setItem(KEY,JSON.stringify(S))}catch(e){alert('Could not save. Phone storage may be full or private browsing is on.')}render()}

const vacOn=d=>{const k=iso(d);return S.vacs.find(v=>k>=v.from&&k<=v.to)};
const falls=(s,d)=>{const k=iso(d);return s.repeat==='once'?s.date===k:s.days.includes(d.getDay())&&k>=s.start&&(!s.until||k<=s.until)};
const on=d=>vacOn(d)?[]:S.sessions.filter(s=>falls(s,d)).sort((a,b)=>a.time.localeCompare(b.time));
const stat=(d,id)=>S.status[iso(d)]?.[id];

// Your own edits to a day's steps are kept apart from the plan, so plan updates don't overwrite them.
const items=(date,sid)=>S.edits[date+'|'+sid]??S.agenda[date]?.[sid]?.i??[];
function checks(date,sid){const key=date+'|'+sid,at=`data-key="${esc(key)}"`;
  return'<div class="tasks">'+items(date,sid).map((t,n)=>{const k=key+'|'+n;
    if(editT===k)return`<div class="task-edit"><textarea rows="4" aria-label="Step text">${esc(t)}</textarea><div class="row"><button class="go" data-op="save" ${at} data-n="${n}">Save</button><button data-op="cancel" ${at}>Cancel</button><button data-op="del" ${at} data-n="${n}">Delete</button></div></div>`;
    let min='',label='',rest=t,m=rest.match(/^(\d+ min) · (.*)$/s);if(m){min=m[1];rest=m[2]}m=rest.match(/^([A-Z][^:?]{2,28}): (.*)$/s);if(m){label=m[1];rest=m[2]}const head=[label,min].filter(Boolean).join(' · ');
    return`<div class="task"><label><input type="checkbox" data-k="${esc(k)}" ${S.ticks[k]?'checked':''}><span>${head?`<em>${esc(head)}</em>`:''}${esc(rest)}</span></label><button class="pen" data-op="edit" ${at} data-n="${n}" aria-label="Edit step">✎</button></div>`}).join('')+`<button class="link" data-op="add" ${at}>+ Add step</button></div>`}
function fold(date,sid,auto){const a=S.agenda[date]?.[sid],k=date+'|'+sid,list=items(date,sid);
  if(!a&&!list.length)return`<button class="link" data-op="add" data-key="${esc(k)}">+ Add step</button>`;
  const done=list.filter((_,n)=>S.ticks[k+'|'+n]).length,open=openC[k]??auto;
  return`<details class="fold" data-card="${esc(k)}" ${open?'open':''}><summary><span><b>${esc(a?.title||'What to do')}</b><br><span class="mut">${done} of ${list.length} steps done</span></span></summary>${checks(date,sid)}</details>`}
function stepAction(d,b){const key=d.key,[date,sid]=key.split('|'),list=[...items(date,sid)],n=+d.n;
  openC[key]=true;
  if(d.op==='edit')editT=key+'|'+n;
  else if(d.op==='add'){list.push('');S.edits[key]=list;editT=key+'|'+(list.length-1)}
  else if(d.op==='cancel'){editT=null;if(S.edits[key])S.edits[key]=list.filter(t=>t)}
  else if(d.op==='save'){const text=b.closest('.task-edit').querySelector('textarea').value.trim();if(!text)return;list[n]=text;S.edits[key]=list;editT=null}
  else if(d.op==='del'){if(!sure(b))return;const ticks=list.map((_,i)=>S.ticks[key+'|'+i]);ticks.forEach((_,i)=>delete S.ticks[key+'|'+i]);
    list.splice(n,1);ticks.splice(n,1);ticks.forEach((t,i)=>{if(t)S.ticks[key+'|'+i]=1});S.edits[key]=list;editT=null}
  save()}
const left=(date,sid)=>items(date,sid).filter((_,n)=>!S.ticks[date+'|'+sid+'|'+n]).length;
function syllabus(today){
  const dates=Object.keys(S.agenda).sort();
  $('syl').hidden=!dates.length;if(!dates.length)return;
  const tracks=['All',...new Set(dates.flatMap(d=>Object.values(S.agenda[d]).map(a=>a.k)))];
  $('tracks').innerHTML=tracks.map(t=>`<button data-track="${esc(t)}" class="${t===track?'go':''}">${esc(t)}</button>`).join('');
  const weeks={};for(const d of dates){const x=parse(d),m=iso(add(x,-((x.getDay()+6)%7)));(weeks[m]||=[]).push(d)}
  $('weeksList').innerHTML=Object.entries(weeks).map(([m,ds],n)=>{let all=0,open=0,body='';
    for(const d of ds)for(const[sid,a]of Object.entries(S.agenda[d])){if(track!=='All'&&a.k!==track)continue;all+=items(d,sid).length;open+=left(d,sid);body+=`<div class="t sub">${esc(nice(parse(d)))} · ${esc(a.k)}</div>`+checks(d,sid)}
    const title=S.plan.find(p=>p.from===m)?.text||'';
    return all?`<details class="card" data-week="${m}" ${openW.has(m)?'open':''}><summary><b>Week ${n+1}: ${esc(title)}</b><div class="mut">From ${esc(nice(parse(m)))} · ${all-open} of ${all} done</div></summary>${body}</details>`:''}).join('');
}
function render(){
  const now=new Date(),today=parse(iso(now)),g=S.goal;
  if(g.date){const n=Math.round((parse(g.date)-today)/864e5);$('count').textContent=n>0?`${n} days to ${g.name||'your goal'}`:n===0?`Today: ${g.name||'goal day'}`:'Goal date passed'}
  else $('count').textContent=g.name||'DayPlan';
  let done=0,all=0;const mon=add(today,-((today.getDay()+6)%7));
  for(let i=0;i<7;i++){const d=add(mon,i);on(d).forEach(s=>{all+=s.dur;if(stat(d,s.id)==='done')done+=s.dur})}
  let streak=0;for(let i=0;i<365;i++){const d=add(today,-i),l=on(d);if(!l.length)continue;if(l.some(s=>stat(d,s.id)==='done'))streak++;else if(i)break}
  $('stats').textContent=`${(done/60).toFixed(1)} of ${(all/60).toFixed(1)} h this week · ${streak}-day streak`;
  const td=on(today),pct=td.length?Math.round(td.filter(s=>stat(today,s.id)==='done').length/td.length*100):0;
  $('ring').style.setProperty('--p',pct);$('pct').textContent=pct+'%';$('ring').setAttribute('aria-label',pct+'% of today done');
  const first=add(view,-((view.getDay()+6)%7));
  $('month').textContent=view.toLocaleDateString(undefined,{month:'long',year:'numeric'});
  $('week').innerHTML=Array.from({length:7},(_,i)=>{const d=add(first,i),l=on(d),k=iso(d);return`<button data-day="${k}" class="${k===iso(today)?'today':''}" aria-pressed="${k===iso(view)}" aria-label="${esc(nice(d))}, ${l.length} sessions">${DN[d.getDay()]}<b>${d.getDate()}</b><i class="${l.length?'has':''}"></i></button>`}).join('');

  $('date').textContent=(iso(view)===iso(today)?'Today, ':'')+nice(view);
  const wk=S.plan.find(p=>iso(view)>=p.from&&iso(view)<iso(add(parse(p.from),7)));
  $('focus').hidden=!wk;$('focus').innerHTML=wk?`<div class="t">This week's focus</div><div style="white-space:pre-wrap">${esc(wk.text)}</div>`:'';
  const v=vacOn(view),l=on(view);
  $('list').innerHTML=v?`<div class="card empty"><div class="t">Day off${v.why?': '+esc(v.why):''}</div>No sessions. Your streak is safe.</div>`:l.length?l.map(s=>{const st=stat(view,s.id)||'',first=l.find(x=>!stat(view,x.id)&&items(iso(view),x.id).length);return`<div class="card" style="--c:${color(s.area)}"><div class="ses ${st}"><div class="time">${esc(s.time)}</div><div class="body"><div class="t">${esc(s.name)}</div><span class="chip">${esc(s.area)}</span><span class="mut">${+s.dur} min</span> <button class="link" data-id="${esc(s.id)}" data-st="skip">${st==='skip'?'Skipped, undo':'Skip'}</button></div><button class="check" data-id="${esc(s.id)}" data-st="done" aria-pressed="${st==='done'}" aria-label="Mark ${esc(s.name)} done">${st==='done'?'✓':''}</button></div>${fold(iso(view),s.id,first===s)}</div>`}).join(''):'<div class="card empty"><div class="t">Nothing planned</div>Tap Add session below.</div>';
  const t0=iso(today);let missed=0;for(const d in S.agenda)if(d<t0&&!vacOn(parse(d)))for(const sid in S.agenda[d])missed+=left(d,sid);
  $('missed').hidden=!missed||iso(view)!==t0;$('missed').textContent=`${missed} tasks left from earlier days. Open syllabus`;
  syllabus(today);
  const h=now.getHours(),part=h<5?'night':h<11?'morning':h<17?'day':h<20?'evening':'night';
  $('hero').dataset.time=part;$('greet').textContent=h<5?'Still up? Rest soon':h<12?'Good morning':h<17?'Good afternoon':h<21?'Good evening':'Good night';
  const lines=['One small step is enough to begin.','Slow is fine. Showing up counts.','Start with the first 10 minutes.','You are further along than yesterday.','Breathe. One task at a time.','Rest is part of the plan too.','Ek pail pudhe, roz.'];
  $('line').textContent=lines[Math.floor(today/864e5)%lines.length];
  if(l.length&&l.every(s=>stat(view,s.id)==='done'))$('list').insertAdjacentHTML('afterbegin','<div class="card party"><div class="t">All done for this day</div><div class="mut">Chhan! Close the app and enjoy your time.</div></div>');
  $('fab').hidden=!!v||$('today').hidden;
  const live=S.sessions.filter(s=>s.repeat==='once'?s.date>=iso(today):!s.until);
  $('tpl').innerHTML=live.map(s=>`<div class="card" style="--c:${color(s.area)}"><div class="row between"><span class="t">${esc(s.name)}</span><span class="t">${esc(s.time)}</span></div><span class="chip">${esc(s.area)}</span><span class="mut">${s.repeat==='once'?esc(s.date):s.days.map(i=>DN[i]).join(', ')} · ${+s.dur} min</span><div class="row actions"><button data-edit="${esc(s.id)}">Edit</button><button data-rm="${esc(s.id)}">Delete</button></div></div>`).join('')||'<div class="card empty">No sessions yet. Add your first one above.</div>';
  $('areas').innerHTML=[...new Set(['Study','Practice','Project','Exercise',...S.sessions.map(s=>s.area)])].map(a=>`<option value="${esc(a)}">`).join('');
  $('planList').innerHTML=[...S.plan].sort((a,b)=>a.from.localeCompare(b.from)).map(p=>`<div class="card ${iso(today)>=p.from&&iso(today)<iso(add(parse(p.from),7))?'now':''}"><div class="t">From ${esc(nice(parse(p.from)))}</div><div style="white-space:pre-wrap">${esc(p.text)}</div><button data-plan="${esc(p.from)}">Delete</button></div>`).join('');
  const q=$('search').value.toLowerCase();
  $('logList').innerHTML=[...S.logs].reverse().filter(x=>(x.topic+' '+x.text).toLowerCase().includes(q)).map(x=>`<div class="card"><div class="row between"><span class="t">${esc(x.topic)}</span><span class="mut">${esc(x.date)}</span></div><div style="white-space:pre-wrap">${esc(x.text)}</div><div class="row actions"><button data-logedit="${esc(x.id)}">Edit</button><button data-log="${esc(x.id)}">Delete</button></div></div>`).join('')||'<div class="mut">No learnings yet.</div>';
  $('vacList').innerHTML=S.vacs.map((x,i)=>`<div class="card row between"><span><b>${esc(x.why||'Day off')}</b><br><span class="mut">${esc(x.from)} to ${esc(x.to)}</span></span><button data-vac="${i}">Delete</button></div>`).join('');
}
function tab(n){for(const t of['today','ses','plan','log','more'])$(t).hidden=t!==n;document.querySelectorAll('nav button').forEach(b=>b.setAttribute('aria-selected',b.dataset.tab===n));scrollTo(0,0);render()}
function repeatUI(){const once=$('sRepeat').value==='once';$('days').hidden=once;$('dateWrap').hidden=!once}
function resetForm(){editing=null;$('sForm').reset();$('formHead').textContent='Add a session';$('formMsg').textContent='';$('sDate').value=iso(view);$('sTime').value='19:00';$('sDur').value=45;document.querySelectorAll('#days input').forEach(c=>c.checked=+c.value===view.getDay());repeatUI()}
function sure(b){if(b.dataset.sure)return true;b.dataset.sure=1;b.textContent='Tap again to delete';return false}

document.addEventListener('click',e=>{
  const b=e.target.closest('button');if(!b)return;const d=b.dataset;
  if(d.op)stepAction(d,b);
  else if(d.logedit){const x=S.logs.find(x=>x.id===d.logedit);editL=x.id;$('lTopic').value=x.topic;$('lText').value=x.text;$('lSave').textContent='Update learning';scrollTo(0,0)}
  else if(d.tab)tab(d.tab);
  else if(d.track){track=d.track;render()}
  else if(d.day){view=parse(d.day);render()}
  else if(d.st){const day=S.status[iso(view)]||={};day[d.id]=day[d.id]===d.st?'':d.st;save()}
  else if(d.edit){const s=S.sessions.find(s=>s.id===d.edit);editing=s.id;$('formHead').textContent='Edit session';$('sName').value=s.name;$('sArea').value=s.area;$('sRepeat').value=s.repeat;$('sTime').value=s.time;$('sDur').value=s.dur;$('sDate').value=s.date||iso(view);document.querySelectorAll('#days input').forEach(c=>c.checked=(s.days||[]).includes(+c.value));repeatUI();scrollTo(0,0)}
  else if(d.rm&&sure(b)){const s=S.sessions.find(s=>s.id===d.rm);if(s.repeat==='weekly'){s.until=iso(add(new Date(),-1));if(/^p\d+$/.test(s.id))s.mine=true}else S.sessions=S.sessions.filter(x=>x!==s);save()}
  else if(d.plan&&sure(b)){S.plan=S.plan.filter(p=>p.from!==d.plan);save()}
  else if(d.log&&sure(b)){S.logs=S.logs.filter(x=>x.id!==d.log);if(editL===d.log){editL=null;$('lForm').reset();$('lSave').textContent='Save learning'}save()}
  else if(d.vac&&sure(b)){S.vacs.splice(+d.vac,1);save()}
});
document.addEventListener('change',e=>{const k=e.target.dataset?.k;if(!k)return;if(e.target.checked)S.ticks[k]=1;else delete S.ticks[k];save()});
document.addEventListener('toggle',e=>{const c=e.target.dataset?.card;if(c)openC[c]=e.target.open;const w=e.target.dataset?.week;if(w)openW[e.target.open?'add':'delete'](w)},true);
$('missed').onclick=()=>tab('plan');
$('prev').onclick=()=>{view=add(view,-7);render()};$('next').onclick=()=>{view=add(view,7);render()};
$('fab').onclick=()=>{resetForm();$('sRepeat').value='once';repeatUI();tab('ses')};
$('clear').onclick=resetForm;$('sRepeat').onchange=repeatUI;$('search').oninput=render;
$('sForm').onsubmit=e=>{e.preventDefault();const repeat=$('sRepeat').value,days=[...document.querySelectorAll('#days input:checked')].map(c=>+c.value),date=$('sDate').value;
  if(repeat==='weekly'&&!days.length){$('formMsg').textContent='Pick at least one day.';return}
  if(repeat==='once'&&!date){$('formMsg').textContent='Pick a date.';return}
  const old=S.sessions.find(s=>s.id===editing),s={id:editing||uid(),name:$('sName').value.trim(),area:$('sArea').value.trim()||'Study',repeat,days,date,time:$('sTime').value,dur:+$('sDur').value,start:old?.start||iso(new Date()),mine:!!old&&(old.mine||/^p\d+$/.test(old.id))};
  if(old)S.sessions[S.sessions.indexOf(old)]=s;else S.sessions.push(s);save();resetForm();$('formMsg').textContent='Saved.'};
$('pForm').onsubmit=e=>{e.preventDefault();const from=$('pFrom').value;S.plan=[...S.plan.filter(p=>p.from!==from),{from,text:$('pText').value}];save();e.target.reset()};
$('lForm').onsubmit=e=>{e.preventDefault();const old=S.logs.find(x=>x.id===editL),v={topic:$('lTopic').value,text:$('lText').value};if(old)Object.assign(old,v);else S.logs.push({id:uid(),date:iso(new Date()),...v});editL=null;$('lSave').textContent='Save learning';save();e.target.reset()};
$('gForm').onsubmit=e=>{e.preventDefault();S.goal={name:$('gName').value.trim(),date:$('gDate').value};save()};
$('vForm').onsubmit=e=>{e.preventDefault();let a=$('vFrom').value,b=$('vTo').value;if(b<a)[a,b]=[b,a];S.vacs.push({from:a,to:b,why:$('vWhy').value});save();e.target.reset()};

// Everything on screen is built from the plan data, so a new plan never needs new code.
function applyPlan(x){
  x.sessions.forEach(s=>{s.dur=+s.dur;s.start||=iso(new Date())});
  const mine=S.sessions.filter(s=>s.mine),kept=new Set(mine.map(s=>s.id));
  S.sessions=[...S.sessions.filter(s=>!s.mine&&!/^[sp]\d+$/.test(s.id)),...x.sessions.filter(s=>!kept.has(s.id)),...mine];S.plan=x.plan||[];S.agenda=x.agenda||{};
  if(x.goal?.name)S.goal=x.goal;
  $('gName').value=S.goal.name;$('gDate').value=S.goal.date;save()}
async function syncPlan(){
  if(!S.auto)return false;
  try{const r=await fetch('plan.json',{cache:'no-store'});if(!r.ok)return false;const text=await r.text(),x=JSON.parse(text);
    if(x.kind!=='plan'||!Array.isArray(x.sessions))return false;
    if(text!==S.planText){S.planText=text;applyPlan(x)}return true}catch(e){return false}}
$('auto').onclick=async()=>{S.auto=!S.auto;S.planText='';save();
  if(S.auto&&!await syncPlan()){S.auto=false;save();$('autoMsg').textContent='No plan file found on this site, or you are offline.';return}
  $('autoMsg').textContent=S.auto?'Plan loaded. It now updates when you open the app.':'Automatic updates are off. Your current plan stays.';autoLabel()};
const autoLabel=()=>$('auto').textContent=S.auto?'Turn off automatic plan updates':'Get my plan from this site';
function download(name,text,type){const a=document.createElement('a');a.href=URL.createObjectURL(new Blob([text],{type}));a.download=name;document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(a.href),10000)}
$('export').onclick=()=>download('dayplan-backup-'+iso(new Date())+'.json',JSON.stringify(S),'application/json');
$('import').onchange=async e=>{const f=e.target.files[0];e.target.value='';if(!f)return;
  try{const x=JSON.parse(await f.text());
    if(!x.goal||!['sessions','logs','vacs','plan'].every(k=>Array.isArray(x[k])))throw 0;
    if(!x.sessions.every(s=>s.id&&typeof s.time==='string'&&Array.isArray(s.days)&&+s.dur>0))throw 0;
    if(x.kind==='plan'){applyPlan(x);$('backupMsg').textContent='Plan loaded. Open Today or Syllabus.';return}
    if((S.sessions.length||S.logs.length)&&!confirm('Replace everything on this phone with this file?'))return;
    x.sessions.forEach(s=>{s.dur=+s.dur;s.start||=iso(new Date())});S={...empty(),...x};$('gName').value=S.goal.name;$('gDate').value=S.goal.date;save();$('backupMsg').textContent='Restored.'}
  catch(err){$('backupMsg').textContent='That file is not a DayPlan backup.'}};
$('ics').onclick=()=>{const out=['BEGIN:VCALENDAR','VERSION:2.0','PRODID:-//DayPlan//EN'],stamp=new Date().toISOString().replace(/[-:]|\.\d+/g,''),txt=s=>String(s).replace(/[\\;,]/g,'\\$&').replace(/\r?\n/g,' ');
  const f=x=>iso(x).replace(/-/g,'')+'T'+pad(x.getHours())+pad(x.getMinutes())+'00';let n=0;
  for(let i=0;i<28;i++){const d=add(new Date(),i);for(const s of on(d)){const[h,m]=s.time.split(':').map(Number),a=new Date(d.getFullYear(),d.getMonth(),d.getDate(),h,m);n++;
    out.push('BEGIN:VEVENT','UID:'+s.id+'-'+iso(d)+'@dayplan','DTSTAMP:'+stamp,'DTSTART:'+f(a),'DTEND:'+f(new Date(a.getTime()+s.dur*6e4)),'SUMMARY:'+txt(s.name),'DESCRIPTION:'+txt(items(iso(d),s.id).join('; ')),'BEGIN:VALARM','ACTION:DISPLAY','DESCRIPTION:'+txt(s.name),'TRIGGER:-PT5M','END:VALARM','END:VEVENT')}}
  if(!n){$('alarmMsg').textContent='No sessions in the next 28 days to export.';return}
  out.push('END:VCALENDAR');download('dayplan.ics',out.join('\r\n'),'text/calendar')};

function ring(){const o=actx.createOscillator(),g=actx.createGain();o.frequency.value=880;g.gain.value=.2;o.connect(g).connect(actx.destination);o.start();o.stop(actx.currentTime+.35)}
function stop(){clearInterval(beep);beep=null;$('banner').hidden=true}
$('stop').onclick=stop;
$('arm').onclick=()=>{actx||=new AudioContext();actx.resume();ring();$('arm').textContent='Alarm sound on';$('alarmMsg').textContent='You should have heard a beep. Keep DayPlan open and the volume up. Turn this on again after reopening the app.'};
setInterval(()=>{const n=new Date(),t=pad(n.getHours())+':'+pad(n.getMinutes());for(const s of on(n)){const k=iso(n)+s.id+t;if(s.time===t&&!rang[k]){rang[k]=1;$('bText').textContent='Time for '+s.name;$('banner').hidden=false;if(actx&&!beep){beep=setInterval(ring,900);setTimeout(()=>{clearInterval(beep);beep=null},60000)}}}},10000);
let seen=iso(new Date());document.addEventListener('visibilitychange',()=>{if(!document.hidden&&iso(new Date())!==seen){seen=iso(new Date());view=new Date();render()}});

$('days').innerHTML=DN.map((n,i)=>`<label><input type="checkbox" value="${i}" aria-label="${n}"><span>${n}</span></label>`).join('');
load();{const n=new Date();openW.add(iso(add(n,-((n.getDay()+6)%7))))}$('gName').value=S.goal.name;$('gDate').value=S.goal.date;resetForm();tab('today');render();
function theme(){const light=S.theme==='light';document.documentElement.dataset.theme=light?'light':'dark';$('theme').textContent=light?'Use dark mode':'Use light mode';document.querySelector('meta[name=theme-color]').content=light?'#f4f3fb':'#14152a'}
$('theme').onclick=()=>{S.theme=S.theme==='light'?'dark':'light';save();theme()};theme();
navigator.storage?.persist?.();autoLabel();syncPlan();
document.addEventListener('visibilitychange',()=>{if(!document.hidden)syncPlan()});
if('serviceWorker'in navigator)navigator.serviceWorker.register('sw.js');
