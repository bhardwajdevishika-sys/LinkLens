import { readFile, writeFile } from 'node:fs/promises';
const read = path => readFile(new URL('../' + path, import.meta.url), 'utf8');
const [page, styles, analyzer, ui] = await Promise.all([
  read('src/page.html'), read('src/styles.css'), read('src/analyzer.mjs'), read('src/ui.js')
]);
const script = "(() => {\n'use strict';\n" + analyzer.replace(/^export /gm, '') + '\n' + ui + '\n})();';
if (/<\/script/i.test(script)) throw new Error('Unsafe inline script delimiter.');
const html = page.replace('/*__STYLES__*/', () => styles).replace('/*__SCRIPTS__*/', () => script);
await writeFile(new URL('../index.html', import.meta.url), html, 'utf8');
console.log('Built index.html — no dependencies or network access needed.');
