// node tools/esame/misura.mjs <cartella foto> [salva.json] [--escludi elenco.csv] [--rete file.wasm]   (circa 2 minuti, usa 4 processori)
// node tools/esame/misura.mjs --letture salva.json [--escludi elenco.csv]   (rifa' solo i conti, subito)
// Zone lette dall'app contro i punti segnati a mano in nuovo.json. Le foto si scaricano nella cartella indicata (fuori dal repo). Serve Playwright e vendor/ (tools/fetch_ai.sh).
import { createServer } from 'node:http';
import { readFile, writeFile, mkdir, access } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { join, extname, normalize } from 'node:path';

const args = process.argv.slice(2), opt = k => { const i = args.indexOf(k); return i < 0 ? null : args.splice(i, 2)[1]; }, out = opt('--escludi'), rete = opt('--rete'), letture = opt('--letture'), [dir, save] = args;
if (!dir && !letture) { console.error('uso: misura.mjs <cartella foto> [salva.json] [--escludi elenco.csv] [--rete file.wasm]'); process.exit(1); }
const ROOT = fileURLToPath(new URL('../..', import.meta.url)), NOMI = { T: 'testa', C: 'collo', S: 'spalla', B: 'braccio', A: 'avambraccio', M: 'mano', D: 'schiena', P: 'petto', V: 'addome', F: 'fianco', K: 'coscia', G: 'polpaccio', E: 'piede' };
const via = out ? new Set((await readFile(out, 'utf8')).match(/[0-9a-f]{16}/g)) : new Set(), all = JSON.parse(await readFile(join(ROOT, 'tools/esame/nuovo.json'), 'utf8')), foto = all.filter(f => !via.has(f.oi));
if (out) console.log(`Escluse perche' gia' viste in addestramento: ${all.length - foto.length}`);
const R = [];
if (letture) { const per = new Map(foto.map(f => [f.n, f])); for (const l of JSON.parse(await readFile(letture, 'utf8'))) if (per.has(l.n)) R.push({ f: per.get(l.n), ...l }); } else await leggiFoto();
R.sort((a, b) => a.f.n - b.f.n);

const zone = {}, scambi = {}, righe = []; let pelle = 0, vista = 0, fuori = 0, falsa = 0;
for (const { f, punti } of R) { let ok = 0, n = 0; f.segni.split(' ').forEach((s, i) => { const g = punti[i]; if (s === '?') return; if (s === '.') { fuori++; if (g !== '.') falsa++; return; } pelle++; if (g === '.') return; vista++; n++;
  const giusta = [...s].some(k => NOMI[k] === g), z = NOMI[s[0]]; ok += giusta; if (s.length === 1) { const e = zone[z] ||= [0, 0, new Set()]; e[1]++; e[0] += giusta; e[2].add(f.n); } if (!giusta) { const k = `${z} -> ${g}`; scambi[k] = (scambi[k] || 0) + 1; } }); if (n) righe.push({ n: f.n, ok, tot: n, q: ok / n }); }
const media = L => L.reduce((t, r) => t + r.q, 0) / L.length, pc = v => (100 * v).toFixed(1), giri = []; let seme = 1; const caso = () => (seme = seme * 16807 % 2147483647) / 2147483647;
for (let t = 0; t < 4000; t++) giri.push(media(righe.map(() => righe[caso() * righe.length | 0]))); giri.sort((a, b) => a - b);
console.log(`${righe.length} foto, ${vista} punti di pelle\nZona giusta, media sulle foto: ${pc(media(righe))}% (intervallo al 95%: ${pc(giri[100])}-${pc(giri[3899])})\nZona giusta su tutti i punti: ${pc(righe.reduce((t, r) => t + r.ok, 0) / vista)}%\nPelle trovata: ${pc(vista / pelle)}% | punti fuori presi per pelle: ${pc(falsa / fuori)}%`);
console.log('Per zona (solo punti con un nome solo): ' + Object.entries(zone).sort((a, b) => a[1][0] / a[1][1] - b[1][0] / b[1][1]).map(([z, [a, b, s]]) => `${z} ${Math.round(100 * a / b)}% (${b} punti, ${s.size} foto)`).join(', '));
console.log('Scambi: ' + Object.entries(scambi).sort((a, b) => b[1] - a[1]).slice(0, 14).map(([k, v]) => `${k} ${v}`).join(', ')); console.log('Foto peggiori: ' + righe.sort((a, b) => a.q - b.q).slice(0, 14).map(r => `${r.n}: ${r.ok}/${r.tot}`).join(', '));
if (save) await writeFile(save, JSON.stringify(R.map(({ f, punti, ai }) => ({ n: f.n, ai, punti }))));

async function leggiFoto() {
  await mkdir(dir, { recursive: true });
  await Promise.all(foto.map(async f => { const p = join(dir, f.oi + '.jpg'); try { await access(p); } catch { const r = await fetch(`https://open-images-dataset.s3.amazonaws.com/${f.sp}/${f.oi}.jpg`); if (!r.ok) throw new Error(`foto ${f.oi}: ${r.status}`); await writeFile(p, Buffer.from(await r.arrayBuffer())); } }));

  const app = await readFile(join(ROOT, 'js/app.js'), 'utf8'), num = k => +app.match(new RegExp(`\\b${k} = (\\d+)`))[1], SIZE = { WORK: num('WORK'), SEG: num('SEG'), GRID: num('GRID') }; // le stesse misure dell'app
  const TYPE = { '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.wasm': 'application/wasm', '.jpg': 'image/jpeg' };
  const server = createServer(async (q, r) => { const u = normalize(decodeURIComponent(q.url.split('?')[0])); try { const b = await readFile(u.startsWith('/foto/') ? join(dir, u.slice(6)) : rete && u === '/vendor/body-model.wasm' ? rete : join(ROOT, u)); r.writeHead(200, { 'content-type': TYPE[extname(u)] || 'application/octet-stream' }); r.end(b); } catch { r.writeHead(404); r.end(); } });
  await new Promise(ok => server.listen(0, '127.0.0.1', ok)); const base = `http://127.0.0.1:${server.address().port}`;
  const { chromium } = createRequire(import.meta.url)('playwright'), br = await chromium.launch(), coda = [...foto];
  await Promise.all([0, 1, 2, 3].map(async () => { const p = await br.newPage(); p.on('pageerror', e => console.error(e.message)); await p.goto(base + '/tools/esame/banco.html'); await p.waitForFunction('window.pronto');
    for (let f; (f = coda.shift());) { const [ox, oy] = f.griglia, punti = Array.from({ length: 36 }, (_, i) => [ox + i % 6 / 6, oy + (i / 6 | 0) / 6]), o = await p.evaluate(([s, q, z]) => leggi(s, q, z), [`${base}/foto/${f.oi}.jpg`, punti, SIZE]); R.push({ f, ...o }); } }));
  await br.close(); server.close();
}
