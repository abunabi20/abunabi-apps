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
const WGS={a:6378137,f:1/298.257223563}, INT24={a:6378388,f:1/297}, AIN=[-143,-236,7]; // عين العبد 1970 للسعودية (قيم NIMA)
const BANDS="CDEFGHJKLMNPQRSTUVWXX", bandOf=la=>BANDS[Math.max(0,Math.min(20,Math.floor((la+80)/8)))], z2=(x,n)=>String(x).padStart(n,"0");
function utmFwd(lat,lng,el,zone){
  const {a,f}=el||WGS,k=.9996,e2=f*(2-f),ep=e2/(1-e2), z=zone||Math.floor((lng+180)/6)+1, l0=((z-1)*6-177)*RAD, p=lat*RAD;
  const N=a/Math.sqrt(1-e2*Math.sin(p)**2),T=Math.tan(p)**2,C=ep*Math.cos(p)**2,A=Math.cos(p)*(lng*RAD-l0);
  const M=a*((1-e2/4-3*e2**2/64-5*e2**3/256)*p-(3*e2/8+3*e2**2/32+45*e2**3/1024)*Math.sin(2*p)+(15*e2**2/256+45*e2**3/1024)*Math.sin(4*p)-(35*e2**3/3072)*Math.sin(6*p));
  const E=k*N*(A+(1-T+C)*A**3/6+(5-18*T+T*T+72*C-58*ep)*A**5/120)+5e5;
  let n=k*(M+N*Math.tan(p)*(A*A/2+(5-T+9*C+4*C*C)*A**4/24+(61-58*T+T*T+600*C-330*ep)*A**6/720)); if(lat<0) n+=1e7; return {z,E,n};
}
function utmInv(z,E,n,south,el){
  const {a,f}=el||WGS,k=.9996,e2=f*(2-f),ep=e2/(1-e2),x=E-5e5,y=south?n-1e7:n,mu=y/k/(a*(1-e2/4-3*e2**2/64-5*e2**3/256)),q=Math.sqrt(1-e2),e1=(1-q)/(1+q);
  const p=mu+(3*e1/2-27*e1**3/32)*Math.sin(2*mu)+(21*e1**2/16-55*e1**4/32)*Math.sin(4*mu)+(151*e1**3/96)*Math.sin(6*mu)+(1097*e1**4/512)*Math.sin(8*mu);
  const C=ep*Math.cos(p)**2,T=Math.tan(p)**2,N=a/Math.sqrt(1-e2*Math.sin(p)**2),R=a*(1-e2)/(1-e2*Math.sin(p)**2)**1.5,D=x/(N*k);
  const la=p-N*Math.tan(p)/R*(D*D/2-(5+3*T+10*C-4*C*C-9*ep)*D**4/24+(61+90*T+298*C+45*T*T-252*ep-3*C*C)*D**6/720), lo=(D-(1+2*T+C)*D**3/6+(5-2*C+28*T-3*C*C+8*ep+24*T*T)*D**5/120)/Math.cos(p);
  return [la/RAD,(z-1)*6-177+lo/RAD];
}
function datum(lat,lng,A,B,d){ // نقل بين مرجعين بثلاث إزاحات
  const e=A.f*(2-A.f),p=lat*RAD,l=lng*RAD,N=A.a/Math.sqrt(1-e*Math.sin(p)**2),X=N*Math.cos(p)*Math.cos(l)+d[0],Y=N*Math.cos(p)*Math.sin(l)+d[1],Z=N*(1-e)*Math.sin(p)+d[2],g=B.f*(2-B.f),r=Math.hypot(X,Y); let q=Math.atan2(Z,r*(1-g));
  for(let i=0;i<6;i++){ const n=B.a/Math.sqrt(1-g*Math.sin(q)**2); q=Math.atan2(Z+g*n*Math.sin(q),r); } return [q/RAD,Math.atan2(Y,X)/RAD]; }
function toUTM(lat,lng){ const u=utmFwd(lat,lng); return u.z+bandOf(lat)+" "+Math.round(u.E)+" "+Math.round(u.n); }
function toAin(lat,lng){ const c=datum(lat,lng,WGS,INT24,AIN.map(x=>-x)), u=utmFwd(c[0],c[1],INT24); return u.z+bandOf(lat)+" "+Math.round(u.E)+" "+Math.round(u.n); }
const MC=["ABCDEFGH","JKLMNPQR","STUVWXYZ"], MR="ABCDEFGHJKLMNPQRSTUV";
function toMGRS(lat,lng){ const u=utmFwd(lat,lng), e=Math.floor(u.E), n=Math.floor(u.n); return u.z+bandOf(lat)+" "+MC[(u.z-1)%3][Math.floor(e/1e5)-1]+MR[(Math.floor(n/1e5)+(u.z%2?0:5))%20]+" "+z2(e%1e5,5)+" "+z2(n%1e5,5); }
function fromMGRS(z,b,c,r,e,n){ const ci=MC[(z-1)%3].indexOf(c), ri=MR.indexOf(r); if(ci<0||ri<0||BANDS.indexOf(b)<0) return null; const k=10**(5-e.length), E=(ci+1)*1e5+ +e*k+(k>1?k/2:0); let N=((ri-(z%2?0:5)+20)%20)*1e5+ +n*k+(k>1?k/2:0);
  const south=b<"N", lo=BANDS.indexOf(b)*8-80, base=utmFwd(lo,(z-1)*6-177).n-1e5; while(N<base) N+=2e6; return utmInv(z,E,N,south); }
const ddm=(v,p,q,w)=>{ const s=v<0?q:p; v=Math.abs(v); let d=Math.floor(v), m=(v-d)*60; if(m>=59.9995){ m=0; d++; } return s+z2(d,w)+"° "+m.toFixed(3).padStart(6,"0")+"'"; };
const nmea=(v,p,q,w)=>{ const s=v<0?q:p; v=Math.abs(v); let d=Math.floor(v), m=(v-d)*60; if(m>=59.999995){ m=0; d++; } return z2(d,w)+m.toFixed(5).padStart(8,"0")+","+s; };
const OLC="23456789CFGHJMPQRVWX";
function toPlus(lat,lng){ let a=Math.floor((Math.min(lat,89.9999)+90)*8000+1e-6), b=Math.floor((lng+180)*8000+1e-6), o=""; for(let i=0;i<5;i++){ o=OLC[a%20]+OLC[b%20]+o; a=Math.floor(a/20); b=Math.floor(b/20); } return o.slice(0,8)+"+"+o.slice(8); }
function fromPlus(s){ const c=s.replace("+",""); let a=0,b=0,st=20; for(let i=0;i<10;i+=2){ a+=OLC.indexOf(c[i])*st; b+=OLC.indexOf(c[i+1])*st; st/=20; } return [a-90+st*10,b-180+st*10]; }
/* الصيغ: الرمز، الاسم، الوصف */
const FORMATS=[["dec","عشري (قوقل)","الدارج في الواتساب وقوقل"],["ddm","جارمن (درجات ودقائق)","الصيغة الأصلية في أجهزة جارمن"],["dms","درجات ودقائق وثواني","خرائط ومعاملات رسمية"],["utm","UTM","بالأمتار، WGS84"],["mgrs","MGRS","الشبكة العسكرية"],["nova","نوفاتيل (عشري 11 خانة)","مثل سجلات NovAtel"],["nmea","NMEA","الصيغة الخام من أجهزة GPS"],["plus","رمز بلس (Plus Code)","رموز قوقل القصيرة"],["ain","UTM عين العبد 1970","خرائط السعودية القديمة، تقريبي بحدود 20 متر"]];
function fmtCoord(lat,lng,f){ switch(f){
  case "ddm": return ddm(lat,"N","S",2)+"  "+ddm(lng,"E","W",3); case "dms": return toDMS(lat,"N","S")+" "+toDMS(lng,"E","W"); case "utm": return toUTM(lat,lng); case "mgrs": return toMGRS(lat,lng);
  case "nova": return lat.toFixed(11)+", "+lng.toFixed(11); case "nmea": return nmea(lat,"N","S",2)+","+nmea(lng,"E","W",3); case "plus": return toPlus(lat,lng); case "ain": return toAin(lat,lng); default: return lat.toFixed(6)+", "+lng.toFixed(6); } }
function parseCoord(t,ain){
  t=String(t).replace(/[٠-٩]/g,c=>"٠١٢٣٤٥٦٧٨٩".indexOf(c)).replace(/٫/g,".").replace(/،/g,",").replace(/%2C/gi,",").replace(/[\u200e\u200f\u202a-\u202e\u2066-\u2069]/g,"").trim();
  const ok=c=>c&&isFinite(c[0])&&isFinite(c[1])&&Math.abs(c[0])<=90&&Math.abs(c[1])<=180?[c[0],c[1]]:null, U=t.toUpperCase(); let m;
  if(!/^(HTTPS?|GEO):/.test(U)){
    if(m=U.match(/(?:^|\s)([23456789C][23456789CFGHJMPQRV][23456789CFGHJMPQRVWX]{6}\+[23456789CFGHJMPQRVWX]{2})/)) return ok(fromPlus(m[1]));
    if(m=U.match(/(\d{2,3})(\d{2}\.\d+)\s*,\s*([NS])\s*,\s*(\d{3})(\d{2}\.\d+)\s*,\s*([EW])/)) return ok([(+m[1]+m[2]/60)*(m[3]==="S"?-1:1),(+m[4]+m[5]/60)*(m[6]==="W"?-1:1)]);
    if((m=U.match(/^(?:MGRS[:\s]*)?(\d{1,2})\s*([C-HJ-NP-X])\s*([A-HJ-NP-Z])([A-HJ-NP-V])\s*(\d{1,5})\s+(\d{1,5})$/))&&m[5].length===m[6].length) return ok(fromMGRS(+m[1],m[2],m[3],m[4],m[5],m[6]));
    if((m=U.match(/^(?:MGRS[:\s]*)?(\d{1,2})\s*([C-HJ-NP-X])\s*([A-HJ-NP-Z])([A-HJ-NP-V])\s*(\d{2,10})$/))&&m[5].length%2===0){ const h=m[5].length/2; return ok(fromMGRS(+m[1],m[2],m[3],m[4],m[5].slice(0,h),m[5].slice(h))); }
    if(m=U.match(/^(?:UTM[:\s]*)?(\d{1,2})\s*([C-HJ-NP-X])[\s,]+(\d{6}(?:\.\d+)?)\s*(?:M?E)?[\s,]+(\d{1,8}(?:\.\d+)?)\s*(?:M?N)?$/)){ if(+m[1]<1||+m[1]>60) return null; const c=utmInv(+m[1],+m[3],+m[4],m[2]<"N",ain?INT24:WGS); return ok(ain?datum(c[0],c[1],INT24,WGS,AIN):c); }
  }
  const num="(\\d+(?:\\.\\d+)?)", part=num+"\\s*[°ºd\\s]\\s*(?:"+num+"\\s*(?:['′’m]|\\s|(?=[NSEW]|$|,))\\s*)?(?:"+num+"\\s*(?:[\"″”s]|''|’’)?\\s*)?";
  const v=(h,d,a,b)=>(+d+(+a||0)/60+(+b||0)/3600)*(/[SW]/i.test(h)?-1:1), two=(A)=>{ const la=A.find(x=>/[NS]/i.test(x[0])), lo=A.find(x=>/[EW]/i.test(x[0])); return la&&lo?ok([v(...la),v(...lo)]):null; };
  if(!/^(https?|geo):/i.test(t)){
    m=[...t.matchAll(new RegExp("([NSEW])\\s*"+part,"gi"))]; if(/^\s*[NSEW]/i.test(t)&&m.length>=2){ const r=two(m.map(x=>[x[1],x[2],x[3],x[4]])); if(r) return r; }
    m=[...t.matchAll(new RegExp(part+"([NSEW])","gi"))]; if(m.length>=2){ const r=two(m.map(x=>[x[4],x[1],x[2],x[3]])); if(r) return r; }
    m=[...t.matchAll(new RegExp(num+"\\s*([NSEW])(?![A-Z])","gi"))]; if(m.length>=2){ const r=two(m.map(x=>[x[2],x[1]])); if(r) return r; }
    m=[...t.matchAll(/(?:^|[\s,])([NSEW])\s*(\d+(?:\.\d+)?)/gi)]; if(m.length>=2){ const r=two(m.map(x=>[x[1],x[2]])); if(r) return r; }
  }
  m=t.match(/!3d(-?\d+\.\d+)!4d(-?\d+\.\d+)/)||t.match(/[?&](?:q|query|destination|ll)=(-?\d+(?:\.\d+)?),\s*(-?\d+(?:\.\d+)?)/)||t.match(/@(-?\d+\.\d+),(-?\d+\.\d+)/);
  if(!m&&!/^(https?|geo):/i.test(t)) { m=t.match(/^[^\d-]*(-?\d+(?:\.\d+)?)\s*[,\s]\s*(-?\d+(?:\.\d+)?)[^\d]*$/); if(m&&/\p{L}/u.test(t)&&!(m[1].includes(".")&&m[2].includes("."))) m=null; }
  if(!m&&/^geo:/i.test(t)) m=t.match(/geo:(-?\d+(?:\.\d+)?),(-?\d+(?:\.\d+)?)/i);
  return m?ok([+m[1],+m[2]]):null;
}
/* بلاطات الخريطة */
function tileXY(lat,lng,z){ const n=2**z, s=Math.asinh(Math.tan(lat*RAD)); return [Math.min(n-1,Math.max(0,Math.floor((lng+180)/360*n))),Math.min(n-1,Math.max(0,Math.floor((1-s/Math.PI)/2*n)))]; }
function tilesInBox(n,s,e,w,z0,z1){ const o=[]; for(let z=z0;z<=z1;z++){ const a=tileXY(n,w,z), b=tileXY(s,e,z); for(let x=a[0];x<=b[0];x++) for(let y=a[1];y<=b[1];y++){ o.push(z+"/"+x+"/"+y); if(o.length>20000) return o; } } return o; }
function tilesAlong(pts,z0,z1){ const o=new Set(); for(let z=z0;z<=z1;z++) for(let i=0;i<pts.length;i++){ const a=i?pts[i-1]:pts[i], n=Math.max(1,Math.ceil(haversine(a,pts[i])/900)); for(let k=1;k<=n;k++){ const [x,y]=tileXY(a[0]+(pts[i][0]-a[0])*k/n,a[1]+(pts[i][1]-a[1])*k/n,z); for(let u=-1;u<2;u++) for(let v=-1;v<2;v++) o.add(z+"/"+(x+u)+"/"+(y+v)); } } return [...o]; }
function areaM2(p){ if(p.length<3) return 0; const k=EARTH*RAD, c=Math.cos(p[0][0]*RAD); let s=0; for(let i=0;i<p.length;i++){ const a=p[i], b=p[(i+1)%p.length]; s+=(a[1]*b[0]-b[1]*a[0]); } return Math.abs(s)/2*k*k*c; }
if(typeof module!=="undefined") module.exports={FORMATS,shortcut,haversine,bearingDeg,Follower,trackStats,sunDay,moon,KAABA,toDMS,toUTM,parseCoord,fmtCoord,tileXY,tilesInBox,tilesAlong,areaM2};
