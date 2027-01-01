"use strict";
/* بديل خدمات الجوال داخل المتصفح (الآيفون) */
window.TRUFFLE_SPOTS=[];
(function(){
  const mem=new Map(); let db=null, sayOn=true, ac=null, zones=[], lock=null, want=false, job=0;
  const tx=f=>{ if(db) f(db.transaction("kv","readwrite").objectStore("kv")); };
  const ready=new Promise(res=>{ const done=()=>res(); let r; try{ r=indexedDB.open("qaher",1); }catch(e){ return done(); }
    r.onupgradeneeded=()=>r.result.createObjectStore("kv"); r.onerror=done;
    r.onsuccess=()=>{ db=r.result; const c=db.transaction("kv").objectStore("kv").openCursor(); c.onerror=done; c.onsuccess=()=>{ const k=c.result; if(k){ mem.set(k.key,k.value); k.continue(); } else done(); }; }; });
  const unlock=()=>{ try{ ac=ac||new (window.AudioContext||window.webkitAudioContext)(); ac.resume(); const u=new SpeechSynthesisUtterance(" "); u.volume=0; speechSynthesis.speak(u); }catch(e){} };
  addEventListener("pointerup",unlock,{once:true});
  const hold=async()=>{ if(!want||lock||!navigator.wakeLock||document.hidden) return; try{ lock=await navigator.wakeLock.request("screen"); lock.addEventListener("release",()=>lock=null); if(!want){ lock.release(); } }catch(e){ lock=null; } };
  document.addEventListener("visibilitychange",hold);
  window.QWEB={ ready,
    kvGet:k=>mem.get(k)||"", kvSet:(k,v)=>{ mem.set(k,v); tx(s=>s.put(v,k)); return !!db; }, kvDel:k=>{ mem.delete(k); tx(s=>s.delete(k)); },
    setVoice:v=>sayOn=v, testVoice(){ unlock(); this.say("التنبيه الصوتي شغال",2); },
    say(m,n){ status("🔔 "+m,7000); try{ for(let i=0;i<n;i++){ const o=ac.createOscillator(), g=ac.createGain(), t=ac.currentTime+i*.42; o.frequency.value=1050; g.gain.value=.5; o.connect(g).connect(ac.destination); o.start(t); o.stop(t+.25); } }catch(e){} if(sayOn) setTimeout(()=>{ try{ const u=new SpeechSynthesisUtterance(m); u.lang="ar-SA"; speechSynthesis.speak(u); }catch(e){} },n*420); },
    setZones(j){ zones=JSON.parse(j).map(z=>{ const o=zones.find(x=>x.lat===z.lat&&x.lng===z.lng&&x.msg===z.msg); z.in=o?o.in:false; return z; }); },
    fix(p){ for(const z of zones){ const d=haversine(p,[z.lat,z.lng]); if(!z.in&&d<z.r){ z.in=true; this.say(z.msg,2); } else if(z.in&&d>z.r*1.4+30) z.in=false; } },
    keepOn(v){ want=v; if(v) hold(); else if(lock) lock.release(); },
    compass(){ const D=window.DeviceOrientationEvent; if(!D||this._c) return; const go=()=>{ this._c=true; let t=0; addEventListener("deviceorientation",e=>{ if(e.webkitCompassHeading==null||Date.now()-t<200) return; t=Date.now(); const o=(screen.orientation&&screen.orientation.angle)||window.orientation||0; nativeHead(Math.round((e.webkitCompassHeading+o+360)%360)); }); };
      if(D.requestPermission) D.requestPermission().then(r=>{ if(r==="granted") go(); }).catch(()=>{}); else go(); },
    async download(list){ const my=++job, a=list.split(";"), c=await caches.open("qaher-sat"); let i=0,ok=0,bad=0; if(navigator.storage&&navigator.storage.persist) navigator.storage.persist();
      await Promise.all([0,1,2].map(async()=>{ while(job===my&&i<a.length){ const [z,x,y]=a[i++].split("/"), u="https://tiles.maps.eox.at/wmts/1.0.0/s2cloudless-2024_3857/default/g/"+z+"/"+y+"/"+x+".jpg"; try{ if(!await c.match(u)){ const r=await fetch(u); if(!r.ok) throw 0; await c.put(u,r); } ok++; }catch(e){ bad++; } if((ok+bad)%10===0&&job===my) nativeDl(ok,bad,a.length,false); } })); if(job===my) nativeDl(ok,bad,a.length,true); },
    dlCancel(){ job++; }, async tileSize(){ try{ return (await navigator.storage.estimate()).usage||0; }catch(e){ return 0; } }, tileWipe(){ job++; for(const n of ["qaher-sat","qaher-view","qaher-old"]) caches.delete(n); },
    async tileStale(){ const a=await caches.open("qaher-view"), b=await caches.open("qaher-old"); for(const k of await a.keys()){ const r=await a.match(k); if(r) await b.put(k,r); await a.delete(k); } } };
  if("serviceWorker" in navigator) navigator.serviceWorker.register("sw.js").catch(()=>{});
  ready.then(()=>{ const s=document.createElement("script"); s.src="app.js"; s.onload=()=>{ const y=document.createElement("script"); y.src="sync.js"; document.body.appendChild(y); const z=document.createElement("script"); z.src="search.js"; document.body.appendChild(z); const w=document.createElement("script"); w.src="backup.js"; document.body.appendChild(w); }; document.body.appendChild(s); });
})();
