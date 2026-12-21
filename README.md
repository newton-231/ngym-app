# NGym

تطبيق لياقة باللغة العربية لمتابعة التمارين والتغذية، مع مدرب ذكي وتذكيرات عبر الإشعارات.

## التشغيل والنشر

- يتطلب Node.js 18 أو أحدث.
- ثبّت الحزم باستخدام `npm install`.
- أنشئ CSS الإنتاج باستخدام `npm run build:css`.
- يُنشر التطبيق على Vercel؛ إعداد البناء ينفّذ الأمر السابق ويخدم الملفات الثابتة من جذر المشروع.

## إعدادات البيئة

أضف المتغيرات التالية إلى بيئة Vercel، ولا تضع قيمها السرية في المستودع:

- `FIREBASE_SERVICE_ACCOUNT_JSON`: بيانات اعتماد حساب خدمة Firebase بصيغة JSON.
- `GEMINI_API_KEY`: مفتاح Gemini الذي يستخدمه API المدرب.
- `ADMIN_SECRET` و`ADMIN_PASSWORD`: حماية واجهات الإدارة.
- `CRON_SECRET`: حماية مهمة التذكير اليومية.

يستخدم التطبيق Firebase Authentication وFirestore وFirebase Cloud Messaging. إعدادات Firebase العامة وVAPID موجودة في `index.html`. بعد مراجعة القواعد للمشروع، انشرها وسياسات TTL بتشغيل `firebase deploy --only firestore:rules,firestore:indexes,storage` من جذر المستودع. ستحتاج Firestore CLI إلى تفعيل TTL على `security_logs.date` و`rate_limits.expiresAt` بعد النشر.

## التحقق

- `npm run build:css`
- `node --test test/rate-limit.test.js`
- `node --check api/chat.js`

لا يتضمن المستودع ترخيصاً؛ نشره عاماً لا يمنح تلقائياً إذناً بإعادة استخدام الكود.
