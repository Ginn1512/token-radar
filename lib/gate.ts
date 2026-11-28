// A local copy of the scorer's board checks (RULES.txt, "The gate"), so a bad board fails here, not on
// make.fun. Returns the first problem found, or null when the board would pass.

import type { Snapshot } from './radar.ts';

interface GateRow { slug: string; name: string; rank: number; implied_value_usd: number; farm_steps: string[] }

export function boardProblem(rows: GateRow[], snapshot: Snapshot): string | null {
  if (rows.length < 100 || rows.length > 4000) return `board_file: ${rows.length} rows, the gate wants 100 to 4,000`;
  const known = new Set(snapshot.protocols.map((p) => p.slug));
  const seen = new Set<string>();
  for (const r of rows) {
    if (!/^\S{1,128}$/.test(r.slug) || !known.has(r.slug)) return `board_file: slug ${JSON.stringify(r.slug)} is not a snapshot protocol`;
    if (seen.has(r.slug)) return `board_file: slug ${r.slug} appears twice`;
    seen.add(r.slug);
    if (typeof r.name !== 'string' || r.name.length === 0) return `board_file: ${r.slug} has no name`;
    if (!Number.isInteger(r.implied_value_usd) || r.implied_value_usd < 1 || r.implied_value_usd > 1e14) return `board_file: ${r.slug} implied value ${r.implied_value_usd}`;
    if (!Array.isArray(r.farm_steps) || r.farm_steps.length < 3 || r.farm_steps.length > 12) return `farm_steps: ${r.slug} has ${r.farm_steps?.length} steps`;
    for (const s of r.farm_steps) {
      const n = typeof s === 'string' ? s.trim().length : 0;
      if (n < 20 || n > 600) return `farm_steps: ${r.slug} has a step of ${n} characters`;
    }
  }
  const byRank = [...rows].sort((a, b) => a.rank - b.rank);
  for (let i = 0; i < byRank.length; i++) {
    if (byRank[i]!.rank !== i + 1) return `sorted_by_value: ranks are not exactly 1..${rows.length}`;
    if (i > 0 && byRank[i]!.implied_value_usd > byRank[i - 1]!.implied_value_usd) return `sorted_by_value: rank ${i + 1} is worth more than rank ${i}`;
  }
  if (new Set(rows.map((r) => r.implied_value_usd)).size === 1) return 'sorted_by_value: every implied value is the same';
  const missing = snapshot.watchlist.filter((s) => !seen.has(s));
  if (missing.length) return `coverage: watchlist slugs missing: ${missing.slice(0, 5).join(', ')}`;
  return null;
}
