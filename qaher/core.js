"use strict";
/* حسابات صافية بدون واجهة، عشان تنفحص لحالها */
const RAD=Math.PI/180, EARTH=6371000;
function haversine(a,b){
  const x=Math.sin((b[0]-a[0])*RAD/2)**2+Math.cos(a[0]*RAD)*Math.cos(b[0]*RAD)*Math.sin((b[1]-a[1])*RAD/2)**2;
  return 2*EARTH*Math.asin(Math.min(1,Math.sqrt(x)));
}
function bearingDeg(a,b){
  const y=Math.sin((b[1]-a[1])*RAD)*Math.cos(b[0]*RAD);
  const x=Math.cos(a[0]*RAD)*Math.sin(b[0]*RAD)-Math.sin(a[0]*RAD)*Math.cos(b[0]*RAD)*Math.cos((b[1]-a[1])*RAD);
  return (Math.atan2(y,x)/RAD+360)%360;
}
const DIRS=["شمال","شمال شرق","شرق","جنوب شرق","جنوب","جنوب غرب","غرب","شمال غرب"];
function dirName(d){ return DIRS[Math.round(d/45)%8]; }
function bearing(a,b){ return dirName(bearingDeg(a,b)); }
function fmtDist(m){ return m<1000?Math.round(m)+" م":(m/1000).toFixed(m<10000?2:1)+" كم"; }
function fmtDur(s){ s=Math.max(0,Math.round(s)); const h=Math.floor(s/3600), m=Math.floor(s%3600/60); return h?h+" س"+(m?" و"+m+" د":""):m?m+" د":s+" ث"; }
function clock(s){ s=Math.max(0,Math.floor(s)); const h=Math.floor(s/3600), m=Math.floor(s%3600/60), z=x=>String(x).padStart(2,"0"); return h?h+":"+z(m):z(m)+":"+z(s%60); }

/* يتبع خط بترتيبه. نفس خوارزمية Follower.java بالضبط */
class Follower{
  constructor(line,off){ this.line=line; this.off=off; this.cum=[0]; this.progress=-1; this.isOff=false; this.joined=false; this.arrived=false; this.n=0;
    for(let i=1;i<line.length;i++) this.cum.push(this.cum[i-1]+haversine(line[i-1],line[i])); }
  get total(){ return this.cum[this.cum.length-1]; }
  get remain(){ return Math.max(0,this.total-this.along); }
  search(p,from,to){
    const L=this.line,c=this.cum,m=EARTH*RAD,k=Math.cos(p[0]*RAD); let best=Infinity;
    for(let i=1;i<L.length;i++){
      if(c[i]<from||c[i-1]>to) continue;
      const ax=(L[i-1][1]-p[1])*k*m, ay=(L[i-1][0]-p[0])*m, dx=(L[i][1]-p[1])*k*m-ax, dy=(L[i][0]-p[0])*m-ay, l2=dx*dx+dy*dy;
      const t=l2?Math.max(0,Math.min(1,-(ax*dx+ay*dy)/l2)):0, d=Math.hypot(ax+dx*t,ay+dy*t);
      if(d<best){ best=d; this.dist=d; this.idx=i; this.along=c[i-1]+(c[i]-c[i-1])*t;
        this.near=[L[i-1][0]+(L[i][0]-L[i-1][0])*t, L[i-1][1]+(L[i][1]-L[i-1][1])*t]; }
    }
    return best<Infinity;
  }
  update(p,acc){
    const q=this.progress<0?0:this.progress; let ok=false;
    if(this.search(p,q-200,q+1500)) ok=this.dist<=this.off;
    if(!ok) this.search(p,-1,Infinity);
    this.progress=this.along;
    if(this.dist<=this.off) this.joined=true;
    if(!this.arrived&&this.remain<40&&this.dist<50){ this.arrived=true; this.isOff=false; return "arrived"; }
    if(!this.isOff){
      if(this.joined&&this.dist>this.off+Math.min(acc||0,30)){ if(++this.n>=3){ this.isOff=true; this.n=0; return "off"; } } else this.n=0;
    } else if(this.dist<this.off*0.7){ this.isOff=false; return "back"; }
    return "";
  }
  at(d){ const c=this.cum; let i=this.idx||1; while(i<c.length-1&&c[i]<d) i++; const s=c[i]-c[i-1], t=s?Math.max(0,Math.min(1,(d-c[i-1])/s)):0, a=this.line[i-1], b=this.line[i];
    return [a[0]+(b[0]-a[0])*t,a[1]+(b[1]-a[1])*t]; }
}
/* يختصر اللفات: إذا الخط يرجع يمر بنفس المكان (15 متر) ينط للمرور الأخير. كله أرض مشيت عليها */
function shortcut(p){
  const c=15, m=EARTH*RAD, k=Math.cos(p[0][0]*RAD), key=(x,y)=>x+","+y, G=new Map(), C=p.map(q=>[Math.floor(q[0]*m/c),Math.floor(q[1]*k*m/c)]), cum=[0];
  p.forEach((q,i)=>{ if(i) cum.push(cum[i-1]+haversine(p[i-1],q)); const z=key(C[i][0],C[i][1]); (G.get(z)||G.set(z,[]).get(z)).push(i); });
  const o=[]; let i=0;
  while(i<p.length){ o.push(p[i]); let best=i; for(let a=-1;a<2;a++) for(let b=-1;b<2;b++) for(const j of G.get(key(C[i][0]+a,C[i][1]+b))||[]) if(j>best&&cum[j]-cum[i]>60&&haversine(p[i],p[j])<=c) best=j; i=best>i?best:i+1; }
  return o;
}
/* إحصائيات المسار. br: بدايات المقاطع بعد أي توقف */
function trackStats(r){
  const P=r.pts, T=r.tm||[], E=r.ele||[], S=r.spd||[], B=new Set(r.br||[]);
  let dist=0, move=0, max=0, up=0, lo=null, hi=null, base=null; const d=[0];
  for(let i=0;i<P.length;i++){
    if(i){ const s=B.has(i)?0:haversine(P[i-1],P[i]); dist+=s; d.push(dist);
      if(T[i]&&T[i-1]&&!B.has(i)){ const dt=T[i]-T[i-1]; if(dt>0&&dt<120&&s/dt>0.4) move+=dt;
        const v=S[i]!=null?S[i]:(dt>=3?s/dt:0); if(v<70&&v>max) max=v; } }
    const e=E[i]; if(e!=null){ if(lo==null||e<lo) lo=e; if(hi==null||e>hi) hi=e; if(base==null) base=e; else if(e-base>=8){ up+=e-base; base=e; } else if(e<base) base=e; }
  }
  const n=T.length, dur=n>1?T[n-1]-T[0]:0;
  return {dist,dur,move,max,avg:move>0?dist/move:0,lo,hi,up,d};
}
/* الشمس والصلاة (أم القرى) والقبلة والقمر */
function sunDay(date,lat,lng){
  const d0=Date.UTC(date.getFullYear(),date.getMonth(),date.getDate()), D=(d0/864e5)-10957.5+0.5-lng/360;
  const g=(357.529+0.98560028*D)*RAD, q=280.459+0.98564736*D, L=(q+1.915*Math.sin(g)+0.02*Math.sin(2*g))*RAD, e=(23.439-0.00000036*D)*RAD;
  const ra=Math.atan2(Math.cos(e)*Math.sin(L),Math.cos(L))/RAD, dec=Math.asin(Math.sin(e)*Math.sin(L));
  let eq=(q-ra)%360; if(eq>180) eq-=360; if(eq<-180) eq+=360;
  const noon=12-lng/15-eq/15;
  const ha=alt=>{ const c=(Math.sin(alt*RAD)-Math.sin(lat*RAD)*Math.sin(dec))/(Math.cos(lat*RAD)*Math.cos(dec)); return Math.abs(c)>1?null:Math.acos(c)/RAD/15; };
  const at=h=>h==null?null:new Date(d0+h*36e5), h0=ha(-0.833), hf=ha(-18.5);
  const hs=ha(Math.atan(1/(1+Math.tan(Math.abs(lat*RAD-dec))))/RAD);
  const maghrib=noon+h0; let ram=false; try{ ram=new Intl.DateTimeFormat("en-u-ca-islamic-umalqura",{month:"numeric"}).format(date)==="9"; }catch(e){}
  return {fajr:at(noon-hf),sunrise:at(noon-h0),dhuhr:at(noon),asr:at(noon+hs),maghrib:at(maghrib),isha:at(maghrib+(ram?2:1.5))};
}
const KAABA=[21.422487,39.826206];
function moon(date){ const s=29.530588853, a=(((date/864e5)-(Date.UTC(2000,0,6,18,14)/864e5))%s+s)%s, l=(1-Math.cos(2*Math.PI*a/s))/2;
  const i=Math.round(a/s*8)%8; return {pct:Math.round(l*100),icon:["🌑","🌒","🌓","🌔","🌕","🌖","🌗","🌘"][i],name:["محاق","هلال","تربيع أول","أحدب متزايد","بدر","أحدب متناقص","تربيع ثاني","هلال آخر الشهر"][i]}; }
/* صيغ الإحداثيات */
function toDMS(v,pos,neg){ const s=v<0?neg:pos; v=Math.abs(v); let d=Math.floor(v), m=Math.floor((v-d)*60), x=((v-d)*60-m)*60; if(x>=59.95){ x=0; if(++m===60){ m=0; d++; } } return d+"°"+String(m).padStart(2,"0")+"'"+x.toFixed(1).padStart(4,"0")+'"'+s; }
function toUTM(lat,lng){
  const a=6378137,f=1/298.257223563,k=.9996,e2=f*(2-f),ep=e2/(1-e2), z=Math.floor((lng+180)/6)+1, l0=((z-1)*6-177)*RAD, p=lat*RAD;
  const N=a/Math.sqrt(1-e2*Math.sin(p)**2),T=Math.tan(p)**2,C=ep*Math.cos(p)**2,A=Math.cos(p)*(lng*RAD-l0);
  const M=a*((1-e2/4-3*e2**2/64-5*e2**3/256)*p-(3*e2/8+3*e2**2/32+45*e2**3/1024)*Math.sin(2*p)+(15*e2**2/256+45*e2**3/1024)*Math.sin(4*p)-(35*e2**3/3072)*Math.sin(6*p));
  const E=k*N*(A+(1-T+C)*A**3/6+(5-18*T+T*T+72*C-58*ep)*A**5/120)+5e5;
  let n=k*(M+N*Math.tan(p)*(A*A/2+(5-T+9*C+4*C*C)*A**4/24+(61-58*T+T*T+600*C-330*ep)*A**6/720)); if(lat<0) n+=1e7;
  return z+"CDEFGHJKLMNPQRSTUVWXX"[Math.max(0,Math.min(20,Math.floor((lat+80)/8)))]+" "+Math.round(E)+" "+Math.round(n);
}
function fmtCoord(lat,lng,f){ return f==="dms"?toDMS(lat,"N","S")+" "+toDMS(lng,"E","W"):f==="utm"?toUTM(lat,lng):lat.toFixed(6)+", "+lng.toFixed(6); }
function parseCoord(t){
  t=String(t).replace(/[٠-٩]/g,c=>"٠١٢٣٤٥٦٧٨٩".indexOf(c)).replace(/٫/g,".").replace(/،/g,",").replace(/%2C/gi,",").trim();
  const ok=(a,b)=>Math.abs(a)<=90&&Math.abs(b)<=180?[a,b]:null;
  let m=[...t.matchAll(/(\d+(?:\.\d+)?)\s*[°ºd]\s*(?:(\d+(?:\.\d+)?)\s*['′’m]\s*)?(?:(\d+(?:\.\d+)?)\s*(?:["″”s]|''|’’)\s*)?([NSEW])/gi)];
  if(m.length>=2){ const v=x=>(+x[1]+(+x[2]||0)/60+(+x[3]||0)/3600)*(/[SW]/i.test(x[4])?-1:1); const la=m.find(x=>/[NS]/i.test(x[4])), lo=m.find(x=>/[EW]/i.test(x[4])); return la&&lo?ok(v(la),v(lo)):null; }
  m=t.match(/!3d(-?\d+\.\d+)!4d(-?\d+\.\d+)/)||t.match(/[?&](?:q|query|destination|ll)=(-?\d+(?:\.\d+)?),\s*(-?\d+(?:\.\d+)?)/)||t.match(/@(-?\d+\.\d+),(-?\d+\.\d+)/);
  if(!m&&!/^(https?|geo):/i.test(t)) m=t.match(/(-?\d+(?:\.\d+)?)\s*[,\s]\s*(-?\d+(?:\.\d+)?)/);
  if(!m&&/^geo:/i.test(t)) m=t.match(/geo:(-?\d+(?:\.\d+)?),(-?\d+(?:\.\d+)?)/i);
  return m?ok(+m[1],+m[2]):null;
}
/* بلاطات الخريطة */
function tileXY(lat,lng,z){ const n=2**z, s=Math.asinh(Math.tan(lat*RAD)); return [Math.min(n-1,Math.max(0,Math.floor((lng+180)/360*n))),Math.min(n-1,Math.max(0,Math.floor((1-s/Math.PI)/2*n)))]; }
function tilesInBox(n,s,e,w,z0,z1){ const o=[]; for(let z=z0;z<=z1;z++){ const a=tileXY(n,w,z), b=tileXY(s,e,z); for(let x=a[0];x<=b[0];x++) for(let y=a[1];y<=b[1];y++){ o.push(z+"/"+x+"/"+y); if(o.length>20000) return o; } } return o; }
function tilesAlong(pts,z0,z1){ const o=new Set(); for(let z=z0;z<=z1;z++) for(let i=0;i<pts.length;i++){ const a=i?pts[i-1]:pts[i], n=Math.max(1,Math.ceil(haversine(a,pts[i])/900)); for(let k=1;k<=n;k++){ const [x,y]=tileXY(a[0]+(pts[i][0]-a[0])*k/n,a[1]+(pts[i][1]-a[1])*k/n,z); for(let u=-1;u<2;u++) for(let v=-1;v<2;v++) o.add(z+"/"+(x+u)+"/"+(y+v)); } } return [...o]; }
function areaM2(p){ if(p.length<3) return 0; const k=EARTH*RAD, c=Math.cos(p[0][0]*RAD); let s=0; for(let i=0;i<p.length;i++){ const a=p[i], b=p[(i+1)%p.length]; s+=(a[1]*b[0]-b[1]*a[0]); } return Math.abs(s)/2*k*k*c; }
if(typeof module!=="undefined") module.exports={shortcut,haversine,bearingDeg,Follower,trackStats,sunDay,moon,KAABA,toDMS,toUTM,parseCoord,fmtCoord,tileXY,tilesInBox,tilesAlong,areaM2};
