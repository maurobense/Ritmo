const fs = require('node:fs');
const path = require('node:path');
const root = path.resolve(__dirname, '../..');
const source = path.join(root, 'wwwroot');
const target = path.join(root, 'desktop/web');
// Package only public assets; neither the backend nor deploy/private are included.
fs.mkdirSync(target, { recursive: true });
for (const name of fs.readdirSync(source, { recursive: true })) {
  const file = path.join(source, name);
  if (!fs.statSync(file).isFile() || !/\.(html|js|css|svg|png|webmanifest|woff2?)$/i.test(name)) continue;
  const destination = path.join(target, name);
  fs.mkdirSync(path.dirname(destination), { recursive: true });
  fs.copyFileSync(file, destination);
}
const assets = path.join(root, 'desktop/assets');
fs.mkdirSync(assets, { recursive: true });
const png = fs.readFileSync(path.join(source, 'icons/icon-192-v2.png'));
fs.copyFileSync(path.join(source, 'icons/icon-512-v2.png'), path.join(assets, 'ritmo.png'));
// An ICO can contain the existing PNG losslessly. No change to the Ritmo logo.
const header = Buffer.alloc(22);
header.writeUInt16LE(1, 2); header.writeUInt16LE(1, 4);
header[6] = 192; header[7] = 192;
header.writeUInt16LE(1, 10); header.writeUInt16LE(32, 12);
header.writeUInt32LE(png.length, 14); header.writeUInt32LE(22, 18);
fs.writeFileSync(path.join(assets, 'ritmo.ico'), Buffer.concat([header, png]));
console.log('Assets públicos de Ritmo preparados.');
