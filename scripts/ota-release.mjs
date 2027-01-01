import { ZipArchive } from 'archiver';
import { createHash } from 'node:crypto';
import { createReadStream, createWriteStream } from 'node:fs';
import { readFile, stat, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const bundleEntries = [
    'index.html',
    'app.js',
    'style.css',
    'manifest.json',
    'sw.js',
    'privacy.html',
    'terms.html',
    'api',
    'data',
    'assets'
];

async function readJson(filePath) {
    return JSON.parse(await readFile(filePath, 'utf8'));
}

function incrementPatch(version) {
    const match = /^(\d+)\.(\d+)\.(\d+)$/.exec(version || '');
    if (!match) throw new Error(`package.json version must be major.minor.patch; got "${version}"`);
    return `${match[1]}.${match[2]}.${Number(match[3]) + 1}`;
}

async function createBundle(zipPath) {
    const output = createWriteStream(zipPath);
    const archive = new ZipArchive({ zlib: { level: 9 }, forceZip64: true });
    const completed = new Promise((resolve, reject) => {
        output.once('close', resolve);
        output.once('error', reject);
        archive.once('error', reject);
    });

    archive.pipe(output);
    for (const entry of bundleEntries) {
        const entryPath = path.join(root, entry);
        const entryStat = await stat(entryPath).catch(() => null);
        if (!entryStat) throw new Error(`Required OTA bundle entry is missing: ${entry}`);
        if (entryStat.isDirectory()) {
            archive.directory(entryPath, entry);
        } else {
            archive.file(entryPath, { name: entry });
        }
    }

    await archive.finalize();
    await completed;
}

async function sha256(filePath) {
    const hash = createHash('sha256');
    for await (const chunk of createReadStream(filePath)) hash.update(chunk);
    return hash.digest('hex');
}

const packagePath = path.join(root, 'package.json');
const lockPath = path.join(root, 'package-lock.json');
const packageJson = await readJson(packagePath);
const lockJson = await readJson(lockPath);
const version = incrementPatch(packageJson.version);

packageJson.version = version;
if (lockJson.packages?.['']) lockJson.packages[''].version = version;

const zipPath = path.join(root, 'dist.zip');
const checksumPath = path.join(root, 'dist.sha256');
await createBundle(zipPath);
const checksum = await sha256(zipPath);
await writeFile(checksumPath, `${checksum}  dist.zip\n`);
await writeFile(packagePath, `${JSON.stringify(packageJson, null, 2)}\n`);
await writeFile(lockPath, `${JSON.stringify(lockJson, null, 2)}\n`);

console.log(`OTA release v${version} prepared: dist.zip (sha256 ${checksum})`);
