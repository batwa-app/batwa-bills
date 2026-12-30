// Builds dist/extension (load it in Chrome), and the offline file list in public/sw.js.
// The site itself has no build step: public/ is served as it is.
import { createHash } from 'node:crypto';
import { cp, mkdir, readFile, readdir, rm, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const root = fileURLToPath(new URL('..', import.meta.url));
const at = (...parts) => path.join(root, ...parts);

const files = (await readdir(at('public'), { recursive: true, withFileTypes: true }))
  .filter((f) => f.isFile() && f.name !== 'sw.js' && !f.name.endsWith('.md'))
  .map((f) => path.relative(at('public'), path.join(f.parentPath, f.name)).replaceAll('\\', '/'))
  .sort();
const hash = createHash('sha256');
for (const file of files) hash.update(file).update(await readFile(at('public', file)));
const urls = files.map((f) => `/${f.replace(/(^|\/)index\.html$/, '$1')}`);
const sw = await readFile(at('public/sw.js'), 'utf8');
await writeFile(at('public/sw.js'), sw
  .replace(/^const VERSION = .*$/m, `const VERSION = '${hash.digest('hex').slice(0, 12)}';`)
  .replace(/^const FILES = \[[\s\S]*?\];$/m, `const FILES = [\n${urls.map((u) => `  '${u}',\n`).join('')}];`));

const out = at('dist/extension');
await rm(out, { recursive: true, force: true });
await mkdir(path.join(out, 'vendor'), { recursive: true });
await cp(at('extension'), out, { recursive: true });
for (const shared of ['app.js', 'billers.js', 'store.js', 'ui.js', 'styles.css', 'fonts']) {
  await cp(at('public', shared), path.join(out, shared), { recursive: true });
}
for (const file of ['ort.wasm.min.mjs', 'ort-wasm-simd-threaded.mjs', 'ort-wasm-simd-threaded.wasm']) {
  await cp(at('node_modules/onnxruntime-web/dist', file), path.join(out, 'vendor', file));
}
for (const file of ['LICENSE', 'THIRD_PARTY_NOTICES.md']) await cp(at(file), path.join(out, file));
console.log(`Built ${path.relative(root, out)}`);
