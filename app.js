const KEY='at-jesus-feet-v1';
const APP_VERSION=1; // بصمة الإصدار الظاهرة «الإصدار ١» بقرار المستخدم في 2026-12-30 مع الحفاظ على آخر تحديث كاملًا
const APP_MARK='B.C.H'; // Baptist Church Homs
function versionStamp(){return 'الإصدار '+String(APP_VERSION).replace(/\d/g,d=>'٠١٢٣٤٥٦٧٨٩'[d])+' · '+APP_MARK}
function versionFooterHTML(){return `<footer class="versionFooter">${versionStamp()}</footer>`}

/* ---------- تحديث التطبيق إلى أحدث إصدار ---------- */
const APP_BUILD=36; // رقم البناء الداخلي: يجب أن يطابق ?v= في index.html ونسخة عامل الخدمة، ويُرفع مع كل نشر
const APP_UPDATE_PENDING_KEY='at-jesus-feet-pending-update';
let appUpdateState={phase:'idle',message:'اضغط الزر للتحقق من وجود تحديث جديد.',remoteBuild:null,remoteStamp:'',checkedAt:null,justUpdated:false};
let appUpdatePromise=null;
let appUpdateRegistration=null;
let appUpdateReloading=false;
function appUpdateButtonLabel(){
 if(appUpdateState.phase==='checking')return 'جارٍ التحقق…';
 if(appUpdateState.phase==='updating')return 'جارٍ التحديث…';
 if(appUpdateState.phase==='available')return 'تحديث النسخة الآن';
 if(appUpdateState.phase==='error')return 'إعادة محاولة التحديث';
 return 'التحقق من التحديث';
}
function appUpdatePanelHTML(){
 const busy=appUpdateState.phase==='checking'||appUpdateState.phase==='updating';
 const checked=appUpdateState.checkedAt?`<span class="appUpdateChecked">آخر فحص: ${esc(appUpdateState.checkedAt)}</span>`:'';
 return `<section class="appUpdatePanel" aria-label="تحديث التطبيق">
  <div class="appUpdateText"><b>تحديث التطبيق</b>
  <span>النسخة الحالية: ${versionStamp()}</span>
  <span class="appUpdateStatus appUpdate-${appUpdateState.phase}" role="status" aria-live="polite">${esc(appUpdateState.message)}</span>${checked}</div>
  <button class="primary appUpdateBtn" id="appUpdateBtn" ${busy?'disabled':''}>${appUpdateButtonLabel()}</button>
 </section>`;
}
function setAppUpdateState(patch){
 appUpdateState=Object.assign({},appUpdateState,patch);
 if(typeof render==='function'&&document.getElementById('app'))render(true);
}
function bindAppUpdate(){
 const btn=document.getElementById('appUpdateBtn');
 if(!btn)return;
 btn.onclick=()=>{
  if(appUpdateState.phase==='available')applyAppUpdate();
  else checkForAppUpdate(true);
 };
}
function cleanAppUpdateUrl(){
 try{
  const url=new URL(location.href);
  if(url.searchParams.has('appUpdated')){
   url.searchParams.delete('appUpdated');
   history.replaceState(null,'',url.pathname+(url.search?url.search:'')+url.hash);
  }
 }catch(e){}
}
function restoreAppUpdateMarker(){
 cleanAppUpdateUrl();
 try{
  const raw=sessionStorage.getItem(APP_UPDATE_PENDING_KEY);
  if(!raw)return;
  sessionStorage.removeItem(APP_UPDATE_PENDING_KEY);
  const pending=JSON.parse(raw);
  if(pending&&Number(pending.targetBuild)>0&&APP_BUILD>=Number(pending.targetBuild)){
   appUpdateState={phase:'updated',message:'تم تحديث النسخة إلى آخر إصدار ✓',remoteBuild:APP_BUILD,remoteStamp:versionStamp(),checkedAt:null,justUpdated:true};
  }else if(pending&&Number(pending.targetBuild)>APP_BUILD){
   appUpdateState={phase:'available',message:'لم يكتمل التحديث بعد. اضغط «تحديث النسخة الآن» لإكماله.',remoteBuild:Number(pending.targetBuild),remoteStamp:'',checkedAt:null,justUpdated:false};
  }
 }catch(e){}
}
restoreAppUpdateMarker();
async function fetchLatestAppBuild(){
 const indexUrl=new URL(appBasePath()+'index.html',location.href);
 indexUrl.searchParams.set('app-update-check',String(Date.now()));
 const res=await fetch(indexUrl.href,{cache:'no-store',credentials:'same-origin',headers:{'Cache-Control':'no-cache'}});
 if(!res.ok)throw new Error('رد الخادم '+res.status);
 const html=await res.text();
 const match=html.match(/app\.js\?v=(\d+)/);
 if(!match)throw new Error('لم يظهر رقم بناء النسخة المنشورة');
 const build=parseInt(match[1],10);
 let stamp='';
 if(build>APP_BUILD){
  try{
   const appUrl=new URL(appBasePath()+'app.js',location.href);
   appUrl.searchParams.set('v',String(build));
   appUrl.searchParams.set('app-update-check',String(Date.now()));
   const appRes=await fetch(appUrl.href,{cache:'no-store',credentials:'same-origin',headers:{'Cache-Control':'no-cache'}});
   if(appRes.ok){
    const js=await appRes.text();
    const versionMatch=js.match(/const APP_VERSION\s*=\s*(\d+)/);
    const markMatch=js.match(/const APP_MARK\s*=\s*'([^']+)'/);
    if(versionMatch)stamp='الإصدار '+String(versionMatch[1]).replace(/\d/g,d=>'٠١٢٣٤٥٦٧٨٩'[d])+(markMatch?' · '+markMatch[1]:'');
   }
  }catch(e){}
 }
 return {build:build,stamp:stamp};
}
async function getAppUpdateRegistration(){
 if(!('serviceWorker' in navigator))return null;
 if(appUpdateRegistration)return appUpdateRegistration;
 const reg=await navigator.serviceWorker.register(appBasePath()+'OneSignalSDKWorker.js',{scope:appBasePath(),updateViaCache:'none'});
 appUpdateRegistration=reg;
 reg.addEventListener('updatefound',()=>{
  const worker=reg.installing;
  if(!worker)return;
  worker.addEventListener('statechange',()=>{
   if(worker.state==='installed'&&navigator.serviceWorker.controller&&appUpdateState.phase!=='updating'){
    setAppUpdateState({phase:'available',message:'يوجد تحديث جديد جاهز. اضغط «تحديث النسخة الآن» لتطبيقه.'});
   }
  });
 });
 return reg;
}
function appUpdateCheckedTime(){
 try{return new Date().toLocaleTimeString('ar',{hour:'2-digit',minute:'2-digit'})}catch(e){return ''}
}
async function checkForAppUpdate(manual){
 if(appUpdatePromise)return appUpdatePromise;
 appUpdatePromise=(async()=>{
  setAppUpdateState({phase:'checking',message:appUpdateState.justUpdated?'تم تحديث النسخة إلى آخر إصدار ✓ — جارٍ التأكد أنه لا يوجد أحدث منه…':'جارٍ التحقق من آخر إصدار…'});
  try{
   const latest=await fetchLatestAppBuild();
   let reg=null;
   try{reg=await getAppUpdateRegistration();if(reg)await reg.update()}catch(e){}
   const checkedAt=appUpdateCheckedTime();
   if(latest.build>APP_BUILD||(reg&&reg.waiting)){
    setAppUpdateState({phase:'available',remoteBuild:latest.build,remoteStamp:latest.stamp,checkedAt:checkedAt,justUpdated:false,
     message:latest.stamp?'يوجد تحديث جديد: '+latest.stamp+'. اضغط «تحديث النسخة الآن» لتطبيقه.':'يوجد تحديث جديد جاهز. اضغط «تحديث النسخة الآن» لتطبيقه.'});
   }else if(appUpdateState.justUpdated){
    setAppUpdateState({phase:'updated',remoteBuild:latest.build,remoteStamp:versionStamp(),checkedAt:checkedAt,message:'تم تحديث النسخة إلى آخر إصدار ✓'});
   }else{
    setAppUpdateState({phase:'latest',remoteBuild:latest.build,remoteStamp:versionStamp(),checkedAt:checkedAt,message:'النسخة محدثة إلى آخر إصدار ✓'});
   }
  }catch(e){
   const reason=(e&&e.message)?e.message:String(e);
   setAppUpdateState({phase:'error',checkedAt:appUpdateCheckedTime(),message:'تعذّر التحقق من التحديث الآن. تحقق من الاتصال واضغط الزر للمحاولة مجددًا. ('+reason+')'});
  }
 })().finally(()=>{appUpdatePromise=null});
 return appUpdatePromise;
}
function waitForAppWorker(reg,timeoutMs){
 return new Promise(resolve=>{
  if(!reg){resolve(false);return}
  let done=false;
  const finish=value=>{if(!done){done=true;resolve(value)}};
  const timer=setTimeout(()=>finish(false),timeoutMs||8000);
  const finishAndClear=value=>{clearTimeout(timer);finish(value)};
  const watch=worker=>{
   if(!worker)return false;
   if(worker.state==='activated'){finishAndClear(true);return true}
   worker.addEventListener('statechange',()=>{
    if(worker.state==='activated')finishAndClear(true);
    else if(worker.state==='installed'&&reg.waiting)reg.waiting.postMessage({type:'SKIP_WAITING'});
    else if(worker.state==='redundant')finishAndClear(false);
   });
   return true;
  };
  if(reg.waiting){
   reg.waiting.postMessage({type:'SKIP_WAITING'});
   watch(reg.waiting);
  }else if(reg.installing){
   watch(reg.installing);
  }else{
   finishAndClear(true);
  }
  if('serviceWorker' in navigator){
   navigator.serviceWorker.addEventListener('controllerchange',()=>finishAndClear(true),{once:true});
  }
 });
}
async function applyAppUpdate(){
 if(appUpdateState.phase==='checking'||appUpdateState.phase==='updating')return;
 setAppUpdateState({phase:'updating',message:'جارٍ تنزيل التحديث وتطبيقه… لا تغلق التطبيق.'});
 try{
  const latest=await fetchLatestAppBuild();
  let reg=null;
  try{reg=await getAppUpdateRegistration()}catch(e){}
  if(latest.build<=APP_BUILD&&!(reg&&(reg.waiting||reg.installing))){
   setAppUpdateState({phase:'latest',remoteBuild:latest.build,remoteStamp:versionStamp(),checkedAt:appUpdateCheckedTime(),message:'النسخة محدثة إلى آخر إصدار ✓'});
   return;
  }
  try{
   if(reg){await reg.update();await waitForAppWorker(reg,8000)}
  }catch(e){/* إعادة التحميل برابط جديد قد تجلب النسخة المنشورة حتى لو تأخر عامل الخدمة */}
  try{sessionStorage.setItem(APP_UPDATE_PENDING_KEY,JSON.stringify({targetBuild:Math.max(latest.build,APP_BUILD),at:Date.now()}))}catch(e){}
  appUpdateReloading=true;
  const url=new URL(location.href);
  url.searchParams.set('appUpdated',String(Date.now()));
  location.replace(url.href);
 }catch(e){
  const reason=(e&&e.message)?e.message:String(e);
  setAppUpdateState({phase:'error',checkedAt:appUpdateCheckedTime(),message:'تعذّر تطبيق التحديث الآن. تحقق من الاتصال واضغط الزر للمحاولة مجددًا. ('+reason+')'});
 }
}
function initAppUpdate(){
 if('serviceWorker' in navigator){
  navigator.serviceWorker.addEventListener('controllerchange',()=>{
   if(appUpdateReloading)return;
   if(appUpdateState.phase!=='updating'&&appUpdateState.phase!=='checking')checkForAppUpdate(false);
  });
 }
 checkForAppUpdate(false);
}
const SB_URL='https://ucswynbqdrugqgumtgrr.supabase.co';
const SB_KEY='eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InVjc3d5bmJxZHJ1Z3FndW10Z3JyIiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTg0NjE1NzIsImV4cCI6MjExNDAzNzU3Mn0.ERFtZsNO4AD-8KttgETq3PsefvR33DeHHguaPqN3mAI';
const ROW_ID='at-jesus-feet';
const DEFAULT_SERVICES=['الرياضة الروحية','الوعظ','الترنيم','العزف','الميديا','الاستقبال','الشبيبة الناشئة','الشبيبة الثانوية','الشبيبة الجامعية','خدمة الأولاد','التصوير'];
const ROLES=['الترنيم','الوعظ','العزف','الميديا','التصوير','الاستقبال','الأولاد'];
const ROLE_SERVICE={'الأولاد':'خدمة الأولاد'};
const MONTHS_AR=['كانون الثاني','شباط','آذار','نيسان','أيار','حزيران','تموز','آب','أيلول','تشرين الأول','تشرين الثاني','كانون الأول'];
function sbHeaders(extra){return Object.assign({'apikey':SB_KEY,'Authorization':'Bearer '+SB_KEY,'Content-Type':'application/json'},extra||{})}

/* ---------- حماية البيانات: تجزئة الرموز والوسيط والنسخة الاحتياطية ---------- */
// لا يُحفظ أي رمز PIN نصًا واضحًا في البيانات المتزامنة أو localStorage:
// كل شخص له pinHash+pinSalt (SHA-256 بملح عشوائي)، والتحقق يقارن التجزئة.
// اعتماد الدخول الحالي (code+pin) محفوظ على هذا الجهاز (localStorage) بقرار
// المستخدم في 2026-12-30 حتى تبقى الجلسة مسجلة عند إعادة الفتح ولا يضطر
// للدخول من جديد؛ زر «تسجيل خروج» الصريح في الإعدادات يمسحه وينهي الجلسة.
// حتى تمر كل قراءة/كتابة عبر وسيط church-data-gateway، ولا يدخل البيانات أبدًا.
// قبل الدخول لا تُقرأ بيانات الكنيسة إطلاقًا، ولا رجوع لقراءة anon المباشرة.
const GATEWAY_FUNCTION='church-data-gateway';
const CRED_KEY='at-jesus-feet-cred';
let syncError=''; // آخر خطأ مزامنة عبر الوسيط، يظهر بصدق ولا يُبتلع
let pendingRestore=null; // نسخة مفكوكة بانتظار تأكيد صريح قبل أي كتابة
function sha256Sync(ascii){
 const K=[0x428a2f98,0x71374491,0xb5c0fbcf,0xe9b5dba5,0x3956c25b,0x59f111f1,0x923f82a4,0xab1c5ed5,0xd807aa98,0x12835b01,0x243185be,0x550c7dc3,0x72be5d74,0x80deb1fe,0x9bdc06a7,0xc19bf174,0xe49b69c1,0xefbe4786,0x0fc19dc6,0x240ca1cc,0x2de92c6f,0x4a7484aa,0x5cb0a9dc,0x76f988da,0x983e5152,0xa831c66d,0xb00327c8,0xbf597fc7,0xc6e00bf3,0xd5a79147,0x06ca6351,0x14292967,0x27b70a85,0x2e1b2138,0x4d2c6dfc,0x53380d13,0x650a7354,0x766a0abb,0x81c2c92e,0x92722c85,0xa2bfe8a1,0xa81a664b,0xc24b8b70,0xc76c51a3,0xd192e819,0xd6990624,0xf40e3585,0x106aa070,0x19a4c116,0x1e376c08,0x2748774c,0x34b0bcb5,0x391c0cb3,0x4ed8aa4a,0x5b9cca4f,0x682e6ff3,0x748f82ee,0x78a5636f,0x84c87814,0x8cc70208,0x90befffa,0xa4506ceb,0xbef9a3f7,0xc67178f2];
 let H=[0x6a09e667,0xbb67ae85,0x3c6ef372,0xa54ff53a,0x510e527f,0x9b05688c,0x1f83d9ab,0x5be0cd19];
 const bytes=new TextEncoder().encode(ascii);
 const bitLen=bytes.length*8;
 const total=((bytes.length+9+63)>>6)<<6;
 const msg=new Uint8Array(total);msg.set(bytes);msg[bytes.length]=0x80;
 const dv=new DataView(msg.buffer);
 dv.setUint32(total-4,bitLen>>>0);dv.setUint32(total-8,Math.floor(bitLen/4294967296));
 const w=new Uint32Array(64);
 const rr=(x,n)=>(x>>>n)|(x<<(32-n));
 for(let off=0;off<total;off+=64){
  for(let i=0;i<16;i++)w[i]=dv.getUint32(off+i*4);
  for(let i=16;i<64;i++){
   const s0=rr(w[i-15],7)^rr(w[i-15],18)^(w[i-15]>>>3);
   const s1=rr(w[i-2],17)^rr(w[i-2],19)^(w[i-2]>>>10);
   w[i]=(w[i-16]+s0+w[i-7]+s1)|0;
  }
  let[a,b,c,d,e,f,g,h]=H;
  for(let i=0;i<64;i++){
   const S1=rr(e,6)^rr(e,11)^rr(e,25);
   const ch=(e&f)^(~e&g);
   const t1=(h+S1+ch+K[i]+w[i])|0;
   const S0=rr(a,2)^rr(a,13)^rr(a,22);
   const maj=(a&b)^(a&c)^(b&c);
   const t2=(S0+maj)|0;
   h=g;g=f;f=e;e=(d+t1)|0;d=c;c=b;b=a;a=(t1+t2)|0;
  }
  H=[(H[0]+a)|0,(H[1]+b)|0,(H[2]+c)|0,(H[3]+d)|0,(H[4]+e)|0,(H[5]+f)|0,(H[6]+g)|0,(H[7]+h)|0];
 }
 return H.map(x=>(x>>>0).toString(16).padStart(8,'0')).join('');
}
async function sha256Hex(text){
 try{
  if(window.crypto&&crypto.subtle){
   const buf=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(text));
   return Array.from(new Uint8Array(buf)).map(b=>b.toString(16).padStart(2,'0')).join('');
  }
 }catch(e){/* بديل متزامن أدناه */}
 return sha256Sync(text);
}
function randomSalt(){
 try{
  const a=new Uint8Array(16);crypto.getRandomValues(a);
  return Array.from(a).map(b=>b.toString(16).padStart(2,'0')).join('');
 }catch(e){
  let s='';for(let i=0;i<32;i++)s+='0123456789abcdef'[Math.floor(Math.random()*16)];
  return s+Date.now().toString(16);
 }
}
async function setPersonPin(person,pin){
 person.pinSalt=randomSalt();
 person.pinHash=await sha256Hex(person.pinSalt+':'+pin);
 delete person.pin;
}
async function verifyPersonPin(person,pin){
 if(!person)return false;
 if(person.pinHash&&person.pinSalt)return (await sha256Hex(person.pinSalt+':'+pin))===person.pinHash;
 if(typeof person.pin==='string')return person.pin===pin; // قديم واضح، يُرحَّل فورًا بعدها
 return false;
}
// ترحيل أي pin واضح موجود إلى تجزئة وحذف الحقل الواضح (عند التحميل وقبل أي كتابة)
function migratePins(data){
 if(!data||typeof data!=='object')return data;
 const people=[];
 if(data.pastor&&typeof data.pastor==='object')people.push(data.pastor);
 if(Array.isArray(data.members))data.members.forEach(m=>{if(m&&typeof m==='object')people.push(m)});
 people.forEach(p=>{
  if(typeof p.pin==='string'&&p.pin!==''){
   if(!p.pinHash||!p.pinSalt){
    p.pinSalt=randomSalt();
    p.pinHash=sha256Sync(p.pinSalt+':'+p.pin);
   }
   delete p.pin;
  }
 });
 if(data.session&&typeof data.session==='object')delete data.session.pin;
 return data;
}
function generatePin(){
 let s='';
 try{const a=new Uint32Array(1);crypto.getRandomValues(a);s=String(100000+(a[0]%900000))}
 catch(e){s=String(100000+Math.floor(Math.random()*900000))}
 return s;
}
function getCred(){
 try{let c=JSON.parse(localStorage.getItem(CRED_KEY)||'null');
  if(!(c&&c.code&&c.pin)){ // ترحيل جلسة الإصدار السابق من sessionStorage
   c=JSON.parse(sessionStorage.getItem(CRED_KEY)||'null');
   if(c&&c.code&&c.pin)localStorage.setItem(CRED_KEY,JSON.stringify(c));
  }
  return (c&&c.code&&c.pin)?c:null}catch(e){return null}
}
function setCred(code,pin){try{localStorage.setItem(CRED_KEY,JSON.stringify({code:code,pin:pin}))}catch(e){}}
function clearCred(){try{localStorage.removeItem(CRED_KEY);sessionStorage.removeItem(CRED_KEY)}catch(e){}}
// كل قراءة/كتابة Supabase تمر عبر الوسيط باعتماد المستخدم الحالي حصرًا.
async function gatewayCall(action,data,credOverride){
 const cred=credOverride||getCred();
 if(!cred)return {ok:false,error:'no-cred'};
 try{
  const body={action:action,rowId:ROW_ID,code:cred.code,pin:cred.pin};
  if(data!==undefined&&data!==null)body.data=data;
  const r=await fetch(SB_URL+'/functions/v1/'+GATEWAY_FUNCTION,{method:'POST',headers:sbHeaders(),body:JSON.stringify(body)});
  const out=await r.json().catch(()=>null);
  if(r.ok&&out&&out.ok)return out;
  return {ok:false,error:(out&&out.error)||('http-'+r.status),status:r.status,detail:out&&out.detail};
 }catch(e){return {ok:false,error:'network',detail:String((e&&e.message)||e)}}
}
function syncBannerHTML(){
 if(!syncError)return '';
 return `<div class="card syncError" role="alert"><b>تعذّرت المزامنة عبر وسيط الحماية:</b> ${esc(syncError)}
 <p class="note">بياناتك المحلية على هذا الجهاز باقية كما هي، ولم تُقرأ أو تُكتب أي بيانات بلا تحقق. تحقق من الاتصال ثم أعد المحاولة.</p>
 <button class="small" data-sync-retry>إعادة محاولة المزامنة</button></div>`;
}
/* ---------- نسخة احتياطية كاملة مشفّرة واستعادتها ---------- */
// ملف JSON مشفّر AES-GCM بمفتاح PBKDF2 من كلمة سر يختارها الراعي عند
// التصدير ولا تُحفظ في أي مكان. من يملك الملف وكلمة سره يقدر استعادة
// البيانات، فهو مفتاح طوارئ يُحفظ بعيدًا عن متناول غير المعنيين.
function b64encode(bytes){
 let s='';const CH=0x8000;
 for(let i=0;i<bytes.length;i+=CH)s+=String.fromCharCode.apply(null,bytes.subarray(i,i+CH));
 return btoa(s);
}
function b64decode(text){
 const s=atob(String(text||''));const out=new Uint8Array(s.length);
 for(let i=0;i<s.length;i++)out[i]=s.charCodeAt(i);
 return out;
}
async function backupKey(password,salt,iterations){
 if(!(window.crypto&&crypto.subtle))throw new Error('التشفير غير متاح في هذا المتصفح أو السياق.');
 const base=await crypto.subtle.importKey('raw',new TextEncoder().encode(password),'PBKDF2',false,['deriveKey']);
 return crypto.subtle.deriveKey(
  {name:'PBKDF2',salt:salt,iterations:iterations,hash:'SHA-256'},
  base,{name:'AES-GCM',length:256},false,['encrypt','decrypt']);
}
async function encryptBackup(password){
 migratePins(db);
 const data=Object.assign({},db);delete data.session;
 const payload={meta:{app:'at-jesus-feet',rowId:ROW_ID,versionStamp:versionStamp(),exportedAt:nowISO()},data:data};
 const salt=new Uint8Array(16);crypto.getRandomValues(salt);
 const iv=new Uint8Array(12);crypto.getRandomValues(iv);
 const iterations=210000;
 const key=await backupKey(password,salt,iterations);
 const cipher=await crypto.subtle.encrypt({name:'AES-GCM',iv:iv},key,
  new TextEncoder().encode(JSON.stringify(payload)));
 return {format:'ajf-backup-v1',app:'at-jesus-feet',versionStamp:versionStamp(),
  exportedAt:payload.meta.exportedAt,
  kdf:{name:'PBKDF2',hash:'SHA-256',iterations:iterations,salt:b64encode(salt)},
  cipher:{name:'AES-GCM',iv:b64encode(iv)},
  ciphertext:b64encode(new Uint8Array(cipher))};
}
async function decryptBackup(fileObj,password){
 if(!fileObj||fileObj.format!=='ajf-backup-v1'||!fileObj.kdf||!fileObj.cipher||!fileObj.ciphertext)
  throw new Error('هذا الملف ليس نسخة احتياطية صالحة لهذا التطبيق.');
 const key=await backupKey(password,b64decode(fileObj.kdf.salt),Number(fileObj.kdf.iterations)||210000);
 let plain;
 try{
  plain=await crypto.subtle.decrypt({name:'AES-GCM',iv:b64decode(fileObj.cipher.iv)},key,b64decode(fileObj.ciphertext));
 }catch(e){throw new Error('كلمة السر غير صحيحة أو الملف تالف. لم يتغيّر أي شيء.')}
 let payload;
 try{payload=JSON.parse(new TextDecoder().decode(plain))}
 catch(e){throw new Error('محتوى النسخة تالف. لم يتغيّر أي شيء.')}
 if(!payload||!payload.data||typeof payload.data!=='object'||!Array.isArray(payload.data.members))
  throw new Error('محتوى النسخة غير صالح. لم يتغيّر أي شيء.');
 if(payload.meta&&payload.meta.app&&payload.meta.app!=='at-jesus-feet')
  throw new Error('هذه النسخة لتطبيق آخر. لم يتغيّر أي شيء.');
 return payload;
}
function backupSummary(payload){
 const d=payload.data;
 return {churchName:(d.settings&&d.settings.churchName)||'—',
  exportedAt:(payload.meta&&payload.meta.exportedAt)||'—',
  versionStamp:(payload.meta&&payload.meta.versionStamp)||'—',
  members:Array.isArray(d.members)?d.members.length:0,
  hasPastor:!!d.pastor,
  notifications:Array.isArray(d.notifications)?d.notifications.length:0,
  services:Array.isArray(d.services)?d.services.length:0};
}
function backupCardHTML(){
 if(!isPastor())return '';
 const s=pendingRestore?backupSummary(pendingRestore):null;
 return `<div class="card"><h3>نسخة احتياطية كاملة مشفّرة</h3>
 <p class="note">تنزّل ملفًا فيه بيانات التطبيق كاملة، مشفّرًا بكلمة سر تختارها الآن ولا تُحفظ في أي مكان.
 من يملك الملف وكلمة سره يقدر استعادة البيانات، فاحفظهما بعيدًا كأنهما مفتاح طوارئ.</p>
 <label>كلمة سر النسخة (8 خانات على الأقل)<input id="backupPass" type="password" maxlength="100" autocomplete="new-password"></label>
 <label>تأكيد كلمة السر<input id="backupPass2" type="password" maxlength="100" autocomplete="new-password"></label>
 <p class="err" id="backupErr" role="alert"></p>
 <button class="primary" id="exportBackupBtn">نسخة احتياطية كاملة</button>
 <h3>استعادة من ملف</h3>
 <label>ملف النسخة الاحتياطية<input id="restoreFile" type="file" accept=".json,application/json"></label>
 <label>كلمة سر النسخة<input id="restorePass" type="password" maxlength="100" autocomplete="current-password"></label>
 <p class="err" id="restoreErr" role="alert"></p>
 <button class="primary" id="prepareRestoreBtn">فكّ تشفير النسخة وعرض ملخصها</button>
 ${s?`<div class="card gold-bg"><b>ملخص النسخة قبل الاستعادة:</b>
  <div class="sub">الكنيسة: ${esc(s.churchName)} · تاريخ النسخة: ${esc(fmtDate(s.exportedAt))} · ${esc(s.versionStamp)}</div>
  <div class="sub">راعٍ: ${s.hasPastor?'موجود':'غير موجود'} · أعضاء: ${s.members} · خدمات: ${s.services} · إشعارات: ${s.notifications}</div>
  <p class="err">الاستعادة تستبدل بيانات التطبيق الحالية كاملة بهذه النسخة. لا تراجع بعدها إلا بنسخة أخرى.</p>
  <div class="row"><button class="danger" id="confirmRestoreBtn">تأكيد الاستعادة واستبدال البيانات</button>
  <button class="small" id="cancelRestoreBtn">إلغاء بلا أي تغيير</button></div></div>`:''}
 </div>`;
}
async function confirmRestore(){
 if(!pendingRestore)return {ok:false,error:'no-pending'};
 const cred=getCred();
 const restored=normalize(pendingRestore.data);
 migratePins(restored);delete restored.session;
 const payload=Object.assign({},restored);delete payload.session;
 const res=await gatewayCall('restore',payload);
 const sessionBefore=db.session;
 db=restored;
 // إبقاء الجلسة إن كان صاحبها موجودًا في النسخة المستعادة برقم تعريفه
 let kept=false;
 if(cred){
  if(db.pastor&&db.pastor.code===cred.code){db.session={type:'pastor'};kept=true}
  else{
   const person=db.members.find(x=>x.code===cred.code);
   if(person){db.session={type:person.role==='pastor'?'pastor':'member',id:person.id};kept=true}
  }
 }
 if(!kept){db.session=null;clearCred()}
 pendingRestore=null;
 persist();
 if(res.ok){syncError='';dirty=false}
 else{dirty=true;syncError='الاستعادة حُفظت على هذا الجهاز فقط، وتعذّر تأكيدها عبر الوسيط ('+(res.error||'خطأ')+').'}
 return res;
}
function nowISO(){return new Date().toISOString()}
function uid(){return Date.now().toString(36)+Math.random().toString(36).slice(2,10)}
function esc(s){return String(s==null?'':s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]))}
function defaultServices(){return DEFAULT_SERVICES.map((name,i)=>({id:'svc-'+i,name:name,_u:null}))}
function seed(){return {pastor:null,members:[],services:defaultServices(),deletedServices:[],settings:{churchName:'الكنيسة المعمدانية الإنجيلية — باب السباع',roleServices:{},_u:null},schedule:{month:currentMonth(),months:{},_u:null},notifications:[],gallery:[],deletedGallery:[],deletedMembers:[],deletedNotifs:[],deletedReplies:[],pushRequests:[],deletedPushRequests:[],session:null,_rev:0}}
function servicesList(){return (db.services||[]).map(x=>x.name)}
function churchName(){return (db.settings&&db.settings.churchName)||'الكنيسة المعمدانية الإنجيلية — باب السباع'}
function currentMonth(){const d=new Date();return d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')}
function validMonth(m){return /^\d{4}-(0[1-9]|1[0-2])$/.test(m||'')}
function sundays(month){
 if(!validMonth(month))month=currentMonth();
 const[y,m]=month.split('-').map(Number);const out=[];const d=new Date(y,m-1,1);
 while(d.getMonth()===m-1){if(d.getDay()===0)out.push(y+'-'+String(m).padStart(2,'0')+'-'+String(d.getDate()).padStart(2,'0'));d.setDate(d.getDate()+1)}
 return out;
}
function normalize(d){
 const base=seed();const out=Object.assign(base,(d&&typeof d==='object')?d:{});
 if(!Array.isArray(out.services))out.services=defaultServices();
 const seenSvc=new Set();
 out.services=out.services.filter(x=>x&&x.id&&x.name&&!seenSvc.has(x.name)&&seenSvc.add(x.name))
  .map(x=>({id:String(x.id),name:String(x.name),_u:x._u||null}));
 if(!Array.isArray(out.deletedServices))out.deletedServices=[];
 if(!out.settings||typeof out.settings!=='object')out.settings=base.settings;
 if(!out.settings.churchName)out.settings.churchName=base.settings.churchName;
 if(!out.settings.roleServices||typeof out.settings.roleServices!=='object')out.settings.roleServices={};
 const svcNames=out.services.map(x=>x.name);
 if(!Array.isArray(out.members))out.members=[];
 out.members=out.members.filter(x=>x&&x.id).map(x=>Object.assign({services:[],role:'member',joinedAt:null,lastLogin:null,lastSeen:null,presenceAt:null,notifSeenAt:null,_u:null},x,{role:x.role==='pastor'?'pastor':'member',services:Array.isArray(x.services)?x.services.filter(s=>svcNames.includes(s)):[]}));
 if(!Array.isArray(out.notifications))out.notifications=[];
 out.notifications=out.notifications.filter(n=>n&&n.id).map(n=>Object.assign({target:'الكل',targetPersonId:null,text:'',at:null,_u:null,replies:[]},n,{replies:Array.isArray(n.replies)?n.replies.filter(r=>r&&r.id):[]}));
 if(!Array.isArray(out.gallery))out.gallery=[];
 out.gallery=out.gallery.filter(g=>g&&g.id&&typeof g.dataUrl==='string'&&/^data:image\/(jpeg|jpg|png|webp|gif);base64,[A-Za-z0-9+/=]+$/.test(g.dataUrl)&&g.dataUrl.length<=600000)
  .map(g=>({id:String(g.id),title:String(g.title||''),dataUrl:g.dataUrl,at:g.at||null,_u:g._u||g.at||null}));
 if(!Array.isArray(out.deletedGallery))out.deletedGallery=[];
 if(!Array.isArray(out.deletedMembers))out.deletedMembers=[];
 if(!Array.isArray(out.deletedNotifs))out.deletedNotifs=[];
 if(!Array.isArray(out.deletedReplies))out.deletedReplies=[];
 if(!Array.isArray(out.pushRequests))out.pushRequests=[];
 out.pushRequests=out.pushRequests.filter(x=>x&&x.id&&x.text).map(x=>Object.assign({kind:'member-reply',sourceId:null,notificationId:null,fromMemberId:null,fromName:'',at:null,_u:null,status:'pending',claimedBy:null,claimedAt:null,attempts:0,nextAttemptAt:null,lastError:null,sentAt:null},x,{text:String(x.text).slice(0,300),status:x.status==='sent'?'sent':'pending'})).sort((a,b)=>new Date(a.at||0)-new Date(b.at||0)).slice(-50);
 if(!Array.isArray(out.deletedPushRequests))out.deletedPushRequests=[];
 if(!out.schedule||typeof out.schedule!=='object')out.schedule=base.schedule;
 if(!validMonth(out.schedule.month))out.schedule.month=currentMonth();
 if(!out.schedule.months||typeof out.schedule.months!=='object')out.schedule.months={};
 // ترحيل الصيغة القديمة schedule.rows إلى months[month]
 if(Array.isArray(out.schedule.rows)&&out.schedule.rows.length&&!out.schedule.months[out.schedule.month]){
  out.schedule.months[out.schedule.month]=out.schedule.rows;
 }
 delete out.schedule.rows;
 Object.keys(out.schedule.months).forEach(mk=>{
  if(!validMonth(mk)){delete out.schedule.months[mk];return}
  const rows=Array.isArray(out.schedule.months[mk])?out.schedule.months[mk]:[];
  const byDate={};rows.forEach(r=>{if(r&&r.date)byDate[r.date]=r});
  out.schedule.months[mk]=sundays(mk).map(date=>{
   const r=byDate[date]||{};
   const assignments={};const responses={};
   ROLES.forEach(role=>{
    let v=(r.assignments&&r.assignments[role])||'';
    // ترحيل التعيين بالاسم إلى رقم العضو
    if(v&&!out.members.some(x=>x.id===v)){const byName=out.members.find(x=>x.name===v);v=byName?byName.id:''}
    assignments[role]=v;
    const resp=r.responses&&r.responses[role];
    if(resp&&v&&resp.memberId===v&&(resp.status==='confirmed'||resp.status==='apologized'))responses[role]=resp;
   });
   return {date:date,assignments:assignments,responses:responses,_u:r._u||null};
  });
 });
 if(out.pastor&&typeof out.pastor!=='object')out.pastor=null;
 if(typeof out._rev!=='number')out._rev=0;
 migratePins(out); // ترحيل أي pin واضح عند التحميل وحذفه
 return out;
}
function load(){try{const raw=localStorage.getItem(KEY);return raw?normalize(JSON.parse(raw)):null}catch(e){return null}}
let db=load()||seed();
let stack=[{screen:'home'}];
let installPrompt=null;
let viewMonth=null; // شهر المناسبات المعروض محليًا (للعضو لا يُحفظ مركزيًا)
let sessionGen=0; // يبطل نبضات الحضور بعد الخروج
let authGate=null; // null=بوابة الدخول | 'pastor'=دخول الراعي | 'member'=دخول العضو
let authError=''; // تبقى رسالة خطأ الدخول ظاهرة رغم إعادة الرسم بالمزامنة
let editNotifId=null,editReplyId=null;
let pendingGalleryFile=null,pendingGalleryPreview=''; // الصورة المختارة محفوظة بالذاكرة حتى لا تمسحها إعادة رسم بالخلفية
function setAuthError(msg){authError=msg;const e=document.getElementById('authErr');if(e)e.textContent=msg}
const busyActions=new Set();
window.addEventListener('beforeinstallprompt',e=>{e.preventDefault();installPrompt=e;render(true)});
function persist(){migratePins(db);try{localStorage.setItem(KEY,JSON.stringify(db))}catch(e){}}
/* ---------- مظهر التطبيق: فاتح/غامق ولوحات ألوان، محفوظ على الجهاز فقط ---------- */
const APPEARANCE_KEY='at-jesus-feet-appearance-v1';
const APPEARANCE_PALETTES=[
 {id:'classic',label:'الكحلي والذهبي',primary:'#0b2440',accent:'#e8b93c'},
 {id:'olive',label:'الزيتوني والذهبي',primary:'#23402f',accent:'#c9a227'},
 {id:'burgundy',label:'العنابي والذهبي',primary:'#4a1630',accent:'#d9a441'},
 {id:'teal',label:'الفيروزي والذهبي',primary:'#073f45',accent:'#e0b84f'},
 {id:'purple',label:'البنفسجي والذهبي',primary:'#34235c',accent:'#e3b341'},
 {id:'blackgold',label:'أسود وذهبي',desc:'هيبة الأسود وبريق الذهب',primary:'#090705',accent:'#d4af37',swatchPrimary:'linear-gradient(135deg,#000000,#211a10 58%,#6b4d12)',swatchAccent:'linear-gradient(135deg,#b8860b,#f4d878 52%,#c99700)'},
 {id:'burgundywhite',label:'كرمة العهد · خمري غامق وأبيض',desc:'عمق الخمري ونقاء الأبيض',primary:'#430b1b',accent:'#ffffff',swatchPrimary:'linear-gradient(135deg,#260612,#4d0d20 55%,#7a1e35)',swatchAccent:'linear-gradient(135deg,#ffffff,#f3d7de)'}
];
function loadAppearance(){
 try{
  const saved=JSON.parse(localStorage.getItem(APPEARANCE_KEY)||'{}');
  return {
   mode:saved&&saved.mode==='dark'?'dark':'light',
   palette:APPEARANCE_PALETTES.some(p=>p.id===(saved&&saved.palette))?saved.palette:'classic'
  };
 }catch(e){return {mode:'light',palette:'classic'}}
}
let appearance=loadAppearance();
function applyAppearance(save){
 document.documentElement.dataset.theme=appearance.mode;
 document.documentElement.dataset.palette=appearance.palette;
 document.documentElement.style.colorScheme=appearance.mode;
 const meta=document.querySelector('meta[name="theme-color"]');
 if(meta){
  let primary='';
  try{primary=getComputedStyle(document.documentElement).getPropertyValue('--primary').trim()}catch(e){}
  const palette=APPEARANCE_PALETTES.find(p=>p.id===appearance.palette);
  meta.setAttribute('content',primary||(palette?palette.primary:'#0b2440'));
 }
 if(save){try{localStorage.setItem(APPEARANCE_KEY,JSON.stringify(appearance))}catch(e){}}
}
function setAppearance(patch){
 appearance=Object.assign({},appearance,patch);
 applyAppearance(true);
 render(true);
}
function appearanceSettingsHTML(){
 return `<div class="card"><h3>المظهر</h3>
 <p class="note">اختر الوضع ولوحة الألوان. يُحفظ اختيارك على هذا الجهاز فقط.</p>
 <div class="appearanceModes" role="group" aria-label="وضع المظهر">
  <button class="appearanceMode ${appearance.mode==='light'?'active':''}" data-appearance-mode="light" aria-pressed="${appearance.mode==='light'}">☀ فاتح</button>
  <button class="appearanceMode ${appearance.mode==='dark'?'active':''}" data-appearance-mode="dark" aria-pressed="${appearance.mode==='dark'}">☾ غامق</button>
 </div>
 <div class="paletteGrid" role="group" aria-label="لوحات الألوان">
 ${APPEARANCE_PALETTES.map(p=>`<button class="paletteOption ${appearance.palette===p.id?'active':''}" data-appearance-palette="${p.id}" aria-pressed="${appearance.palette===p.id}">
  <span class="paletteSwatch" aria-hidden="true"><span style="background:${p.swatchPrimary||p.primary}"></span><span style="background:${p.swatchAccent||p.accent}"></span></span>
  <span class="paletteLabel"><span>${p.label}${appearance.palette===p.id?' ✓':''}</span>${p.desc?`<small>${p.desc}</small>`:''}</span>
 </button>`).join('')}
 </div></div>`;
}
applyAppearance(false);
/* ---------- إشعارات OneSignal الفورية ---------- */
const ONESIGNAL_APP_ID='3ff4f560-d425-4529-8902-74e48b778537';
const PUSH_KEY_STORAGE='at-jesus-feet-shared-onesignal-rest-key'; // مفتاح واحد مشترك بين نسخ «عند قدمي يسوع» الأربع على نفس الجهاز والمتصفح
const PUSH_KEY_LEGACY=['at-jesus-feet-onesignal-rest-key','at-jesus-feet-churches-onesignal-rest-key'];
const PUSH_PENDING_STORAGE='at-jesus-feet-pending-push';
const PUSH_DISMISS_KEY='at-jesus-feet-push-dismissed';
let pushState=('Notification' in window&&'serviceWorker' in navigator&&'PushManager' in window)?Notification.permission:'unsupported'; // default|granted|denied|subscribed|unsupported — يظهر دائمًا بحالته
let pushError='';
let pushLinkState=''; // '' لم يُتحقق بعد | 'linked' مرتبط برقم التعريف والخدمات | 'failed' فشل الربط وسببه في pushLinkError
let pushLinkError='';
let pushLinkSignature=''; // آخر ربط ناجح (رقم التعريف+الصفة+الخدمات) حتى لا نكرر الوسوم بلا داعٍ
const PUSH_RESULT_STORAGE='at-jesus-feet-last-push-result';
let lastPushResult=null;try{lastPushResult=JSON.parse(localStorage.getItem(PUSH_RESULT_STORAGE)||'null')}catch(e){}
let oneSignalReady=null; // وعد التهيئة الجارية فقط؛ الفشل لا يُحفظ أبدًا حتى تنجح إعادة المحاولة
let oneSignalInstance=null;
function serviceTag(svc){let h=0;const str=String(svc);for(let i=0;i<str.length;i++)h=((h<<5)-h+str.charCodeAt(i))|0;return 'service_'+(h>>>0).toString(36)}
function pushSupported(){return 'Notification' in window&&'serviceWorker' in navigator&&'PushManager' in window}
function appBasePath(){
 // مجلد التطبيق الحالي، مثل /at-jesus-feet/ على GitHub Pages أو / محليًا
 const p=location.pathname;
 return p.endsWith('/')?p:p.slice(0,p.lastIndexOf('/')+1);
}
function loadOneSignalSdk(){
 return new Promise((resolve,reject)=>{
  if(window.OneSignal&&window.OneSignal.init){resolve(window.OneSignal);return}
  window.OneSignalDeferred=window.OneSignalDeferred||[];
  let settled=false;
  const done=os=>{if(!settled){settled=true;resolve(os)}};
  const fail=e=>{if(!settled){settled=true;reject(e)}};
  window.OneSignalDeferred.push(os=>done(os));
  // إن لم يصل SDK خلال المهلة (شبكة بطيئة/محجوبة) نعيد حقن السكربت مرة عند كل محاولة
  setTimeout(()=>{
   if(settled)return;
   if(window.OneSignal&&window.OneSignal.init){done(window.OneSignal);return}
   const s=document.createElement('script');
   s.src='https://cdn.onesignal.com/sdks/web/v16/OneSignalSDK.page.js';
   s.async=true;
   s.onerror=()=>fail(new Error('تعذّر تحميل مكتبة الإشعارات من خادمها (cdn.onesignal.com). تحقق من الاتصال أو مانع الإعلانات.'));
   document.head.appendChild(s);
   setTimeout(()=>{if(!settled)fail(new Error('تأخر تحميل مكتبة الإشعارات. تحقق من الاتصال وحاول مجددًا.'))},15000);
  },6000);
 });
}
async function initOneSignalOnce(){
 if(oneSignalInstance)return oneSignalInstance;
 if(!pushSupported()){pushState='unsupported';return null}
 const OneSignal=await loadOneSignalSdk();
 const base=appBasePath();
 try{
  // توثيق OneSignal الحالي: serviceWorkerPath بلا شرطة مائلة أولى، والنطاق هو مجلد الملف
  await OneSignal.init({
   appId:ONESIGNAL_APP_ID,
   serviceWorkerPath:base.replace(/^\//,'')+'OneSignalSDKWorker.js',
   serviceWorkerParam:{scope:base},
   allowLocalhostAsSecureOrigin:true
  });
 }catch(e){
  const msg=(e&&e.message)?e.message:String(e);
  if(/already initialized/i.test(msg)){oneSignalInstance=OneSignal;refreshPushState(OneSignal);return OneSignal}
  throw new Error('رفضت خدمة الإشعارات التهيئة: '+msg);
 }
 oneSignalInstance=OneSignal;
 pushError='';
 refreshPushState(OneSignal);
 if(OneSignal.User&&OneSignal.User.PushSubscription&&OneSignal.User.PushSubscription.addEventListener)
  OneSignal.User.PushSubscription.addEventListener('change',async()=>{refreshPushState(OneSignal);if(pushState==='subscribed'&&me())await tagPushSubscription();render(true)});
 return OneSignal;
}
function initOneSignal(){
 if(oneSignalInstance)return Promise.resolve(oneSignalInstance);
 if(oneSignalReady)return oneSignalReady;
 oneSignalReady=initOneSignalOnce()
  .catch(e=>{
   pushError=(e&&e.message)?e.message:String(e);
   console.error('[push]',e);
   // عامل التطبيق للتثبيت والعمل دون اتصال حتى لو فشلت خدمة الإشعارات
   if('serviceWorker' in navigator)navigator.serviceWorker.register('OneSignalSDKWorker.js',{scope:'./'}).catch(err=>console.error('[sw]',err));
   return null;
  })
  .finally(()=>{oneSignalReady=null});
 return oneSignalReady;
}
async function initOneSignalWithRetry(attempts){
 let OS=null;
 for(let i=0;i<(attempts||3)&&!OS;i++){
  OS=await initOneSignal();
  if(!OS&&i<(attempts||3)-1)await new Promise(r=>setTimeout(r,1200*(i+1)));
 }
 return OS;
}
function refreshPushState(OS){
 try{
  const opted=OS&&OS.User&&OS.User.PushSubscription&&OS.User.PushSubscription.optedIn;
  if(opted)pushState='subscribed';
  else if('Notification' in window)pushState=Notification.permission;
 }catch(e){}
 return pushState;
}
function pushSignature(m){return [String(m.code),isPastor()?'pastor':'member',(m.services||[]).slice().sort().join('|'),servicesList().join('|')].join('::')}
async function waitForPushSubscription(OS,timeoutMs){
 // الاشتراك يكتمل بشكل غير متزامن بعد optIn؛ لا نحكم بالفشل ولا نربط الوسوم قبل ظهوره فعلًا
 const deadline=Date.now()+(timeoutMs||10000);
 while(Date.now()<deadline){
  const sub=OS&&OS.User&&OS.User.PushSubscription;
  if(sub&&sub.optedIn&&(sub.id||sub.token))return true;
  if(sub&&sub.optedIn&&Date.now()>deadline-8000&&sub.id===undefined&&sub.token===undefined)return true;
  await new Promise(r=>setTimeout(r,400));
 }
 const sub=OS&&OS.User&&OS.User.PushSubscription;
 return !!(sub&&sub.optedIn);
}
async function tagPushSubscription(force){
 const m=me();if(!m)return {ok:false,reason:'no-session'};
 const OS=await initOneSignal();
 if(!OS){pushLinkState='failed';pushLinkError=pushError||'تعذّر تحميل خدمة الإشعارات.';return {ok:false,reason:'no-sdk',error:pushLinkError}}
 refreshPushState(OS);
 if(pushState!=='subscribed'){
  // لا نربط رقم التعريف والوسوم بمستخدم مجهول قبل اكتمال الاشتراك، وإلا ضاع الربط
  return {ok:false,reason:'not-subscribed'};
 }
 const sig=pushSignature(m);
 if(!force&&pushLinkState==='linked'&&pushLinkSignature===sig)return {ok:true,cached:true};
 try{
  if(!OS.login)throw new Error('مكتبة الإشعارات لا تدعم ربط رقم التعريف (login).');
  await OS.login(String(m.code));
  const tags={member_code:String(m.code),role:isPastor()?'pastor':'member'};
  servicesList().forEach(svc=>{tags[serviceTag(svc)]=(m.services&&m.services.includes(svc))?'1':'0'});
  if(!OS.User||!OS.User.addTags)throw new Error('مكتبة الإشعارات لا تدعم الوسوم (addTags).');
  await OS.User.addTags(tags);
  // تحقق فعلي من الربط إن أتاحته المكتبة، بدل افتراض النجاح
  const ext=OS.User.externalId;
  if(ext!==undefined&&ext!==null&&String(ext)!==String(m.code))
   throw new Error('لم يثبت ربط رقم التعريف: المسجّل عند خدمة الإشعارات «'+ext+'» بدل «'+m.code+'».');
  if(OS.User.getTags){
   const got=await OS.User.getTags();
   if(got&&got.member_code!==undefined&&String(got.member_code)!==String(m.code))
    throw new Error('لم تثبت وسوم الخدمات عند خدمة الإشعارات.');
  }
  pushLinkState='linked';pushLinkError='';pushLinkSignature=sig;
  return {ok:true};
 }catch(e){
  pushLinkState='failed';pushLinkSignature='';
  pushLinkError=(e&&e.message)?e.message:String(e);
  console.error('[push-link]',e);
  return {ok:false,reason:'link',error:pushLinkError};
 }
}
async function enablePush(btn){
 if('Notification' in window&&Notification.permission==='denied'){pushState='denied';render(true);toast('الإشعارات محظورة من إعدادات المتصفح لهذا الموقع. فعّلها من إعدادات الموقع في المتصفح ثم اضغط إعادة التفعيل.','err');return}
 if(!pushSupported()){toast('هذا المتصفح لا يدعم الإشعارات الفورية. على أندرويد جرّب Chrome، وعلى آيفون ثبّت التطبيق على الشاشة الرئيسية أولًا.','err');return}
 toast('جارٍ تفعيل الإشعارات الفورية…');
 const OS=await initOneSignalWithRetry(3);
 if(!OS){toast(pushError||'تعذّر تحميل خدمة الإشعارات الآن. تحقق من الاتصال وحاول مجددًا.','err');render(true);return}
 try{
  const granted=await OS.Notifications.requestPermission();
  if(!granted&&Notification.permission!=='granted'){
   refreshPushState(OS);render(true);
   toast('لم يُسمح بالإشعارات. فعّلها من إعدادات المتصفح لهذا الموقع.','warn');return;
  }
  if(OS.User&&OS.User.PushSubscription&&OS.User.PushSubscription.optIn)await OS.User.PushSubscription.optIn();
  const opted=await waitForPushSubscription(OS,12000);
  if(!opted){refreshPushState(OS);pushError='سُمح بالإشعارات لكن لم يكتمل الاشتراك عند خدمة الإشعارات خلال المهلة.';render(true);toast(pushError+' اضغط إعادة التفعيل.','warn');return}
  const link=await tagPushSubscription(true);
  refreshPushState(OS);
  try{localStorage.removeItem(PUSH_DISMISS_KEY)}catch(e){}
  render(true);
  if(!link.ok){toast('الاشتراك تم، لكن فشل ربطه برقم تعريفك وخدماتك: '+(link.error||pushLinkError||'')+' اضغط إعادة التفعيل.','err');return}
  pushError='';
  toast('تم تفعيل الإشعارات الفورية وربطها برقم تعريفك وخدماتك ✓');
 }catch(e){pushError=(e&&e.message)?e.message:String(e);console.error('[push]',e);toast('تعذّر تفعيل الإشعارات الفورية: '+pushError,'err');render(true)}
}

async function ensurePushLinkedHere(){
 // قبل أي إشعار تجريبي: تفعيل/إعادة ربط اشتراك هذا الجهاز برقم تعريف
 // الشخص داخل هذه النسخة بالذات. الاشتراك في نسخة أخرى (برقم تعريف بلا
 // معرّف كنيسة مثلًا) لا يكفي، وبدون هذا الربط يرد OneSignal بـ HTTP 200
 // وid فارغ أي لا مشترك مطابق، فلا يصل شيء رغم نجاح الطلب ظاهريًا.
 if(!pushSupported())return {ok:false,detail:'هذا المتصفح لا يدعم الإشعارات الفورية على هذا الجهاز.'};
 if('Notification' in window&&Notification.permission==='denied')
  return {ok:false,detail:'الإشعارات محظورة من إعدادات المتصفح لهذا الموقع. فعّلها من إعدادات الموقع ثم أعد المحاولة.'};
 await enablePush();
 if(pushState==='subscribed'&&pushLinkState==='linked')return {ok:true};
 return {ok:false,detail:pushLinkError||pushError||'لم يكتمل تفعيل الإشعارات الفورية وربطها برقم تعريفك على هذا الجهاز بعد. اضغط «إعادة تفعيل الإشعارات الفورية» ثم أعد الإرسال التجريبي.'};
}
function oneSignalNoRecipientDetail(){
 return 'لا مشترك فوري مطابق بعد: الإشعارات الفورية غير مفعّلة أو غير مرتبطة برقم التعريف على جهاز المستقبِل في هذه النسخة. فعّلها من زر «تفعيل/إعادة تفعيل الإشعارات الفورية» على ذلك الجهاز ثم أعد الإرسال.';
}
function pushBannerHTML(){
 // زر الإشعارات الفورية ظاهر دائمًا بحالته الصحيحة، ولا يختفي بصمت أبدًا
 const states={
  subscribed:['الإشعارات الفورية مفعّلة على هذا الجهاز ✓','إعادة تفعيل الإشعارات الفورية'],
  granted:['الإشعارات مسموحة، اضغط لإتمام الاشتراك حتى تصلك حتى والتطبيق مطفي.','إتمام تفعيل الإشعارات الفورية'],
  denied:['الإشعارات الفورية محظورة من إعدادات المتصفح لهذا الموقع. فعّلها من إعدادات الموقع ثم اضغط إعادة التفعيل.','إعادة تفعيل الإشعارات الفورية'],
  unsupported:['هذا المتصفح لا يدعم الإشعارات الفورية. على أندرويد جرّب Chrome، وعلى آيفون ثبّت التطبيق على الشاشة الرئيسية أولًا.','تفعيل الإشعارات الفورية'],
  default:['فعّل الإشعارات الفورية لتصلك إشعارات الراعي حتى والتطبيق مطفي.','تفعيل الإشعارات الفورية']
 };
 const st=states[pushState]||states.default;
 let main=st[0],btn=st[1];
 if(pushState==='subscribed'&&pushLinkState==='linked')main='الإشعارات الفورية مفعّلة ومرتبطة برقم تعريفك وخدماتك على هذا الجهاز ✓';
 else if(pushState==='subscribed'&&pushLinkState==='failed'){main='الإشعارات مفعّلة على الجهاز، لكن ربطها برقم تعريفك وخدماتك فشل، فلن تصلك الإشعارات الخاصة أو إشعارات خدمتك.';btn='إعادة ربط الإشعارات الفورية'}
 else if(pushState==='subscribed')main='الإشعارات الفورية مفعّلة على هذا الجهاز، وجارٍ التحقق من ربطها برقم تعريفك وخدماتك…';
 const errText=pushLinkState==='failed'&&pushLinkError?pushLinkError:pushError;
 return `<div class="pushBanner"><span>${main}${pushState==='denied'?pushDeniedStepsHTML():''}${errText?'<br><span class="pushErr">سبب الفشل: '+esc(errText)+'</span>':''}</span><span class="row"><button class="primary" id="enablePushBtn">${btn}</button></span></div>`;
}
function pushSettingsHTML(){
 const labels={subscribed:'مفعّلة على هذا الجهاز ✓',granted:'مسموحة، اضغط التفعيل لإتمام الاشتراك',denied:'محظورة من المتصفح — فعّلها من إعدادات المتصفح لهذا الموقع',default:'غير مفعّلة بعد',unsupported:'هذا المتصفح لا يدعمها — جرّب Chrome',unknown:'جارٍ التحقق…'};
 const linkLabel=pushState!=='subscribed'?'غير مرتبط بعد':pushLinkState==='linked'?'مرتبط برقم تعريفك وخدماتك ✓':pushLinkState==='failed'?'فشل الربط برقم تعريفك وخدماتك':'جارٍ التحقق من الربط…';
 const errText2=pushLinkState==='failed'&&pushLinkError?pushLinkError:pushError;
 let html=`<div class="card"><h3>الإشعارات الفورية</h3><p class="sub">الحالة: ${labels[pushState]||labels.unknown}</p><p class="sub">الربط: ${linkLabel}</p>${errText2?`<p class="err">سبب الفشل: ${esc(errText2)}</p>`:''}
 <button class="primary" id="enablePushBtn2">${pushState==='subscribed'?(pushLinkState==='failed'?'إعادة ربط الإشعارات الفورية':'إعادة تفعيل الإشعارات الفورية'):'تفعيل الإشعارات الفورية'}</button></div>`;
 if(isPastor())html+=pushKeySetupHTML('settings',false);
 return html;
}
function getPushRestKey(){
 try{
  let v=cleanPushKey(localStorage.getItem(PUSH_KEY_STORAGE)||'');
  if(!v){
   for(const k of PUSH_KEY_LEGACY){v=cleanPushKey(localStorage.getItem(k)||'');if(v)break}
   if(v){try{[PUSH_KEY_STORAGE].concat(PUSH_KEY_LEGACY).forEach(k=>localStorage.setItem(k,v))}catch(e){}}
  }
  return v;
 }catch(e){return ''}
}
function pushKeyStatus(){
 const key=cleanPushKey(getPushRestKey());
 if(!key)return 'missing';
 if(/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(key)||key.length<20)return 'invalid';
 return 'ready';
}
function pastorKeyWarningHTML(){
 if(!isPastor()||pushKeyStatus()==='ready')return '';
 const invalid=pushKeyStatus()==='invalid';
 return `<div class="card keyWarning" role="alert"><b>⚠ الإرسال الفوري غير جاهز على هذا الجهاز</b>
 <p class="note">${invalid?'المفتاح المحفوظ على هذا الجهاز غير صالح (يبدو معرّف التطبيق لا مفتاح الإرسال).':'لا مفتاح إرسال محفوظ على هذا الجهاز.'}
 بدون المفتاح تُحفظ الإشعارات داخل التطبيق فقط ولا تصل فوريًا حتى والتطبيق مطفي.
 المفتاح يُحفظ على جهاز كل راعٍ على حدة، فإذا بدّلت الجهاز أو المتصفح أو ثبّتّ التطبيق من جديد يلزم حفظه هنا مرة أخرى.</p>
 <button class="primary" data-go-push-settings>حفظ مفتاح الإرسال الآن من الإعدادات</button></div>`;
}
function pushDeniedStepsHTML(){
 return `<br><span class="pushSteps">لتفعيلها: افتح التطبيق في Chrome، اضغط النقاط الثلاث ⋮، ثم «الإعدادات»، ثم «إعدادات الموقع»، ثم «الإشعارات»، واختر هذا الموقع واسمح. وإن كان التطبيق مثبّتًا: إعدادات الهاتف ← التطبيقات ← «عند قدمي يسوع» ← الإشعارات وفعّلها. ثم ارجع واضغط إعادة التفعيل.</span>`;
}

function setPushRestKey(v){
 v=cleanPushKey(v);
 [PUSH_KEY_STORAGE].concat(PUSH_KEY_LEGACY).forEach(k=>localStorage.setItem(k,v));
 if(cleanPushKey(localStorage.getItem(PUSH_KEY_STORAGE)||'')!==v)throw new Error('لم يثبت حفظ المفتاح على هذا الجهاز.');
 return true;
}
function deletePushRestKey(){
 [PUSH_KEY_STORAGE].concat(PUSH_KEY_LEGACY).forEach(k=>{try{localStorage.removeItem(k)}catch(e){}});
}
function pushKeyFingerprint(){
 const k=cleanPushKey(getPushRestKey());
 return k?('آخره •••'+k.slice(-4)+' · '+k.length+' محرفًا'):'';
}
function pendingPushContextId(){
 return false?(churchCtx?churchCtx.churchId:''):'main';
}
function getPendingPush(){
 try{
  const list=JSON.parse(localStorage.getItem(PUSH_PENDING_STORAGE)||'[]');
  return Array.isArray(list)?list.filter(x=>x&&x.id&&x.text):[];
 }catch(e){return []}
}
function savePendingPush(list){
 try{localStorage.setItem(PUSH_PENDING_STORAGE,JSON.stringify((list||[]).slice(-20)))}catch(e){}
}
function queuePendingPush(item){
 const list=getPendingPush().filter(x=>x.id!==item.id);
 list.push(Object.assign({contextId:pendingPushContextId(),at:nowISO()},item));
 savePendingPush(list);
 return list.length;
}
function removePendingPush(id){savePendingPush(getPendingPush().filter(x=>x.id!==id))}
function pendingPushForHere(){
 return getPendingPush().filter(x=>!x.contextId||x.contextId===pendingPushContextId());
}
let pendingPushRetrying=false;
async function retryPendingPush(showToast){
 if(pendingPushRetrying||!isPastor())return {sent:0,kept:pendingPushForHere().length};
 const pending=pendingPushForHere();
 if(!pending.length)return {sent:0,kept:0};
 if(pushKeyStatus()!=='ready'){
  if(showToast)toast('لا مفتاح إرسال صالح محفوظ بعد، فبقي '+pending.length+' إشعارًا بانتظار الحفظ.','warn');
  return {sent:0,kept:pending.length};
 }
 pendingPushRetrying=true;
 let sent=0,kept=0,lastText='';
 try{
  for(const item of pending){
   const res=await sendPushNotification(item.target,item.text,item.personCode||null);
   if(res.ok){
    removePendingPush(item.id);sent++;
    lastText='نجح الإرسال الفوري المؤجل '+(item.destLabel||'')+(res.recipients!==null?' (المستلمون: '+res.recipients+')':'')+'.';
   }else if(['no-key','bad-key','network'].includes(res.reason)){
    kept++;
    lastText='ما زال الإرسال الفوري المؤجل متعذرًا: '+(res.detail||res.reason||'');
   }else{
    // رفض نهائي من الخدمة أو لا مستلمين: لا نكرر إلى ما لا نهاية، ونُبقي النتيجة ظاهرة
    removePendingPush(item.id);
    lastText='تعذّر الإرسال الفوري المؤجل '+(item.destLabel||'')+': '+(res.detail||res.reason||'')+' الإشعار محفوظ داخل التطبيق.';
   }
  }
 }finally{pendingPushRetrying=false}
 if(lastText)recordPushResult(sent>0&&kept===0,lastText+(kept?' بقي '+kept+' بانتظار إعادة المحاولة.':''));
 if(showToast&&lastText)toast(lastText,sent>0&&kept===0?'ok':'warn');
 return {sent:sent,kept:kept};
}
async function deliverPush(notifId,target,text,personCode,destLabel){
 const res=await sendPushNotification(target,text,personCode);
 if(res.ok){
  removePendingPush(notifId);
  recordPushResult(true,'نجح الإرسال الفوري '+destLabel+(res.recipients!==null?' (المستلمون: '+res.recipients+')':'')+'.');
 }else{
  let queued=false;
  if(['no-key','bad-key','network'].includes(res.reason)){
   queuePendingPush({id:notifId,target:target,text:text,personCode:personCode||null,destLabel:destLabel});
   queued=true;
  }
  recordPushResult(false,'فشل الإرسال الفوري '+destLabel+': '+(res.detail||res.reason||'')+' حُفظ الإشعار داخل التطبيق.'+(queued?' ووُضع في قائمة الانتظار على هذا الجهاز؛ بعد حفظ مفتاح الإرسال سيُعاد إرساله تلقائيًا.':''));
 }
 return res;
}

/* ---------- رد العضو إلى الراعي: وسيط خادمي + احتياطي جهاز الراعي ----------
   مفتاح OneSignal REST سرّي ويبقى على جهاز الراعي/في سرّ الوسيط الخادمي،
   فلا يستطيع جهاز العضو الإرسال به مباشرة. لذلك يُحفظ مع الرد طلب إشعار
   متزامن للراعي، ثم يُطلب من Supabase Edge Function إرساله فورًا بالمفتاح
   المحفوظ سرًا عندها. إن لم يكن الوسيط منشورًا بعد، يبقى الطلب منتظرًا
   ويعالجه جهاز الراعي (الذي عنده المفتاح) عند أول مزامنة/فتح. */
const PUSH_RELAY_FUNCTION='at-jesus-feet-reply-push';
const PUSH_DEVICE_KEY='at-jesus-feet-push-device-id';
function pushDeviceId(){
 try{
  let v=localStorage.getItem(PUSH_DEVICE_KEY);
  if(!v){v=uid();localStorage.setItem(PUSH_DEVICE_KEY,v)}
  return v;
 }catch(e){return 'device'}
}
function pastorPushCodes(){
 const codes=[];
 if(db.pastor&&db.pastor.code)codes.push(String(db.pastor.code));
 (db.members||[]).filter(x=>x.role==='pastor'&&x.code).forEach(x=>codes.push(String(x.code)));
 return [...new Set(codes)];
}
function queuePastorPushRequest(kind,details){
 if(!Array.isArray(db.pushRequests))db.pushRequests=[];
 const id=kind+'-'+details.sourceId;
 let req=db.pushRequests.find(x=>x.id===id);
 if(req&&req.status==='sent')return req;
 const now=nowISO();
 req=Object.assign(req||{},{id:id,kind:kind,sourceId:details.sourceId,notificationId:details.notificationId||null,
  fromMemberId:details.fromMemberId||null,fromName:details.fromName||'',text:String(details.text||'').slice(0,300),
  at:(req&&req.at)||now,_u:now,status:'pending',claimedBy:null,claimedAt:null,attempts:(req&&req.attempts)||0,
  nextAttemptAt:null,lastError:null});
 if(!db.pushRequests.some(x=>x.id===id))db.pushRequests.push(req);
 db.pushRequests=db.pushRequests.slice(-50);
 return req;
}
function pushAppUrl(){
 try{
  if(typeof currentChurchLink==='function')return currentChurchLink();
 }catch(e){}
 return location.origin+appBasePath();
}
async function relayPastorPushRequest(req){
 if(!req||!ROW_ID)return {ok:false,reason:'no-row'};
 try{
  const r=await fetch(SB_URL+'/functions/v1/'+PUSH_RELAY_FUNCTION,{method:'POST',headers:sbHeaders(),
   body:JSON.stringify({rowId:ROW_ID,requestId:req.id,appUrl:pushAppUrl()})});
  const data=await r.json().catch(()=>({}));
  if(r.ok&&data.ok)return {ok:true,recipients:(typeof data.recipients==='number'?data.recipients:null),duplicate:!!data.duplicate};
  const noRecip=data.reason==='no-recipients'||/^HTTP 200$/.test(String(data.detail||''));
  return {ok:false,reason:noRecip?'no-recipients':(data.reason||('http-'+r.status)),detail:noRecip?oneSignalNoRecipientDetail():(data.detail||data.error||('HTTP '+r.status))};
 }catch(e){
  return {ok:false,reason:'network',detail:(e&&e.message)?e.message:String(e)};
 }
}
async function notifyPastorOfMemberAction(req){
 const relay=await relayPastorPushRequest(req);
 if(relay.ok){
  const cur=(db.pushRequests||[]).find(x=>x.id===req.id);
  if(cur){cur.status='sent';cur.sentAt=nowISO();cur._u=cur.sentAt;cur.claimedBy=null;cur.claimedAt=null;cur.lastError=null;persist();save()}
  return relay;
 }
 // لا نُخفي الفشل ولا نكشف مفتاحًا للعضو: الطلب المتزامن يبقى لجهاز الراعي
 const cur=(db.pushRequests||[]).find(x=>x.id===req.id);
 if(cur){cur.lastError='تعذّر الوسيط الفوري: '+(relay.detail||relay.reason||'');cur._u=nowISO();persist();save()}
 return relay;
}
let syncedPushProcessing=false;
async function processSyncedPushRequests(){
 if(syncedPushProcessing||!isPastor())return {sent:0,kept:0};
 const now=Date.now();
 const due=(db.pushRequests||[]).filter(req=>req&&req.status!=='sent'&&['member-reply','duty-response'].includes(req.kind)&&
  (!req.nextAttemptAt||new Date(req.nextAttemptAt).getTime()<=now)&&
  (!req.claimedAt||now-new Date(req.claimedAt).getTime()>120000||req.claimedBy===pushDeviceId()));
 if(!due.length)return {sent:0,kept:0};
 syncedPushProcessing=true;
 let sent=0,kept=0,lastText='';
 try{
  for(const req of due){
   const relay=await relayPastorPushRequest(req);
   if(relay.ok){
    req.status='sent';req.sentAt=nowISO();req._u=req.sentAt;req.claimedBy=null;req.claimedAt=null;req.lastError=null;sent++;
    lastText='نجح إشعار الراعي الفوري بردّ العضو عبر الوسيط الخادمي'+(relay.recipients!==null&&relay.recipients!==undefined?' (المستلمون: '+relay.recipients+')':'')+'.';
    persist();await save();continue;
   }
   if(relay.reason==='network'||pushKeyStatus()!=='ready'){
    req.status='pending';req.claimedBy=null;req.claimedAt=null;req.attempts=(req.attempts||0)+1;
    req.nextAttemptAt=new Date(Date.now()+Math.min(3600000,300000*req.attempts)).toISOString();
    req.lastError='تعذّر الوسيط الفوري: '+(relay.detail||relay.reason||'');req._u=nowISO();kept++;
    lastText='تعذّر إشعار الراعي الفوري بردّ العضو: '+req.lastError+' الرد محفوظ داخل التطبيق وسيُعاد تلقائيًا.';
    persist();await save();continue;
   }
   req.status='processing';req.claimedBy=pushDeviceId();req.claimedAt=nowISO();req._u=req.claimedAt;persist();
   await save();
   const codes=pastorPushCodes();
   let recipients=0,lastRes=null;
   for(const code of codes){
    lastRes=await sendPushNotification('شخص محدد',req.text,code);
    if(lastRes.ok)recipients+=(typeof lastRes.recipients==='number'?lastRes.recipients:1);
   }
   if(recipients>0){
    req.status='sent';req.sentAt=nowISO();req._u=req.sentAt;req.claimedBy=null;req.claimedAt=null;req.lastError=null;sent++;
    lastText='نجح إشعار الراعي الفوري بردّ العضو (المستلمون: '+recipients+').';
   }else{
    req.status='pending';req.claimedBy=null;req.claimedAt=null;req.attempts=(req.attempts||0)+1;
    req.nextAttemptAt=new Date(Date.now()+Math.min(3600000,300000*req.attempts)).toISOString();
    req.lastError=(lastRes&&(lastRes.detail||lastRes.reason))||'لا مستلم فوري للراعي بعد.';
    req._u=nowISO();kept++;
    lastText='تعذّر إشعار الراعي الفوري بردّ العضو: '+req.lastError+' الرد محفوظ داخل التطبيق وسيُعاد تلقائيًا.';
   }
   persist();await save();
  }
 }finally{syncedPushProcessing=false}
 if(lastText)recordPushResult(sent>0&&kept===0,lastText);
 return {sent:sent,kept:kept};
}
function pushKeySetupHTML(suffix,compact){
 if(!isPastor())return '';
 const status=pushKeyStatus();
 const pending=pendingPushForHere().length;
 if(compact&&status==='ready'&&!pending)
  return `<p class="note">الإرسال الفوري جاهز على هذا الجهاز ✓ (${pushKeyFingerprint()})</p>`;
 const pendingNote=pending?`<p class="err">يوجد ${pending} إشعار فوري بانتظار الإرسال على هذا الجهاز. ${status==='ready'?'اضغط «إعادة إرسال المنتظر الآن».':'بعد حفظ المفتاح هنا سيُرسل تلقائيًا.'}</p>`:'';
 return `<div class="card keyWarning" role="alert"><h3>مفتاح إرسال الإشعارات الفورية (للراعي)</h3>
 <p class="note">${status==='ready'?'المفتاح محفوظ على هذا الجهاز ✓ ('+pushKeyFingerprint()+').':status==='invalid'?'المفتاح المحفوظ غير صالح؛ الصق مفتاح OneSignal REST API الصحيح كاملًا.':'<b>لا مفتاح إرسال محفوظ على هذا الجهاز بعد.</b> بدونه يُحفظ الإشعار داخل التطبيق فقط ولا يصل فوريًا حتى والتطبيق مطفي.'}
 يُحفظ المفتاح على هذا الجهاز والمتصفح فقط، ولا يُرسل مع بيانات التطبيق المتزامنة، ويعمل بعد حفظه مرة واحدة في نسخ «عند قدمي يسوع» الأربع على نفس الجهاز والمتصفح. إذا بدّلت الجهاز أو المتصفح يلزم حفظه هناك من جديد.</p>
 ${pendingNote}
 <label>مفتاح OneSignal REST API<input id="pushRestKey-${suffix}" class="pushRestKeyInput" type="password" autocomplete="off" autocapitalize="none" spellcheck="false" placeholder="${status==='ready'?'•••••••• (محفوظ — الصق هنا فقط للاستبدال)':'الصق المفتاح هنا'}"></label>
 <div class="row"><button class="primary" data-save-push-key="${suffix}" style="width:auto">حفظ المفتاح على هذا الجهاز</button>${status==='ready'?`<button class="small" data-test-push="1">إرسال إشعار تجريبي لنفسي</button><button class="danger small" data-del-push-key="1">حذف المفتاح</button>`:''}${pending&&status==='ready'?'<button class="small" data-retry-pending-push="1">إعادة إرسال المنتظر الآن</button>':''}</div>
 ${lastPushResult?`<p class="${lastPushResult.ok?'sub':'err'}">نتيجة آخر إرسال فوري (${fmtDate(lastPushResult.at)}): ${esc(lastPushResult.text)}</p>`:''}</div>`;
}
function recordPushResult(ok,text){
 lastPushResult={ok:!!ok,text:text,at:nowISO()};
 try{localStorage.setItem(PUSH_RESULT_STORAGE,JSON.stringify(lastPushResult))}catch(e){}
 return lastPushResult;
}
function cleanPushKey(v){
 return String(v||'').trim().replace(/^["']|["']$/g,'').replace(/^(Key|Basic|Bearer)\s+/i,'').trim();
}
async function sendPushNotification(target,text,personCode){
 const key=cleanPushKey(getPushRestKey());
 if(!key)return {ok:false,reason:'no-key',detail:'لا مفتاح إرسال محفوظ على هذا الجهاز.'};
 if(/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(key))
  return {ok:false,reason:'bad-key',detail:'المحفوظ يشبه معرّف التطبيق (App ID) لا مفتاح REST API. احفظ مفتاح REST API من لوحة OneSignal.'};
 const body={app_id:ONESIGNAL_APP_ID,
  headings:{en:'عند قدمي يسوع',ar:'عند قدمي يسوع'},
  contents:{en:text,ar:text},
  url:location.origin+appBasePath()};
 if(personCode){
  // الخاص برقم التعريف نفسه (external_id) لا بوسم، وهو الأوثق
  body.include_aliases={external_id:[String(personCode)]};
  body.target_channel='push';
 }else if(target==='الكل'){
  body.included_segments=['Total Subscriptions'];
 }else{
  body.filters=[{field:'tag',key:serviceTag(target),relation:'=',value:'1'}];
 }
 const post=async b=>{
  const r=await fetch('https://api.onesignal.com/notifications?c=push',{method:'POST',
   headers:{'Content-Type':'application/json','Authorization':'Key '+key},body:JSON.stringify(b)});
  const data=await r.json().catch(()=>({}));
  return {r:r,data:data};
 };
 try{
  let {r,data}=await post(body);
  // تطبيقات قديمة اسم شريحتها Subscribed Users؛ نعيد المحاولة بها عند رفض الاسم
  const errStr=JSON.stringify(data.errors||'');
  if(!r.ok&&body.included_segments&&/segment/i.test(errStr)){
   body.included_segments=['Subscribed Users'];
   ({r,data}=await post(body));
  }
  if(r.ok&&(!data.id||data.recipients===0))
   return {ok:false,reason:'no-recipients',detail:oneSignalNoRecipientDetail()};
  if(r.ok&&data.id)return {ok:true,recipients:(typeof data.recipients==='number'?data.recipients:null),id:data.id};
  let detail='';
  if(data.errors){
   detail=Array.isArray(data.errors)?data.errors.join('؛ '):(data.errors.invalid_aliases?oneSignalNoRecipientDetail():JSON.stringify(data.errors));
  }
  if(/not subscribed|no.*subscri|invalid_aliases/i.test(detail))
   detail='لا مشترك فوري مطابق بعد: الشخص لم يفعّل الإشعارات الفورية أو لم يكتمل ربطها برقم تعريفه. ('+detail+')';
  else if(r.status===401||r.status===403)
   detail='رفضت خدمة الإشعارات المفتاح (HTTP '+r.status+'). تأكد أنه مفتاح REST API لهذا التطبيق. '+detail;
  else if(!detail)detail='HTTP '+r.status;
  return {ok:false,reason:r.ok?'no-recipients':'api',detail:detail};
 }catch(e){
  return {ok:false,reason:'network',detail:'تعذّر الوصول إلى خدمة الإشعارات من هذا الجهاز: '+((e&&e.message)?e.message:String(e))};
 }
}
function bindPushButtons(){
 ['enablePushBtn','enablePushBtn2'].forEach(id=>{
  const b=document.getElementById(id);
  if(b)b.onclick=()=>guard(id,b,()=>enablePush(b));
 });
 const d=document.getElementById('dismissPushBtn');
 if(d)d.onclick=()=>{try{localStorage.setItem(PUSH_DISMISS_KEY,'1')}catch(e){}render(true)};
 document.querySelectorAll('[data-save-push-key]').forEach(saveKey=>{
  const suffix=saveKey.dataset.savePushKey;
  const input=document.getElementById('pushRestKey-'+suffix);
  if(input)input.addEventListener('keydown',e=>{if(e.key==='Enter'){e.preventDefault();saveKey.click()}});
  saveKey.onclick=()=>guard('savePushKey'+suffix,saveKey,async()=>{
   const v=cleanPushKey(input?input.value:'');
   if(!v){toast('الصق المفتاح أولًا.','err');if(input)input.focus();return}
   if(/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(v)){toast('هذا معرّف التطبيق (App ID) لا مفتاح REST API. الصق مفتاح REST API.','err');return}
   if(v.length<20){toast('المفتاح قصير جدًا، يبدو ناقصًا. انسخه كاملًا من لوحة OneSignal.','err');return}
   toast('جارٍ التحقق من المفتاح عند خدمة الإشعارات…');
   let verified=null;
   try{
    const r=await fetch('https://api.onesignal.com/apps/'+ONESIGNAL_APP_ID,{headers:{'Authorization':'Key '+v}});
    if(r.ok)verified=true;
    else if(r.status===401||r.status===403)verified=false;
   }catch(e){verified=null}
   if(verified===false){toast('رفضت خدمة الإشعارات هذا المفتاح، فلم يُحفظ. تأكد أنه مفتاح REST API لهذا التطبيق وانسخه كاملًا.','err');return}
   try{setPushRestKey(v)}catch(e){toast('تعذّر حفظ المفتاح على هذا الجهاز: '+((e&&e.message)?e.message:String(e)),'err');return}
   if(input)input.value='';
   toast(verified?'تحققت الخدمة من المفتاح وحُفظ على هذا الجهاز فقط ✓':'حُفظ المفتاح على هذا الجهاز، لكن تعذّر التحقق منه الآن لضعف الاتصال. جرّب الإشعار التجريبي.',verified?'ok':'warn');
   const retry=await retryPendingPush(false);
   const syncedRetry=await processSyncedPushRequests();
   if(retry.sent||syncedRetry.sent)toast('أُرسل '+(retry.sent+syncedRetry.sent)+' إشعار فوري كان بانتظار حفظ المفتاح ✓');
   render(true);
  },'جارٍ التحقق…');
 });
 document.querySelectorAll('[data-del-push-key]').forEach(delKey=>{
  delKey.onclick=()=>{
   if(!confirm('حذف مفتاح الإرسال من هذا الجهاز؟ لن تصل الإشعارات فوريًا من هذا الجهاز حتى تحفظه من جديد.'))return;
   deletePushRestKey();toast('حُذف المفتاح من هذا الجهاز.');render(true);
  };
 });
 document.querySelectorAll('[data-retry-pending-push]').forEach(btn=>{
  btn.onclick=()=>guard('retryPendingPush',btn,async()=>{await retryPendingPush(true);render(true)});
 });
 document.querySelectorAll('[data-test-push]').forEach(testPush=>{
  testPush.onclick=()=>guard('testPush',testPush,async()=>{
   const m=me();if(!m)return;
   toast('جارٍ التأكد من ربط إشعارات هذا الجهاز برقم تعريفك ثم إرسال التجريبي…');
   const linked=await ensurePushLinkedHere();
   if(!linked.ok){recordPushResult(false,'تعذّر الإرسال الفوري التجريبي إليك الآن: '+linked.detail);toast(lastPushResult.text,'warn');render(true);return}
   const res=await sendPushNotification('شخص محدد','إشعار تجريبي من تطبيق عند قدمي يسوع ✓',m.code);
   recordPushResult(res.ok,res.ok?'نجح الإرسال التجريبي إليك'+(res.recipients!==null?' (المستلمون: '+res.recipients+')':'')+'.':'فشل الإرسال التجريبي: '+(res.detail||res.reason||''));
   toast(lastPushResult.text,res.ok?'ok':'err');render(true);
  });
 });
}

/* ---------- المزامنة والدمج ---------- */
async function pullRemote(){
 // عبر الوسيط حصرًا باعتماد الجلسة؛ قبل الدخول لا تُقرأ بيانات الكنيسة إطلاقًا،
 // ولا رجوع صامت لقراءة anon المباشرة عند فشل الوسيط.
 if(!getCred())return {ok:false,data:null,error:'no-cred'};
 const res=await gatewayCall('read');
 if(res.ok){syncError='';return {ok:true,data:res.data?normalize(res.data):null}}
 if(res.error==='not-found')return {ok:true,data:null};
 syncError='فشلت القراءة عبر الوسيط ('+(res.error||'خطأ')+').';
 return {ok:false,data:null,error:res.error};
}
function laterISO(a,b){if(!a)return b||null;if(!b)return a;return new Date(a)>new Date(b)?a:b}
function earlierISO(a,b){if(!a)return b||null;if(!b)return a;return new Date(a)<new Date(b)?a:b}
function mergeTombstones(a,b){
 const map={};
 (a||[]).concat(b||[]).forEach(t=>{if(t&&t.id&&(!map[t.id]||new Date(t.at)>new Date(map[t.id].at)))map[t.id]=t});
 return Object.values(map);
}
function mergeInto(remote){
 // دمج البيانات البعيدة مع المحلية دون فقدان: اتحاد الكيانات، والأحدث (_u) يغلب، والحذف بشواهد.
 if(!remote)return;
 const session=db.session;
 const local=db;
 const out=normalize(remote);
 // الراعي: الأحدث تعديلًا يغلب، والحضور الأحدث يُحفظ
 if(local.pastor&&out.pastor){
  const winner=(new Date(local.pastor._u||0)>new Date(out.pastor._u||0))?local.pastor:out.pastor;
  const presW=(new Date(local.pastor.presenceAt||0)>new Date(out.pastor.presenceAt||0))?local.pastor:out.pastor;
  out.pastor=Object.assign({},winner,{lastSeen:presW.lastSeen,presenceAt:presW.presenceAt||null,lastLogin:laterISO(local.pastor.lastLogin,out.pastor.lastLogin),notifSeenAt:laterISO(local.pastor.notifSeenAt,out.pastor.notifSeenAt)});
 }else if(local.pastor&&!out.pastor){out.pastor=local.pastor}
 // الخدمات: اتحاد بالمعرّف، الأحدث يغلب، والحذف بشواهد
 const svcMap={};
 (out.services||[]).forEach(x=>svcMap[x.id]=x);
 (local.services||[]).forEach(x=>{
  const r=svcMap[x.id];
  if(!r||new Date(x._u||0)>new Date(r._u||0))svcMap[x.id]=x;
 });
 out.deletedServices=mergeTombstones(out.deletedServices,local.deletedServices);
 out.services=Object.values(svcMap).filter(x=>{
  const tomb=out.deletedServices.find(t=>t.id===x.id);
  return !tomb||new Date(x._u||0)>new Date(tomb.at);
 });
 // الإعدادات: الأحدث يغلب
 if(local.settings&&(!out.settings||new Date(local.settings._u||0)>new Date(out.settings._u||0)))out.settings=local.settings;
 // الأعضاء: اتحاد برقم العضو
 const memberMap={};
 out.members.forEach(x=>memberMap[x.id]=x);
 local.members.forEach(x=>{
  const r=memberMap[x.id];
  if(!r){memberMap[x.id]=x;return}
  const winner=(new Date(x._u||0)>new Date(r._u||0))?x:r;
  const presWinner=(new Date(x.presenceAt||0)>new Date(r.presenceAt||0))?x:r;
  memberMap[x.id]=Object.assign({},winner,{
   lastSeen:presWinner.lastSeen,presenceAt:presWinner.presenceAt||null,lastLogin:laterISO(x.lastLogin,r.lastLogin),
   joinedAt:earlierISO(x.joinedAt,r.joinedAt),notifSeenAt:laterISO(x.notifSeenAt,r.notifSeenAt)});
 });
 out.deletedMembers=mergeTombstones(out.deletedMembers,local.deletedMembers);
 out.members=Object.values(memberMap).filter(x=>{
  const tomb=out.deletedMembers.find(t=>t.id===x.id);
  return !tomb||new Date(x._u||0)>new Date(tomb.at);
 });
 // الإشعارات وردودها: اتحاد
 const notifMap={};
 out.notifications.forEach(n=>notifMap[n.id]=n);
 local.notifications.forEach(n=>{
  const r=notifMap[n.id];
  if(!r){notifMap[n.id]=n;return}
  const winner=(new Date(n._u||n.at||0)>new Date(r._u||r.at||0))?n:r;
  const replyMap={};
  (r.replies||[]).concat(n.replies||[]).forEach(rp=>{
   const ex=replyMap[rp.id];
   if(!ex||new Date(rp._u||rp.at||0)>new Date(ex._u||ex.at||0))replyMap[rp.id]=rp;
  });
  winner.replies=Object.values(replyMap).sort((a,b)=>new Date(a.at)-new Date(b.at));
  notifMap[n.id]=winner;
 });
 out.deletedNotifs=mergeTombstones(out.deletedNotifs,local.deletedNotifs);
 out.deletedReplies=mergeTombstones(out.deletedReplies,local.deletedReplies);
 Object.values(notifMap).forEach(n=>{
  n.replies=(n.replies||[]).filter(rp=>{
   const tomb=out.deletedReplies.find(t=>t.id===rp.id);
   return !tomb||new Date(rp._u||rp.at||0)>new Date(tomb.at);
  });
 });
 out.notifications=Object.values(notifMap)
  .filter(n=>{const tomb=out.deletedNotifs.find(t=>t.id===n.id);return !tomb||new Date(n.at||0)>new Date(tomb.at)})
  .sort((a,b)=>new Date(a.at||0)-new Date(b.at||0));
 // طلبات إشعار الراعي بردّ العضو: اتحاد بالمعرّف، والأحدث يغلب، والحذف بشواهد
 const pushReqMap={};
 (out.pushRequests||[]).forEach(x=>pushReqMap[x.id]=x);
 (local.pushRequests||[]).forEach(x=>{
  const r=pushReqMap[x.id];
  if(!r||new Date(x._u||x.at||0)>new Date(r._u||r.at||0))pushReqMap[x.id]=x;
 });
 out.deletedPushRequests=mergeTombstones(out.deletedPushRequests,local.deletedPushRequests);
 out.pushRequests=Object.values(pushReqMap).filter(x=>{
  const tomb=out.deletedPushRequests.find(t=>t.id===x.id);
  return !tomb||new Date(x._u||x.at||0)>new Date(tomb.at);
 }).sort((a,b)=>new Date(a.at||0)-new Date(b.at||0)).slice(-50);
 // صور وجداول: اتحاد بالمعرّف، الأحدث يغلب، والحذف بشواهد
 const galleryMap={};
 (out.gallery||[]).forEach(g=>galleryMap[g.id]=g);
 (local.gallery||[]).forEach(g=>{
  const r=galleryMap[g.id];
  if(!r||new Date(g._u||g.at||0)>new Date(r._u||r.at||0))galleryMap[g.id]=g;
 });
 out.deletedGallery=mergeTombstones(out.deletedGallery,local.deletedGallery);
 out.gallery=Object.values(galleryMap)
  .filter(g=>{const tomb=out.deletedGallery.find(t=>t.id===g.id);return !tomb||new Date(g._u||g.at||0)>new Date(tomb.at)})
  .sort((a,b)=>new Date(b.at||0)-new Date(a.at||0));
 // المناسبات: كل الشهور محفوظة، ولكل أحد الأحدث يغلب والردود تُدمج
 const localSched=local.schedule||{months:{}};
 const months={};
 const allMonths=new Set(Object.keys(out.schedule.months).concat(Object.keys(localSched.months||{})));
 allMonths.forEach(mk=>{
  const rRows={};(out.schedule.months[mk]||[]).forEach(r=>rRows[r.date]=r);
  const lRows={};((localSched.months||{})[mk]||[]).forEach(r=>lRows[r.date]=r);
  months[mk]=sundays(mk).map(date=>{
   const r=rRows[date],l=lRows[date];
   if(!r)return l;if(!l)return r;
   const winner=(new Date(l._u||0)>new Date(r._u||0))?l:r;
   const responses={};
   ROLES.forEach(role=>{
    const cand=[r.responses&&r.responses[role],l.responses&&l.responses[role]]
     .filter(resp=>resp&&resp.memberId===winner.assignments[role]);
    if(cand.length)responses[role]=cand.sort((a,b)=>new Date(b.at)-new Date(a.at))[0];
   });
   return {date:date,assignments:Object.assign({},winner.assignments),responses:responses,_u:laterISO(r._u,l._u)};
  });
 });
 const schedWinner=(new Date(localSched._u||0)>new Date(out.schedule._u||0))?localSched:out.schedule;
 out.schedule={month:schedWinner.month,months:months,_u:laterISO(out.schedule._u,localSched._u)};
 out._rev=Math.max(out._rev||0,local._rev||0);
 out.session=session;
 db=normalize(out);db.session=session;
 persist();
}
let pushPending=false,dirty=false,retryDelay=3000;
async function pushRemote(skipPull){
 if(pushPending){dirty=true;return false}
 pushPending=true;
 try{
  if(!skipPull){
   const pulled=await pullRemote();
   if(!pulled.ok)throw new Error('pull failed');
   if(pulled.data)mergeInto(pulled.data);
  }
  migratePins(db); // قبل أي كتابة: لا pin واضح يخرج من الجهاز أبدًا
  const data=Object.assign({},db);delete data.session;
  let res=await gatewayCall('write',data);
  if(!res.ok&&res.error==='not-found')res=await gatewayCall('create',data);
  if(!res.ok){syncError='فشلت الكتابة عبر الوسيط ('+(res.error||'خطأ')+').';throw new Error('push '+(res.error||''))}
  syncError='';
  dirty=false;retryDelay=3000;persist();return true;
 }catch(e){dirty=true;return false}
 finally{
  pushPending=false;
  if(dirty){const d=retryDelay;retryDelay=Math.min(retryDelay*2,30000);setTimeout(()=>{if(dirty)pushRemote()},d)}
 }
}
function save(skipPull){db._rev=(db._rev||0)+1;dirty=true;persist();return pushRemote(skipPull)}
async function syncFromRemote(){
 if(!getCred()||!db.session)return {ok:false,error:'no-cred'}; // قبل الدخول لا قراءة لبيانات الكنيسة
 if(pushPending)return {ok:false};
 const pulled=await pullRemote();
 if(!pulled.ok)return pulled;
 if(pulled.data)mergeInto(pulled.data);
 else if(db.pastor||db.members.length){dirty=true;pushRemote(true)}
 if(dirty&&!pushPending)pushRemote();
 // لا نعيد الرسم أثناء فتح قائمة منسدلة حتى لا تنغلق بوجه المستخدم
 const ae=document.activeElement;
 const fileEl=document.getElementById('galleryFile');
 const fileChosen=!!(fileEl&&fileEl.files&&fileEl.files.length);
 if(!(ae&&ae.tagName==='SELECT')&&!fileChosen)render(true);
 processSyncedPushRequests().then(r=>{if(r&&r.sent)render(true)});
 return pulled;
}
/* ---------- واجهة مساعدة ---------- */
function hideToast(){const t=document.getElementById('toast');if(t){clearTimeout(t._h);t.className='toast'}}
function toast(text,type){
 let t=document.getElementById('toast');
 if(!t){t=document.createElement('div');t.id='toast';t.setAttribute('role','status');t.setAttribute('aria-live','polite');document.body.appendChild(t)}
 t.textContent=text;t.className='toast show '+(type||'ok');
 clearTimeout(t._h);t._h=setTimeout(()=>{t.className='toast'},3500);
}
function setBusy(btn,busy,label){
 if(!btn)return;
 if(busy){if(!btn.dataset.label)btn.dataset.label=btn.textContent;btn.disabled=true;btn.textContent=label||'جارٍ الحفظ…'}
 else{btn.disabled=false;if(btn.dataset.label){btn.textContent=btn.dataset.label;delete btn.dataset.label}}
}
async function saveAndReport(btn,okText){
 setBusy(btn,true);
 const ok=await save();
 setBusy(btn,false);
 toast(ok?okText:'حُفظ على الجهاز، وستتم المزامنة عند عودة الاتصال.',ok?'ok':'warn');
 return ok;
}
async function guard(key,btn,fn,label){
 if(busyActions.has(key))return;
 busyActions.add(key);setBusy(btn,true,label);
 try{await fn()}finally{busyActions.delete(key);setBusy(btn,false)}
}
function me(){
 if(!db.session||!getCred())return null; // الجلسة بلا اعتماد جهاز لا تفتح شيئًا
 if(db.session.type==='pastor'){
  // راعٍ مدعو: شخص في الأعضاء صفته راعٍ، له صلاحيات الراعي كاملة
  if(db.session.id){
   const p=db.members.find(x=>x.id===db.session.id&&x.role==='pastor');
   return p||null;
  }
  return db.pastor||null;
 }
 const m=db.members.find(x=>x.id===db.session.id&&x.role!=='pastor');
 return m||null;
}
function isPastor(){return !!(db.session&&db.session.type==='pastor'&&me())}
// خصوصية الخدمات: الراعي يرى الكل، والعضو يرى شركاءه فقط في الخدمات التي يخدم فيها
function canSeeService(name){
 if(isPastor())return true;
 const m=me();return !!(m&&m.services.includes(name));
}
function roleServiceName(role){
 const map=(db.settings&&db.settings.roleServices)||{};
 return map[role]||ROLE_SERVICE[role]||role;
}
function visibleServiceMembers(name){
 return canSeeService(name)?db.members.filter(x=>x.services.includes(name)):[];
}
function nav(screen,params){hideToast();stack.push(Object.assign({screen:screen},params||{}));render()}
function back(){hideToast();if(stack.length>1)stack.pop();render()}
function goTab(screen){
 hideToast();
 stack=[{screen:screen}];
 syncFromRemote(); // أحدث بيانات عند فتح كل قسم، لا انتظار الدورة
 if(screen==='notifications')markNotifsSeen();
 render();
}
function fmtDate(iso){
 if(!iso)return '—';
 const d=new Date(iso);if(isNaN(d))return '—';
 try{return d.toLocaleString('ar',{dateStyle:'medium',timeStyle:'short'})}catch(e){return iso}
}
function isOnline(x){
 const t=x&&(x.lastSeen||x.lastLogin);if(!t)return false;
 const diff=Date.now()-new Date(t).getTime();
 return diff<60000&&diff>-60000;
}
function agoText(iso){
 if(!iso)return 'لم يظهر بعد';
 const sec=Math.max(0,Math.floor((Date.now()-new Date(iso).getTime())/1000));
 if(sec<60)return 'الآن';
 const min=Math.floor(sec/60);
 if(min<60)return 'منذ '+(min===1?'دقيقة':min===2?'دقيقتين':min<=10?min+' دقائق':min+' دقيقة');
 const hr=Math.floor(min/60);
 if(hr<24)return 'منذ '+(hr===1?'ساعة':hr===2?'ساعتين':hr<=10?hr+' ساعات':hr+' ساعة');
 const day=Math.floor(hr/24);
 return 'منذ '+(day===1?'يوم':day===2?'يومين':day<=10?day+' أيام':day+' يومًا');
}
function membersCountText(n){
 if(n===0)return 'لا أعضاء';
 if(n===1)return 'عضو واحد';
 if(n===2)return 'عضوان';
 if(n<=10)return n+' أعضاء';
 return n+' عضوًا';
}
function presenceHTML(x){
 if(isOnline(x))return '<span class="presence online"><span class="dot"></span>متصل الآن</span>';
 const t=x.lastSeen||x.lastLogin;
 return '<span class="presence offline"><span class="dot"></span>'+(t?'آخر ظهور '+agoText(t):'لم يدخل بعد')+'</span>';
}
function onlineCount(){return db.members.filter(isOnline).length}
function logoHTML(size,cls){return `<img class="churchLogo ${cls||''}" src="icons/icon-512.png" width="${size}" height="${size}" alt="شعار الكنيسة المعمدانية الإنجيلية — حمص، باب السباع">`}
function monthRows(month){
 if(!db.schedule.months[month])db.schedule.months[month]=sundays(month).map(date=>({date:date,assignments:Object.fromEntries(ROLES.map(r=>[r,''])),responses:{},_u:null}));
 return db.schedule.months[month];
}
function shownMonth(){return validMonth(viewMonth)?viewMonth:db.schedule.month}
function dateLabel(iso){
 const[y,m,d]=iso.split('-').map(Number);
 return 'الأحد '+d+' '+MONTHS_AR[m-1]+' '+y;
}
function monthLabel(month){const[y,m]=month.split('-').map(Number);return MONTHS_AR[m-1]+' '+y}
function memberName(id){const m=db.members.find(x=>x.id===id);return m?m.name:''}
function myNotifications(){
 const m=me();if(!m)return[];
 if(isPastor())return db.notifications;
 return db.notifications.filter(n=>n.targetPersonId? n.targetPersonId===db.session.id : (n.target==='الكل'||m.services.includes(n.target)));
}
function unseenCount(){
 const m=me();if(!m)return 0;
 const seen=m.notifSeenAt?new Date(m.notifSeenAt).getTime():0;
 if(isPastor()){
  return db.notifications.reduce((sum,n)=>sum+(n.replies||[]).filter(r=>r.memberId!=='pastor'&&new Date(r.at).getTime()>seen).length,0);
 }
 return myNotifications().filter(n=>new Date(n.at).getTime()>seen).length;
}
function markNotifsSeen(){
 const m=me();if(!m)return;
 m.notifSeenAt=nowISO();persist();
 // حفظ هادئ دون رسائل؛ الدمج قبل الدفع يحمي من فقدان تعديلات الغير
 save();
}
function dutyResponsesOf(memberId){
 const out=[];if(!memberId)return out;
 Object.keys(db.schedule.months).sort().forEach(mk=>{
  (db.schedule.months[mk]||[]).forEach(r=>{
   ROLES.forEach(role=>{
    if(r.assignments[role]===memberId)out.push({date:r.date,role:role,resp:r.responses?r.responses[role]:null});
   });
  });
 });
 return out;
}
function respBadge(resp){
 if(!resp)return '<span class="badge gray">لم يرد بعد</span>';
 if(resp.status==='confirmed')return '<span class="badge green">أكّد الحضور ✓</span>';
 return '<span class="badge red">اعتذر'+(resp.reason?' — '+esc(resp.reason):'')+'</span>';
}
/* ---------- الرسم ---------- */
function captureInputs(){
 const vals={};
 document.querySelectorAll('#app input[id],#app select[id],#app textarea[id]').forEach(el=>{if(el.type!=='file'&&!['curPin','newPin','loginPin','pPin','mPin','backupPass','backupPass2','restorePass'].includes(el.id))vals[el.id]=el.value});
 document.querySelectorAll('#app input.mSvc').forEach(el=>{vals['svc:'+el.value]=el.checked});
 document.querySelectorAll('#app input[type=radio][name]:checked').forEach(el=>{vals['radio:'+el.name]=el.value});
 if(vals.pCode&&!vals.loginCode)vals.loginCode=vals.pCode;
 const ae=document.activeElement;
 const focus=(ae&&ae.id&&document.getElementById('app').contains(ae))
  ?{id:ae.id,start:typeof ae.selectionStart==='number'?ae.selectionStart:null,end:typeof ae.selectionEnd==='number'?ae.selectionEnd:null}:null;
 return {vals:vals,focus:focus};
}
function restoreInputs(saved){
 if(!saved)return;
 const vals=saved.vals;
 document.querySelectorAll('#app input[id],#app select[id],#app textarea[id]').forEach(el=>{
  if(el.type!=='file'&&!['curPin','newPin','loginPin','pPin','mPin','backupPass','backupPass2','restorePass'].includes(el.id)&&vals[el.id]!==undefined&&vals[el.id]!==''){try{el.value=vals[el.id]}catch(e){}}
 });
 document.querySelectorAll('#app input.mSvc').forEach(el=>{if(vals['svc:'+el.value]!==undefined)el.checked=vals['svc:'+el.value]});
 document.querySelectorAll('#app input[type=radio][name]').forEach(el=>{if(vals['radio:'+el.name]!==undefined)el.checked=el.value===vals['radio:'+el.name]});
 if(saved.focus){
  const el=document.getElementById(saved.focus.id);
  if(el&&document.activeElement!==el){
   el.focus({preventScroll:true});
   if(saved.focus.start!==null&&el.setSelectionRange){try{el.setSelectionRange(saved.focus.start,saved.focus.end)}catch(e){}}
  }
 }
}
function render(preserve){
 const savedInputs=preserve?captureInputs():null;
 const app=document.getElementById('app');const top=document.getElementById('topbar');const navEl=document.getElementById('bottomnav');
 const m=me();
 if(!m){
  if(db.session){db.session=null;clearCred();persist()}
  top.innerHTML='';navEl.innerHTML='';
  app.innerHTML=(!authGate?gateHTML():authGate==='setup'?setupHTML():loginHTML(authGate))+appUpdatePanelHTML()+versionFooterHTML();
  bindAuth();bindAppUpdate();restoreInputs(savedInputs);return;
 }
 const cur=stack[stack.length-1];
 top.innerHTML=`<div class="brand">${logoHTML(76,'headerLogo')}<div><div class="title">عند قدمي يسوع</div><div class="sub">${esc(churchName())}</div><div class="versionStamp">${versionStamp()}</div></div></div><div class="who"><div>${esc(m.name)}</div><span class="badge">${isPastor()?'الراعي':'عضو'}</span></div>`;
 const tabs=[['home','الخدمات'],['schedule','المناسبات'],['notifications','الإشعارات'],['gallery','صور وجداول']];
 if(isPastor())tabs.push(['members','الأعضاء'],['joined','المنضمون']);
 tabs.push(['settings','الإعدادات']);
 const unseen=unseenCount();
 navEl.innerHTML=tabs.map(t=>`<button class="tab ${cur.screen===t[0]||(t[0]==='home'&&cur.screen==='service')||(t[0]==='members'&&cur.screen==='memberForm')?'active':''}" data-tab="${t[0]}">${t[1]}${t[0]==='notifications'&&unseen?' <span class="tabBadge">'+unseen+'</span>':''}</button>`).join('');
 navEl.querySelectorAll('[data-tab]').forEach(b=>b.onclick=()=>goTab(b.dataset.tab));
 let html='';
 if(cur.screen==='home')html=homeHTML();
 else if(cur.screen==='service')html=serviceHTML(cur.name);
 else if(cur.screen==='schedule')html=scheduleHTML();
 else if(cur.screen==='notifications')html=notificationsHTML();
 else if(cur.screen==='gallery')html=galleryHTML();
 else if(cur.screen==='members')html=isPastor()?membersHTML():homeHTML();
 else if(cur.screen==='memberForm')html=isPastor()?memberFormHTML(cur.id):homeHTML();
 else if(cur.screen==='joined')html=isPastor()?joinedHTML():homeHTML();
 else if(cur.screen==='settings')html=settingsHTML();
 else html=homeHTML();
 app.innerHTML=pushBannerHTML()+syncBannerHTML()+html+versionFooterHTML();bind(cur);bindPushButtons();bindAppUpdate();restoreInputs(savedInputs);
}
function backBtn(){return stack.length>1?`<button class="back" id="backBtn">→ رجوع</button>`:''}
/* بيان حماية ظاهر للرعاة والمستخدمين في بوابة الدخول وشاشاته، بصياغة صادقة بلا مبالغة */
function securityStatementHTML(){return '<div class="card securityStatement" role="note"><b>🔒 محمي بموجب شفرة ورموز</b><p class="note">الدخول برقم تعريف ورمز شخصي، والرموز محفوظة مجزّأة لا نصًا واضحًا، وبيانات الكنيسة لا تُقرأ ولا تُكتب إلا بعد التحقق عبر وسيط الحماية. حافظ على رمزك ولا تشاركه مع أحد.</p></div>'}
function authHeaderHTML(){return `${logoHTML(170,'authLogo')}<h1>عند قدمي يسوع</h1><p class="sub">${esc(churchName())}</p><p class="versionStamp authVersion">${versionStamp()}</p>${securityStatementHTML()}`}
function gateHTML(){return `<div class="auth">${authHeaderHTML()}<h2>تنظيم خدمة الكنيسة</h2>
<p class="note">اختر نوع الدخول:</p>
<div class="gateOptions">
<button class="gateOption gatePastor" id="gatePastorBtn"><span class="gateTitle">دخول الراعي</span><span class="gateSub">للراعي المسؤول عن الخدمة</span></button>
<button class="gateOption gateMember" id="gateMemberBtn"><span class="gateTitle">دخول العضو</span><span class="gateSub">برقم التعريف والرمز اللذين أرسلهما لك الراعي</span></button>
</div></div>`}
function loginHTML(role){
 const isPastorGate=role==='pastor';
 return `<div class="auth"><button class="back gateBack" id="gateBackBtn">→ رجوع إلى بوابة الدخول</button>${authHeaderHTML()}
<h2>${isPastorGate?'دخول الراعي':'دخول العضو'}</h2>
<p class="note">${isPastorGate
 ?'ادخل برقم تعريف الراعي ورمزه الشخصي.'
 :'العضو يدخل برقم تعريفه ورمزه الشخصي الواحد الذي يرسله له الراعي، وهو نفسه لكل الخدمات التي يخدم فيها.'}</p>
<label>رقم التعريف<input id="loginCode" inputmode="numeric" autocomplete="username" maxlength="20"></label>
<label>الرمز الشخصي<input id="loginPin" type="password" autocomplete="current-password" maxlength="30"></label>
<p class="err" id="authErr" role="alert">${esc(authError)}</p><button class="primary" id="loginBtn">${isPastorGate?'دخول الراعي':'دخول العضو'}</button>${isPastorGate?'<button class="small" id="goSetupBtn">أول مرة؟ إنشاء حساب الراعي</button>':''}</div>`;
}
function setupHTML(){return `<div class="auth"><button class="back gateBack" id="gateBackBtn">→ رجوع إلى بوابة الدخول</button>${authHeaderHTML()}
<h2>أول خطوة: إنشاء حساب الراعي</h2><p class="note">الراعي هو من يضيف الأشخاص (رعاة وأعضاء) ويرسل لكل عضو رقم تعريفه ورمزه الشخصي.</p>
<label>اسم الراعي<input id="pName" maxlength="60" autocomplete="name"></label>
<label>رقم تعريف الراعي<input id="pCode" inputmode="numeric" maxlength="20"></label>
<label>رمز الراعي الشخصي<input id="pPin" type="password" maxlength="30" autocomplete="new-password"></label>
<p class="err" id="authErr" role="alert">${esc(authError)}</p><button class="primary" id="setupBtn">إنشاء حساب الراعي</button></div>`}
function enterKey(ids,btnId){
 ids.forEach(id=>{const el=document.getElementById(id);if(el)el.addEventListener('keydown',e=>{if(e.key==='Enter'){e.preventDefault();const b=document.getElementById(btnId);if(b)b.click()}})});
}
function bindAuth(){
 const gatePastor=document.getElementById('gatePastorBtn');
 if(gatePastor)gatePastor.onclick=()=>{authGate='pastor';authError='';render()};
 const gateMember=document.getElementById('gateMemberBtn');
 if(gateMember)gateMember.onclick=()=>{authGate='member';authError='';render()};
 const gateBack=document.getElementById('gateBackBtn');
 if(gateBack)gateBack.onclick=()=>{authGate=null;authError='';render()};
 const goSetup=document.getElementById('goSetupBtn');
 if(goSetup)goSetup.onclick=()=>{authGate='setup';authError='';render()};
 enterKey(['loginCode','loginPin'],'loginBtn');
 enterKey(['pName','pCode','pPin'],'setupBtn');
 const login=document.getElementById('loginBtn');
 if(login)login.onclick=()=>guard('login',login,async()=>{
  const role=authGate;
  const code=document.getElementById('loginCode').value.trim(),pin=document.getElementById('loginPin').value.trim();
  if(!code||!pin){setAuthError('أدخل رقم التعريف والرمز الشخصي.');return}
  setAuthError('');
  // الدخول نفسه يتحقق عبر الوسيط: قبل نجاحه لا تُقرأ بيانات الكنيسة ولا تُحفظ محليًا.
  const res=await gatewayCall('read',null,{code:code,pin:pin});
  if(!res.ok){
   if(res.error==='unauthorized'||res.error==='not-found'){
    setAuthError('رقم التعريف أو الرمز غير صحيح. تأكد وحاول مجددًا.');
    toast('لم يتم الدخول: رقم التعريف أو الرمز غير صحيح.','err');
   }else if(res.error==='founder-forbidden'){
    setAuthError('هذا الاعتماد للمؤسس، والمؤسس لا يدخل بيانات الكنيسة بعد تسليمها.');
    toast('اعتماد المؤسس لا يفتح بيانات الكنيسة.','err');
   }else{
    setAuthError('تعذّر التحقق عبر وسيط الحماية الآن ('+(res.error||'خطأ')+'). لم تُقرأ بيانات الكنيسة. تحقق من الاتصال وحاول مجددًا.');
    toast('تعذّر التحقق عبر وسيط الحماية الآن.','err');
   }
   render(true);return;
  }
  const remote=normalize(res.data||{});
  const now=nowISO();
  const mainPastorMatch=!!(remote.pastor&&remote.pastor.code===code);
  const person=remote.members.find(x=>x.code===code);
  const invitedPastor=(person&&person.role==='pastor')?person:null;
  const mem=(person&&person.role!=='pastor')?person:null;
  // بيانات صحيحة لكن من البوابة الخاطئة: رسالة واضحة دون دخول ودون حفظ البيانات
  if(role==='pastor'&&mem&&!mainPastorMatch&&!invitedPastor){
   setAuthError('هذه بيانات عضو، لا بيانات الراعي. ارجع إلى بوابة الدخول واختر «دخول العضو».');
   toast('هذه بيانات عضو. ادخل من «دخول العضو».','err');render(true);return;
  }
  if(role==='member'&&(mainPastorMatch||invitedPastor)&&!mem){
   setAuthError('هذه بيانات الراعي، لا بيانات عضو. ارجع إلى بوابة الدخول واختر «دخول الراعي».');
   toast('هذه بيانات الراعي. ادخل من «دخول الراعي».','err');render(true);return;
  }
  setCred(code,pin);
  mergeInto(remote); // يرحّل أي pin واضح قديم، والحفظ التالي يكتب مجزّأ فقط
  if(role==='pastor'&&mainPastorMatch&&db.pastor){
   db.pastor.lastLogin=now;db.pastor.lastSeen=now;db.pastor.presenceAt=now;
   db.session={type:'pastor'};
  }else if(role==='pastor'&&invitedPastor){
   const p=db.members.find(x=>x.id===invitedPastor.id);
   if(!p){clearCred();setAuthError('تعذّر إتمام الدخول. حاول مجددًا.');render(true);return}
   if(!p.joinedAt)p.joinedAt=now;
   p.lastLogin=now;p.lastSeen=now;p.presenceAt=now;
   db.session={type:'pastor',id:p.id};
  }else if(role==='member'&&mem){
   const m=db.members.find(x=>x.id===mem.id);
   if(!m){clearCred();setAuthError('تعذّر إتمام الدخول. حاول مجددًا.');render(true);return}
   if(!m.joinedAt)m.joinedAt=now;
   m.lastLogin=now;m.lastSeen=now;m.presenceAt=now;
   db.session={type:'member',id:m.id};
  }else{
   clearCred();
   setAuthError('رقم التعريف أو الرمز غير صحيح. تأكد وحاول مجددًا.');
   toast('لم يتم الدخول: رقم التعريف أو الرمز غير صحيح.','err');render(true);return;
  }
  await save();authGate=null;authError='';stack=[{screen:'home'}];viewMonth=null;render();tagPushSubscription();
  toast(role==='pastor'?'أهلًا بك، تم دخول الراعي بنجاح.':'أهلًا بك، تم دخول العضو بنجاح.');
 });
 const setup=document.getElementById('setupBtn');
 if(setup)setup.onclick=()=>guard('setup',setup,async()=>{
  const name=document.getElementById('pName').value.trim(),code=document.getElementById('pCode').value.trim(),pin=document.getElementById('pPin').value.trim();
  if(!name||!code||!pin){setAuthError('املأ كل الحقول.');toast('املأ كل الحقول أولًا.','err');return}
  if(pin.length<4){setAuthError('الرمز قصير، اختر 4 خانات على الأقل.');toast('الرمز قصير، اختر 4 خانات على الأقل.','err');return}
  const now=nowISO();
  const data=normalize(Object.assign({},db));
  delete data.session;
  if(data.members.some(x=>x.code===code)){setAuthError('رقم التعريف مستعمل من قبل لشخص مسجّل. اختر رقمًا آخر.');toast('رقم التعريف مستعمل من قبل.','err');render(true);return}
  data.pastor={name:name,code:code,joinedAt:now,lastLogin:now,lastSeen:now,presenceAt:now,notifSeenAt:now,_u:now};
  await setPersonPin(data.pastor,pin);
  migratePins(data);
  // الإنشاء عبر الوسيط حصرًا: إن وُجد حساب راعٍ أصلًا يرفض الوسيط ولا يُكتب شيء.
  const res=await gatewayCall('create',data,{code:code,pin:pin});
  if(!res.ok){
   if(res.error==='already-exists'){
    authGate='pastor';setAuthError('يوجد حساب راعٍ من قبل، ادخل برقمك ورمزك من «دخول الراعي».');
    toast('يوجد حساب راعٍ من قبل.','warn');
   }else{
    setAuthError('تعذّر إنشاء الحساب عبر وسيط الحماية الآن ('+(res.error||'خطأ')+'). لم يُنشأ أي حساب. تحقق من الاتصال وحاول مجددًا.');
    toast('تعذّر إنشاء الحساب الآن.','err');
   }
   render(true);return;
  }
  setCred(code,pin);
  db=normalize(data);db.session={type:'pastor'};persist();
  authGate=null;authError='';stack=[{screen:'home'}];viewMonth=null;render();
  toast('تم إنشاء حساب الراعي بنجاح.');
 });
}
function homeHTML(){
 const m=me();
 return `${appUpdatePanelHTML()}${pastorKeyWarningHTML()}<h2>خدمات الكنيسة</h2>${!isPastor()?`<p class="note">خدماتك: ${m.services.length?m.services.map(esc).join('، '):'لا خدمة معيّنة بعد'}</p>`:''}
 ${isPastor()?`<div class="card"><h3>إضافة خدمة جديدة</h3>
 <label>اسم الخدمة<input id="newServiceName" maxlength="60" placeholder="مثال: خدمة الزيارات"></label>
 <button class="primary" id="addServiceBtn">إضافة الخدمة</button></div>`:''}
 <div class="grid">${db.services.map(svc=>{const s=svc.name;const visible=canSeeService(s);const n=visible?db.members.filter(x=>x.services.includes(s)).length:0;const mine=!isPastor()&&m.services.includes(s);
 return `<div class="card svc"><button class="svcOpen" data-service="${esc(s)}"><b>${esc(s)}</b><span>${visible&&n?membersCountText(n):'فارغة حاليًا'}</span>${mine?'<span class="badge gold">أخدم فيها ★</span>':''}</button>
 ${isPastor()?`<span class="row"><button class="small" data-edit-service="${esc(svc.id)}">تعديل الاسم</button><button class="danger small" data-del-service="${esc(svc.id)}">حذف</button></span>`:''}</div>`}).join('')||'<p class="empty">لا خدمات بعد.</p>'}</div>`;
}
function serviceHTML(name){
 if(!servicesList().includes(name))return `${backBtn()}<p class="empty">خدمة غير موجودة.</p>`;
 const list=visibleServiceMembers(name);
 return `${backBtn()}<h2>${esc(name)}</h2><p class="note">${list.length?membersCountText(list.length)+' في هذه الخدمة':'فارغة حاليًا'}</p>
 ${list.length?list.map(x=>`<div class="card row"><b>${esc(x.name)}</b><span class="badge ${x.joinedAt?'green':'gray'}">${x.joinedAt?'منضم':'لم ينضم بعد'}</span></div>`).join(''):'<p class="empty">لا أعضاء معيّنين في هذه الخدمة بعد.</p>'}
 ${isPastor()?`<div class="card"><h3>تعديل هذه الخدمة</h3>
 <label>اسم الخدمة<input id="editServiceName" maxlength="60" value="${esc(name)}"></label>
 <div class="row"><button class="primary" id="saveServiceBtn" style="width:auto">حفظ الاسم</button>
 <button class="danger small" id="delServiceBtn">حذف الخدمة</button></div></div>
 <button class="primary" id="addToService">إضافة شخص جديد لهذه الخدمة</button>`:''}`;
}
function scheduleHTML(){
 const month=shownMonth();const rows=monthRows(month);const m=me();
 const myDuties=dutyResponsesOf(db.session.id||'').filter(d=>d.date.startsWith(month));
 const today=new Date();const todayStr=today.getFullYear()+'-'+String(today.getMonth()+1).padStart(2,'0')+'-'+String(today.getDate()).padStart(2,'0');
 return `<h2>مناسبات آحاد ${monthLabel(month)}</h2>
 <label>الشهر<input type="month" id="monthInput" value="${month}"></label>
 ${isPastor()?'<button class="danger small" id="clearMonthBtn">إخلاء كل مناسبات هذا الشهر</button>':''}
 ${myDuties.length?`<div class="card gold-bg"><b>مناسباتي هذا الشهر:</b>${myDuties.map(d=>`<div class="row"><span>${dateLabel(d.date)} — ${esc(d.role)}</span>${respBadge(d.resp)}</div>`).join('')}</div>`:''}
 ${rows.map((r,i)=>`<div class="card ${r.date===todayStr?'gold-bg':''}"><b>${dateLabel(r.date)}${r.date===todayStr?' — اليوم':''}</b>
 ${ROLES.map(role=>{
  const assignedId=r.assignments[role]||'';
  const resp=r.responses?r.responses[role]:null;
  if(isPastor()){
   const svcName=roleServiceName(role);
   const inSvc=db.members.filter(x=>x.services.includes(svcName));
   const others=db.members.filter(x=>!x.services.includes(svcName));
   const opt=x=>`<option value="${esc(x.id)}" ${assignedId===x.id?'selected':''}>${esc(x.name)}</option>`;
   return `<label class="roleRow">${role}<select data-row="${i}" data-role="${role}" aria-label="مناسبة ${role}"><option value="">—</option>
    ${inSvc.length?`<optgroup label="أعضاء ${esc(svcName)}">${inSvc.map(opt).join('')}</optgroup>`:''}
    ${others.length?`<optgroup label="بقية الأعضاء">${others.map(opt).join('')}</optgroup>`:''}</select></label>
    ${assignedId?`<div class="row respRow"><span class="sub">ردّ ${esc(memberName(assignedId))}:</span>${respBadge(resp)}</div>`:''}
    ${assignedId&&db.session.id&&assignedId===db.session.id?`<div class="dutyReply"><div class="row"><span class="sub">ردّك على هذه المناسبة:</span>${respBadge(resp)}</div><input id="reason-${i}-${role}" maxlength="200" placeholder="سبب الاعتذار (اختياري)" value="${resp&&resp.reason?esc(resp.reason):''}"><div class="row btnRow"><button class="small confirmBtn" data-duty="confirmed" data-row="${i}" data-role="${role}">✓ تأكيد الحضور</button><button class="small apologizeBtn" data-duty="apologized" data-row="${i}" data-role="${role}">اعتذار</button></div></div>`:''}`;
  }
  const mine=assignedId===db.session.id;
  const visible=mine||canSeeService(roleServiceName(role));
  return `<div class="row"><span>${role}</span><b class="${mine?'mine':''}">${esc(visible?(memberName(assignedId)||'—'):'—')}</b></div>
   ${mine?`<div class="dutyReply">
     <div class="row"><span class="sub">ردّك على هذه المناسبة:</span>${respBadge(resp)}</div>
     <input id="reason-${i}-${role}" maxlength="200" placeholder="سبب الاعتذار (اختياري)" value="${resp&&resp.reason?esc(resp.reason):''}">
     <div class="row btnRow">
      <button class="small confirmBtn" data-duty="confirmed" data-row="${i}" data-role="${role}">✓ تأكيد الحضور</button>
      <button class="small apologizeBtn" data-duty="apologized" data-row="${i}" data-role="${role}">اعتذار</button>
     </div></div>`:''}`;
 }).join('')}
 </div>`).join('')}`;
}
function notifTargetOptions(name,selected){
 // قسم الإشعارات للإرسال للخدمات فقط؛ الإرسال لعضو من قسم الأعضاء.
 const opt=(val,label)=>`<label class="targetOpt"><input type="radio" name="${esc(name)}" value="${esc(val)}" ${selected===val?'checked':''}><span>${label}</span></label>`;
 const sel=servicesList().includes(selected)?selected:servicesList()[0];
 return `<div class="targetList" role="radiogroup" aria-label="إلى أي خدمة يُرسل الإشعار">`
  +servicesList().map(sv=>opt(sv,'خدمة: '+esc(sv))).join('')
  +`</div><p class="note">للإرسال لعضو محدد: من قسم الأعضاء اضغط «إرسال إشعار» بجانب اسمه.</p>`;
}
function notifTargetValue(name){
 const el=document.querySelector('input[name="'+name+'"]:checked');
 return el?el.value:servicesList()[0];
}
function notifTargetLabel(n){
 if(n.targetPersonId)return 'خاص: '+(memberName(n.targetPersonId)||'شخص لم يعد مسجّلًا');
 return n.target;
}

/* ---------- صور وجداول (معرض يراه الكل) ---------- */
const MAX_GALLERY_ITEMS=12;
const MAX_IMAGE_CHARS=420000; // نحو 315 كيلوبايت للصورة بعد الضغط
const MAX_GALLERY_CHARS=3500000; // حدّ مجموع المعرض حتى لا تثقل المزامنة
function galleryChars(){return (db.gallery||[]).reduce((sum,g)=>sum+(g.dataUrl?g.dataUrl.length:0),0)}
function validateGalleryAdd(title,dataUrl){
 if(!title||!title.trim())return 'اكتب عنوان الصورة أولًا.';
 if(!dataUrl||!String(dataUrl).startsWith('data:image/'))return 'اختر صورة صحيحة أولًا.';
 if(dataUrl.length>MAX_IMAGE_CHARS)return 'الصورة كبيرة حتى بعد الضغط. اختر صورة أصغر.';
 if((db.gallery||[]).length>=MAX_GALLERY_ITEMS)return 'المعرض ممتلئ ('+MAX_GALLERY_ITEMS+' صور كحد أقصى). احذف صورة قديمة أولًا.';
 if(galleryChars()+dataUrl.length>MAX_GALLERY_CHARS)return 'مجموع حجم الصور بلغ الحد الأقصى للمزامنة. احذف صورة قديمة أولًا.';
 return '';
}
function compressImageFile(file){
 return new Promise((resolve,reject)=>{
  if(!file||!/^image\//.test(file.type||'')){reject(new Error('هذا الملف ليس صورة.'));return}
  const url=URL.createObjectURL(file);
  const img=new Image();
  if(window.createImageBitmap){
   createImageBitmap(file,{imageOrientation:'from-image'}).then(bmp=>{
    try{
     let w=bmp.width,h=bmp.height;const maxDim=1280;
     if(Math.max(w,h)>maxDim){const k=maxDim/Math.max(w,h);w=Math.round(w*k);h=Math.round(h*k)}
     let dataUrl='';
     for(let attempt=0;attempt<8;attempt++){
      const canvas=document.createElement('canvas');canvas.width=w;canvas.height=h;
      const ctx=canvas.getContext('2d');ctx.fillStyle='#ffffff';ctx.fillRect(0,0,w,h);ctx.drawImage(bmp,0,0,w,h);
      dataUrl=canvas.toDataURL('image/jpeg',Math.max(0.45,0.82-attempt*0.07));
      if(dataUrl.length<=MAX_IMAGE_CHARS)break;
      w=Math.max(320,Math.round(w*0.8));h=Math.max(240,Math.round(h*0.8));
     }
     URL.revokeObjectURL(url);
     if(dataUrl.length>MAX_IMAGE_CHARS)reject(new Error('الصورة كبيرة حتى بعد الضغط. اختر صورة أصغر.'));
     else resolve(dataUrl);
    }catch(e){URL.revokeObjectURL(url);reject(e)}
   }).catch(()=>{img.src=url});
   return;
  }
  img.onload=()=>{
   try{
    let w=img.naturalWidth||img.width,h=img.naturalHeight||img.height;
    if(!w||!h)throw new Error('تعذّرت قراءة الصورة.');
    const maxDim=1280;
    if(Math.max(w,h)>maxDim){const k=maxDim/Math.max(w,h);w=Math.round(w*k);h=Math.round(h*k)}
    let dataUrl='';
    for(let attempt=0;attempt<8;attempt++){
     const canvas=document.createElement('canvas');canvas.width=w;canvas.height=h;
     const ctx=canvas.getContext('2d');
     ctx.fillStyle='#ffffff';ctx.fillRect(0,0,w,h);ctx.drawImage(img,0,0,w,h);
     dataUrl=canvas.toDataURL('image/jpeg',Math.max(0.45,0.82-attempt*0.07));
     if(dataUrl.length<=MAX_IMAGE_CHARS)break;
     w=Math.max(320,Math.round(w*0.8));h=Math.max(240,Math.round(h*0.8));
    }
    URL.revokeObjectURL(url);
    if(dataUrl.length>MAX_IMAGE_CHARS)reject(new Error('الصورة كبيرة حتى بعد الضغط. اختر صورة أصغر.'));
    else resolve(dataUrl);
   }catch(e){URL.revokeObjectURL(url);reject(e)}
  };
  img.onerror=()=>{URL.revokeObjectURL(url);reject(new Error('تعذّرت قراءة الصورة. جرّب صورة أخرى.'))};
  img.src=url;
 });
}
function galleryHTML(){
 const list=(db.gallery||[]).slice().sort((a,b)=>new Date(b.at||0)-new Date(a.at||0));
 return `<h2>صور وجداول</h2>
 <p class="note">صور وجداول تخص الخدمة، يراها الكل داخل التطبيق.</p>
 ${isPastor()?`<div class="card"><h3>إضافة صورة أو جدول</h3>
 <label>عنوان الصورة<input id="galleryTitle" maxlength="80" placeholder="مثال: جدول خدمة آحاد كانون الثاني"></label>
 <label>الصورة من الجهاز<input id="galleryFile" type="file" accept="image/*"></label>
 <div id="galleryChosen">${pendingGalleryFile?`<p class="note">الصورة المختارة: ${esc(pendingGalleryFile.name)} ✓ جاهزة للرفع.</p>${pendingGalleryPreview?`<img src="${pendingGalleryPreview}" alt="معاينة الصورة المختارة" style="max-width:100%;max-height:220px;border-radius:12px;display:block;margin:6px 0">`:''}<button class="small" id="clearGalleryFileBtn" type="button">إلغاء اختيار الصورة</button>`:''}</div>
 <p class="note">تُضغط الصورة تلقائيًا قبل الحفظ. الحد الأقصى ${MAX_GALLERY_ITEMS} صورة في المعرض، حتى لا تثقل المزامنة.</p>
 <p class="err" id="galleryErr" role="alert"></p>
 <button class="primary" id="addGalleryBtn">رفع الصورة</button></div>`:''}
 ${list.length?`<div class="galleryGrid">${list.map(g=>`<div class="card galleryItem">
  <img src="${esc(g.dataUrl)}" alt="${esc(g.title)}" loading="lazy">
  <b>${esc(g.title)}</b><div class="sub">${fmtDate(g.at)}</div>
  ${isPastor()?`<label>تعديل العنوان<input id="galleryTitle-${esc(g.id)}" maxlength="80" value="${esc(g.title)}"></label>
  <div class="row"><button class="small" data-save-gallery="${esc(g.id)}">حفظ العنوان</button>
  <button class="danger small" data-del-gallery="${esc(g.id)}">حذف الصورة</button></div>`:''}
 </div>`).join('')}</div>`:'<p class="empty">لا صور بعد.</p>'}`;
}
function notificationsHTML(){
 const list=myNotifications().slice().reverse();const m=me();
 return `<h2>الإشعارات</h2>
 ${pastorKeyWarningHTML()}
 ${isPastor()?`<div class="card"><h3>إرسال إشعار</h3>
 <div class="targetField"><span class="targetLabel">إلى</span>${notifTargetOptions('nTarget',servicesList()[0])}</div>
 <p class="note">هنا الإرسال للخدمات فقط. للإرسال لعضو محدد، من قسم الأعضاء اضغط «إرسال إشعار» بجانب اسمه، وردّه يظهر لك فقط.</p>
 <label>النص<textarea id="nText" rows="3" maxlength="500"></textarea></label>
 ${pushKeySetupHTML('notif',true)}
 <p class="err" id="notifErr" role="alert"></p><button class="primary" id="sendNotif">إرسال الإشعار</button>
 ${lastPushResult?`<p class="${lastPushResult.ok?'sub':'err'}">نتيجة آخر إرسال فوري (${fmtDate(lastPushResult.at)}): ${esc(lastPushResult.text)}</p>`:''}</div>`:''}
 ${list.length?list.map(n=>{
  const replies=(n.replies||[]).filter(r=>isPastor()||r.memberId===db.session.id||r.memberId==='pastor');
  const editing=isPastor()&&editNotifId===n.id;
  return `<div class="card"><div class="row"><span class="badge gold">${esc(notifTargetLabel(n))}</span><span class="sub">${fmtDate(n.at)}</span></div>
  ${editing?`<div class="targetField"><span class="targetLabel">إلى</span>${notifTargetOptions('editTarget-'+n.id,n.targetPersonId?'person:'+n.targetPersonId:n.target)}</div>
   <label>النص<textarea id="editText-${esc(n.id)}" rows="3" maxlength="500">${esc(n.text)}</textarea></label>
   <div class="row"><button class="primary" data-save-notif="${esc(n.id)}" style="width:auto">حفظ التعديل</button>
   <button class="small" data-cancel-notif="1">إلغاء</button></div>`
  :`<p>${esc(n.text)}</p>`}
  ${replies.length?`<div class="replies"><b class="sub">${isPastor()?'الردود ('+replies.length+')':'ردّي'}:</b>
   ${replies.map(r=>{
     const canEdit=isPastor()||r.memberId===db.session.id;
     const editingReply=canEdit&&editReplyId===r.id;
     return `<div class="reply"><b>${esc(r.name)}</b> <span class="sub">${fmtDate(r.at)}</span>
     ${editingReply?`<div class="replyBox"><input id="editReplyText-${esc(r.id)}" maxlength="300" value="${esc(r.text)}">
       <button class="small" data-save-reply="${esc(n.id)}:${esc(r.id)}">حفظ</button>
       <button class="small" data-cancel-reply="1">إلغاء</button></div>`
     :`<div>${esc(r.text)}</div>
       ${canEdit?`<span class="row"><button class="small" data-edit-reply="${esc(r.id)}">تعديل الرد</button>
       <button class="danger small" data-del-reply="${esc(n.id)}:${esc(r.id)}">حذف الرد</button></span>`:''}`}
     </div>`;
   }).join('')}</div>`:''}
  <div class="replyBox">
   <input id="reply-${esc(n.id)}" maxlength="300" placeholder="${isPastor()?'ردّ على الأعضاء…':'ردّ على الراعي…'}">
   <button class="small" data-reply="${esc(n.id)}">إرسال الرد</button>
  </div>
  ${isPastor()&&!editing?`<span class="row"><button class="small" data-edit-notif="${esc(n.id)}">تعديل الإشعار</button>
  <button class="danger small" data-del-notif="${esc(n.id)}" aria-label="حذف الإشعار">حذف</button></span>`:''}</div>`;
 }).join(''):'<p class="empty">لا إشعارات بعد.</p>'}`;
}
function roleBadge(x){return x.role==='pastor'?'<span class="badge gold">الصفة: راعٍ</span>':'<span class="badge">الصفة: عضو</span>'}
let pendingMemberInvite=null; // رسالة دعوة العضو برمزه، بالذاكرة فقط وتظهر مرة واحدة داخل التطبيق
function inviteText(x,pinOnce){
 const type=x.role==='pastor'?'دخول الراعي':'دخول العضو';
 const link=location.origin+appBasePath();
 return ['سلام ونعمة '+x.name+'،',
 'أدعوك إلى تطبيق «عند قدمي يسوع» الخاص بـ'+churchName()+'. التطبيق ينظّم خدمة الكنيسة ويعزّز التواصل بين الراعي وأعضاء فريق الخدمة: تتابع منه خدماتك ومناسباتك، وتردّ بتأكيد الحضور أو الاعتذار، وتصلك الإشعارات العامة وإشعارات خدمتك والإشعارات الخاصة بك، وتقدر تردّ على الراعي وتطّلع على صور وجداول الخدمة.','',
 'رابط التطبيق:',link,'',
 'نوع الدخول: '+type,
 'رقم التعريف: '+x.code,
 'الرمز الشخصي: '+pinOnce,
 x.services&&x.services.length?'خدماتك: '+x.services.join('، '):'','',
 'تعليمات فتح التطبيق وتثبيته:',
 '1. افتح الرابط من متصفح Chrome تحديدًا. إن فتح داخل واتساب أو تطبيق آخر، اضغط قائمة النقاط الثلاث واختر «فتح في Chrome» أو «فتح في المتصفح».',
 '2. اختر «'+type+'»، ثم أدخل رقم التعريف والرمز الشخصي أعلاه واضغط «'+type+'».',
 '3. لتثبيت التطبيق على الهاتف: من قائمة Chrome (النقاط الثلاث) اختر «تثبيت التطبيق» أو «إضافة إلى الشاشة الرئيسية»، ثم افتحه بعدها من أيقونته على الشاشة الرئيسية. على الكمبيوتر اضغط أيقونة التثبيت في شريط العنوان إن ظهرت.',
 '4. لتفعيل الإشعارات: بعد الدخول اضغط «تفعيل الإشعارات الفورية» ووافق على السماح بالإشعارات، حتى تصلك حتى والتطبيق مطفي. إن كانت محظورة، فعّلها من إعدادات الموقع أو التطبيق على جهازك، ثم ارجع واضغط «إعادة تفعيل الإشعارات الفورية».','',
 'الرمز الشخصي خاص بك وحدك، لا تشاركه مع أحد. إن نسيته اطلب من الراعي دعوة جديدة برمز جديد.'].filter(Boolean).join('\n');
}
async function copyInviteText(text,okMsg){
 try{
  if(navigator.clipboard&&navigator.clipboard.writeText)await navigator.clipboard.writeText(text);
  else{const ta=document.createElement('textarea');ta.value=text;ta.style.position='fixed';ta.style.opacity='0';document.body.appendChild(ta);ta.focus();ta.select();const ok=document.execCommand&&document.execCommand('copy');ta.remove();if(!ok)throw new Error('copy')}
  toast(okMsg);return true;
 }catch(e){toast('تعذّر النسخ التلقائي. حدّد نص الرسالة الظاهر وانسخه يدويًا الآن.','err');return false}
}
function showMemberInvite(x,pinOnce){pendingMemberInvite={memberId:x.id,name:x.name,text:inviteText(x,pinOnce)}}
function memberInviteHTML(){
 if(!pendingMemberInvite)return '';
 return `<div class="card gold-bg"><h3>رسالة دعوة ${esc(pendingMemberInvite.name)} — تظهر مرة واحدة فقط</h3>
 <p class="note">انسخ الرسالة أو شاركها الآن مع العضو؛ فيها رابط التطبيق ورقم تعريفه ورمزه الشخصي وشرح التطبيق وتعليمات فتحه من Chrome وتثبيته وتفعيل الإشعارات. لن تظهر مجددًا بعد إغلاقها.</p>
 <textarea id="pendingMemberInviteText" rows="16" readonly>${esc(pendingMemberInvite.text)}</textarea>
 <div class="row"><button class="primary" id="copyMemberInviteBtn">نسخ رسالة الدعوة</button><button id="shareMemberInviteBtn">مشاركة الرسالة</button><button class="danger small" id="closeMemberInviteBtn">أغلقها نهائيًا</button></div></div>`;
}
function bindMemberInvite(){
 const copy=document.getElementById('copyMemberInviteBtn');
 if(copy)copy.onclick=()=>{if(pendingMemberInvite)copyInviteText(pendingMemberInvite.text,'نُسخت رسالة الدعوة، الصقها وأرسلها إلى '+pendingMemberInvite.name+' الآن؛ لن تظهر مجددًا.')};
 const share=document.getElementById('shareMemberInviteBtn');
 if(share)share.onclick=async()=>{
  if(!pendingMemberInvite)return;
  if(navigator.share){try{await navigator.share({title:'دعوة إلى تطبيق عند قدمي يسوع',text:pendingMemberInvite.text});return}catch(e){if(e&&e.name==='AbortError')return}}
  copyInviteText(pendingMemberInvite.text,'نُسخت رسالة الدعوة، الصقها وأرسلها إلى '+pendingMemberInvite.name+' الآن؛ لن تظهر مجددًا.');
 };
 const close=document.getElementById('closeMemberInviteBtn');
 if(close)close.onclick=()=>{pendingMemberInvite=null;render();toast('أُغلقت رسالة الدعوة نهائيًا؛ رمز العضو لا يظهر بعد الآن.')};
}
function searchBoxHTML(){return `<label>بحث بالاسم<input id="searchInput" placeholder="اكتب اسم العضو…" autocomplete="off"></label>`}
let notifyMemberId=null;
function membersHTML(){
 return `<h2>الأعضاء (${db.members.length})</h2>${memberInviteHTML()}<p class="note"><span class="presence online"><span class="dot"></span>متصل الآن: ${onlineCount()}</span></p>
 ${db.pastor?`<div class="card"><div class="row"><b>${esc(db.pastor.name)}</b><span class="badge gold">الصفة: راعٍ</span></div><div class="sub">${presenceHTML(db.pastor)}</div><div class="sub">رقم التعريف: ${esc(db.pastor.code)}</div></div>`:''}
 ${db.members.length>5?searchBoxHTML():''}
 <button class="primary" id="addMember">إضافة شخص (راعٍ أو عضو)</button><p class="note">لدعوة عضو: أضفه أو اضغط «دعوة برمز جديد» بجانب اسمه، فتظهر هنا رسالة دعوة جاهزة مرة واحدة فيها رابط التطبيق ورقم تعريفه ورمزه وشرح التطبيق وتعليمات Chrome والتثبيت والإشعارات، لتنسخها أو تشاركها معه.</p>
 ${exportPdfButtonHTML()}
 ${db.members.map(x=>`<div class="card searchable" data-name="${esc(x.name)}"><div class="row"><b>${esc(x.name)}</b><span>${roleBadge(x)} <span class="badge ${x.joinedAt?'green':'gray'}">${x.joinedAt?'منضم':'لم ينضم بعد'}</span></span></div>
 <div class="sub">${presenceHTML(x)}</div>
 <div class="sub">رقم التعريف: ${esc(x.code)} · الرمز: •••• (مجزّأ، لا يُعرض أبدًا)</div>
 <div class="sub">الخدمات: ${x.services.length?x.services.map(esc).join('، '):'—'}</div>
 <div class="row"><button class="small" data-notify-member="${esc(x.id)}">إرسال إشعار</button><button class="small" data-invite="${esc(x.id)}">دعوة برمز جديد</button><button class="small" data-edit="${esc(x.id)}">تعديل</button><button class="danger small" data-del="${esc(x.id)}" aria-label="حذف ${esc(x.name)}">حذف</button></div>${notifyMemberId===x.id?`<div class="replyBox"><input id="notifyText-${esc(x.id)}" maxlength="500" placeholder="نص الإشعار إلى ${esc(x.name)}…"><button class="small primary" data-send-member-notif="${esc(x.id)}">إرسال</button><button class="small" data-cancel-member-notif="1">إلغاء</button></div><p class="note">إشعار خاص لا يراه إلا أنت و${esc(x.name)}، ويقدر يردّ عليه وردّه يظهر لك فقط.</p>`:' '}</div>`).join('')||'<p class="empty">لا أعضاء بعد.</p>'}`;
}
function memberFormHTML(id){
 const x=id?db.members.find(m=>m.id===id):null;
 if(id&&!x)return `${backBtn()}<p class="empty">هذا العضو لم يعد موجودًا.</p>`;
 const preset=stack[stack.length-1].presetService;
 return `${backBtn()}<h2>${x?'تعديل شخص':'إضافة شخص'}</h2>
 <label>الاسم<input id="mName" maxlength="60" value="${x?esc(x.name):''}"></label>
 <label>الصفة<select id="mRole">
  <option value="member" ${!x||x.role!=='pastor'?'selected':''}>عضو — يدخل من بوابة العضو</option>
  <option value="pastor" ${x&&x.role==='pastor'?'selected':''}>راعٍ — يدخل من بوابة الراعي وله صلاحيات الراعي كاملة</option>
 </select></label>
 <label>رقم التعريف<input id="mCode" inputmode="numeric" maxlength="20" value="${x?esc(x.code):''}"></label>
 <label>الرمز الشخصي<input id="mPin" type="password" maxlength="30" autocomplete="new-password" placeholder="${x?'اتركه فارغًا للإبقاء على رمزه الحالي، أو اكتب رمزًا جديدًا يظهر مرة واحدة في الدعوة':'رمز جديد يظهر مرة واحدة في رسالة الدعوة'}"></label>
 <h3>الخدمات</h3>
 ${servicesList().map(s=>`<label class="check"><input type="checkbox" class="mSvc" value="${esc(s)}" ${(x&&x.services.includes(s))||s===preset?'checked':''}> ${esc(s)}</label>`).join('')}
 <p class="err" id="formErr" role="alert"></p><button class="primary" id="saveMember">حفظ</button>`;
}
function joinedHTML(){
 const joined=db.members.filter(x=>x.joinedAt),notYet=db.members.filter(x=>!x.joinedAt);
 const today=new Date();const todayStr=today.getFullYear()+'-'+String(today.getMonth()+1).padStart(2,'0')+'-'+String(today.getDate()).padStart(2,'0');
 const card=x=>{
  const duties=dutyResponsesOf(x.id).filter(d=>d.date>=todayStr);
  return `<div class="card searchable" data-name="${esc(x.name)}"><div class="row"><b>${esc(x.name)}</b><span>${roleBadge(x)} <span class="badge ${x.joinedAt?'green':'gray'}">${x.joinedAt?'منضم':'لم ينضم بعد'}</span></span></div>
  <div class="sub">${presenceHTML(x)}</div>
  <div class="sub">رقم التعريف: ${esc(x.code)}</div>
  <div class="sub">أول دخول: ${fmtDate(x.joinedAt)} · آخر دخول: ${fmtDate(x.lastLogin)}</div>
  <div class="sub">الخدمات: ${x.services.length?x.services.map(esc).join('، '):'—'}</div>
  ${duties.length?`<div class="sub"><b>مناسباته القادمة وردوده:</b>${duties.map(d=>`<div class="row"><span>${dateLabel(d.date)} — ${esc(d.role)}</span>${respBadge(d.resp)}</div>`).join('')}</div>`:''}
  </div>`;
 };
 return `<h2>المنضمون</h2>
 <div class="stats"><div class="card stat"><b>${db.members.length}</b><span>مسجّل</span></div>
 <div class="card stat"><b>${joined.length}</b><span>انضم ودخل</span></div>
 <div class="card stat"><b>${notYet.length}</b><span>لم ينضم بعد</span></div>
 <div class="card stat"><b>${onlineCount()}</b><span>متصل الآن</span></div></div>
 ${db.members.length>5?searchBoxHTML():''}
 <h3>انضموا فعليًا (${joined.length})</h3>${joined.map(card).join('')||'<p class="empty">لا أحد بعد.</p>'}
 <h3>مسجّلون ولم ينضموا بعد (${notYet.length})</h3>${notYet.map(card).join('')||'<p class="empty">الكل انضم.</p>'}`;
}
/* ---------- تصدير الخدمات والخدام PDF للراعي ---------- */
function exportPdfButtonHTML(){
 return `<button class="primary" data-export-pdf>تصدير الخدمات والخدام PDF</button>
 <p class="note">يفتح نافذة الطباعة؛ اختر «حفظ بصيغة PDF». التقرير لا يتضمن أرقام التعريف أو الرموز الشخصية.</p>`;
}
function exportPeople(){
 const people=[];
 if(db.pastor)people.push(Object.assign({},db.pastor,{role:'pastor',services:[],isMainPastor:true}));
 return people.concat(db.members.map(x=>Object.assign({},x,{isMainPastor:false})));
}
function exportRoleLabel(x){return x.isMainPastor?'راعٍ رئيسي':x.role==='pastor'?'راعٍ':'عضو'}
function exportJoinedLabel(x){return x.isMainPastor||x.joinedAt?'منضم':'لم ينضم بعد'}
function servicesPdfReportHTML(){
 const people=exportPeople();
 const joined=people.filter(x=>x.isMainPastor||x.joinedAt);
 const notYet=people.filter(x=>!x.isMainPastor&&!x.joinedAt);
 const sortedPeople=people.slice().sort((a,b)=>{
  if(a.isMainPastor!==b.isMainPastor)return a.isMainPastor?-1:1;
  return String(a.name||'').localeCompare(String(b.name||''),'ar');
 });
 let exportedAt='';
 try{exportedAt=new Date().toLocaleString('ar-SY',{dateStyle:'full',timeStyle:'short'})}
 catch(e){exportedAt=fmtDate(nowISO())}
 const serviceRows=db.services.map(svc=>{
  const servants=db.members.filter(x=>x.services.includes(svc.name))
   .slice().sort((a,b)=>String(a.name||'').localeCompare(String(b.name||''),'ar'));
  const names=servants.length?servants.map(x=>{
   const notes=[];
   if(x.role==='pastor')notes.push('راعٍ');
   if(!x.joinedAt)notes.push('لم ينضم بعد');
   return esc(x.name)+(notes.length?' <span class="printMuted">('+notes.join('، ')+')</span>':'');
  }).join('، '):'<span class="printMuted">فارغة حاليًا</span>';
  return `<tr><td><b>${esc(svc.name)}</b></td><td class="printCount">${servants.length}</td><td>${names}</td></tr>`;
 }).join('');
 const peopleRows=sortedPeople.map(x=>`<tr>
  <td><b>${esc(x.name)}</b></td>
  <td>${exportRoleLabel(x)}</td>
  <td>${x.services&&x.services.length?x.services.map(esc).join('، '):'—'}</td>
  <td>${exportJoinedLabel(x)}</td>
 </tr>`).join('');
 return `<div class="printHeader">
   <img class="printLogo" src="icons/icon-512.png" alt="شعار الكنيسة">
   <div><div class="printAppName">عند قدمي يسوع</div>
   <div class="printChurch">${esc(churchName())}</div>
   <h1>الخدمات والخدام</h1>
   <div class="printMeta">تاريخ التصدير: ${esc(exportedAt)} · ${versionStamp()}</div></div>
  </div>
  <div class="printSummary">
   <div><b>${db.services.length}</b><span>خدمة</span></div>
   <div><b>${people.length}</b><span>خادمًا مسجّلًا</span></div>
   <div><b>${joined.length}</b><span>منضمًا</span></div>
   <div><b>${notYet.length}</b><span>لم ينضم بعد</span></div>
  </div>
  <h2>الخدمات وخدامها</h2>
  ${db.services.length?`<table class="printTable"><thead><tr><th>الخدمة</th><th>عدد الخدام</th><th>الخدام</th></tr></thead><tbody>${serviceRows}</tbody></table>`:'<p class="printEmpty">لا خدمات مسجّلة بعد.</p>'}
  <h2>الخدام وخدماتهم</h2>
  ${people.length?`<table class="printTable"><thead><tr><th>الاسم</th><th>الصفة</th><th>الخدمات</th><th>حالة الانضمام</th></tr></thead><tbody>${peopleRows}</tbody></table>`:'<p class="printEmpty">لا خدام مسجّلين بعد.</p>'}
  <p class="printFooter">تقرير داخلي لخدمة الكنيسة · ${versionStamp()}</p>`;
}
let printOriginalTitle=null;
let printCleanupTimer=null;
async function exportServicesPdf(){
 if(!isPastor()){toast('تصدير PDF متاح للراعي فقط.','err');return}
 const pulled=await syncFromRemote();
 if(!isPastor()){toast('تصدير PDF متاح للراعي فقط.','err');render();return}
 let report=document.getElementById('printReport');
 if(!report){
  report=document.createElement('section');
  report.id='printReport';
  report.setAttribute('aria-hidden','true');
  document.body.appendChild(report);
 }
 report.innerHTML=servicesPdfReportHTML();
 if(printOriginalTitle===null)printOriginalTitle=document.title;
 document.title='الخدمات والخدام - '+churchName();
 document.body.classList.add('printingReport');
 const cleanup=()=>{
  document.body.classList.remove('printingReport');
  if(printOriginalTitle!==null)document.title=printOriginalTitle;
  printOriginalTitle=null;
  if(printCleanupTimer){clearTimeout(printCleanupTimer);printCleanupTimer=null}
  window.removeEventListener('afterprint',cleanup);
 };
 window.addEventListener('afterprint',cleanup);
 const logo=report.querySelector('.printLogo');
 if(logo&&!logo.complete){
  await Promise.race([
   new Promise(resolve=>{logo.onload=resolve;logo.onerror=resolve}),
   new Promise(resolve=>setTimeout(resolve,1200))
  ]);
 }
 toast(pulled.ok
  ?'اختر «حفظ بصيغة PDF» في نافذة الطباعة.'
  :'لا اتصال الآن؛ سيُصدَّر أحدث ما هو محفوظ على هذا الجهاز. اختر «حفظ بصيغة PDF».',
  pulled.ok?'ok':'warn');
 if(printCleanupTimer)clearTimeout(printCleanupTimer);
 printCleanupTimer=setTimeout(cleanup,120000);
 setTimeout(()=>{
  try{window.print()}
  catch(e){cleanup();toast('تعذّر فتح الطباعة على هذا الجهاز. جرّب من متصفح Chrome.','err')}
 },80);
}
function settingsHTML(){
 const m=me();
 const standalone=window.matchMedia&&window.matchMedia('(display-mode: standalone)').matches;
 return `<h2>الإعدادات</h2><div class="card"><b>${esc(m.name)}</b><div class="sub">الصفة: ${isPastor()?'راعٍ':'عضو'} · رقم التعريف: ${esc(m.code)}</div>
 ${!isPastor()?`<div class="sub">خدماتي: ${m.services.length?m.services.map(esc).join('، '):'—'}</div>`:''}
 <div class="sub">${presenceHTML(m)}</div></div>
 ${appearanceSettingsHTML()}
 ${pushSettingsHTML()}
 ${backupCardHTML()}
 ${isPastor()?`<div class="card"><h3>إعدادات التطبيق (للراعي)</h3>
 <label>اسم الكنيسة<input id="churchNameInput" maxlength="80" value="${esc(churchName())}"></label>
 <button class="primary" id="saveChurchNameBtn">حفظ اسم الكنيسة</button>
 <h3>تصدير المعلومات</h3>
 ${exportPdfButtonHTML()}</div>`:''}
 <div class="card"><h3>تغيير الرمز الشخصي</h3>
 <label>الرمز الحالي<input id="curPin" type="password" maxlength="30" autocomplete="current-password"></label>
 <label>الرمز الجديد<input id="newPin" type="password" maxlength="30" autocomplete="new-password"></label>
 <p class="err" id="pinErr" role="alert"></p>
 <button class="primary" id="changePinBtn">تغيير الرمز</button></div>
 ${standalone?'<p class="note">التطبيق مثبّت على هذا الجهاز.</p>':`<button class="primary" id="installBtn">تثبيت التطبيق على الشاشة الرئيسية</button><p class="note" id="installNote"></p>`}
 <p class="note">جلستك تبقى مسجلة على هذا الجهاز عند إعادة فتح التطبيق، ولا تنتهي إلا بهذا الزر.</p><button class="danger" id="logoutBtn">تسجيل خروج</button>`;
}
async function renameService(svc,newName,btn){
 newName=(newName||'').trim();
 if(!newName){toast('اكتب اسم الخدمة أولًا.','err');return false}
 await syncFromRemote();
 const curSvc=db.services.find(x=>x.id===svc.id);
 if(!curSvc){toast('هذه الخدمة لم تعد موجودة.','warn');render();return false}
 if(db.services.some(x=>x.id!==svc.id&&x.name===newName)){toast('يوجد خدمة بهذا الاسم من قبل.','err');render(true);return false}
 const oldName=curSvc.name;
 if(oldName===newName){toast('الاسم كما هو، لا تغيير.');return true}
 curSvc.name=newName;curSvc._u=nowISO();
 if(!db.settings.roleServices)db.settings.roleServices={};
 ROLES.forEach(role=>{if(roleServiceName(role)===oldName)db.settings.roleServices[role]=newName});
 db.settings._u=nowISO();
 db.members.forEach(m=>{if(m.services.includes(oldName)){m.services=m.services.map(s=>s===oldName?newName:s);m._u=nowISO()}});
 db.notifications.forEach(n=>{if(n.target===oldName){n.target=newName;n._u=nowISO()}});
 await saveAndReport(btn,'تم تعديل اسم الخدمة إلى «'+newName+'».');
 return true;
}
async function deleteService(svc,btn){
 await syncFromRemote();
 const curSvc=db.services.find(x=>x.id===svc.id);
 if(!curSvc){toast('هذه الخدمة لم تعد موجودة.','warn');render();return false}
 if(!confirm('حذف خدمة «'+curSvc.name+'»؟ سيُزال أعضاؤها منها، وتبقى الإشعارات القديمة محفوظة.'))return false;
 db.services=db.services.filter(x=>x.id!==svc.id);
 db.deletedServices.push({id:svc.id,at:nowISO()});
 db.members.forEach(m=>{if(m.services.includes(curSvc.name)){m.services=m.services.filter(s=>s!==curSvc.name);m._u=nowISO()}});
 await saveAndReport(btn,'تم حذف الخدمة.');
 return true;
}
function bind(cur){
 document.querySelectorAll('[data-sync-retry]').forEach(el=>el.onclick=()=>guard('syncRetry',el,async()=>{await syncFromRemote();render(true)}));
 const exportBackup=document.getElementById('exportBackupBtn');
 if(exportBackup)exportBackup.onclick=()=>guard('exportBackup',exportBackup,async()=>{
  const pass=document.getElementById('backupPass').value;
  const pass2=document.getElementById('backupPass2').value;
  const berr=document.getElementById('backupErr');
  const fail=msg=>{if(berr)berr.textContent=msg;toast(msg,'err')};
  if(!isPastor()){fail('النسخة الاحتياطية للراعي فقط.');return}
  if(pass.length<8){fail('كلمة سر النسخة قصيرة، اختر 8 خانات على الأقل.');return}
  if(pass!==pass2){fail('كلمتا السر غير متطابقتين.');return}
  const pulled=await syncFromRemote();
  try{
   const fileObj=await encryptBackup(pass);
   const blob=new Blob([JSON.stringify(fileObj,null,2)],{type:'application/json'});
   const a=document.createElement('a');
   const stamp=new Date().toISOString().slice(0,16).replace(/[-:T]/g,'');
   a.href=URL.createObjectURL(blob);
   a.download='at-jesus-feet-backup-'+stamp+'.json';
   document.body.appendChild(a);a.click();a.remove();
   setTimeout(()=>URL.revokeObjectURL(a.href),4000);
   toast(pulled.ok?'نُزّلت النسخة الاحتياطية المشفّرة. احفظ الملف وكلمة سره بعيدًا.':'نُزّلت نسخة من بيانات هذا الجهاز (المزامنة متعذرة الآن). احفظ الملف وكلمة سره بعيدًا.',pulled.ok?'ok':'warn');
  }catch(e){fail('تعذّر إنشاء النسخة: '+((e&&e.message)||e))}
  render(true);
 });
 const prepareRestore=document.getElementById('prepareRestoreBtn');
 if(prepareRestore)prepareRestore.onclick=()=>guard('prepareRestore',prepareRestore,async()=>{
  const fileEl=document.getElementById('restoreFile');
  const file=fileEl&&fileEl.files&&fileEl.files[0];
  const pass=document.getElementById('restorePass').value;
  const rerr=document.getElementById('restoreErr');
  const fail=msg=>{if(rerr)rerr.textContent=msg;toast(msg,'err')};
  if(!isPastor()){fail('الاستعادة للراعي فقط.');return}
  if(!file){fail('اختر ملف النسخة الاحتياطية أولًا.');return}
  if(!pass){fail('أدخل كلمة سر النسخة.');return}
  try{
   const fileObj=JSON.parse(await file.text());
   pendingRestore=await decryptBackup(fileObj,pass); // كلمة خاطئة/ملف تالف: رفض بلا أي تغيير
   toast('فُكّ تشفير النسخة. راجع ملخصها ثم أكّد الاستعادة صراحة.');
  }catch(e){pendingRestore=null;fail((e&&e.message)||'تعذّرت قراءة النسخة. لم يتغيّر أي شيء.')}
  render(true);
 });
 const confirmRestoreBtn=document.getElementById('confirmRestoreBtn');
 if(confirmRestoreBtn)confirmRestoreBtn.onclick=()=>guard('confirmRestore',confirmRestoreBtn,async()=>{
  if(!isPastor()||!pendingRestore)return;
  const res=await confirmRestore();
  stack=[{screen:'home'}];viewMonth=null;render();
  toast(res.ok?'تمت الاستعادة كاملة عبر وسيط الحماية ✓':'استُعيدت البيانات على هذا الجهاز فقط، وتعذّر تأكيدها عبر الوسيط ('+(res.error||'خطأ')+'). ستظهر حالة المزامنة حتى تنجح.',res.ok?'ok':'warn');
 });
 const cancelRestore=document.getElementById('cancelRestoreBtn');
 if(cancelRestore)cancelRestore.onclick=()=>{pendingRestore=null;toast('أُلغيت الاستعادة بلا أي تغيير.');render(true)};
 document.querySelectorAll('[data-go-push-settings]').forEach(el=>el.onclick=()=>{
  goTab('settings');
  setTimeout(()=>{const k=document.getElementById('pushRestKey-settings');if(k){k.scrollIntoView({block:'center'});k.focus()}},60);
 });
 document.querySelectorAll('[data-appearance-mode]').forEach(el=>el.onclick=()=>setAppearance({mode:el.dataset.appearanceMode==='dark'?'dark':'light'}));
 document.querySelectorAll('[data-appearance-palette]').forEach(el=>el.onclick=()=>{
  if(APPEARANCE_PALETTES.some(p=>p.id===el.dataset.appearancePalette))setAppearance({palette:el.dataset.appearancePalette});
 });
 document.querySelectorAll('[data-export-pdf]').forEach(el=>el.onclick=()=>guard('exportPdf',el,exportServicesPdf,'جارٍ تجهيز PDF…'));
 const b=document.getElementById('backBtn');if(b)b.onclick=back;
 document.querySelectorAll('[data-service]').forEach(el=>el.onclick=()=>nav('service',{name:el.dataset.service}));
 const addSvcBtn=document.getElementById('addServiceBtn');
 if(addSvcBtn)addSvcBtn.onclick=()=>guard('addService',addSvcBtn,async()=>{
  const name=document.getElementById('newServiceName').value.trim();
  if(!name){toast('اكتب اسم الخدمة أولًا.','err');return}
  await syncFromRemote();
  if(servicesList().includes(name)){toast('يوجد خدمة بهذا الاسم من قبل.','err');render(true);return}
  db.services.push({id:uid(),name:name,_u:nowISO()});
  await saveAndReport(addSvcBtn,'تمت إضافة خدمة «'+name+'».');render();
 });
 document.querySelectorAll('[data-edit-service]').forEach(el=>el.onclick=()=>{
  const svc=db.services.find(x=>x.id===el.dataset.editService);
  if(svc)nav('service',{name:svc.name});
 });
 document.querySelectorAll('[data-del-service]').forEach(el=>el.onclick=()=>guard('delSvc'+el.dataset.delService,el,async()=>{
  const svc=db.services.find(x=>x.id===el.dataset.delService);
  if(svc&&await deleteService(svc,el))render();
 }));
 const saveSvc=document.getElementById('saveServiceBtn');
 if(saveSvc)saveSvc.onclick=()=>guard('saveService',saveSvc,async()=>{
  const svc=db.services.find(x=>x.name===cur.name);
  if(!svc){toast('هذه الخدمة لم تعد موجودة.','warn');back();return}
  const newName=document.getElementById('editServiceName').value;
  if(await renameService(svc,newName,saveSvc)){stack[stack.length-1]={screen:'service',name:newName.trim()};render()}
 });
 const delSvc=document.getElementById('delServiceBtn');
 if(delSvc)delSvc.onclick=()=>guard('delService',delSvc,async()=>{
  const svc=db.services.find(x=>x.name===cur.name);
  if(svc&&await deleteService(svc,delSvc))back();
 });
 const search=document.getElementById('searchInput');
 if(search){
  const applySearch=()=>{
   const q=search.value.trim();
   document.querySelectorAll('.searchable').forEach(card=>{card.style.display=(!q||card.dataset.name.includes(q))?'':'none'});
  };
  search.oninput=applySearch;applySearch();
 }
 bindMemberInvite();
 const add=document.getElementById('addMember');if(add)add.onclick=()=>nav('memberForm',{});
 const addSvc=document.getElementById('addToService');if(addSvc)addSvc.onclick=()=>nav('memberForm',{presetService:cur.name});
 document.querySelectorAll('[data-invite]').forEach(el=>el.onclick=()=>guard('invite'+el.dataset.invite,el,async()=>{
  const x=db.members.find(m=>m.id===el.dataset.invite);
  if(!x)return;
  if(!confirm('الرمز الحالي لـ«'+x.name+'» مجزّأ ولا يمكن عرضه. توليد رمز جديد له؟ سيتوقف رمزه القديم، ويظهر الجديد مرة واحدة في رسالة الدعوة.'))return;
  await syncFromRemote();
  const x2=db.members.find(m=>m.id===el.dataset.invite);
  if(!x2){toast('هذا الشخص لم يعد موجودًا.','err');render();return}
  const pinOnce=generatePin();
  await setPersonPin(x2,pinOnce);x2._u=nowISO();
  if(db.session&&db.session.id===x2.id)setCred(x2.code,pinOnce);
  const ok=await save();
  showMemberInvite(x2,pinOnce);
  if(!ok)toast('الرمز الجديد حُفظ على الجهاز وستتم مزامنته عند عودة الاتصال.','warn');
  render(true);
 }));
 document.querySelectorAll('[data-edit]').forEach(el=>el.onclick=()=>nav('memberForm',{id:el.dataset.edit}));
 document.querySelectorAll('[data-del]').forEach(el=>el.onclick=()=>guard('del'+el.dataset.del,el,async()=>{
  const target=db.members.find(x=>x.id===el.dataset.del);
  if(!target){render();return}
  if(db.session&&db.session.id===target.id){toast('لا تقدر حذف نفسك. اطلب من راعٍ آخر حذفك.','err');return}
  if(!confirm('حذف «'+target.name+'»؟ سيُحذف من الخدمات والمناسبات.'))return;
  await syncFromRemote();
  db.members=db.members.filter(x=>x.id!==el.dataset.del);
  db.deletedMembers.push({id:el.dataset.del,at:nowISO()});
  Object.values(db.schedule.months).flat().forEach(r=>{
   ROLES.forEach(role=>{if(r.assignments[role]===el.dataset.del){r.assignments[role]='';if(r.responses)delete r.responses[role];r._u=nowISO()}});
  });
  await saveAndReport(el,'تم حذف العضو.');render();
 }));
 const saveM=document.getElementById('saveMember');
 if(saveM)saveM.onclick=()=>guard('saveMember',saveM,async()=>{
  const name=document.getElementById('mName').value.trim(),code=document.getElementById('mCode').value.trim(),pin=document.getElementById('mPin').value.trim();
  const personRole=document.getElementById('mRole').value==='pastor'?'pastor':'member';
  const services=Array.from(document.querySelectorAll('.mSvc:checked')).map(c=>c.value);
  const err=document.getElementById('formErr');
  if(!name||!code||(!cur.id&&!pin)){err.textContent=cur.id?'املأ الاسم ورقم التعريف.':'املأ الاسم ورقم التعريف والرمز.';toast('املأ الحقول المطلوبة أولًا.','err');return}
  if(pin&&pin.length<4){err.textContent='رمز العضو قصير، اختر 4 خانات على الأقل.';toast('رمز العضو قصير، اختر 4 خانات على الأقل.','err');return}
  await syncFromRemote();
  const dup=db.members.find(x=>x.code===code&&x.id!==cur.id)||(db.pastor&&db.pastor.code===code);
  if(dup){render(true);const e2=document.getElementById('formErr');if(e2)e2.textContent='رقم التعريف مستعمل من قبل.';toast('رقم التعريف مستعمل من قبل.','err');return}
  let personId=cur.id||null;
  if(cur.id){
   const x=db.members.find(m=>m.id===cur.id);
   if(!x){toast('هذا الشخص لم يعد موجودًا.','err');back();return}
   if(db.session&&db.session.id===cur.id&&personRole!==x.role){
    render(true);const e3=document.getElementById('formErr');
    if(e3)e3.textContent='لا تقدر تغيير صفتك بنفسك. اطلب من راعٍ آخر تغييرها.';
    toast('لا تقدر تغيير صفتك بنفسك.','err');return;
   }
   Object.assign(x,{name:name,code:code,role:personRole,services:services,_u:nowISO()});
   if(pin)await setPersonPin(x,pin);
   if(db.session&&db.session.id===cur.id){const c=getCred();setCred(code,pin||(c?c.pin:''))}
  }else{
   const person={id:uid(),name:name,code:code,role:personRole,services:services,joinedAt:null,lastLogin:null,lastSeen:null,presenceAt:null,notifSeenAt:null,_u:nowISO()};
   await setPersonPin(person,pin);
   db.members.push(person);personId=person.id;
  }
  await saveAndReport(saveM,cur.id?'تم حفظ التعديل وصفة الشخص.':(personRole==='pastor'?'تمت إضافة الراعي بنجاح، يدخل من بوابة الراعي.':'تمت إضافة العضو بنجاح، يدخل من بوابة العضو.'));
  if(pin){const person=db.members.find(m=>m.id===personId);if(person)showMemberInvite(person,pin)} // الرمز الجديد يظهر مرة واحدة في بطاقة الدعوة فقط
  back();
 });
 const month=document.getElementById('monthInput');
 if(month)month.onchange=async()=>{
  if(!validMonth(month.value)){toast('اختر شهرًا صحيحًا.','err');render(true);return}
  viewMonth=month.value;monthRows(viewMonth);
  if(isPastor()){
   db.schedule.month=viewMonth;db.schedule._u=nowISO();
   await saveAndReport(null,'تم تغيير شهر المناسبات إلى '+monthLabel(viewMonth)+'.');
  }
  render();
 };
 document.querySelectorAll('select[data-row]').forEach(sel=>sel.onchange=()=>guard('duty'+sel.dataset.row+sel.dataset.role,null,async()=>{
  const monthKey=shownMonth();const rows=monthRows(monthKey);
  const row=rows[+sel.dataset.row];if(!row)return;
  const newId=sel.value;
  if(newId){
   const dupRole=ROLES.find(r=>r!==sel.dataset.role&&row.assignments[r]===newId);
   if(dupRole){
    toast(memberName(newId)+' معيّن أصلًا في '+dupRole+' في هذا الأحد، فلا يُكرَّر في خدمتين في اليوم نفسه.','err');
    render();return;
   }
  }
  await syncFromRemote();
  const row2=monthRows(monthKey)[+sel.dataset.row];
  row2.assignments[sel.dataset.role]=newId;
  if(row2.responses)delete row2.responses[sel.dataset.role];
  row2._u=nowISO();db.schedule._u=nowISO();
  await saveAndReport(null,newId?'تم حفظ تعيين المناسبة.':'تم إخلاء هذه المناسبة.');
  render(true);
 }));
 document.querySelectorAll('[data-duty]').forEach(el=>el.onclick=()=>guard('resp'+el.dataset.row+el.dataset.role,el,async()=>{
  const monthKey=shownMonth();
  const reasonEl=document.getElementById('reason-'+el.dataset.row+'-'+el.dataset.role);
  const reason=el.dataset.duty==='apologized'?(reasonEl?reasonEl.value.trim():''):'';
  await syncFromRemote();
  const row=monthRows(monthKey)[+el.dataset.row];
  if(!row||row.assignments[el.dataset.role]!==db.session.id){
   toast('هذه المناسبة لم تعد معيّنة لك.','warn');render();return;
  }
  if(!row.responses)row.responses={};
  const dutyAt=nowISO();
  row.responses[el.dataset.role]={memberId:db.session.id,status:el.dataset.duty,reason:reason,at:dutyAt};
  row._u=dutyAt;
  const dutyMember=me();
  const dutyReq=queuePastorPushRequest('duty-response',{sourceId:monthKey+'-'+row.date+'-'+el.dataset.role+'-'+db.session.id+'-'+dutyAt,
   fromMemberId:db.session.id,fromName:dutyMember?dutyMember.name:'',
   text:'ردّ '+(dutyMember?dutyMember.name:'عضو')+' على مناسبة '+dateLabel(row.date)+' ('+el.dataset.role+'): '+(el.dataset.duty==='confirmed'?'تأكيد الحضور ✓':'اعتذار'+(reason?' — '+reason:''))});
  await saveAndReport(el,el.dataset.duty==='confirmed'?'تم تأكيد حضورك، وصل الرد إلى الراعي.':'تم إرسال اعتذارك إلى الراعي.');
  const dutyRelay=await notifyPastorOfMemberAction(dutyReq);
  if(!dutyRelay.ok)toast('حُفظ ردّك، وإشعار الراعي الفوري بانتظار الوسيط أو مزامنة جهاز الراعي.','warn');
  render(true);
 }));
 document.querySelectorAll('[data-notify-member]').forEach(el=>el.onclick=()=>{notifyMemberId=el.dataset.notifyMember;render(true);const i=document.getElementById('notifyText-'+notifyMemberId);if(i)i.focus()});
 document.querySelectorAll('[data-cancel-member-notif]').forEach(el=>el.onclick=()=>{notifyMemberId=null;render(true)});
 document.querySelectorAll('[data-send-member-notif]').forEach(el=>el.onclick=()=>guard('sendMemberNotif'+el.dataset.sendMemberNotif,el,async()=>{
  const input=document.getElementById('notifyText-'+el.dataset.sendMemberNotif);
  const text=input?input.value.trim():'';
  if(!text){toast('اكتب نص الإشعار أولًا.','err');if(input)input.focus();return}
  await syncFromRemote();
  const person=db.members.find(x=>x.id===el.dataset.sendMemberNotif);
  if(!person){toast('هذا العضو لم يعد موجودًا.','err');notifyMemberId=null;render(true);return}
  const nowN=nowISO();const notifId=uid();
  db.notifications.push({id:notifId,target:'شخص محدد',targetPersonId:person.id,text:text,at:nowN,_u:nowN,replies:[]});
  const notifReq=queuePastorPushRequest('pastor-notification',{sourceId:notifId,notificationId:notifId,text:text});
  notifyMemberId=null;
  await saveAndReport(el,'تم إرسال الإشعار إلى '+person.name+' بنجاح.');
  let pushRes=await notifyPastorOfMemberAction(notifReq);
  if(pushRes.ok){recordPushResult(true,'نجح الإرسال الفوري للشخص المحدد عبر الوسيط الخادمي'+(pushRes.recipients!==null&&pushRes.recipients!==undefined?' (المستلمون: '+pushRes.recipients+')':'')+'.')}
  else if(pushRes.reason!=='network'){
   pushRes=await deliverPush(notifId,'person:'+person.id,text,person.code,'للشخص المحدد');
   if(pushRes.ok){const cur=(db.pushRequests||[]).find(x=>x.id===notifReq.id);if(cur){cur.status='sent';cur.sentAt=nowISO();cur._u=cur.sentAt;cur.lastError=null;persist();await save()}}
  }else{recordPushResult(false,'تعذّر تأكيد الإرسال الفوري للشخص المحدد عبر الوسيط: '+(pushRes.detail||pushRes.reason||'')+' حُفظ الإشعار وطلب الإشعار الفوري وسيُعاد تلقائيًا.')}
  toast(lastPushResult.text,pushRes.ok?'ok':'warn');
  render();
 }));
 const send=document.getElementById('sendNotif');
 if(send)send.onclick=()=>guard('sendNotif',send,async()=>{
  const text=document.getElementById('nText').value.trim();
  const target=notifTargetValue('nTarget');
  const nerr=document.getElementById('notifErr');
  if(!text){if(nerr)nerr.textContent='اكتب نص الإشعار أولًا.';toast('اكتب نص الإشعار أولًا.','err');return}
  await syncFromRemote();
  let targetPersonId=null,personCode=null;
  if(target.startsWith('person:')){
   targetPersonId=target.slice(7);
   const person=db.members.find(x=>x.id===targetPersonId);
   if(!person){toast('هذا الشخص لم يعد موجودًا.','err');render(true);return}
   personCode=person.code;
  }
  const nowN=nowISO();
  const notifId=uid();
  db.notifications.push({id:notifId,target:targetPersonId?'شخص محدد':target,targetPersonId:targetPersonId,text:text,at:nowN,_u:nowN,replies:[]});
  await saveAndReport(send,targetPersonId?'تم إرسال الإشعار الخاص بنجاح.':'تم إرسال الإشعار بنجاح.');
  const destLabel=targetPersonId?'للشخص المحدد':target==='الكل'?'للكل':'لخدمة «'+target+'»';
  const pushRes=await deliverPush(notifId,target,text,personCode,destLabel);
  toast(lastPushResult.text,pushRes.ok?'ok':'warn');
  render();
 });
 document.querySelectorAll('[data-reply]').forEach(el=>el.onclick=()=>guard('reply'+el.dataset.reply,el,async()=>{
  const input=document.getElementById('reply-'+el.dataset.reply);
  const text=input?input.value.trim():'';
  if(!text){toast('اكتب الرد أولًا.','err');if(input)input.focus();return}
  await syncFromRemote();
  const n=db.notifications.find(x=>x.id===el.dataset.reply);
  if(!n){toast('هذا الإشعار لم يعد موجودًا.','warn');render();return}
  const m=me();
  if(!n.replies)n.replies=[];
  const nowR=nowISO();const replyId=uid();
  n.replies.push({id:replyId,memberId:isPastor()?'pastor':db.session.id,name:isPastor()?m.name+' (الراعي)':m.name,text:text,at:nowR,_u:nowR});
  const pastorReq=isPastor()?null:queuePastorPushRequest('member-reply',{sourceId:replyId,notificationId:n.id,
   fromMemberId:db.session.id,fromName:m.name,text:'ردّ '+m.name+': '+text});
  await saveAndReport(el,'تم إرسال الرد بنجاح.');
  if(pastorReq){
   const relay=await notifyPastorOfMemberAction(pastorReq);
   toast(relay.ok?'وصل ردّك، وأُرسل إشعار فوري إلى الراعي ✓':'حُفظ ردّك، وإشعار الراعي الفوري بانتظار الوسيط أو مزامنة جهاز الراعي.',relay.ok?'ok':'warn');
  }
  if(isPastor()){
   const pp=n.targetPersonId?db.members.find(x=>x.id===n.targetPersonId):null;
   const rTarget=n.targetPersonId?'person:'+n.targetPersonId:n.target;
   const rDest=n.targetPersonId?'للشخص المحدد':n.target==='الكل'?'للكل':'لخدمة «'+n.target+'»';
   await deliverPush('reply-'+nowR,rTarget,'ردّ الراعي: '+text,pp?pp.code:null,rDest);
   toast(lastPushResult.text,lastPushResult.ok?'ok':'warn');
  }
  render(true);
 }));
 document.querySelectorAll('[data-reply]').forEach(el=>{
  const input=document.getElementById('reply-'+el.dataset.reply);
  if(input)input.addEventListener('keydown',e=>{if(e.key==='Enter'){e.preventDefault();el.click()}});
 });
 document.querySelectorAll('[data-del-notif]').forEach(el=>el.onclick=()=>guard('delNotif'+el.dataset.delNotif,el,async()=>{
  if(!confirm('حذف هذا الإشعار وردوده؟'))return;
  await syncFromRemote();
  db.notifications=db.notifications.filter(n=>n.id!==el.dataset.delNotif);
  db.deletedNotifs.push({id:el.dataset.delNotif,at:nowISO()});removePendingPush(el.dataset.delNotif);
  if(editNotifId===el.dataset.delNotif)editNotifId=null;
  await saveAndReport(el,'تم حذف الإشعار.');render();
 }));
 document.querySelectorAll('[data-edit-notif]').forEach(el=>el.onclick=()=>{editNotifId=el.dataset.editNotif;render(true)});
 document.querySelectorAll('[data-cancel-notif]').forEach(el=>el.onclick=()=>{editNotifId=null;render(true)});
 document.querySelectorAll('[data-save-notif]').forEach(el=>el.onclick=()=>guard('saveNotif'+el.dataset.saveNotif,el,async()=>{
  const id=el.dataset.saveNotif;
  const text=document.getElementById('editText-'+id).value.trim();
  const target=notifTargetValue('editTarget-'+id);
  if(!text){toast('اكتب نص الإشعار أولًا.','err');return}
  await syncFromRemote();
  const n=db.notifications.find(x=>x.id===id);
  if(!n){toast('هذا الإشعار لم يعد موجودًا.','warn');editNotifId=null;render();return}
  n.text=text;
  if(target.startsWith('person:')){n.targetPersonId=target.slice(7);n.target='شخص محدد'}
  else{n.targetPersonId=null;n.target=target}
  n._u=nowISO();editNotifId=null;
  const pend=getPendingPush().find(x=>x.id===id);
  if(pend){const pp=n.targetPersonId?db.members.find(x=>x.id===n.targetPersonId):null;queuePendingPush({id:id,target:n.targetPersonId?'person:'+n.targetPersonId:n.target,text:n.text,personCode:pp?pp.code:null,destLabel:n.targetPersonId?'للشخص المحدد':n.target==='الكل'?'للكل':'لخدمة «'+n.target+'»'})}
  await saveAndReport(el,'تم تعديل الإشعار.');render(true);
 }));
 document.querySelectorAll('[data-edit-reply]').forEach(el=>el.onclick=()=>{editReplyId=el.dataset.editReply;render(true)});
 document.querySelectorAll('[data-cancel-reply]').forEach(el=>el.onclick=()=>{editReplyId=null;render(true)});
 document.querySelectorAll('[data-save-reply]').forEach(el=>el.onclick=()=>guard('saveReply'+el.dataset.saveReply,el,async()=>{
  const[nid,rid]=el.dataset.saveReply.split(':');
  const text=document.getElementById('editReplyText-'+rid).value.trim();
  if(!text){toast('اكتب نص الرد أولًا.','err');return}
  await syncFromRemote();
  const n=db.notifications.find(x=>x.id===nid);
  const r=n&&(n.replies||[]).find(x=>x.id===rid);
  if(!r){toast('هذا الرد لم يعد موجودًا.','warn');editReplyId=null;render();return}
  if(!isPastor()&&r.memberId!==db.session.id){toast('لا تقدر تعديل رد غيرك.','err');return}
  r.text=text;r._u=nowISO();editReplyId=null;
  await saveAndReport(el,'تم تعديل الرد.');render(true);
 }));
 document.querySelectorAll('[data-del-reply]').forEach(el=>el.onclick=()=>guard('delReply'+el.dataset.delReply,el,async()=>{
  const[nid,rid]=el.dataset.delReply.split(':');
  if(!confirm('حذف هذا الرد؟'))return;
  await syncFromRemote();
  const n=db.notifications.find(x=>x.id===nid);
  const r=n&&(n.replies||[]).find(x=>x.id===rid);
  if(!r){toast('هذا الرد لم يعد موجودًا.','warn');render();return}
  if(!isPastor()&&r.memberId!==db.session.id){toast('لا تقدر حذف رد غيرك.','err');return}
  n.replies=n.replies.filter(x=>x.id!==rid);
  db.deletedReplies.push({id:rid,at:nowISO()});
  db.pushRequests=(db.pushRequests||[]).filter(x=>x.sourceId!==rid);
  if(!Array.isArray(db.deletedPushRequests))db.deletedPushRequests=[];
  db.deletedPushRequests.push({id:'member-reply-'+rid,at:nowISO()});
  if(editReplyId===rid)editReplyId=null;
  await saveAndReport(el,'تم حذف الرد.');render(true);
 }));

 const galleryFileEl=document.getElementById('galleryFile');
 if(galleryFileEl){
  const onGalleryFile=()=>{
   const f=galleryFileEl.files&&galleryFileEl.files[0];
   if(!f)return;
   pendingGalleryFile=f;
   if(pendingGalleryPreview)URL.revokeObjectURL(pendingGalleryPreview);
   try{pendingGalleryPreview=URL.createObjectURL(f)}catch(e){pendingGalleryPreview=''}
   const chosen=document.getElementById('galleryChosen');
   if(chosen)chosen.innerHTML='<p class="note">الصورة المختارة: '+esc(f.name)+' ✓ جاهزة للرفع.</p>'+(pendingGalleryPreview?'<img src="'+pendingGalleryPreview+'" alt="معاينة الصورة المختارة" style="max-width:100%;max-height:220px;border-radius:12px;display:block;margin:6px 0">':'')+'<button class="small" id="clearGalleryFileBtn" type="button">إلغاء اختيار الصورة</button>';
   const clr=document.getElementById('clearGalleryFileBtn');
   if(clr)clr.onclick=()=>{pendingGalleryFile=null;if(pendingGalleryPreview)URL.revokeObjectURL(pendingGalleryPreview);pendingGalleryPreview='';render(true)};
  };
  galleryFileEl.addEventListener('change',onGalleryFile);
  galleryFileEl.addEventListener('input',onGalleryFile);
 }
 const clearGalleryFile=document.getElementById('clearGalleryFileBtn');
 if(clearGalleryFile)clearGalleryFile.onclick=()=>{pendingGalleryFile=null;if(pendingGalleryPreview)URL.revokeObjectURL(pendingGalleryPreview);pendingGalleryPreview='';render(true)};
 const addGallery=document.getElementById('addGalleryBtn');
 if(addGallery)addGallery.onclick=()=>guard('addGallery',addGallery,async()=>{
  if(!isPastor()){toast('الرفع للراعي فقط.','err');return}
  const title=document.getElementById('galleryTitle').value.trim();
  const fileEl=document.getElementById('galleryFile');
  const file=pendingGalleryFile||(fileEl&&fileEl.files&&fileEl.files[0]);
  const gerr=document.getElementById('galleryErr');
  const fail=msg=>{if(gerr)gerr.textContent=msg;toast(msg,'err')};
  if(!title){fail('اكتب عنوان الصورة أولًا.');return}
  if(!file){fail('اختر صورة من الجهاز أولًا.');return}
  toast('جارٍ ضغط الصورة ورفعها…');
  let dataUrl;
  try{dataUrl=await compressImageFile(file)}catch(e){fail(e.message||'تعذّرت قراءة الصورة.');return}
  await syncFromRemote();
  const problem=validateGalleryAdd(title,dataUrl);
  if(problem){render(true);const e2=document.getElementById('galleryErr');if(e2)e2.textContent=problem;toast(problem,'err');return}
  const nowG=nowISO();
  db.gallery.push({id:uid(),title:title,dataUrl:dataUrl,at:nowG,_u:nowG});
  await saveAndReport(addGallery,'تم رفع الصورة، صارت ظاهرة للكل.');
  pendingGalleryFile=null;if(pendingGalleryPreview)URL.revokeObjectURL(pendingGalleryPreview);pendingGalleryPreview='';
  render();
 });
 document.querySelectorAll('[data-save-gallery]').forEach(el=>el.onclick=()=>guard('saveGallery'+el.dataset.saveGallery,el,async()=>{
  if(!isPastor())return;
  const title=document.getElementById('galleryTitle-'+el.dataset.saveGallery).value.trim();
  if(!title){toast('اكتب عنوان الصورة أولًا.','err');return}
  await syncFromRemote();
  const g=db.gallery.find(x=>x.id===el.dataset.saveGallery);
  if(!g){toast('هذه الصورة لم تعد موجودة.','warn');render();return}
  g.title=title;g._u=nowISO();
  await saveAndReport(el,'تم تعديل عنوان الصورة.');render(true);
 }));
 document.querySelectorAll('[data-del-gallery]').forEach(el=>el.onclick=()=>guard('delGallery'+el.dataset.delGallery,el,async()=>{
  if(!isPastor())return;
  const g=db.gallery.find(x=>x.id===el.dataset.delGallery);
  if(!confirm('حذف صورة «'+(g?g.title:'')+'»؟'))return;
  await syncFromRemote();
  db.gallery=db.gallery.filter(x=>x.id!==el.dataset.delGallery);
  db.deletedGallery.push({id:el.dataset.delGallery,at:nowISO()});
  await saveAndReport(el,'تم حذف الصورة.');render();
 }));
 const clearMonth=document.getElementById('clearMonthBtn');
 if(clearMonth)clearMonth.onclick=()=>guard('clearMonth',clearMonth,async()=>{
  const mk=shownMonth();
  if(!confirm('إخلاء كل مناسبات '+monthLabel(mk)+'؟'))return;
  await syncFromRemote();
  monthRows(mk).forEach(r=>{ROLES.forEach(role=>{r.assignments[role]=''});r.responses={};r._u=nowISO()});
  db.schedule._u=nowISO();
  await saveAndReport(clearMonth,'تم إخلاء مناسبات الشهر.');render(true);
 });
 const saveChurch=document.getElementById('saveChurchNameBtn');
 if(saveChurch)saveChurch.onclick=()=>guard('saveChurch',saveChurch,async()=>{
  const name=document.getElementById('churchNameInput').value.trim();
  if(!name){toast('اكتب اسم الكنيسة أولًا.','err');return}
  await syncFromRemote();
  db.settings=Object.assign({},db.settings,{churchName:name,_u:nowISO()});
  await saveAndReport(saveChurch,'تم حفظ اسم الكنيسة.');render();
 });
 const changePin=document.getElementById('changePinBtn');
 if(changePin)changePin.onclick=()=>guard('changePin',changePin,async()=>{
  const curPin=document.getElementById('curPin').value.trim(),newPin=document.getElementById('newPin').value.trim();
  const perr=document.getElementById('pinErr');const m=me();
  if(!m)return;
  if(!(await verifyPersonPin(m,curPin))){perr.textContent='الرمز الحالي غير صحيح.';toast('الرمز الحالي غير صحيح.','err');return}
  if(newPin.length<4){perr.textContent='الرمز الجديد قصير، اختر 4 خانات على الأقل.';toast('الرمز الجديد قصير.','err');return}
  await syncFromRemote();
  const m2=me();if(!m2){render();return}
  if(!(await verifyPersonPin(m2,curPin))){perr.textContent='الرمز الحالي غير صحيح.';toast('الرمز الحالي غير صحيح.','err');render(true);return}
  await setPersonPin(m2,newPin);m2._u=nowISO();
  // الكتابة الأولى باعتماد الرمز الحالي مقابل صف الخادم، وبعد نجاحها
  // يصير الرمز الجديد اعتماد الجلسة؛ الوسيط لا يقبل الجديد قبلها
  const pinSaved=await saveAndReport(changePin,'تم تغيير الرمز بنجاح.');
  if(pinSaved)setCred(m2.code,newPin);
  render();
 });
 const inst=document.getElementById('installBtn');
 if(inst)inst.onclick=async()=>{
  if(installPrompt){installPrompt.prompt();await installPrompt.userChoice;installPrompt=null;render(true)}
  else document.getElementById('installNote').textContent='من قائمة المتصفح اختر «تثبيت التطبيق» أو «إضافة إلى الشاشة الرئيسية».';
 };
 const out=document.getElementById('logoutBtn');
 if(out)out.onclick=()=>guard('logout',out,async()=>{
  sessionGen++;
  const m=me();
  if(m){m.lastSeen=new Date(Date.now()-61000).toISOString();m.presenceAt=nowISO();await save()}
  db.session=null;clearCred();pendingMemberInvite=null;persist();syncError='';
  // فك ربط هذا الجهاز برقم التعريف السابق حتى لا تصله إشعارات صاحبه بعد الخروج
  pushLinkState='';pushLinkError='';pushLinkSignature='';
  try{const OS=oneSignalInstance||await initOneSignal();if(OS&&OS.logout)await OS.logout()}catch(e){}
  authGate=null;authError='';stack=[{screen:'home'}];viewMonth=null;render();
  toast('تم تسجيل الخروج.');
 });
}
/* ---------- الحضور والدورات ---------- */
let heartbeatBusy=false;
async function heartbeat(){
 if(!db.session||!me()||heartbeatBusy||pushPending||dirty)return;
 const gen=sessionGen;
 heartbeatBusy=true;
 try{
  const pulled=await pullRemote();
  if(gen!==sessionGen||!db.session)return;
  if(pulled.ok&&pulled.data)mergeInto(pulled.data);
  const m=me();if(!m)return;
  m.lastSeen=nowISO();m.presenceAt=m.lastSeen;persist();
  await save();
 }catch(e){/* الحضور غير حرج */}
 finally{heartbeatBusy=false}
}
document.addEventListener('visibilitychange',()=>{if(!document.hidden){syncFromRemote();heartbeat()}});
window.addEventListener('online',()=>{syncFromRemote();retryPendingPush(false).then(r=>{if(r&&r.sent)render(true)})});
render();
initAppUpdate();
initOneSignalWithRetry(2).then(async OS=>{if(OS){refreshPushState(OS);if(pushState==='subscribed'&&me())await tagPushSubscription()}render(true)});
syncFromRemote();
retryPendingPush(false).then(r=>{if(r&&r.sent)render(true)});
setInterval(()=>{
 if(pushState!=='subscribed'&&'Notification' in window&&pushSupported()){const p=Notification.permission;if(p!==pushState){pushState=p;render(true)}}
 const cur=stack[stack.length-1];
 if(cur.screen!=='memberForm')syncFromRemote();
 // إن غيّر الراعي خدماتي أو رقمي، يُحدَّث الربط والوسوم تلقائيًا
 if(pushState==='subscribed'&&me())tagPushSubscription().then(r=>{if(r&&r.ok&&!r.cached)render(true)});
},15000);
setInterval(heartbeat,20000);
