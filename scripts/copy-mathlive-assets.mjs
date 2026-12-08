import { readdir, mkdir, cp, copyFile, stat } from 'node:fs/promises';
import { join, basename } from 'node:path';

const root = 'node_modules/mathlive';
const destination = 'public/mathlive';
async function exists(path) {
  try { await stat(path); return true; } catch (error) {
    if (error.code === 'ENOENT') return false;
    throw error;
  }
}
async function filesUnder(path) {
  const result = [];
  for (const entry of await readdir(path, { withFileTypes: true })) {
    if (entry.name === 'node_modules' || entry.name.startsWith('.')) continue;
    const full = join(path, entry.name);
    if (entry.isDirectory()) result.push(...await filesUnder(full));
    else if (entry.isFile()) result.push(full);
  }
  return result;
}
const files = await filesUnder(root);
const find = name => files.find(file => basename(file) === name);
for (const name of ['mathlive-static.css', 'mathlive-fonts.css']) {
  const source = find(name);
  if (!source) throw new Error('MathLive package is missing ' + name);
  await mkdir(destination, { recursive: true });
  await copyFile(source, join(destination, name));
}
for (const [folder, extensions] of [['fonts', /\.(woff2?|ttf|otf)$/i], ['sounds', /\.(wav|mp3|ogg|m4a)$/i]]) {
  const candidates = [join(root, 'dist', folder), join(root, folder)];
  const target = join(destination, folder);
  await mkdir(target, { recursive: true });
  let copied = false;
  for (const candidate of candidates) {
    if (await exists(candidate)) {
      await cp(candidate, target, { recursive: true });
      copied = true;
      break;
    }
  }
  if (!copied) {
    const assets = files.filter(file => extensions.test(file));
    if (!assets.length && folder === 'fonts') throw new Error('MathLive package contains no font assets');
    for (const file of assets) await copyFile(file, join(target, basename(file)));
    console.log('MathLive ' + folder + ': copied ' + assets.length + ' discovered assets');
  }
}
console.log('MathLive local assets installed');
