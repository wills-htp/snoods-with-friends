// Pods: a group's own cast of snoods and its own score board. Every pod is private:
// getting in takes the invite link (#pod=CODE) plus the pod password, once per phone. No accounts.
let POD=null,LOCKED=null;
// this phone's secret key for its pods: never logged, the database only keeps a hash of it
const KEY=(()=>{const mk=()=>[...crypto.getRandomValues(new Uint8Array(24))].map(v=>v.toString(16).padStart(2,'0')).join('');
  try{let k=localStorage.getItem('swf-key');if(!k||k.length<40){k=mk();localStorage.setItem('swf-key',k)}return k}catch(e){return mk()}})();
const PODS_KEY='swf-pods',CUR_KEY='swf-cur',podCache=c=>'swf-pod-'+c;
const LAV_ROOF=ROOF_MSGS.slice();
async function rpc(fn,args){
  if(!SUPA)throw new Error('Pods need the online database (see config.js)');
  const r=await fetch(SUPABASE_URL+'/rest/v1/rpc/'+fn,{method:'POST',headers:{...sbH,'Content-Type':'application/json'},body:JSON.stringify(args)});
  const t=await r.text();let j=null;try{j=t?JSON.parse(t):null}catch(e){}
  if(!r.ok){const m=j&&j.message||('Error '+r.status);throw new Error(/function .* does not exist|Could not find the function/i.test(m)?'Pods aren’t set up in the database yet (run pods.sql)':m)}
  return j;
}
const codeOf=s=>{const m=String(s||'').match(/pod=([a-z0-9]{6,16})/i)||String(s||'').trim().match(/^([a-z0-9]{6,16})$/i);return m?m[1].toLowerCase():null};
const podLink=()=>location.origin+location.pathname+'#pod='+POD.code;
function myPods(){return lsGet(PODS_KEY,[]).filter(p=>p&&typeof p.code==='string'&&typeof p.name==='string')}
function remember(p){const a=myPods().filter(x=>x.code!==p.code);a.unshift({code:p.code,name:String(p.name).slice(0,40)});lsSet(PODS_KEY,a.slice(0,20));lsSet(CUR_KEY,p.code)}
function forget(code){lsSet(PODS_KEY,myPods().filter(x=>x.code!==code));try{localStorage.removeItem(podCache(code))}catch(e){}if(lsGet(CUR_KEY,null)===code)lsSet(CUR_KEY,null)}

function setCast(list,lavender){
  TOONS.length=0;TOONS.push(...list);COLORS.length=0;COLORS.push(...list.map(t=>t.color));NAMES.length=0;NAMES.push(...list.map(t=>t.name));
  LAV.on=!!lavender;SPECIAL.G=LAV.on?'Gilles':'Zapper';SPECIAL_TIP.G=LAV.on?'Line of flight: tears a jagged path up through 5 to 10 guys':'Zaps a jagged path up through 5 to 10 pieces, any color';
  ROOF_MSGS.length=0;ROOF_MSGS.push(...(LAV.on?LAV_ROOF:['Pop pop pop','Hi Mom','Bank it!','Snoods with Friends','Aim higher'].concat(POD?['Go '+POD.name]:[])));
  for(const k in sprites)delete sprites[k];cast();
}
function applyPod(){
  if(!POD){setCast(THEMES.mix.list.slice(),false);LB.all=sortTrim(lsGet(LSK,[]));LB.week=[];podUI();renderLB();return}
  const members=(Array.isArray(POD.members)?POD.members:[]).map(m=>{const t=frClean({...(m.toon||{}),name:m.name});t.mid=m.id;t.mine=!!m.mine;return t});
  const real=(POD.preset==='lavender'?LAVENDER.slice():[]).concat(members);
  const stand=(THEMES[POD.theme]||THEMES.animals).list;
  setCast(real.concat(stand.slice(0,Math.max(0,8-real.length))),POD.preset==='lavender');
  const rows=a=>sortTrim((Array.isArray(a)?a:[]).map(x=>({name:String(x.name||''),score:Number(x.score)||0,at:Date.parse(x.created_at)||0})));
  LB.all=rows(POD.all);LB.week=rows(POD.week);podUI();renderLB();
}
function podUI(){
  const real=TOONS.filter(t=>!t.filler).length;
  $('podChip').textContent=POD?POD.name+' ▾':'Pods ▾';
  $('startPod').hidden=!!POD;$('invite').hidden=!POD;document.querySelectorAll('.addfriend').forEach(b=>b.hidden=!POD);
  $('go').classList.toggle('ghost',!POD);
  $('lbTabs').hidden=!POD;$('castH').textContent=POD?'In '+POD.name:'Stand-ins';
  $('castNote').textContent=POD?(real<8?'Stand-ins hold the spots until the pod has 8 snoods of its own. ':'')+'Each level picks a lineup, up to 8 faces at once. Specials join from level 2.':'Start a pod to play with your own people.';
  if(state==='menu'){
    $('ovT').textContent=POD?POD.name:'Snoods with Friends';
    $('ovP').textContent=!POD?'Turn your people into snoods. Start a pod, send the link to your family or friends, and fight for the high score.'
      :POD.justJoined?'You’re in! Make your snood so everyone can pop you.'
      :!real?'No snoods yet. Make one from a photo, then invite your people.'
      :'Drag to aim, let go to launch. Match 3 or more of the same face to pop them.';
    $('go').textContent=POD?'Play':'Just play';
  }
  if(!$('pp').hidden)ppRender();
}
async function openPod(code,opts={}){
  try{
    const p=await rpc('get_pod',{p_code:code,p_key:KEY});
    if(!p){forget(code);if(opts.fromLink)toast('That pod link doesn’t work. Ask for a new one?');if(POD&&POD.code===code)noPod();else applyPod();return false}
    if(p.locked){
      // not joined on this phone (or the owner locked everyone out): ask for the password
      try{localStorage.removeItem(podCache(code))}catch(e){}
      if(POD&&POD.code===code)noPod();
      lockOpen(code,myPods().some(x=>x.code===code));return false}
    const isNew=!myPods().some(x=>x.code===p.code);
    if(opts.keepJoined&&POD&&POD.code===p.code)p.justJoined=POD.justJoined;else p.justJoined=!!(opts.joined&&!p.owner);
    const switched=!POD||POD.code!==p.code;
    POD=p;remember(p);
    if(switched&&state!=='play'){state='menu';grid=null;$('hsForm').hidden=true;LB.pending=0;$('ov').hidden=false;document.body.classList.remove('playing')}
    lsSet(podCache(p.code),{...p,justJoined:false});
    if(location.hash!=='#pod='+p.code)history.replaceState(null,'','#pod='+p.code);
    if(isNew&&opts.joined)track('join','');
    applyPod();return true;
  }catch(e){
    const c=lsGet(podCache(code),null);
    if(c&&(!POD||POD.code!==code)){POD=c;applyPod()}
    toast(c?'Offline: showing saved pod. '+e.message:e.message);return false;
  }
}
const reloadPod=()=>POD?openPod(POD.code,{keepJoined:true}):Promise.resolve();
function noPod(){POD=null;if(state!=='play'){state='menu';grid=null;$('hsForm').hidden=true}lsSet(CUR_KEY,null);history.replaceState(null,'',location.pathname+location.search);applyPod()}

// the password screen for a pod this phone hasn't joined yet
function lockOpen(code,wasIn){LOCKED=code;$('lock').hidden=false;$('lock-pass').value='';
  $('lock-msg').textContent=wasIn?'This pod’s password changed. Ask the person who started it for the new one.':'';
  setTimeout(()=>{try{$('lock-pass').focus()}catch(e){}},50)}
$('lock-form').addEventListener('submit',async e=>{e.preventDefault();const pass=$('lock-pass').value;if(!pass.trim()||!LOCKED)return;
  const b=$('lock-form').querySelector('button');b.disabled=true;$('lock-msg').textContent='';
  try{const ok=await rpc('join_pod',{p_code:LOCKED,p_pass:pass,p_key:KEY});
    if(!ok){$('lock-msg').textContent='That’s not the password. Check with whoever invited you.';$('lock-pass').select()}
    else{const c=LOCKED;LOCKED=null;$('lock').hidden=true;await openPod(c,{joined:true})}}
  catch(err){$('lock-msg').textContent=err.message}
  b.disabled=false});
$('lock-cancel').addEventListener('click',()=>{forget(LOCKED);LOCKED=null;$('lock').hidden=true;if(!POD)noPod()});

let toastT=0;
function toast(m){const t=$('toast');t.textContent=m;t.hidden=false;clearTimeout(toastT);toastT=setTimeout(()=>t.hidden=true,4000)}
async function invite(){
  if(!POD)return;const url=podLink(),text='Come play Snoods with Friends in our pod! Ask me for the pod password.';
  if(navigator.share){try{await navigator.share({title:'Snoods with Friends',text,url});toast('Remember to tell them the pod password.');return}catch(e){if(e&&e.name==='AbortError')return}}
  try{await navigator.clipboard.writeText(text+' '+url);toast('Invite link copied! Tell them the password yourself.')}catch(e){ppOpen();$('pp-link').select()}
}

// the Pods panel: this pod's snoods, settings for whoever started it, switching, starting and joining
function ppOpen(){$('pp').hidden=false;$('pp-msg').textContent='';ppRender()}
function twoTap(b,label,fn){b.addEventListener('click',async()=>{if(b.dataset.sure!=='1'){b.dataset.sure='1';b.textContent=label;return}b.disabled=true;await fn();b.disabled=false})}
function ppRender(){
  $('pp-cur').hidden=!POD;$('pp-owner').hidden=!(POD&&POD.owner);
  if(POD){$('pp-name').textContent=POD.name;$('pp-link').value=podLink();
    $('pp-devices').textContent=POD.devices?'Joined on '+POD.devices+(POD.devices===1?' phone':' phones')+'.':'';
    $('pp-leave').textContent=POD.owner?'Forget this pod on this phone':'Leave this pod';
    const box=$('pp-members');box.textContent='';const ms=Array.isArray(POD.members)?POD.members:[];
    if(POD.preset==='lavender'){const n=document.createElement('p');n.className='ed-small';n.textContent='The whole Lavender crew is built in. Snoods added here join them.';box.appendChild(n)}
    if(!ms.length&&POD.preset!=='lavender'){const n=document.createElement('p');n.className='ed-small';n.textContent='No snoods yet.';box.appendChild(n)}
    ms.forEach(m=>{const row=document.createElement('div');row.className='ed-row';
      const c=document.createElement('canvas');c.width=c.height=80;drawToon(c.getContext('2d'),40,42,62,frClean({...(m.toon||{}),name:m.name}));
      const n=document.createElement('span');n.textContent=m.name+(m.mine?' (made on this phone)':'');row.append(c,n);
      if(m.mine||POD.owner){const b=document.createElement('button');b.type='button';b.className='ghost';b.textContent='Remove';
        twoTap(b,'Sure?',async()=>{try{await rpc('remove_member',{p_code:POD.code,p_id:m.id,p_key:KEY});await reloadPod()}catch(e){$('pp-msg').textContent=e.message}});
        row.appendChild(b)}
      box.appendChild(row)})}
  const del=$('pp-delete');del.dataset.sure='';del.textContent='Delete this pod';
  const list=$('pp-list');list.textContent='';const mine=myPods().filter(p=>!POD||p.code!==POD.code);
  $('pp-otherwrap').hidden=!mine.length;
  mine.forEach(p=>{const row=document.createElement('div');row.className='ed-row';const n=document.createElement('span');n.textContent=p.name;
    const go=document.createElement('button');go.type='button';go.textContent='Open';go.addEventListener('click',async()=>{go.disabled=true;$('pp').hidden=true;if(!await openPod(p.code)){go.disabled=false}});
    const x=document.createElement('button');x.type='button';x.className='ghost';x.textContent='Forget';x.title='Remove from this phone (the pod itself stays)';
    x.addEventListener('click',()=>{forget(p.code);ppRender()});
    row.append(n,go,x);list.appendChild(row)});
}
$('pp-new').addEventListener('submit',async e=>{e.preventDefault();const name=$('pp-newname').value.trim(),pass=$('pp-newpass').value;
  if(!name){$('pp-newname').focus();return}if(pass.trim().length<4){$('pp-msg').textContent='Pick a pod password, at least 4 letters or numbers.';$('pp-newpass').focus();return}
  const b=$('pp-new').querySelector('button');b.disabled=true;$('pp-msg').textContent='';
  try{const code=await rpc('create_pod',{p_name:name,p_pass:pass,p_key:KEY,p_theme:$('pp-theme').value});track('pod','');$('pp-newname').value='';$('pp-newpass').value='';
    if(await openPod(code)){$('pp').hidden=true;toast('Pod started! Make your snood, then invite your people.');frOpen()}}
  catch(err){$('pp-msg').textContent=err.message}b.disabled=false});
$('pp-join').addEventListener('submit',async e=>{e.preventDefault();const code=codeOf($('pp-code').value);
  if(!code){$('pp-msg').textContent='Paste the whole invite link, or just the code after pod=';return}
  $('pp-code').value='';$('pp').hidden=true;await openPod(code,{fromLink:true})});
$('pp-leave').addEventListener('click',async()=>{if(!POD)return;const c=POD.code;
  if(!POD.owner){try{await rpc('leave_pod',{p_code:c,p_key:KEY})}catch(e){}}
  forget(c);noPod();ppRender()});
$('pp-pass').addEventListener('submit',async e=>{e.preventDefault();const pass=$('pp-newpass2').value,kick=$('pp-kick').checked;
  if(pass.trim().length<4){$('pp-msg').textContent='The password needs at least 4 letters or numbers.';return}
  try{await rpc('set_pod_pass',{p_code:POD.code,p_key:KEY,p_pass:pass,p_kick:kick});$('pp-newpass2').value='';$('pp-kick').checked=false;
    await reloadPod();toast(kick?'New password set. Everyone else needs it to get back in.':'New password set. Phones already in stay in.')}
  catch(err){$('pp-msg').textContent=err.message}});
twoTap($('pp-delete'),'Tap again: delete everything',async()=>{const c=POD.code;
  try{await rpc('delete_pod',{p_code:c,p_key:KEY});forget(c);$('pp').hidden=true;noPod();toast('Pod deleted, with all its snoods and scores.')}
  catch(err){$('pp-msg').textContent=err.message}});
$('pp-copy').addEventListener('click',async()=>{try{await navigator.clipboard.writeText($('pp-link').value);toast('Link copied! Tell them the password yourself.')}catch(e){$('pp-link').select()}});
$('pp-close').addEventListener('click',()=>$('pp').hidden=true);
$('podChip').addEventListener('click',ppOpen);
$('startPod').addEventListener('click',()=>{ppOpen();setTimeout(()=>$('pp-newname').focus(),50)});
$('invite').addEventListener('click',invite);
window.addEventListener('hashchange',()=>{const c=codeOf(location.hash);if(c&&(!POD||POD.code!==c))openPod(c,{fromLink:true})});
setInterval(()=>{if(POD&&!$('ov').hidden&&!document.hidden)reloadPod()},30000);

// start: the pod in the link, else the last one used on this phone
{const fromLink=codeOf(location.hash),last=lsGet(CUR_KEY,null),code=fromLink||last;
  if(code){const c=lsGet(podCache(code),null);if(c){POD=c;applyPod()}else applyPod();openPod(code,{fromLink:!!fromLink})}else applyPod()}
