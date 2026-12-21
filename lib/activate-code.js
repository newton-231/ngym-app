function createActivationError(code, statusCode) {
    const error = new Error(code);
    error.statusCode = statusCode;
    return error;
}

function parseDate(value) {
    const date = value && typeof value.toDate === 'function'
        ? value.toDate()
        : new Date(value);
    return Number.isNaN(date.getTime()) ? null : date;
}

module.exports = async function activateCode(db, uid, code) {
    const codeRef = db.collection('codes').doc(code);
    const userRef = db.collection('users').doc(uid);

    return db.runTransaction(async transaction => {
        const [codeDoc, userDoc] = await Promise.all([
            transaction.get(codeRef),
            transaction.get(userRef)
        ]);
        const codeData = codeDoc.exists ? codeDoc.data() : {};
        const expiresAt = parseDate(codeData.expiresAt);
        const days = Number(codeData.days);

        if (!codeDoc.exists || codeData.isUsed === true || !expiresAt || expiresAt <= new Date()) {
            throw createActivationError('INVALID_CODE', 400);
        }
        if (!Number.isInteger(days) || days < 1 || days > 365) {
            throw createActivationError('INVALID_CODE_DURATION', 400);
        }
        if (!userDoc.exists || !userDoc.data()?.phone) {
            throw createActivationError('PHONE_REQUIRED', 403);
        }

        const userData = userDoc.data();
        if (!codeData.phone || userData.phone !== codeData.phone) {
            throw createActivationError('PHONE_MISMATCH', 403);
        }

        const now = new Date();
        const currentEnd = parseDate(userData.subscriptionEndDate);
        const startDate = currentEnd && currentEnd > now ? currentEnd : now;
        const subscriptionEndDate = new Date(startDate.getTime() + days * 86400000);
        const end = subscriptionEndDate.toISOString();
        const nowIso = now.toISOString();

        transaction.update(codeRef, {
            isUsed: true,
            usedAt: nowIso,
            usedBy: uid
        });
        transaction.set(userRef, {
            subscriptionEndDate: end,
            updatedAt: nowIso
        }, { merge: true });
        transaction.set(db.collection('phones').doc(codeData.phone), {
            subscriptionEndDate: end,
            lastActivatedAt: nowIso
        }, { merge: true });

        return end;
    });
};
