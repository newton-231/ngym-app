const GITHUB_RELEASE_URL = 'https://api.github.com/repos/newton-231/ngym-app/releases/latest';
const APP_ID = 'app.ngym.pro';

function normalizeVersion(version) {
    return String(version || '').replace(/^v/i, '').trim();
}

function parseVersion(version) {
    const match = /^(\d+)\.(\d+)(?:\.(\d+))?$/.exec(normalizeVersion(version));
    return match ? match.slice(1).map(Number) : null;
}

function compareVersions(left, right) {
    const a = parseVersion(left);
    const b = parseVersion(right);
    if (!a || !b) return null;

    for (let index = 0; index < 3; index++) {
        const difference = (a[index] || 0) - (b[index] || 0);
        if (difference) return difference;
    }
    return 0;
}

module.exports = async function handler(req, res) {
    res.setHeader('Cache-Control', 'no-store');

    if (req.method !== 'POST') {
        return res.status(405).json({ error: 'Method not allowed' });
    }

    let body;
    try {
        body = typeof req.body === 'string' ? JSON.parse(req.body) : req.body || {};
    } catch {
        return res.status(400).json({ error: 'Invalid JSON body' });
    }
    const currentVersion = String(body.version_name || '');
    if (body.app_id !== APP_ID || !['android', 'ios'].includes(body.platform)) {
        return res.status(400).json({
            version: currentVersion || 'builtin',
            kind: 'blocked',
            error: 'unsupported_app',
            message: 'Unsupported app or platform'
        });
    }

    try {
        const releaseResponse = await fetch(GITHUB_RELEASE_URL, {
            headers: {
                Accept: 'application/vnd.github+json',
                'User-Agent': 'ngym-capacitor-updater'
            }
        });

        if (releaseResponse.status === 404) {
            return res.status(200).json({
                version: currentVersion || 'builtin',
                kind: 'up_to_date',
                message: 'No published OTA release'
            });
        }
        if (!releaseResponse.ok) {
            throw new Error(`GitHub release lookup failed with status ${releaseResponse.status}`);
        }

        const release = await releaseResponse.json();
        const releaseVersion = normalizeVersion(release.tag_name);
        if (!/^\d+\.\d+\.\d+$/.test(releaseVersion)) {
            throw new Error('Latest release has an unsupported version tag');
        }

        const versionComparison = compareVersions(releaseVersion, currentVersion);
        if (versionComparison !== null && versionComparison <= 0) {
            return res.status(200).json({
                version: currentVersion || releaseVersion,
                kind: 'up_to_date',
                message: 'No new version available'
            });
        }

        const zipAsset = release.assets?.find(asset => asset.name === 'dist.zip');
        const checksumAsset = release.assets?.find(asset => asset.name === 'dist.sha256');
        if (!zipAsset?.browser_download_url || !checksumAsset?.browser_download_url) {
            throw new Error('Latest release is missing dist.zip or dist.sha256');
        }

        const checksumResponse = await fetch(checksumAsset.browser_download_url);
        if (!checksumResponse.ok) {
            throw new Error(`Checksum download failed with status ${checksumResponse.status}`);
        }
        const checksum = (await checksumResponse.text()).trim().split(/\s+/)[0];
        if (!/^[a-f0-9]{64}$/i.test(checksum)) {
            throw new Error('Latest release contains an invalid SHA-256 checksum');
        }

        return res.status(200).json({
            version: releaseVersion,
            url: zipAsset.browser_download_url,
            checksum,
            link: release.html_url,
            message: release.name || releaseVersion
        });
    } catch (error) {
        console.error('OTA release lookup failed:', error);
        return res.status(502).json({
            error: 'ota_release_lookup_failed',
            message: 'Could not retrieve the latest OTA release'
        });
    }
};
