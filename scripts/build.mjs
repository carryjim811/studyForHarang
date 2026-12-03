import { mkdir, copyFile, cp } from 'node:fs/promises';
// Only these public application files are packaged; docs and learning data are excluded.
await mkdir('dist', { recursive: true });
await copyFile('index.html', 'dist/index.html');
await cp('src', 'dist/src', { recursive: true });
await cp('public', 'dist/public', { recursive: true });
console.log('Static app built in dist/ (no private documents included).');
