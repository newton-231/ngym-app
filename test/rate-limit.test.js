const assert = require('node:assert/strict');
const test = require('node:test');
const { consumeRateLimit, getClientIp } = require('../lib/rate-limit');

function createDatabase(records) {
    return {
        records,
        collection(name) {
            return {
                doc(id) {
                    return { collection: name, id };
                }
            };
        },
        async runTransaction(callback) {
            return callback({
                async get(reference) {
                    const record = records.get(`${reference.collection}/${reference.id}`);
                    return {
                        exists: Boolean(record),
                        data: () => record
                    };
                },
                set(reference, data) {
                    records.set(`${reference.collection}/${reference.id}`, data);
                }
            });
        }
    };
}

test('shares request counts across handler instances and resets after the window', async () => {
    const records = new Map();
    const firstInstance = createDatabase(records);
    const secondInstance = createDatabase(records);
    const now = 1_000_000;

    assert.deepEqual(await consumeRateLimit(firstInstance, 'chat:uid:user-1', 2, 60_000, now), {
        allowed: true,
        retryAfter: 0
    });
    assert.equal((await consumeRateLimit(secondInstance, 'chat:uid:user-1', 2, 60_000, now)).allowed, true);
    assert.deepEqual(await consumeRateLimit(secondInstance, 'chat:uid:user-1', 2, 60_000, now), {
        allowed: false,
        retryAfter: 60
    });
    assert.equal((await consumeRateLimit(secondInstance, 'chat:uid:user-1', 2, 60_000, now + 60_000)).allowed, true);

    const [record] = firstInstance.records.values();
    assert.ok(record.expiresAt instanceof Date);
});

test('uses the first forwarded address as the client IP', () => {
    assert.equal(getClientIp({
        headers: { 'x-forwarded-for': '203.0.113.1, 10.0.0.2' },
        socket: { remoteAddress: '127.0.0.1' }
    }), '203.0.113.1');
});
