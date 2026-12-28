"use strict";
/* ===== المزامنة بين الأجهزة عن طريق Firebase =====
   كل نقطة أو مسار أو صورة سجل لحاله في apps/qaher/items.
   ST: آخر حالة اتفق عليها هذا الجهاز مع السحابة {id:{h:بصمة المحتوى, t:رقم نسخة السحابة}}. منها نعرف مين اللي تغير ومين انحذف. */
const FB={key:"AIzaSyBjWDs9Wf6Oh-VhGisbeFVUJNp1WXEqWQM",root:"projects/abunabi-apps-df8df/databases/(default)/documents",api:"https://firestore.googleapis.com/v1/"};
const S_COL=FB.root+"/apps/qaher/items/", S_CH=FB.root+"/apps/qaher/chunks/", CHUNK=250000;
function sHash(s){ let a=0xdeadbeef,b=0x41c6ce57; for(let i=0;i<s.length;i++){ const c=s.charCodeAt(i); a=Math.imul(a^c,2654435761); b=Math.imul(b^c,1597334677); } a=Math.imul(a^a>>>16,2246822507)^Math.imul(b^b>>>13,3266489909); b=Math.imul(b^b>>>16,2246822507)^Math.imul(a^a>>>13,3266489909); return (b>>>0).toString(36)+(a>>>0).toString(36)+s.length.toString(36); }
let sTok=null, syncing=false;
async function sFetch(url,opt){ let r; try{ r=await fetch(url,opt); }catch(e){ throw new Error(navigator.onLine?"الشبكة ما توصل لخوادم قوقل. جرّب بيانات الجوال بدل الواي فاي":"تحتاج نت للمزامنة"); }
  const j=await r.json().catch(()=>({})); if(r.ok) return j; const er=Array.isArray(j)?(j[0]||{}).error:j.error, m=String(er&&er.message||r.status);
  const x=new Error(/INVALID_LOGIN|INVALID_PASSWORD|EMAIL_NOT_FOUND|INVALID_EMAIL/.test(m)?"الإيميل أو كلمة المرور غير صحيحة":/TOO_MANY/.test(m)?"محاولات كثيرة، انتظر شوي":r.status===403?"هذا الحساب ما له صلاحية على بيانات التطبيق":"خطأ من الخادم: "+m.slice(0,80)); x.auth=/TOKEN_EXPIRED|INVALID_REFRESH|USER_NOT_FOUND|USER_DISABLED|MISSING_REFRESH/.test(m)||r.status===401; throw x; }
const sPost=(u,b)=>sFetch(u,{method:"POST",headers:{"Content-Type":"application/json",...(sTok?{Authorization:"Bearer "+sTok}:{})},body:JSON.stringify(b)});
async function sLogin(){ // نحفظ رمز الدخول فقط، كلمة المرور ما تنحفظ
  const a=store("qa_auth"); sTok=null;
  if(a&&a.r) try{ const j=await sPost("https://securetoken.googleapis.com/v1/token?key="+FB.key,{grant_type:"refresh_token",refresh_token:a.r}); sTok=j.id_token; store("qa_auth",{r:j.refresh_token,e:a.e}); return true; }catch(e){ if(!e.auth) throw e; unstore("qa_auth"); }
  return new Promise(res=>sheet('<h2>🔄 دخول المزامنة</h2><p>مرة وحدة في كل جهاز، بنفس حساب برامجك.</p><form id="sF"><input id="sE" type="email" autocomplete="username" placeholder="الإيميل" dir="ltr" required><input id="sP" type="password" autocomplete="current-password" placeholder="كلمة المرور" dir="ltr" required style="margin-top:8px"><p id="sM" role="alert" style="color:#8b1e1e;font-weight:700;min-height:22px"></p><div class="row"><button class="primary" id="sB">دخول</button><button type="button" id="sX">رجوع</button></div></form>',box=>{
    const q=s=>box.querySelector(s); sheetClose=()=>res(false); q("#sX").onclick=closeSheet;
    q("#sF").onsubmit=async ev=>{ ev.preventDefault(); q("#sB").disabled=true; q("#sM").textContent="";
      try{ const e=q("#sE").value.trim(), j=await sPost("https://identitytoolkit.googleapis.com/v1/accounts:signInWithPassword?key="+FB.key,{email:e,password:q("#sP").value,returnSecureToken:true}); sTok=j.idToken; store("qa_auth",{r:j.refreshToken,e}); sheetClose=null; closeSheet(); res(true); }
      catch(x){ q("#sM").textContent=x.message; q("#sB").disabled=false; } }; }));
}
const sv=v=>typeof v==="string"?{stringValue:v}:typeof v==="boolean"?{booleanValue:v}:{integerValue:String(v)};
const gv=(f,k)=>{ const v=f&&f[k]; return !v?null:v.stringValue!=null?v.stringValue:v.booleanValue!=null?v.booleanValue:v.integerValue!=null?+v.integerValue:null; };
/* محتوى هذا الجهاز بشكل موحد */
function sLocal(){ const m=new Map(), put=(id,o)=>{ const d=JSON.stringify(o); m.set(id,{d,h:sHash(d)}); };
  for(const p of points){ put("p_"+p.id,cleanPoint(p)); if(p.photo){ const s=store("ph_"+p.id); if(s) put("f_"+p.id,s); } }
  for(const r of routes) put("r_"+r.id,cleanRoute(r)); return m; }
async function sList(){ const o=new Map(); let t=""; do{ const j=await sFetch(FB.api+S_COL.slice(0,-1)+"?pageSize=300&mask.fieldPaths=t&mask.fieldPaths=h&mask.fieldPaths=x&mask.fieldPaths=n"+(t?"&pageToken="+encodeURIComponent(t):""),{headers:{Authorization:"Bearer "+sTok}});
    for(const d of j.documents||[]) o.set(d.name.split("/").pop(),{t:gv(d.fields,"t"),h:gv(d.fields,"h"),x:!!gv(d.fields,"x"),n:gv(d.fields,"n")||1}); t=j.nextPageToken||""; }while(t); return o; }
async function sGet(ids,R,tick){ const out=new Map(), names=[]; for(const id of ids){ names.push(S_COL+id); for(let i=1;i<R.get(id).n;i++) names.push(S_CH+id+"__"+i); }
  const got=new Map(); for(let i=0;i<names.length;i+=20){ const j=await sPost(FB.api+FB.root+":batchGet",{documents:names.slice(i,i+20)}); for(const x of j) if(x.found) got.set(x.found.name.split("/").pop(),x.found.fields); tick(Math.min(names.length,i+20),names.length); }
  for(const id of ids){ let s=gv(got.get(id),"d")||""; for(let i=1;i<R.get(id).n;i++) s+=gv(got.get(id+"__"+i),"d")||""; if(sHash(s)===R.get(id).h&&gv(got.get(id),"t")===R.get(id).t) try{ out.set(id,JSON.parse(s)); }catch(e){} }
  return out; }
function sWrites(id,l,old){ const t=Date.now().toString(36)+"-"+uid(), parts=l?[]:[""]; if(l) for(let i=0;i<l.d.length;i+=CHUNK) parts.push(l.d.slice(i,i+CHUNK));
  const w=[{update:{name:S_COL+id,fields:{t:sv(t),h:sv(l?l.h:""),x:sv(!l),n:sv(parts.length),d:sv(parts[0])}}}]; for(let i=1;i<parts.length;i++) w.push({update:{name:S_CH+id+"__"+i,fields:{d:sv(parts[i])}}}); for(let i=parts.length;i<(old||1);i++) w.push({delete:S_CH+id+"__"+i}); return {w,t,size:l?l.d.length:0}; }
const sameSpot=(a,b)=>a.lat.toFixed(5)===b.lat.toFixed(5)&&a.lng.toFixed(5)===b.lng.toFixed(5);
const rKey=r=>r.pts.length+"|"+r.pts[0].map(x=>x.toFixed(4))+"|"+r.pts[r.pts.length-1].map(x=>x.toFixed(4));
const samePoint=(a,b)=>sameSpot(a,b)&&a.name===b.name&&(a.note||"")===(b.note||"")&&a.cat===b.cat;
const sameRoute=(a,b)=>rKey(a)===rKey(b)&&a.name===b.name;
const PHOTO=/^data:image\/jpeg;base64,[\w+/=]+$/;
async function syncNow(){
  if(syncing) return; if(!navigator.onLine){ status("المزامنة تحتاج نت. بياناتك محفوظة على الجهاز لين ترجع"); return; } syncing=true;
  try{
    status("جاري المزامنة…",0); if(!await sLogin()){ $("#status").style.display="none"; return; } status("جاري المقارنة…",0);
    const R=await sList(), ST=store("qa_sync")||{}, L0=sLocal(); let inN=0,outN=0,delN=0,copies=0;
    // 1) وش الجديد في السحابة
    const want=[...R].filter(([id,r])=>!r.x&&(!ST[id]||ST[id].t!==r.t)&&!(L0.get(id)&&L0.get(id).h===r.h)).map(x=>x[0]);
    const B=await sGet(want,R,(a,b)=>status("جاري التنزيل "+a+" من "+b+"…",0));
    for(const [id,r] of R) if(!r.x&&L0.get(id)&&L0.get(id).h===r.h) ST[id]={h:r.h,t:r.t};
    // المحذوف من جهاز ثاني: ينحذف هنا إلا إذا عدلته أنت بعدها
    const gone=[...R].filter(([id,r])=>r.x&&L0.has(id)&&ST[id]&&ST[id].h===L0.get(id).h).map(x=>x[0]);
    const lost=Object.keys(ST).filter(id=>!L0.has(id)&&R.has(id)&&!R.get(id).x&&ST[id].t===R.get(id).t);
    const main=a=>a.filter(id=>id[0]!=="f").length, total=points.length+routes.length;
    if(main(gone)>=8&&main(gone)>total*.4&&!await sure("حذف كثير من الجهاز الثاني","الجهاز الثاني حذف "+main(gone)+" من نقاطك ومساراتك. تبي تحذفها من هنا بعد؟","احذفها")){ status("وقفت المزامنة، ما تغير شي"); return; }
    if(main(lost)>=8&&main(lost)>(total+main(lost))*.4&&!await sure("ناقص "+main(lost)+" من بياناتك هنا","إذا ما حذفتها أنت، اختر رجوع. تبي تحذفها من كل أجهزتك؟","احذفها من الكل")){
      if(await choose("أرجعها لك من السحابة؟","",[["رجّعها",1,"primary"],["لا",0]])){ for(const id of lost) delete ST[id]; store("qa_sync",ST); syncing=false; return await syncNow(); } status("وقفت المزامنة، ما تغير شي"); return; }
    for(const id of gone){ const k=id.slice(2); if(id[0]==="p") points=points.filter(p=>p.id!==k); if(id[0]==="r") routes=routes.filter(r=>r.id!==k); if(id[0]==="f"){ unstore("ph_"+k); const p=points.find(p=>p.id===k); if(p) p.photo=false; } else delN++; }
    for(const [id,r] of R) if(r.x&&(!L0.has(id)||gone.includes(id))) delete ST[id];
    // 2) ندخل الجديد. النقاط قبل الصور
    const order=[...B].sort((a,b)=>(a[0][0]==="f")-(b[0][0]==="f"));
    for(const [id,o] of order){ const k=id.slice(2), r=R.get(id), l=L0.get(id), mine=l&&(!ST[id]||ST[id].h!==l.h);
      if(!l&&ST[id]&&id[0]!=="f"&&ST[id].t===r.t) continue; // محذوف هنا
      if(id[0]==="f"){ if(typeof o==="string"&&PHOTO.test(o)&&points.some(p=>p.id===k)){ store("ph_"+k,o); points.find(p=>p.id===k).photo=true; ST[id]={h:r.h,t:r.t}; } continue; }
      const isP=id[0]==="p", arr=isP?points:routes, c=isP?cleanPoint(o):cleanRoute(o); if(!c||c.id!==k) continue;
      let i=arr.findIndex(x=>x.id===k);
      if(i<0){ // نفس المكان مسجل هنا برقم ثاني (جاي من استيراد ملف): نوحد الرقم بدل ما يتكرر
        i=arr.findIndex(x=>!R.has(id.slice(0,2)+x.id)&&!ST[id.slice(0,2)+x.id]&&(isP?sameSpot(x,c):rKey(x)===rKey(c)));
        if(i>=0){ const old=arr[i]; if(isP&&old.photo){ const s=store("ph_"+old.id); if(s&&!c.photo){ store("ph_"+k,s); c.photo=true; } unstore("ph_"+old.id); } arr[i]=c; } else { arr.push(c); inN++; }
      } else { const cur=arr[i]; let keep=false;
        if(mine){ if(k==="car") keep=cur.ts>c.ts; else if(!(isP?samePoint(cur,c):sameRoute(cur,c))){ const q=Object.assign({},cur,{id:uid(),name:cur.name+" (نسخة هالجوال)",photo:false}); arr.push(q); copies++; } }
        if(!keep){ arr[i]=c; inN++; } }
      ST[id]={h:r.h,t:r.t}; }
    points.sort((a,b)=>b.ts-a.ts); routes.sort((a,b)=>b.ts-a.ts);
    if(!store("qa_points",points)||!store("qa_routes",routes)) throw new Error("مساحة الجوال ما تكفي");
    store("qa_sync",ST); savePoints(); saveRoutes();
    // 3) نرسل اللي تغير هنا
    const L=sLocal(), jobs=[]; for(const [id,l] of L) if((!ST[id]||ST[id].h!==l.h)&&!(R.get(id)&&!R.get(id).x&&R.get(id).h===l.h&&ST[id])) jobs.push([id,l]);
    for(const id of Object.keys(ST)) if(!L.has(id)){ if(id[0]==="f"&&points.some(p=>p.id===id.slice(2)&&p.photo)) continue; if(R.has(id)&&!R.get(id).x) jobs.push([id,null]); else delete ST[id]; }
    for(let i=0;i<jobs.length;){ const w=[], done=[]; let size=0; while(i<jobs.length&&w.length<200&&(size<2e6||!w.length)){ const [id,l]=jobs[i++], x=sWrites(id,l,R.get(id)&&R.get(id).n); w.push(...x.w); size+=x.size; done.push([id,l,x.t]); }
      status("جاري الإرسال "+i+" من "+jobs.length+"…",0); await sPost(FB.api+FB.root+":commit",{writes:w});
      for(const [id,l,t] of done){ if(l) ST[id]={h:l.h,t}; else delete ST[id]; if(id[0]!=="f") outN++; } store("qa_sync",ST); }
    store("qa_syncAt",Date.now()); if(isOpen("more")) openPanel("more");
    status("تمت المزامنة ✅ "+(inN||outN||delN?"وصل "+inN+"، انرسل "+outN+(delN?"، انحذف "+delN:""):"كل شي متطابق")+(copies?". فيه "+copies+" تعدلت في الجهازين وحفظت لك النسختين":""),9000);
  }catch(e){ status("ما تمت المزامنة: "+e.message+". بياناتك مثل ما هي",10000); }
  finally{ syncing=false; sTok=null; }
}
