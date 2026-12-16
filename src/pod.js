// Pods: a group's own cast of snoods and its own score board, shared by invite link (#pod=CODE).
// No accounts: having the link is what lets you in. This phone remembers the pods it has opened.
let POD=null;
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
  if(!POD){setCast(SAMPLES.slice(),false);LB.all=sortTrim(lsGet(LSK,[]));LB.week=[];podUI();renderLB();return}
  const members=(Array.isArray(POD.members)?POD.members:[]).map(m=>{const t=frClean({...(m.toon||{}),name:m.name});t.mid=m.id;t.mine=!!m.mine;return t});
  const real=(POD.preset==='lavender'?LAVENDER.slice():[]).concat(members);
  setCast(real.concat(SAMPLES.slice(0,Math.max(0,8-real.length))),POD.preset==='lavender');
  const rows=a=>sortTrim((Array.isArray(a)?a:[]).map(x=>({name:String(x.name||''),score:Number(x.score)||0,at:Date.parse(x.created_at)||0})));
  LB.all=rows(POD.all);LB.week=rows(POD.week);podUI();renderLB();
}
function podUI(){
  const real=TOONS.filter(t=>!t.filler).length;
  $('podChip').textContent=POD?POD.name+' ▾':'Pods ▾';
  $('startPod').hidden=!!POD;$('invite').hidden=!POD;document.querySelectorAll('.addfriend').forEach(b=>b.hidden=!POD);
  $('go').classList.toggle('ghost',!POD);
  $('lbTabs').hidden=!POD;$('castH').textContent=POD?'In '+POD.name:'Sample snoods';
  $('castNote').textContent=POD?(real<8?'Sample snoods fill in until the pod has 8 of its own. ':'')+'Each level picks a lineup, up to 8 faces at once. Specials join from level 2.':'Start a pod to play with your own people.';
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
    const p=await rpc('get_pod',{p_code:code,p_sid:SID});
    if(!p){forget(code);if(opts.fromLink)toast('That pod link doesn’t work. Ask for a new one?');if(POD&&POD.code===code)POD=null;applyPod();return false}
    const isNew=!myPods().some(x=>x.code===p.code);
    if(opts.keepJoined&&POD&&POD.code===p.code)p.justJoined=POD.justJoined;else p.justJoined=!!(opts.fromLink&&isNew&&!p.owner);
    const switched=!POD||POD.code!==p.code;
    POD=p;remember(p);
    if(switched&&state!=='play'){state='menu';grid=null;$('hsForm').hidden=true;LB.pending=0;$('ov').hidden=false;document.body.classList.remove('playing')}lsSet(podCache(p.code),{...p,justJoined:false});
    if(location.hash!=='#pod='+p.code)history.replaceState(null,'','#pod='+p.code);
    if(isNew&&opts.fromLink)track('join',p.name);
    applyPod();return true;
  }catch(e){
    const c=lsGet(podCache(code),null);
    if(c&&(!POD||POD.code!==code)){POD=c;applyPod()}
    toast(c?'Offline: showing saved pod. '+e.message:e.message);return false;
  }
}
const reloadPod=()=>POD?openPod(POD.code,{keepJoined:true}):Promise.resolve();
function noPod(){POD=null;if(state!=='play'){state='menu';grid=null;$('hsForm').hidden=true}lsSet(CUR_KEY,null);history.replaceState(null,'',location.pathname+location.search);applyPod()}

let toastT=0;
function toast(m){const t=$('toast');t.textContent=m;t.hidden=false;clearTimeout(toastT);toastT=setTimeout(()=>t.hidden=true,3500)}
async function invite(){
  if(!POD)return;const url=podLink(),text='Come play Snoods with Friends in our pod “'+POD.name+'”. Make your snood and try to beat my score!';
  if(navigator.share){try{await navigator.share({title:'Snoods with Friends',text,url});return}catch(e){if(e&&e.name==='AbortError')return}}
  try{await navigator.clipboard.writeText(text+' '+url);toast('Invite link copied! Paste it in your group chat.')}catch(e){ppOpen();$('pp-link').select()}
}

// the Pods panel: this pod's snoods, switching pods, starting and joining
function ppOpen(){$('pp').hidden=false;$('pp-msg').textContent='';ppRender()}
function ppRender(){
  $('pp-cur').hidden=!POD;
  if(POD){$('pp-name').textContent=POD.name;$('pp-link').value=podLink();
    const box=$('pp-members');box.textContent='';const ms=Array.isArray(POD.members)?POD.members:[];
    if(POD.preset==='lavender'){const n=document.createElement('p');n.className='ed-small';n.textContent='The whole Lavender crew is built in. Snoods added here join them.';box.appendChild(n)}
    if(!ms.length&&POD.preset!=='lavender'){const n=document.createElement('p');n.className='ed-small';n.textContent='No snoods yet.';box.appendChild(n)}
    ms.forEach(m=>{const row=document.createElement('div');row.className='ed-row';
      const c=document.createElement('canvas');c.width=c.height=80;drawToon(c.getContext('2d'),40,42,62,frClean({...(m.toon||{}),name:m.name}));
      const n=document.createElement('span');n.textContent=m.name+(m.mine?' (made on this phone)':'');row.append(c,n);
      if(m.mine||POD.owner){const b=document.createElement('button');b.type='button';b.className='ghost';b.textContent='Remove';
        b.addEventListener('click',async()=>{if(b.dataset.sure!=='1'){b.dataset.sure='1';b.textContent='Sure?';return}
          b.disabled=true;try{await rpc('remove_member',{p_code:POD.code,p_id:m.id,p_sid:SID});await reloadPod()}catch(e){$('pp-msg').textContent=e.message;b.disabled=false}});
        row.appendChild(b)}
      box.appendChild(row)})}
  const list=$('pp-list');list.textContent='';const mine=myPods().filter(p=>!POD||p.code!==POD.code);
  $('pp-otherwrap').hidden=!mine.length;
  mine.forEach(p=>{const row=document.createElement('div');row.className='ed-row';const n=document.createElement('span');n.textContent=p.name;
    const go=document.createElement('button');go.type='button';go.textContent='Open';go.addEventListener('click',async()=>{go.disabled=true;if(await openPod(p.code))$('pp').hidden=true;else{go.disabled=false;ppRender()}});
    const x=document.createElement('button');x.type='button';x.className='ghost';x.textContent='Forget';x.title='Remove from this phone (the pod itself stays)';
    x.addEventListener('click',()=>{forget(p.code);ppRender()});
    row.append(n,go,x);list.appendChild(row)});
}
$('pp-new').addEventListener('submit',async e=>{e.preventDefault();const name=$('pp-newname').value.trim();if(!name){$('pp-newname').focus();return}
  const b=$('pp-new').querySelector('button');b.disabled=true;$('pp-msg').textContent='';
  try{const code=await rpc('create_pod',{p_name:name,p_sid:SID});track('pod','new: '+name);$('pp-newname').value='';
    if(await openPod(code)){$('pp').hidden=true;toast('Pod started! Make your snood, then invite your people.');frOpen()}}
  catch(err){$('pp-msg').textContent=err.message}b.disabled=false});
$('pp-join').addEventListener('submit',async e=>{e.preventDefault();const code=codeOf($('pp-code').value);
  if(!code){$('pp-msg').textContent='Paste the whole invite link, or just the code after pod=';return}
  if(await openPod(code,{fromLink:true})&&POD&&POD.code===code){$('pp-code').value='';$('pp').hidden=true}else $('pp-msg').textContent='Couldn’t find that pod.'});
$('pp-leave').addEventListener('click',()=>{if(POD){forget(POD.code);noPod();ppRender()}});
$('pp-copy').addEventListener('click',async()=>{try{await navigator.clipboard.writeText($('pp-link').value);toast('Link copied!')}catch(e){$('pp-link').select()}});
$('pp-close').addEventListener('click',()=>$('pp').hidden=true);
$('podChip').addEventListener('click',ppOpen);
$('startPod').addEventListener('click',()=>{ppOpen();setTimeout(()=>$('pp-newname').focus(),50)});
$('invite').addEventListener('click',invite);
window.addEventListener('hashchange',()=>{const c=codeOf(location.hash);if(c&&(!POD||POD.code!==c))openPod(c,{fromLink:true})});
setInterval(()=>{if(POD&&!$('ov').hidden&&!document.hidden)reloadPod()},30000);

// start: the pod in the link, else the last one used on this phone
{const fromLink=codeOf(location.hash),last=lsGet(CUR_KEY,null),code=fromLink||last;
  if(code){const c=lsGet(podCache(code),null);if(c){POD=c;applyPod()}else applyPod();openPod(code,{fromLink:!!fromLink})}else applyPod()}
