"use strict";
/* ===== أساسيات ===== */
const $=s=>document.querySelector(s), $$=s=>Array.from(document.querySelectorAll(s));
const AB=window.AndroidBridge&&AndroidBridge.kvGet?AndroidBridge:null, WEB=AB?null:window.QWEB||null, KV=AB||WEB;
function esc(s){ return String(s==null?"":s).replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c])); }
function store(key,val){
  try{
    if(val===undefined) return JSON.parse((KV?KV.kvGet(key):localStorage.getItem(key))||"null");
    const s=JSON.stringify(val); if(KV) return KV.kvSet(key,s); localStorage.setItem(key,s); return true;
  }catch(e){ return false; }
}
function unstore(key){ KV?KV.kvDel(key):localStorage.removeItem(key); }
const uid=()=>Date.now().toString(36)+Math.random().toString(36).slice(2,7);
let statusTimer=null;
function status(msg,ms){ const el=$("#status"); el.textContent=msg; el.style.display="block"; clearTimeout(statusTimer); if(ms!==0) statusTimer=setTimeout(()=>el.style.display="none",ms||4500); }
function timeStr(d){ return d?d.toLocaleTimeString("ar-SA-u-nu-latn",{hour:"numeric",minute:"2-digit"}):""; }
function dateStr(t){ return new Date(t).toLocaleDateString("ar-SA-u-ca-gregory-nu-latn",{day:"numeric",month:"short",year:"numeric"}); }

/* ===== البيانات ===== */
let points=store("qa_points")||[], routes=store("qa_routes")||[];
let cfg=Object.assign({fmt:"dec",off:80,voice:true,night:false,car:!!AB&&innerWidth>=900,follow:false,head:true,labels:true,base:"osm",keep:true,auto:true,hud:35},store("qa_cfg")||{});
if(cfg.auto) cfg.follow=cfg.head=true;
function saveCfg(){ store("qa_cfg",cfg); }
const SEED_NEW_ROUTES = [];
if(!store("qa_seeded_v2")){
  const hadV1 = !!store("qa_seeded_v1");
  if(!hadV1){
    const pSeen = new Set(points.map(p=>p.name+"|"+p.lat.toFixed(5)+","+p.lng.toFixed(5)));
    for(const p of (typeof SEED_POINTS!=="undefined"?SEED_POINTS:[]))
      if(!pSeen.has(p.name+"|"+p.lat.toFixed(5)+","+p.lng.toFixed(5))) points.push(p);
  }
  const rSeen = new Set(routes.map(r=>r.name));
  for(const r of (typeof SEED_ROUTES!=="undefined"?SEED_ROUTES:[])){
    if(hadV1 && SEED_NEW_ROUTES.indexOf(r.name)<0) continue;
    if(!rSeen.has(r.name)) routes.push(r);
  }
  for(const p of points) if(p.cat==="عام" && (p.note==="عزبة" || /^عزب/.test(p.name))){ p.cat="عزبة"; if(p.note==="عزبة") p.note=""; }
  store("qa_points", points);
  store("qa_routes", routes);
  store("qa_seeded_v1", true);
  store("qa_seeded_v2", true);
}

if(!store("qa_seeded_truffle_v1")){
  const seen = new Set(points.map(p=>p.name+"|"+p.lat.toFixed(5)+","+p.lng.toFixed(5)));
  const seenCoord = new Set(points.map(p=>p.lat.toFixed(5)+","+p.lng.toFixed(5)));
  TRUFFLE_SPOTS.slice(0,6).forEach((t,i)=>{
    const key=t.name+"|"+t.lat.toFixed(5)+","+t.lng.toFixed(5);
    if(seen.has(key) || seenCoord.has(t.lat.toFixed(5)+","+t.lng.toFixed(5))) return;
    points.push({id:"seed_truffle_"+(i+1), name:t.name, lat:t.lat, lng:t.lng,
      note:"موقع فقع منشور - موسمي يعتمد على المطر", cat:"فقع", ts:Date.now()});
  });
  store("qa_points", points);
  store("qa_seeded_truffle_v1", true);
}
/* v1.4: 16 موقع فقع جديد — علم مستقل عشان الترقية تضيف الجديد فقط
   بدون تكرار وبدون إحياء أي موقع حذفه المستخدم من الستة الأولى. */
if(!store("qa_seeded_truffle_v2")){
  const seen = new Set(points.map(p=>p.name+"|"+p.lat.toFixed(5)+","+p.lng.toFixed(5)));
  const seenCoord = new Set(points.map(p=>p.lat.toFixed(5)+","+p.lng.toFixed(5)));
  TRUFFLE_SPOTS.slice(6).forEach((t,i)=>{
    const key=t.name+"|"+t.lat.toFixed(5)+","+t.lng.toFixed(5);
    if(seen.has(key) || seenCoord.has(t.lat.toFixed(5)+","+t.lng.toFixed(5))) return;
    points.push({id:"seed_truffle2_"+(i+1), name:t.name, lat:t.lat, lng:t.lng,
      note:"موقع فقع منشور - موسمي يعتمد على المطر", cat:"فقع", ts:Date.now()});
  });
  store("qa_points", points);
  store("qa_seeded_truffle_v2", true);
}
let layerOn=Object.assign({landmarks:true,tracks:true,power:true,water:true,fuel:true,caves:true,poi:true,truffle:true},store("qa_layerOn")||{});
let myPos=null,myAcc=0,myAlt=null,mySpeed=null,myHeading=null,courseAt=0,lastCourse=null,lastFixAt=0,gpsFix=false,sats=[0,0];
const PRESETS = [
  {id:"dammam", name:"الدمام / الخبر", lat:26.42, lng:50.10},
  {id:"jubail", name:"الجبيل", lat:27.01, lng:49.65},
  {id:"ahsa", name:"الأحساء", lat:25.38, lng:49.59},
  {id:"nairiyah", name:"النعيرية", lat:27.47, lng:48.48},
  {id:"khafji", name:"الخفجي", lat:28.43, lng:48.49},
  {id:"hafr", name:"حفر الباطن", lat:28.43, lng:45.97},
  {id:"kuwaitcity", name:"مدينة الكويت", lat:29.38, lng:47.99},
  {id:"kuwaitdesert", name:"بر الكويت / الجهراء", lat:29.34, lng:47.35},
  {id:"myloc", name:"حول موقعي", lat:null, lng:null}
];
const CATS={"عام":"📍","سيارتي":"🚙","مخيم":"⛺","عزبة":"🏠","فقع":"🍄","ماء":"💧","حلال":"🐑","صيد":"🦅","بنزين":"⛽","معلم":"⛰️","غرز":"🛑","شبك":"🚧","خطر":"⚠️"};
const DANGER=["غرز","شبك","خطر"];
const catIcon=c=>CATS[c]||"📍";

/* ===== الخريطة ===== */
L.Popup.mergeOptions({maxWidth:235,autoPanPaddingTopLeft:[62,12],autoPanPaddingBottomRight:[62,150]});
const map=L.map("map",{preferCanvas:true,zoomControl:false,attributionControl:false,maxZoom:19}).setView([27.6,48.6],7);
const BASES={
  osm:{name:"شوارع",url:"https://tile.openstreetmap.org/{z}/{x}/{y}.png",nz:19,attr:"© OpenStreetMap"},
  sat:{name:"قمر صناعي",url:"https://tiles.maps.eox.at/wmts/1.0.0/s2cloudless-2024_3857/default/g/{z}/{y}/{x}.jpg",nz:14,attr:"Sentinel-2 cloudless, s2maps.eu by EOX (Copernicus 2024)"},
  topo:{name:"تضاريس",url:"https://a.tile.opentopomap.org/{z}/{x}/{y}.png",nz:17,attr:"© OpenStreetMap, SRTM, OpenTopoMap (CC-BY-SA)"}
};
let baseLayer=null;
function setBase(k){
  if(!BASES[k]) k="osm"; const b=BASES[k]; if(baseLayer) map.removeLayer(baseLayer);
  baseLayer=L.tileLayer(AB?"/tile/"+k+"/{z}/{x}/{y}":b.url,{maxZoom:19,maxNativeZoom:b.nz,crossOrigin:AB?false:"anonymous"}).addTo(map); $("#attr").textContent=b.attr;
  cfg.base=k; saveCfg();
}
/* ===== دوران الخريطة مع الاتجاه =====
   الحاوية تصير مربع أكبر من الشاشة ومركزه مكان السهم، وتدور حوله. */
let rot=0, rotTo=0, rotRaf=0, RL=null;
const hup=()=>!!(cfg.follow&&cfg.head&&myPos);
const turn=(cur,to)=>cur+((to-cur)%360+540)%360-180; // أقصر لفة
function layoutMap(){
  const el=$("#map"), st=$("#stage"), w=st.clientWidth, h=st.clientHeight, b=$("#bottom"), land=w>h;
  if(!hup()){ if(RL){ RL=null; el.style.cssText=""; rot=rotTo=0; paintRot(); document.body.classList.remove("rot"); L.Popup.prototype.options.autoPan=true; map.dragging.enable(); map.options.touchZoom=map.options.scrollWheelZoom=map.options.doubleClickZoom=true; map.invalidateSize({pan:false}); if(myPos) map.setView(myPos,map.getZoom(),{animate:false}); } return; }
  const x=Math.round(w/2), y=Math.round(Math.max(h*.3,Math.min(h*.72,h-b.offsetHeight-(land?34:60))));
  if(RL&&RL.w===w&&RL.h===h&&Math.abs(RL.x-x)<14&&Math.abs(RL.y-y)<14) return;
  const R=Math.ceil(Math.hypot(Math.max(x,w-x),Math.max(y,h-y))), first=!RL; RL={x,y,w,h,R};
  el.style.cssText="right:auto;bottom:auto;left:"+(x-R)+"px;top:"+(y-R)+"px;width:"+2*R+"px;height:"+2*R+"px;transform:rotate("+rot+"deg)";
  if(first){ document.body.classList.add("rot"); L.Popup.prototype.options.autoPan=false; map.dragging.disable(); map.options.touchZoom=map.options.scrollWheelZoom=map.options.doubleClickZoom="center"; }
  map.invalidateSize({pan:false}); map.setView(myPos,map.getZoom(),{animate:false});
}
function paintRot(){ const el=$("#map"); el.style.transform=RL?"rotate("+rot.toFixed(2)+"deg)":""; el.style.setProperty("--nr",(-rot).toFixed(2)+"deg"); $("#btnFollow svg").style.transform="rotate("+rot.toFixed(1)+"deg)"; }
function spin(){ rotRaf=0; if(!RL) return; const d=rotTo-rot; if(Math.abs(d)<.4){ rot=rotTo; paintRot(); return; } rot+=d*.16; paintRot(); rotRaf=requestAnimationFrame(spin); }
function aim(){ if(!RL||myHeading==null) return; rotTo=turn(rot,-myHeading); if(!rotRaf) rotRaf=requestAnimationFrame(spin); }
const _mp=map.mouseEventToContainerPoint;
map.mouseEventToContainerPoint=function(e){ if(!RL) return _mp.call(this,e); const s=$("#stage").getBoundingClientRect(), a=-rot*RAD, dx=e.clientX-s.left-RL.x, dy=e.clientY-s.top-RL.y; return L.point(RL.R+dx*Math.cos(a)-dy*Math.sin(a),RL.R+dx*Math.sin(a)+dy*Math.cos(a)); };
/* السحب بالإصبع يوقف المتابعة ويرجع الشمال فوق */
let dragFrom=null;
$("#map").addEventListener("pointerdown",e=>{ dragFrom=RL&&e.isPrimary?[e.clientX,e.clientY]:null; },true);
$("#map").addEventListener("pointerdown",e=>{ if(!e.isPrimary) dragFrom=null; },true);
window.addEventListener("pointermove",e=>{ if(dragFrom&&RL&&e.isPrimary&&Math.hypot(e.clientX-dragFrom[0],e.clientY-dragFrom[1])>28){ dragFrom=null; setFollow(false,true); relAt=Date.now(); status("حرّك الخريطة براحتك. أرجعها لاتجاهك بعد 20 ثانية وأنت ماشي، أو اضغط البوصلة"); } });
window.addEventListener("pointerup",()=>dragFrom=null); window.addEventListener("pointercancel",()=>dragFrom=null);
function focus(p,z,anim){ // يوسط الموقع في الجزء الظاهر فوق اللوحات
  layoutMap(); const zz=z||map.getZoom(); if(RL){ map.setView(p,zz,{animate:!!anim}); return; }
  const b=$("#bottom"), off=[0,Math.min(b.offsetHeight,map.getSize().y*.7)/2];
  map.setView(map.unproject(map.project(p,zz).add(off),zz),zz,{animate:!!anim});
}
function fit(b){ if(RL) return; const h=$("#bottom"); map.fitBounds(b,{paddingTopLeft:[60,30],paddingBottomRight:[60,Math.min(h.offsetHeight,map.getSize().y*.6)+20],maxZoom:16}); }
function viewBounds(){ if(!RL) return map.getBounds(); const st=$("#stage"), c=map.project(myPos), q=[st.clientWidth/2,st.clientHeight/2]; return L.latLngBounds(map.unproject(c.subtract(q)),map.unproject(c.add(q))); }
setInterval(()=>{ if(RL&&myPos&&!map._animatingZoom&&map.latLngToContainerPoint(myPos).distanceTo([RL.R,RL.R])>3) map.setView(myPos,map.getZoom(),{animate:false}); },1200);
map.on("zoomend",()=>{ if(RL&&myPos) map.setView(myPos,map.getZoom(),{animate:false}); }); // السهم يثبت مكانه بعد أي تقريب
if(window.ResizeObserver) new ResizeObserver(()=>{ if(RL) layoutMap(); }).observe($("#bottom"));
const groups={}; ["landmarks","tracks","power","water","fuel","caves","poi","truffle","routes","points","recording","guide","gfuel","tool","find","me"].forEach(k=>groups[k]=L.layerGroup().addTo(map));
const COLORS = {landmarks:"#8a5a00", tracks:"#b3541e", power:"#6a3fb5", water:"#0b6fa4",
  fuel:"#c0392b", caves:"#4a2c14", poi:"#0e7a5f"};
const LAYER_KEYS = ["landmarks","tracks","power","water","fuel","caves","poi"];
const LAYER_FALLBACK = {landmarks:"معلم صحراوي", water:"عدّ مياه / بئر", power:"عمود/برج كهرباء",
  fuel:"محطة بنزين", caves:"دحل / كهف", poi:"نقطة اهتمام"};
const LAYER_EMOJI = {fuel:"⛽", caves:"🕳️", poi:"📌", water:"💧", landmarks:"⛰️"};
/* Electricity pole/tower shape icon (SVG) so poles are distinguishable from dots */
const POLE_SVG = '<svg width="11" height="15" viewBox="0 0 18 24" xmlns="http://www.w3.org/2000/svg">'
  + '<path d="M9 1 L4 23 M9 1 L14 23 M2 6 H16 M4 11 H14 M5.5 16 H12.5 M6 8 L12 13 M12 8 L6 13" '
  + 'stroke="#6a3fb5" stroke-width="1.6" fill="none" stroke-linecap="round" opacity="0.75"/></svg>';
const poleIcon = L.divIcon({className:"pole-icon", html:'<div class="up">'+POLE_SVG+"</div>", iconSize:[11,15], iconAnchor:[6,14]});
function fuelIcon(){
  return L.divIcon({className:"", html:'<div class="up fuel-icon">⛽</div>',
    iconSize:[19,19], iconAnchor:[10,10]});
}
function emojiIcon(emoji){
  return L.divIcon({className:"", html:'<div class="up poi-icon">'+emoji+"</div>",
    iconSize:[26,26], iconAnchor:[13,13]});
}
/* ---------- layers (Overpass) ---------- */
function overpassQuery(lat,lng,r){
  const a = "(around:"+r+","+lat+","+lng+")";
  return "[out:json][timeout:90];("
    + 'node["natural"~"^(peak|dune|rock|stone|cliff|saddle)$"]'+a+";"
    + 'node["place"~"^(locality|isolated_dwelling|hamlet)$"]'+a+";"
    + 'node["historic"]'+a+";"
    + 'way["highway"~"^(track|path)$"]'+a+";"
    + 'node["power"~"^(pole|tower)$"]'+a+";"
    + 'way["power"~"^(line|minor_line)$"]'+a+";"
    /* عدود المياه: آبار وعيون وخزانات ومياه شرب */
    + 'node["natural"~"^(spring|waterhole)$"]'+a+";"
    + 'node["man_made"~"^(water_well|water_tower|water_tap|reservoir_covered)$"]'+a+";"
    + 'node["amenity"~"^(drinking_water|watering_place)$"]'+a+";"
    + 'node["waterway"~"^(waterfall|dam|weir)$"]'+a+";"
    /* محطات البنزين */
    + 'node["amenity"="fuel"]'+a+";"
    + 'way["amenity"="fuel"]'+a+";"
    /* الدحول والكهوف */
    + 'node["natural"~"^(cave_entrance|sinkhole)$"]'+a+";"
    + 'way["natural"~"^(cave_entrance|sinkhole)$"]'+a+";"
    + 'node["man_made"="adit"]'+a+";"
    /* نقاط اهتمام برية: مخيمات، استراحات، مطلات، آثار، أبراج */
    + 'node["tourism"~"^(camp_site|picnic_site|viewpoint|museum|attraction)$"]'+a+";"
    + 'node["historic"~"^(archaeological_site|ruins|fort|castle|monument|tomb)$"]'+a+";"
    + 'node["leisure"~"^(picnic_table|firepit)$"]'+a+";"
    + 'node["man_made"="lighthouse"]'+a+";"
    + 'node["man_made"="tower"]["name"]'+a+";"
    + ");out center tags geom;";
}
function classify(el){
  const t = el.tags||{};
  if(t.amenity==="fuel") return "fuel";
  if(t.natural==="cave_entrance"||t.natural==="sinkhole"||t.man_made==="adit") return "caves";
  if(t.power) return "power";
  if(t.highway==="track"||t.highway==="path") return "tracks";
  if(t.natural==="spring"||t.natural==="waterhole"||t.man_made==="water_well"||
     t.man_made==="water_tower"||t.man_made==="water_tap"||t.man_made==="reservoir_covered"||
     t.amenity==="drinking_water"||t.amenity==="watering_place"||
     t.waterway==="waterfall"||t.waterway==="dam"||t.waterway==="weir") return "water";
  if(["camp_site","picnic_site","viewpoint","museum","attraction"].indexOf(t.tourism)>=0 ||
     ["archaeological_site","ruins","fort","castle","monument","tomb"].indexOf(t.historic)>=0 ||
     t.leisure==="picnic_table"||t.leisure==="firepit"||
     t.man_made==="lighthouse"||t.man_made==="tower") return "poi";
  return "landmarks";
}
function simplify(data){
  // data: Overpass JSON -> compact per-layer arrays for cache + render
  const out = {landmarks:[], tracks:[], power:[], water:[], fuel:[], caves:[], poi:[]};
  const seenEl = new Set();
  for(const el of (data.elements||[])){
    const elKey = el.type+"/"+el.id;
    if(seenEl.has(elKey)) continue; seenEl.add(elKey);
    const kind = classify(el);
    const t = el.tags||{};
    const name = t["name:ar"]||t.name||"";
    if(el.type==="node" && el.lat!=null){
      out[kind].push({p:[el.lat,el.lon], n:name, k:(t.power||t.natural||t.amenity||t.man_made||"")});
    } else if(el.type==="way" && el.geometry && el.geometry.length){
      const line = el.geometry.map(g=>[g.lat,g.lon]);
      if(kind==="tracks"||kind==="power") out[kind].push({l:line, n:name});
      else { const a=line.map(q=>q[0]), b=line.map(q=>q[1]); out[kind].push({p:[(Math.min(...a)+Math.max(...a))/2,(Math.min(...b)+Math.max(...b))/2], n:name}); }
    }
  }
  return out;
}
/* نافذة معلومات موحدة. الأزرار تشتغل عن طريق data-do */
const spots=new Map(); let spotN=0;
function spotHtml(o){
  const k="s"+(++spotN); spots.set(k,o); if(spots.size>400) spots.delete(spots.keys().next().value);
  let h="<b>"+esc(o.name)+"</b>"+(o.note?"<br>"+esc(o.note):"")+'<br><span dir="ltr" data-do="fmt" data-k="'+k+'" style="text-decoration:underline dotted;cursor:pointer">'+esc(fmtCoord(o.lat,o.lng,cfg.fmt))+"</span>";
  if(myPos) h+="<br>يبعد عنك "+fmtDist(haversine(myPos,[o.lat,o.lng]))+" "+bearing(myPos,[o.lat,o.lng]);
  return h+'<br><button data-do="nav" data-k="'+k+'" class="primary">🧭 اذهب إلى</button>'
    +(o.id?'<button data-do="edit" data-k="'+k+'">تعديل</button>':'<button data-do="save" data-k="'+k+'">حفظ عندي</button>')
    +'<button data-do="share" data-k="'+k+'">إرسال</button><button data-do="rain" data-k="'+k+'">🌧️ المطر</button>';
}
document.addEventListener("click",e=>{
  const b=e.target.closest("[data-do]"); if(!b) return; const o=spots.get(b.dataset.k); if(!o) return;
  const d=b.dataset.do;
  if(d==="nav"){ map.closePopup(); goTo(o.lat,o.lng,o.name); }
  if(d==="save"){ addPoint(o.lat,o.lng,o.name,"من طبقات الصحراء",o.cat||"معلم"); map.closePopup(); status("انحفظت «"+o.name+"» في نقاطك"); }
  if(d==="edit"){ map.closePopup(); editPoint(o.id); }
  if(d==="share") sharePlace(o); if(d==="fmt") coordSheet(o);
  if(d==="rain"){ map.closePopup(); rainFor(o); }
});
const pop=o=>()=>spotHtml(o);
async function copyText(t){ let y=false; if(AB) y=AB.clipSet(t); else try{ await navigator.clipboard.writeText(t); y=true; }catch(e){} status(y?"انسخت: "+t:t,y?3500:9000); }
/* كل صيغ الإحداثيات لمكان واحد، واللمس ينسخ */
function coordSheet(o){ sheet("<h2>📐 "+esc(o.name||"الإحداثيات")+'</h2><p class="counts">المس أي صيغة تنسخها. ★ هي المستخدمة في البرنامج.</p>'+FORMATS.map(f=>'<div class="item" data-c="'+f[0]+'" style="cursor:pointer;padding:9px 12px"><div class="meta" style="margin:0">'+(cfg.fmt===f[0]?"★ ":"")+esc(f[1])+'</div><div class="name" dir="ltr" style="text-align:left;font-size:16px">'+esc(fmtCoord(o.lat,o.lng,f[0]))+"</div></div>").join("")+'<button id="cX" style="width:100%">إغلاق</button>',box=>{ box.querySelector("#cX").onclick=closeSheet; box.querySelectorAll("[data-c]").forEach(x=>x.onclick=()=>copyText(fmtCoord(o.lat,o.lng,x.dataset.c))); }); }

let currentLayers=null,currentLabel="";
function renderLayers(){
  for(const k of LAYER_KEYS) groups[k].clearLayers();
  updateCounts(); if(!currentLayers) return;
  const zoom=map.getZoom();
  for(const k of LAYER_KEYS){
    if(!layerOn[k]) continue;
    for(const f of currentLayers[k]||[]){
      if(f.l){ L.polyline(f.l,{color:COLORS[k],weight:k==="tracks"?2.5:1,opacity:k==="tracks"?.85:.35}).bindPopup(esc(f.n||(k==="tracks"?"خط بري":"خط كهرباء"))).addTo(groups[k]); continue; }
      if(!f.p) continue;
      const label=f.n||LAYER_FALLBACK[k]||"نقطة"; let m;
      if(k==="power"){ if(zoom<11) continue;
        m=zoom>=13?L.marker(f.p,{icon:poleIcon,opacity:.55}):L.circleMarker(f.p,{radius:1.6,color:COLORS[k],weight:.6,opacity:.4,fillColor:COLORS[k],fillOpacity:.35});
      } else if(k==="fuel") m=L.marker(f.p,{icon:fuelIcon(),opacity:.85});
      else if(k==="caves"||k==="poi") m=L.marker(f.p,{icon:emojiIcon(LAYER_EMOJI[k])});
      else m=L.circleMarker(f.p,{radius:f.n?6:4,color:COLORS[k],weight:1.5,fillColor:COLORS[k],fillOpacity:.75});
      m.bindPopup(pop({name:label,lat:f.p[0],lng:f.p[1]})).addTo(groups[k]);
    }
  }
}
let lastBucket="";
map.on("zoomend",()=>{ const z=map.getZoom(), b=(z<11?"a":z<13?"b":"c"); if(b!==lastBucket){ lastBucket=b; if(currentLayers&&layerOn.power) renderLayers(); } });
let lastLab=null;
map.on("zoomend",()=>{ const l=map.getZoom()>=9; if(l!==lastLab){ lastLab=l; drawPoints(); drawRoutes(); } });
function updateCounts(){
  const el=$("#layerCounts"); if(!el) return;
  if(!currentLayers){ el.textContent="ما فيه طبقات محمّلة. اختر منطقة واضغط «تحديث الطبقات»."; return; }
  const c=k=>(currentLayers[k]||[]).length;
  el.innerHTML="المنطقة: <b>"+esc(currentLabel)+"</b><br>معالم "+c("landmarks")+"، خطوط برية "+c("tracks")+"، كهرباء "+c("power")+"، عدود "+c("water")+"، بنزين "+c("fuel")+"، دحول "+c("caves")+"، نقاط اهتمام "+c("poi");
}
async function fetchLayers(preset, radius, quiet){
  let lat=preset.lat, lng=preset.lng;
  if(preset.id==="myloc"){
    if(!myPos){ const p=await locate(false); if(!p) throw new Error("ما قدرت أحدد موقعك"); }
    lat=myPos[0]; lng=myPos[1];
  }
  const cacheKey = "qa_layers_"+preset.id+"_"+radius;
  if(!navigator.onLine){
    const cached = store(cacheKey);
    if(cached) return {data:cached, fromCache:true, lat, lng};
    throw new Error("ما فيه إنترنت، وهذي المنطقة ما تحمّلت من قبل");
  }
  const res = await fetch("https://overpass-api.de/api/interpreter", {
    method:"POST",
    headers:{"Content-Type":"application/x-www-form-urlencoded"},
    body:"data="+encodeURIComponent(overpassQuery(lat,lng,radius))
  });
  if(!res.ok) throw new Error("خدمة الخرائط ردت بخطأ "+res.status);
  const json = await res.json();
  const data = simplify(json);
  if(!store(cacheKey, data)){
    // quota: cache a lighter copy without power line geometry detail
    const light = JSON.parse(JSON.stringify(data));
    light.power = light.power.filter(f=>f.p);
    store(cacheKey, light);
  }
  return {data, fromCache:false, lat, lng};
}
async function loadSelected(quiet){
  const last = store("qa_lastPreset") || {};
  const preset = PRESETS.find(p=>p.id===($("#preset")?$("#preset").value:last.id)) || PRESETS[0];
  const radius = $("#radius") ? parseInt($("#radius").value,10) : last.radius || 30000;
  if(!quiet) status("جارٍ تحميل طبقات "+preset.name+"…", 0);
  try{
    const r = await fetchLayers(preset, radius, quiet);
    currentLayers = r.data;
    currentLabel = preset.name+" "+(radius/1000)+" كم"+(r.fromCache?" (محفوظة على الجهاز)":"");
    store("qa_lastPreset", {id:preset.id, radius});
    renderLayers();
    if(!quiet) status("تم: "+currentLabel);
    return true;
  }catch(e){
    // fall back to any cached copy for this preset
    const cached = store("qa_layers_"+preset.id+"_"+radius);
    if(cached){
      currentLayers=cached; currentLabel=preset.name+" (محفوظة على الجهاز)";
      renderLayers();
      if(!quiet) status("تعذّر التحديث، أعرض المحفوظة: "+e.message);
      return true;
    }
    if(!quiet) status("تعذّر تحميل الطبقات: "+e.message);
    return false;
  }
}
async function prepareOffline(){
  status("جارٍ تجهيز الجهاز بدون إنترنت: تحميل طبقات كل المناطق…", 0);
  let ok=0, fail=[];
  for(const preset of PRESETS){
    if(preset.id==="myloc") continue;
    try{ await fetchLayers(preset, 30000, true); ok++; status("تم تحميل "+preset.name+" ("+ok+")…", 0); }
    catch(e){ fail.push(preset.name); }
  }
  status(fail.length
    ? "جهزت "+ok+" مناطق، وتعذّر: "+fail.join("، ")+". جرّب مرة ثانية وأنت متصل."
    : "تم تجهيز الجهاز: طبقات الشرقية والكويت محفوظة وتظهر بدون إنترنت.", 8000);
  loadSelected(true);
}
const TRUFFLE_AREAS = [
  {name:"منطقة فقع عامة: بر حفر الباطن والدبدبة", lat:28.43, lng:45.97, r:45000,
   note:"أشهر منابت الفقع في الشرقية حسب التقارير المنشورة. انتبه: أجزاء من الدبدبة على الشريط الحدودي المحظور، لا تقترب من الحدود."},
  {name:"منطقة فقع عامة: بر الخفجي والسفانية", lat:28.43, lng:48.49, r:35000,
   note:"سهول الخفجي تخرج الفقع في بعض المواسم حسب التقارير المنشورة."},
  {name:"منطقة فقع عامة: بر النعيرية", lat:27.47, lng:48.48, r:40000,
   note:"المناطق البرية التابعة للنعيرية من منابت الفقع المشهورة حسب التقارير المنشورة."}
];
function renderTruffle(){
  groups.truffle.clearLayers(); if(!layerOn.truffle) return;
  for(const a of TRUFFLE_AREAS){
    L.circle([a.lat,a.lng],{radius:a.r,color:"#7a4a12",weight:2,dashArray:"8 6",fillColor:"#d9a441",fillOpacity:.1,interactive:false}).addTo(groups.truffle);
    L.marker([a.lat,a.lng],{icon:emojiIcon("🍄")}).bindPopup(pop({name:a.name,lat:a.lat,lng:a.lng,note:a.note+" الظهور موسمي ويعتمد على مطر الوسم.",cat:"فقع"})).addTo(groups.truffle);
  }
  const mine=new Set(points.map(p=>p.lat.toFixed(4)+p.lng.toFixed(4)));
  for(const t of TRUFFLE_SPOTS) if(!mine.has(t.lat.toFixed(4)+t.lng.toFixed(4)))
    L.marker([t.lat,t.lng],{icon:emojiIcon("🍄")}).bindPopup(pop({name:t.name,lat:t.lat,lng:t.lng,note:"موقع منشور، موسمي وما هو مضمون.",cat:"فقع"})).addTo(groups.truffle);
}

/* ===== نوافذ الإدخال ===== */
let sheetClose=null;
function sheet(html,onOpen){ closeSheet(); const s=$("#sheet"); s.firstElementChild.innerHTML=html; s.classList.add("open"); s.firstElementChild.scrollTop=0; if(onOpen) onOpen(s.firstElementChild); }
function closeSheet(){ const s=$("#sheet"); if(!s.classList.contains("open")) return false; s.classList.remove("open"); const f=sheetClose; sheetClose=null; if(f) f(); return true; }
$("#sheet").onclick=e=>{ if(e.target.id==="sheet") closeSheet(); };
function choose(title,text,btns){ return new Promise(res=>{
  sheet("<h2>"+esc(title)+"</h2>"+(text?"<p>"+esc(text)+"</p>":"")+'<div class="row" style="flex-direction:column;align-items:stretch">'+btns.map((b,i)=>'<button data-i="'+i+'" class="'+(b[2]||"")+'">'+esc(b[0])+"</button>").join("")+"</div>",
    box=>{ sheetClose=()=>res(null); box.querySelectorAll("[data-i]").forEach(x=>x.onclick=()=>{ sheetClose=null; closeSheet(); res(btns[+x.dataset.i][1]); }); });
}); }
const sure=(t,x,yes)=>choose(t,x,[[yes||"نعم",true,"danger"],["رجوع",false]]);
function askText(title,val,ok){ return new Promise(res=>{
  sheet("<h2>"+esc(title)+'</h2><input id="askI"><div class="row"><button class="primary" id="askY">'+(ok||"حفظ")+'</button><button id="askN">رجوع</button></div>',box=>{
    sheetClose=()=>res(null); const i=box.querySelector("#askI"); i.value=val||"";
    box.querySelector("#askY").onclick=()=>{ sheetClose=null; closeSheet(); res(i.value.trim()||val||""); }; box.querySelector("#askN").onclick=closeSheet; });
}); }

/* ===== النقاط ===== */
function savePoints(){ if(!store("qa_points",points)) status("تنبيه: ما قدرت أحفظ، تأكد من مساحة الجوال",9000); drawPoints(); renderTruffle(); listPoints(); pushZones(); }
function addPoint(lat,lng,name,note,cat,extra){ const p=Object.assign({id:uid(),lat,lng,name:name||"نقطة",note:note||"",cat:cat||"عام",ts:Date.now()},extra||{}); if(DANGER.includes(p.cat)&&p.alert==null) p.alert=300; points.unshift(p); savePoints(); return p; }
function drawPoints(){
  groups.points.clearLayers(); const lab=cfg.labels&&map.getZoom()>=9;
  for(const p of points){ if(p.hidden) continue;
    const m=L.marker([p.lat,p.lng],{icon:L.divIcon({className:"",html:'<div class="up tip"><div class="pin'+(p.alert?" alert":"")+'"><i>'+catIcon(p.cat)+"</i></div></div>",iconSize:[30,30],iconAnchor:[15,35],popupAnchor:[0,-30]})});
    if(lab) m.bindTooltip('<span class="pin-label">'+esc(p.name)+'</span>',{permanent:true,direction:"top",offset:[0,-34],className:"lab"});
    m.bindPopup(pop(p)).addTo(groups.points);
  }
}
let pq="",pcat="",psort="near";
function listPoints(){
  const box=$("#pointsList"); if(!box) return;
  let a=points.filter(p=>(!pcat||p.cat===pcat)&&(!pq||norm(p.name+" "+p.note).includes(norm(pq))));
  if(psort==="near"&&myPos) a=a.map(p=>[haversine(myPos,[p.lat,p.lng]),p]).sort((x,y)=>x[0]-y[0]).map(x=>x[1]);
  if(psort==="name") a=a.slice().sort((x,y)=>x.name.localeCompare(y.name,"ar"));
  box.innerHTML=a.length?a.map(p=>'<div class="item'+(p.hidden?" is-hidden":"")+'"><div class="name">'+catIcon(p.cat)+" "+esc(p.name)+(p.hidden?" (مخفية)":"")+'</div><div class="meta">'+esc(p.cat)+(p.note?"، "+esc(p.note):"")+(p.alert?"، 🔔 تنبيه على "+p.alert+" م":"")
    +(myPos?"<br><b>"+fmtDist(haversine(myPos,[p.lat,p.lng]))+" "+bearing(myPos,[p.lat,p.lng])+"</b>":"")+'</div><div class="actions"><button data-a="nav" data-id="'+esc(p.id)+'" class="primary">🧭 اذهب</button><button data-a="show" data-id="'+esc(p.id)+'">عرض</button><button data-a="edit" data-id="'+esc(p.id)+'">تفاصيل</button></div></div>').join(""):'<p class="note">ما فيه نقاط بهذا الاختيار.</p>';
}
function editPoint(id){
  const p=points.find(x=>x.id===id); if(!p) return; let cat=p.cat; const ph=p.photo?store("ph_"+p.id):null;
  sheet("<h2>"+catIcon(p.cat)+" "+esc(p.name)+"</h2>"+(ph?'<img alt="" src="'+esc(ph)+'" style="width:100%;border-radius:14px">':"")
    +'<label>الاسم</label><input id="eN"><label>ملاحظة</label><textarea id="eT" rows="2"></textarea><label>النوع</label><div class="cats">'
    +[...new Set([...Object.keys(CATS),p.cat])].map(c=>'<button data-c="'+esc(c)+'" class="'+(c===cat?"on":"")+'">'+catIcon(c)+" "+esc(c)+"</button>").join("")
    +'</div><label>نبهني بالصوت إذا قربت منها</label><select id="eA"><option value="0">بدون تنبيه</option><option value="150">150 متر</option><option value="300">300 متر</option><option value="500">500 متر</option><option value="1000">1 كم</option></select>'
    +'<button id="eC" dir="ltr" style="width:100%;margin-top:8px">📐 '+esc(fmtCoord(p.lat,p.lng,cfg.fmt))+"</button>"
    +'<div class="row"><button class="primary" id="eS">حفظ</button><button id="eP">📷 '+(ph?"تغيير الصورة":"إضافة صورة")+'</button></div><div class="row"><button id="eH">'+(p.hidden?"إظهار":"إخفاء من الخريطة")+'</button><button id="eW">إرسال</button><button id="eR">🌧️ المطر</button><button id="eD" class="danger">حذف</button></div>',box=>{
    const q=s=>box.querySelector(s); q("#eN").value=p.name; q("#eT").value=p.note||""; q("#eA").value=String(p.alert||0);
    box.querySelectorAll("[data-c]").forEach(b=>b.onclick=()=>{ cat=b.dataset.c; box.querySelectorAll("[data-c]").forEach(x=>x.classList.toggle("on",x===b)); if(DANGER.includes(cat)&&q("#eA").value==="0") q("#eA").value="300"; });
    const take=()=>{ p.name=q("#eN").value.trim()||p.name; p.note=q("#eT").value.trim(); p.cat=cat; p.alert=+q("#eA").value; };
    q("#eS").onclick=()=>{ take(); savePoints(); closeSheet(); status("انحفظت «"+p.name+"»"); };
    q("#eH").onclick=()=>{ p.hidden=!p.hidden; savePoints(); closeSheet(); };
    q("#eW").onclick=()=>sharePlace(p); q("#eC").onclick=()=>{ take(); savePoints(); coordSheet(p); }; q("#eR").onclick=()=>rainFor(p);
    q("#eP").onclick=()=>{ take(); savePoints(); pickPhoto(p); };
    q("#eD").onclick=async()=>{ if(await sure("حذف «"+p.name+"»؟","ما تقدر ترجعها بعد الحذف.","احذفها")){ if(p.photo) unstore("ph_"+p.id); points=points.filter(x=>x!==p); savePoints(); } };
  });
}
let photoFor=null;
function pickPhoto(p){ photoFor=p; $("#photoInput").click(); }
$("#photoInput").onchange=e=>{ const f=e.target.files[0], p=photoFor; e.target.value=""; if(!f||!p) return;
  const u=URL.createObjectURL(f), im=new Image(); im.onload=()=>{ const k=Math.min(1,1280/Math.max(im.width,im.height)), c=document.createElement("canvas"); c.width=im.width*k; c.height=im.height*k; c.getContext("2d").drawImage(im,0,0,c.width,c.height); URL.revokeObjectURL(u);
    if(store("ph_"+p.id,c.toDataURL("image/jpeg",.8))){ p.photo=true; savePoints(); editPoint(p.id); } else status("ما قدرت أحفظ الصورة"); }; im.onerror=()=>status("ما قدرت أقرأ الصورة"); im.src=u; };
/* علّم مكاني بلمسة */
async function quickMark(){
  const p=myPos||await locate(false); if(!p) return; const at=p.slice();
  sheet('<h2>وش اللي هنا؟</h2><p class="counts" dir="ltr" style="text-align:center">'+esc(fmtCoord(at[0],at[1],cfg.fmt))+'</p><div class="three">'+Object.keys(CATS).map(c=>'<button data-c="'+c+'" style="padding:14px 2px"><span style="font-size:24px">'+CATS[c]+"</span><br>"+c+"</button>").join("")+"</div>",box=>box.querySelectorAll("[data-c]").forEach(b=>b.onclick=()=>{
    const c=b.dataset.c; closeSheet(); if(c==="سيارتي"){ parkHere(at); return; }
    const n=points.filter(x=>x.cat===c).length+1, q=addPoint(at[0],at[1],(c==="عام"?"علامة":c)+" "+n,"علّمتها "+dateStr(Date.now()),c); status(CATS[c]+" انحفظت «"+q.name+"». تعدلها من نقاطي"); }));
}
function parkHere(at){ const old=points.find(p=>p.id==="car"); if(old){ old.lat=at[0]; old.lng=at[1]; old.ts=Date.now(); old.hidden=false; savePoints(); } else addPoint(at[0],at[1],"سيارتي","آخر مكان وقفت فيه","سيارتي",{id:"car"}); status("🚙 انحفظ مكان سيارتك"); drawDock(); }
function sharePlace(o){ const t="📍 "+o.name+"\n"+o.lat.toFixed(6)+", "+o.lng.toFixed(6)+(cfg.fmt==="dec"?"":"\n"+fmtCoord(o.lat,o.lng,cfg.fmt))+"\nhttps://maps.google.com/?q="+o.lat.toFixed(6)+","+o.lng.toFixed(6); if(AB) AB.shareText(t); else if(navigator.share) navigator.share({text:t}).catch(()=>{}); else status(t,9000); }

/* ===== المسارات ===== */
const RCOL=["#0b3d2e","#d9534f","#6a3fb5","#c96a00","#0b6fa4","#b0307a"];
function saveRoutes(){ if(!store("qa_routes",routes)) status("تنبيه: ما قدرت أحفظ المسار، تأكد من مساحة الجوال",9000); drawRoutes(); listRoutes(); }
function segs(r){ const b=(r.br||[]).filter(i=>i>0), o=[]; let s=0; for(const i of b.concat(r.pts.length)){ if(i-s>1) o.push(r.pts.slice(s,i)); s=i; } return o; }
const len=r=>r.dist!=null?r.dist:(r.dist=trackStats(r).dist);
function drawRoutes(){
  groups.routes.clearLayers();
  for(const r of routes){ if(r.hidden||r.pts.length<2) continue;
    L.polyline(segs(r),{color:r.color||RCOL[0],weight:4,opacity:.9}).on("click",()=>{ if(!tool) routeSheet(r.id); }).addTo(groups.routes);
    if(cfg.labels&&map.getZoom()>=9) L.marker(r.pts[r.pts.length>>1],{interactive:false,icon:L.divIcon({className:"",html:'<div class="route-label">'+esc(r.name)+"</div>",iconSize:[0,0]})}).addTo(groups.routes);
  }
}
let rq="";
function listRoutes(){
  const box=$("#routesList"); if(!box) return; const a=routes.filter(r=>!rq||norm(r.name).includes(norm(rq)));
  box.innerHTML=a.length?a.map(r=>'<div class="item'+(r.hidden?" is-hidden":"")+'"><div class="name"><span class="dot" style="background:'+esc(r.color||RCOL[0])+'"></span>'+esc(r.name)+(r.hidden?" (مخفي)":"")+'</div><div class="meta">'+fmtDist(len(r))+(r.tm&&r.tm.length>1?"، "+fmtDur(r.tm[r.tm.length-1]-r.tm[0]):"")+"، "+dateStr(r.ts)
    +(myPos?"، أوله يبعد "+fmtDist(haversine(myPos,r.pts[0])):"")+'</div><div class="actions"><button data-a="go" data-id="'+esc(r.id)+'" class="primary">🧭 امش عليه</button><button data-a="show" data-id="'+esc(r.id)+'">عرض</button><button data-a="more" data-id="'+esc(r.id)+'">تفاصيل</button></div></div>').join(""):'<p class="note">ما فيه مسارات. سجل مسارك من الزر الأحمر في الخريطة، أو استورد ملف.</p>';
}
function profile(r,st){
  const H=[],V=[]; r.pts.forEach((p,i)=>{ if(r.ele&&r.ele[i]!=null) H.push([st.d[i],r.ele[i]]); if(r.spd&&r.spd[i]!=null) V.push([st.d[i],r.spd[i]*3.6]); });
  const one=(a,c,t,u)=>{ if(a.length<5||!st.dist) return ""; let lo=Infinity,hi=-Infinity; a.forEach(x=>{ lo=Math.min(lo,x[1]); hi=Math.max(hi,x[1]); }); const pad=u==="م"?Math.max(0,(20-(hi-lo))/2):0; const l=lo-pad,h=Math.max(hi+pad,l+1), step=Math.ceil(a.length/300);
    const pts=a.filter((x,i)=>i%step===0||i===a.length-1).map(x=>(x[0]/st.dist*300).toFixed(1)+","+(92-(x[1]-l)/(h-l)*80).toFixed(1));
    return '<label>'+t+'</label><svg class="prof" viewBox="0 0 300 100" preserveAspectRatio="none" direction="ltr"><polygon points="0,100 '+pts.join(" ")+' 300,100" fill="'+c+'" opacity=".22"/><polyline points="'+pts.join(" ")+'" fill="none" stroke="'+c+'" stroke-width="2" vector-effect="non-scaling-stroke"/></svg><div class="meta counts">من '+Math.round(lo)+" إلى "+Math.round(hi)+" "+u+"، البداية يسار</div>"; };
  return one(H,"#8a5a00","الارتفاع على طول المسار","م")+one(V,"#1a73e8","السرعة على طول المسار","كم/س");
}
function routeSheet(id){
  const r=routes.find(x=>x.id===id); if(!r) return; const st=trackStats(r), kv=(a,b)=>'<div class="kv"><span>'+a+"</span><b>"+b+"</b></div>";
  sheet("<h2>🛤️ "+esc(r.name)+'</h2><div class="row"><button class="go" id="rF">🧭 امش عليه</button><button class="primary" id="rB">↩️ بالعكس</button></div>'
    +kv("المسافة",fmtDist(st.dist))+(st.dur?kv("المدة كاملة",fmtDur(st.dur))+kv("وقت الحركة",fmtDur(st.move))+kv("متوسط السرعة وأنت تمشي",Math.round(st.avg*3.6)+" كم/س")+kv("أعلى سرعة",Math.round(st.max*3.6)+" كم/س"):"")
    +(st.lo!=null?kv("الارتفاع",Math.round(st.lo)+" إلى "+Math.round(st.hi)+" م")+kv("مجموع الطلوع",Math.round(st.up)+" م"):"")+kv("التاريخ",dateStr(r.ts))+profile(r,st)
    +'<label>لون الخط</label><div class="row">'+RCOL.map(c=>'<button data-col="'+c+'" aria-label="لون" style="background:'+c+";height:38px;"+((r.color||RCOL[0])===c?"outline:3px solid #e8b34b;outline-offset:2px":"")+'"></button>').join("")
    +'</div><div class="two"><button id="rS">📤 إرسال GPX</button><button id="rK">🚘 كار بلاي</button><button id="rO">⬇️ صور القمر على الخط</button><button id="rT">✂️ قص المسار</button><button id="rN">✏️ تغيير الاسم</button><button id="rH">'+(r.hidden?"👁️ إظهار":"🙈 إخفاء")+'</button><button id="rD" class="danger">حذف</button></div>',box=>{
    const q=s=>box.querySelector(s); q("#rF").onclick=()=>followRoute(r,false); q("#rB").onclick=()=>followRoute(r,true);
    box.querySelectorAll("[data-col]").forEach(b=>b.onclick=()=>{ r.color=b.dataset.col; saveRoutes(); routeSheet(id); });
    q("#rS").onclick=()=>shareRoute(r); q("#rK").onclick=()=>carSheet(r); q("#rO").onclick=()=>dlAsk(tilesAlong(r.pts,9,14),"صور القمر على طول «"+r.name+"»"); q("#rT").onclick=()=>{ closeSheet(); trimTool(r); };
    q("#rN").onclick=async()=>{ const n=await askText("اسم المسار",r.name); if(n){ r.name=n; saveRoutes(); } };
    q("#rH").onclick=()=>{ r.hidden=!r.hidden; saveRoutes(); closeSheet(); };
    q("#rD").onclick=async()=>{ if(await sure("حذف مسار «"+r.name+"»؟","ما تقدر ترجعه بعد الحذف.","احذفه")){ routes=routes.filter(x=>x!==r); saveRoutes(); } };
  });
}
function followRoute(r,rev){ const p=r.pts.slice(); if(rev) p.reverse(); startGuide(p,(rev?"راجع على: ":"")+r.name); }

/* ===== التسجيل. في الجوال ينكتب كل متر على الذاكرة من خدمة الخلفية ===== */
let rec=null, recLine=null, recSt=null;
function newRec(start){ return {on:true,paused:false,start:start||Date.now(),off:0,pts:[],ele:[],tm:[],spd:[],br:[],dist:0,move:0,brk:false}; }
function recAdd(t,la,lo,e,s){
  const i=rec.pts.length, p=[la,lo]; if(!AB&&i&&t-rec.tm[i-1]>90&&haversine(rec.pts[i-1],p)>150&&!rec.brk){ rec.brk=true; status("فيه فجوة "+fmtDist(haversine(rec.pts[i-1],p))+" ما تسجلت لأن التطبيق كان مقفل",9000); }
  if(rec.brk){ if(i) rec.br.push(i); rec.brk=false; } else if(i){ const d=haversine(rec.pts[i-1],p), dt=t-rec.tm[i-1]; rec.dist+=d; if(dt>0&&dt<120&&d/dt>.4) rec.move+=dt; }
  rec.pts.push(p); rec.ele.push(e); rec.tm.push(t); rec.spd.push(s);
}
function recPull(){
  if(!rec||!AB) return; const s=AB.recRead(rec.off); if(!s) return; rec.off+=s.length;
  for(const l of s.split("\n")){ if(!l) continue; if(l==="B"){ rec.brk=true; continue; } const f=l.split(","); const la=+f[1],lo=+f[2]; if(f.length<5||isNaN(la)||isNaN(lo)) continue; recAdd(+f[0],la,lo,f[3]===""?null:+f[3],f[4]===""?null:+f[4]); }
  drawRec();
}
function drawRec(){ if(!rec){ groups.recording.clearLayers(); recLine=null; return; } if(!recLine) recLine=L.polyline([],{color:"#e53935",weight:5}).addTo(groups.recording); recLine.setLatLngs(segs(rec)); }
async function recStart(){
  if(AB){ const s=JSON.parse(AB.recState());
    if(!s.perm){ status("التطبيق يحتاج إذن الموقع. افتح الإعدادات واسمح له",8000); AB.appSettings(); return; }
    if(!s.gps){ status("الـ GPS مقفل، شغله وارجع",8000); AB.gpsSettings(); return; }
    AB.recStart(); if(!s.battery&&!store("qa_batAsked")){ store("qa_batAsked",true); batteryHelp(); }
  } else startWebGeo();
  rec=newRec(); drawRec(); drawDock(); keepOn(); status(AB?"بدأ التسجيل. تقدر تقفل الشاشة والتسجيل يكمل":"بدأ التسجيل. خل الشاشة مفتوحة، الآيفون يوقف التسجيل إذا قفلتها أو طلعت من التطبيق",9000);
}
function batteryHelp(){ choose("خطوة مهمة للتسجيل","جوالات مثل هونر وهواوي وشاومي توقف التطبيقات إذا انقفلت الشاشة. اضغط الزر واختر «سماح» عشان ما ينقطع مسارك. وفي هونر روح بعدها لإعدادات البطارية، تشغيل التطبيقات، وخل «قاهر الصحراء 2» على الإدارة اليدوية وفعّل الخيارات الثلاثة.",[["السماح بالعمل في الخلفية",1,"primary"],["بعدين",0]]).then(v=>{ if(v) AB.askBattery(); }); }
let recKept=0; function recKeep(now){ if(!now&&Date.now()-recKept<8000) return; recKept=Date.now(); store("qa_recweb",rec); }
function recPause(){ if(!rec) return; rec.paused=!rec.paused; if(AB) AB.recPause(rec.paused); else { rec.brk=true; if(WEB) recKeep(true); } drawDock(); }
async function recStop(){
  recPull(); if(!rec) return;
  if(rec.pts.length<2){ if(await sure("ما انحفظت نقاط كافية","ما تحركت مسافة تكفي أو إشارة الـ GPS ضعيفة. تبي توقف التسجيل؟","أوقف")){ if(AB) AB.recStop(); else unstore("qa_recweb"); rec=null; drawRec(); drawDock(); } return; }
  const v=await choose("إنهاء التسجيل","سجلت "+fmtDist(rec.dist)+" في "+fmtDur(rec.tm[rec.tm.length-1]-rec.tm[0])+".",[["حفظ المسار","save","primary"],["كمّل التسجيل",null],["حذف بدون حفظ","del","danger"]]);
  if(!v) return;
  if(v==="del"&&!await sure("متأكد من الحذف؟","المسار اللي سجلته بيروح.","احذفه")) return;
  recPull(); const R=rec;
  if(v==="save"){ const r={id:uid(),name:"مسار "+dateStr(R.start)+" "+timeStr(new Date(R.start)),pts:R.pts,ele:R.ele,tm:R.tm,spd:R.spd,br:R.br,ts:R.start,dist:R.dist,color:RCOL[1]}; routes.unshift(r);
    if(!store("qa_routes",routes)){ routes.shift(); status("ما قدرت أحفظ المسار، التسجيل مستمر. فضّ مساحة وحاول مرة ثانية",9000); return; }
    drawRoutes(); listRoutes(); if(AB) AB.recStop(); else unstore("qa_recweb"); rec=null; drawRec(); drawDock();
    const n=await askText("سمّ المسار",r.name); if(n){ r.name=n; saveRoutes(); } routeSheet(r.id); tgAuto(true);
  } else { if(AB) AB.recStop(); else unstore("qa_recweb"); rec=null; drawRec(); drawDock(); }
}
/* الميزة الأهم: ارجع على نفس الخط */
function backTrack(){ recPull(); if(!rec||rec.pts.length<2){ status("ما فيه خط مسجل ترجع عليه"); return; } 
  const full=rec.pts.slice().reverse(), s=shortcut(full), L1=a=>{ let d=0; for(let i=1;i<a.length;i++) d+=haversine(a[i-1],a[i]); return d; }, saved=L1(full)-L1(s);
  startGuide(saved>150?s:full,"راجع على خطك",true); if(saved>150) status("اختصرت لك "+fmtDist(saved)+" لفات مكررة. كل الخط أرض مشيت عليها",8000); }

/* ===== الإرشاد على خط ===== */
let guide=null;
function thin(p){ const o=[p[0]]; for(let i=1;i<p.length-1;i++) if(haversine(o[o.length-1],p[i])>=8) o.push(p[i]); o.push(p[p.length-1]); return o; }
function startGuide(pts,name,back){
  closeSheet(); closePanels(); stopGuide(true); const line=thin(pts); if(line.length<2) return;
  guide={name,line,back:!!back,f:new Follower(line,cfg.off),type:"line"}; store("qa_guide",{name,line,back:!!back});
  if(AB) AB.setGuide(JSON.stringify({pts:line,off:cfg.off})); else startWebGeo();
  if(myPos) guide.f.update(myPos,myAcc);
  drawGuide(); if(!myPos) fit(L.latLngBounds(line)); setFollow(true,true); drawDock(); keepOn();
  status("اتبع السهم. إذا طلعت عن الخط أنبهك بالصوت"+(AB?" والاهتزاز حتى والشاشة مقفلة":"، وخل الشاشة مفتوحة"),7000);
}
function stopGuide(quiet){ if(!guide) return; guide=null; unstore("qa_guide"); if(AB) AB.setGuide(""); pushZones(); groups.guide.clearLayers(); groups.gfuel.clearLayers(); $("#guide").hidden=true; drawDock(); keepOn(); if(!quiet) status("أنهيت الإرشاد"); }
/* الذهاب إلى نقطة: طريق مسفلت إذا فيه نت، وإلا خط مستقيم */
async function goTo(lat,lng,name){
  closeSheet(); closePanels(); stopGuide(true); guide={type:"pt",name:name||"الوجهة",to:[lat,lng],road:null,at:0};
  if(!myPos) await locate(false); if(!guide||guide.type!=="pt") return;
  pushZones(); drawGuide(); if(!cfg.follow) fit(L.latLngBounds(myPos?[myPos,[lat,lng]]:[[lat,lng],[lat+.01,lng+.01]])); keepOn(); roadRoute();
}
function decode6(s){ const o=[]; let i=0,a=0,b=0; while(i<s.length){ for(let k=0;k<2;k++){ let sh=0,v=0,c; do{ c=s.charCodeAt(i++)-63; v|=(c&31)<<sh; sh+=5; }while(c>=32); const d=v&1?~(v>>1):v>>1; if(k) b+=d; else a+=d; } o.push([a/1e6,b/1e6]); } return o; }
async function roadFuel(g){ // كل المحطات على طول الطريق، مهما بعدت عن المنطقة المحملة
  const f=g.road, step=Math.max(400,f.total/110), p=[]; for(let d=0;d<=f.total;d+=step){ f.idx=1; p.push(f.at(d)); } p.push(f.line[f.line.length-1]); f.update(myPos,0);
  try{ const r=await fetch("https://overpass-api.de/api/interpreter",{method:"POST",headers:{"Content-Type":"application/x-www-form-urlencoded"},body:"data="+encodeURIComponent('[out:json][timeout:40];nwr["amenity"="fuel"](around:450,'+p.map(x=>x[0].toFixed(5)+","+x[1].toFixed(5)).join(",")+");out center tags;")}); if(!r.ok) return; const j=await r.json(); if(guide!==g) return;
    const k=new Follower(f.line,150); g.fuel=(j.elements||[]).map(e=>{ const la=e.lat!=null?e.lat:e.center&&e.center.lat, lo=e.lon!=null?e.lon:e.center&&e.center.lon; if(la==null) return null; k.search([la,lo],-1,Infinity); const t=e.tags||{}; return {lat:la,lng:lo,name:t["name:ar"]||t.name||t["brand:ar"]||t.brand||"محطة بنزين",togo:f.total-k.along}; }).filter(Boolean).sort((a,b)=>b.togo-a.togo);
    groups.gfuel.clearLayers(); for(const x of g.fuel) L.marker([x.lat,x.lng],{icon:fuelIcon()}).bindPopup(pop({name:x.name,lat:x.lat,lng:x.lng,cat:"بنزين"})).addTo(groups.gfuel); drawGuide(); }catch(e){} }
async function roadRoute(){
  const g=guide; if(!g||g.type!=="pt"||!myPos||!navigator.onLine||Date.now()-g.at<20000||g.busy) return; if(g.road&&haversine(g.from,myPos)<250) return; g.at=Date.now(); g.busy=true; const from=g.from=myPos.slice();
  try{ const r=await fetch("https://router.project-osrm.org/route/v1/driving/"+from[1]+","+from[0]+";"+g.to[1]+","+g.to[0]+"?overview=full&geometries=geojson"); if(!r.ok) return;
    const j=await r.json(), R=j.routes&&j.routes[0], c=R&&R.geometry.coordinates; if(guide!==g||!c||c.length<2) return;
    let line=c.map(x=>[x[1],x[0]]), dur=R.duration||0; const d0=haversine(from,line[0]);
    if(d0>30) try{ // شوارع الحي والشوارع الخاصة ما يرسمها المصدر الأول، نكملها من مصدر ثاني
      const v=await fetch("https://valhalla1.openstreetmap.de/route?json="+encodeURIComponent(JSON.stringify({locations:[{lat:from[0],lon:from[1]},{lat:line[0][0],lon:line[0][1]}],costing:"auto",directions_type:"none"}))); const k=v.ok&&await v.json(), t=k&&k.trip;
      if(t&&t.legs&&t.summary.length*1000<Math.max(2500,d0*6)){ const a=decode6(t.legs[0].shape); if(a.length>1&&haversine(a[0],from)<d0){ line=a.concat(line); dur+=t.summary.time; } }
    }catch(e){}
    if(guide!==g) return; const first=!g.road; g.road=new Follower(line,150); g.dur=dur; g.gap=haversine(line[line.length-1],g.to); drawGuide(); if(first) roadFuel(g);
  }catch(e){} finally{ g.busy=false; }
}
function drawGuide(){
  const el=$("#guide"), g=guide; if(!g){ el.hidden=true; return; } el.hidden=!!tool; groups.guide.clearLayers(); let brg=0,big="",tag="",time="",d="",fu="",off=false;
  const line=(p,o)=>L.polyline(p,o).addTo(groups.guide), spd=mySpeed>1.5?mySpeed:rec&&rec.move>60?rec.dist/rec.move:8, eta=x=>fmtDur(x)+"، "+timeStr(new Date(Date.now()+x*1000));
  if(g.type==="line"){
    const f=g.f; if(!myPos||f.near==null){ line(g.line,{color:"#1a73e8",weight:6,opacity:.85}); big="بانتظار موقعك"; }
    else {
      off=f.dist>f.off; const i=f.idx; line(g.line.slice(0,i).concat([f.near]),{color:"#7d8f87",weight:5,opacity:.7}); line([f.near].concat(g.line.slice(i)),{color:"#1a73e8",weight:7,opacity:.9});
      L.circleMarker(g.line[g.line.length-1],{radius:8,color:"#fff",weight:3,fillColor:"#1a73e8",fillOpacity:1}).addTo(groups.guide);
      if(off) line([myPos,f.near],{color:"#e53935",weight:4,dashArray:"4 9"});
      const tgt=off?f.near:f.at(f.along+Math.max(50,(mySpeed||0)*6)); brg=bearingDeg(myPos,tgt);
      if(f.arrived) big="وصلت 🎉"; else if(off){ big=fmtDist(f.dist); tag="عن الخط"; d=(f.joined?"طلعت عن الخط، ":"الخط ")+dirName(brg)+"، وبعدها "+fmtDist(f.remain); } else { big=fmtDist(f.remain); tag="على الخط"; time=eta(f.remain/spd); d="الاتجاه "+dirName(brg); }
    }
  } else {
    L.marker(g.to,{icon:L.divIcon({className:"",html:'<div class="up tip"><div class="pin" style="border-color:#1a73e8"><i>🏁</i></div></div>',iconSize:[30,30],iconAnchor:[15,35]})}).addTo(groups.guide);
    if(!myPos) big="بانتظار موقعك"; else {
      const s=haversine(myPos,g.to), dir="مباشر "+fmtDist(s); brg=bearingDeg(myPos,g.to); if(s<50) g.arrived=true;
      if(g.road){ const f=g.road; f.update(myPos,0); if(f.dist>120) roadRoute();
        line([f.near].concat(f.line.slice(f.idx)),{color:"#1a73e8",weight:6,opacity:.85}); if(f.dist>25) line([myPos,f.near],{color:"#1a73e8",weight:5,dashArray:"2 9"}); if(g.gap>150) line([f.line[f.line.length-1],g.to],{color:"#1a73e8",weight:4,dashArray:"4 9"});
        if(f.dist<60&&f.remain>80) brg=bearingDeg(myPos,f.at(f.along+Math.max(60,(mySpeed||0)*6)));
        big=fmtDist(f.remain); tag="بالطريق"; time=eta((g.dur?f.remain/f.total*g.dur:f.remain/spd)+(g.gap>150?g.gap/7:0)); d=dir+(g.gap>150?"، آخرها بر "+fmtDist(g.gap):"");
        if(f.remain<60&&g.gap>150){ big=fmtDist(s); tag="بر مباشر"; time=eta(s/spd); d="خلص الطريق، الاتجاه "+dirName(brg=bearingDeg(myPos,g.to)); }
        const n=g.fuel&&g.fuel.find(x=>x.togo<f.remain-150); if(n) fu="⛽ بعد "+fmtDist(f.remain-n.togo)+"، "; }
      else { line([myPos,g.to],{color:"#1a73e8",weight:4,opacity:.85,dashArray:"10 8"}); big=fmtDist(s); tag="مباشر"; d=dirName(brg)+(navigator.onLine?"، جاري رسم الطريق":"، بدون نت ما ينرسم الطريق"); if(mySpeed>1.5) time=eta(s/spd); }
      if(g.arrived){ big="وصلت 🎉"; tag=time=d=""; }
    }
  }
  const q=(c,t)=>{ const e=el.querySelector(c); e.textContent=t; e.hidden=!t; }; q(".t",fu+g.name); q(".big",big); q(".tag",tag); q(".time",time); q(".d",d);
  el.classList.toggle("off",off&&g.f&&g.f.joined); g.brg=brg; turnArrow();
}
function webAlert(e){ if(!WEB) return; const g=guide.f; if(e==="arrived") WEB.say("وصلت نهاية المسار",2); if(e==="back") WEB.say("رجعت على الخط",1);
  if(e==="off"||g.isOff&&Date.now()-(guide.said||0)>45000){ guide.said=Date.now(); const a=(bearingDeg(myPos,g.near)-(myHeading||0)+360)%360, m=Math.round(g.dist/10)*10; WEB.say("طلعت عن الخط، "+(a<45||a>315?"الخط قدامك":a<135?"الخط على يمينك":a<225?"الخط وراك":"الخط على يسارك")+"، "+(m<1000?m+" متر":(m/1000).toFixed(1)+" كيلو"),3); } }
function turnArrow(){ if(guide&&guide.brg!=null){ arRot=turn(arRot,guide.brg-(myHeading||0)); $("#guide .arr svg").style.transform="rotate("+Math.round(arRot)+"deg)"; } }
function pushZones(){ if(!KV) return; const z=points.filter(p=>p.alert>0).map(p=>({lat:p.lat,lng:p.lng,r:p.alert,msg:(DANGER.includes(p.cat)?"انتبه، قدامك ":"قربت من ")+p.name})); if(guide&&guide.type==="pt") z.push({lat:guide.to[0],lng:guide.to[1],r:50,msg:"وصلت "+guide.name}); KV.setZones(JSON.stringify(z)); }
function keepOn(){ if(KV) KV.keepOn(!!(cfg.keep&&(guide||cfg.car)||WEB&&rec)); }

/* ===== الموقع ===== */
let meMarker=null, accCircle=null, tickN=0;
function onFix(la,lo,acc,alt,spd,crs,t,gps){
  const p=[la,lo]; myAcc=acc||0; myAlt=alt; gpsFix=gps; lastFixAt=Date.now(); mySpeed=spd;
  if(crs!=null){ myHeading=crs; courseAt=Date.now(); lastCourse=p; } else if(!AB){ if(lastCourse&&haversine(lastCourse,p)>=10){ myHeading=bearingDeg(lastCourse,p); lastCourse=p; } else if(!lastCourse) lastCourse=p; }
  const first=!myPos; myPos=p; drawMe(); if(relAt&&spd>3&&Date.now()-relAt>20000&&!tool&&!addTap&&!document.querySelector(".panel.open,#sheet.open,.leaflet-popup")) setFollow(true,true);  if(cfg.follow||first&&!guide&&startView) focus(p,first&&startView?Math.max(map.getZoom(),16):0,!first); if(Date.now()-lastKept>20000){ lastKept=Date.now(); store("qa_lastPos",p); } aim();
  if(rec&&!rec.paused){ if(AB) recPull(); else { const n=rec.pts.length; if(acc<=35&&(!n||haversine(rec.pts[n-1],p)>=5)){ recAdd(Math.round(t/1000),la,lo,alt==null?null:Math.round(alt),spd); drawRec(); if(WEB) recKeep(); } } if(WEB) WEB.fix(p); }
  if(guide){ if(guide.type==="line"){ const e=guide.f.update(p,myAcc); if(!AB) webAlert(e); } else if(!guide.road) roadRoute(); drawGuide(); }
  if(++tickN%2===0||first) drawDock(); drawGps();
}
window.nativeFix=(la,lo,acc,alt,spd,crs,t,gps)=>onFix(la,lo,acc,alt,spd,crs,t,gps);
window.nativeSats=(u,n)=>{ sats=[u,n]; drawGps(); };
window.nativeHead=h=>{ if(Date.now()-courseAt<(cfg.car?6e5:5000)) return; myHeading=h; turnMe(); turnArrow(); aim(); };
function drawMe(){
  if(!meMarker){ meMarker=L.marker(myPos,{zIndexOffset:1000,icon:L.divIcon({className:"",html:'<div class="me"><svg width="22" height="22" viewBox="0 0 24 24"><path d="M12 2 L19 21 L12 16.5 L5 21 Z" fill="#fff"/></svg></div>',iconSize:[40,40],iconAnchor:[20,20]})}).bindPopup(()=>spotHtml({name:"أنا هنا",lat:myPos[0],lng:myPos[1],note:"الدقة ±"+Math.round(myAcc)+" م"+(myAlt!=null?"، الارتفاع "+Math.round(myAlt)+" م":""),cat:"عام"})).addTo(groups.me); accCircle=L.circle(myPos,{radius:myAcc,color:"#1a73e8",weight:1,fillOpacity:.1,interactive:false}).addTo(groups.me); }
  meMarker.setLatLng(myPos); accCircle.setLatLng(myPos).setRadius(myAcc); turnMe();
}
let meRot=0, arRot=0;
function turnMe(){ const s=meMarker&&meMarker.getElement()&&meMarker.getElement().querySelector("svg"); if(s){ meRot=turn(meRot,myHeading||0); s.style.transform="rotate("+Math.round(meRot)+"deg)"; } }
function drawGps(){ const b=$("#gps"), old=Date.now()-lastFixAt>15000; b.className=!myPos||old?"bad":myAcc<=15&&gpsFix?"ok":""; b.textContent=!myPos||old?"📡 يبحث"+(sats[1]?" "+sats[0]+"/"+sats[1]:""):"±"+Math.round(myAcc)+" م"+(sats[0]?" 🛰️"+sats[0]:""); }
setInterval(drawGps,5000);
let webWatch=null;
function startWebGeo(){ if(AB||webWatch!=null||!navigator.geolocation) return; webWatch=navigator.geolocation.watchPosition(g=>{ const c=g.coords; onFix(c.latitude,c.longitude,c.accuracy,c.altitude,c.speed,c.speed>.8&&!isNaN(c.heading)?c.heading:null,g.timestamp,true); },e=>{ if(e.code===1){ webWatch=null; status("اسمح بالموقع: إعدادات الآيفون، الخصوصية، خدمات الموقع، سفاري، واختر أثناء الاستخدام والموقع الدقيق",12000); } },{enableHighAccuracy:true,maximumAge:1000}); }
function locate(center=true){ return new Promise(res=>{ startWebGeo(); const done=()=>{ if(center) focus(myPos,Math.max(map.getZoom(),14),true); res(myPos); }; if(myPos){ done(); return; }
  if(AB){ const s=JSON.parse(AB.recState()); if(!s.perm){ status("اسمح للتطبيق بالموقع من الإعدادات",7000); AB.appSettings(); return res(null); } if(!s.gps){ status("شغل الـ GPS",7000); AB.gpsSettings(); return res(null); } }
  status("جاري تحديد موقعك…",0); let n=0; const t=setInterval(()=>{ if(myPos){ clearInterval(t); status("لقيت موقعك"); done(); } else if(++n>50){ clearInterval(t); status("ما لقيت إشارة. اطلع لمكان مكشوف"); res(null); } },500); }); }
function setFollow(v,quiet){ cfg.follow=v; if(!v) startView=false; if(v) cfg.head=true; relAt=0; saveCfg(); followBtn(); layoutMap(); if(v&&myPos&&(!quiet||RL)) focus(myPos,quiet?Math.max(map.getZoom(),14):0,!RL); aim(); if(!quiet) status(v?"🧭 الخريطة تمشي معك وطريقك دايم قدامك فوق":"🧭 وقفت. الشمال فوق والخريطة ثابتة"); }
let startView=true, lastKept=0; // أول ما يشتغل نقرّب على موقعك، إلا إذا فتحت شي ثاني قبلها
let relAt=0; // وقت ما حركت الخريطة بإصبعك. نرجع للمتابعة لحالنا بعد 20 ثانية وأنت ماشي
function followBtn(){ const b=$("#btnFollow"); b.classList.toggle("on",cfg.follow); b.classList.toggle("head",cfg.follow&&cfg.head); }
map.on("dragstart zoomstart",()=>{ if(relAt) relAt=Date.now(); }); map.on("dragstart",()=>{ if(cfg.follow){ cfg.follow=false; relAt=Date.now(); saveCfg(); followBtn(); } });

/* ===== لوحة الرحلة ===== */
function homeLine(){ // كم تحتاج ترجع، ومتى المغرب
  if(!myPos||!rec||rec.dist<500) return ""; const v=rec.move>60?rec.dist/rec.move:8, left0=guide&&guide.back&&guide.f.along!=null?guide.f.remain:rec.dist; if(left0<300) return ""; const need=left0/v, m=sunDay(new Date(),myPos[0],myPos[1]).maghrib, left=(m-Date.now())/1000;
  return left>0?'<div class="hint'+(need>left?" warn":"")+'">الرجعة على خطك تاخذ '+fmtDur(need)+"، والمغرب بعد "+fmtDur(left)+(need>left?"، بيظلم عليك الطريق!":"")+"</div>":'<div class="hint">الرجعة على خطك تاخذ '+fmtDur(need)+"</div>"; }
const recClock=()=>clock(((rec.paused&&rec.tm.length?rec.tm[rec.tm.length-1]*1000:Date.now())-rec.start)/1000);
function drawDock(){
  const el=$("#dock"), b=$("#btnRec"); $("#guide").hidden=!!tool||!guide; b.classList.toggle("live",!!rec); b.classList.toggle("paused",!!(rec&&rec.paused)); $("#btnPark").classList.toggle("live",points.some(p=>p.id==="car")); $("#btnBack").hidden=!rec||!!(guide&&guide.back);
  el.hidden=!!tool||!rec; if(!rec){ el.innerHTML=""; return; } const h=homeLine();
  el.innerHTML="<b>"+(rec.dist/1000).toFixed(rec.dist<1e5?2:1)+" كم</b><b>"+recClock()+"</b><b>"+(rec.paused?"موقف ⏸️":(mySpeed!=null?Math.round(mySpeed*3.6):0)+" كم/س")+"</b>"+(h.includes("warn")?h:"");
}
function recSheet(){ const c=(v,l)=>"<div><b>"+v+"</b><span>"+l+"</span></div>", B=(r,t,k)=>'<button data-r="'+r+'" class="'+(k||"")+'">'+t+"</button>";
  sheet('<h2>🔴 التسجيل شغال</h2><div class="grid4">'+c((rec.dist/1000).toFixed(2),"كم")+c(recClock(),"المدة")+c(rec.move>30?Math.round(rec.dist/rec.move*3.6):0,"متوسط كم/س")+c(myAlt!=null?Math.round(myAlt):"؟","ارتفاع م")+"</div>"+homeLine()+'<div class="row" style="flex-direction:column;align-items:stretch">'+(guide&&guide.back?"":B("back","↩️ ارجع على نفس الخط","go"))+B("pause",rec.paused?"▶️ كمّل التسجيل":"⏸️ وقف مؤقت")+B("stop","⏹️ إنهاء وحفظ","danger")+B("x","رجوع")+"</div>",box=>box.querySelectorAll("[data-r]").forEach(b=>b.onclick=()=>{ const a=b.dataset.r; closeSheet(); if(!rec) return; if(a==="back") backTrack(); if(a==="pause") recPause(); if(a==="stop") recStop(); })); }
$("#btnRec").onclick=()=>rec?recSheet():recStart(); $("#btnBack").onclick=()=>backTrack();
$("#btnPark").onclick=async()=>{ const c=points.find(p=>p.id==="car"); if(!c){ const p=await locate(false); if(p) parkHere(p); return; }
  const v=await choose("🚙 سيارتي","مكانها محفوظ"+(myPos?"، وتبعد عنك "+fmtDist(haversine(myPos,[c.lat,c.lng]))+" "+bearing(myPos,[c.lat,c.lng]):"")+".",[["↩️ ودّني لسيارتي",1,"go"],["🚙 وقفت هنا من جديد",2,"primary"],["رجوع",0]]); if(v===1) goTo(c.lat,c.lng,c.name); if(v===2){ const p=await locate(false); if(p) parkHere(p); } };
$("#btnGuideStop").onclick=()=>stopGuide();

/* ===== قياس ورسم مسار، وقص المسار ===== */
let tool=null;
function endTool(){ tool=null; groups.tool.clearLayers(); $("#tool").hidden=true; $("#btnMeasure").classList.remove("on"); drawDock(); }
function measureTool(){ if(tool){ endTool(); return; } closePanels(); tool={type:"m",pts:[]}; $("#btnMeasure").classList.add("on"); $("#tool").hidden=false; drawDock(); drawMeasure(); }
function drawMeasure(){ groups.tool.clearLayers(); const p=tool.pts; if(p.length>1) L.polyline(p,{color:"#e53935",weight:4}).addTo(groups.tool); p.forEach(x=>L.circleMarker(x,{radius:6,color:"#fff",weight:2,fillColor:"#e53935",fillOpacity:1,interactive:false}).addTo(groups.tool));
  let d=0; for(let i=1;i<p.length;i++) d+=haversine(p[i-1],p[i]); const a=areaM2(p);
  $("#tool").innerHTML='<div class="hint">'+(p.length<2?"المس الخريطة نقطة ورا نقطة لقياس المسافة أو رسم مسار تمشي عليه":"<b>المسافة "+fmtDist(d)+"</b>"+(a>0?"، والمساحة "+(a<1e6?Math.round(a).toLocaleString("en")+" م²":(a/1e6).toFixed(2)+" كم²"):""))+'</div><div class="btns"><button data-t="undo"'+(p.length?"":" disabled")+'>تراجع</button><button data-t="me">من مكاني</button><button data-t="save" class="primary"'+(p.length>1?"":" disabled")+'>حفظ كمسار</button><button data-t="x" class="danger">إغلاق</button></div>'; }
function trimTool(r){ closePanels(); r.hidden=false; tool={type:"t",r,a:0,b:r.pts.length-1}; drawDock(); $("#tool").hidden=false; const n=r.pts.length-1;
  $("#tool").innerHTML='<div class="hint" id="tH"></div><label style="color:#ffe9b0">قص من البداية</label><input type="range" id="tA" min="0" max="'+n+'" value="0"><label style="color:#ffe9b0">قص من النهاية</label><input type="range" id="tB" min="0" max="'+n+'" value="0"><div class="btns" style="margin-top:8px"><button data-t="tsave" class="primary">حفظ نسخة مقصوصة</button><button data-t="x" class="danger">إلغاء</button></div>';
  const up=()=>{ tool.a=+$("#tA").value; tool.b=n-+$("#tB").value; groups.tool.clearLayers(); const k=tool.b>tool.a?r.pts.slice(tool.a,tool.b+1):[]; let d=0; for(let i=1;i<k.length;i++) d+=haversine(k[i-1],k[i]); if(k.length>1) L.polyline(k,{color:"#ffb300",weight:7}).addTo(groups.tool); $("#tH").textContent="الباقي "+fmtDist(d)+" (اللون الأصفر)"; }; $("#tA").oninput=$("#tB").oninput=up; up(); setFollow(false,true); fit(L.latLngBounds(r.pts)); }
$("#tool").onclick=async e=>{ const b=e.target.closest("[data-t]"); if(!b||!tool) return; const a=b.dataset.t;
  if(a==="x") endTool(); if(a==="undo"){ tool.pts.pop(); drawMeasure(); } if(a==="me"){ const p=await locate(false); if(p&&tool&&tool.type==="m"){ tool.pts.push(p.slice()); drawMeasure(); } }
  if(a==="save"){ const p=tool.pts; endTool(); const n=await askText("اسم المسار المرسوم","مسار مرسوم "+dateStr(Date.now())); if(n===null) return; const r={id:uid(),name:n,pts:p,ts:Date.now(),color:RCOL[2]}; routes.unshift(r); saveRoutes(); routeSheet(r.id); }
  if(a==="tsave"){ const {r,a:x,b:y}=tool; if(y-x<1){ status("ما بقى شي من المسار"); return; } endTool(); const c=k=>r[k]?r[k].slice(x,y+1):undefined; const q={id:uid(),name:r.name+" (مقصوص)",pts:r.pts.slice(x,y+1),ele:c("ele"),tm:c("tm"),spd:c("spd"),br:(r.br||[]).filter(i=>i>x&&i<=y).map(i=>i-x),ts:r.ts,color:r.color}; routes.unshift(q); r.hidden=true; saveRoutes(); status("انحفظت نسخة مقصوصة، والأصلي مخفي وما انحذف",7000); } };
let addTap=false;
function setAddTap(v){ addTap=v; $("#btnAddTap").classList.toggle("on",v); if(v){ closePanels(); status("المس المكان على الخريطة",0); } else $("#status").style.display="none"; }
map.on("click",async e=>{ const p=[e.latlng.lat,e.latlng.lng]; if(tool&&tool.type==="m"){ tool.pts.push(p); drawMeasure(); return; } if(addTap){ setAddTap(false); editPoint(addPoint(p[0],p[1],"نقطة جديدة","","عام").id); } });
map.on("contextmenu",e=>{ if(tool) return; L.popup().setLatLng(e.latlng).setContent(spotHtml({name:"هذا المكان",lat:e.latlng.lat,lng:e.latlng.lng,cat:"عام"})).openOn(map); });
/* ===== استيراد وتصدير ===== */
function parseGeo(text){
  if(text.slice(0,2)==="PK") throw new Error("هذا ملف مضغوط KMZ. احفظه بصيغة KML أو GPX");
  const d=new DOMParser().parseFromString(text,"application/xml"); if(d.querySelector("parsererror")) throw new Error("الملف ما هو GPX ولا KML سليم");
  const P=[],R=[], all=(n,t)=>Array.from(n.getElementsByTagNameNS("*",t)), txt=(n,t)=>{ const x=Array.from(n.children).find(c=>c.localName===t); return x?x.textContent.trim():""; };
  const okp=(a,b)=>isFinite(a)&&isFinite(b)&&Math.abs(a)<=90&&Math.abs(b)<=180;
  for(const w of all(d,"wpt")){ const a=parseFloat(w.getAttribute("lat")),b=parseFloat(w.getAttribute("lon")); if(okp(a,b)) P.push({lat:a,lng:b,name:txt(w,"name")||"نقطة مستوردة",note:txt(w,"desc"),cat:CATS[txt(w,"type")]?txt(w,"type"):"عام"}); }
  for(const t of all(d,"trk").concat(all(d,"rte"))){ const r={name:txt(t,"name")||"مسار مستورد",pts:[],ele:[],tm:[],br:[]};
    const ss=t.localName==="rte"?[t]:all(t,"trkseg"); for(const s of ss){ if(r.pts.length) r.br.push(r.pts.length); for(const q of all(s,t.localName==="rte"?"rtept":"trkpt")){ const a=parseFloat(q.getAttribute("lat")),b=parseFloat(q.getAttribute("lon")); if(!okp(a,b)) continue; r.pts.push([a,b]); const e=parseFloat(txt(q,"ele")); r.ele.push(isFinite(e)?Math.round(e):null); const z=Date.parse(txt(q,"time")); r.tm.push(isFinite(z)?Math.round(z/1000):null); } }
    if(r.tm.some(x=>x==null)) delete r.tm; if(r.ele.every(x=>x==null)) delete r.ele; if(r.pts.length>1) R.push(r); }
  for(const m of all(d,"Placemark")){ const name=txt(m,"name")||"مستورد", note=txt(m,"description").replace(/<[^>]*>/g," ").slice(0,300), cs=s=>s.trim().split(/\s+/).map(x=>x.split(",").map(Number)).filter(x=>okp(x[1],x[0])).map(x=>[x[1],x[0]]);
    for(const q of all(m,"Point")){ const c=cs(txt(q,"coordinates"))[0]; if(c) P.push({lat:c[0],lng:c[1],name,note,cat:"عام"}); }
    for(const q of all(m,"LineString")){ const c=cs(txt(q,"coordinates")); if(c.length>1) R.push({name,pts:c}); }
    for(const q of all(m,"Track")){ const c=all(q,"coord").map(x=>x.textContent.trim().split(/\s+/).map(Number)).filter(x=>okp(x[1],x[0])).map(x=>[x[1],x[0]]); if(c.length>1) R.push({name,pts:c}); } }
  return {P,R};
}
function mergeGeo(g){ // المكرر ما ينضاف
  const k=p=>p.lat.toFixed(5)+","+p.lng.toFixed(5), seen=new Set(points.map(k)), rk=r=>r.pts.length+"|"+r.pts[0].map(x=>x.toFixed(4))+"|"+r.pts[r.pts.length-1].map(x=>x.toFixed(4)), rs=new Set(routes.map(rk)); let a=0,b=0;
  for(const p of g.P) if(!seen.has(k(p))){ seen.add(k(p)); points.unshift(Object.assign({id:uid(),ts:Date.now()},p)); a++; }
  for(const r of g.R) if(!rs.has(rk(r))){ rs.add(rk(r)); routes.unshift(Object.assign({id:uid(),ts:r.tm&&r.tm[0]?r.tm[0]*1000:Date.now()},r)); b++; }
  savePoints(); saveRoutes(); return [a,b];
}
/* أي بيانات جاية من برا تمر من هنا: أنواع مضبوطة وترتيب ثابت */
const _num=x=>typeof x==="number"&&isFinite(x), _id=x=>typeof x==="string"&&/^[\w-]{1,60}$/.test(x)?x:uid();
function cleanPoint(p){ return p&&_num(p.lat)&&_num(p.lng)?{id:_id(p.id),lat:p.lat,lng:p.lng,name:String(p.name||"نقطة"),note:String(p.note||""),cat:String(p.cat||"عام"),ts:_num(p.ts)?p.ts:0,alert:_num(p.alert)?p.alert:0,hidden:!!p.hidden,photo:!!p.photo}:null; }
function cleanRoute(r){ if(!r||!Array.isArray(r.pts)||r.pts.length<2||!r.pts.every(q=>Array.isArray(q)&&_num(q[0])&&_num(q[1]))) return null; const n=r.pts.length, arr=a=>Array.isArray(a)&&a.length===n&&a.every(x=>x==null||_num(x))?a:undefined;
  return {id:_id(r.id),name:String(r.name||"مسار"),pts:r.pts.map(q=>[q[0],q[1]]),ele:arr(r.ele),tm:arr(r.tm),spd:arr(r.spd),br:Array.isArray(r.br)?r.br.filter(_num):[],ts:_num(r.ts)?r.ts:0,color:/^#[0-9a-f]{6}$/i.test(r.color)?r.color:undefined,hidden:!!r.hidden}; }
async function importText(t){
  try{
    if(/^\s*\{/.test(t)){ const j=JSON.parse(t); if(j.app!=="qaher"||!Array.isArray(j.points)||!Array.isArray(j.routes)) throw new Error("هذا الملف ما هو نسخة احتياطية من قاهر الصحراء");
      const P=j.points.map(cleanPoint).filter(Boolean), R=j.routes.map(cleanRoute).filter(Boolean);
      if(!await choose("استرجاع نسخة احتياطية","فيها "+P.length+" نقطة و"+R.length+" مسار. اللي عندك ما ينمسح، والمكرر ما ينضاف.",[["استرجع",1,"primary"],["رجوع",0]])) return;
      for(const p of P) if(p.photo){ const s=j.photos&&j.photos[p.id]; if(typeof s==="string"&&/^data:image\/jpeg;base64,[\w+/=]+$/.test(s)) store("ph_"+p.id,s); else p.photo=false; }
      const [a,b]=mergeGeo({P,R}); status("رجعت "+a+" نقطة و"+b+" مسار",7000); return; }
    const g=parseGeo(t); if(!g.P.length&&!g.R.length){ status("الملف ما فيه نقاط ولا مسارات"); return; }
    if(!await choose("استيراد ملف","فيه "+g.P.length+" نقطة و"+g.R.length+" مسار"+(g.R[0]?" («"+g.R[0].name+"»)":"")+". تبي تضيفها؟",[["أضفها",1,"primary"],["رجوع",0]])) return;
    const [a,b]=mergeGeo(g); status("انضافت "+a+" نقطة و"+b+" مسار، والمكرر تجاهلته",8000); if(b){ closePanels(); setFollow(false,true); map.fitBounds(L.latLngBounds(routes[0].pts).pad(.15)); }
  }catch(e){ status("تعذر الاستيراد: "+e.message,8000); }
}
function gpx(P,R){ let g='<?xml version="1.0" encoding="UTF-8"?>\n<gpx version="1.1" creator="QaherAlSahra" xmlns="http://www.topografix.com/GPX/1/1">\n';
  for(const p of P) g+='<wpt lat="'+p.lat+'" lon="'+p.lng+'"><name>'+esc(p.name)+"</name>"+(p.note?"<desc>"+esc(p.note)+"</desc>":"")+"<type>"+esc(p.cat||"عام")+"</type></wpt>\n";
  for(const r of R){ const B=new Set(r.br||[]); g+="<trk><name>"+esc(r.name)+"</name><trkseg>\n"; r.pts.forEach((q,i)=>{ if(i&&B.has(i)) g+="</trkseg><trkseg>\n"; g+='<trkpt lat="'+q[0]+'" lon="'+q[1]+'">'+(r.ele&&r.ele[i]!=null?"<ele>"+r.ele[i]+"</ele>":"")+(r.tm&&r.tm[i]?"<time>"+new Date(r.tm[i]*1000).toISOString()+"</time>":"")+"</trkpt>\n"; }); g+="</trkseg></trk>\n"; }
  return g+"</gpx>"; }
const fname=s=>(s.replace(/[^\p{L}\p{N} _-]/gu," ").replace(/\s+/g," ").trim().slice(0,50)||"مسار");
function outFile(name,text,share){ if(AB){ const r=share?AB.shareFile(name,text):AB.saveToDownloads(name,text); status(r==="ok"?"انحفظ «"+name+"» في التنزيلات":r,7000); return; } if(share&&navigator.canShare){ const f=new File([text],name,{type:/gpx$/.test(name)?"application/gpx+xml":"application/json"}); if(navigator.canShare({files:[f]})){ navigator.share({files:[f]}).catch(()=>{}); return; } } const a=document.createElement("a"); a.href=URL.createObjectURL(new Blob([text])); a.download=name; a.click(); }
function shareRoute(r){ outFile(fname(r.name)+".gpx",gpx([],[r]),true); }
$("#fileInput").onchange=e=>{ const f=e.target.files[0]; e.target.value=""; if(f) f.arrayBuffer().then(importBytes); };

/* ===== صور القمر بدون نت ===== */
let dl=null;
async function dlAsk(list,title){
  if(!KV){ status("التحميل يشتغل داخل التطبيق فقط"); return; } if(dl){ status("فيه تحميل شغال، انتظره أو ألغه"); return; }
  if(list.length>8000){ await choose("المنطقة كبيرة","تحتاج "+list.length+" صورة، والحد 8000. قرّب الخريطة أو اختر دقة أقل.",[["تمام",0]]); return; }
  if(!navigator.onLine){ status("تحتاج نت وقت التحميل"); return; }
  if(await choose(title,list.length+" صورة، تقريباً "+Math.max(1,Math.round(list.length*.014))+" ميجا. خل التطبيق مفتوح لين يخلص.",[["حمّل",1,"primary"],["رجوع",0]])){ dl={d:0,t:list.length}; openPanel("layers"); KV.download(list.join(";")); drawDl(); }
}
window.nativeDl=(d,f,t,end)=>{ dl=end?null:{d:d+f,t}; drawDl(); if(end){ status(f?"خلص التحميل، وتعذرت "+f+" صورة. أعد التحميل ويكمل الناقص فقط":"تم التحميل ✅ المنطقة تفتح معك بدون نت",9000); setBase("sat"); if(isOpen("layers")) openPanel("layers"); } };
function drawDl(){ const b=$("#dlBox"); if(!b) return; b.innerHTML=dl?'<div class="prog"><i style="width:'+Math.round(dl.d/dl.t*100)+'%"></i></div><div class="row"><span class="counts">'+dl.d+" من "+dl.t+'</span><button class="fixed danger" id="dlX">إلغاء</button></div>':""; const x=$("#dlX"); if(x) x.onclick=()=>{ KV.dlCancel(); dl=null; drawDl(); }; }

/* ===== الطقس والمطر (Open-Meteo) ===== */
function season(){ const n=new Date(), y=n.getMonth()>9||(n.getMonth()===9&&n.getDate()>=18)?n.getFullYear():n.getFullYear()-1, iso=d=>d.getFullYear()+"-"+String(d.getMonth()+1).padStart(2,"0")+"-"+String(d.getDate()).padStart(2,"0"), y1=new Date(n-864e5), e=new Date(y+1,3,30); return {y,from:y+"-10-16",wasm:y+"-12-06",to:iso(y1<e?y1:e)}; }
async function rainData(list){
  const s=season(), key="qa_rain2_"+s.y, c=store(key)||{}, k=p=>p.lat.toFixed(2)+","+p.lng.toFixed(2), need=[...new Map(list.filter(p=>!c[k(p)]||c[k(p)].to!==s.to).map(p=>[k(p),p])).values()];
  if(need.length&&navigator.onLine) for(let i=0;i<need.length;i+=40){ const q=need.slice(i,i+40);
    const r=await fetch("https://archive-api.open-meteo.com/v1/archive?latitude="+q.map(p=>p.lat.toFixed(3))+"&longitude="+q.map(p=>p.lng.toFixed(3))+"&start_date="+s.from+"&end_date="+s.to+"&daily=precipitation_sum&timezone=Asia%2FRiyadh"); if(!r.ok) throw new Error("خدمة المطر ردت بخطأ "+r.status);
    const j=await r.json(); (Array.isArray(j)?j:[j]).forEach((o,n)=>{ let w=0,all=0,big=0,bd=""; o.daily.time.forEach((d,m)=>{ const v=o.daily.precipitation_sum[m]||0; all+=v; if(d<=s.wasm) w+=v; if(v>big){ big=v; bd=d; } }); c[k(q[n])]={w,all,big,bd,to:s.to}; }); store(key,c); }
  return list.map(p=>Object.assign({p},c[k(p)]||{none:true}));
}
async function rainFor(o){ status("جاري سحب سجل المطر…",0); try{ const [r]=await rainData([o]); $("#status").style.display="none"; if(r.none){ status("تحتاج نت أول مرة لسجل المطر"); return; } const s=season();
    choose("🌧️ مطر الموسم: "+o.name,"مطر الوسم (16 أكتوبر إلى 6 ديسمبر "+s.y+"): "+r.w.toFixed(1)+" ملم. من بداية الموسم إلى "+r.to+": "+r.all.toFixed(1)+" ملم."+(r.big>=1?" أقوى يوم "+r.bd+" بـ "+r.big.toFixed(1)+" ملم.":"")+" الرقم تقديري لمنطقة عرضها كيلوات، ما هو قياس بالموقع نفسه.",[["تمام",0]]); }catch(e){ status("تعذر سحب المطر: "+e.message,7000); } }
async function rainRank(){
  const box=$("#rainList"); if(!box) return; box.innerHTML='<p class="counts">جاري سحب سجل المطر…</p>';
  const seen=new Set(), L=[]; for(const p of points.filter(p=>p.cat==="فقع").concat(TRUFFLE_SPOTS)){ const k=p.lat.toFixed(3)+p.lng.toFixed(3); if(!seen.has(k)){ seen.add(k); L.push({name:p.name,lat:p.lat,lng:p.lng,cat:"فقع"}); } }
  try{ const r=(await rainData(L)).filter(x=>!x.none).sort((a,b)=>b.w-a.w); if(!r.length){ box.innerHTML='<p class="note">تحتاج نت أول مرة، وبعدها ينحفظ عندك.</p>'; return; }
    const mx=Math.max(1,r[0].w); box.innerHTML='<p class="counts">الترتيب حسب مطر الوسم (16 أكتوبر إلى 6 ديسمبر)، والبيانات إلى '+r[0].to+".</p>"+r.map((x,i)=>'<div class="item"><div class="name">'+(i+1)+". 🍄 "+esc(x.p.name)+'</div><div class="prog"><i style="width:'+Math.round(x.w/mx*100)+'%;background:#0b6fa4"></i></div><div class="meta"><b>'+x.w.toFixed(1)+" ملم وسم</b>، الموسم كامل "+x.all.toFixed(1)+" ملم"+(myPos?"، يبعد "+fmtDist(haversine(myPos,[x.p.lat,x.p.lng])):"")+'</div><div class="actions"><button data-n="'+i+'">🧭 اذهب</button><button data-s="'+i+'">عرض</button></div></div>').join("");
    box.querySelectorAll("[data-n]").forEach(b=>b.onclick=()=>{ const p=r[b.dataset.n].p; goTo(p.lat,p.lng,p.name); }); box.querySelectorAll("[data-s]").forEach(b=>b.onclick=()=>{ const p=r[b.dataset.s].p; closePanels(); setFollow(false,true); map.setView([p.lat,p.lng],12); });
  }catch(e){ box.innerHTML='<p class="note">تعذر سحب المطر: '+esc(e.message)+"</p>"; }
}
async function weather(at){
  const box=$("#wx"); const show=(j,old)=>{ const c=j.current, d=j.daily; if(!box.isConnected) return; const g=Math.max(...d.wind_gusts_10m_max);
    box.innerHTML='<div class="kv"><span>الحين</span><b>'+Math.round(c.temperature_2m)+"°، هوا "+dirName(c.wind_direction_10m)+" "+Math.round(c.wind_speed_10m)+" كم/س</b></div>"+d.time.map((t,i)=>'<div class="kv"><span>'+(i?new Date(t+"T12:00").toLocaleDateString("ar-SA-u-ca-gregory",{weekday:"long"}):"اليوم")+"</span><b>"+Math.round(d.temperature_2m_min[i])+"° إلى "+Math.round(d.temperature_2m_max[i])+"°، هبات "+Math.round(d.wind_gusts_10m_max[i])+(d.precipitation_sum[i]>=.2?"، 🌧️ "+d.precipitation_sum[i].toFixed(1)+" ملم":"")+"</b></div>").join("")
      +(g>=45?'<p class="note">💨 فيه هبات توصل '+Math.round(g)+" كم/س هالأيام، احتمال غبار وضعف رؤية في البر.</p>":"")+(old?'<p class="counts">محفوظ من '+dateStr(old)+"</p>":""); };
  const old=store("qa_wx");
  if(!navigator.onLine){ old?show(old.j,old.t):box.innerHTML='<p class="counts">الطقس يحتاج نت.</p>'; return; }
  try{ const r=await fetch("https://api.open-meteo.com/v1/forecast?latitude="+at[0].toFixed(3)+"&longitude="+at[1].toFixed(3)+"&current=temperature_2m,wind_speed_10m,wind_direction_10m&daily=temperature_2m_max,temperature_2m_min,precipitation_sum,wind_gusts_10m_max&timezone=auto&forecast_days=4"); if(!r.ok) throw 0; const j=await r.json(); store("qa_wx",{t:Date.now(),j}); show(j); }catch(e){ old?show(old.j,old.t):box.innerHTML='<p class="counts">تعذر سحب الطقس.</p>'; }
}

/* ===== كار بلاي عن طريق OsmAnd ===== */
function carSheet(r){
  const back=!r&&rec&&rec.pts.length>1, b=[]; if(r) b.push(["📤 أرسله باتجاهه",1,"primary"],["↩️ أرسله بالعكس",2]); else { if(back) b.push(["↩️ خط رجعتي الحالي",3,"primary"]); b.push(["🛤️ كل مساراتي",4,back?"":"primary"],["📍 كل نقاطي",5]); } b.push(["رجوع",0]);
  choose("🚘 شاشة السيارة (كار بلاي)","أبل ما تسمح لأي تطبيق يظهر في كار بلاي إلا بموافقة خاصة، وتطبيق OsmAnd عنده الموافقة. أرسل له من هنا واختر OsmAnd من قائمة المشاركة. بعدها وصّل الآيفون بالسيارة وافتح OsmAnd من شاشتها واختر المسار من Tracks، وتلقاه أول القائمة.",b).then(v=>{
    if(v===1) shareRoute(r); if(v===2){ outFile(fname(r.name+" رجعة")+".gpx",gpx([],[{name:r.name+" رجعة",pts:r.pts.slice().reverse()}]),true); }
    if(v===3) outFile("خط الرجعة.gpx",gpx([],[{name:"خط الرجعة "+timeStr(new Date()),pts:shortcut(rec.pts.slice().reverse())}]),true);
    if(v===4) outFile("مساراتي.gpx",gpx([],routes),true); if(v===5) outFile("نقاطي.gpx",gpx(points,[]),true); });
}

/* ===== الطوارئ ===== */
let light=false;
async function sos(){
  if(!myPos) await locate(false); const c=myPos, t=c?"أحتاج مساعدة. موقعي:\n"+c[0].toFixed(6)+", "+c[1].toFixed(6)+"\nhttps://maps.google.com/?q="+c[0].toFixed(6)+","+c[1].toFixed(6)+"\nالدقة "+Math.round(myAcc)+" متر، الساعة "+timeStr(new Date()):"";
  sheet("<h2>🆘 طوارئ</h2>"+(c?'<div class="bigc">'+c[0].toFixed(6)+"<br>"+c[1].toFixed(6)+'</div><p class="counts" style="text-align:center" dir="ltr">'+esc(fmtCoord(c[0],c[1],"dms"))+"</p>":'<p class="note">ما عندي موقعك للحين. اطلع لمكان مكشوف.</p>')
    +'<div class="two"><button class="primary" id="sW"'+(c?"":" disabled")+'>📤 أرسل موقعي</button><button class="primary" id="sM"'+(c?"":" disabled")+'>✉️ رسالة SMS</button><button class="danger" data-tel="911">911 الطوارئ</button><button class="danger" data-tel="997">997 الإسعاف</button><button class="danger" data-tel="998">998 الدفاع المدني</button><button class="danger" data-tel="996">996 أمن الطرق</button></div><button id="sL" style="width:100%">🔦 '+(light?"وقف إشارة الضوء":"إشارة SOS بالكشاف")+'</button><p class="note">911 يشتغل في الشرقية والرياض ومكة والمدينة. في غيرها اتصل على 997 أو 998. إذا الشبكة ضعيفة جرّب رسالة SMS واطلع لمكان مرتفع. وخلك عند سيارتك، أسهل للعثور عليك.</p>',box=>{
    const q=s=>box.querySelector(s); q("#sW").onclick=()=>AB?AB.shareText(t):status(t,9000); q("#sM").onclick=()=>AB?AB.sms(t):location.href="sms:?body="+encodeURIComponent(t);
    box.querySelectorAll("[data-tel]").forEach(b=>b.onclick=()=>AB?AB.dial(b.dataset.tel):location.href="tel:"+b.dataset.tel); q("#sL").onclick=()=>{ light=!light; if(AB) AB.sosLight(light); q("#sL").textContent="🔦 "+(light?"وقف إشارة الضوء":"إشارة SOS بالكشاف"); }; });
}

/* ===== الصفحات ===== */
const isOpen=k=>$("#panel-"+k).classList.contains("open");
function closePanels(){ const was=$$(".panel.open").length>0; $$(".panel").forEach(p=>p.classList.remove("open")); $$("#tabs button").forEach(b=>b.classList.toggle("on",b.dataset.tab==="map")); return was; }
const PAGES={
  layers(el){
    el.innerHTML='<h2>خلفية الخريطة</h2><div class="three">'+Object.keys(BASES).map(k=>'<button data-base="'+k+'" class="'+(cfg.base===k?"on":"")+'">'+BASES[k].name+"</button>").join("")+'</div><div class="two"><button id="dlA">⬇️ حمّل صور هالمنطقة</button><button id="dlH">⬇️ بدقة أقل ومساحة أكبر</button></div><div id="dlBox"></div><p class="note">التحميل ياخذ المنطقة الظاهرة على الشاشة من صور القمر، وتفتح معك بدون نت. دقة الصور 10 متر، تبين الطعوس والخطوط والشعبان. خريطة الشوارع تنحفظ لحالها للأماكن اللي تتصفحها.</p>'
      +'<h2>طبقات الصحراء</h2><div class="row"><select id="preset">'+PRESETS.map(p=>'<option value="'+p.id+'">'+p.name+'</option>').join("")+'</select><select id="radius" class="fixed" style="flex:0 0 105px"><option value="15000">15 كم</option><option value="30000">30 كم</option><option value="50000">50 كم</option></select></div><div class="two">'
      +[["landmarks","⛰️ المعالم"],["tracks","🛤️ الخطوط البرية"],["power","⚡ الكهرباء"],["water","💧 العدود والآبار"],["fuel","⛽ البنزين"],["caves","🕳️ الدحول"],["poi","📌 نقاط الاهتمام"],["truffle","🍄 مواقع الفقع"]].map(x=>'<button data-layer="'+x[0]+'" class="'+(layerOn[x[0]]?"on":"")+'">'+x[1]+"</button>").join("")
      +'</div><div class="row"><button id="btnRefresh" class="primary">🔄 تحديث الطبقات</button><button id="btnPrepare">⬇️ كل المناطق بدون نت</button></div><p class="counts" id="layerCounts"></p>';
    const last=store("qa_lastPreset"); $("#preset").value=last&&last.id||"dammam"; $("#radius").value=String(last&&last.radius||30000);
    el.querySelectorAll("[data-base]").forEach(b=>b.onclick=()=>{ setBase(b.dataset.base); el.querySelectorAll("[data-base]").forEach(x=>x.classList.toggle("on",x===b)); });
    el.querySelectorAll("[data-layer]").forEach(b=>b.onclick=()=>{ const k=b.dataset.layer; layerOn[k]=!layerOn[k]; store("qa_layerOn",layerOn); b.classList.toggle("on",layerOn[k]); k==="truffle"?renderTruffle():renderLayers(); });
    const box=z=>{ const b=viewBounds(); return tilesInBox(b.getNorth(),b.getSouth(),b.getEast(),b.getWest(),6,z); };
    $("#dlA").onclick=()=>dlAsk(box(14),"تحميل صور المنطقة الظاهرة"); $("#dlH").onclick=()=>dlAsk(box(12),"تحميل المنطقة بدقة أقل");
    $("#preset").onchange=()=>{ const p=PRESETS.find(x=>x.id===$("#preset").value); if(p&&p.lat){ setFollow(false,true); map.setView([p.lat,p.lng],10); } loadSelected(false); }; $("#radius").onchange=$("#btnRefresh").onclick=()=>loadSelected(false); $("#btnPrepare").onclick=prepareOffline;
    updateCounts(); drawDl();
  },
  points(el){
    const cs=[...new Set(points.map(p=>p.cat))]; if(!cs.includes(pcat)) pcat="";
    el.innerHTML='<h2>نقاطي ('+points.length+')</h2><div class="row"><button id="pH" class="primary">🚩 علّم مكاني</button><button id="pT">👆 باللمس على الخريطة</button></div><div class="row"><input id="pC" placeholder="الصق إحداثيات بأي صيغة"><button id="pA" class="fixed">إضافة</button></div><div class="row"><input id="pQ" placeholder="ابحث في نقاطك"><select id="pS" class="fixed"><option value="near">الأقرب</option><option value="new">الأحدث</option><option value="name">الاسم</option></select></div><div class="cats"><button data-f="" class="'+(pcat?"":"on")+'">الكل</button>'+cs.map(c=>'<button data-f="'+esc(c)+'" class="'+(c===pcat?"on":"")+'">'+catIcon(c)+" "+esc(c)+"</button>").join("")+'</div><div id="pointsList"></div>';
    $("#pQ").value=pq; $("#pS").value=psort; $("#pH").onclick=quickMark; $("#pT").onclick=()=>setAddTap(true); $("#pQ").oninput=e=>{ pq=e.target.value.trim(); listPoints(); }; $("#pS").onchange=e=>{ psort=e.target.value; listPoints(); };
    el.querySelectorAll("[data-f]").forEach(b=>b.onclick=()=>{ pcat=b.dataset.f; el.querySelectorAll("[data-f]").forEach(x=>x.classList.toggle("on",x===b)); listPoints(); });
    $("#pA").onclick=()=>{ const c=parseCoord($("#pC").value,cfg.fmt==="ain"); if(!c){ status(/goo\.gl|maps\.app/.test($("#pC").value)?"الرابط المختصر ما فيه إحداثيات. افتحه وانسخ الأرقام":"ما فهمت الإحداثيات. الصق مثلاً: "+fmtCoord(26.42,50.1,cfg.fmt),8000); return; } const p=addPoint(c[0],c[1],"نقطة جديدة","","عام"); closePanels(); setFollow(false,true); map.setView(c,14); editPoint(p.id); };
    $("#pointsList").onclick=e=>{ const b=e.target.closest("[data-a]"); if(!b) return; const p=points.find(x=>x.id===b.dataset.id); if(!p) return; const a=b.dataset.a; if(a==="nav") goTo(p.lat,p.lng,p.name); if(a==="edit") editPoint(p.id); if(a==="show"){ if(p.hidden){ p.hidden=false; savePoints(); } closePanels(); setFollow(false,true); map.setView([p.lat,p.lng],Math.max(map.getZoom(),13)); } };
    listPoints();
  },
  routes(el){
    el.innerHTML="<h2>مساراتي ("+routes.length+')</h2><div class="row"><input id="rQ" placeholder="ابحث في مساراتك"><button id="rI" class="fixed">📥 استيراد</button></div><div class="row"><button id="rM">📏 ارسم مسار</button><button id="rV">'+(routes.some(r=>!r.hidden)?"🙈 إخفاء الكل":"👁️ إظهار الكل")+'</button></div><div id="routesList"></div>';
    $("#rQ").value=rq; $("#rQ").oninput=e=>{ rq=e.target.value.trim(); listRoutes(); }; $("#rI").onclick=()=>$("#fileInput").click(); $("#rM").onclick=()=>{ if(!tool) measureTool(); }; $("#rV").onclick=()=>{ const h=routes.some(r=>!r.hidden); routes.forEach(r=>r.hidden=h); saveRoutes(); openPanel("routes"); };
    $("#routesList").onclick=e=>{ const b=e.target.closest("[data-a]"); if(!b) return; const r=routes.find(x=>x.id===b.dataset.id); if(!r) return; const a=b.dataset.a; if(a==="more") routeSheet(r.id); if(a==="show"){ if(r.hidden){ r.hidden=false; saveRoutes(); } closePanels(); setFollow(false,true); setFollow(false,true); fit(L.latLngBounds(r.pts)); }
      if(a==="go"){ const n=r.pts.length-1; let rev=false; if(myPos) rev=haversine(myPos,r.pts[n])<haversine(myPos,r.pts[0]); choose("تمشي على «"+r.name+"»",myPos?"أنت أقرب إلى "+(rev?"نهايته":"بدايته")+".":"",[[(rev?"↩️ من نهايته إلى بدايته":"➡️ من بدايته إلى نهايته"),rev?2:1,"primary"],[(rev?"➡️ من بدايته إلى نهايته":"↩️ من نهايته إلى بدايته"),rev?1:2]]).then(v=>{ if(v) followRoute(r,v===2); }); } };
    listRoutes();
  },
  day(el){
    const c=map.getCenter(), at=myPos||[c.lat,c.lng], s=sunDay(new Date(),at[0],at[1]), m=moon(new Date()), left=(s.maghrib-Date.now())/1000, q=bearingDeg(at,KAABA), kv=(a,b)=>'<div class="kv"><span>'+a+"</span><b>"+b+"</b></div>";
    el.innerHTML="<h2>البر اليوم</h2>"+(myPos?"":'<p class="counts">محسوب على وسط الخريطة لأن موقعك ما تحدد للحين.</p>')+'<h3>الطقس</h3><div id="wx"><p class="counts">جاري السحب…</p></div><h3>الشمس والصلاة</h3>'+(left>0&&left<50400?'<p class="note">باقي على المغرب '+fmtDur(left)+"</p>":"")
      +[["الفجر","fajr"],["الشروق","sunrise"],["الظهر","dhuhr"],["العصر","asr"],["المغرب","maghrib"],["العشاء","isha"]].map(x=>kv(x[0],timeStr(s[x[1]]))).join("")+kv("القبلة",Math.round(q)+"° "+dirName(q))+'<p class="counts">محسوبة على طريقة أم القرى، وتشتغل بدون نت. ممكن تفرق دقيقتين عن المسجد.</p><h3>القمر الليلة</h3>'+kv(m.icon+" "+m.name,"إضاءة "+m.pct+"%")
      +'<h3>🍄 أي مواقع الفقع جاها مطر الوسم؟</h3><p class="counts">يسحب سجل المطر لكل مواقع الفقع عندك ويرتبها من الأكثر للأقل. رقم تقديري يساعدك تختار وين تبدأ، وما يضمن الفقع.</p><button id="rnk" class="primary" style="width:100%">🌧️ رتّب المواقع</button><div id="rainList"></div>';
    $("#rnk").onclick=rainRank; weather(at);
  },
  more(el){
    const st=AB?JSON.parse(AB.recState()):{battery:true}, tg=(k,t,d,v)=>'<div class="tog"><div>'+t+(d?"<small>"+d+"</small>":"")+'</div><button data-g="'+k+'" class="'+(v?"on":"")+'">'+(v?"شغال":"مقفل")+"</button></div>";
    el.innerHTML='<h2>المزيد</h2><button id="mY" class="primary" style="width:100%;padding:15px;margin-bottom:4px">🔄 مزامنة مع جهازي الثاني</button><p class="counts" style="margin:0 0 8px">'+(store("qa_syncAt")?"آخر مزامنة "+dateStr(store("qa_syncAt"))+" "+timeStr(new Date(store("qa_syncAt"))):"ما سويت مزامنة للحين")+'</p><button id="mS" class="danger" style="width:100%;padding:15px">🆘 طوارئ وإرسال موقعي</button>'
      +'<button id="mK" style="width:100%;padding:13px;margin-top:8px">🚘 أرسل لشاشة السيارة (كار بلاي)</button><h3>التتبع والتنبيه</h3>'+(st.battery?"":'<p class="note">⚠️ جوالك ممكن يوقف التسجيل إذا انقفلت الشاشة.</p><button id="mB" class="primary" style="width:100%">إصلاح: السماح بالعمل في الخلفية</button>')
      +tg("voice","تنبيه صوتي بالعربي","مع الاهتزاز والنغمة",cfg.voice)+tg("auto","البوصلة شغالة من أول ما أفتح البرنامج","الخريطة تدور وطريقك دايم فوق",cfg.auto)+tg("keep","الشاشة ما تطفي","وقت الإرشاد أو وضع السيارة",cfg.keep)+'<label>خلفية لوحة الإرشاد (يمين شفافة، يسار غامقة)</label><input type="range" id="mU" min="0" max="90" step="5"><label>نبهني إذا بعدت عن الخط</label><select id="mO" style="width:100%"><option value="40">40 متر</option><option value="80">80 متر</option><option value="150">150 متر</option><option value="300">300 متر</option></select><div class="row"><button id="mV">🔊 جرّب التنبيه</button></div>'
      +'<label>صيغة الإحداثيات</label><select id="mF" style="width:100%">'+FORMATS.map(f=>'<option value="'+f[0]+'">'+esc(f[1])+"</option>").join("")+'</select><p class="counts" id="mFx"></p>'
      +'<h3>الخريطة</h3><button id="mMap" class="primary" style="width:100%">🔄 تحديث الخريطة من المصدر</button><p class="counts">'+(store("qa_mapAt")?"آخر تحديث "+dateStr(store("qa_mapAt")):"ما تحدثت للحين")+'. المصدر ثابت: OpenStreetMap للشوارع والمحطات، و EOX لصور القمر. نقاطك ومساراتك ما تتأثر.</p><h3>النسخ الاحتياطي والملفات</h3><button id="mBkp" class="primary" style="width:100%">💾 النسخ الاحتياطي وتلجرام</button><div class="two"><button id="mI">📥 استيراد أو استرجاع</button><button id="mX">تصدير GPX للكل</button></div><button id="mQ" style="width:100%">❓ شرح الأيقونات</button>'
      +(KV?'<h3>المساحة</h3><div class="row"><span class="counts" id="mZ"></span><button id="mW" class="fixed danger">مسح الخرائط المحفوظة</button></div>':"")+'<p class="counts">قاهر الصحراء 2.5، '+points.length+" نقطة و"+routes.length+" مسار</p>";
    $("#mO").value=String(cfg.off); $("#mU").value=cfg.hud; $("#mU").oninput=e=>{ cfg.hud=+e.target.value; document.body.style.setProperty("--hud",cfg.hud/100); saveCfg(); }; $("#mQ").onclick=helpSheet; $("#mMap").onclick=updateMap; $("#mBkp").onclick=backupSheet; $("#mF").value=cfg.fmt; $("#mS").onclick=sos; $("#mY").onclick=syncNow; $("#mK").onclick=()=>carSheet(); if($("#mB")) $("#mB").onclick=batteryHelp;
    el.querySelectorAll("[data-g]").forEach(b=>b.onclick=()=>{ const k=b.dataset.g; cfg[k]=!cfg[k]; saveCfg(); b.classList.toggle("on",cfg[k]); b.textContent=cfg[k]?"شغال":"مقفل"; if(k==="voice"&&KV) KV.setVoice(cfg.voice); if(k==="keep") keepOn(); });
    $("#mO").onchange=e=>{ cfg.off=+e.target.value; saveCfg(); if(guide&&guide.type==="line") startGuide(guide.line,guide.name,guide.back); }; const fx=()=>{ const f=FORMATS.find(x=>x[0]===cfg.fmt)||FORMATS[0], c=myPos||[26.42,50.1]; $("#mFx").innerHTML='<b dir="ltr" style="display:inline-block">'+esc(fmtCoord(c[0],c[1],f[0]))+"</b><br>"+esc(f[2])+(myPos?"، هذا موقعك الحين":""); }; fx(); $("#mF").onchange=e=>{ cfg.fmt=e.target.value; saveCfg(); fx(); }; $("#mV").onclick=()=>{ if(KV) KV.testVoice(); if(AB) status("إذا سمعت النغمة بدون كلام، نزّل الصوت العربي من إعدادات الجوال، تحويل النص إلى كلام",9000); };
    $("#mI").onclick=()=>$("#fileInput").click(); $("#mX").onclick=()=>outFile("qaher-alsahra.gpx",gpx(points,routes),false);
    if(KV){ const zs=v=>{ if($("#mZ")) $("#mZ").textContent="الخرائط المحفوظة "+Math.round(+v/1048576)+" ميجا"; }; if(AB) zs(AB.tileSize()); else WEB.tileSize().then(zs); $("#mW").onclick=async()=>{ if(await sure("مسح الخرائط المحفوظة؟","نقاطك ومساراتك ما تتأثر، لكن الخريطة بتحتاج نت من جديد.","امسحها")){ KV.tileWipe(); openPanel("more"); } }; }
  }
};
function openPanel(k){ if(tool) endTool(); const el=$("#panel-"+k), top=el.classList.contains("open")?el.scrollTop:0; PAGES[k](el); $$(".panel").forEach(p=>p.classList.toggle("open",p===el)); el.scrollTop=top; $$("#tabs button").forEach(b=>b.classList.toggle("on",b.dataset.tab===k)); }
$$("#tabs button").forEach(b=>b.onclick=()=>b.dataset.tab==="map"?closePanels():openPanel(b.dataset.tab));
$("#btnLayers").onclick=()=>isOpen("layers")?closePanels():openPanel("layers");
$("#btnLocate").onclick=()=>locate(true); $("#btnFollow").onclick=()=>{ if(WEB) WEB.compass(); startWebGeo(); setFollow(!cfg.follow); }; $("#btnMark").onclick=quickMark; $("#btnAddTap").onclick=()=>setAddTap(!addTap);
$("#zIn").onclick=()=>map.zoomIn(); $("#zOut").onclick=()=>map.zoomOut(); $("#btnMeasure").onclick=measureTool;
function applyLook(){ document.body.classList.toggle("car",cfg.car); document.body.classList.toggle("night",cfg.night); $("#btnCar").classList.toggle("on",cfg.car); $("#btnNight").classList.toggle("on",cfg.night); $("#btnLabels").classList.toggle("off",!cfg.labels); followBtn(); keepOn(); document.body.style.setProperty("--hud",cfg.hud/100); setTimeout(()=>RL?layoutMap():map.invalidateSize(),60); }
/* شرح الأيقونات: لمسة تقول وش صار، وضغطة مطولة تشرح بدون ما تشغل شي */
const HELP=[["btnFollow","🧭","البوصلة","الخريطة تمشي معك وتدور، وطريقك دايم قدامك فوق. لونها أزرق إذا شغالة. اضغطها مرة ثانية يثبت الشمال فوق."],["btnRec","🔴","سجل مساري","أحمر فاتح: ما يسجل. أحمر غامق: يسجل الحين. اضغطه وهو شغال عشان توقف أو تحفظ."],["btnBack","↩️","ارجع على نفس الخط","تظهر وقت التسجيل فقط. ترجعك على نفس الخط اللي جيت منه، وتنبهك إذا طلعت عنه."],["btnMark","🚩","علّم مكاني","تحفظ مكانك الحين كنقطة: مخيم، فقع، غرز، بنزين وغيرها."],["btnPark","🚙","وقفت هنا","تحفظ مكان سيارتك. إذا لونها غامق فالمكان محفوظ، واضغطها توديك له."],["btnLocate","📍","موقعي","توسط الخريطة على مكانك."],["btnFind","🔍","بحث","ابحث عن مكان أو نقطة أو مسار أو إحداثيات."],["zIn","＋","تقريب","تقرب الخريطة."],["zOut","－","تبعيد","تبعد الخريطة."],["btnAddTap","➕","نقطة باللمس","اضغطها وبعدها المس أي مكان في الخريطة، وينحفظ كنقطة."],["btnMeasure","📏","قياس ورسم","المس نقطة ورا نقطة: يقيس لك المسافة والمساحة، وتقدر تحفظها كمسار تمشي عليه."],["btnNight","🌙","وضع الليل","يخفف إضاءة الخريطة عشان ما تأذي عينك بالليل."],["btnLabels","🏷️","الأسماء","تظهر أو تخفي أسماء نقاطك ومساراتك من الخريطة."],["btnHelp","❓","الشرح","هذي الصفحة."],["btnLayers","🗺️","الخريطة والطبقات","نوع الخريطة (شوارع، قمر صناعي، تضاريس)، تحميلها بدون نت، وطبقات الآبار والمحطات والكهرباء."],["btnCar","🚗","وضع السيارة","يكبر الأزرار والكتابة، والشاشة ما تطفي."],["gps","📡","إشارة الأقمار","دقة موقعك وعدد الأقمار. أخضر ممتاز، أحمر ما فيه إشارة."]];
function helpSheet(){ sheet('<h2>❓ شرح الأيقونات</h2><p class="counts">ضغطة مطولة على أي أيقونة في الخريطة تشرحها لك بدون ما تشغلها.</p>'+HELP.map(h=>'<div class="hrow"><span class="hic'+(h[0]==="btnRec"?" rec":"")+'">'+($("#"+h[0]+" svg")?$("#"+h[0]).innerHTML.replace(/style="[^"]*"/,""):h[1])+"</span><div><b>"+h[2]+"</b><br>"+h[3]+"</div></div>").join("")+'<button id="hX" class="primary" style="width:100%;margin-top:10px">تمام</button>',box=>box.querySelector("#hX").onclick=closeSheet); }
$("#btnHelp").onclick=helpSheet;
const tips=store("qa_tips")||{}; let hold=0, held=false;
for(const h of HELP){ const b=$("#"+h[0]);
  b.addEventListener("click",e=>{ if(held){ held=false; e.stopImmediatePropagation(); e.preventDefault(); return; } const z=h[0][0]==="z"; if(z&&(tips[h[0]]||0)>=3||h[0]==="btnHelp") return; if(z){ tips[h[0]]=(tips[h[0]]||0)+1; store("qa_tips",tips); } const t=h[0]==="btnNight"?(cfg.night?"رجعت الإضاءة العادية":"خففت إضاءة الخريطة لليل"):h[0]==="btnLabels"?(cfg.labels?"أخفيت أسماء نقاطك ومساراتك":"أظهرت أسماء نقاطك ومساراتك"):h[3].split(". ")[0]; status(h[1]+" "+h[2]+": "+t,3800); },true);
  b.addEventListener("pointerdown",()=>{ held=false; clearTimeout(hold); hold=setTimeout(()=>{ held=true; status(h[1]+" "+h[2]+": "+h[3],9000); },550); }); for(const v of ["pointerup","pointerleave","pointercancel"]) b.addEventListener(v,()=>clearTimeout(hold)); b.addEventListener("contextmenu",e=>e.preventDefault()); }
$("#btnCar").onclick=()=>{ cfg.car=!cfg.car; saveCfg(); applyLook(); status(cfg.car?"وضع السيارة: أزرار كبيرة والشاشة ما تطفي":"رجع الوضع العادي"); };
$("#btnNight").onclick=()=>{ cfg.night=!cfg.night; saveCfg(); applyLook(); }; $("#btnLabels").onclick=()=>{ cfg.labels=!cfg.labels; saveCfg(); applyLook(); drawPoints(); drawRoutes(); };
$("#gps").onclick=()=>{ status(myPos?"الدقة ±"+Math.round(myAcc)+" متر"+(sats[1]?"، أقمار مستخدمة "+sats[0]+" من "+sats[1]:"")+(myAlt!=null?"، الارتفاع "+Math.round(myAlt)+" م":""):"أبحث عن إشارة. اطلع لمكان مكشوف وتأكد إن الموقع شغال",7000); };
window.onresize=()=>RL?layoutMap():map.invalidateSize();

/* ===== الربط مع الجوال ===== */
window.onBack=()=>{ if(closeSheet()) return true; if(tool){ endTool(); return true; } if(addTap){ setAddTap(false); return true; } if(closePanels()) return true; if(document.querySelector(".leaflet-popup")){ map.closePopup(); return true; } return false; };
function takeMarks(){ if(!AB) return; const s=AB.takeMarks(); if(!s) return; let n=0; for(const l of s.split("\n")){ const f=l.split(",").map(Number); if(f.length===3&&f[1]){ points.unshift({id:uid(),lat:f[1],lng:f[2],name:"علامة "+timeStr(new Date(f[0])),note:"من الإشعار "+dateStr(f[0]),cat:"عام",ts:f[0]}); n++; } } if(n){ savePoints(); status("أضفت "+n+" علامة حفظتها من الإشعار",6000); } }
window.onNativeResume=()=>{ if(!AB) return; takeMarks(); const s=JSON.parse(AB.recState());
  if(s.on&&!rec){ rec=newRec(s.start); recPull(); status("المسار اللي كنت تسجله محفوظ ومكمّل معك"); } if(rec&&s.on){ rec.paused=s.paused; recPull(); } drawDock(); if(isOpen("more")) openPanel("more"); };
window.onNativeImport=async()=>{ if(!AB) return; const t=AB.takeImport(); if(!t) return; if(/^geo:/i.test(t)){ const c=parseCoord(t), l=(t.match(/\(([^)]*)\)/)||[])[1]; let n="موقع مرسل"; try{ if(l) n=decodeURIComponent(l.replace(/\+/g," ")).slice(0,80); }catch(e){} if(c&&(c[0]||c[1])){ closePanels(); setFollow(false,true); map.setView(c,14); L.popup().setLatLng(c).setContent(spotHtml({name:n,lat:c[0],lng:c[1],cat:"عام"})).openOn(map); } else status("الرابط ما فيه إحداثيات"); } else if(t.startsWith("b64:")) importBytes(Uint8Array.from(atob(t.slice(4)),c=>c.charCodeAt(0)).buffer); else importText(t); };
async function welcome(){ if(store("qa_welcome2")) return; store("qa_welcome2",true);
  if(WEB){ const home=navigator.standalone||matchMedia("(display-mode: standalone)").matches; const v=await choose("قاهر الصحراء للآيفون",(home?"":"أول شي ثبته: زر المشاركة في سفاري، ثم «إضافة إلى الشاشة الرئيسية»، وافتحه من الأيقونة قبل ما تستورد. ")+"لنقل نقاطك ومساراتك: في الأندرويد المزيد، ثم إرسال النسخة، وافتح الملف هنا من زر الاستيراد.",[["📥 استيراد النسخة",1,"primary"],["ابدأ",0]]); if(v) $("#fileInput").click(); return; }
  const v=await choose("أهلاً بك في النسخة الثانية","نقاطك ومساراتك الأساسية موجودة. وإذا أضفت أشياء جديدة في النسخة القديمة، افتحها واختر المزيد ثم تصدير GPX، وارجع هنا واستورد الملف.",[["استيراد من النسخة القديمة",1,"primary"],["ابدأ",0]]); if(v) $("#fileInput").click(); }

/* ===== التشغيل ===== */
setBase(cfg.base); applyLook(); drawPoints(); drawRoutes(); renderTruffle(); drawDock(); drawGps(); pushZones();
if(KV) KV.setVoice(cfg.voice); if(!AB) startWebGeo();
(function(){
  const last=store("qa_lastPreset")||{id:"dammam",radius:30000}, p=PRESETS.find(x=>x.id===last.id)||PRESETS[0], c=store("qa_layers_"+p.id+"_"+last.radius);
  const lp=store("qa_lastPos"); if(Array.isArray(lp)&&isFinite(lp[0])&&isFinite(lp[1])) map.setView(lp,16); else if(p.lat) map.setView([p.lat,p.lng],10); if(c){ currentLayers=c; currentLabel=p.name+" (محفوظة على الجهاز)"; renderLayers(); }
  const g=store("qa_guide"); onNativeResume(); if(WEB){ const k=store("qa_recweb"); if(k&&k.pts&&k.pts.length){ rec=k; rec.brk=true; drawRec(); drawDock(); keepOn(); status("المسار اللي كنت تسجله محفوظ ومكمّل معك"); } }
  if(g&&g.line&&g.line.length>1) startGuide(g.line,g.name,g.back);
  if(navigator.onLine) loadSelected(true); onNativeImport(); if(!g&&!rec) welcome();
})();
setInterval(()=>{ if(rec) drawDock(); },5000);
