const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const assert = require('node:assert/strict');
const asar = require('@electron/asar');
const { getCurrentFuseWire, FuseV1Options } = require('@electron/fuses');
const root = path.resolve(__dirname, '../..');
const directory = path.join(root, 'bin/Desktop');
const archive = path.join(directory, 'win-unpacked/resources/app.asar');
const files = asar.listPackage(archive).map(file => file.replaceAll('\\', '/'));
assert(files.includes('/main.cjs'));
assert(files.includes('/web/app.js'));
assert(!files.some(file => /(?:^|\/)(?:tests|node_modules|private|\.netlify|smoke-profile)(?:\/|$)|\.sql$|web\.config$|appsettings|package-lock/i.test(file)));
for (const name of ['main.cjs', 'preload.cjs', 'ui-preload.cjs', 'policy.cjs', 'rest-timer.cjs', 'social-notices.cjs', 'store.cjs', 'window-mode.cjs', 'dock-actions.cjs'])
  assert.equal(crypto.createHash('sha256').update(asar.extractFile(archive, name)).digest('hex'), crypto.createHash('sha256').update(fs.readFileSync(path.join(root, 'desktop', name))).digest('hex'));
const publicRoot = path.join(root, 'wwwroot');
const publicFiles = fs.readdirSync(publicRoot, { recursive: true }).filter(name =>
  fs.statSync(path.join(publicRoot, name)).isFile() && /\.(html|js|css|svg|png|webmanifest|woff2?)$/i.test(name))
  .map(name => name.replaceAll('\\', '/'));
for (const name of publicFiles)
  assert.equal(crypto.createHash('sha256').update(asar.extractFile(archive, path.join('web', name))).digest('hex'), crypto.createHash('sha256').update(fs.readFileSync(path.join(root, 'wwwroot', name))).digest('hex'));
for (const name of ['shell.html', 'shell.js', 'settings.html', 'settings.js', 'desktop.css', 'dock.css'])
  assert.equal(crypto.createHash('sha256').update(asar.extractFile(archive, 'ui/' + name)).digest('hex'), crypto.createHash('sha256').update(fs.readFileSync(path.join(root, 'desktop/ui', name))).digest('hex'));
assert.equal(JSON.parse(asar.extractFile(archive, 'package.json')).version, require('../package.json').version);
(async () => {
  const fuses = await getCurrentFuseWire(path.join(directory, 'win-unpacked/Ritmo.exe'));
  for (const key of ['RunAsNode', 'EnableNodeOptionsEnvironmentVariable', 'EnableNodeCliInspectArguments']) assert.equal(fuses[FuseV1Options[key]], 48);
  assert.equal(fuses[FuseV1Options.OnlyLoadAppFromAsar], 49);
  assert.equal(fuses[FuseV1Options.EnableCookieEncryption], 49);
  assert.equal(fuses[FuseV1Options.EnableEmbeddedAsarIntegrityValidation], 49);
  const installer = path.join(directory, `Ritmo-Instalar-${require('../package.json').version}.exe`);
  const bytes = fs.readFileSync(installer), hash = crypto.createHash('sha256').update(bytes).digest('hex');
  assert.equal(bytes.subarray(0, 2).toString(), 'MZ');
  const report = { verified: true, files: files.length, verifiedPublicAssets: publicFiles.length, installer: path.basename(installer), bytes: bytes.length, sha256: hash,
    sourceAndPackageMatch: true, privateFilesExcluded: true, electronFusesVerified: true };
  fs.writeFileSync(path.join(directory, 'verification/package.json'), JSON.stringify(report, null, 2));
  fs.writeFileSync(path.join(directory, 'SHA256SUMS.txt'), hash + '  ' + path.basename(installer) + '\n');
  console.log(JSON.stringify(report));
})().catch(error => { console.error(error.message); process.exitCode = 1; });
