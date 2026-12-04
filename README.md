# متجر شحن يلا لودو وهمي 💎

مشروع Cloudflare Worker + Static Assets + D1. الواجهة عربية RTL، مع كتالوج باقات، نموذج طلب، لوحة إدارة، وحفظ الطلبات.

## قبل النشر
- تحتاج حساب Cloudflare مجاني.
- أنشئ قاعدة D1 باسم `yalla-ludo-store-db`.
- انسخ Database ID إلى `wrangler.toml` بدل `REPLACE_WITH_YOUR_D1_DATABASE_ID`.
- لا تضع أي كلمات مرور أو Tokens في ملفات `public`.

## تشغيل محلي
```bash
npm install -g wrangler
npx wrangler d1 create yalla-ludo-store-db
# انسخ database_id إلى wrangler.toml
npx wrangler d1 migrations apply yalla-ludo-store-db --local
npx wrangler dev
```
افتح العنوان المحلي الذي يظهره Wrangler.

## نشر قاعدة البيانات والموقع
```bash
npx wrangler d1 migrations apply yalla-ludo-store-db --remote
npx wrangler deploy
```

## إنشاء مدير أول مرة
تسجيل الإدارة مغلق افتراضيًا ولا توجد بيانات دخول ثابتة.
تحتاج Node.js على جهاز كمبيوتر أو بيئة طرفية:
```bash
node scripts/SETUP_ADMIN.mjs اسم_المستخدم كلمة_مرور_طويلة_جدا
npx wrangler d1 execute yalla-ludo-store-db --remote --file=admin-init.sql
```
احذف `admin-init.sql` بعد التنفيذ. استخدم كلمة مرور فريدة لا تقل عن 12 حرفًا.
> ملاحظة أمنية: هذا الإصدار الأولي يستخدم SHA-256 مع جلسة عشوائية في D1. قبل استقبال بيانات أو تشغيل تجاري واسع، يُنصح بترقية المصادقة إلى Password KDF مثل PBKDF2/Argon2، وإضافة CSRF protection وrate limiting على مستوى Cloudflare.

## تعبئة الباقات الأولية
أنشئ ملف `seed.sql` أو نفّذ أوامر INSERT عبر `wrangler d1 execute`. مثال:
```sql
INSERT INTO packages(type,amount,price,active) VALUES
('diamonds',153000,2100,1),
('diamonds',217200,2600,1),
('diamonds',256100,3100,1),
('diamonds',308600,3600,1),
('diamonds',356100,4000,1),
('diamonds',412000,4500,1),
('diamonds',452400,4900,1),
('diamonds',502200,5150,1),
('diamonds',602800,5850,1),
('diamonds',713500,6200,1),
('diamonds',803300,6700,1),
('diamonds',911200,7300,1),
('diamonds',1000000,10000,1),
('diamonds',2000000,17000,1),
('diamonds',3000000,23000,1),
('diamonds',4000000,30000,1),
('diamonds',5000000,36000,1),
('royal',1860,1900,1),
('royal',2408,2500,1),
('royal',2790,2850,1),
('royal',3338,3450,1),
('royal',3720,3800,1),
('royal',4650,4750,1);
```
احفظ النص باسم `seed.sql` ثم:
```bash
npx wrangler d1 execute yalla-ludo-store-db --remote --file=seed.sql
```

## ربط تليجرام
بعد حفظ الطلب، يفتح الموقع البوت برابط `?start=ORDER_ID`. هذا لا يرسل تفاصيل الطلب كاملة تلقائيًا؛ يحتاج البوت إلى Webhook/كود خلفي ليسترجع الطلب من Worker API. لا تعتبر الطلب مستلمًا في البوت قبل تنفيذ هذا الربط. يمكن للعميل الاحتفاظ برقم الطلب.

## ملاحظات مهمة
- الطلبات تُسجل كـ `new` وتحتاج مراجعة إدارية.
- لا يوجد دفع إلكتروني مدمج ولا شحن تلقائي.
- العروض غير مفعلة افتراضيًا.
- لا تطلب من العميل كلمة مرور اللعبة أو OTP.
- بيانات الأسعار المدخلة هي البيانات التي زود بها صاحب المشروع، ويجب مراجعتها قبل النشر الفعلي.
- لا توجد تقييمات أو أعداد عملاء وهمية.
- هذا إصدار تأسيسي؛ راجع متطلبات الأمان والخصوصية والقوانين وشروط اللعبة قبل التشغيل الفعلي.
