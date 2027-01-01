const assert = require('node:assert/strict');
const test = require('node:test');
const handler = require('../api/ota-update');

function makeResponse() {
    return {
        headers: {},
        statusCode: 200,
        setHeader(name, value) {
            this.headers[name] = value;
        },
        status(code) {
            this.statusCode = code;
            return this;
        },
        json(body) {
            this.body = body;
            return this;
        }
    };
}

test('OTA endpoint returns latest release bundle and checksum', async () => {
    const originalFetch = global.fetch;
    const checksum = 'a'.repeat(64);
    global.fetch = async url => url.includes('api.github.com')
        ? {
            ok: true,
            status: 200,
            json: async () => ({
                tag_name: 'v0.0.2',
                name: 'NGym OTA v0.0.2',
                html_url: 'https://github.com/newton-231/ngym-app/releases/tag/v0.0.2',
                assets: [
                    { name: 'dist.zip', browser_download_url: 'https://example.test/dist.zip' },
                    { name: 'dist.sha256', browser_download_url: 'https://example.test/dist.sha256' }
                ]
            })
        }
        : { ok: true, text: async () => `${checksum}  dist.zip` };

    try {
        const response = makeResponse();
        await handler({
            method: 'POST',
            body: { app_id: 'app.ngym.pro', platform: 'android', version_name: 'builtin' }
        }, response);

        assert.equal(response.statusCode, 200);
        assert.equal(response.body.version, '0.0.2');
        assert.equal(response.body.url, 'https://example.test/dist.zip');
        assert.equal(response.body.checksum, checksum);
        assert.equal(response.headers['Cache-Control'], 'no-store');
    } finally {
        global.fetch = originalFetch;
    }
});

test('OTA endpoint reports current release as up to date', async () => {
    const originalFetch = global.fetch;
    global.fetch = async () => ({
        ok: true,
        status: 200,
        json: async () => ({ tag_name: 'v0.0.2', assets: [] })
    });

    try {
        const response = makeResponse();
        await handler({
            method: 'POST',
            body: { app_id: 'app.ngym.pro', platform: 'ios', version_name: '0.0.2' }
        }, response);

        assert.equal(response.statusCode, 200);
        assert.equal(response.body.version, '0.0.2');
        assert.equal(response.body.kind, 'up_to_date');
    } finally {
        global.fetch = originalFetch;
    }
});

test('OTA endpoint does not offer a release older than the installed app', async () => {
    const originalFetch = global.fetch;
    global.fetch = async () => ({
        ok: true,
        status: 200,
        json: async () => ({ tag_name: 'v1.0.1', assets: [] })
    });

    try {
        const response = makeResponse();
        await handler({
            method: 'POST',
            body: { app_id: 'app.ngym.pro', platform: 'android', version_name: '1.1' }
        }, response);

        assert.equal(response.statusCode, 200);
        assert.equal(response.body.version, '1.1');
        assert.equal(response.body.kind, 'up_to_date');
    } finally {
        global.fetch = originalFetch;
    }
});
