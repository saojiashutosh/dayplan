const KEY='dayplan.v1',$=id=>document.getElementById(id);
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const pad=n=>String(n).padStart(2,'0');
const iso=d=>d.getFullYear()+'-'+pad(d.getMonth()+1)+'-'+pad(d.getDate());
const parse=s=>{const[y,m,d]=s.split('-').map(Number);return new Date(y,m-1,d)};
const add=(d,n)=>new Date(d.getFullYear(),d.getMonth(),d.getDate()+n);
const nice=d=>d.toLocaleDateString(undefined,{weekday:'short',day:'numeric',month:'short'});
const DN=['Sun','Mon','Tue','Wed','Thu','Fri','Sat'];
const uid=()=>Date.now().toString(36)+Math.random().toString(36).slice(2,6);
const empty=()=>({goal:{name:'',date:''},sessions:[],status:{},logs:[],vacs:[],plan:[]});
const color=a=>{let h=0;for(const c of String(a))h=(h*31+c.charCodeAt(0))%360;return`hsl(${h} 55% 48%)`};
let S=empty(),view=new Date(),editing=null,actx,beep,rang={};

function load(){try{const raw=localStorage.getItem(KEY);if(raw)S={...empty(),...JSON.parse(raw)}}catch(e){$('backupMsg').textContent='Saved data could not be read.'}}
function save(){try{localStorage.setItem(KEY,JSON.stringify(S))}catch(e){alert('Could not save. Phone storage may be full or private browsing is on.')}render()}

const vacOn=d=>{const k=iso(d);return S.vacs.find(v=>k>=v.from&&k<=v.to)};
const falls=(s,d)=>{const k=iso(d);return s.repeat==='once'?s.date===k:s.days.includes(d.getDay())&&k>=s.start&&(!s.until||k<=s.until)};
const on=d=>vacOn(d)?[]:S.sessions.filter(s=>falls(s,d)).sort((a,b)=>a.time.localeCompare(b.time));
const stat=(d,id)=>S.status[iso(d)]?.[id];

function render(){
  const now=new Date(),today=parse(iso(now)),g=S.goal;
  if(g.date){const n=Math.round((parse(g.date)-today)/864e5);$('count').textContent=n>0?`${n} days to ${g.name||'your goal'}`:n===0?`Today: ${g.name||'goal day'}`:'Goal date passed'}
  else $('count').textContent=g.name||'DayPlan';
  let done=0,all=0;const mon=add(today,-((today.getDay()+6)%7));
  for(let i=0;i<7;i++){const d=add(mon,i);on(d).forEach(s=>{all+=s.dur;if(stat(d,s.id)==='done')done+=s.dur})}
  let streak=0;for(let i=0;i<365;i++){const d=add(today,-i),l=on(d);if(!l.length)continue;if(l.some(s=>stat(d,s.id)==='done'))streak++;else if(i)break}
  $('stats').textContent=`This week: ${(done/60).toFixed(1)} of ${(all/60).toFixed(1)} hours. Streak: ${streak}.`;

  $('date').textContent=(iso(view)===iso(today)?'Today, ':'')+nice(view);
  const wk=S.plan.find(p=>iso(view)>=p.from&&iso(view)<iso(add(parse(p.from),7)));
  $('focus').hidden=!wk;$('focus').innerHTML=wk?`<div class="t">This week's focus</div><div style="white-space:pre-wrap">${esc(wk.text)}</div>`:'';
  const v=vacOn(view),l=on(view);
  $('list').innerHTML=v?`<div class="card"><div class="t">Day off${v.why?': '+esc(v.why):''}</div><div class="mut">No sessions. Your streak is safe.</div></div>`:l.length?l.map(s=>{const st=stat(view,s.id)||'';return`<div class="card ses ${st}" style="--c:${color(s.area)}"><div class="row between"><span class="t">${esc(s.name)}</span><span class="mut">${esc(s.time)}, ${+s.dur} min</span></div><div class="mut">${esc(s.area)}</div><div class="row"><button data-id="${esc(s.id)}" data-st="done" class="${st==='done'?'go':''}">${st==='done'?'Done ✓':'Mark done'}</button><button data-id="${esc(s.id)}" data-st="skip">${st==='skip'?'Skipped':'Skip'}</button></div></div>`}).join(''):'<div class="card mut">Nothing planned for this day.</div>';
  $('quick').hidden=!!v;

  const live=S.sessions.filter(s=>s.repeat==='once'?s.date>=iso(today):!s.until);
  $('tpl').innerHTML=live.map(s=>`<div class="card ses" style="--c:${color(s.area)}"><div class="t">${esc(s.name)}</div><div class="mut">${esc(s.area)} · ${s.repeat==='once'?esc(s.date):s.days.map(i=>DN[i]).join(', ')} at ${esc(s.time)}, ${+s.dur} min</div><div class="row"><button data-edit="${esc(s.id)}">Edit</button><button data-rm="${esc(s.id)}">Delete</button></div></div>`).join('')||'<div class="mut">No sessions yet. Add your first one above.</div>';
  $('areas').innerHTML=[...new Set(['Study','Practice','Project','Exercise',...S.sessions.map(s=>s.area)])].map(a=>`<option value="${esc(a)}">`).join('');
  $('planList').innerHTML=[...S.plan].sort((a,b)=>a.from.localeCompare(b.from)).map(p=>`<div class="card"><div class="t">From ${esc(nice(parse(p.from)))}</div><div style="white-space:pre-wrap">${esc(p.text)}</div><button data-plan="${esc(p.from)}">Delete</button></div>`).join('');
  const q=$('search').value.toLowerCase();
  $('logList').innerHTML=[...S.logs].reverse().filter(x=>(x.topic+' '+x.text).toLowerCase().includes(q)).map(x=>`<div class="card"><div class="row between"><span class="t">${esc(x.topic)}</span><span class="mut">${esc(x.date)}</span></div><div style="white-space:pre-wrap">${esc(x.text)}</div><button data-log="${esc(x.id)}">Delete</button></div>`).join('')||'<div class="mut">No learnings yet.</div>';
  $('vacList').innerHTML=S.vacs.map((x,i)=>`<div class="card row between"><span><b>${esc(x.why||'Day off')}</b><br><span class="mut">${esc(x.from)} to ${esc(x.to)}</span></span><button data-vac="${i}">Delete</button></div>`).join('');
}
function tab(n){for(const t of['today','ses','plan','log','more'])$(t).hidden=t!==n;document.querySelectorAll('nav button').forEach(b=>b.setAttribute('aria-selected',b.dataset.tab===n));scrollTo(0,0)}
function repeatUI(){const once=$('sRepeat').value==='once';$('days').hidden=once;$('dateWrap').hidden=!once}
function resetForm(){editing=null;$('sForm').reset();$('formHead').textContent='Add a session';$('formMsg').textContent='';$('sDate').value=iso(view);$('sTime').value='19:00';$('sDur').value=45;document.querySelectorAll('#days input').forEach(c=>c.checked=+c.value===view.getDay());repeatUI()}
function sure(b){if(b.dataset.sure)return true;b.dataset.sure=1;b.textContent='Tap again to delete';return false}

document.addEventListener('click',e=>{
  const b=e.target.closest('button');if(!b)return;const d=b.dataset;
  if(d.tab)tab(d.tab);
  else if(d.st){const day=S.status[iso(view)]||={};day[d.id]=day[d.id]===d.st?'':d.st;save()}
  else if(d.edit){const s=S.sessions.find(s=>s.id===d.edit);editing=s.id;$('formHead').textContent='Edit session';$('sName').value=s.name;$('sArea').value=s.area;$('sRepeat').value=s.repeat;$('sTime').value=s.time;$('sDur').value=s.dur;$('sDate').value=s.date||iso(view);document.querySelectorAll('#days input').forEach(c=>c.checked=(s.days||[]).includes(+c.value));repeatUI();scrollTo(0,0)}
  else if(d.rm&&sure(b)){const s=S.sessions.find(s=>s.id===d.rm);if(s.repeat==='weekly')s.until=iso(add(new Date(),-1));else S.sessions=S.sessions.filter(x=>x!==s);save()}
  else if(d.plan&&sure(b)){S.plan=S.plan.filter(p=>p.from!==d.plan);save()}
  else if(d.log&&sure(b)){S.logs=S.logs.filter(x=>x.id!==d.log);save()}
  else if(d.vac&&sure(b)){S.vacs.splice(+d.vac,1);save()}
});
$('prev').onclick=()=>{view=add(view,-1);render()};$('next').onclick=()=>{view=add(view,1);render()};
$('quick').onclick=()=>{resetForm();$('sRepeat').value='once';repeatUI();tab('ses')};
$('clear').onclick=resetForm;$('sRepeat').onchange=repeatUI;$('search').oninput=render;
$('sForm').onsubmit=e=>{e.preventDefault();const repeat=$('sRepeat').value,days=[...document.querySelectorAll('#days input:checked')].map(c=>+c.value),date=$('sDate').value;
  if(repeat==='weekly'&&!days.length){$('formMsg').textContent='Pick at least one day.';return}
  if(repeat==='once'&&!date){$('formMsg').textContent='Pick a date.';return}
  const old=S.sessions.find(s=>s.id===editing),s={id:editing||uid(),name:$('sName').value.trim(),area:$('sArea').value.trim()||'Study',repeat,days,date,time:$('sTime').value,dur:+$('sDur').value,start:old?.start||iso(new Date())};
  if(old)S.sessions[S.sessions.indexOf(old)]=s;else S.sessions.push(s);save();resetForm();$('formMsg').textContent='Saved.'};
$('pForm').onsubmit=e=>{e.preventDefault();const from=$('pFrom').value;S.plan=[...S.plan.filter(p=>p.from!==from),{from,text:$('pText').value}];save();e.target.reset()};
$('lForm').onsubmit=e=>{e.preventDefault();S.logs.push({id:uid(),date:iso(new Date()),topic:$('lTopic').value,text:$('lText').value});save();e.target.reset()};
$('gForm').onsubmit=e=>{e.preventDefault();S.goal={name:$('gName').value.trim(),date:$('gDate').value};save()};
$('vForm').onsubmit=e=>{e.preventDefault();let a=$('vFrom').value,b=$('vTo').value;if(b<a)[a,b]=[b,a];S.vacs.push({from:a,to:b,why:$('vWhy').value});save();e.target.reset()};

function download(name,text,type){const a=document.createElement('a');a.href=URL.createObjectURL(new Blob([text],{type}));a.download=name;document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(a.href),10000)}
$('export').onclick=()=>download('dayplan-backup-'+iso(new Date())+'.json',JSON.stringify(S),'application/json');
$('import').onchange=async e=>{const f=e.target.files[0];e.target.value='';if(!f)return;
  try{const x=JSON.parse(await f.text());
    if(!x.goal||!['sessions','logs','vacs','plan'].every(k=>Array.isArray(x[k])))throw 0;
    if(!x.sessions.every(s=>s.id&&typeof s.time==='string'&&Array.isArray(s.days)&&+s.dur>0))throw 0;
    if((S.sessions.length||S.logs.length)&&!confirm('Replace everything on this phone with this file?'))return;
    x.sessions.forEach(s=>{s.dur=+s.dur;s.start||=iso(new Date())});S={...empty(),...x};$('gName').value=S.goal.name;$('gDate').value=S.goal.date;save();$('backupMsg').textContent='Restored.'}
  catch(err){$('backupMsg').textContent='That file is not a DayPlan backup.'}};
$('ics').onclick=()=>{const out=['BEGIN:VCALENDAR','VERSION:2.0','PRODID:-//DayPlan//EN'],stamp=new Date().toISOString().replace(/[-:]|\.\d+/g,''),txt=s=>String(s).replace(/[\\;,]/g,'\\$&').replace(/\r?\n/g,' ');
  const f=x=>iso(x).replace(/-/g,'')+'T'+pad(x.getHours())+pad(x.getMinutes())+'00';let n=0;
  for(let i=0;i<28;i++){const d=add(new Date(),i);for(const s of on(d)){const[h,m]=s.time.split(':').map(Number),a=new Date(d.getFullYear(),d.getMonth(),d.getDate(),h,m);n++;
    out.push('BEGIN:VEVENT','UID:'+s.id+'-'+iso(d)+'@dayplan','DTSTAMP:'+stamp,'DTSTART:'+f(a),'DTEND:'+f(new Date(a.getTime()+s.dur*6e4)),'SUMMARY:'+txt(s.name),'BEGIN:VALARM','ACTION:DISPLAY','DESCRIPTION:'+txt(s.name),'TRIGGER:-PT5M','END:VALARM','END:VEVENT')}}
  if(!n){$('alarmMsg').textContent='No sessions in the next 28 days to export.';return}
  out.push('END:VCALENDAR');download('dayplan.ics',out.join('\r\n'),'text/calendar')};

function ring(){const o=actx.createOscillator(),g=actx.createGain();o.frequency.value=880;g.gain.value=.2;o.connect(g).connect(actx.destination);o.start();o.stop(actx.currentTime+.35)}
function stop(){clearInterval(beep);beep=null;$('banner').hidden=true}
$('stop').onclick=stop;
$('arm').onclick=()=>{actx||=new AudioContext();actx.resume();ring();$('arm').textContent='Alarm sound on';$('alarmMsg').textContent='You should have heard a beep. Keep DayPlan open and the volume up. Turn this on again after reopening the app.'};
setInterval(()=>{const n=new Date(),t=pad(n.getHours())+':'+pad(n.getMinutes());for(const s of on(n)){const k=iso(n)+s.id+t;if(s.time===t&&!rang[k]){rang[k]=1;$('bText').textContent='Time for '+s.name;$('banner').hidden=false;if(actx&&!beep){beep=setInterval(ring,900);setTimeout(()=>{clearInterval(beep);beep=null},60000)}}}},10000);
let seen=iso(new Date());document.addEventListener('visibilitychange',()=>{if(!document.hidden&&iso(new Date())!==seen){seen=iso(new Date());view=new Date();render()}});

$('days').innerHTML=DN.map((n,i)=>`<label><input type="checkbox" value="${i}">${n}</label>`).join('');
load();$('gName').value=S.goal.name;$('gDate').value=S.goal.date;resetForm();tab('today');render();
navigator.storage?.persist?.();
if('serviceWorker'in navigator)navigator.serviceWorker.register('sw.js');
