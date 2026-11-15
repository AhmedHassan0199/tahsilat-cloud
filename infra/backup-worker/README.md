# Tahsilat D1 daily backup

Workflow يومي يبدأ الساعة 22:00 UTC (01:00 بتوقيت الرياض) ويصدّر `tahsilat-db` إلى R2 bucket باسم `tahsilat-d1-backups`.

## التفعيل مرة واحدة

1. فعّل R2 على حساب Cloudflare وأنشئ bucket:
   `npx wrangler r2 bucket create tahsilat-d1-backups`
2. أنشئ Cloudflare API Token محدود الصلاحية إلى D1 Read وD1 Export للقاعدة المطلوبة.
3. من هذا المجلد نفذ `npx wrangler secret put D1_REST_API_TOKEN` وأدخل القيمة في الـprompt الآمن.
4. نفذ `npm test` ثم `npm run deploy`.
5. شغّل Workflow يدويًا أول مرة وتحقق من وجود SQL object في R2.

لا تحفظ التوكن في Git أو ملفات `.dev.vars` المشتركة.

المرجع: [Cloudflare D1 backup Workflow](https://developers.cloudflare.com/workflows/examples/backup-d1/).
