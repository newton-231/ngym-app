const admin = require('firebase-admin');
const activateCode = require('../lib/activate-code');
const { consumeRateLimit, getClientIp } = require('../lib/rate-limit');

function getDatabase() {
    if (!admin.apps.length) {
        const serviceAccount = JSON.parse(process.env.FIREBASE_SERVICE_ACCOUNT_JSON || '{}');
        if (!serviceAccount.project_id || !serviceAccount.client_email || !serviceAccount.private_key) {
            throw new Error('FIREBASE_SERVICE_ACCOUNT_JSON is not configured');
        }
        admin.initializeApp({
            credential: admin.credential.cert({
                projectId: serviceAccount.project_id,
                clientEmail: serviceAccount.client_email,
                privateKey: serviceAccount.private_key.replace(/\\n/g, '\n')
            })
        });
    }
    return admin.firestore();
}

module.exports = async function handler(req, res) {
    if (req.method !== 'POST') {
        return res.status(405).json({ error: 'Method Not Allowed' });
    }
    const uid = await verifyFirebaseRequest(req, res);
    if (!uid) return;

    try {
        const db = getDatabase();
        const limit = await consumeRateLimit(
            db,
            `activation:${uid}:${getClientIp(req)}`,
            10,
            60 * 60 * 1000
        );
        if (!limit.allowed) {
            return res.status(429).json({
                error: 'محاولات كثيرة، حاول لاحقاً',
                retryAfter: limit.retryAfter
            });
        }

        let body = req.body || {};
        if (typeof body === 'string') body = JSON.parse(body);

        const code = typeof body.code === 'string' ? body.code.trim().toUpperCase() : '';
        if (!/^NGYM-[A-Z0-9]{8,}$/.test(code)) {
            return res.status(400).json({ error: 'الكود غير صالح' });
        }

        const result = await activateCode(db, uid, code);

        return res.status(200).json({ subscriptionEndDate: result });
    } catch (error) {
        if (error.statusCode === 400) {
            return res.status(400).json({ error: error.message === 'INVALID_CODE_DURATION' ? 'مدة الكود غير صالحة' : 'الكود غير صالح أو منتهي أو مستخدم مسبقاً' });
        }
        if (error.statusCode === 403) {
            return res.status(403).json({ error: error.message === 'PHONE_REQUIRED' ? 'لم يتم تسجيل رقم هاتف' : 'الكود مخصص لرقم آخر' });
        }
        console.error('Redeem API error:', error);
        return res.status(500).json({ error: 'تعذر تفعيل الاشتراك حالياً' });
    }
};

async function verifyFirebaseRequest(req, res) {
    const authorization = req.headers.authorization || '';
    if (!authorization.startsWith('Bearer ')) {
        res.status(401).json({ error: 'يجب تسجيل الدخول أولاً' });
        return null;
    }
    try {
        getDatabase();
        const token = authorization.slice('Bearer '.length).trim();
        const decodedToken = await admin.auth().verifyIdToken(token);
        return decodedToken.uid;
    } catch (error) {
        console.error('Firebase ID Token verification failed:', error);
        res.status(401).json({ error: 'رمز المصادقة غير صالح' });
        return null;
    }
}
