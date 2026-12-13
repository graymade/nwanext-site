import fs from 'node:fs';

// Next replaces the export directory. Keep its parent and out in place so folder metadata survives.
const site = '.next-build/site';
if (!fs.existsSync(`${site}/index.html`)) throw new Error('Missing site export');
fs.mkdirSync('out', { recursive: true });
if (!fs.lstatSync('out').isDirectory()) throw new Error('Expected out to be a directory');
for (const name of fs.readdirSync('out')) fs.rmSync(`out/${name}`, { recursive: true });
fs.cpSync(site, 'out', { recursive: true });

// Stamps the build so a deploy check can tell which version is live.
fs.writeFileSync('out/version.txt', `${new Date().toISOString()}\n`);
console.log('postbuild: wrote out/version.txt');
