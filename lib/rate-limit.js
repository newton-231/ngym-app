const crypto = require('crypto');

async function consumeRateLimit(db, key, limit, windowMs, now = Date.now()) {
    const documentId = crypto.createHash('sha256').update(key).digest('hex');
    const reference = db.collection('rate_limits').doc(documentId);

    return db.runTransaction(async transaction => {
        const snapshot = await transaction.get(reference);
        const data = snapshot.exists ? snapshot.data() : null;
        const resetAt = data?.resetAt instanceof Date
            ? data.resetAt.getTime()
            : data?.resetAt?.toMillis?.() || 0;

        if (resetAt > now && data.count >= limit) {
            return { allowed: false, retryAfter: Math.ceil((resetAt - now) / 1000) };
        }

        const nextResetAt = resetAt > now ? resetAt : now + windowMs;
        const count = resetAt > now ? Number(data.count || 0) + 1 : 1;
        transaction.set(reference, {
            count,
            resetAt: new Date(nextResetAt),
            expiresAt: new Date(nextResetAt + windowMs)
        });

        return { allowed: true, retryAfter: 0 };
    });
}

function getClientIp(req) {
    return req.headers['x-forwarded-for']?.split(',')[0]?.trim()
        || req.headers['x-real-ip']
        || req.socket?.remoteAddress
        || 'unknown';
}

module.exports = { consumeRateLimit, getClientIp };
