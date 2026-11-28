// Token radar: the make.fun token-radar-01 entry (Node 22, standard library only, no network).
//
// Reads the sealed snapshot (/input/snapshot.json, or --input <file|dir>), ranks every protocol that
// records no token by an implied value (lib/radar.ts), gives each a farm plan (lib/farm.ts), checks the
// board against a copy of the gate (lib/gate.ts), and writes to /output (or $MAKEFUN_OUTPUT_DIR):
//   board.json      the ranked rows the gate checks
//   data.js         the same rows plus the method, peers and traded tokens, for the dashboard
//   dashboard/      the static page (copied from this repository)
//   screenshots/    the three captures (copied from this repository)
//   dossier.json    written last by the vendored make.fun library, as the scorer rebuilds it
// Local run:  mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts --input <kit>/input/snapshot.json

import { copyFileSync, existsSync, mkdirSync, readFileSync, readdirSync, statSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { ASSUMPTIONS } from './lib/farm.ts';
import { boardProblem } from './lib/gate.ts';
import { PARAMS, buildRows, liveTokens, parseSnapshot, peerTable, setAside } from './lib/radar.ts';
import { buildDossier } from './vendor/makefun-board.ts';

const repo = fileURLToPath(new URL('.', import.meta.url));

function flag(name: string): string | undefined {
  const i = process.argv.indexOf(`--${name}`);
  return i >= 0 ? process.argv[i + 1] : undefined;
}

function fail(message: string, code = 1): never {
  process.stderr.write(`token radar: ${message}\n`);
  process.exit(code);
}

const input = flag('input') ?? '/input';
const snapshotPath = input.endsWith('.json') ? input : join(input, 'snapshot.json');
if (!existsSync(snapshotPath)) fail(`no snapshot at ${snapshotPath}`, 2);
const out = flag('output') ?? process.env.MAKEFUN_OUTPUT_DIR ?? '/output';

const snapshot = parseSnapshot(readFileSync(snapshotPath, 'utf8'));
const rows = buildRows(snapshot);
const problem = boardProblem(rows, snapshot);
if (problem !== null) fail(`the gate would refuse this board: ${problem}`);

const { market, byCategory } = peerTable(snapshot);
const live = liveTokens(snapshot);
const data = {
  meta: {
    as_of: snapshot.as_of,
    source: snapshot.source,
    floor_usd: snapshot.floor_usd,
    protocols: snapshot.protocols.length,
    watchlist: snapshot.watchlist.length,
    board_rows: rows.length,
    traded: live.length,
    model: PARAMS.version,
  },
  params: PARAMS,
  assumptions: ASSUMPTIONS,
  market,
  peers: [...byCategory.values()].filter((s) => rows.some((r) => r.category === s.category)),
  rows: rows.map(({ farm_steps: _text, ...rest }) => rest),
  live,
  set_aside: setAside(snapshot),
};

mkdirSync(out, { recursive: true });
const board = rows.map((r) => ({
  rank: r.rank,
  slug: r.slug,
  name: r.name,
  implied_value_usd: r.implied_value_usd,
  implied_low_usd: r.implied_low_usd,
  implied_high_usd: r.implied_high_usd,
  confidence: r.confidence,
  category: r.category,
  tvl_usd: r.tvl_usd,
  on_watchlist: r.on_watchlist,
  farm_steps: r.farm_steps,
}));
writeFileSync(join(out, 'board.json'), `${JSON.stringify({ model: PARAMS.version, as_of: snapshot.as_of, rows: board }, null, 1)}\n`);
writeFileSync(join(out, 'data.js'), `window.RADAR = ${JSON.stringify(data)};\n`);

/** Copy a directory's regular, non-dot files into `to`, in name order; returns the names. */
function copyDir(from: string, to: string): string[] {
  if (!existsSync(from)) return [];
  mkdirSync(to, { recursive: true });
  const names = readdirSync(from).filter((n) => !n.startsWith('.') && statSync(join(from, n)).isFile()).sort();
  for (const n of names) copyFileSync(join(from, n), join(to, n));
  return names;
}

copyDir(join(repo, 'dashboard'), join(out, 'dashboard'));
const shots = copyDir(join(repo, 'screenshots'), join(out, 'screenshots'));
if (shots.length < 3 || shots.length > 4) fail(`screenshots/ holds ${shots.length} images; the gate wants 3 or 4`);

writeFileSync(
  join(out, 'dossier.json'),
  buildDossier(out, { text_max_bytes: 65_536, screenshots: { max: 4, max_bytes: 524_288 }, dashboard: { max_files: 400, max_bytes: 4_194_304 } }),
);

process.stdout.write(
  `token radar: ${snapshot.protocols.length} protocols, ${snapshot.watchlist.length} on the watchlist, ${rows.length} pre-token rows ranked, ${live.length} traded tokens set apart; wrote ${out}\n`,
);
