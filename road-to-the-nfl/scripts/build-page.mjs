// Builds the game into one self-contained HTML page (JS and CSS inlined) for hosting.
// Usage: npm run build:page -- <output.html>        the kicker
//        npm run build:page:rb -- <output.html>     the running back
import { execSync } from 'node:child_process';
import { readFileSync, writeFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';

const rb = process.env.RTN_PAGE === 'running-back.html';
const out = process.argv[2] ?? (rb ? 'dist/road-to-the-nfl-running-back.html' : 'dist/road-to-the-nfl.html');
execSync('npx vite build --base=./', { stdio: 'inherit', env: { ...process.env, RTN_SINGLE: '1' } });
const assets = readdirSync('dist/assets');
const scripts = assets.filter((f) => f.endsWith('.js'));
if (scripts.length !== 1) throw new Error(`expected one script, found ${scripts.join(', ')}`);
const js = readFileSync(join('dist/assets', scripts[0]), 'utf8');
let css = readFileSync(join('dist/assets', assets.find((f) => f.endsWith('.css'))), 'utf8');
// Inline the fonts as data URIs (woff2 only; every current browser reads it) so the page works offline.
css = css.replace(/,\s*url\([^)]*\.woff\)\s*format\(["']?woff["']?\)/g, '');
css = css.replace(/url\(["']?(?:\.\/|\/assets\/|\.\/assets\/)?([^)"']+\.woff2)["']?\)/g, (m, file) => {
  const name = file.split('/').pop();
  if (!assets.includes(name)) return m;
  return `url(data:font/woff2;base64,${readFileSync(join('dist/assets', name)).toString('base64')})`;
});
if (/url\([^)]*\.woff2?\)/.test(css)) throw new Error('a font was left as an external file');
if (js.includes('</script')) throw new Error('bundle contains a closing script tag');

const about = rb
  ? "A football career game in 3D. You play a running back from high school to the NFL: pick a play, read the blocks, steer, juke, spin and truck, then build skills between games. Broadcast look, night stadiums. Works on phones and computers."
  : "A football career game in 3D. You play a kicker from high school to the NFL: aim, set power and accuracy, beat the wind, then build skills between games. Broadcast look, night stadiums. Works on phones and computers.";
const page = `<!DOCTYPE html>
<meta charset="utf-8">
<title>Road to the NFL${rb ? ': Running Back' : ''}</title>
<meta name="claude:search" content="${about}">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<style>
:root { color-scheme: dark; background: #070b17; }
html, body { height: 100%; }
${css}
</style>
<main id="root"></main>
<script type="module">
${js}
</script>
`;
writeFileSync(out, page);
console.log(`wrote ${out} (${(page.length / 1024).toFixed(0)} KB)`);
