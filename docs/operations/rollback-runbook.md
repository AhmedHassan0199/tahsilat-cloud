# Runbook: Rollback للـWorker وD1

## Worker rollback

استخدمه عندما يكون الكود الجديد هو المشكلة ولا يوجد تلف بيانات.

1. اعرض الإصدارات:

   ```powershell
   npx wrangler versions list
   ```

2. طابق `DEPLOYMENT_GIT_SHA` الظاهر في `/api/health` مع Git commit المطلوب.
3. أعد الإصدار السابق:

   ```powershell
   npx wrangler rollback <WORKER_VERSION_ID>
   ```

4. نفذ smoke test وتحقق من Logs/Traces.
5. أصلح السبب في branch جديد؛ لا تعاود النشر المباشر من الجهاز.

## D1 rollback قبل migration

كل production workflow يسجل bookmark قبل تطبيق migrations. عند فشل migration:

1. أوقف النشر والحركات قدر الإمكان.
2. احتفظ بالـbookmark الحالي وبـbookmark ما قبل النشر.
3. أعد Worker للإصدار المتوافق أولًا إذا كان الكود الجديد يكتب بصيغة غير متوافقة.
4. أعد D1 إلى bookmark ما قبل migration:

   ```powershell
   npx wrangler d1 time-travel restore tahsilat-db --bookmark=<PRE_DEPLOYMENT_BOOKMARK>
   ```

5. سجّل `previous_bookmark` الناتج حتى يمكن undo.
6. تحقق من سلامة العلاقات والأرصدة والتقارير.

## ترتيب القرار

- كود فقط: Worker rollback.
- migration غير متوافق ولم تبدأ كتابات جديدة مهمة: Worker rollback ثم D1 restore.
- توجد كتابات صحيحة بعد migration: لا تنفذ Time Travel بصورة عمياء؛ حضّر migration تصحيحية أو دمج بيانات على staging أولًا.
- تلف شامل أو خارج نافذة Time Travel: اتبع `restore-runbook.md` واستخدم R2 dump.

## البيانات الواجب تسجيلها في كل incident

- وقت بداية المشكلة UTC.
- Git SHA وWorker version قبل وبعد.
- D1 bookmark قبل وبعد.
- من اتخذ القرار.
- اختبارات التحقق والنتيجة.
- رابط GitHub Actions run وIssue التنبيه.

المرجع: [Workers rollbacks](https://developers.cloudflare.com/workers/configuration/versions-and-deployments/rollbacks/)، [D1 Time Travel](https://developers.cloudflare.com/d1/reference/time-travel/).
