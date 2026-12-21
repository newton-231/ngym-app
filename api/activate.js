const admin = require('firebase-admin');
const activateCode = require('../lib/activate-code');
const { consumeRateLimit, getClientIp } = require('../lib/rate-limit');
function database() {
    if (!admin.apps.length) {
        const a = JSON.parse(process.env.FIREBASE_SERVICE_ACCOUNT_JSON || '{}');
        admin.initializeApp({ credential: admin.credential.cert({ projectId: a.project_id, clientEmail: a.client_email, privateKey: (a.private_key || '').replace(/\\n/g, '\n') }) });
    }
    return admin.firestore();
}
function normalizeCode(value) { return String(value || '').trim().toUpperCase(); }
module.exports = async (req, res) => {
    if (req.method !== 'POST') return res.status(405).json({ error: 'Method Not Allowed' });
    try {
        const header = req.headers.authorization || '';
        if (!/^Bearer\s+/i.test(header)) return res.status(401).json({ error: 'يجب تسجيل الدخول أولاً' });
        const db = database();
        const decoded = await admin.auth().verifyIdToken(header.replace(/^Bearer\s+/i, '').trim());
        const limit = await consumeRateLimit(
            db,
            `activation:${decoded.uid}:${getClientIp(req)}`,
            10,
            60 * 60 * 1000
        );
        if (!limit.allowed) {
            return res.status(429).json({
                error: 'محاولات كثيرة، حاول لاحقاً',
                retryAfter: limit.retryAfter
            });
        }
        const body = typeof req.body === 'string' ? JSON.parse(req.body) : (req.body || {});
        const code = normalizeCode(body.code);
        if (!/^NGYM-[A-Z0-9]{8,}$/.test(code)) return res.status(400).json({ error: 'الكود غير صالح' });
        const result = await activateCode(db, decoded.uid, code);
        return res.status(200).json({ subscriptionEndDate: result });
    } catch (error) {
        console.error('Activate error details:', error);
        if (error.statusCode === 403) return res.status(403).json({ error: error.message === 'PHONE_REQUIRED' ? 'لم يتم تسجيل رقم هاتف' : 'الكود مخصص لرقم آخر' });
        if (error.statusCode === 400) return res.status(400).json({ error: 'الكود غير صالح أو منتهي' });
        return res.status(500).json({ error: 'تعذر تفعيل الكود حالياً' });
    }
};
