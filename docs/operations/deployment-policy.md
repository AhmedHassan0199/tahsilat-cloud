# سياسة النشر

- `production-updates-2026-07-20` ينشر إلى Worker وD1 الخاصين بـstaging فقط.
- `main` هو مسار الإنتاج، ولا ينشر إلا بواسطة `Deploy Production` بعد نجاح `CI`.
- `npm run deploy` وproduction migrations من الجهاز محظوران برمجيًا.
- كل deployment يحمل `DEPLOYMENT_GIT_SHA` ويمكن التحقق منه من `/api/health`.
- GitHub environment باسم `production` يجب ضبطه بمراجع إلزاميين قبل السماح بالنشر.
- الأسرار المطلوبة في GitHub environments: `CLOUDFLARE_API_TOKEN`، والمتغير `CLOUDFLARE_ACCOUNT_ID`.
- قبل كل production migration يسجل workflow الـD1 bookmark.
- عند الطوارئ استخدم rollback runbook، ولا تتجاوز الاختبارات بإعادة تفعيل النشر المحلي.

## التنبيهات

- Workers Logs مفعلة 100% حاليًا لسهولة التحقيق.
- Traces مفعلة 5% في الإنتاج و100% في staging.
- `Production Health Monitor` يفحص الإنتاج كل 15 دقيقة ويفتح/يحدث GitHub Issue عند الفشل.
- فعّل إشعارات GitHub للبريد/الهاتف على repository حتى تصل Issues فورًا.
- راجع Workers Issues وObservability أسبوعيًا، ثم عدّل sampling حسب التكلفة والحجم.
