"use strict";
/* ===== البحث في الخريطة =====
   1) نقاطك ومساراتك والطبقات المحفوظة ودليل الأماكن: فوري وبدون نت
   2) كل الخريطة عن طريق Nominatim: بضغطة زر فقط، حسب شروط الخدمة */
const norm=s=>String(s||"").toLowerCase().replace(/[\u064B-\u065F\u0670\u0640]/g,"").replace(/[أإآٱ]/g,"ا").replace(/ة/g,"ه").replace(/[ىئ]/g,"ي").replace(/ؤ/g,"و").replace(/[٠-٩]/g,c=>"٠١٢٣٤٥٦٧٨٩".indexOf(c)).replace(/\s+/g," ").trim();
const bare=s=>norm(s).split(" ").map(w=>w.length>4?w.replace(/^ال/,""):w).join(" ");
function score(name,q){ const n=bare(name); if(!n) return 0; if(n===q) return 4; if(n.startsWith(q)) return 3; if((" "+n).includes(" "+q)) return 2; if(n.includes(q)) return 1; const w=q.split(" "); return w.length>1&&w.every(x=>n.includes(x))?1:0; }
const GAZ_BOX=[]; for(const a of [24,26.1,28.2]) for(const b of [44,46.6,49.2]) GAZ_BOX.push([a,b,+(a+2.1).toFixed(1),+(b+2.6).toFixed(1)]);
const GTYPE={city:"مدينة",town:"مدينة",village:"قرية",hamlet:"هجرة",locality:"موقع",isolated_dwelling:"عزبة",suburb:"حي",neighbourhood:"حي",peak:"جبل",dune:"طعس",wadi:"وادي",valley:"وادي",spring:"عين",water_well:"بئر",cave_entrance:"دحل",sand:"رمال",sinkhole:"دحل",island:"جزيرة",bay:"خليج",beach:"شاطي"};
let gazBusy=false;
async function gazLoad(renew){ // دليل أسماء الشرقية والكويت، يتحمل مرة وحدة
  if(gazBusy) return; if(!navigator.onLine){ status("تحتاج نت لتحميل الدليل"); return; } gazBusy=true;
  const old=!renew&&store("qa_gaz")||{done:{},list:[]}, seen=new Set(old.list.map(x=>x[0]+x[1].toFixed(3)+x[2].toFixed(3))); let fail=0, k=0;
  for(const b of GAZ_BOX){ k++; if(old.done[b]) continue; status("جاري تحميل دليل الأماكن "+k+" من "+GAZ_BOX.length+"…",0); const B="("+b.join(",")+")";
    try{ const r=await fetch("https://overpass-api.de/api/interpreter",{method:"POST",headers:{"Content-Type":"application/x-www-form-urlencoded"},body:"data="+encodeURIComponent('[out:json][timeout:60];(node["place"]["name"]'+B+';node["natural"]["name"]'+B+';node["man_made"="water_well"]["name"]'+B+';way["place"]["name"]'+B+';way["natural"]["name"]'+B+';way["waterway"]["name"]'+B+";);out center tags;")});
      if(!r.ok) throw 0; const j=await r.json(); if(j.remark&&/error|timed out/i.test(j.remark)) throw 0;
      for(const e of j.elements||[]){ const t=e.tags||{}, la=e.lat!=null?e.lat:e.center&&e.center.lat, lo=e.lon!=null?e.lon:e.center&&e.center.lon, n=t["name:ar"]||t.name; if(la==null||!n) continue; const key=n+la.toFixed(3)+lo.toFixed(3); if(seen.has(key)) continue; seen.add(key);
        const alt=[t.name,t["name:en"],t.alt_name].filter(x=>x&&x!==n).join(" "); old.list.push([n,+la.toFixed(5),+lo.toFixed(5),t.place||t.natural||t.waterway||t.man_made||"",alt]); }
      old.done[b]=1; if(!renew) store("qa_gaz",old); }catch(e){ fail++; }
    await new Promise(r=>setTimeout(r,1500)); }
  if(renew&&!fail) store("qa_gaz",old); gazBusy=false; layerNames=null; status(fail?"تحمل جزء من الدليل ("+old.list.length+" اسم). الخادم زحمة، اضغط مرة ثانية ويكمل الناقص":"تم ✅ "+old.list.length+" اسم مكان تقدر تبحث فيها بدون نت",9000); return !fail;
}
let layerNames=null;
function offlineNames(){ if(layerNames) return layerNames; const o=[], seen=new Set(), add=(n,la,lo,t,alt)=>{ const k=n+la.toFixed(3)+lo.toFixed(3); if(!seen.has(k)){ seen.add(k); o.push({name:n,lat:la,lng:lo,type:t,alt}); } };
  const g=store("qa_gaz"); if(g) for(const x of g.list) add(x[0],x[1],x[2],GTYPE[x[3]]||"مكان",x[4]);
  for(const p of PRESETS) for(const r of [15000,30000,50000]){ const c=store("qa_layers_"+p.id+"_"+r); if(!c) continue; for(const k of LAYER_KEYS) for(const f of c[k]||[]) if(f.n){ const q=f.p||f.l&&f.l[f.l.length>>1]; if(q) add(f.n,q[0],q[1],LAYER_FALLBACK[k]||"معلم",""); } }
  for(const p of PRESETS) if(p.lat) add(p.name,p.lat,p.lng,"منطقة",""); return layerNames=o; }
function findLocal(text){ const q=bare(text); if(!q) return []; const from=myPos||[map.getCenter().lat,map.getCenter().lng], out=[];
  for(const p of points){ const s=Math.max(score(p.name,q),Math.min(1,score(p.note,q))); if(s) out.push({s:s+3,name:p.name,lat:p.lat,lng:p.lng,icon:catIcon(p.cat),type:"نقطتك، "+p.cat,id:p.id}); }
  for(const r of routes){ const s=score(r.name,q); if(s) out.push({s:s+3,name:r.name,lat:r.pts[0][0],lng:r.pts[0][1],icon:"🛤️",type:"مسارك",route:r.id}); }
  for(const x of offlineNames()){ const s=Math.max(score(x.name,q),x.alt?Math.min(2,score(x.alt,q)):0); if(s) out.push(Object.assign({s,icon:"📌"},x)); }
  for(const x of out) x.d=haversine(from,[x.lat,x.lng]); return out.sort((a,b)=>b.s-a.s||a.d-b.d).slice(0,40); }
let lastGeo=0;
async function findOnline(text){ const key=norm(text), C=store("qa_geo")||[], hit=C.find(x=>x[0]===key); if(hit) return hit[1];
  const wait=1100-(Date.now()-lastGeo); if(wait>0) await new Promise(r=>setTimeout(r,wait)); lastGeo=Date.now();
  const c=map.getCenter(), qs="format=jsonv2&limit=12&accept-language=ar&countrycodes=sa,kw,bh,qa,ae,om,jo,iq,ye&viewbox="+[c.lng-3,c.lat+3,c.lng+3,c.lat-3].map(x=>x.toFixed(2))+"&q="+encodeURIComponent(text);
  const r=await fetch((AB?"/geo?":"https://nominatim.openstreetmap.org/search?")+qs); if(!r.ok) throw new Error("خدمة البحث ما ردت"); const j=await r.json();
  const o=(Array.isArray(j)?j:[]).map(x=>({name:String(x.name||x.display_name).split(/[,،]/)[0],lat:+x.lat,lng:+x.lon,type:String(x.display_name).split(/[,،]/).slice(1,4).join("،").trim(),icon:"🌍"})).filter(x=>isFinite(x.lat)&&isFinite(x.lng));
  C.unshift([key,o]); store("qa_geo",C.slice(0,40)); return o; }
function goResult(x){ closeSheet(); closePanels(); setFollow(false,true); const r=x.route&&routes.find(r=>r.id===x.route);
  if(r){ if(r.hidden){ r.hidden=false; saveRoutes(); } fit(L.latLngBounds(r.pts)); routeSheet(r.id); return; }
  const at=[x.lat,x.lng]; groups.find.clearLayers(); if(!x.id) L.marker(at,{icon:L.divIcon({className:"",html:'<div class="up tip"><div class="pin" style="border-color:#e53935"><i>🔍</i></div></div>',iconSize:[30,30],iconAnchor:[15,35]})}).bindPopup(pop(x)).addTo(groups.find);
  map.setView(at,Math.max(map.getZoom(),13),{animate:false}); L.popup({offset:[0,-28]}).setLatLng(at).setContent(spotHtml(x.id?points.find(p=>p.id===x.id)||x:{name:x.name,lat:x.lat,lng:x.lng,note:x.type,cat:"معلم"})).openOn(map); }
let lastQ="";
function searchSheet(){ sheet('<h2>🔍 بحث</h2><form id="fF" class="row" style="margin-top:0"><input id="fQ" type="search" enterkeyhint="search" placeholder="اسم مكان، نقطة، مسار أو إحداثيات" autocomplete="off"><button class="primary fixed" id="fO">🌍 كل الخريطة</button></form><div id="fR"></div>',box=>{
    const q=box.querySelector("#fQ"), R=box.querySelector("#fR"); let shown=[], online=null, onlineFor="";
    const draw=()=>{ const t=q.value.trim(); lastQ=t; const c=t?parseCoord(t,cfg.fmt==="ain"):null; shown=c?[{name:"الإحداثيات "+fmtCoord(c[0],c[1],"dec"),lat:c[0],lng:c[1],icon:"🎯",type:"",d:myPos?haversine(myPos,c):null}]:findLocal(t);
      if(online&&onlineFor===t) for(const x of online) if(!shown.some(y=>haversine([x.lat,x.lng],[y.lat,y.lng])<300&&bare(x.name)===bare(y.name))) shown.push(Object.assign({d:myPos?haversine(myPos,[x.lat,x.lng]):null},x));
      const g=store("qa_gaz"), full=g&&Object.keys(g.done).length>=GAZ_BOX.length;
      R.innerHTML=shown.map((x,i)=>'<div class="item" data-i="'+i+'" style="cursor:pointer"><div class="name">'+x.icon+" "+esc(x.name)+'</div><div class="meta">'+esc(x.type||"")+(myPos&&x.d!=null?(x.type?"، ":"")+"يبعد "+fmtDist(x.d)+" "+bearing(myPos,[x.lat,x.lng]):"")+"</div></div>").join("")
        +(t&&!shown.length?'<p class="note">ما لقيته في المحفوظ على جوالك. '+(onlineFor===t?"وما لقيته في الخريطة بعد. جرّب جزء من الاسم أو كتابة ثانية.":"اضغط «كل الخريطة» إذا عندك نت.")+"</p>":"")+(full?"":'<button id="fG" style="width:100%;margin-top:8px">⬇️ حمّل دليل الأماكن للبحث بدون نت</button><p class="counts">أسماء القرى والهجر والجبال والوديان والآبار في الشرقية والكويت، مرة وحدة.</p>')+'<p class="counts" style="font-size:11px">الأسماء من © OpenStreetMap</p>';
      const b=R.querySelector("#fG"); if(b) b.onclick=async()=>{ b.disabled=true; b.textContent="جاري التحميل…"; await gazLoad(); if(box.contains(q)&&$("#sheet").classList.contains("open")) draw(); }; };
    R.onclick=e=>{ const i=e.target.closest("[data-i]"); if(i) goResult(shown[+i.dataset.i]); };
    q.oninput=draw; q.value=lastQ; draw(); setTimeout(()=>{ q.focus(); q.select(); },80);
    box.querySelector("#fF").onsubmit=async e=>{ e.preventDefault(); const t=q.value.trim(), b=box.querySelector("#fO"); if(!t) return; if(parseCoord(t,cfg.fmt==="ain")){ goResult(shown[0]); return; } if(!navigator.onLine){ status("ما فيه نت. النتائج من المحفوظ على جوالك فقط"); return; }
      b.disabled=true; b.textContent="⏳"; try{ online=await findOnline(t); onlineFor=t; }catch(x){ status("تعذر البحث في كل الخريطة، والنتائج من المحفوظ فقط",7000); } b.disabled=false; b.textContent="🌍 كل الخريطة"; if(q.value.trim()===t) draw(); };
  }); }
$("#btnFind").onclick=searchSheet;
