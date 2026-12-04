const json = (data, status=200) => new Response(JSON.stringify(data), {
  status, headers: { "content-type": "application/json; charset=utf-8", "cache-control": "no-store" }
});
const corsHeaders = {};
const cookieName = "yl_admin";
const enc = new TextEncoder();

async function sha256(text) {
  const digest = await crypto.subtle.digest("SHA-256", enc.encode(text));
  return [...new Uint8Array(digest)].map(x=>x.toString(16).padStart(2,"0")).join("");
}
function cookie(req, name) {
  const raw = req.headers.get("Cookie") || "";
  const part = raw.split(";").map(x=>x.trim()).find(x=>x.startsWith(name+"="));
  return part ? decodeURIComponent(part.slice(name.length+1)) : "";
}
async function isAdmin(req, env) {
  const token = cookie(req, cookieName);
  if (!token) return false;
  const row = await env.DB.prepare("SELECT value FROM settings WHERE key=?").bind("session:"+token).first();
  return !!row;
}
async function requireAdmin(req, env) {
  if (!(await isAdmin(req, env))) return json({error:"يلزم تسجيل دخول الإدارة"},401);
  return null;
}
async function audit(env, action, detail="") {
  await env.DB.prepare("INSERT INTO audit_log(admin_username,action,detail) VALUES(?,?,?)")
    .bind("admin", action, detail).run();
}
async function api(req, env) {
  const url = new URL(req.url), path = url.pathname, method = req.method;
  if (path === "/api/health") return json({ok:true, service:"yalla-ludo-store"});
  if (path === "/api/config" && method === "GET") {
    const rows = await env.DB.prepare("SELECT key,value FROM settings WHERE key IN ('store_description','maintenance')").all();
    const settings = Object.fromEntries((rows.results||[]).map(x=>[x.key,x.value]));
    return json({storeName:env.STORE_NAME||"شحن يلا لودو وهمي 💎", bot:env.TELEGRAM_BOT_URL, work:env.WORK_CHANNEL_URL, guarantees:env.GUARANTEE_CHANNEL_URL, settings});
  }
  if (path === "/api/catalog" && method === "GET") {
    const p = await env.DB.prepare("SELECT id,type,amount,price,active FROM packages WHERE active=1 ORDER BY type,price").all();
    const o = await env.DB.prepare("SELECT id,title,amount,price,old_price,starts_at,ends_at FROM offers WHERE active=1 AND (ends_at IS NULL OR ends_at > datetime('now')) ORDER BY id DESC").all();
    return json({packages:p.results||[],offers:o.results||[]});
  }
  if (path === "/api/orders" && method === "POST") {
    const body = await req.json().catch(()=>null);
    if (!body || !["diamonds","royal"].includes(body.type) || !/^[0-9]{4,20}$/.test(String(body.playerId||""))) return json({error:"راجع نوع الخدمة وID اللاعب (أرقام من 4 إلى 20 رقمًا)."},400);
    const pack = await env.DB.prepare("SELECT id,amount,price FROM packages WHERE id=? AND type=? AND active=1").bind(Number(body.packageId),body.type).first();
    if (!pack) return json({error:"الباقة غير متاحة حاليًا."},404);
    const id = "YL"+Date.now().toString(36).toUpperCase()+crypto.randomUUID().slice(0,4).toUpperCase();
    await env.DB.prepare("INSERT INTO orders(id,service_type,package_amount,price,player_id) VALUES(?,?,?,?,?)")
      .bind(id,body.type,pack.amount,pack.price,String(body.playerId)).run();
    return json({ok:true,order:{id,type:body.type,amount:pack.amount,price:pack.price,playerId:String(body.playerId)},botUrl:(env.TELEGRAM_BOT_URL||"https://t.me/Yalla_Ludo1_bot")+"?start="+encodeURIComponent(id)},201);
  }
  if (path === "/api/admin/login" && method === "POST") {
    const body = await req.json().catch(()=>null);
    if (!body?.username || !body?.password) return json({error:"أدخل اسم المستخدم وكلمة المرور."},400);
    const admin = await env.DB.prepare("SELECT username,password_hash FROM admins WHERE username=?").bind(body.username).first();
    if (!admin || await sha256(body.password) !== admin.password_hash) return json({error:"بيانات الدخول غير صحيحة."},401);
    const token = crypto.randomUUID()+crypto.randomUUID();
    await env.DB.prepare("INSERT INTO settings(key,value) VALUES(?,?)").bind("session:"+token,admin.username).run();
    return new Response(JSON.stringify({ok:true}),{headers:{"content-type":"application/json","set-cookie":`${cookieName}=${encodeURIComponent(token)}; HttpOnly; Secure; SameSite=Strict; Path=/; Max-Age=43200`}});
  }
  if (path === "/api/admin/logout" && method === "POST") {
    const token = cookie(req,cookieName);
    if (token) await env.DB.prepare("DELETE FROM settings WHERE key=?").bind("session:"+token).run();
    return new Response("{}",{headers:{"content-type":"application/json","set-cookie":`${cookieName}=; HttpOnly; Secure; SameSite=Strict; Path=/; Max-Age=0`}});
  }
  if (path.startsWith("/api/admin/")) {
    const denied = await requireAdmin(req,env); if (denied) return denied;
    if (path === "/api/admin/summary" && method==="GET") {
      const r = await env.DB.prepare("SELECT status,COUNT(*) count,COALESCE(SUM(price),0) total FROM orders GROUP BY status").all();
      const orders = await env.DB.prepare("SELECT * FROM orders ORDER BY created_at DESC LIMIT 300").all();
      const packages = await env.DB.prepare("SELECT * FROM packages ORDER BY type,price").all();
      const offers = await env.DB.prepare("SELECT * FROM offers ORDER BY id DESC").all();
      return json({stats:r.results||[],orders:orders.results||[],packages:packages.results||[],offers:offers.results||[]});
    }
    if (path === "/api/admin/packages" && method==="POST") {
      const b=await req.json(); if(!["diamonds","royal"].includes(b.type)||!Number.isInteger(+b.amount)||+b.amount<1||!Number.isInteger(+b.price)||+b.price<1) return json({error:"بيانات الباقة غير صحيحة."},400);
      await env.DB.prepare("INSERT INTO packages(type,amount,price,active) VALUES(?,?,?,?)").bind(b.type,+b.amount,+b.price,b.active===false?0:1).run();
      await audit(env,"add_package",`${b.type}:${b.amount}`); return json({ok:true});
    }
    if (path.startsWith("/api/admin/packages/") && method==="PATCH") {
      const id=Number(path.split("/").pop()), b=await req.json();
      await env.DB.prepare("UPDATE packages SET amount=?,price=?,active=? WHERE id=?").bind(+b.amount,+b.price,b.active?1:0,id).run();
      await audit(env,"edit_package",String(id)); return json({ok:true});
    }
    if (path.startsWith("/api/admin/orders/") && method==="PATCH") {
      const id=path.split("/").pop(), b=await req.json();
      if(!["new","review","processing","completed","cancelled"].includes(b.status)) return json({error:"حالة غير صحيحة"},400);
      await env.DB.prepare("UPDATE orders SET status=?,admin_note=? WHERE id=?").bind(b.status,String(b.note||""),id).run();
      await audit(env,"update_order",id); return json({ok:true});
    }
    if (path === "/api/admin/offers" && method==="POST") {
      const b=await req.json();
      await env.DB.prepare("INSERT INTO offers(title,amount,price,old_price,starts_at,ends_at,active) VALUES(?,?,?,?,?,?,?)")
        .bind(String(b.title||"عرض"),+b.amount,+b.price,b.oldPrice?+b.oldPrice:null,b.startsAt||null,b.endsAt||null,b.active?1:0).run();
      await audit(env,"add_offer",String(b.title||"")); return json({ok:true});
    }
    if (path === "/api/admin/settings" && method==="POST") {
      const b=await req.json();
      for (const [k,v] of Object.entries(b)) if(["store_description","maintenance"].includes(k)) await env.DB.prepare("INSERT INTO settings(key,value) VALUES(?,?) ON CONFLICT(key) DO UPDATE SET value=excluded.value").bind(k,String(v)).run();
      await audit(env,"settings_update"); return json({ok:true});
    }
  }
  return json({error:"المسار غير موجود"},404);
}
export default {
  async fetch(req,env) {
    const url=new URL(req.url);
    if(url.pathname.startsWith("/api/")) {
      try { return await api(req,env); } catch(e) { return json({error:"حدث خطأ في الخادم. راجع إعداد قاعدة البيانات.",detail:env.ENVIRONMENT==="development"?String(e):undefined},500); }
    }
    return env.ASSETS.fetch(req);
  }
};
