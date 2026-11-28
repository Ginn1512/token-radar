// Token Radar, an entry for make.fun's token-radar-01 (Node 22, standard library only).
//
// Reads the sealed snapshot (/input/snapshot.json or --input <file|dir>), runs the value model in
// dashboard/model.js (the same file the page runs, so the page can recompute every row), writes
// /output/board.json and /output/data.js, copies dashboard/ and screenshots/, and writes /output/dossier.json
// last with the vendored make.fun library. Outside the grader, MAKEFUN_OUTPUT_DIR stands in for /output:
//   mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts --input <kit>/input/snapshot.json

import { copyFileSync, existsSync, mkdirSync, readFileSync, readdirSync, statSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { createHash } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { buildDossier } from './vendor/makefun-board.ts';

const here = fileURLToPath(new URL('.', import.meta.url));

function arg(name: string, fallback: string): string {
  const at = process.argv.indexOf(`--${name}`);
  if (at >= 0 && at + 1 < process.argv.length) return process.argv[at + 1]!;
  const eq = process.argv.find((a) => a.startsWith(`--${name}=`));
  return eq === undefined ? fallback : eq.slice(name.length + 3);
}

function fail(message: string): never {
  process.stderr.write(`token radar: ${message}\n`);
  process.exit(1);
}

const inputArg = arg('input', '/input');
const inputFile = inputArg.endsWith('.json') ? inputArg : join(inputArg, 'snapshot.json');
if (!existsSync(inputFile)) fail(`no snapshot at ${inputFile}: pass --input <snapshot.json|directory> or mount /input`);
const out = arg('output', process.env.MAKEFUN_OUTPUT_DIR ?? '/output');

interface Protocol {
  slug: string; name: string; category: string | null; chains: string[]; tvl_usd: number; change_7d: number | null;
  mcap_usd: number | null; listed_at: string | null; gecko_id: string | null; symbol: string | null;
}
interface Snapshot { as_of: string; source: string; floor_usd: number; protocols: Protocol[]; watchlist: string[] }

const snapshot = JSON.parse(readFileSync(inputFile, 'utf8')) as Snapshot;
if (!Array.isArray(snapshot.protocols) || !Array.isArray(snapshot.watchlist)) fail('the snapshot has no protocols or watchlist array');

// The model is a plain script that sets globalThis.RadarModel; the page loads the very same file.
await import(join(here, 'dashboard', 'model.js'));
const Model = (globalThis as unknown as { RadarModel: any }).RadarModel;
const radar = Model.build(snapshot);
const rows: any[] = Model.boardRows(radar);

/** The gate's board rules, checked here so a broken board never leaves this program. */
function boardIssue(): string | null {
  const known = new Set(snapshot.protocols.map((p) => p.slug));
  if (rows.length < 100 || rows.length > 4000) return `${rows.length} rows, not 100 to 4,000`;
  const seen = new Set<string>();
  for (const [i, r] of rows.entries()) {
    if (!known.has(r.slug) || seen.has(r.slug)) return `row ${i}: slug ${r.slug} is unknown or repeated`;
    seen.add(r.slug);
    if (r.rank !== i + 1) return `row ${i}: rank ${r.rank}`;
    if (!Number.isInteger(r.implied_value_usd) || r.implied_value_usd < 1 || r.implied_value_usd > 1e14) return `row ${i}: implied value ${r.implied_value_usd}`;
    if (i > 0 && r.implied_value_usd > rows[i - 1].implied_value_usd) return `row ${i}: value rises with rank`;
    if (r.farm_steps.length < 3 || r.farm_steps.length > 12) return `row ${i}: ${r.farm_steps.length} farm steps`;
    for (const s of r.farm_steps) if (s.trim().length < 20 || s.trim().length > 600) return `row ${i}: a farm step of ${s.trim().length} characters`;
  }
  for (const w of snapshot.watchlist) if (!seen.has(w)) return `watchlist slug ${w} missing`;
  if (new Set(rows.map((r) => r.implied_value_usd)).size < 2) return 'every implied value is the same';
  return null;
}
const issue = boardIssue();
if (issue !== null) fail(`the board breaks the gate: ${issue}`);

mkdirSync(out, { recursive: true });
writeFileSync(join(out, 'board.json'), `${JSON.stringify({ model: radar.version, as_of: radar.as_of, fingerprint: radar.fingerprint, rows })}\n`);
// The page gets the raw snapshot (to recompute) and board.json's values (to compare against).
const boardValues = Object.fromEntries(rows.map((r) => [r.slug, r.implied_value_usd]));
// The model file's sha256 and the board's fingerprint go to the page, which recomputes the fingerprint itself.
const modelSha = createHash('sha256').update(readFileSync(join(here, 'dashboard', 'model.js'))).digest('hex');
const meta = { model: radar.version, model_sha256: modelSha, fingerprint: radar.fingerprint };
writeFileSync(join(out, 'data.js'), `window.RADAR_SNAPSHOT=${JSON.stringify(snapshot)};\nwindow.RADAR_BOARD=${JSON.stringify(boardValues)};\nwindow.RADAR_META=${JSON.stringify(meta)};\n`);

function copyFiles(from: string, to: string): string[] {
  if (!existsSync(from)) return [];
  mkdirSync(to, { recursive: true });
  const copied: string[] = [];
  for (const name of readdirSync(from).sort()) {
    if (name.startsWith('.') || !statSync(join(from, name)).isFile()) continue;
    copyFileSync(join(from, name), join(to, name));
    copied.push(name);
  }
  return copied;
}
const pages = copyFiles(join(here, 'dashboard'), join(out, 'dashboard'));
const shots = copyFiles(join(here, 'screenshots'), join(out, 'screenshots'));
// --draft writes the board and the page only, so tools/shoot.mjs can take the screenshots from a real run.
if (process.argv.includes('--draft')) { process.stdout.write(`token radar: draft written to ${out}, no dossier\n`); process.exit(0); }
if (shots.length < 3 || shots.length > 4) fail(`screenshots/ holds ${shots.length} images: hand in 3 or 4`);

writeFileSync(join(out, 'dossier.json'), buildDossier(out, { text_max_bytes: 65_536, screenshots: { max: 4, max_bytes: 524_288 }, dashboard: { max_files: 400, max_bytes: 4_194_304 } }));

const V = radar.value, O = radar.odds;
process.stdout.write(
  `token radar ${radar.version}: ${snapshot.protocols.length} protocols, ${rows.length} ranked (${radar.counts.watch}/${radar.watch_n} watchlist + ${radar.counts.early} early + ${radar.counts.parent} off-list); ` +
    `value miss walk-forward x${V.best.wf.toFixed(2)} (flat x${V.steps[0].res.wf.toFixed(2)}), odds Brier ${O.best.wf.toFixed(3)} (base ${O.steps[0].res.wf.toFixed(3)})\n` +
    `token radar: wrote board.json, data.js, dashboard/ (${pages.length} files), screenshots/ (${shots.length}) and dossier.json to ${out}\n`,
);
