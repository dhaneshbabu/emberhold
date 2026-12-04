// Builds the single-file game page (index.html) and the LAN server from src/.
// Usage: node tools/build.mjs
import { readFileSync, writeFileSync, existsSync, mkdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createHash } from 'node:crypto';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const rd = p => readFileSync(join(root, p), 'utf8');
const CLIENT = ['src/tex3.js', 'src/mdl3.js', 'src/units.js', 'src/r3.js', 'src/net.js', 'src/client.js'].filter(p => existsSync(join(root, p)));
const put = (s, key, val) => { const i = s.indexOf(key); if (i < 0) throw new Error('missing placeholder ' + key); return s.slice(0, i) + val + s.slice(i + key.length); };

let html = rd('src/template.html');
html = put(html, '/*__SIM__*/', rd('src/sim.js').trimEnd());
html = put(html, '/*__CLIENT__*/', CLIENT.map(rd).map(s => s.trimEnd()).join('\n\n'));
if (html.includes('</script>', html.indexOf('<script type="module">') + 30) && html.split('</script>').length !== html.split('<script').length) throw new Error('unbalanced script tags');
// The version is a fingerprint of the whole page, so any change gives a new one. Two browsers only play together when theirs match.
if (html.split('__VERSION__').length !== 2) throw new Error('expected exactly one __VERSION__ placeholder');
const version = createHash('sha256').update(html).digest('hex').slice(0, 8);
html = put(html, '__VERSION__', version);
writeFileSync(join(root, 'index.html'), html);

if (existsSync(join(root, 'src/server.js'))) {
  mkdirSync(join(root, 'server'), { recursive: true });
  const srv = put(rd('src/server.js'), '"__PAGE__"', JSON.stringify(html));
  writeFileSync(join(root, 'server/emberhold-server.js'), srv);
}
console.log('built index.html', (html.length / 1024).toFixed(0) + ' KB,', html.split('\n').length, 'lines;', CLIENT.length, 'client modules; version', version);
