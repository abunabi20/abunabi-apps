"use strict";
/* ===== ملفات ZIP / OSF ===== */
const CRC=(()=>{ const t=new Uint32Array(256); for(let i=0;i<256;i++){ let c=i; for(let k=0;k<8;k++) c=c&1?0xEDB88320^(c>>>1):c>>>1; t[i]=c; } return t; })();
function crc32(b){ let c=-1; for(let i=0;i<b.length;i++) c=CRC[(c^b[i])&255]^(c>>>8); return (c^-1)>>>0; }
function zipMake(files){ // {اسم: نص أو بايتات}
  const E=new TextEncoder(), out=[], cen=[]; let off=0; const d=new Date(), dt=((d.getFullYear()-1980)<<9|(d.getMonth()+1)<<5|d.getDate()), tm=(d.getHours()<<11|d.getMinutes()<<5|d.getSeconds()>>1);
  for(const n in files){ const name=E.encode(n), b=typeof files[n]==="string"?E.encode(files[n]):files[n], c=crc32(b);
    const head=(sig,ex)=>{ const h=new DataView(new ArrayBuffer(ex?46:30)); let p=0; const w=(v,s)=>{ s===4?h.setUint32(p,v,true):h.setUint16(p,v,true); p+=s; }; w(sig,4); if(ex) w(20,2); w(20,2); w(0x800,2); w(0,2); w(tm,2); w(dt,2); w(c,4); w(b.length,4); w(b.length,4); w(name.length,2); w(0,2); if(ex){ w(0,2); w(0,2); w(0,2); w(0,4); w(off,4); } return new Uint8Array(h.buffer); };
    cen.push(head(0x02014b50,true),name); const l=head(0x04034b50); out.push(l,name,b); off+=l.length+name.length+b.length; }
  const cs=cen.reduce((a,x)=>a+x.length,0), e=new DataView(new ArrayBuffer(22)), n=cen.length/2; e.setUint32(0,0x06054b50,true); e.setUint16(8,n,true); e.setUint16(10,n,true); e.setUint32(12,cs,true); e.setUint32(16,off,true);
  const all=[...out,...cen,new Uint8Array(e.buffer)], r=new Uint8Array(off+cs+22); let p=0; for(const x of all){ r.set(x,p); p+=x.length; } return r; }
async function zipRead(buf){ const v=new DataView(buf), u=new Uint8Array(buf), o=new Map(); let e=buf.byteLength-22; while(e>=0&&v.getUint32(e,true)!==0x06054b50) e--; if(e<0) throw new Error("الملف المضغوط تالف");
  let p=v.getUint32(e+16,true), total=0; for(let i=v.getUint16(e+10,true);i>0;i--){ if(v.getUint32(p,true)!==0x02014b50) throw new Error("الملف المضغوط تالف"); const m=v.getUint16(p+10,true), cs=v.getUint32(p+20,true), us=v.getUint32(p+24,true), nl=v.getUint16(p+28,true), x=v.getUint16(p+30,true), c=v.getUint16(p+32,true), lo=v.getUint32(p+42,true), name=new TextDecoder().decode(u.subarray(p+46,p+46+nl)); p+=46+nl+x+c;
    if(name.endsWith("/")) continue; if((total+=us)>3e8) throw new Error("الملف كبير"); const st=lo+30+v.getUint16(lo+26,true)+v.getUint16(lo+28,true), raw=u.subarray(st,st+cs);
    o.set(name,async()=>{ if(m===0) return raw; if(m!==8||!window.DecompressionStream) throw new Error("صيغة ضغط غير مدعومة"); return new Uint8Array(await new Response(new Blob([raw]).stream().pipeThrough(new DecompressionStream("deflate-raw"))).arrayBuffer()); }); } return o; }
/* نسخة وحدة يفهمها قاهر الصحراء و OsmAnd */
function osfMake(){
  const ns='<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n<gpx version="1.1" creator="QaherAlSahra" xmlns="http://www.topografix.com/GPX/1/1" xmlns:osmand="https://osmand.net/docs/technical/osmand-file-formats/osmand-gpx">\n', files={}, items=[], used=new Set();
  const ph={}; for(const p of points) if(p.photo) ph[p.id]=store("ph_"+p.id);
  if(points.length){ files["favourites.gpx"]=ns+points.map(p=>'<wpt lat="'+p.lat+'" lon="'+p.lng+'"><name>'+esc(p.name)+"</name>"+(p.note?"<desc>"+esc(p.note)+"</desc>":"")+"<type>"+esc(p.cat||"عام")+"</type><extensions><osmand:icon>special_star</osmand:icon><osmand:background>circle</osmand:background><osmand:color>"+(p.alert?"#d32f2f":p.cat==="فقع"?"#b5651d":p.cat==="عزبة"?"#0b7a4b":"#1a73e8")+"</osmand:color></extensions></wpt>\n").join("")+"</gpx>\n"; items.push({type:"FAVOURITES",file:"favourites.gpx"}); }
  for(const r of routes){ let b=fname(r.name), n=b, k=2; while(used.has(n)) n=b+" "+k++; used.add(n); const f="tracks/"+n+".gpx"; files[f]=gpx([],[r]); items.push({type:"GPX",file:"/"+f,subtype:"gpx"}); }
  return zipMake(Object.assign({"items.json":JSON.stringify({version:1,items})},files,{"qaher.json":JSON.stringify({app:"qaher",v:2,points,routes,photos:ph})})); }
async function importBytes(buf){
  const u=new Uint8Array(buf), txt=b=>new TextDecoder().decode(b); if(!(u[0]===80&&u[1]===75)) return importText(txt(u));
  try{ const z=await zipRead(buf); if(z.has("qaher-map.txt")){ status("هذا باك أب خرائط. افتحه من تلجرام أو الملفات مباشرة بتطبيق قاهر الصحراء في الأندرويد",9000); return; }
    if(z.has("qaher-data.json")) return dataRestore(JSON.parse(txt(await z.get("qaher-data.json")())));
    if(z.has("qaher.json")) return importText(txt(await z.get("qaher.json")()));
    const P=[],R=[]; for(const [n,g] of z) if(/\.(gpx|kml)$/i.test(n)){ const x=parseGeo(txt(await g())); P.push(...x.P); R.push(...x.R); }
    if(!P.length&&!R.length){ status("الملف ما فيه نقاط ولا مسارات"); return; }
    if(!await choose("استيراد ملف","فيه "+P.length+" نقطة و"+R.length+" مسار. تبي تضيفها؟",[["أضفها",1,"primary"],["رجوع",0]])) return; const [a,b]=mergeGeo({P,R}); status("انضافت "+a+" نقطة و"+b+" مسار، والمكرر تجاهلته",8000);
  }catch(e){ status("تعذر الاستيراد: "+e.message,8000); } }
const b64=u=>{ let s=""; for(let i=0;i<u.length;i+=32768) s+=String.fromCharCode.apply(null,u.subarray(i,i+32768)); return btoa(s); };
function outBytes(name,u,share){ if(AB){ const r=AB.saveBytes(name,b64(u),!!share); status(r==="ok"?"انحفظ «"+name+"» في التنزيلات":r,7000); return; }
  const f=new File([u],name,{type:"application/octet-stream"}); if(share&&navigator.canShare&&navigator.canShare({files:[f]})){ navigator.share({files:[f]}).catch(()=>{}); return; } const a=document.createElement("a"); a.href=URL.createObjectURL(f); a.download=name; a.click(); }
const stamp=()=>{ const d=new Date(), z=x=>String(x).padStart(2,"0"); return d.getFullYear()+"-"+z(d.getMonth()+1)+"-"+z(d.getDate())+"-"+z(d.getHours())+z(d.getMinutes()); };
const whenText=()=>{ const d=new Date(); return d.toLocaleDateString("ar-SA-u-ca-gregory-nu-latn",{weekday:"long",day:"numeric",month:"long",year:"numeric"})+"، الساعة "+timeStr(d); };
const dataHash=()=>sHash([...sLocal()].map(([k,v])=>k+v.h).sort().join());

/* ===== قناة تلجرام ===== */
const TG=()=>store("qa_tg")||{}, EVERY={change:"تلقائي بعد أي تغيير (مرة باليوم)",week:"أسبوعي",month:"شهري",year:"سنوي",manual:"يدوي فقط"}, DAYS={change:1,week:7,month:30,year:365};
async function tgCall(token,m,body){ let r; try{ r=await fetch("https://api.telegram.org/bot"+token+"/"+m,body?{method:"POST",body}:undefined); }catch(e){ throw new Error(navigator.onLine?"الشبكة ما توصل لتلجرام":"تحتاج نت"); }
  const j=await r.json().catch(()=>({})); if(!j.ok){ const d=String(j.description||r.status); throw new Error(/Unauthorized|invalid token|Not Found/i.test(d)?"رمز البوت غير صحيح":/chat not found|kicked|not a member|need administrator|rights/i.test(d)?"البوت ما هو مشرف في القناة، أو ما له صلاحية النشر":d.slice(0,90)); } return j.result; }
let tgBusy=false;
async function tgBackup(quiet){ const c=TG(); if(!c.chat||tgBusy) return false; tgBusy=true; try{ if(!quiet) status("جاري إرسال النسخة للقناة…",0);
    const h=dataHash(), f=new FormData(); f.append("chat_id",String(c.chat)); f.append("caption","💾 باك أب نقاطي ومساراتي\n📅 "+whenText()+"\n📍 "+points.length+" نقطة، 🛤️ "+routes.length+" مسار\n\nيفتح على قاهر الصحراء و OsmAnd"); f.append("document",new Blob([osfMake()],{type:"application/octet-stream"}),"qaher-"+stamp()+".osf");
    await tgCall(c.token,"sendDocument",f); store("qa_tg",Object.assign(TG(),{last:Date.now(),hash:h})); status("✅ وصل الباك أب لقناة «"+c.title+"»",6000); return true;
  }catch(e){ status("ما انرسل الباك أب: "+e.message+". بياناتك محفوظة على الجوال",8000); return false; } finally{ tgBusy=false; } }
function tgAuto(now){ const c=TG(); if(!c.chat||!DAYS[c.every]||!navigator.onLine) return; if(!(now&&c.every==="change")&&Date.now()-(c.last||0)<DAYS[c.every]*864e5-36e5) return; if(dataHash()===c.hash) return; tgBackup(true); }
let tgPoll=0;
function tgSetup(){ clearInterval(tgPoll); const c=TG();
  sheet('<h2>ربط قناة تلجرام</h2>'+(c.token&&c.user
    ?'<p class="counts">البوت <b dir="ltr">@'+esc(c.user)+'</b> جاهز ✅ باقي تضيفه لقناتك <b>الخاصة</b>.</p><button id="gA" class="primary" style="width:100%;padding:15px">➕ أضف البوت لقناتي</button><p class="note">يفتح تلجرام ويعرض قنواتك. اختر القناة ووافق، وارجع هنا. الباقي عليّ.</p><div id="gC"></div><p id="gM" class="counts" role="status">⏳ أنتظر القناة…</p><button id="gR" style="width:100%">تغيير البوت</button>'
    :'<div class="item"><div class="name">1. خذ رمز البوت</div><div class="meta">اضغط الزر، أرسل الرسالة الجاهزة <b dir="ltr">/token</b>، واختر البوت حقك. يرد عليك برسالة فيها الرمز، انسخها <b>كاملة</b>.</div><button id="gB">افتح BotFather</button></div><div class="item"><div class="name">2. ارجع هنا واضغط</div><button id="gP" class="primary" style="width:100%;padding:14px">📋 لصق الرمز</button><input id="gT" dir="ltr" autocomplete="off" placeholder="أو الصقه هنا" style="margin-top:8px"></div><p id="gM" role="alert" style="color:#8b1e1e;font-weight:700"></p>')
    +'<p class="counts">الرمز ينحفظ على جوالك فقط. لا ترسله لأحد.</p><button id="gN" style="width:100%">📤 بدون بوت: أرسل النسخة بنفسي لتلجرام</button><button id="gX" style="width:100%;margin-top:7px">رجوع</button>',box=>{
    const q=s=>box.querySelector(s), on=(s,f)=>{ const e=q(s); if(e) e.onclick=f; }, m=x=>{ const e=q("#gM"); if(e) e.textContent=x; }; sheetClose=()=>clearInterval(tgPoll);
    on("#gX",backupSheet); on("#gN",tgShare); on("#gB",()=>openUrl("https://t.me/BotFather?text=%2Ftoken"));
    const use=async txt=>{ const k=(String(txt||"").match(/\d{6,}:[\w-]{30,}/)||[])[0]; if(!k){ m("ما لقيت الرمز. انسخ رسالة BotFather كاملة وجرب"); return; } m("لحظة…"); try{ const u=await tgCall(k,"getMe"); store("qa_tg",{token:k,user:u.username,every:TG().every||"month"}); tgSetup(); }catch(e){ m(e.message); } };
    on("#gP",async()=>{ let t=""; if(AB) t=AB.clipGet(); else try{ t=await navigator.clipboard.readText(); }catch(e){} if(!t){ m("الصقه في الخانة اللي تحت"); q("#gT").focus(); return; } use(t); }); const gt=q("#gT"); if(gt) gt.oninput=()=>{ if(/\d{6,}:[\w-]{30,}/.test(gt.value)) use(gt.value); };
    on("#gR",()=>{ store("qa_tg",{every:c.every}); tgSetup(); });
    if(!q("#gA")) return; on("#gA",()=>openUrl("https://t.me/"+c.user+"?startchannel&admin=post_messages"));
    const link=async(id,title)=>{ clearInterval(tgPoll); store("qa_tg",{token:c.token,user:c.user,chat:id,title,every:c.every||"month"}); backupSheet(); tgBackup(); }; let busy=false, shown="";
    const look=async()=>{ if(busy||document.hidden) return; busy=true; try{ const C=new Map(); for(const u of await tgCall(c.token,"getUpdates")){ const x=u.my_chat_member||u.channel_post; if(!x||!x.chat||x.chat.type!=="channel") continue; if(u.my_chat_member&&x.new_chat_member&&x.new_chat_member.status!=="administrator") C.delete(x.chat.id); else C.set(x.chat.id,x.chat.title||"قناة"); }
        if(!box.contains(q("#gC"))) return; if(C.size===1){ const [id,n]=[...C][0]; link(id,n); } else if(C.size>1&&shown!==[...C.keys()].join()){ shown=[...C.keys()].join(); m("اختر القناة:"); q("#gC").innerHTML=[...C].map(([id,n])=>'<button data-c="'+esc(id)+'" style="width:100%;margin:3px 0">📢 '+esc(n)+"</button>").join(""); q("#gC").querySelectorAll("[data-c]").forEach(b=>b.onclick=()=>link(+b.dataset.c,C.get(+b.dataset.c))); }
      }catch(e){ m(e.message); } finally{ busy=false; } }; look(); tgPoll=setInterval(look,3000); }); }
const capText=()=>"💾 باك أب نقاطي ومساراتي\n📅 "+whenText()+"\n📍 "+points.length+" نقطة، 🛤️ "+routes.length+" مسار";
function tgShare(){ const n="qaher-"+stamp()+".osf", u=osfMake(); if(AB){ const r=AB.tgShare(n,b64(u),capText()); if(r!=="ok") status(r,7000); } else outBytes(n,u,true); }
function openUrl(u){ if(AB) location.href=u; else window.open(u,"_blank"); }

/* ===== باك أب البرنامج والخريطة ===== */
const layerKeys=()=>{ const o=[]; for(const p of PRESETS) for(const r of [15000,30000,50000]){ const k="qa_layers_"+p.id+"_"+r; if(store(k)) o.push(k); } return o; };
function dataPack(){ const d={qaherData:1,t:Date.now(),kv:{}}; for(const k of layerKeys().concat("qa_gaz")){ const v=store(k); if(v) d.kv[k]=v; } return zipMake({"qaher-data.json":JSON.stringify(d)}); }
async function dataRestore(d){ if(!d||d.qaherData!==1||!d.kv) throw new Error("ملف غير معروف"); if(!await choose("استرجاع طبقات الخريطة","طبقات الصحراء ودليل الأماكن من "+dateStr(d.t)+". نقاطك ومساراتك ما تتأثر.",[["استرجع",1,"primary"],["رجوع",0]])) return; let n=0;
  for(const k in d.kv){ const v=d.kv[k]; if(/^qa_layers_\w+$/.test(k)&&v&&LAYER_KEYS.every(x=>Array.isArray(v[x]))||k==="qa_gaz"&&v&&Array.isArray(v.list)){ store(k,v); n++; } } layerNames=null; loadSelected(true); status("رجعت "+n+" من ملفات الخريطة",7000); }
async function appBackup(){ const c=TG(); if(!c.chat){ tgSetup(); return; } if(!navigator.onLine){ status("تحتاج نت"); return; } const mb=AB?Math.round(+AB.tileSize()/1048576):0;
  const v=await choose("باك أب البرنامج والخريطة",AB?"يرسل ملف تثبيت البرنامج وطبقات الصحراء ودليل الأماكن. والخرائط المحفوظة حجمها "+mb+" ميجا، تبيها معه؟ خل البرنامج مفتوح لين يخلص.":"يرسل طبقات الصحراء ودليل الأماكن ورابط البرنامج. صور القمر تتحمل من جديد من البرنامج.",AB&&mb?[["البرنامج مع الخرائط ("+mb+" ميجا)",2,"primary"],["البرنامج بدون الخرائط",1],["رجوع",0]]:[["أرسل",1,"primary"],["رجوع",0]]); if(!v) return;
  try{ status("جاري الإرسال…",0); const f=new FormData(); f.append("chat_id",String(c.chat)); f.append("caption","🗺️ باك أب طبقات الخريطة ودليل الأماكن\n📅 "+whenText()+(AB?"":"\nرابط البرنامج: "+location.href.split(/[?#]/)[0])); f.append("document",new Blob([dataPack()],{type:"application/zip"}),"qaher-map-data-"+stamp()+".zip"); await tgCall(c.token,"sendDocument",f);
    if(AB) AB.tgApp(c.token,String(c.chat),"📅 "+whenText(),v===2); else { store("qa_tgApp",Date.now()); status("✅ وصل باك أب البرنامج والخريطة للقناة",7000); } }catch(e){ status("ما انرسل: "+e.message,8000); } }
window.nativeTg=(msg,end,ok)=>{ if(end&&ok) store("qa_tgApp",Date.now()); status(msg,end?9000:0); };

/* ===== نسخ تلقائية على الجوال نفسه، آخر 5 أيام ===== */
function snapshot(){ const L=store("qa_snaps")||[], h=dataHash(); if(!points.length&&!routes.length||L[0]&&(L[0].h===h||Date.now()-L[0].t<72e6)) return; const slot=L.length<5?[0,1,2,3,4].find(i=>!L.some(x=>x.i===i)):L[L.length-1].i; if(!store("qa_snap_"+slot,{app:"qaher",v:2,points,routes})) return; store("qa_snaps",[{i:slot,t:Date.now(),h,p:points.length,r:routes.length},...L.filter(x=>x.i!==slot)].slice(0,5)); }
function backupSheet(){ const c=TG(), L=store("qa_snaps")||[], at=store("qa_tgApp");
  sheet('<h2>💾 النسخ الاحتياطي</h2><h3>📢 قناة تلجرام</h3>'+(c.chat?'<p class="counts">القناة: <b>'+esc(c.title)+"</b><br>آخر نسخة: "+(c.last?dateStr(c.last)+" "+timeStr(new Date(c.last)):"ما فيه للحين")+'</p><button id="bN" class="primary" style="width:100%">📤 باك أب نقاطي ومساراتي الحين</button><label>الباك أب التلقائي</label><select id="bE">'+Object.keys(EVERY).map(k=>'<option value="'+k+'">'+EVERY[k]+"</option>").join("")+'</select><p class="counts">ينرسل لحاله أول ما تفتح البرنامج وفيه نت، إذا جاء وقته وفيه شي تغير.</p><button id="bA" style="width:100%">🗺️ باك أب البرنامج والخريطة</button>'+(at?'<p class="counts">آخر مرة: '+dateStr(at)+"</p>":"")+'<button id="bC" style="width:100%;margin-top:7px">تغيير القناة</button>':'<p class="note">اربط قناتك مرة وحدة، وبعدها كل باك أب يروح لها بضغطة أو تلقائي، ومكتوب عليه التاريخ والساعة.</p><button id="bC" class="primary" style="width:100%">اربط قناة تلجرام</button><button id="bW" style="width:100%;margin-top:7px">📤 بدون ربط: أرسل لتلجرام الحين</button>')
    +'<h3>📁 ملف على الجوال</h3><div class="two"><button id="bS">حفظ في الجوال</button><button id="bH">إرسال لأي مكان</button></div><p class="counts">نفس الملف يفتح على قاهر الصحراء و OsmAnd. للاسترجاع اضغط الملف في تلجرام واختر قاهر الصحراء، أو من زر الاستيراد.</p>'
    +(L.length?'<h3>⏪ نسخ تلقائية على الجوال</h3><p class="counts">لو مسحت شي بالغلط.</p>'+L.map(x=>'<button data-s="'+x.i+'" style="width:100%;margin:3px 0">'+dateStr(x.t)+"، "+x.p+" نقطة و"+x.r+" مسار</button>").join(""):"")+'<button id="bX" style="width:100%;margin-top:14px">إغلاق</button>',box=>{
    const q=(s,f)=>{ const e=box.querySelector(s); if(e) e.onclick=f; }; q("#bN",async()=>{ if(await tgBackup()&&box.contains(box.querySelector("#bN"))&&$("#sheet").classList.contains("open")) backupSheet(); }); q("#bC",()=>{ if(c.chat) store("qa_tg",{token:c.token,user:c.user,every:c.every}); tgSetup(); }); q("#bW",tgShare); q("#bA",appBackup); q("#bX",closeSheet); q("#bS",()=>outBytes("qaher-"+stamp()+".osf",osfMake(),false)); q("#bH",()=>outBytes("qaher-"+stamp()+".osf",osfMake(),true));
    const e=box.querySelector("#bE"); if(e){ e.value=c.every||"month"; e.onchange=()=>{ store("qa_tg",Object.assign(TG(),{every:e.value})); status("صار: "+EVERY[e.value]); }; }
    box.querySelectorAll("[data-s]").forEach(b=>b.onclick=()=>{ const s=store("qa_snap_"+b.dataset.s); if(s) importText(JSON.stringify(s)); }); }); }

/* ===== تحديث الخريطة من المصدر ===== */
let mapBusy=false;
async function updateMap(){
  if(mapBusy) return; if(!navigator.onLine){ status("التحديث يحتاج نت. خريطتك الحالية باقية مثل ما هي"); return; } mapBusy=true; const btn=$("#mMap"); if(btn) btn.disabled=true;
  try{ let keys=layerKeys(), ok=0, bad=0; if(!keys.length){ const l=store("qa_lastPreset")||{id:"dammam",radius:30000}; keys=["qa_layers_"+l.id+"_"+l.radius]; }
    for(const k of keys){ const m=k.match(/^qa_layers_(.+)_(\d+)$/), p=PRESETS.find(x=>x.id===m[1]); if(!p||p.id==="myloc") continue; status("تحديث الطبقات والمحطات: "+p.name+" ("+(ok+bad+1)+" من "+keys.length+")…",0); try{ await fetchLayers(p,+m[2],true); ok++; }catch(e){ bad++; } await new Promise(r=>setTimeout(r,1500)); }
    let g=true; if(store("qa_gaz")) g=await gazLoad(true); // القديم ما ينمسح إلا بعد ما يكتمل الجديد
    if(KV) KV.tileStale(); if(baseLayer) baseLayer.redraw(); layerNames=null; loadSelected(true); if(ok) store("qa_mapAt",Date.now());
    status((bad||!g?"تحدث "+ok+" وتعذر "+(bad+(g?0:1))+"، والقديم باقي مكانه. جرب بعد شوي":"✅ تحدثت الطبقات والمحطات"+(store("qa_gaz")?" ودليل الأماكن":""))+". وخريطة الشوارع تتجدد لحالها للأماكن اللي تتصفحها وعندك نت. نقاطك ومساراتك ما تغيرت",11000);
  } finally{ mapBusy=false; if(isOpen("more")) openPanel("more"); } }

setTimeout(()=>{ snapshot(); tgAuto(); },4000); window.addEventListener("online",()=>setTimeout(tgAuto,3000)); document.addEventListener("visibilitychange",()=>{ if(!document.hidden) setTimeout(()=>{ snapshot(); tgAuto(); },2500); });
