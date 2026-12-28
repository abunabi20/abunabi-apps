"use strict";
/* قفل الدخول: حساب صاحب التطبيق فقط. بعد أول دخول ينفتح الجهاز بدون نت. */
const OWNER="abed8ebb24a5da0451446f6ca94dc16c3c159018e3713bea8a602ade1d62774b";
function gate(open){
  if(QWEB.kvGet("qa_owner")===OWNER) return open();
  const load=u=>new Promise((ok,no)=>{ const s=document.createElement("script"); s.src=u; s.onload=ok; s.onerror=no; document.head.appendChild(s); });
  const b=document.createElement("div"); b.id="gate";
  b.innerHTML='<form><div style="font-size:46px">🏜️</div><h1>قاهر الصحراء</h1><p>تطبيق خاص. ادخل بنفس حساب برامجك.</p><input id="gE" type="email" autocomplete="username" placeholder="الإيميل" required dir="ltr"><input id="gP" type="password" autocomplete="current-password" placeholder="كلمة المرور" required dir="ltr"><button class="primary" id="gB">دخول</button><p id="gM" role="alert"></p></form>';
  document.body.appendChild(b); const say=t=>b.querySelector("#gM").textContent=t;
  b.querySelector("form").onsubmit=async e=>{ e.preventDefault(); const btn=b.querySelector("#gB"); btn.disabled=true; say("جاري الدخول…");
    try{
      if(!window.firebase||!firebase.auth){ await load("../shared/firebase-config.js"); await load("firebase-app-compat.js"); await load("firebase-auth-compat.js"); }
      if(!firebase.apps.length) firebase.initializeApp(window.FIREBASE_CONFIG);
      const a=firebase.auth(); await a.setPersistence(firebase.auth.Auth.Persistence.NONE);
      const u=(await a.signInWithEmailAndPassword(b.querySelector("#gE").value.trim(),b.querySelector("#gP").value)).user;
      const d=await crypto.subtle.digest("SHA-256",new TextEncoder().encode((u.email||"").toLowerCase())), h=[...new Uint8Array(d)].map(x=>x.toString(16).padStart(2,"0")).join("");
      await a.signOut();
      if(h!==OWNER){ say("هذا الحساب ما له صلاحية"); } else { QWEB.kvSet("qa_owner",OWNER); b.remove(); open(); return; }
    }catch(x){ const c=x&&x.code||""; say(/credential|password|user-not|invalid-email/.test(c)?"الإيميل أو كلمة المرور غير صحيحة":/too-many/.test(c)?"محاولات كثيرة، انتظر شوي وحاول":!navigator.onLine||/network/.test(c)||!c?"تحتاج نت لأول دخول فقط":"تعذر الدخول: "+c); }
    btn.disabled=false; };
}
