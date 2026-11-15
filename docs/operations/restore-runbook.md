# Runbook: استعادة نظام تحصيلات

## الهدف

استعادة الخدمة أو البيانات بأقل فقد ممكن. قاعدة الإنتاج هي `tahsilat-db` والنسخ اليومية تحفظ في R2 داخل `tahsilat-d1-backups/production/YYYY-MM-DD/`.

## قواعد إلزامية قبل أي استعادة

1. أوقف أي نشر أو migration جارٍ.
2. سجّل Git commit وWorker version الحاليين.
3. خذ bookmark للحالة الحالية حتى يمكن التراجع عن الاستعادة:

   ```powershell
   npx wrangler d1 time-travel info tahsilat-db
   ```

4. صدّر نسخة SQL إضافية قبل التغيير:

   ```powershell
   npx wrangler d1 export tahsilat-db --remote --output restore-tests/pre-restore-production.sql
   ```

5. لا تختبر الاستعادة لأول مرة على الإنتاج؛ استخدم `tahsilat-db-staging`.

## اختيار أسلوب الاستعادة

- خطأ حديث ضمن نافذة Time Travel: استخدم Time Travel؛ هو الأسرع والأدق.
- فقد/فساد أقدم من نافذة Time Travel: استخدم أحدث SQL dump سليم من R2.
- خطأ في Worker بدون تلف بيانات: لا تستعد D1؛ نفّذ Worker rollback فقط.

## استعادة D1 بواسطة Time Travel

1. حدد التوقيت المطلوب بصيغة UTC، ثم اعرض الـbookmark:

   ```powershell
   npx wrangler d1 time-travel info tahsilat-db --timestamp="2026-11-16T12:00:00Z"
   ```

2. راجع التوقيت والـbookmark مع مسؤول ثانٍ.
3. نفذ الاستعادة:

   ```powershell
   npx wrangler d1 time-travel restore tahsilat-db --bookmark=<BOOKMARK>
   ```

4. احتفظ بقيمة `previous_bookmark` التي يعرضها Wrangler؛ هذه هي وسيلة undo.
5. تحقق من `/api/health` ثم نفذ استعلامات التحقق أدناه.

## استعادة SQL dump من R2

1. نزّل النسخة المطلوبة محليًا:

   ```powershell
   npx wrangler r2 object get tahsilat-d1-backups/production/YYYY-MM-DD/<FILE>.sql --file restore-tests/restore.sql
   ```

2. أنشئ قاعدة اختبار جديدة أو استخدم staging بعد التأكد أنها لا تحتوي بيانات مطلوبة.
3. طبّق migrations لإنشاء schema، ثم صدّر/جهّز نسخة data-only. لأن بعض جداول النظام بينها مراجع دائرية (`collections` و`invoices`)، يجب تعطيل فحص المفاتيح أثناء bulk import ثم تشغيل `foreign_key_check` فورًا بعده:

   ```powershell
   npx wrangler d1 migrations apply DB --env staging --remote
   # يجب أن يبدأ ملف البيانات بالسطر التالي:
   # PRAGMA foreign_keys=OFF;
   npx wrangler d1 execute DB --env staging --remote --file restore-tests/restore-data.sql
   npx wrangler d1 execute DB --env staging --remote --command="PRAGMA foreign_key_check;"
   ```

   النتيجة المقبولة لـ`foreign_key_check` هي مصفوفة نتائج فارغة. لا تستخدم النسخة إذا ظهر أي صف.

4. نفذ التحقق الوظيفي والعددي وقارن أعداد الجداول الرئيسية مع المصدر.
5. استعادة dump إلى الإنتاج تتطلب نافذة صيانة وموافقة صريحة؛ لا تستورد فوق جداول قائمة. أنشئ قاعدة بديلة، تحقق منها، ثم غيّر binding في deployment مضبوط بدل المزج داخل قاعدة تالفة.

## التحقق بعد الاستعادة

```powershell
npx wrangler d1 execute tahsilat-db-staging --remote --command="PRAGMA foreign_key_check;"
npx wrangler d1 execute tahsilat-db-staging --remote --command="SELECT 'customers' AS entity, COUNT(*) AS count FROM customers UNION ALL SELECT 'invoices', COUNT(*) FROM invoices UNION ALL SELECT 'collections', COUNT(*) FROM collections UNION ALL SELECT 'delivery_notes', COUNT(*) FROM delivery_notes;"
node scripts/smoke-test.mjs "https://tahsilat-system-staging.tahsilat-epc.workers.dev"
```

تحقق يدويًا أيضًا من تسجيل الدخول، كشف حساب عميل، فاتورة، إذن تسليم، ونسخة Excel/PDF.

## Undo لاستعادة خاطئة

استخدم `previous_bookmark` الذي تم تسجيله قبل/أثناء الاستعادة:

```powershell
npx wrangler d1 time-travel restore tahsilat-db --bookmark=<PREVIOUS_BOOKMARK>
```

## سجل اختبار الـRunbook

- التاريخ: 2026-11-16
- الهدف: `tahsilat-db-staging`
- الاختبار: تصدير الإنتاج، تطبيق 35 migration على staging، استيراد 8,069 استعلام بيانات، ثم فحص العلاقات والأعداد.
- نتيجة المقارنة: customers=261، invoices=295، collections=946، delivery_notes=317، supply_orders=355 في كل من production وstaging.
- نتيجة `PRAGMA foreign_key_check`: لا توجد مخالفات.
- لا تُعتبر الدورة الكاملة ناجحة إلا بعد نشر Worker staging وتسجيل HTTP 200 من `/api/health`.

المراجع: [D1 Time Travel](https://developers.cloudflare.com/d1/reference/time-travel/)، [D1 import/export](https://developers.cloudflare.com/d1/best-practices/import-export-data/).
