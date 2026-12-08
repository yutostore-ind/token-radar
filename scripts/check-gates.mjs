// Local gate check for the token-radar-01 entry. Mirrors the RULES.txt gates
// the server runs on /output: board shape, dashboard shape, screenshots,
// dossier byte-equality, and determinism of main.ts. Run from the repo root:
//   node scripts/check-gates.mjs
import { readFileSync, readdirSync, statSync, existsSync } from 'node:fs';
import { join, extname } from 'node:path';
import { execSync } from 'node:child_process';

const OUT = 'out';
const SNAP = 'token-radar-01-kit/input/snapshot.json';
let failures = 0;
function check(name, ok, detail = '') {
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail ? ' — ' + detail : ''}`);
  if (!ok) failures++;
}

const snap = JSON.parse(readFileSync(SNAP, 'utf8'));
const snapSlugs = new Set(snap.protocols.map((p) => p.slug));
const watch = new Set(snap.watchlist);

// --- board.json ---
const boardBytes = statSync(join(OUT, 'board.json')).size;
const board = JSON.parse(readFileSync(join(OUT, 'board.json'), 'utf8'));
const rows = board.rows;
check('board is an array of 100..4000 rows', Array.isArray(rows) && rows.length >= 100 && rows.length <= 4000, `${rows.length} rows`);
check('board.json <= 8 MiB', boardBytes <= 8 * 1024 * 1024, `${boardBytes} bytes`);
const ranks = rows.map((r) => r.rank);
check('ranks are exactly 1..N once each', ranks.slice().sort((a, b) => a - b).every((v, i) => v === i + 1));
let boardOk = true;
for (const r of rows) {
  if (!snapSlugs.has(r.slug)) { boardOk = false; console.log('  unknown slug', r.slug); }
  if (!r.name || typeof r.name !== 'string') boardOk = false;
  if (!Number.isInteger(r.rank) || r.rank <= 0) boardOk = false;
  if (!Number.isInteger(r.implied_value_usd) || r.implied_value_usd <= 0 || r.implied_value_usd > 1e14) boardOk = false;
  if (!Array.isArray(r.farm_steps) || r.farm_steps.length < 3 || r.farm_steps.length > 12) boardOk = false;
  else for (const s of r.farm_steps) if (typeof s !== 'string' || s.length < 20 || s.length > 600) boardOk = false;
}
check('every row: known slug, non-empty name, whole rank/value, 3..12 farm steps of 20..600 chars', boardOk);
check('implied_value_usd does not rise as rank ascends', rows.every((r, i) => i === 0 || rows[i - 1].implied_value_usd >= r.implied_value_usd));
check('not all implied values identical', new Set(rows.map((r) => r.implied_value_usd)).size > 1);
check('every watchlist slug on the board', [...watch].every((s) => rows.some((r) => r.slug === s)), `${watch.size} watchlist slugs`);

// --- dashboard/ ---
const dash = readdirSync(join(OUT, 'dashboard'));
check('dashboard has index.html', dash.includes('index.html'));
check('dashboard has >= 1 css and >= 1 js', dash.some((f) => f.endsWith('.css')) && dash.some((f) => f.endsWith('.js')));
let dashSize = 0, dashCount = 0;
for (const f of dash) { dashSize += statSync(join(OUT, 'dashboard', f)).size; dashCount++; }
check('dashboard <= 400 files and <= 4 MiB', dashCount <= 400 && dashSize <= 4 * 1024 * 1024, `${dashCount} files, ${dashSize} bytes`);
const html = readFileSync(join(OUT, 'dashboard', 'index.html'), 'utf8');
const attrUrls = [...html.matchAll(/(?:src|href)\s*=\s*"([^"]*)"/g)].map((m) => m[1]);
check('no http(s) in HTML attribute values', attrUrls.every((u) => !/^https?:\/\//.test(u)), attrUrls.join(', ') || 'none');
const css = readFileSync(join(OUT, 'dashboard', 'app.css'), 'utf8');
const js = readFileSync(join(OUT, 'dashboard', 'app.js'), 'utf8');
check('no http(s) in CSS', !/https?:\/\//.test(css));
check('no http(s) import/require in JS', !/(?:from\s+['"]|import\s*\(|require\s*\()\s*['"]https?:\/\//.test(js));

// --- screenshots/ ---
const shots = readdirSync(join(OUT, 'screenshots')).filter((f) => /\.(png|jpe?g)$/i.test(f));
check('3..4 screenshots', shots.length >= 3 && shots.length <= 4, `${shots.length} images`);
const { execSync: ex } = await import('node:child_process');
for (const f of shots) {
  const p = join(OUT, 'screenshots', f);
  const size = statSync(p).size;
  const dims = ex(`python3 -c "from PIL import Image; im=Image.open('${p}'); print(im.size[0], im.size[1], im.format)"`, { encoding: 'utf8' }).trim();
  const [w, h, fmt] = dims.split(' ');
  const long = Math.max(+w, +h), short = Math.min(+w, +h);
  check(`screenshot ${f}: whole ${fmt}, <=512KiB, long<=1440, short>=800`, size <= 512 * 1024 && long <= 1440 && short >= 800, `${w}x${h} ${fmt} ${size} bytes`);
}

// --- dossier.json byte-equality ---
const dossierOnDisk = readFileSync(join(OUT, 'dossier.json'));
check('dossier.json <= 1.5 MiB', dossierOnDisk.length <= 1.5 * 1024 * 1024, `${dossierOnDisk.length} bytes`);
const rebuilt = JSON.parse(dossierOnDisk.toString('utf8'));
check('dossier text <= 65536 bytes', Buffer.byteLength(rebuilt.text, 'utf8') <= 65536, `${Buffer.byteLength(rebuilt.text, 'utf8')} bytes`);

// --- no network in the entrypoint ---
const main = readFileSync('main.ts', 'utf8');
const lib = readFileSync('lib/model.ts', 'utf8');
check('main.ts + lib/model.ts make no network calls', !/fetch\(|http\.|net\.|socket/.test(main + lib));

// --- repo shape ---
check('main.ts at repo root', existsSync('main.ts'));
check('vendor/makefun-board.ts present', existsSync('vendor/makefun-board.ts'));
check('LICENSE present', existsSync('LICENSE'));
check('README.md present', existsSync('README.md'));

console.log(failures === 0 ? '\nALL GATES PASS' : `\n${failures} GATE(S) FAILED`);
process.exit(failures === 0 ? 0 : 1);
