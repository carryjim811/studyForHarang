import { mkdir, copyFile, cp, readFile, writeFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';
// Only these public application files are packaged; docs and learning data are excluded.
await mkdir('dist', { recursive: true });
await copyFile('index.html', 'dist/index.html');
await cp('src', 'dist/src', { recursive: true });
await cp('public', 'dist/public', { recursive: true });
// Pages/browser caches may keep old modules after a deployment. Version the
// module graph by content so a freshly loaded page always requests matching code.
const hash = text => createHash('sha256').update(text).digest('hex').slice(0, 12);
const core = await readFile('dist/src/core.js', 'utf8');
const app = (await readFile('dist/src/app.js', 'utf8')).replace("'./core.js'", `'./core.js?v=${hash(core)}'`);
await writeFile('dist/src/app.js', app);
const style = await readFile('dist/src/style.css', 'utf8');
const html = (await readFile('dist/index.html', 'utf8'))
  .replace('./src/app.js', `./src/app.js?v=${hash(app)}`)
  .replace('./src/style.css', `./src/style.css?v=${hash(style)}`);
await writeFile('dist/index.html', html);
console.log('Static app built in dist/ (no private documents included).');