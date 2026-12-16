// Accounts, players and pods.
// Grown-ups sign in with an emailed one-time code. Kids are nickname-only players on a grown-up's account.
// Pods are private: you get in by an invite to your grown-up's email. Snoods of people need that person's OK.
const AUTH_KEY='swf-auth',PLAYER_KEY='swf-player',PODK=p=>'swf-pod-'+p,PEND_KEY='swf-pending';
let AUTH=lsGet(AUTH_KEY,null),ME=null,PLAYER=null,POD=null;
const LAV_ROOF=ROOF_MSGS.slice();
const BASE=location.origin+location.pathname;

// ---------- talking to Supabase ----------
async function authCall(path,body,bearer){
  const r=await fetch(SUPABASE_URL+'/auth/v1/'+path,{method:'POST',headers:{...sbH,'Content-Type':'application/json',...(bearer?{Authorization:'Bearer '+bearer}:{})},body:JSON.stringify(body||{})});
  const j=await r.json().catch(()=>null);
  if(!r.ok)throw new Error(j&&(j.msg||j.error_description||j.message)||('Error '+r.status));
  return j;
}
function setAuth(j){AUTH={at:j.access_token,rt:j.refresh_token,exp:Date.now()+(Number(j.expires_in)||3600)*1000};lsSet(AUTH_KEY,AUTH)}
async function freshAuth(){
  if(!AUTH||AUTH.exp-Date.now()>60000)return;
  try{setAuth(await authCall('token?grant_type=refresh_token',{refresh_token:AUTH.rt}))}catch(e){signedOut();throw new Error('Please sign in again')}
}
async function rpc(fn,args){
  if(!SUPA)throw new Error('Pods need the online database (see config.js)');
  if(!AUTH)throw new Error('Please sign in');
  await freshAuth();
  const r=await fetch(SUPABASE_URL+'/rest/v1/rpc/'+fn,{method:'POST',headers:{...sbH,Authorization:'Bearer '+AUTH.at,'Content-Type':'application/json'},body:JSON.stringify(args||{})});
  const t=await r.text();let j=null;try{j=t?JSON.parse(t):null}catch(e){}
  if(r.status===401){signedOut();throw new Error('Please sign in again')}
  if(!r.ok){const m=j&&j.message||('Error '+r.status);throw new Error(/function .* does not exist|Could not find the function/i.test(m)?'Pods aren’t set up in the database yet (run pods.sql)':m)}
  return j;
}
function signedOut(){AUTH=null;ME=null;PLAYER=null;POD=null;try{localStorage.removeItem(AUTH_KEY)}catch(e){}applyPod()}

// ---------- links: #pod=CODE opens a pod, #invite=TOKEN is an invite, #access_token=... is a sign-in link ----------
const codeOf=s=>{const m=String(s||'').match(/pod=([a-z0-9]{6,16})/i);return m?m[1].toLowerCase():null};
const invOf=s=>{const m=String(s||'').match(/invite=([a-z0-9]{10,24})/i);return m?m[1].toLowerCase():null};
function setHash(h){history.replaceState(null,'',h?'#'+h:location.pathname+location.search)}

// ---------- the cast ----------
function setCast(list,lavender){
  TOONS.length=0;TOONS.push(...list);COLORS.length=0;COLORS.push(...list.map(t=>t.color));NAMES.length=0;NAMES.push(...list.map(t=>t.name));
  LAV.on=!!lavender;SPECIAL.G=LAV.on?'Gilles':'Zapper';SPECIAL_TIP.G=LAV.on?'Line of flight: tears a jagged path up through 5 to 10 guys':'Zaps a jagged path up through 5 to 10 pieces, any color';
  ROOF_MSGS.length=0;ROOF_MSGS.push(...(LAV.on?LAV_ROOF:['Pop pop pop','Hi Mom','Bank it!','Snoods with Friends','Aim higher'].concat(POD?['Go '+POD.name]:[])));
  for(const k in sprites)delete sprites[k];cast();
}
function podToons(){return (POD&&Array.isArray(POD.snoods)?POD.snoods:[]).map(s=>{const t=frClean({...(s.toon||{}),kind:s.kind==='person'?'':s.kind,name:s.name});t.sid=s.id;return t})}
function applyPod(){
  if(!POD){setCast(THEMES.mix.list.slice(),false);LB.all=sortTrim(lsGet(LSK,[]));LB.week=[];podUI();renderLB();return}
  const own=podToons(),lav=POD.theme==='lavender',real=lav?LAVENDER.concat(own):own,stand=lav?[]:(THEMES[POD.theme]||THEMES.animals).list;
  setCast(real.concat(stand.slice(0,Math.max(0,8-real.length))),lav);
  const rows=a=>sortTrim((Array.isArray(a)?a:[]).map(x=>({name:String(x.name||''),score:Number(x.score)||0,at:Date.parse(x.created_at)||0})));
  LB.all=rows(POD.all);LB.week=rows(POD.week);podUI();renderLB();
}
function inboxCount(){return ME?(ME.invites||[]).length+(ME.approvals||[]).length+(ME.reports||[]).length+(ME.requests||[]).length:0}
const WAIT_MSG='Asked the pod’s host to let you in. You’ll be in the pod once they say OK.';

// ---------- parent check: when a kid is playing, grown-up things need an answer a young kid won't know ----------
// The grown-up types the email this account signs in with. Three wrong tries locks it for 5 minutes.
let GATE=null,gateOK=0,gateBad=0,gateLock=0;
function gate(fn){
  if(!PLAYER||!PLAYER.kid||!ME||Date.now()-gateOK<120000)return fn();
  GATE={fn};$('gate-a').value='';$('gate-msg').textContent='';gateLockUI();$('gate').hidden=false;
  setTimeout(()=>{try{$('gate-a').focus()}catch(e){}},50);
}
function gateLockUI(){const left=gateLock-Date.now(),b=$('gate-f').querySelector('button');
  if(left>0){$('gate-msg').textContent='Too many tries. Ask a grown-up, or try again in '+Math.ceil(left/60000)+' min.';$('gate-a').disabled=b.disabled=true}
  else{$('gate-a').disabled=b.disabled=false}}
$('gate-f').addEventListener('submit',e=>{e.preventDefault();if(!GATE||Date.now()<gateLock)return;
  if($('gate-a').value.trim().toLowerCase()===String(ME.email||'').toLowerCase()){const f=GATE.fn;GATE=null;gateOK=Date.now();gateBad=0;$('gate').hidden=true;f()}
  else{gateOK=0;gateBad++;$('gate-a').value='';
    if(gateBad>=3){gateBad=0;gateLock=Date.now()+300000;gateLockUI()}else $('gate-msg').textContent='That’s not it. Ask a grown-up!'}});
$('gate-close').addEventListener('click',()=>{GATE=null;$('gate').hidden=true});
function chips(){
  $('podChip').textContent=POD?POD.name+' ▾':'Pods ▾';$('podChip').hidden=!PLAYER;
  const a=$('acctChip');a.textContent=PLAYER?PLAYER.nick+' ▾':AUTH?'Players ▾':'Sign in';
  const n=inboxCount();if(n){const b=document.createElement('span');b.className='badge';b.textContent=n;a.appendChild(b)}
}
function podUI(){
  chips();
  const real=TOONS.filter(t=>!t.filler).length,mine=POD&&PLAYER&&(POD.snoods||[]).some(s=>s.kind==='person'&&s.of===PLAYER.id);
  $('startPod').hidden=!!POD;$('startPod').textContent=AUTH?'Start a pod':'Sign in';
  // what to make next: themselves first, then enough snoods to replace the stand-ins
  const left=POD&&POD.theme!=='lavender'?Math.max(0,8-real):0,others=POD&&PLAYER?(POD.players||[]).filter(p=>p.id!==PLAYER.id&&(p.mine||p.consent)):[];
  const mk=!!POD&&!!PLAYER&&(!mine||left>0);$('mkrow').hidden=!mk;
  if(mk){$('mkNote').textContent=!mine?'You’re not in the game yet! Make your snood:':left+' stand-in'+(left>1?'s':'')+' left. Make snoods to replace '+(left>1?'them':'it')+':';
    document.querySelector('[data-mk=me]').hidden=!!mine;document.querySelector('[data-mk=other]').hidden=!others.length}
  $('invite').hidden=!POD;document.querySelectorAll('.addfriend').forEach(b=>b.hidden=!POD||(mk&&!!b.closest('.ov')));
  $('go').classList.toggle('ghost',!POD);
  $('lbTabs').hidden=!POD;$('castH').textContent=POD?'In '+POD.name:'Stand-ins';
  $('castNote').textContent=POD?(real<8&&POD.theme!=='lavender'?'Stand-ins hold the spots until the pod has 8 snoods of its own. ':'')+'Each level picks a lineup, up to 8 faces at once. Specials join from level 2.':'Start a pod to play with your own people.';
  if(state==='menu'){
    $('ovT').textContent=POD?POD.name:'Snoods with Friends';
    $('ovP').textContent=!POD?(AUTH?'Start a pod, or open an invite someone sent you.':'Turn your people into snoods. Start a pod, invite your family or friends, and fight for the high score.')
      :!mine?'Playing as '+PLAYER.nick+'.'
      :'Playing as '+PLAYER.nick+'. Drag to aim, let go to launch.';
    $('go').textContent=POD?'Play':'Just play';
  }
  if(!$('pp').hidden)ppRender();
  if(!$('acct').hidden)acRender();
}

// ---------- signing in ----------
// Neutral age question: nothing hints at the answer that lets you in. Under 13 can't make an account;
// this device remembers that for a day so picking another year doesn't work. The year itself is never stored or sent.
const AGE_KEY='swf-u13',KIDFLOW_KEY='swf-kidflow';
// The kid typed their grown-up's email and the grown-up gave them the code: that's the grown-up's OK.
// The kid picks a nickname; the grown-up's account gets a grown-up player (if new) and the kid as a kid player,
// and any invite the kid opened is accepted for the kid only, with snoods-of-them off until the grown-up says OK.
async function kidSetup(){await loadMe();const has=(ME&&ME.players||[]).length>0,kids=(ME&&ME.players||[]).filter(p=>p.kid);
  $('ks-grow').hidden=has;$('ks-gname').value='';$('ks-nick').value='';$('ks-msg').textContent='';
  // kids already on this account: tap your name to come back, nothing to type
  const kb=$('ks-kids');kb.textContent='';kids.forEach(k=>kb.appendChild(btn(k.nick,'',()=>kidGo(k))));
  $('ks-pick').hidden=!kids.length;$('ks-f').hidden=!!kids.length;
  $('ks-h').textContent=kids.length?'Welcome back!':'You’re in!';
  $('ks-lead').textContent=kids.length?'Your grown-up said yes. Tap your name.':'Your grown-up said yes. You’ll play on their account with just a nickname.';
  $('kidset').hidden=false;
  if(!kids.length)setTimeout(()=>{try{(has?$('ks-nick'):$('ks-gname')).focus()}catch(e){}},50)}
$('ks-new').addEventListener('click',()=>{$('ks-pick').hidden=true;$('ks-f').hidden=false;$('ks-lead').textContent='Pick a nickname for your new player.';
  setTimeout(()=>{try{$('ks-nick').focus()}catch(e){}},50)});
async function kidGo(kid){
  PLAYER=kid;lsSet(PLAYER_KEY,kid.id);try{localStorage.removeItem(KIDFLOW_KEY)}catch(e){}
  const pend=lsGet(PEND_KEY,null);try{localStorage.removeItem(PEND_KEY)}catch(e){}
  $('kidset').hidden=true;
  if(pend&&pend.invite){try{const code=await rpc('swf_accept_invite',{p_token:pend.invite,p_players:[kid.id],p_consent:[false]});
    if(!code){choosePlayer(kid.id,true);toast('Hi '+kid.nick+'! '+WAIT_MSG);return}await loadMe();PLAYER=(ME.players||[]).find(p=>p.id===kid.id)||kid;await openPod(code);toast('Hi '+kid.nick+'! You’re in the pod.');promptMine();return}catch(err){}}
  const back=(kid.pods||[]).length;choosePlayer(kid.id,true);toast('Hi '+kid.nick+'! '+(back?'Welcome back.':'Start a pod or make a snood.'))}
$('ks-f').addEventListener('submit',async e=>{e.preventDefault();const nick=$('ks-nick').value.trim(),g=$('ks-gname').value.trim();
  if(!$('ks-grow').hidden&&!g){$('ks-msg').textContent='What do you call your grown-up?';return}
  if(!nick){$('ks-msg').textContent='Pick a nickname!';return}
  const b=$('ks-f').querySelector('button');b.disabled=true;
  try{if(!(ME.players||[]).length)await rpc('swf_add_player',{p_nick:g,p_kid:false});
    await loadMe();let kid=(ME.players||[]).find(p=>p.kid&&p.nick.toLowerCase()===nick.toLowerCase());
    if(!kid){await rpc('swf_add_player',{p_nick:nick,p_kid:true});await loadMe();kid=(ME.players||[]).find(p=>p.kid&&p.nick.toLowerCase()===nick.toLowerCase())}
    await kidGo(kid)}
  catch(err){$('ks-msg').textContent=err.message}finally{b.disabled=false}});
(function(){const s=$('si-year'),y=new Date().getFullYear();for(let i=y;i>=y-100;i--){const o=document.createElement('option');o.value=i;o.textContent=i;s.appendChild(o)}})();
function siShow(step){['si-0','si-kid','si-1','si-2'].forEach(id=>$(id).hidden=id!==step)}
function siOpen(){$('signin').hidden=false;$('si-msg').textContent='';
  const u=lsGet(AGE_KEY,0);
  if(u&&Date.now()-u<864e5){siKid();return}
  $('si-year').value='';siShow('si-0')}
$('si-0').addEventListener('submit',e=>{e.preventDefault();const y=parseInt($('si-year').value,10);if(!y)return;
  if(new Date().getFullYear()-y<13){try{localStorage.setItem(AGE_KEY,JSON.stringify(Date.now()))}catch(e){}track('agegate','');siKid();return}
  siShow('si-1');setTimeout(()=>{try{$('si-email').focus()}catch(e){}},50)});
$('si-1').addEventListener('submit',async e=>{e.preventDefault();const email=$('si-email').value.trim();if(!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)){$('si-msg').textContent='That doesn’t look like an email address.';return}
  const b=$('si-1').querySelector('button');b.disabled=true;$('si-msg').textContent='';
  try{await authCall('otp?redirect_to='+encodeURIComponent(BASE),{email,create_user:true});try{localStorage.removeItem(KIDFLOW_KEY)}catch(e){}$('si-to').textContent=email;$('si-1').hidden=true;$('si-2').hidden=false;setTimeout(()=>$('si-code').focus(),50)}
  catch(err){$('si-msg').textContent=err.message}b.disabled=false});
$('si-2').addEventListener('submit',async e=>{e.preventDefault();const code=$('si-code').value.replace(/\s/g,'');if(!code)return;
  const b=$('si-2').querySelector('button[type=submit]');b.disabled=true;$('si-msg').textContent='';
  try{setAuth(await authCall('verify',{type:'email',email:$('si-email').value.trim(),token:code}));$('signin').hidden=true;$('si-code').value='';track('signin','');if(lsGet(KIDFLOW_KEY,0))await kidSetup();else await afterSignIn()}
  catch(err){$('si-msg').textContent=/expired|invalid/i.test(err.message)?'That code didn’t work. Check it, or get a new one.':err.message}b.disabled=false});
$('si-back').addEventListener('click',()=>{const u=lsGet(AGE_KEY,0);if(u&&Date.now()-u<864e5)siKid();else siShow('si-1')});
// under 13: the kid types their grown-up's email; a waiting invite is handed to that email, and the grown-up gets a sign-in link
function siKid(){siShow('si-kid');$('si-gemail').value='';const p=lsGet(PEND_KEY,null);$('si-kidinv').hidden=!(p&&p.invite)}
$('si-kidf').addEventListener('submit',async e=>{e.preventDefault();const email=$('si-gemail').value.trim();
  if(!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)){$('si-msg').textContent='That doesn’t look like an email address.';return}
  const b=$('si-kidf').querySelector('button');b.disabled=true;$('si-msg').textContent='';
  try{const p=lsGet(PEND_KEY,null);
    if(p&&p.invite){const r=await fetch(SUPABASE_URL+'/rest/v1/rpc/swf_invite_to_grownup',{method:'POST',headers:{...sbH,'Content-Type':'application/json'},body:JSON.stringify({p_token:p.invite,p_email:email})});
      if(!r.ok)p.passed=false;else p.passed=true}  // already passed on (e.g. tapping Send again) is fine: still send the link
    await authCall('otp?redirect_to='+encodeURIComponent(BASE),{email,create_user:true});track('agegate_grownup','');lsSet(KIDFLOW_KEY,1);
    $('si-email').value=email;$('si-to').textContent=email;siShow('si-2');
    $('si-msg').textContent='Sent! Ask them to type the code from the email here.'}
  catch(err){$('si-msg').textContent=err.message}finally{b.disabled=false}});
$('si-close').addEventListener('click',()=>$('signin').hidden=true);

async function loadMe(){
  ME=await rpc('swf_me');if(!ME){signedOut();return}
  const ps=ME.players||[];PLAYER=ps.find(p=>p.id===lsGet(PLAYER_KEY,null))||ps[0]||null;
  chips();if(!$('acct').hidden){acRender();famRender()}if(!$('pp').hidden)ppRender();
}
async function afterSignIn(){
  await loadMe();
  if(!PLAYER){acOpen();return}
  const pend=lsGet(PEND_KEY,null);try{localStorage.removeItem(PEND_KEY)}catch(e){}
  if(pend&&pend.invite){await openInvite(pend.invite);return}
  const code=(pend&&pend.pod)||codeOf(location.hash)||lsGet(PODK(PLAYER.id),null)||(PLAYER.pods[0]&&PLAYER.pods[0].code);
  if(code)await openPod(code);else applyPod();
  if(inboxCount())acOpen();
}

// ---------- players & inbox ----------
function acOpen(){$('acct').hidden=false;$('ac-msg').textContent='';acRender();loadFamily()}
let FAM=null;
async function loadFamily(){if(!ME||!(ME.players||[]).length)return;try{FAM=await rpc('swf_family');famRender()}catch(e){}}
const STATUS={live:['in the game',''],pending:['waiting for OK','wait'],reported:['hidden: reported','bad']};
function famRender(){
  const box=$('ac-family');box.textContent='';if(!FAM||$('acct').hidden)return;
  box.appendChild(el('h4',null,'Your family’s snoods'));
  box.appendChild(el('p','ed-small','Everything your players made, and every snood of them, in every pod. You can remove any of it.'));
  FAM.forEach(p=>{const sec=el('div','fam');sec.appendChild(el('b',null,p.nick+(p.kid?'':' (you)')));
    p.pods.forEach(d=>{const row=el('div','ed-row'),w=el('span','who','In “'+d.name+'”');w.appendChild(el('small',null,d.consent?'OK with snoods of '+p.nick+' (approves each one)':'No snoods of '+p.nick));row.appendChild(w);
      const b=btn(d.consent?'Turn off':'Turn on','ghost',async()=>{try{await rpc('swf_set_consent',{p_code:d.code,p_player:p.id,p_on:!d.consent});await loadFamily();await reloadPod()}catch(e){$('ac-msg').textContent=e.message}});
      b.style.fontSize='13px';row.appendChild(b);sec.appendChild(row)});
    const list=(title,items,mk)=>{if(!items.length)return;sec.appendChild(el('h5',null,title));items.forEach(it=>{const row=el('div','ed-row');row.appendChild(toonCanvas(mk(it)));
      const w=el('span','who',it.name||p.nick);w.appendChild(el('small',null,(it.by?'by '+it.by+' · ':'')+'in '+it.pod));row.appendChild(w);
      const st=STATUS[it.status]||STATUS.live;row.appendChild(el('span','tag '+st[1],st[0]));
      const x=btn('Remove','ghost');twoTap(x,'Sure?',async()=>{try{await rpc('swf_remove_snood',{p_id:it.id});await loadFamily();await reloadPod()}catch(e){$('ac-msg').textContent=e.message}});row.appendChild(x);sec.appendChild(row)})};
    list('Snoods '+p.nick+' made',p.made,it=>frClean({...(it.toon||{}),kind:it.kind==='person'?'':it.kind,name:it.name}));
    list('Snoods of '+p.nick,p.of,it=>frClean({...(it.toon||{}),kind:'',name:p.nick}));
    box.appendChild(sec)});
}
function twoTap(b,label,fn){b.addEventListener('click',async()=>{if(b.dataset.sure!=='1'){b.dataset.sure='1';b.dataset.was=b.textContent;b.textContent=label;return}
  b.disabled=true;try{await fn()}finally{b.disabled=false;b.dataset.sure='';if(b.dataset.was)b.textContent=b.dataset.was}})}
function el(tag,cls,txt){const e=document.createElement(tag);if(cls)e.className=cls;if(txt!=null)e.textContent=txt;return e}
function btn(txt,cls,fn){const b=el('button',cls,txt);b.type='button';if(fn)b.addEventListener('click',fn);return b}
function toonCanvas(t,sz=64){const c=el('canvas');c.width=c.height=sz;c.style.width=c.style.height=Math.round(sz*.75)+'px';drawToon(c.getContext('2d'),sz/2,sz/2+2,sz*.78,t);return c}
function acRender(){
  const first=!!ME&&!(ME.players||[]).length;$('ac-first').hidden=!first;$('ac-main').hidden=first||!ME;$('ac-h').textContent=first?'Welcome':'Your account';$('ac-who').hidden=(ME&&ME.players||[]).length<2;
  if(!ME||first)return;
  $('ac-email').textContent='Signed in as '+ME.email+'.';
  // inbox: invites, then snoods waiting for my OK
  const ib=$('ac-inbox');ib.textContent='';
  if((ME.requests||[]).length)ib.appendChild(el('h4',null,'Asking to join your pods'));
  (ME.requests||[]).forEach(q=>{const c=el('div','card');
    c.appendChild(el('p',null,q.from+'’s invite to “'+q.pod+'” was passed on to a grown-up ('+q.email+'). '+(q.players||'Someone')+' wants to join. Let them in?'));
    c.appendChild(el('p','ed-small','Kids pass invites to their grown-up. If you don’t know who this is, say no.'));
    const bs=el('div','ed-btns');
    bs.append(btn('No','ghost',async()=>{try{await rpc('swf_review_request',{p_token:q.token,p_ok:false});toast('Okay, they’re not in.');await loadMe()}catch(e){$('ac-msg').textContent=e.message}}),
      btn('Let them in','',async()=>{try{await rpc('swf_review_request',{p_token:q.token,p_ok:true});toast((q.players||'They')+' joined “'+q.pod+'”.');await loadMe();await reloadPod()}catch(e){$('ac-msg').textContent=e.message}}));
    c.appendChild(bs);ib.appendChild(c)});
  if((ME.invites||[]).length)ib.appendChild(el('h4',null,'Invites'));
  (ME.invites||[]).forEach(inv=>ib.appendChild(inviteCard(inv)));
  if((ME.approvals||[]).length)ib.appendChild(el('h4',null,'Snoods waiting for your OK'));
  (ME.approvals||[]).forEach(a=>{const c=el('div','card');c.appendChild(toonCanvas(frClean({...(a.toon||{}),kind:'',name:a.of}),96));
    c.appendChild(el('p',null,a.by+' made a snood of '+a.of+' for “'+a.pod+'”. Is it OK to put it in the game?'));
    const bs=el('div','ed-btns');
    bs.append(btn('No thanks','ghost',async()=>{try{await rpc('swf_review_snood',{p_id:a.id,p_ok:false});toast('Okay, it’s gone.');await loadMe()}catch(e){$('ac-msg').textContent=e.message}}),
      btn('Looks good','',async()=>{try{await rpc('swf_review_snood',{p_id:a.id,p_ok:true});toast(a.of+'’s snood is in!');await loadMe();await reloadPod()}catch(e){$('ac-msg').textContent=e.message}}));
    c.appendChild(bs);ib.appendChild(c)});
  if((ME.reports||[]).length)ib.appendChild(el('h4',null,'Reported snoods in pods you host'));
  const WHY={mean:'it’s mean or gross',notok:'it’s of them and they didn’t say OK',other:'something else'};
  (ME.reports||[]).forEach(r=>{const c=el('div','card');c.appendChild(toonCanvas(frClean({...(r.toon||{}),kind:r.kind==='person'?'':r.kind,name:r.name}),96));
    c.appendChild(el('p',null,r.reporter+' reported “'+r.name+'” (made by '+r.by+', in “'+r.pod+'”): '+(WHY[r.reason]||WHY.other)+'. It’s hidden until you decide.'));
    const bs=el('div','ed-btns');
    bs.append(btn('Put it back','ghost',async()=>{try{await rpc('swf_resolve_report',{p_id:r.id,p_keep:true});toast('It’s back in the game.');await loadMe();await reloadPod()}catch(e){$('ac-msg').textContent=e.message}}),
      btn('Remove it','',async()=>{try{await rpc('swf_resolve_report',{p_id:r.id,p_keep:false});toast('Removed.');await loadMe();await loadFamily()}catch(e){$('ac-msg').textContent=e.message}}));
    c.appendChild(bs);ib.appendChild(c)});
  // players
  const box=$('ac-players');box.textContent='';
  (ME.players||[]).forEach(p=>{const row=el('div','ed-row'),w=el('span','who',p.nick+(p.kid?'':' (you)'));
    w.appendChild(el('small',null,p.pods.length?'In '+p.pods.map(x=>x.name).join(', '):'Not in any pods yet'));row.appendChild(w);
    if(PLAYER&&p.id===PLAYER.id)row.appendChild(el('span','tag','playing'));
    else row.appendChild(btn('Play','',()=>{choosePlayer(p.id);$('acct').hidden=true}));
    if(p.kid){const x=btn('Remove','ghost');twoTap(x,'Sure?',()=>gate(async()=>{try{await rpc('swf_remove_player',{p_id:p.id});const was=PLAYER&&PLAYER.id===p.id;await loadMe();if(was&&ME.players[0])choosePlayer(ME.players[0].id,true);acRender()}catch(e){$('ac-msg').textContent=e.message}}));row.appendChild(x)}
    box.appendChild(row)});
}
function inviteCard(inv){
  const c=el('div','card');c.appendChild(el('p',null,inv.from+' invited you to the pod “'+inv.pod+'”. Who’s joining?'));
  if(inv.for_kid&&!(ME.players||[]).some(p=>p.kid))c.appendChild(el('p','ed-small','Your kid passed this invite to you. Open “Add a kid to your account” below, add them, then tick them here.'));
  const rows=(ME.players||[]).map(p=>{const j=el('input');j.type='checkbox';j.checked=!p.kid;const k=el('input');k.type='checkbox';
    if((p.pods||[]).some(d=>d.code===inv.code)){const l=el('label');l.style.opacity='.6';j.checked=false;j.disabled=true;l.append(j,document.createTextNode(p.nick+' is already in'));c.append(l);return null}
    const l1=el('label');l1.append(j,document.createTextNode(p.nick+' joins'));
    const l2=el('label');l2.style.marginLeft='26px';l2.style.fontSize='13px';l2.append(k,document.createTextNode('OK for people in this pod to make snoods of '+(p.kid?p.nick:'me')+'. You’ll approve each one.'));
    c.append(l1,l2);return {p,j,k}}).filter(Boolean);
  const bs=el('div','ed-btns');
  bs.append(btn('No thanks','ghost',async()=>{try{await rpc('swf_decline_invite',{p_token:inv.token});await loadMe()}catch(e){$('ac-msg').textContent=e.message}}),
    btn('Join','',async()=>{const pick=rows.filter(r=>r.j.checked);if(!pick.length){$('ac-msg').textContent='Tick who’s joining.';return}
      try{const code=await rpc('swf_accept_invite',{p_token:inv.token,p_players:pick.map(r=>r.p.id),p_consent:pick.map(r=>r.k.checked)});track('join','');
        if(!code){await loadMe();$('acct').hidden=true;toast(WAIT_MSG);return}
        // whoever is playing stays playing if they're already in that pod (e.g. a kid adding their grown-up's player)
        const wasIn=PLAYER&&(PLAYER.pods||[]).some(d=>d.code===code),joined=pick.some(r=>r.p.id===PLAYER.id);
        await loadMe();if(!wasIn&&!joined){PLAYER=pick[0].p;lsSet(PLAYER_KEY,PLAYER.id)}$('acct').hidden=true;await openPod(code);
        if(wasIn&&!joined){toast(pick.map(r=>r.p.nick).join(' and ')+' joined '+POD.name+'.')}else{toast('You’re in!');promptMine()}}catch(e){$('ac-msg').textContent=e.message}}));
  c.appendChild(bs);return c;
}
function choosePlayer(id,quiet){const p=(ME.players||[]).find(x=>x.id===id);if(!p)return;PLAYER=p;lsSet(PLAYER_KEY,id);
  const code=lsGet(PODK(id),null)||(p.pods[0]&&p.pods[0].code);if(code)openPod(code);else{POD=null;setHash('');applyPod()}if(!quiet)toast('Now playing as '+p.nick)}
$('ac-firstf').addEventListener('submit',async e=>{e.preventDefault();const n=$('ac-firstnick').value.trim();if(!n)return;
  try{const hadInvite=!!(lsGet(PEND_KEY,null)||{}).invite;await rpc('swf_add_player',{p_nick:n,p_kid:false});await afterSignIn();
    if(ME&&(ME.invites||[]).length)acOpen();else{$('acct').hidden=true;if(!hadInvite)toast('Welcome, '+n+'! Start a pod and invite your people.')}}catch(err){$('ac-msg').textContent=err.message}});
$('ac-kid').addEventListener('submit',async e=>{e.preventDefault();const n=$('ac-kidnick').value.trim();if(!n)return;
  try{await rpc('swf_add_player',{p_nick:n,p_kid:true});$('ac-kidnick').value='';await loadMe();toast(n+' added. Invites to your email can include them.')}catch(err){$('ac-msg').textContent=err.message}});
$('ac-out').addEventListener('click',async()=>{try{if(AUTH)await authCall('logout',{},AUTH.at)}catch(e){}$('acct').hidden=true;signedOut();setHash('');toast('Signed out.')});
twoTap($('ac-delete'),'Tap again: delete everything',()=>gate(async()=>{try{await rpc('swf_delete_me');$('acct').hidden=true;signedOut();setHash('');toast('Your account and everything about your players is deleted.')}catch(e){$('ac-msg').textContent=e.message}}));
$('ac-close').addEventListener('click',()=>$('acct').hidden=true);
$('acctChip').addEventListener('click',()=>{if(!AUTH)siOpen();else acOpen()});

// ---------- pods ----------
async function openPod(code){
  if(!PLAYER)return false;
  try{
    const p=await rpc('swf_get_pod',{p_code:code,p_player:PLAYER.id});
    if(!p){if(POD&&POD.code===code)POD=null;setHash('');applyPod();toast(PLAYER.nick+' isn’t in that pod. Ask for an invite!');return false}
    const switched=!POD||POD.code!==p.code;POD=p;lsSet(PODK(PLAYER.id),p.code);
    if(switched&&state!=='play'){state='menu';grid=null;$('hsForm').hidden=true;LB.pending=0;$('ov').hidden=false;document.body.classList.remove('playing')}
    if(codeOf(location.hash)!==p.code)setHash('pod='+p.code);
    applyPod();return true;
  }catch(e){toast(e.message);return false}
}
const reloadPod=()=>POD&&PLAYER?openPod(POD.code):Promise.resolve();
async function openInvite(tok){
  if(!AUTH){lsSet(PEND_KEY,{invite:tok});setHash('');toast('Sign in with the email the invite was sent to.');siOpen();return}
  try{const i=await rpc('swf_invite_info',{p_token:tok});setHash(POD?'pod='+POD.code:'');
    if(!i){toast('That invite link doesn’t work.');return}
    if(!i.mine){toast('That invite was sent to a different email. Sign in with that one.');return}
    if(i.status==='accepted'&&i.code){await openPod(i.code);return}
    if(i.status!=='pending'){toast('That invite was already used.');return}
    await loadMe();acOpen();
  }catch(e){toast(e.message)}
}

let toastT=0;
function toast(m){const t=$('toast');t.textContent=m;t.hidden=false;clearTimeout(toastT);toastT=setTimeout(()=>t.hidden=true,4500)}

function ppOpen(){$('pp').hidden=false;$('pp-msg').textContent='';$('pp-invlink').hidden=true;ppRender()}
function ppRender(){
  $('pp-cur').hidden=!POD;
  if(ME&&ME.admin&&!$('pp-theme').querySelector('[value=lavender]')){const o=el('option',null,'The Lavender crew');o.value='lavender';$('pp-theme').appendChild(o)}
  if(POD){$('pp-name').textContent=POD.name;
    const pb=$('pp-players');pb.textContent='';
    (POD.players||[]).forEach(p=>{const row=el('div','ed-row'),w=el('span','who',p.nick+(p.host?' (host)':''));
      w.appendChild(el('small',null,p.consent?'OK with snoods of them (approves each one)':'No snoods of them'));row.appendChild(w);
      if(p.mine){const me=p.id===PLAYER.id,b=btn(p.consent?'Stop snoods of '+(me?'me':p.nick):'OK snoods of '+(me?'me':p.nick),'ghost',(async()=>{
        try{await rpc('swf_set_consent',{p_code:POD.code,p_player:p.id,p_on:!p.consent});await reloadPod()}catch(e){$('pp-msg').textContent=e.message}}));
        b.style.fontSize='13px';row.appendChild(b)}
      if(POD.host_mine&&!p.host){const x=btn('Remove','ghost');x.style.fontSize='13px';
        twoTap(x,'Remove '+p.nick+'?',async()=>{try{await rpc('swf_remove_from_pod',{p_code:POD.code,p_player:p.id});toast(p.nick+' is out of “'+POD.name+'”.');await reloadPod();ppRender()}catch(e){$('pp-msg').textContent=e.message}});row.appendChild(x)}
      pb.appendChild(row)});
    // players on my account who aren't in this pod yet (e.g. my kid): add with one tap
    (ME&&ME.players||[]).filter(m=>!(POD.players||[]).some(p=>p.id===m.id)).forEach(m=>{const row=el('div','ed-row');
      row.appendChild(el('span','who',m.nick+(m.kid?' (on your account)':'')));
      row.appendChild(btn('Add '+m.nick,'',async()=>{try{await rpc('swf_add_my_player',{p_code:POD.code,p_player:m.id});await loadMe();await reloadPod();ppRender();toast(m.nick+' is in “'+POD.name+'”.')}catch(e){$('pp-msg').textContent=e.message}}));
      pb.appendChild(row)});
    const sb=$('pp-snoods');sb.textContent='';const own=podToons();
    if(!own.length)sb.appendChild(el('p','ed-small',POD.theme==='lavender'?'Just the Lavender crew so far.':'None yet: the stand-ins are holding the spots.'));
    (POD.snoods||[]).forEach((s,i)=>{const row=el('div','ed-row');row.appendChild(toonCanvas(own[i]));
      const w=el('span','who',s.name);w.appendChild(el('small',null,(s.kind==='person'?'':s.kind==='animal'?'Animal · ':'Alien · ')+'made by '+s.by));row.appendChild(w);
      if(s.can_remove){const b=btn(s.kind==='person'&&s.of===PLAYER.id?'Hide':'Remove','ghost');twoTap(b,'Sure?',async()=>{try{await rpc('swf_remove_snood',{p_id:s.id});await reloadPod()}catch(e){$('pp-msg').textContent=e.message}});row.appendChild(b);sb.appendChild(row)}
      else{const why=el('div','reasons');why.hidden=true;
        const send=r=>async()=>{try{await rpc('swf_report_snood',{p_id:s.id,p_player:PLAYER.id,p_reason:r});toast('Thanks for telling us. It’s hidden until the pod’s host checks it.');await reloadPod()}catch(e){$('pp-msg').textContent=e.message}};
        why.append(el('span','ed-small','What’s wrong?'),btn('Mean or gross','ghost',send('mean')),btn('It’s me and I didn’t say OK','ghost',send('notok')),btn('Something else','ghost',send('other')));
        row.appendChild(btn('Report','ghost',()=>{why.hidden=!why.hidden}));sb.append(row,why)}});
    (POD.waiting||[]).forEach(w=>sb.appendChild(el('p','ed-small','Your snood of '+w.name+' is waiting for their OK.')));
    $('pp-delete').hidden=!POD.host_mine;$('pp-ren').hidden=!POD.host_mine||!$('pp-renf').hidden;
  }
  const list=$('pp-list');list.textContent='';const mine=PLAYER?PLAYER.pods.filter(p=>!POD||p.code!==POD.code):[];
  $('pp-otherwrap').hidden=!mine.length;
  mine.forEach(p=>{const row=el('div','ed-row');row.append(el('span','who',p.name),btn('Open','',async()=>{$('pp').hidden=true;await openPod(p.code)}));list.appendChild(row)});
}
$('pp-new').addEventListener('submit',e=>{e.preventDefault();newPod()});
async function newPod(){const name=$('pp-newname').value.trim();if(!name){$('pp-newname').focus();return}
  const b=$('pp-new').querySelector('button');b.disabled=true;$('pp-msg').textContent='';
  try{const code=await rpc('swf_create_pod',{p_name:name,p_theme:$('pp-theme').value,p_player:PLAYER.id});track('pod','');$('pp-newname').value='';
    await loadMe();if(await openPod(code)){$('pp').hidden=true;toast('Pod started! Make your snood, then invite your people.');promptMine()}}
  catch(err){$('pp-msg').textContent=err.message}b.disabled=false}
$('pp-inv').addEventListener('submit',e=>{e.preventDefault();sendInvite()});
async function sendInvite(){const email=$('pp-email').value.trim();if(!email)return;
  const b=$('pp-inv').querySelector('button');b.disabled=true;$('pp-msg').textContent='';
  try{const tok=await rpc('swf_invite',{p_code:POD.code,p_player:PLAYER.id,p_email:email});track('invite','');$('pp-email').value='';
    if(ME&&String(ME.email||'').toLowerCase()===email.toLowerCase()){await loadMe();$('pp-invlink').hidden=true;$('pp-msg').textContent='That’s this account’s own email, so the invite is waiting in the account panel. Pick who joins there.';b.disabled=false;return}
    $('pp-link').value=BASE+'#invite='+tok;$('pp-invnote').textContent='Invited '+email+'. If they already play, it’s waiting in their account. Otherwise send them this link. It only works for that email.';$('pp-invlink').hidden=false}
  catch(err){$('pp-msg').textContent=err.message}b.disabled=false}
$('pp-copy').addEventListener('click',async()=>{const url=$('pp-link').value,text='Come play Snoods with Friends in our pod “'+POD.name+'”!';
  if(navigator.share){try{await navigator.share({title:'Snoods with Friends',text,url});return}catch(e){if(e&&e.name==='AbortError')return}}
  try{await navigator.clipboard.writeText(text+' '+url);toast('Invite link copied.')}catch(e){$('pp-link').select()}});
twoTap($('pp-leave'),'Tap again to leave',(async()=>{try{await rpc('swf_leave_pod',{p_code:POD.code,p_player:PLAYER.id});try{localStorage.removeItem(PODK(PLAYER.id))}catch(e){}
  POD=null;setHash('');await loadMe();applyPod();$('pp').hidden=true;toast('You left the pod.')}catch(e){$('pp-msg').textContent=e.message}}));
twoTap($('pp-delete'),'Tap again: delete it all',(async()=>{try{await rpc('swf_delete_pod',{p_code:POD.code});POD=null;setHash('');await loadMe();applyPod();$('pp').hidden=true;toast('Pod deleted.')}catch(e){$('pp-msg').textContent=e.message}}));
$('pp-close').addEventListener('click',()=>$('pp').hidden=true);
$('pp-ren').addEventListener('click',()=>{$('pp-rename').value=POD.name;$('pp-renf').hidden=false;$('pp-ren').hidden=true;$('pp-rename').focus()});
$('pp-renf').addEventListener('submit',async e=>{e.preventDefault();const n=$('pp-rename').value.trim();if(!n)return;
  try{await rpc('swf_rename_pod',{p_code:POD.code,p_name:n});$('pp-renf').hidden=true;await loadMe();await reloadPod();ppRender();toast('Renamed to '+n+'.')}catch(err){$('pp-msg').textContent=err.message}});
$('podChip').addEventListener('click',ppOpen);
$('startPod').addEventListener('click',()=>{if(!AUTH){siOpen();return}if(!PLAYER){acOpen();return}ppOpen();setTimeout(()=>$('pp-newname').focus(),50)});
$('invite').addEventListener('click',()=>{ppOpen();setTimeout(()=>{$('pp-email').scrollIntoView({block:'center'});$('pp-email').focus()},50)});
window.addEventListener('hashchange',()=>{const t=invOf(location.hash),c=codeOf(location.hash);if(t)openInvite(t);else if(c&&AUTH&&(!POD||POD.code!==c))openPod(c)});
setInterval(async()=>{if(AUTH&&!document.hidden&&!$('ov').hidden){try{await loadMe();await reloadPod()}catch(e){}}},30000);

// ---------- start ----------
(async()=>{
  // coming back from the sign-in link in the email
  const h=new URLSearchParams(location.hash.slice(1));
  if(h.get('access_token')){setAuth({access_token:h.get('access_token'),refresh_token:h.get('refresh_token'),expires_in:h.get('expires_in')});setHash('');track('signin','')}
  else if(h.get('error_description')){setHash('');toast('That sign-in link didn’t work: '+h.get('error_description'))}
  const tok=invOf(location.hash);
  applyPod();
  if(!AUTH){if(tok)openInvite(tok);else{const c=codeOf(location.hash);if(c){lsSet(PEND_KEY,{pod:c});toast('Sign in to open that pod.')}}return}
  try{if(tok){await loadMe();if(PLAYER)await openInvite(tok);else{lsSet(PEND_KEY,{invite:tok});acOpen()}}else await afterSignIn()}catch(e){toast(e.message)}
})();
