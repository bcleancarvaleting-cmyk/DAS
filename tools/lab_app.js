/* ===== DAS Capture Lab: one fixed phone, one locked calibration, every throw recorded ===== */
const $=s=>document.querySelector(s);
const esc=t=>String(t).replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
function logErr(w,e){try{console.warn(w,e);}catch(x){}}
const SUPA_URL='https://ofndlkoqyhthvakkqelk.supabase.co',SUPA_KEY='sb_publishable_AEYWkjrYMQlW2zPrR176oA_gHnxDTeI';
const POS=[['right','Right of the board'],['left','Left of the board'],['k20','Kit: on the ring at 20 (top)'],['k15','Kit: on the ring at 15'],['k16','Kit: on the ring at 16'],['front','Straight on'],['below','Below the board'],['other','Other']];
const TGT=['T20','T19','T3','T11','T6','D16','D8','Bull','Anywhere'];
const L={hands:localStorage.getItem('lab-hands')!=='0',mode:localStorage.getItem('lab-mode')||'throw',step:'start',pos:localStorage.getItem('lab-pos')||'right',tgt:localStorage.getItem('lab-tgt')||'T20',stream:null,zcap:null,zoom:1,W:0,H:0,s:1,PW:0,PH:0,
  pts:null,auto:null,cand:null,Hbi:null,Hib:null,mask:null,maskCount:0,minPx:8,T:16,ref:null,refFull:null,empty:null,prevG:null,still:0,
  cur:[],rows:[],stats:{n:0,right:0,fixed:0,phantom:0,unseen:0},msg:'',status:'',sheet:null,tapMode:false,taps:[],timer:null,sess:Date.now().toString(36),sb:null,user:null,isAdmin:false,q:[],busy:false,view:null,sync:{busy:false,total:0,done:0,err:'',last:0},counts:null};
window.DAS_TEST=true;
const SRC=()=>window.__labSrc||L.video;
const dim=()=>{const e=SRC();return[e.videoWidth||e.width,e.videoHeight||e.height];};
/* ---------- login / upload ---------- */
async function initCloud(){
  try{
    if(!window.supabase)return;
    L.sb=window.supabase.createClient(SUPA_URL,SUPA_KEY,{auth:{persistSession:true,autoRefreshToken:true}});
    const{data}=await L.sb.auth.getSession();L.user=data&&data.session?data.session.user:null;
    if(L.user){const r=await L.sb.from('admins').select('user_id').eq('user_id',L.user.id).maybeSingle();L.isAdmin=!!r.data;}
    render();flushQ();
  }catch(e){logErr('cloud',e);}
}
async function signIn(){
  const em=$('#lem').value.trim(),pw=$('#lpw').value;if(!em||!pw||!L.sb)return;
  L.msg='Signing in…';render();
  const{error}=await L.sb.auth.signInWithPassword({email:em,password:pw});
  if(error){L.msg=error.message;render();return;}
  L.msg='';await initCloud();flushQ(true);
}
const dbp=new Promise(res=>{try{const r=indexedDB.open('das-lab',1);r.onupgradeneeded=()=>r.result.createObjectStore('rows',{keyPath:'k',autoIncrement:true});r.onsuccess=()=>res(r.result);r.onerror=()=>res(null);}catch(e){res(null);}});
async function dbAdd(row){const db=await dbp;if(!db)return;return new Promise(r=>{const t=db.transaction('rows','readwrite');t.objectStore('rows').add({row,up:0,at:Date.now()});t.oncomplete=()=>{refreshCounts().then(render);r();};t.onerror=()=>r();});}
async function dbAll(){const db=await dbp;if(!db)return[];return new Promise(r=>{const q=db.transaction('rows').objectStore('rows').getAll();q.onsuccess=()=>r(q.result||[]);q.onerror=()=>r([]);});}
async function dbMark(k){const db=await dbp;if(!db)return;return new Promise(r=>{const t=db.transaction('rows','readwrite'),o=t.objectStore('rows'),g=o.get(k);g.onsuccess=()=>{if(g.result){g.result.up=1;o.put(g.result);}};t.oncomplete=()=>r();t.onerror=()=>r();});}
async function refreshCounts(){
  const all=await dbAll(),by={};let darts=0,rej=0,up=0,wait=0;
  for(const it of all){const r=it.row,d=r.data||{};if(it.up)up++;else wait++;
    if(d.rejected)rej++;else if(r.kind==='test')darts++;
    const k=d.sess||'?',e=by[k]||(by[k]={sess:k,at:it.at,pos:d.pos,mode:d.mode,n:0,fixed:0,tapped:0,up:0,wait:0,zoom:d.zoom,sum:null});
    if(it.at<e.at)e.at=it.at;if(it.up)e.up++;else e.wait++;
    if(r.kind==='test'&&!d.rejected&&!d.phantom){e.n++;if(d.fixed)e.fixed++;if(d.tapped)e.tapped++;if(d.mode)e.mode=d.mode;if(d.pos)e.pos=d.pos;if(d.zoom)e.zoom=d.zoom;}
    if(r.kind==='fusion'&&d.summary)e.sum=d.summary;}
  L.counts={total:all.length,up,wait,darts,rej,sessions:Object.values(by).sort((a,b)=>b.at-a.at).slice(0,8)};
  L.pending=wait;
}
async function flushQ(manual){
  await refreshCounts();render();
  if(!L.sb||!L.user||!L.isAdmin||L.sync.busy)return;
  if(!manual&&localStorage.getItem('lab-auto')==='0')return;
  const todo=(await dbAll()).filter(r=>!r.up);if(!todo.length)return;
  L.sync={busy:true,total:todo.length,done:0,err:'',last:L.sync.last};render();
  try{
    for(const it of todo){
      const row=it.row,rec={kind:row.kind||'test',reason:row.reason.slice(0,590),amount_mm:row.amount||null,data:row.data,img:row.img&&row.img.length<118000?row.img:null,user_id:L.user.id,device_id:row.dev};
      let {error}=await L.sb.from('cal_log').insert(rec);
      if(error&&rec.img){({error}=await L.sb.from('cal_log').insert({...rec,img:null}));}
      if(error){L.sync.err=error.message;break;}
      await dbMark(it.k);L.sync.done++;if(L.sync.done%4===0){await refreshCounts();render();}
    }
    if(!L.sync.err)L.sync.last=Date.now();
  }catch(e){L.sync.err=String(e&&e.message||e);}
  L.sync.busy=false;await refreshCounts();render();
}
async function clearSent(){
  if(!confirm('Remove the throws that are already uploaded from this phone? Nothing waiting to upload is touched.'))return;
  const db=await dbp;if(!db)return;const all=await dbAll();
  await new Promise(r=>{const t=db.transaction('rows','readwrite'),o=t.objectStore('rows');all.filter(x=>x.up).forEach(x=>o.delete(x.k));t.oncomplete=()=>r();t.onerror=()=>r();});
  await refreshCounts();render();
}
const devId=()=>{let d=localStorage.getItem('lab-dev');if(!d){d=Math.random().toString(36).slice(2)+Date.now().toString(36);localStorage.setItem('lab-dev',d);}return d;};
async function exportAll(){
  const all=await dbAll(),blob=new Blob([JSON.stringify(all.map(r=>r.row))],{type:'application/json'}),a=document.createElement('a');
  a.href=URL.createObjectURL(blob);a.download='das-lab-'+L.sess+'.json';document.body.appendChild(a);a.click();a.remove();
}
/* ---------- camera ---------- */
async function openCamera(){
  L.msg='';render();
  try{
    const portrait=innerHeight>innerWidth*1.1;
    let st=await navigator.mediaDevices.getUserMedia({video:{facingMode:{ideal:'environment'},width:{ideal:1920},height:{ideal:1080}},audio:false});
    L.stream=st;L.video.srcObject=st;await L.video.play().catch(()=>{});
    await new Promise(r=>{if(L.video.videoWidth)r();else L.video.onloadedmetadata=r;});
    if(portrait&&L.video.videoWidth>L.video.videoHeight*1.1&&!L.flipTried){
      L.flipTried=true;st.getTracks().forEach(t=>t.stop());
      st=await navigator.mediaDevices.getUserMedia({video:{facingMode:{ideal:'environment'},width:{ideal:1080},height:{ideal:1920}},audio:false});
      L.stream=st;L.video.srcObject=st;await L.video.play().catch(()=>{});
      await new Promise(r=>{if(L.video.videoWidth)r();else L.video.onloadedmetadata=r;});
    }
    L.zcap=null;L.zoom=1;
    try{const tr=st.getVideoTracks()[0],cap=tr.getCapabilities&&tr.getCapabilities();if(cap&&cap.zoom&&cap.zoom.max>1.05)L.zcap={min:cap.zoom.min||1,max:cap.zoom.max,step:cap.zoom.step||.1};}catch(e){}
    try{if(navigator.wakeLock)navigator.wakeLock.request('screen').catch(()=>{});}catch(e){}
    L.step='cam';render();
    const z=+localStorage.getItem('lab-zoom');if(L.zcap&&z>1)await setZoom(z);
    hunt();
  }catch(e){L.msg='Camera: '+(e&&e.message||e);render();}
}
async function setZoom(z){
  const tr=L.stream&&L.stream.getVideoTracks()[0],c=L.zcap;if(!tr||!c)return;
  z=Math.min(c.max,Math.max(c.min,z));
  try{await tr.applyConstraints({advanced:[{zoom:z}]});L.zoom=z;localStorage.setItem('lab-zoom',z);}catch(e){L.msg='This camera would not zoom';}
  L.pts=null;L.step='cam';render();hunt();
}
async function lockFocus(){
  /* hold focus and exposure where they are, so the picture does not drift between throws */
  try{const tr=L.stream.getVideoTracks()[0],cap=tr.getCapabilities?tr.getCapabilities():{};const adv={};
    if(cap.focusMode&&cap.focusMode.includes('manual')&&cap.focusDistance){const st=tr.getSettings();if(st.focusDistance!=null){adv.focusMode='manual';adv.focusDistance=st.focusDistance;}}
    if(cap.exposureMode&&cap.exposureMode.includes('manual')&&L.keepExposure){adv.exposureMode='manual';}
    if(Object.keys(adv).length)await tr.applyConstraints({advanced:[adv]});}catch(e){}
}
/* ---------- calibration (once, then locked) ---------- */
function fullFrame(){const[W,H]=dim(),c=document.createElement('canvas');c.width=W;c.height=H;c.getContext('2d').drawImage(SRC(),0,0,W,H);return c;}
function runCal(){
  L.msg='Lining up the board…';L.step='calwork';render();
  setTimeout(()=>{
    try{
      const fr=fullFrame();L.W=fr.width;L.H=fr.height;L.calFrame=fr;
      let a;
      if(L.taps&&L.taps.length===4){
        const k=Math.min(1,640/fr.width),w=Math.round(fr.width*k),h=Math.round(fr.height*k),c=document.createElement('canvas');c.width=w;c.height=h;const x=c.getContext('2d',{willReadFrequently:true});x.drawImage(fr,0,0,w,h);
        const r=refineCal2(x.getImageData(0,0,w,h).data,w,h,L.taps.map(([u,v])=>[u*k,v*k]));
        a=r&&r.pts?{ok:r.rms<=3.2&&(r.cover==null||r.cover>=12),pts:r.pts.map(([u,v])=>[u/k,v/k]),auto:r,fail:null}:{ok:false,fail:r&&r.fail||'could not line up the wires'};
        L.taps=[];
      }else a=autoCalibrate(fr);
      if(!a.pts){L.msg='Could not line up the board: '+(a.fail||'unknown')+'. Check the whole board is in view and lit, or tap the 4 points by hand.';L.step='cam';render();return;}
      L.cand=a;L.msg='';L.step='calok';render();
    }catch(e){logErr('cal',e);L.msg='Calibration error: '+(e&&e.message||e);L.step='cam';render();}
  },60);
}
function lockCal(){
  const a=L.cand,pts=a.pts;L.pts=pts;L.auto=a.auto||null;
  L.Hib=solveH(pts,CAL_BOARD);L.Hbi=solveH(CAL_BOARD,pts);CV.Hib=L.Hib;
  L.s=Math.min(1,640/Math.min(L.W,L.H));CV.s=L.s;L.PW=Math.round(L.W*L.s);L.PH=Math.round(L.H*L.s);
  L.proc=document.createElement('canvas');L.proc.width=L.PW;L.proc.height=L.PH;L.pctx=L.proc.getContext('2d',{willReadFrequently:true});
  const m=new Uint8Array(L.PW*L.PH);let c=0;
  for(let y=0;y<L.PH;y++)for(let x=0;x<L.PW;x++){const b=applyH(L.Hib,(x+.5)/L.s,(y+.5)/L.s);if(Math.hypot(b[0],b[1])<235){m[y*L.PW+x]=1;c++;}}
  L.mask=m;L.maskCount=c;
  const q0=applyH(L.Hbi,0,0),q1=applyH(L.Hbi,0,170);L.rpx=Math.hypot(q1[0]-q0[0],q1[1]-q0[1])*L.s;L.mergeR=L.rpx*.6;L.minPx=Math.max(8,20*(L.rpx/100)**2);
  L.calAt=Date.now();L.calStamp={pts:pts.map(p=>p.map(v=>+v.toFixed(1))),W:L.W,H:L.H,rms:a.auto&&a.auto.rms!=null?+a.auto.rms.toFixed(2):null,cover:a.auto&&a.auto.cover,zoom:L.zoom,at:new Date().toISOString()};
  L.hpR=Math.max(8,Math.round(L.rpx*.1));L.T2=14;setEmpty(grab());L.ref=L.empty;L.refHP=L.emptyHP;L.refFull=fullFrame();L.prevG=null;L.still=0;L.cur=[];L.step='throw';L.status='Board locked. Throw.';L.lost=false;setAnchor(L.empty);banner('');
  L.needClear=!!(L.wasMoved&&L.hadDarts);L.wasMoved=L.hadDarts=L.clearMoved=false;if(L.needClear)L.status='Lined up again. Take the darts out.';
  try{AC=AC||new (window.AudioContext||window.webkitAudioContext)();AC.resume();}catch(e){}
  lockFocus();if(L.timer)clearInterval(L.timer);L.timer=setInterval(tick,80);render();
}
/* ---------- follow the phone ---------- */
/* apply a board position: everything that depends on where the board is in the picture */
function applyCal(pts){
  L.pts=pts;L.Hib=solveH(pts,CAL_BOARD);L.Hbi=solveH(CAL_BOARD,pts);CV.Hib=L.Hib;
  const m=new Uint8Array(L.PW*L.PH);let c=0;
  for(let y=0;y<L.PH;y++)for(let x=0;x<L.PW;x++){const b=applyH(L.Hib,(x+.5)/L.s,(y+.5)/L.s);if(Math.hypot(b[0],b[1])<235){m[y*L.PW+x]=1;c++;}}
  L.mask=m;L.maskCount=c;
  const q0=applyH(L.Hbi,0,0),q1=applyH(L.Hbi,0,170);L.rpx=Math.hypot(q1[0]-q0[0],q1[1]-q0[1])*L.s;L.mergeR=L.rpx*.6;L.minPx=Math.max(8,20*(L.rpx/100)**2);
  if(L.calStamp)L.calStamp={...L.calStamp,pts:pts.map(p=>p.map(v=>+v.toFixed(1)))};
}
function setAnchor(g){L.anchorPts=L.pts;L.anchorHP=hpMap(g);L.strikes=0;}
function boardInView(){for(let k=0;k<12;k++){const t=k*Math.PI/6,p=applyH(L.Hbi,170*Math.sin(t),170*Math.cos(t));if(p[0]<0||p[1]<0||p[0]>L.W||p[1]>L.H)return false;}return true;}
/* too far to follow: with no darts in, try finding the board again by itself */
function relock(){
  if(L.cur.length)return false;
  try{const fr=fullFrame(),a=autoCalibrate(fr);if(!a.pts||a.ok===false)return false;
    /* only believe it if it is close to where the board was: never quietly turn the scoring round by a segment */
    const R=L.rpx/L.s;if(a.pts.some((p,i)=>Math.hypot(p[0]-L.pts[i][0],p[1]-L.pts[i][1])>R*.25))return false;
    applyCal(a.pts);if(!boardInView())return false;
    const g=grab();setAnchor(g);setEmpty(g);L.ref=g;L.refHP=L.emptyHP;L.refFull=fr;L.nowFull=null;return true;}catch(e){logErr('relock',e);return false;}
}
/* called whenever the picture is still: compare with how it looked at lock time and move the board with it */
function follow(g){
  const[vw,vh]=dim();if(vw&&(vw!==L.W||vh!==L.H)){phoneMoved('The phone was turned');return;}
  let T=null;try{T=register(hpMap(g),L.anchorHP,1);}catch(e){logErr('follow',e);}
  if(!T||T.n<T.of*.4){
    /* a hand or a person can block the view for a moment, so ask three times */
    if(++L.strikes>=3){if(relock()){L.strikes=0;L.status='Phone moved: lined up again.';render();}else phoneMoved('Phone moved');}
    return;
  }
  L.strikes=0;
  const W=L.PW,H=L.PH,pts=L.anchorPts.map(([x,y])=>{const qx=x*L.s,qy=y*L.s,u=(qx-W/2)/W,v=(qy-H/2)/H;return[(qx-T.X[0]-T.X[1]*u-T.X[2]*v)/L.s,(qy-T.Y[0]-T.Y[1]*u-T.Y[2]*v)/L.s];});
  const moved=Math.max(...pts.map((p,i)=>Math.hypot(p[0]-L.pts[i][0],p[1]-L.pts[i][1])*L.s));
  if(moved>.7){applyCal(pts);if(!boardInView())phoneMoved('The board is not fully in view');}
}
/* red screen, low double beep, and a buzz where the phone allows it (iPhones do not let web pages vibrate) */
function phoneMoved(why){
  if(L.lost)return;L.lost=!L.hands;
  try{if(navigator.vibrate)navigator.vibrate([200,100,200]);}catch(e){}
  try{if(AC){for(const t of[0,.3]){const o=AC.createOscillator(),v=AC.createGain();o.frequency.value=220;v.gain.setValueAtTime(.3,AC.currentTime+t);v.gain.exponentialRampToValueAtTime(.001,AC.currentTime+t+.25);o.connect(v);v.connect(AC.destination);o.start(AC.currentTime+t);o.stop(AC.currentTime+t+.26);}}}catch(e){}
  if(L.hands){
    L.hadDarts=L.cur.length>0;if(L.hadDarts)endVisit();
    if(L.timer)clearInterval(L.timer);L.mark=null;L.pts=null;L.step='cam';L.tinyPrev=null;L.huntSeen=null;L.wasMoved=true;
    banner(why+': lining up again…');render();hunt();return;
  }
  const d=document.createElement('div');d.id='lost';d.style.cssText='position:fixed;inset:0;z-index:40;background:#b00020;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:18px;padding:24px;text-align:center';
  d.innerHTML='<b style="font-size:26px">'+esc(why)+'</b><span style="font-size:18px">Please recalibrate. Darts already saved are kept.</span><button data-a="relock" style="font-size:18px;background:#fff;color:#b00020">Recalibrate</button>';
  document.body.appendChild(d);
}
/* ---------- hands-free: open, find the board, play ---------- */
/* keep looking until the board is found twice in the same place with the picture still, then lock by itself */
function hunt(){
  clearTimeout(L.huntT);
  if(!L.hands||L.step!=='cam'||L.sessDone)return;
  const again=ms=>{L.huntT=setTimeout(hunt,ms);};
  if(L.tapMode||L.view==='send'||document.hidden){again(1000);return;}
  try{
    const c=L.tiny||(L.tiny=document.createElement('canvas'));c.width=64;c.height=64;const x=c.getContext('2d',{willReadFrequently:true});x.drawImage(SRC(),0,0,64,64);
    const d=x.getImageData(0,0,64,64).data;let diffSum=0;if(L.tinyPrev)for(let i=0;i<d.length;i+=4)diffSum+=Math.abs(d[i+1]-L.tinyPrev[i+1]);
    const still=!!L.tinyPrev&&diffSum/4096<6;L.tinyPrev=d;
    if(!still){L.huntSeen=null;again(700);return;}
    const fr=fullFrame();L.W=fr.width;L.H=fr.height;const a=autoCalibrate(fr);
    if(a.pts&&a.ok!==false){
      const prev=L.huntSeen;L.huntSeen=a.pts;
      if(prev&&a.pts.every((p,i)=>Math.hypot(p[0]-prev[i][0],p[1]-prev[i][1])<L.W*.012)){L.huntSeen=null;L.cand=a;L.msg='';lockCal();return;}
      L.msg='Board found. Hold still…';again(500);
    }else{L.huntSeen=null;L.msg='Looking for the board… '+(a.fail||'');again(1500);}
    render();
  }catch(e){logErr('hunt',e);again(2000);}
}
/* record a dart from the detector alone; tap its box if it is wrong */
function autoRecord(g,det){
  const sc=scoreAt(det.bx,det.by),mm=170/L.rpx;
  const d={s:sc.s,m:sc.m,read:{s:sc.s,m:sc.m},bx:det.bx,by:det.by,vx:det.vx,vy:det.vy,auto:[+det.bx.toFixed(2),+det.by.toFixed(2)],autoErr:null,
    ax:det.alt?applyH(L.Hib,det.alt[0]/L.s,det.alt[1]/L.s):null,len:det.len?+(det.len*mm).toFixed(1):null,area:det.area?+(det.area*mm*mm).toFixed(0):null,tc:det.tc,
    fixed:false,phantom:false,unseen:false,tapped:false,t:Date.now(),imgs:null};
  try{d.imgs=cropPair(L.refFull,L.nowFull,det.vx,det.vy);}catch(e){logErr('crop',e);}
  try{d.ov=overview(L.nowFull);}catch(e){}
  setRef(g);L.cur.push(d);L.status=lab(d)+(L.cur.length>=3?' · take the darts out':' · throw the next');
  try{ding();}catch(e){}
  render();
}
function banner(text){
  let d=$('#moved');if(!text){if(d)d.remove();return;}
  if(!d){d=document.createElement('div');d.id='moved';d.style.cssText='position:fixed;left:0;right:0;top:0;z-index:40;background:#b00020;color:#fff;font-weight:800;text-align:center;padding:calc(env(safe-area-inset-top) + 12px) 12px 12px';document.body.appendChild(d);}
  d.textContent=text;
}
/* any touch wakes the sound: phones keep web pages silent until then */
document.addEventListener('pointerdown',()=>{try{AC=AC||new (window.AudioContext||window.webkitAudioContext)();AC.resume();}catch(e){}});
/* coming back to the page: the phone may have shut the camera off */
document.addEventListener('visibilitychange',()=>{
  if(document.hidden||!L.stream)return;const tr=L.stream.getVideoTracks()[0];
  if(tr&&tr.readyState==='ended'){if(L.timer)clearInterval(L.timer);L.pts=null;openCamera();}
  else try{navigator.wakeLock&&navigator.wakeLock.request('screen').catch(()=>{});}catch(e){}
});
/* ---------- detection: empty board vs board after the throw, nothing else ---------- */
function grab(){
  const{PW,PH}=L;L.pctx.drawImage(SRC(),0,0,PW,PH);
  const d=L.pctx.getImageData(0,0,PW,PH).data,n=PW*PH,g=new Float32Array(n),t=new Float32Array(n),o=new Uint8ClampedArray(n);
  for(let i=0,j=0;i<n;i++,j+=4)g[i]=d[j]*.299+d[j+1]*.587+d[j+2]*.114;
  for(let y=0;y<PH;y++)for(let x=0;x<PW;x++){const i=y*PW+x;t[i]=((x?g[i-1]:g[i])+g[i]+(x<PW-1?g[i+1]:g[i]))/3;}
  for(let y=0;y<PH;y++)for(let x=0;x<PW;x++){const i=y*PW+x;o[i]=((y?t[i-PW]:t[i])+t[i]+(y<PH-1?t[i+PW]:t[i]))/3;}
  return o;
}
function medOff(a,b,m){const h=new Int32Array(511);let n=0;for(let i=0;i<a.length;i+=7)if(m[i]){h[a[i]-b[i]+255]++;n++;}let acc=0;for(let k=0;k<511;k++){acc+=h[k];if(acc*2>=n)return k-255;}return 0;}
/* Change = new STRUCTURE, not new light. Each picture has its slow brightness removed (box average), the old picture is scaled to the new one's overall brightness, and only what still differs counts. A shadow, the phone's auto-exposure, flicker from the ring light or a hand's glow do not survive that; a dart does. */
function hpMap(g){
  const W=L.PW,H=L.PH,R=L.hpR,n=W*H,I=new Float64Array((W+1)*(H+1));
  for(let y=0;y<H;y++){let row=0;for(let x=0;x<W;x++){row+=g[y*W+x];I[(y+1)*(W+1)+x+1]=I[y*(W+1)+x+1]+row;}}
  const o=new Float32Array(n);
  for(let y=0;y<H;y++){const y0=Math.max(0,y-R),y1=Math.min(H,y+R+1);for(let x=0;x<W;x++){const x0=Math.max(0,x-R),x1=Math.min(W,x+R+1);
    const sum=I[y1*(W+1)+x1]-I[y0*(W+1)+x1]-I[y1*(W+1)+x0]+I[y0*(W+1)+x0];o[y*W+x]=g[y*W+x]-sum/((x1-x0)*(y1-y0));}}
  return o;
}
function gainFit(g,ref,X,Y){let sx=0,sy=0,sxx=0,sxy=0,n=0;const m=L.mask,W=L.PW,H=L.PH;for(let i=0;i<g.length;i+=5)if(m[i]){
  /* compare the same spot on the board, so line up before judging brightness */
  const px=i%W,py=i/W|0,u=(px-W/2)/W,v=(py-H/2)/H,qx=Math.round(px+X[0]+X[1]*u+X[2]*v),qy=Math.round(py+Y[0]+Y[1]*u+Y[2]*v);if(qx<0||qy<0||qx>=W||qy>=H)continue;
  const x=ref[qy*W+qx],y=g[i];sx+=x;sy+=y;sxx+=x*x;sxy+=x*y;n++;}
  const den=n*sxx-sx*sx;return den>1e-6?Math.max(.6,Math.min(1.6,(n*sxy-sx*sy)/den)):1;}
/* Line the old picture up with the new one. A phone on a mount does not only slide: it twists and breathes a little, so measure the movement in many small patches and fit slide + turn + scale to them. Patches with a dart or hand in them disagree with the rest and are thrown out. */
function register(hg,hr,a){
  const W=L.PW,H=L.PH,m=L.mask,S=64,R=16,found=[];
  for(let ty=R+2;ty+S<H-R-2;ty+=S)for(let tx=R+2;tx+S<W-R-2;tx+=S){
    const pts=[];let tex=0;
    for(let y=ty;y<ty+S;y+=3)for(let x=tx;x<tx+S;x+=3){const i=y*W+x;if(!m[i])continue;pts.push(i);tex+=Math.abs(hr[i+1]-hr[i-1])+Math.abs(hr[i+W]-hr[i-W]);}
    if(pts.length<200||tex/pts.length<8)continue;
    const sad=(dx,dy)=>{let s=0;const o=dy*W+dx;for(const i of pts)s+=Math.abs(hg[i]-a*hr[i+o]);return s/pts.length;};
    let bx=0,by=0,bv=sad(0,0);
    for(let dy=-R;dy<=R;dy+=2)for(let dx=-R;dx<=R;dx+=2){const v=sad(dx,dy);if(v<bv){bv=v;bx=dx;by=dy;}}
    const cx=bx,cy=by;for(let dy=cy-1;dy<=cy+1;dy++)for(let dx=cx-1;dx<=cx+1;dx++){const v=sad(dx,dy);if(v<bv){bv=v;bx=dx;by=dy;}}
    if(Math.abs(bx)>=R||Math.abs(by)>=R)continue;
    const sub=(l,r)=>{const q=l+r-2*bv;return q>1e-6?Math.max(-.5,Math.min(.5,(l-r)/(2*q))):0;};
    found.push([tx+S/2,ty+S/2,bx+sub(sad(bx-1,by),sad(bx+1,by)),by+sub(sad(bx,by-1),sad(bx,by+1))]);
  }
  if(found.length<6)return null;
  /* least squares for d = c0 + c1*x + c2*y, one axis at a time */
  const fit=(set,k)=>{const M=[[0,0,0,0],[0,0,0,0],[0,0,0,0]];for(const f of set){const r=[1,(f[0]-W/2)/W,(f[1]-H/2)/H];for(let i=0;i<3;i++){for(let j=0;j<3;j++)M[i][j]+=r[i]*r[j];M[i][3]+=r[i]*f[k];}}
    for(let c=0;c<3;c++){let p=c;for(let r=c+1;r<3;r++)if(Math.abs(M[r][c])>Math.abs(M[p][c]))p=r;[M[c],M[p]]=[M[p],M[c]];if(Math.abs(M[c][c])<1e-9)return null;for(let r=0;r<3;r++)if(r!==c){const q=M[r][c]/M[c][c];for(let j=c;j<4;j++)M[r][j]-=q*M[c][j];}}
    return[M[0][3]/M[0][0],M[1][3]/M[1][1],M[2][3]/M[2][2]];};
  const med=v=>v.sort((p,q)=>p-q)[v.length>>1];
  /* start from the typical patch movement, then tighten */
  const mx=med(found.map(f=>f[2])),my=med(found.map(f=>f[3]));
  let X=[mx,0,0],Y=[my,0,0],set=found;
  for(const lim of[8,3,1.5,.9,.7]){
    const next=found.filter(f=>{const u=(f[0]-W/2)/W,v=(f[1]-H/2)/H;return Math.hypot(f[2]-X[0]-X[1]*u-X[2]*v,f[3]-Y[0]-Y[1]*u-Y[2]*v)<=lim;});
    if(next.length<6)break;const nx=fit(next,2),ny=fit(next,3);if(!nx||!ny)break;X=nx;Y=ny;set=next;
  }
  return{X,Y,n:set.length,of:found.length};
}
function diff(g,ref,refHP){const n=g.length,D=new Uint8Array(n),m=L.mask,W=L.PW,H=L.PH;let c=0;
  const hg=hpMap(g),hr=refHP||hpMap(ref);
  let T=null;try{T=register(hg,hr,1);}catch(e){logErr('register',e);}
  const X=T?T.X:[0,0,0],Y=T?T.Y:[0,0,0];L.lastShift=[+X[0].toFixed(2),+Y[0].toFixed(2)];L.reg=T?[T.n,T.of]:null;
  const a=gainFit(g,ref,X,Y);
  for(let y=0;y<H;y++){const v0=(y-H/2)/H;for(let x=0;x<W;x++){const i=y*W+x;if(!m[i])continue;
    const u0=(x-W/2)/W,sx=x+X[0]+X[1]*u0+X[2]*v0,sy=y+Y[0]+Y[1]*u0+Y[2]*v0,x0=Math.floor(sx),y0=Math.floor(sy);if(x0<0||y0<0||x0>=W-1||y0>=H-1)continue;
    const u=sx-x0,v=sy-y0,j=y0*W+x0,rv=hr[j]*(1-u)*(1-v)+hr[j+1]*u*(1-v)+hr[j+W]*(1-u)*v+hr[j+W+1]*u*v;
    if(Math.abs(hg[i]-a*rv)>L.T2){D[i]=1;c++;}}}
  return{D,c};}
/* Is this change shaped like a dart? Solid (not just thin lines along the wires), and neither tiny nor sprawling. */
function solid(D){let k=0;const W=L.PW;for(let p=W+1;p<D.length-W-1;p++)if(D[p]&&D[p-1]&&D[p+1]&&D[p-W]&&D[p+W]&&D[p-W-1]&&D[p-W+1]&&D[p+W-1]&&D[p+W+1])k++;return k*(170/L.rpx)**2;}
function dartDoubt(D,det){
  const s=solid(D);if(s<30)return'only thin lines ('+Math.round(s)+' mm2)';
  if(!det)return'no dart shape';
  const mm=170/L.rpx,len=det.len*mm,area=det.area*mm*mm;
  if(len<20||area<200)return'too small ('+Math.round(len)+' mm)';
  if(len>200||area>7000)return'too big ('+Math.round(len)+' mm)';
  return null;
}
/* a dart being pulled out: what changed now looks like the empty board */
function isRemoval(D,e){let n=0,same=0;for(let i=0;i<D.length;i++)if(D[i]){n++;if(!e[i])same++;}return n>0&&same/n>.7;}
/* keep a picture of anything turned down or marked wrong, so the thresholds can be set from real cases */
function logChange(why,pre,now,vx,vy,extra){
  if((L.logged=(L.logged||0)+1)>60)return;
  const row={kind:'test',dev:devId(),reason:`Lab ${why}. ${POS.find(p=>p[0]===L.pos)[1]}, zoom ${L.zoom}x`,img:null,data:{lab:1,v:5,rejected:1,sess:L.sess,why,pos:L.pos,zoom:L.zoom,cal:L.calStamp,reg:L.reg,...(extra||{})}};
  try{const im=cropPair(pre,now,vx,vy);row.img=im.post;row.data.pre=im.pre;row.data.ov=overview(now);}catch(e){}
  L.rows.push(row);dbAdd(row);
}
/* motion between two ticks (cheap, plain brightness) */
function motion(g,p){const n=g.length,m=L.mask,o=medOff(g,p,m);let c=0;for(let i=0;i<n;i++)if(m[i]&&Math.abs(g[i]-p[i]-o)>L.T)c++;return c;}
function tick(){
  if(L.step!=='throw'||L.busy||L.sheet||L.mark||L.lost)return;
  const[vw,vh]=dim();if(vw&&(vw!==L.W||vh!==L.H)){phoneMoved('The phone was turned');return;}
  const g=grab();if(!L.prevG){L.prevG=g;return;}
  const dc=motion(g,L.prevG);L.prevG=g;
  if(dc>L.minPx*.6){L.still=0;if(L.needClear)L.clearMoved=true;if(L.cur.length<3&&!L.cur.some(d=>d.wait))L.status='…';return;}
  L.still++;
  if(L.needClear){if(L.clearMoved&&L.still===38){setEmpty(g);setRef(g);setAnchor(g);L.needClear=false;L.status='Ready. Throw.';render();}return;}
  if(L.still===6){follow(g);if(!L.lost)settled(g);}else if(L.still>6&&L.still%19===0)follow(g);
}
function setEmpty(g){L.empty=g;L.emptyHP=hpMap(g);}
function setRef(g){L.ref=g;L.refHP=hpMap(g);L.refFull=L.nowFull||fullFrame();L.nowFull=null;}
function settled(g){
  L.nowFull=fullFrame();
  const{D,c}=diff(g,L.ref,L.refHP),minPx=L.minPx;
  /* all darts pulled: the board looks like the empty board again */
  const vsEmpty=L.cur.length?diff(g,L.empty,L.emptyHP).D:null;
  if(vsEmpty&&solid(vsEmpty)<30){endVisit();setEmpty(g);setRef(g);L.status='Ready. Throw.';render();return;}
  if(c<minPx){setRef(g);if(!L.cur.length)setEmpty(g);if(!L.cur.length)L.status='Ready. Throw.';render();return;}
  if(c>L.maskCount*.06){L.handSince=L.handSince||Date.now();if(Date.now()-L.handSince>8000){setRef(g);L.handSince=0;}L.status=L.cur.length?'Take the darts out':'Hand on the board…';render();return;}
  L.handSince=0;
  if(L.cur.length>=3){setRef(g);L.status='Take the darts out';render();return;}
  let sx=0,sy=0,sn=0;for(let i=0;i<D.length;i++)if(D[i]){sx+=i%L.PW;sy+=(i/L.PW|0);sn++;}
  const cb=applyH(L.Hib,(sx/sn+.5)/L.s,(sy/sn+.5)/L.s),pref=outDir(L.Hbi,L.W,L.H,cb[0],cb[1]);
  let det=findTip(D,L.PW,L.PH,minPx,L.mergeR,pref);
  if(vsEmpty&&isRemoval(D,vsEmpty)){setRef(g);L.status=L.cur.length?'Take the darts out':'Ready. Throw.';render();return;}
  if(det){det.vx=det.px/L.s;det.vy=det.py/L.s;[det.bx,det.by]=applyH(L.Hib,det.vx,det.vy);det.b0=[det.bx,det.by];tipAdj(det);det.tc=tipCheck(L.refFull,L.nowFull,det.vx,det.vy);}
  /* camera noise along the wires: nothing to say */
  if(solid(D)<30){setRef(g);if(!L.cur.length)L.status='Ready. Throw.';render();return;}
  const why=dartDoubt(D,det);
  if(why){const vx=det?det.vx:(sx/sn)/L.s,vy=det?det.vy:(sy/sn)/L.s;logChange('ignored a change: '+why,L.refFull,L.nowFull,vx,vy);
    setRef(g);L.status='Ignored: '+why+'. Dart in? Press Mark dart.';L.rej=(L.rej||0)+1;render();return;}
  if(L.hands){autoRecord(g,det);return;}
  if(Math.hypot(det.bx,det.by)>RING.do+4)det=null;
  try{ding();}catch(e){}
  openMark(g,det,L.refFull,L.nowFull);
}
function openMark(g,det,pre,now){
  const mm=L.rpx?170/L.rpx:null;
  L.mark={g,pre:pre||L.refFull,post:now||fullFrame(),step:1,tx:null,ty:null,auto:det?{vx:det.vx,vy:det.vy,bx:det.bx,by:det.by,ax:det.alt?applyH(L.Hib,det.alt[0]/L.s,det.alt[1]/L.s):null,len:mm&&det.len?+(det.len*mm).toFixed(1):null,area:mm&&det.area?+(det.area*mm*mm).toFixed(0):null,tc:det.tc==null?null:det.tc}:null};
  render();
}
function saveMark(){
  const M=L.mark;if(!M||M.tx==null)return;
  const b=applyH(L.Hib,M.tx,M.ty),sc=scoreAt(b[0],b[1]),a=M.auto,rd=a?scoreAt(a.bx,a.by):null;
  const d={s:sc.s,m:sc.m,read:rd?{s:rd.s,m:rd.m}:null,bx:b[0],by:b[1],vx:M.tx,vy:M.ty,auto:a?[+a.bx.toFixed(2),+a.by.toFixed(2)]:null,
    autoErr:a?+Math.hypot(a.bx-b[0],a.by-b[1]).toFixed(1):null,ax:a&&a.ax,len:a&&a.len,area:a&&a.area,tc:a&&a.tc,
    fixed:false,phantom:false,unseen:false,tapped:true,t:Date.now(),imgs:null};
  try{d.imgs=cropPair(M.pre,M.post,M.tx,M.ty);}catch(e){logErr('crop',e);}
  try{d.ov=overview(M.post);}catch(e){}
  L.nowFull=M.post;setRef(M.g);
  L.cur.push(d);L.mark=null;L.status=L.cur.length>=3?'Take the darts out':'Saved. Throw the next.';render();
}
function markDartNow(){
  if(L.cur.length>=3)return;
  const g=grab(),{D,c}=diff(g,L.ref,L.refHP);let det=null;
  try{if(c>=L.minPx){let sx=0,sy=0,sn=0;for(let i=0;i<D.length;i++)if(D[i]){sx+=i%L.PW;sy+=(i/L.PW|0);sn++;}
    const cb=applyH(L.Hib,(sx/sn+.5)/L.s,(sy/sn+.5)/L.s),pref=outDir(L.Hbi,L.W,L.H,cb[0],cb[1]);det=findTip(D,L.PW,L.PH,L.minPx,L.mergeR,pref);
    if(det){det.vx=det.px/L.s;det.vy=det.py/L.s;[det.bx,det.by]=applyH(L.Hib,det.vx,det.vy);}}}catch(e){}
  openMark(g,det,L.refFull,fullFrame());
}
/* ---------- tapping the dart point ---------- */
function markHtml(){
  const M=L.mark;if(!M)return '';
  return `<div class="mk"><div class="mkc"><p class="mkt">${M.step===1?'Touch the <b>point</b> of the dart (where it goes into the board). You can slide to adjust.':'Zoomed in. Drag the crosshair onto the exact point, then Save'}</p>
    <canvas id="mkc" width="560" height="560"></canvas>
    <div class="btns">${M.step===1?(M.auto?'<button data-a="mkuse">Use the yellow guess</button>':'')+'<button class="ghost" data-a="mknot">Not a dart</button>':'<button class="go" data-a="mksave">Save this point</button><button class="ghost" data-a="mkback">Back</button>'}</div>
    <div class="btns"><button class="ghost" data-a="mkcancel">Cancel (nothing saved)</button></div></div></div>`;
}
function drawMark(){
  const M=L.mark,cv=$('#mkc');if(!M||!cv)return;const x=cv.getContext('2d'),S=cv.width;x.fillStyle='#000';x.fillRect(0,0,S,S);
  const ppm=(L.rpx/L.s)/170;
  if(M.step===1){
    /* the whole board, filling the square */
    const cx=L.W/2,cy=L.H/2,q0=applyH(L.Hbi,0,0),side=Math.round(2.15*170*ppm);M.v={x0:Math.round(q0[0]-side/2),y0:Math.round(q0[1]-side/2),side};
    x.drawImage(M.post,M.v.x0,M.v.y0,side,side,0,0,S,S);
    const k=S/side,mk=(px,py,col)=>{x.strokeStyle=col;x.lineWidth=2;x.beginPath();x.arc((px-M.v.x0)*k,(py-M.v.y0)*k,14,0,7);x.moveTo((px-M.v.x0)*k-22,(py-M.v.y0)*k);x.lineTo((px-M.v.x0)*k+22,(py-M.v.y0)*k);x.moveTo((px-M.v.x0)*k,(py-M.v.y0)*k-22);x.lineTo((px-M.v.x0)*k,(py-M.v.y0)*k+22);x.stroke();};
    if(M.auto)mk(M.auto.vx,M.auto.vy,'#ffd23f');if(M.tx!=null)mk(M.tx,M.ty,'#19d3c5');
  }else{
    const side=Math.round(34*ppm);M.v2={x0:Math.round(M.tx-side/2),y0:Math.round(M.ty-side/2),side};
    x.drawImage(M.post,M.v2.x0,M.v2.y0,side,side,0,0,S,S);const k=S/side,px=(M.tx-M.v2.x0)*k,py=(M.ty-M.v2.y0)*k;
    x.strokeStyle='#19d3c5';x.lineWidth=2;x.beginPath();x.moveTo(px-26,py);x.lineTo(px-6,py);x.moveTo(px+6,py);x.lineTo(px+26,py);x.moveTo(px,py-26);x.lineTo(px,py-6);x.moveTo(px,py+6);x.lineTo(px,py+26);x.stroke();
    if(M.auto){const ax=(M.auto.vx-M.v2.x0)*k,ay=(M.auto.vy-M.v2.y0)*k;if(ax>0&&ay>0&&ax<S&&ay<S){x.strokeStyle='#ffd23f';x.beginPath();x.arc(ax,ay,10,0,7);x.stroke();}}
  }
}
/* drag the crosshair: whole-board step places it where you touch (and moves with you), the zoom step moves it by how far you drag, so your finger never hides the point */
let mkDrag=null;
document.addEventListener('pointerdown',e=>{
  if(e.target.id!=='mkc'||!L.mark)return;const M=L.mark,cv=e.target,r=cv.getBoundingClientRect();
  try{cv.setPointerCapture(e.pointerId);}catch(_){}
  const u=(e.clientX-r.left)/r.width,v=(e.clientY-r.top)/r.height;
  if(M.step===1){const k=M.v.side;M.tx=M.v.x0+u*k;M.ty=M.v.y0+v*k;mkDrag={step:1};drawMark();}
  else mkDrag={step:2,x:e.clientX,y:e.clientY,tx:M.tx,ty:M.ty,k:M.v2.side/r.width};
  e.preventDefault();
});
document.addEventListener('pointermove',e=>{
  if(!mkDrag||!L.mark)return;const M=L.mark,cv=$('#mkc');if(!cv)return;const r=cv.getBoundingClientRect();
  if(mkDrag.step===1){const k=M.v.side;M.tx=M.v.x0+Math.max(0,Math.min(1,(e.clientX-r.left)/r.width))*k;M.ty=M.v.y0+Math.max(0,Math.min(1,(e.clientY-r.top)/r.height))*k;drawMark();}
  else{M.tx=mkDrag.tx+(e.clientX-mkDrag.x)*mkDrag.k;M.ty=mkDrag.ty+(e.clientY-mkDrag.y)*mkDrag.k;drawMark();}
  e.preventDefault();
});
const mkUp=()=>{if(!mkDrag||!L.mark){mkDrag=null;return;}const st=mkDrag.step;mkDrag=null;if(st===1&&L.mark.tx!=null){L.mark.step=2;render();}};
document.addEventListener('pointerup',mkUp);document.addEventListener('pointercancel',()=>{mkDrag=null;});
/* ---------- is there a dart point at the tip? compare the same small window before and after, at full size ---------- */
function patchZ(src,vx,vy,side){
  const c=document.createElement('canvas');c.width=c.height=side;const x=c.getContext('2d',{willReadFrequently:true});
  x.drawImage(src,Math.round(vx-side/2),Math.round(vy-side/2),side,side,0,0,side,side);
  const d=x.getImageData(0,0,side,side).data,n=side*side,g=new Float32Array(n);let m=0;
  for(let i=0,j=0;i<n;i++,j+=4){g[i]=d[j]*.299+d[j+1]*.587+d[j+2]*.114;m+=g[i];}m/=n;let v=0;for(let i=0;i<n;i++){g[i]-=m;v+=g[i]*g[i];}
  const sd=Math.sqrt(v/n)||1;for(let i=0;i<n;i++)g[i]/=sd;return g;
}
function tipCheck(pre,now,vx,vy){
  try{const ppm=(L.rpx/L.s)/170,side=Math.max(24,Math.round(26*ppm)),a=patchZ(pre,vx,vy,side),b=patchZ(now,vx,vy,side);
    let t=0;for(let i=0;i<a.length;i++)t+=Math.abs(a[i]-b[i]);return t/a.length;}catch(e){return null;}
}
/* ---------- pictures kept with every throw ---------- */
function cropPair(pre,now,vx,vy){
  const mm=170/(L.rpx/L.s),side=Math.round(70/mm);   /* 70 mm square around the tip, in full-size pixels */
  const x0=Math.max(0,Math.min(L.W-side,Math.round(vx-side/2))),y0=Math.max(0,Math.min(L.H-side,Math.round(vy-side/2))),out=Math.min(384,side);
  const one=src=>{const c=document.createElement('canvas');c.width=c.height=out;c.getContext('2d').drawImage(src,x0,y0,side,side,0,0,out,out);return c.toDataURL('image/jpeg',.78);};
  return{pre:one(pre),post:one(now),box:[x0,y0,side],ppm:+(side/70).toFixed(2)};
}
function overview(now){const k=640/L.W,c=document.createElement('canvas');c.width=640;c.height=Math.round(L.H*k);c.getContext('2d').drawImage(now,0,0,c.width,c.height);return c.toDataURL('image/jpeg',.55);}
L.handSince=0;let AC=null;function ding(){AC=AC||new (window.AudioContext||window.webkitAudioContext)();const o=AC.createOscillator(),g=AC.createGain();o.frequency.value=880;g.gain.setValueAtTime(.18,AC.currentTime);g.gain.exponentialRampToValueAtTime(.001,AC.currentTime+.25);o.connect(g);g.connect(AC.destination);o.start();o.stop(AC.currentTime+.26);}
/* ---------- visits and rows ---------- */
const lab=d=>d.phantom?'Not a dart':d.m===0?'Miss':d.s===25?(d.m===2?'Bull':'25'):(d.m===3?'T':d.m===2?'D':'')+d.s;
function endVisit(){
  const cur=L.cur;L.cur=[];
  cur.forEach((d,i)=>{
    if(d.phantom){L.stats.phantom++;} else {L.stats.n++;if(d.fixed)L.stats.fixed++;else L.stats.right++;if(d.unseen)L.stats.unseen++;}
    const same=d.read&&d.s===d.read.s&&d.m===d.read.m;
    const row={kind:'test',dev:devId(),amount:d.fixed&&d.read&&d.bx!=null?null:null,
      reason:`Lab dart: read ${d.read?lab({s:d.read.s,m:d.read.m}):'none'}, answer ${lab(d)}${d.phantom?' (not a dart)':d.unseen?' (not seen)':same?'':' (corrected)'}. ${POS.find(p=>p[0]===L.pos)[1]}, ${L.mode==='placed'?'placed by hand':'aim '+L.tgt}, zoom ${L.zoom.toFixed?L.zoom.toFixed(1):L.zoom}x`,
      img:d.imgs?d.imgs.post:null,
      data:{lab:1,hands:L.hands?1:0,mode:L.mode,sess:L.sess,i:L.stats.n+L.stats.phantom,pos:L.pos,tgt:L.tgt,zoom:L.zoom,cal:L.calStamp,
        read:d.read||null,answer:{s:d.s,m:d.m},fixed:!!d.fixed,phantom:!!d.phantom,unseen:!!d.unseen,
        tip:d.bx!=null?[+d.bx.toFixed(2),+d.by.toFixed(2)]:null,tapped:!!d.tapped,auto:d.auto||null,autoErr:d.autoErr==null?null:d.autoErr,tipPx:d.vx!=null?[+d.vx.toFixed(1),+d.vy.toFixed(1)]:null,alt:d.ax?[+d.ax[0].toFixed(1),+d.ax[1].toFixed(1)]:null,
        len:d.len,area:d.area,tc:d.tc==null?null:+d.tc.toFixed(3),box:d.imgs&&d.imgs.box,ppm:d.imgs&&d.imgs.ppm,pre:d.imgs&&d.imgs.pre,ov:d.ov||null,ua:navigator.userAgent.slice(0,100),at:new Date(d.t).toISOString()}};
    L.rows.push(row);dbAdd(row);
  });
  flushQ();
}
function finish(){
  if(L.cur.length)endVisit();
  const st=L.stats,pct=st.n?Math.round(100*st.right/st.n):0;
  const row={kind:'fusion',dev:devId(),reason:`Lab session: ${POS.find(p=>p[0]===L.pos)[1]}, ${st.n} darts, ${st.fixed} corrected (${pct}% right), ${st.phantom} not-darts, ${st.unseen} not seen, zoom ${L.zoom}x`,
    data:{lab:1,sess:L.sess,summary:{...st,pct},pos:L.pos,zoom:L.zoom,cal:L.calStamp}};
  dbAdd(row).then(flushQ);L.sessDone=true;render();
}
/* ---------- fix sheet ---------- */
function openSheet(i){L.sheet={i,mult:3};render();}
function applyFix(s,m){const d=L.cur[L.sheet.i];if(!d)return;d.s=s;d.m=m;d.phantom=false;d.fixed=!(d.read&&d.read.s===s&&d.read.m===m);L.sheet=null;render();}
function notDart(){const d=L.cur[L.sheet.i];if(d){d.phantom=true;d.fixed=true;}L.sheet=null;render();}
function addUnseen(){if(L.cur.length>=3)return;L.cur.push({s:0,m:0,read:null,bx:null,by:null,fixed:true,phantom:false,unseen:true,t:Date.now(),imgs:null});L.sheet={i:L.cur.length-1,mult:1};render();}
/* ---------- overlay ---------- */
function drawOverlay(){
  const cv=$('#ov');if(!cv)return;const W=L.W||dim()[0],H=L.H||dim()[1];if(!W)return;cv.width=W;cv.height=H;const x=cv.getContext('2d');x.clearRect(0,0,W,H);
  const lw=Math.max(2,W/400);
  const wires=(Hb,col)=>{x.strokeStyle=col;x.lineWidth=lw;
    for(const r of[170,162,107,99,15.9,6.35]){x.beginPath();for(let a=0;a<=360;a+=3){const t=a*Math.PI/180,q=applyH(Hb,r*Math.sin(t),r*Math.cos(t));a?x.lineTo(q[0],q[1]):x.moveTo(q[0],q[1]);}x.stroke();}
    x.lineWidth=lw*.6;for(let b=0;b<20;b++){const t=(b*18+9)*Math.PI/180,p=applyH(Hb,15.9*Math.sin(t),15.9*Math.cos(t)),q=applyH(Hb,170*Math.sin(t),170*Math.cos(t));x.beginPath();x.moveTo(p[0],p[1]);x.lineTo(q[0],q[1]);x.stroke();}};
  if(L.step==='calok'&&L.cand){const Hb=solveH(CAL_BOARD,L.cand.pts);if(Hb)wires(Hb,'rgba(25,211,197,.95)');}
  if(L.step==='throw'&&L.Hbi){wires(L.Hbi,'rgba(25,211,197,.35)');
    L.cur.forEach((d,i)=>{if(d.vx==null||d.phantom)return;const r=W/60;x.strokeStyle='#ffd23f';x.fillStyle='#ffd23f';x.lineWidth=lw*1.3;x.beginPath();x.arc(d.vx,d.vy,r,0,7);x.stroke();x.beginPath();x.moveTo(d.vx-r*1.6,d.vy);x.lineTo(d.vx+r*1.6,d.vy);x.moveTo(d.vx,d.vy-r*1.6);x.lineTo(d.vx,d.vy+r*1.6);x.stroke();x.font=`bold ${r*1.6}px sans-serif`;x.fillText(String(i+1),d.vx+r*1.2,d.vy-r*1.2);});}
  if(L.tapMode){x.fillStyle='#ffd23f';L.taps.forEach(([u,v],i)=>{x.beginPath();x.arc(u,v,W/90,0,7);x.fill();});}
}
/* ---------- view ---------- */
const KEYS=[...Array(20)].map((_,i)=>i+1);
function tilesHtml(){
  if(!L.cur.length)return '';const tab=L.ttab==='board'?'board':'zoom';let body='';
  if(tab==='board'){
    const last=[...L.cur].reverse().find(d=>d.ov);
    if(!last)body='<p class="note">No picture yet.</p>';
    else{const k=640/L.W;body=`<div class="fb"><img src="${last.ov}" alt=""><div class="fbd">${L.cur.map((d,i)=>d.vx==null||d.phantom?'':`<i style="left:${(100*d.vx*k/640).toFixed(2)}%;top:${(100*d.vy*k/(L.H*k)).toFixed(2)}%">${i+1}</i>`).join('')}</div></div>`;}
  }else{
    body='<div class="tzs">'+[0,1,2].map(i=>{const d=L.cur[i];if(!d||!d.imgs)return '<div class="tz empty"></div>';
      return `<button class="tz" data-a="fix" data-v="${i}"><img src="${d.imgs.post}" alt=""><span><small>Dart ${i+1}</small><b>${esc(lab(d))}</b></span></button>`;}).join('')+'</div>';
  }
  return `<div class="dtiles"><div class="ttabs"><button class="${tab==='zoom'?'on':''}" data-a="ttab" data-v="zoom">Zoomed</button><button class="${tab==='board'?'on':''}" data-a="ttab" data-v="board">Full board</button></div>${body}</div>`;
}
const plLabel=()=>POS.find(p=>p[0]===L.pos)[1];
const card=(title,body,cls)=>`<section class="card ${cls||''}"><h3>${title}</h3>${body}</section>`;
function navHtml(){
  const st=L.step,cur=st==='start'?1:(st==='cam'||st==='calwork'||st==='calok')?2:3,steps=['Set up','Camera','Capture'];
  const c=L.counts,pill=L.sync.busy?`<b class="pl sy">Sending ${L.sync.done}/${L.sync.total}</b>`:L.sync.err?'<b class="pl bad">Send failed</b>':!L.user||!L.isAdmin?`<b class="pl off">Local only${c&&c.wait?' · '+c.wait:''}</b>`:c&&c.wait?`<b class="pl wt">${c.wait} waiting</b>`:'<b class="pl ok">All sent</b>';
  return `<nav class="steps">${steps.map((t,i)=>`<span class="${i+1===cur?'on':i+1<cur?'done':''}"><i>${i+1<cur?'✓':i+1}</i>${t}</span>`).join('')}<button class="sendtab ${L.view==='send'?'on':''}" data-a="${L.view==='send'?'back':'sendview'}">${pill}</button></nav>`;
}
function sendPanel(){
  const c=L.counts||{total:0,up:0,wait:0,darts:0,rej:0,sessions:[]},sy=L.sync;
  const who=L.user?(L.isAdmin?'<span class="ok">Signed in · admin · uploads on</span>':'<span class="bad">Signed in, but not an admin: nothing uploads</span>'):'<span class="off">Not signed in: data stays on this phone</span>';
  const login=L.user?'':`<div class="login"><input id="lem" type="email" placeholder="Admin email" autocomplete="username"><input id="lpw" type="password" placeholder="Password" autocomplete="current-password"><button class="go" data-a="login">Sign in</button></div>`;
  const prog=sy.busy?`<div class="bar"><u style="width:${sy.total?Math.round(100*sy.done/sy.total):0}%"></u></div><p class="note">Sending ${sy.done} of ${sy.total}…</p>`:'';
  const last=sy.last?`<p class="note">Last sent ${new Date(sy.last).toLocaleTimeString([],{hour:'2-digit',minute:'2-digit'})}.</p>`:'';
  const sess=c.sessions.length?`<div class="sl">${c.sessions.map(e=>`<div class="sr"><div><b>${new Date(e.at).toLocaleDateString('en-GB',{day:'numeric',month:'short'})} ${new Date(e.at).toLocaleTimeString([],{hour:'2-digit',minute:'2-digit'})}</b><small>${esc((POS.find(p=>p[0]===e.pos)||[0,e.pos||'?'])[1])} · ${e.mode==='placed'?'placed':'thrown'} · ${e.zoom?(+e.zoom).toFixed(1)+'×':''}</small></div><div class="sn"><b>${e.n}</b><small>darts${e.sum?' · '+e.sum.pct+'% right':''}</small></div><em class="${e.wait?'wt':'ok'}">${e.wait?e.wait+' waiting':'sent'}</em></div>`).join('')}</div>`:'<p class="note">No sessions yet.</p>';
  return card('Send',`<p class="who">${who}</p>${login}
    <div class="kp3"><div><b>${c.darts}</b><small>darts saved</small></div><div><b>${c.wait}</b><small>waiting</small></div><div><b>${c.up}</b><small>sent</small></div></div>
    ${prog}${sy.err?`<div class="warn">${esc(sy.err)}</div>`:''}${last}
    <button class="go" data-a="sendnow" ${sy.busy||!L.user||!L.isAdmin||!c.wait?'disabled':''}>${sy.busy?'Sending…':c.wait?`Send ${c.wait} now`:'Everything is sent'}</button>
    <label class="tg"><input type="checkbox" data-a="autosend" ${localStorage.getItem('lab-auto')==='0'?'':'checked'}> Send automatically after each set of darts</label>`)
   +card('Sessions on this phone',sess+`<div class="btns"><button class="ghost" data-a="export">Export everything as a file</button><button class="ghost" data-a="clearsent" ${c.up?'':'disabled'}>Free space (remove sent)</button></div>`)
   +`<button class="ghost" data-a="back">← Back</button>`;
}
function panel(){
  const st=L.stats,pct=st.n?Math.round(100*st.right/st.n):0,pl=plLabel();
  if(L.view==='send')return sendPanel();
  if(L.step==='start')return card('Set up',`<label>Phone position<select id="spos">${POS.map(p=>`<option value="${p[0]}" ${p[0]===L.pos?'selected':''}>${p[1]}</option>`).join('')}</select></label>
    <label>Aim at<select id="stgt">${TGT.map(t=>`<option ${t===L.tgt?'selected':''}>${t}</option>`).join('')}</select></label>
    <p class="note">Fixed phone, board clear of darts, whole board in view. Zoom in as far as the whole board still fits.</p>
    <button class="go" data-a="cam">Open the camera</button>`);
  if(L.step==='cam')return card('Frame the board',`${L.zcap?`<div class="zr"><button data-a="zout">−</button><b>${(+L.zoom).toFixed(1)}×</b><button data-a="zin">+</button></div>`:'<p class="note">This phone has no web zoom. Move it back or forward instead.</p>'}
    <ul class="tips"><li>Take every dart out</li><li>Whole board in view, out to the edge of the doubles</li><li>Keep the phone still from here on</li></ul>
    ${L.msg?`<div class="warn">${esc(L.msg)}</div>`:''}<button class="go" data-a="cal">Line up the board</button><button class="ghost" data-a="tap">${L.tapMode?'Cancel tapping':'Tap the 4 points by hand instead'}</button>
    ${L.tapMode?`<p class="note">Tap: ${['top of the double ring at 20','double ring at 6 (right)','double ring at 3 (bottom)','double ring at 11 (left)'][L.taps.length]||'done'} (${L.taps.length}/4)</p>`:''}`);
  if(L.step==='calwork')return card('Lining up…',`<p class="note">${esc(L.msg)}</p>`);
  if(L.step==='calok'){const a=L.cand.auto;return card('Check the line-up',`<p class="note">${a&&a.rms!=null?`Fit within about <b>${a.rms.toFixed(1)} mm</b>, found in ${a.cover}/20 segments. `:''}${L.cand.ok?'Looks good.':'<b>The fit is loose. Try again or tap the points.</b>'} The teal lines should sit on the wires of the real board.</p>
    <button class="go" data-a="lock">The lines sit on the wires: lock it</button><button class="ghost" data-a="cal">Try again</button>`);}
  if(L.step==='throw'){
    const boxes=[0,1,2].map(i=>{const d=L.cur[i];return d?`<button class="db ${d.fixed?'fx':''} ${d.unseen?'un':''} ${d.phantom?'ph':''}" data-a="fix" data-v="${i}"><small>Dart ${i+1}${d.unseen?' · not seen':d.fixed?' · changed':''}</small><b>${lab(d)}</b></button>`:`<div class="db empty"><small>Dart ${i+1}</small><b>–</b></div>`;}).join('');
    const shown=st.n+L.cur.filter(d=>!d.phantom).length;
    return `<section class="card thr"><div class="aim"><div><span>${L.mode==='placed'?'Placing by hand':'Aim'}</span>${L.mode==='placed'?'':`<b>${esc(L.tgt)}</b>`}</div><em>${esc(pl)} · ${(+L.zoom).toFixed(1)}×</em></div>
      <div class="mt2"><button class="${L.mode==='throw'?'on':''}" data-a="mode" data-v="throw">Throwing</button><button class="${L.mode==='placed'?'on':''}" data-a="mode" data-v="placed">Placing by hand</button></div>
      <div class="stat">${esc(L.status)}</div>
      <div class="boxes">${boxes}</div>${tilesHtml()}
      <div class="btns"><button class="go" style="margin:0" data-a="markbtn" ${L.cur.length>=3?'disabled':''}>Mark a dart</button><button data-a="pull">Darts are out</button></div>
      <div class="kp"><div><b>${shown}</b><small>darts</small></div><div><b>${pct}%</b><small>right</small></div><div><b>${st.fixed}</b><small>changed</small></div><div><b>${st.phantom}</b><small>not darts</small></div><div><b>${L.rej||0}</b><small>ignored</small></div></div></section>
      <section class="card"><details><summary>More</summary><div class="btns"><button class="ghost" data-a="tgtnext">Change aim</button><button class="ghost" data-a="chk">Check alignment</button></div><div class="btns"><button class="ghost" data-a="recal">Recalibrate</button><button class="ghost" data-a="unseen" ${L.cur.length>=3?'disabled':''}>Add a dart manually</button></div>${L.msg?`<p class="note">${esc(L.msg)}</p>`:''}</details>
      <button class="go" data-a="finish">Finish session</button></section>`;}
  return '';
}
function sheet(){
  if(!L.sheet)return '';const m=L.sheet.mult;
  return `<div class="sheet"><div class="sc"><div class="mt">${[[1,'Single'],[2,'Double'],[3,'Treble']].map(([v,t])=>`<button class="${m===v?'on':''}" data-a="mult" data-v="${v}">${t}</button>`).join('')}</div>
    <div class="kg">${KEYS.map(n=>`<button data-a="key" data-v="${n}">${n}</button>`).join('')}<button data-a="key" data-v="25">${m===2?'Bull':'25'}</button><button data-a="key" data-v="0">Miss</button></div>
    <div class="btns"><button class="ghost" data-a="notdart">Not a dart</button><button class="ghost" data-a="sheetx">Cancel</button></div></div></div>`;
}
function render(){
  const root=$('#ui');if(!root)return;
  if(L.sessDone){const st=L.stats,pct=st.n?Math.round(100*st.right/st.n):0;root.innerHTML=`<div class="card"><h3>Session saved</h3><div class="kp"><div><b>${st.n}</b><small>darts</small></div><div><b>${pct}%</b><small>right</small></div><div><b>${st.fixed}</b><small>changed</small></div><div><b>${st.phantom}</b><small>not darts</small></div></div><p class="note">${L.pending?L.pending+' waiting to send. ':'Everything is sent. '}${L.user&&L.isAdmin?'':'Sign in as admin on the Send page to upload. '}</p><button class="go" data-a="sendview">Open Send</button><button class="ghost" data-a="again">New session</button></div>`;return;}
  const nv=$('#nav');if(nv)nv.innerHTML=navHtml();
  root.innerHTML=panel()+(L.view==='send'?'':`<label class="tg"><input type="checkbox" data-a="hands" ${L.hands?'checked':''}> Hands-free (untick to tap each dart point)</label>`)+sheet()+markHtml();if(L.mark)drawMark();
  const v=$('#stage');if(v)v.hidden=L.step==='start'||L.view==='send';
  drawOverlay();
}
document.addEventListener('click',e=>{
  const b=e.target.closest('[data-a]');if(!b)return;const a=b.dataset.a,v=b.dataset.v;
  switch(a){
    case 'cam':L.pos=$('#spos').value;L.tgt=$('#stgt').value;localStorage.setItem('lab-pos',L.pos);localStorage.setItem('lab-tgt',L.tgt);openCamera();break;
    case 'login':signIn();break;
    case 'zin':setZoom((L.zoom||1)+(L.zcap&&L.zcap.max>4?.5:.25));break;
    case 'zout':setZoom((L.zoom||1)-(L.zcap&&L.zcap.max>4?.5:.25));break;
    case 'cal':L.taps=[];L.tapMode=false;runCal();break;
    case 'tap':L.tapMode=!L.tapMode;L.taps=[];render();break;
    case 'lock':lockCal();break;
    case 'relock':if(L.cur.length)endVisit();{const d=$('#lost');if(d)d.remove();}L.lost=false;if(L.timer)clearInterval(L.timer);L.pts=null;L.step='cam';L.msg='';render();break;
    case 'recal':if(L.timer)clearInterval(L.timer);L.step='cam';L.msg='';L.tinyPrev=null;L.huntSeen=null;render();hunt();break;
    case 'chk':checkAlign();break;
    case 'fix':openSheet(+v);break;
    case 'ttab':L.ttab=v;render();break;
    case 'mode':L.mode=v;localStorage.setItem('lab-mode',v);render();break;
    case 'markbtn':markDartNow();break;
    case 'mkuse':if(L.mark&&L.mark.auto){L.mark.tx=L.mark.auto.vx;L.mark.ty=L.mark.auto.vy;L.mark.step=2;render();}break;
    case 'mksave':saveMark();break;
    case 'mkback':if(L.mark){L.mark.step=1;render();}break;
    case 'mkcancel':L.mark=null;render();break;
    case 'mknot':if(L.mark){{const a=L.mark.auto;logChange('tap screen: not a dart',L.mark.pre,L.mark.post,a?a.vx:L.W/2,a?a.vy:L.H/2,{auto:a});}L.nowFull=L.mark.post;setRef(L.mark.g);L.mark=null;L.stats.phantom++;L.status='Marked as not a dart';render();}break;
    case 'mult':L.sheet.mult=+v;render();break;
    case 'key':{const n=+v;if(n===0)applyFix(0,0);else if(n===25)applyFix(25,L.sheet.mult===2?2:1);else applyFix(n,L.sheet.mult);break;}
    case 'notdart':notDart();break;
    case 'sheetx':L.sheet=null;render();break;
    case 'unseen':addUnseen();break;
    case 'pull':L.needClear=false;if(!L.cur.length){setEmpty(grab());setRef(L.empty);setAnchor(L.empty);L.status='Ready. Throw.';render();}if(L.cur.length){endVisit();setEmpty(grab());setRef(L.empty);L.status='Ready. Throw.';render();}break;
    case 'tgtnext':{const i=(TGT.indexOf(L.tgt)+1)%TGT.length;L.tgt=TGT[i];localStorage.setItem('lab-tgt',L.tgt);render();break;}
    case 'finish':finish();break;
    case 'again':location.reload();break;
    case 'export':exportAll();break;
    case 'sendview':L.view='send';refreshCounts().then(render);break;
    case 'back':L.view=null;render();break;
    case 'sendnow':flushQ(true);break;
    case 'clearsent':clearSent();break;
  }
});
document.addEventListener('change',e=>{if(e.target.dataset&&e.target.dataset.a==='autosend'){localStorage.setItem('lab-auto',e.target.checked?'1':'0');}if(e.target.dataset&&e.target.dataset.a==='hands'){L.hands=e.target.checked;localStorage.setItem('lab-hands',L.hands?'1':'0');hunt();}if(e.target.id==='spos'){L.pos=e.target.value;}if(e.target.id==='stgt'){L.tgt=e.target.value;}});
function checkAlign(){
  L.msg='Checking…';render();
  setTimeout(()=>{try{const fr=fullFrame(),a=autoCalibrate(fr);
    if(!a.pts){L.msg='Could not re-measure: '+(a.fail||'');render();return;}
    let mx=0;for(let i=0;i<4;i++){const p=applyH(L.Hib,a.pts[i][0],a.pts[i][1]),q=CAL_BOARD[i];mx=Math.max(mx,Math.hypot(p[0]-q[0],p[1]-q[1]));}
    L.msg=`Board is ${mx.toFixed(1)} mm from where it was locked. ${mx>2?'Recalibrate.':'Fine.'}`;render();}catch(e){L.msg='Check failed';render();}},50);
}
/* tapping the 4 points on the picture */
document.addEventListener('click',e=>{
  if(!L.tapMode||L.step!=='cam')return;const st=$('#stage');if(!st||!st.contains(e.target))return;
  const r=L.video.getBoundingClientRect(),W=L.video.videoWidth,H=L.video.videoHeight,u=(e.clientX-r.left)/r.width*W,v=(e.clientY-r.top)/r.height*H;
  L.taps.push([u,v]);if(L.taps.length===4){L.tapMode=false;runCal();}else render();
},true);
window.addEventListener('DOMContentLoaded',()=>{L.video=$('#vid');refreshCounts().then(render);render();initCloud();if(L.hands&&!window.__labSrc)openCamera();});
window.__L=L;
