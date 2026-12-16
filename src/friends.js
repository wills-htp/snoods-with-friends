// "Add a friend": build a cartoon from a photo with plain measurement code (no AI).
// The player taps both eyes and the chin; we sample colors and proportions from there.
// Snoods are saved to the pod (see pod.js); the photo itself never leaves the phone.
const HEX=/^#[0-9a-f]{6}$/i;
function frClean(f){
  // saved data is untrusted: keep only known fields and values
  const pick=(v,ok,d)=>ok.includes(v)?v:d,col=(v,d)=>HEX.test(v||'')?v:d;
  const kind=pick(f.kind,['','animal','alien'],'');
  const t={name:String(f.name||'Friend').slice(0,16),color:col(f.face,'#ff6fb5'),face:col(f.face,'#ff6fb5'),accent:col(f.accent,'#ffffff'),
    shape:pick(f.shape,['pill','octagon','egg','shield','squircle','bell','oval','thin','chisel','rect','blob','scallop'],'egg'),
    glasses:pick(f.glasses,['','round','rect','thick','sun'],''),hat:pick(f.hat,['','cap','knit','beret'],''),hatc:col(f.hatc,'#1d1d22'),
    mouth:pick(f.mouth,['grin','smile','toothy','flat','smirk','open','oh','tongue'],'grin'),eyes:pick(f.eyes,['happy','normal','calm','wide','squint'],'happy'),
    custom:true};
  if(kind){Object.assign(t,{kind,hair:'none',noBrow:true,ears:pick(f.ears,['','pointy','floppy','bunny','round','fin','long','fold','fluffy'],''),coat:pick(f.coat,['','tuxedo','tabby','calico','points','mask','blaze','dots','patch'],''),coatc:col(f.coatc,undefined),snout:pick(f.snout,['','dog','cat','pig','bear','beak'],''),
    antennae:!!f.antennae,eye3:!!f.eye3,spots:col(f.spots,''),earc:col(f.earc,undefined),earIn:col(f.earIn,undefined),snoutc:col(f.snoutc,undefined),antc:col(f.antc,undefined)});
    if(f.pattern==='metal')t.pattern='metal';return t}
  return Object.assign(t,{hair:pick(f.hair,['short','blondshort','long','curly','bald','buzz','crop','side','wavy','medwavy','tousled','swept','bangs','middle','afro','bowl'],'short'),hc:col(f.hc,'#3a2a1e'),
    hlen:Math.max(0,Math.min(100,Math.round(+f.hlen||0))),hstyle:pick(f.hstyle,['straight','wavy','curly','braids','ponytail','pigtails','bun'],'straight'),
    facial:pick(f.facial==='longbeard'?'bigbeard':f.facial,['','stubble','mustache','goatee','beard','bigbeard'],''),beardLen:f.facial==='longbeard'?80:f.facial==='bigbeard'?66:undefined,fc:col(f.fc,'#3a2a1e'),
    browW:5,brow:col(f.brow,'#2a1f18')});
}

const ED={img:null,pts:[],px:null,cw:0,ch:0,rec:null};
// mode 'me': their own snood first (Close reads "Skip for now"); 'pet': straight to the pet picker; 'other': a snood of someone else in the pod
function frOpen(mode,who){if(!POD||!PLAYER)return;if(typeof mode!=='string')mode='';
  ED.mode=mode;ED.who=mode==='me'?PLAYER.id:(who||null);$('ed').hidden=false;$('ed-msg').textContent='';$('ed-kind').value='';
  const o=mode==='other'&&ED.who&&(POD.players||[]).find(p=>p.id===ED.who);
  $('ed-h').textContent=mode==='me'?'Make your snood!':o?'Make a snood of '+o.nick:'Make a snood';
  $('ed-close').textContent=mode==='me'?'Skip for now':'Close';
  $('ed-lead').hidden=!(mode==='me'||o);
  $('ed-lead').textContent=mode==='me'?'Start with you! Use a clear photo of your face, or tap “A person” below to design yourself. It’s how everyone else gets to pop you.':o?'Use a photo of '+o.nick+', or tap “A person” to design them. It goes to '+o.nick+(o.mine?'':' to approve')+' before it’s in the game.':'';
  frStep('photo');if(mode==='pet'){frNew('animal')}}
// right after joining or starting a pod: if they aren't in it yet, open the maker on themselves
function promptMine(){if(POD&&PLAYER&&!(POD.snoods||[]).some(s=>s.kind==='person'&&s.of===PLAYER.id))frOpen('me')}
function frClose(){$('ed').hidden=true;frForget()}
// drop the photo from memory as soon as it isn't needed: it is never saved or sent anywhere
function frForget(){ED.px=null;ED.img=null;ED.pts=[];const c=$('ed-pic');c.width=c.height=0}
function frStep(s){['photo','tap','tune'].forEach(k=>$('ed-'+k).hidden=k!==s)}
function frLoadImage(f){
  if(!f||!/^image\//.test(f.type||''))return;
  const url=URL.createObjectURL(f),im=new Image();
  im.onload=()=>{const sc=Math.min(1,640/Math.max(im.width,im.height));ED.cw=Math.round(im.width*sc);ED.ch=Math.round(im.height*sc);
    const c=$('ed-pic');c.width=ED.cw;c.height=ED.ch;const g=c.getContext('2d');g.drawImage(im,0,0,ED.cw,ED.ch);
    ED.px=g.getImageData(0,0,ED.cw,ED.ch);ED.img=im;ED.pts=[];URL.revokeObjectURL(url);frStep('tap');frTapHint()};
  im.src=url;
}
$('ed-file').addEventListener('change',e=>{frLoadImage(e.target.files&&e.target.files[0]);e.target.value=''});
document.addEventListener('paste',e=>{if($('ed').hidden||$('ed-photo').hidden)return;const it=[...(e.clipboardData&&e.clipboardData.items||[])].find(i=>i.type.startsWith('image/'));if(it){e.preventDefault();frLoadImage(it.getAsFile())}});
const drop=$('ed-drop');
['dragenter','dragover'].forEach(k=>drop.addEventListener(k,e=>{e.preventDefault();drop.classList.add('over')}));
['dragleave','drop'].forEach(k=>drop.addEventListener(k,e=>{e.preventDefault();drop.classList.remove('over')}));
drop.addEventListener('drop',e=>frLoadImage(e.dataTransfer&&e.dataTransfer.files&&e.dataTransfer.files[0]));
for(const [m,c] of [['ed-face0m','ed-face0'],['ed-acc0m','ed-acc0']])$(m).addEventListener('change',()=>{$(c).hidden=$(m).value!=='me'});
const TAPS=['Tap their left eye','Tap their right eye','Tap the bottom of their chin'];
function frTapHint(){$('ed-taphint').textContent=TAPS[ED.pts.length]||'';frDrawPhoto()}
function frDrawPhoto(){const c=$('ed-pic'),g=c.getContext('2d');g.putImageData(ED.px,0,0);
  ED.pts.forEach(p=>{g.beginPath();g.arc(p[0],p[1],Math.max(5,ED.cw/70),0,7);g.fillStyle='#ff6fb5';g.fill();g.lineWidth=2;g.strokeStyle='#fff';g.stroke()})}
$('ed-pic').addEventListener('click',e=>{
  if(ED.pts.length>=3)return;const b=e.target.getBoundingClientRect();
  ED.pts.push([(e.clientX-b.left)*ED.cw/b.width,(e.clientY-b.top)*ED.ch/b.height]);frTapHint();
  if(ED.pts.length===3){ED.rec=frMeasure();
    if($('ed-face0m').value==='me'){ED.rec.face=$('ed-face0').value;if($('ed-acc0m').value!=='me')ED.rec.accent=lum(hexRGB(ED.rec.face))>150?'#2b2b30':'#ffffff'}
    if($('ed-acc0m').value==='me')ED.rec.accent=$('ed-acc0').value;
    frFill(ED.rec);frForget();frStep('tune');frPreview();frQuickLabels()}
});
$('ed-redo').addEventListener('click',()=>{ED.pts=[];frTapHint()});

function frSample(x,y,r){
  const d=ED.px.data;let n=0,R=0,G=0,B=0;r=Math.max(2,Math.round(r));
  for(let j=-r;j<=r;j+=2)for(let i=-r;i<=r;i+=2){const X=Math.round(x+i),Y=Math.round(y+j);if(X<0||Y<0||X>=ED.cw||Y>=ED.ch)continue;const o=(Y*ED.cw+X)*4;R+=d[o];G+=d[o+1];B+=d[o+2];n++}
  return n?[R/n,G/n,B/n]:null;
}
function frEdges(x,y,r){
  const d=ED.px.data,L=(X,Y)=>{const o=(Y*ED.cw+X)*4;return d[o]*.3+d[o+1]*.59+d[o+2]*.11};let s=0,n=0;r=Math.round(r);
  for(let j=-r;j<=r;j+=2)for(let i=-r;i<=r;i+=2){const X=Math.round(x+i),Y=Math.round(y+j);if(X<1||Y<1||X>=ED.cw-1||Y>=ED.ch-1)continue;s+=Math.abs(L(X+1,Y)-L(X-1,Y))+Math.abs(L(X,Y+1)-L(X,Y-1));n++}
  return n?s/n:0;
}
const lum=c=>c?c[0]*.3+c[1]*.59+c[2]*.11:128;
const cdist=(a,b)=>a&&b?Math.hypot(a[0]-b[0],a[1]-b[1],a[2]-b[2]):999;
const toHex=c=>'#'+c.map(v=>Math.max(0,Math.min(255,Math.round(v))).toString(16).padStart(2,'0')).join('');
function vivid(c){const m=Math.max(...c),n=Math.min(...c);if(m-n<25)return c;const k=255/Math.max(1,m);return c.map(v=>n+(v-n)*1.25*Math.min(1.4,k))}

const FAMS=[{k:'red',c:[232,69,60]},{k:'orange',c:[255,138,31]},{k:'pink',c:[255,111,181]},{k:'yellow',c:[245,197,24]},{k:'green',c:[63,179,79]},{k:'blue',c:[47,125,225]},{k:'purple',c:[138,92,240]}];
const hexRGB=h=>{const n=parseInt(String(h).slice(1),16);return [n>>16,n>>8&255,n&255]};
function famOf(c){const [r,g,b]=c.map(v=>v/255),mx=Math.max(r,g,b),mn=Math.min(r,g,b),dl=mx-mn;if(dl<.15)return 'neutral';
  let h=mx===r?((g-b)/dl)%6:mx===g?(b-r)/dl+2:(r-g)/dl+4;h=(h*60+360)%360;
  if(h<15||h>=345)return 'red';if(h<40)return 'orange';if(h<70)return 'yellow';if(h<160)return 'green';if(h<255)return 'blue';if(h<300)return 'purple';return 'pink'}
function frMeasure(){
  const [Le,Re,C]=ED.pts,d=Math.max(8,Math.hypot(Re[0]-Le[0],Re[1]-Le[1])),M=[(Le[0]+Re[0])/2,(Le[1]+Re[1])/2];
  let ux=C[0]-M[0],uy=C[1]-M[1];const ul=Math.hypot(ux,uy)||1;ux/=ul;uy/=ul;const vx=-uy,vy=ux,len=ul/d;
  const D=ED.px.data,W=ED.cw,H=ED.ch;
  const px=(a,b)=>{const x=Math.round(M[0]+ux*a*d+vx*b*d),y=Math.round(M[1]+uy*a*d+vy*b*d);if(x<1||y<1||x>=W-1||y>=H-1)return null;
    const o=(y*W+x)*4,lm=(k)=>D[k]*.3+D[k+1]*.59+D[k+2]*.11;return {c:[D[o],D[o+1],D[o+2]],l:lm(o),e:Math.abs(lm(o+4)-lm(o-4))+Math.abs(lm(o+W*4)-lm(o-W*4))}};
  const grid=(a0,a1,b0,b1,n=9)=>{const out=[];for(let i=0;i<n;i++)for(let k=0;k<n;k++){const p=px(a0+(a1-a0)*i/(n-1),b0+(b1-b0)*k/(n-1));if(p)out.push(p)}return out};
  const med=a=>{const s=a.slice().sort((x,y)=>x-y);return s.length?s[s.length>>1]:0};
  const medC=g=>[0,1,2].map(i=>med(g.map(p=>p.c[i])));
  const ref=grid(.3,.45,.35,.75).concat(grid(.3,.45,-.75,-.35));
  const skin=medC(ref),skl=med(ref.map(p=>p.l)),ske=med(ref.map(p=>p.e))+1;
  const region=(g)=>{if(!g.length)return {dark:0,far:0,tex:0,g};return {dark:g.filter(p=>skl-p.l>30).length/g.length,far:g.filter(p=>cdist(p.c,skin)>55).length/g.length,tex:g.reduce((t,p)=>t+p.e,0)/g.length/ske,g}};
  // above the eyes: hat or hair or bald
  const band=(a)=>region(grid(a,a,-.45,.45,7).concat(grid(a+.06,a+.06,-.45,.45,7)));
  const prof=[-.55,-.7,-.85,-1,-1.15,-1.3,-1.45,-1.6].map(a=>{const g=grid(a,a+.08,-.45,.45,5);return {a,g,dist:g.length?cdist(medC(g),skin):-1,tex:g.length?g.reduce((t,p)=>t+p.e,0)/g.length/ske:0}});
  const P=a=>prof.find(p=>Math.abs(p.a-a)<.01);
  const hatBand=[P(-.7),P(-.85),P(-1),P(-1.15)].filter(p=>p.dist>=0);
  const hatDist=hatBand.reduce((t,p)=>t+p.dist,0)/Math.max(1,hatBand.length),hatTex=hatBand.reduce((t,p)=>t+p.tex,0)/Math.max(1,hatBand.length);
  const r={};
  r.shape=len>2.5?'thin':len>2.05?'oval':len>1.75?'egg':len>1.5?'pill':'squircle';
  const hat=hatDist>105||(hatDist>80&&hatTex<.35);
  r.hat=hat?'cap':'';r.hatc=hat?toHex(medC([].concat(...hatBand.map(p=>p.g)))):'#1d1d22';
  const low=[P(-.85),P(-1),P(-1.15)].filter(p=>p.dist>=0),lowMean=low.reduce((t,p)=>t+p.dist,0)/Math.max(1,low.length);
  const p145=P(-1.45),topBright=P(-1.3)&&P(-1.3).g.length?med(P(-1.3).g.map(p=>p.l))-skl:0;
  const p160=P(-1.6),darkTop=p160&&p160.dist>150&&p160.g.length&&med(p160.g.map(p=>p.l))<skl-40;
  const bald=!hat&&lowMean<45&&topBright>-10&&!darkTop;
  let hc;
  if(hat){const side=region(grid(-.15,.15,1.0,1.2,5).concat(grid(-.15,.15,-1.2,-1.0,5)));const hs=side.g.filter(p=>cdist(p.c,skin)>50&&p.l<skl);hc=hs.length>4?medC(hs):[58,42,30]}
  else{const hl=prof.find(p=>p.dist>60&&lum(medC(p.g))<skl+15);hc=hl?medC(hl.g):[110,104,98]}
  if(bald){const side=grid(-.15,.15,1.05,1.25,5).concat(grid(-.15,.15,-1.25,-1.05,5)).filter(p=>cdist(p.c,skin)>45&&p.l<skl);hc=side.length>4?medC(side):[120,114,108]}
  r.hc=toHex(hc);
  const sideF=(b0,b1,bb0,bb1,a0=.4,a1=1.3)=>{const g=grid(a0,a1,b0,b1,6),bg=grid(a0,a1,bb0,bb1,4);if(!g.length)return 0;
    const isHair=p=>(cdist(p.c,hc)<50||skl-p.l>45)&&cdist(p.c,skin)>45;const f=g.filter(isHair).length/g.length;
    if(!bg.length)return g.filter(p=>cdist(p.c,hc)<40&&cdist(p.c,skin)>45).length/g.length;const bgF=bg.filter(isHair).length/bg.length;return bgF>.7?0:f};
  const longF=Math.max(sideF(-1.45,-1.05,-2.4,-2.0),sideF(1.05,1.45,2.0,2.4)),templeF=Math.max(sideF(-1.35,-1.0,-2.4,-2.0,-.5,0),sideF(1.0,1.35,2.0,2.4,-.5,0)),longHair=!bald&&!hat&&longF>.5&&templeF>.5;
  // tall hair: walk up from the hairline while the color stays hair-colored
  let hairTop=null;
  if(!hat&&!bald){const hl=prof.find(p=>p.dist>60&&lum(medC(p.g))<skl+15);if(hl){for(let a=hl.a;a>=-2.8;a-=.1){const g=grid(a,a,-.25,.25,5);if(!g.length)break;const m=medC(g);if(cdist(m,hc)<38&&cdist(m,skin)>45)hairTop=a;else if(hairTop!=null&&a<hairTop-.15)break}}}
  // if the area well beside the head matches too, it's a dark background, not tall hair
  if(hairTop!=null){const a=hairTop+.25,sideL=grid(a,a,-1.7,-1.5,3),sideR=grid(a,a,1.5,1.7,3);
    const seen=[sideL,sideR].filter(g=>g.length),bgLike=seen.filter(g=>cdist(medC(g),hc)<60).length;if(!seen.length||bgLike===seen.length)hairTop=null}
  const hairH=hairTop!=null?-(hairTop):0;
  r.hair=bald?'bald':longHair?'middle':hairH>=2.25?'swept':'crop';r.hlen=longHair?70:0;r.hstyle='straight';
  // beard: darkness of chin, jaw, cheeks and lip area compared with the upper cheeks
  const chin=region(grid(len*.82,len*1.0,-.3,.3)),jaw=region(grid(len*.6,len*.85,.45,.75).concat(grid(len*.6,len*.85,-.75,-.45)));
  const st=region(grid(len*.38,len*.46,-.3,.3)),ch=region(grid(len*.5,len*.65,.4,.7).concat(grid(len*.5,len*.65,-.7,-.4)));
  const score=(chin.dark+jaw.dark+st.dark+ch.dark)/4;
  // beard hair is grayer than skin; dark-but-skin-colored areas are usually shadow
  const chromaOf=g=>med(g.map(p=>Math.max(...p.c)-Math.min(...p.c))),satR=chromaOf(chin.g.concat(jaw.g))/Math.max(1,chromaOf(ref));
  const depth=g=>g.length?(skl-med(g.map(p=>p.l)))/skl:0;
  if(st.dark>.7&&chin.dark<.25)r.facial='mustache';
  else if(chin.dark>.5&&ch.dark<.3&&st.dark<.35)r.facial='goatee';
  else if(score>=.45){
    if(satR>.78&&score<.7)r.facial='';
    else if(depth(chin.g)>.7&&satR<.15)r.facial='longbeard';
    else if(satR<.5&&jaw.dark>=.65&&score<.8)r.facial='bigbeard';
    else r.facial='beard';
  }
  else if(score>=.27&&satR<=.9)r.facial='stubble';
  else r.facial='';
  const bp=[].concat(chin.g,jaw.g,st.g).filter(p=>skl-p.l>30);
  r.fc=toHex(bp.length>5?medC(bp):hc);
  // glasses: strong horizontal edges along the lower rim under each eye and across the nose bridge
  const gyAt=(x,y)=>{x=Math.round(x);y=Math.round(y);if(x<1||y<1||x>=W-1||y>=H-1)return null;const o=(y*W+x)*4,lm=k=>D[k]*.3+D[k+1]*.59+D[k+2]*.11;return Math.abs(lm(o+W*4)-lm(o-W*4))};
  const ptAt=(cx,cy,a,b)=>[cx+ux*a*d+vx*b*d,cy+uy*a*d+vy*b*d];
  const cheekRef=(()=>{const v=[];for(let i=0;i<5;i++)for(const b of [-.6,-.5,.5,.6]){const q=ptAt(M[0],M[1],.5+.05*i,b),g=gyAt(q[0],q[1]);if(g!=null)v.push(g)}return v.reduce((t,x)=>t+x,0)/Math.max(1,v.length)+1})();
  let lom=0;for(const e of [Le,Re])for(const rr of [.28,.33,.38,.43]){let t=0,n=0;for(let k=0;k<9;k++){const ang=Math.PI*(.35+.3*k/8),q=[e[0]+(Math.cos(ang)*vx+Math.sin(ang)*ux)*rr*d,e[1]+(Math.cos(ang)*vy+Math.sin(ang)*uy)*rr*d],g=gyAt(q[0],q[1]);if(g!=null){t+=g;n++}}if(n)lom=Math.max(lom,t/n)}
  let br=0;for(let i=0;i<11;i++){const a=-.15+.025*i;let t=0,n=0;for(let k=0;k<7;k++){const q=ptAt(M[0],M[1],a,-.1+k*.2/6),g=gyAt(q[0],q[1]);if(g!=null){t+=g;n++}}if(n)br=Math.max(br,t/n)}
  const gscore=(lom+br)/cheekRef;
  r.glasses=gscore>=10?(lum(region(grid(-.1,.1,.35,.65,5)).g.length?medC(region(grid(-.1,.1,.35,.65,5)).g):[255,255,255])<skl-110?'sun':'round'):'';
  const shirt=region(grid(len+.9,len+1.4,-.6,.6,7)).g.filter(p=>cdist(p.c,skin)>40);
  // face color: balance the roster. Count how many guys sit in each color family and pick from the emptiest ones.
  // Their shirt color is only used when it falls in one of those under-used families.
  const fam=famOf;
  const counts={};FAMS.forEach(f=>counts[f.k]=0);
  TOONS.filter(t=>!t.filler).forEach(t=>{const k=fam(hexRGB(t.face||t.color));if(k in counts)counts[k]++});
  const minC=Math.min(...FAMS.map(f=>counts[f.k]));
  const open=FAMS.filter(f=>counts[f.k]<=minC+1);
  const sc=shirt.length>8?medC(shirt):null,chroma=sc?Math.max(...sc)-Math.min(...sc):0;
  let face;
  if(sc&&chroma>45&&lum(sc)>45&&open.some(f=>f.k===fam(sc)))face=vivid(sc);
  else{const pickF=open.filter(f=>counts[f.k]===minC);const f=pickF[Math.round(skin[0]+skin[1]*3+len*97)%pickF.length];face=f.c}
  r.face=toHex(face);r.accent=lum(face)>150?'#2b2b30':'#ffffff';
  r.brow=bald?r.fc:r.hc;r.mouth='grin';r.eyes='happy';r.name='';
  ED.dbg={templeF:+templeF.toFixed(2),longF:+longF.toFixed(2),hairH:+hairH.toFixed(2),satR:+satR.toFixed(2),gscore:+gscore.toFixed(1),p145:p145&&Math.round(p145.dist),p160:P(-1.6)&&Math.round(P(-1.6).dist),p130:P(-1.3)&&Math.round(P(-1.3).dist),topBright:Math.round(topBright),t145:p145&&+p145.tex.toFixed(1),len:+len.toFixed(2),hatDist:Math.round(hatDist),hatTex:+hatTex.toFixed(2),lowMean:Math.round(lowMean),score:+score.toFixed(2)};
  return r;
}
function frFill(r){
  const v=(id,x,d)=>{$(id).value=x==null?d:x};
  v('ed-kind',r.kind,'');v('ed-name',r.name,'');v('ed-face',r.face,'#ff6fb5');v('ed-accent',r.accent,'#ffffff');v('ed-shape',r.shape,'egg');
  // older recipes had length baked into the style
  if(['long','longwavy','medwavy'].includes(r.hair)&&r.hlen==null)r={...r,hlen:r.hair==='medwavy'?45:75,hstyle:r.hair==='long'?'straight':'wavy',hair:'middle'};
  v('ed-hair',r.hair==='none'?'short':r.hair,'short');v('ed-hlen',r.hlen,0);v('ed-hstyle',r.hstyle,'straight');v('ed-hc',r.hc,'#3a2a1e');v('ed-facial',r.facial,'');v('ed-fc',r.fc,'#3a2a1e');v('ed-glasses',r.glasses,'');
  v('ed-hat',r.hat,'');v('ed-hatc',r.hatc,'#1d1d22');v('ed-mouth',r.mouth,'grin');v('ed-eyes',r.eyes,'happy');
  v('ed-ears',r.ears,'');v('ed-coat',r.coat,'');v('ed-coatc',r.coatc,'#ffffff');v('ed-snout',r.snout,'');$('ed-ant').value=r.antennae?'1':'';$('ed-eye3').value=r.eye3?'1':'';
  $('ed-spots').value=r.spots?(lum(hexRGB(r.spots))<lum(hexRGB(r.face||'#888888'))?'dark':'light'):'';
  ED.extra={earc:r.earc,earIn:r.earIn,snoutc:r.snoutc,antc:r.antc,pattern:r.pattern};
  frKindUI();
}
// people snoods are always of a player in the pod: never a typed name
function frWho(){const sel=$('ed-who'),was=ED.who||sel.value||(PLAYER&&PLAYER.id);sel.textContent='';
  (POD&&POD.players||[]).forEach(p=>{const o=document.createElement('option');o.value=p.id;
    o.textContent=p.nick+(p.id===PLAYER.id?' (me)':p.mine?'':p.consent?' (they approve it)':' (hasn’t said OK)');o.disabled=!p.mine&&!p.consent;sel.appendChild(o)});
  sel.value=was;if(sel.selectedIndex<0||sel.options[sel.selectedIndex].disabled)sel.value=PLAYER?PLAYER.id:'';frWhoNote()}
function frWhoNote(){const p=(POD&&POD.players||[]).find(x=>x.id===$('ed-who').value);
  $('ed-whonote').textContent=p&&!p.mine?'It goes to '+p.nick+' to approve before it’s in the game.':'People not in the pod can’t be made into snoods.'}
$('ed-who').addEventListener('input',frWhoNote);
function frKindUI(){const k=$('ed-kind').value;$('ed-namerow').hidden=!k;$('ed-whorow').hidden=!!k;if(!k)frWho();$('ed-creature').hidden=!k;$('ed-quickp').hidden=!!k;$('ed-quickc').hidden=!k;
  document.querySelectorAll('#ed-tune .ed-p').forEach(el=>el.hidden=!!k);frHairUI();$('ed-pets').hidden=k!=='animal';$('ed-coatcrow').hidden=!$('ed-coat').value;$('ed-hatcrow').hidden=!$('ed-hat').value;
}
function frRead(){
  const k=$('ed-kind').value,face=$('ed-face').value,base={name:$('ed-name').value.trim()||(k?'Buddy':'Friend'),kind:k,face,accent:$('ed-accent').value,shape:$('ed-shape').value,
    glasses:$('ed-glasses').value,hat:$('ed-hat').value,hatc:$('ed-hatc').value,mouth:$('ed-mouth').value,eyes:$('ed-eyes').value};
  if(k){const sp=$('ed-spots').value,x=ED.extra||{};
    return {...base,ears:$('ed-ears').value,coat:$('ed-coat').value,coatc:$('ed-coatc').value,snout:$('ed-snout').value,antennae:!!$('ed-ant').value,eye3:!!$('ed-eye3').value,
      spots:sp?shade(face,sp==='dark'?-.35:.55).replace(/rgb\((\d+),(\d+),(\d+)\)/,(m,a,b,c)=>toHex([+a,+b,+c])):'',earc:x.earc,earIn:x.earIn,snoutc:x.snoutc,antc:x.antc,pattern:x.pattern}}
  return {...base,hair:$('ed-hair').value,hc:$('ed-hc').value,hlen:+$('ed-hlen').value,hstyle:$('ed-hstyle').value,facial:$('ed-facial').value,fc:$('ed-fc').value,brow:$('ed-hair').value==='bald'?$('ed-fc').value:$('ed-hc').value}}
// design from scratch: start from a random stand-in (animal/alien) or a plain face (person), then tweak
function frNew(kind){
  const pool=kind?THEMES[kind==='animal'?'animals':'aliens'].list:null,fams=FAMS.map(f=>toHex(f.c));
  const r=pool?{...pool[Math.floor(Math.random()*pool.length)],name:''}:{kind:'',face:fams[Math.floor(Math.random()*fams.length)],accent:'#ffffff',shape:'egg',hair:'short',hc:'#3a2a1e',mouth:'grin',eyes:'happy',name:''};
  ED.rec=r;frFill(r);frStep('tune');frPreview();frQuickLabels();
}
document.querySelectorAll('[data-new]').forEach(b=>b.addEventListener('click',()=>frNew(b.dataset.new==='person'?'':b.dataset.new)));
$('ed-shuffle').addEventListener('click',()=>{const pick=(id)=>{const o=$(id).options;$(id).value=o[Math.floor(Math.random()*o.length)].value};
  ['ed-ears','ed-snout','ed-ant','ed-eye3','ed-spots','ed-shape','ed-eyes','ed-mouth','ed-coat'].forEach(pick);
  $('ed-face').value=toHex(FAMS[Math.floor(Math.random()*FAMS.length)].c);ED.extra={};frPreview()});
$('ed-kind').addEventListener('input',()=>{const k=$('ed-kind').value;if(k&&!$('ed-ears').value&&!$('ed-snout').value&&!$('ed-ant').value){
  const r=THEMES[k==='animal'?'animals':'aliens'].list[Math.floor(Math.random()*8)];frFill({...r,name:$('ed-name').value,face:$('ed-face').value})}frKindUI()});
function frPreview(){const c=$('ed-prev'),g=c.getContext('2d');g.clearRect(0,0,c.width,c.height);drawToon(g,c.width/2,c.height/2+6,c.width*.62,frClean(frRead()))}
document.querySelectorAll('#ed-tune input,#ed-tune select').forEach(el=>el.addEventListener('input',()=>{if(el.id==='ed-face'||el.id==='ed-accent')ED.extra={...(ED.extra||{}),earc:undefined,earIn:undefined,snoutc:undefined};$('ed-hatcrow').hidden=!$('ed-hat').value;$('ed-coatcrow').hidden=!$('ed-coat').value;frPreview();frQuickLabels()}));
// pet buttons: tap one to start from it (keeps the name you typed)
[['ed-dogs',PETS.dogs],['ed-cats',PETS.cats]].forEach(([id,list])=>list.forEach(t=>{const b=document.createElement('button');b.type='button';
  const c=document.createElement('canvas');c.width=c.height=112;drawToon(c.getContext('2d'),56,60,78,t);b.appendChild(c);b.appendChild(document.createTextNode(t.name));
  b.addEventListener('click',()=>{frFill({...t,name:$('ed-name').value});frPreview()});$(id).appendChild(b)}));
const QCYCLE={hat:['ed-hat',['','cap','knit','beret']],beard:['ed-facial',['','stubble','beard','bigbeard','longbeard']],glasses:['ed-glasses',['','round','rect','thick','sun']]};
const HLEN=[[0,'none'],[1,'ear length'],[30,'chin length'],[55,'shoulder length'],[80,'long'],[95,'very long']];
function frHairUI(){const L=+$('ed-hlen').value;$('ed-hlenv').textContent=HLEN.filter(h=>L>=h[0]).pop()[1];$('ed-hstylerow').hidden=!!$('ed-kind').value||L===0}
function frQuickLabels(){
  const hat=$('ed-hat').value,fac=$('ed-facial').value,gl=$('ed-glasses').value,hr=$('ed-hair').value;
  const lab={hat:hat?({cap:'Hat: cap',knit:'Hat: knit',beret:'Hat: beret'})[hat]:'Add hat',beard:fac&&fac!=='mustache'?({stubble:'Beard: stubble',beard:'Beard: full',bigbeard:'Beard: big',longbeard:'Beard: long',goatee:'Beard: goatee'})[fac]:'Add beard',
    stache:fac==='mustache'?'Remove mustache':'Add mustache',glasses:gl?({round:'Glasses: round',rect:'Glasses: rectangle',thick:'Glasses: thick',sun:'Sunglasses'})[gl]:'Add glasses'};
  document.querySelectorAll('.ed-quick button').forEach(b=>{const q=b.dataset.q;if(lab[q])b.textContent=lab[q];
    b.classList.toggle('on',(q==='hat'&&!!hat)||(q==='beard'&&!!fac&&fac!=='mustache')||(q==='stache'&&fac==='mustache')||(q==='glasses'&&!!gl))});
  const L=+$('ed-hlen').value;document.querySelector('.ed-quick [data-q=longer]').disabled=L>=100;document.querySelector('.ed-quick [data-q=shorter]').disabled=hr==='bald'&&!L;frHairUI();
}
document.querySelectorAll('.ed-quick button').forEach(b=>b.addEventListener('click',()=>{
  const q=b.dataset.q;
  if(QCYCLE[q]){const [id,list]=QCYCLE[q],el=$(id);let i=list.indexOf(el.value);el.value=list[(i+1)%list.length]}
  else if(q==='stache'){$('ed-facial').value=$('ed-facial').value==='mustache'?'':'mustache'}
  else{// longer: grow out a buzz or bald first, then add length; shorter: take length off, then crop, buzz, bald
    const h=$('ed-hair'),len=$('ed-hlen'),L=+len.value;
    if(q==='longer'){if(['bald','crop'].includes(h.value))h.value=h.value==='bald'?'crop':'short';else len.value=Math.min(100,L+20)}
    else{if(L>0)len.value=Math.max(0,L-20);else h.value=h.value==='crop'?'bald':'crop'}}
  if(q==='hat'&&$('ed-hat').value&&$('ed-hatc').value==='#1d1d22'&&ED.rec&&ED.rec.hatc)$('ed-hatc').value=ED.rec.hatc;
  $('ed-hatcrow').hidden=!$('ed-hat').value;frPreview();frQuickLabels()}));
$('ed-save').addEventListener('click',async()=>{
  if(!POD||!PLAYER)return;const f=frRead(),k=f.kind,b=$('ed-save');
  if(!k&&!$('ed-who').value){$('ed-msg').textContent='Pick who it is.';return}
  b.disabled=true;b.textContent='Saving…';
  try{const r=await rpc('swf_add_snood',{p_code:POD.code,p_player:PLAYER.id,p_kind:k||'person',p_of:k?null:$('ed-who').value,p_name:f.name,p_toon:f});track('snood','');
    await reloadPod();frStep('photo');
    const self=!k&&$('ed-who').value===PLAYER.id;
    if(ED.mode==='me'||self){ED.mode='';ED.who=null;$('ed-h').textContent='Make a snood';$('ed-close').textContent='Close';$('ed-lead').hidden=true}
    $('ed-msg').textContent=r.status==='pending'?'Sent to '+r.name+' to approve. It goes in the game once they say OK.':self?'Nice, you’re in '+POD.name+'! Now add a pet, an animal or an alien, or close and play.':r.name+' is in '+POD.name+'! Make another, or close and play.'}
  catch(e){$('ed-msg').textContent='Couldn’t save: '+e.message}
  b.disabled=false;b.textContent='Add to pod'});
$('ed-back').addEventListener('click',()=>frStep('photo'));
$('ed-close').addEventListener('click',frClose);
document.querySelectorAll('.addfriend').forEach(b=>b.addEventListener('click',()=>frOpen()));
document.querySelectorAll('[data-mk]').forEach(b=>b.addEventListener('click',()=>{const m=b.dataset.mk;
  if(m==='other'){const o=(POD.players||[]).find(p=>p.id!==PLAYER.id&&(p.mine||p.consent));frOpen('other',o&&o.id)}else frOpen(m)}));
window.__fr={open:frOpen,step:frStep,ED};
