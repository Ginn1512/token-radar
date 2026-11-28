// Token radar value model (Node 22, standard library only, deterministic).
//
// Every number on the board comes from the sealed snapshot. The implied value of a protocol that records
// no token is what its token would be worth if it were priced like the protocols of its own category whose
// token already trades:
//
//   implied = TVL x peer multiple (category median mcap/TVL, shrunk toward the market median)
//                 x growth factor (seven-day TVL change, capped)
//                 x runway factor (how long it has run with no token)
//
// A low/high band uses the peers' quartiles, and a confidence score says how much of the estimate rests on
// thin or missing data. Nothing here reads the clock or the network: the snapshot's own as_of is "today".

import { archetypeOf, farmPlan, type FarmStep } from './farm.ts';

export interface Protocol {
  slug: string;
  name: string;
  category: string | null;
  chains: string[];
  tvl_usd: number;
  change_7d: number | null;
  mcap_usd: number | null;
  listed_at: string | null;
  gecko_id: string | null;
  symbol: string | null;
}

export interface Snapshot {
  as_of: string;
  source: string;
  floor_usd: number;
  protocols: Protocol[];
  watchlist: string[];
}

/** Every tunable of the model, printed on the page so a reader can redo any row by hand. */
export const PARAMS = {
  version: 'peer-multiple-2',
  shrink_k: 4, // pseudo-peers pulling a thin peer set toward the market median
  min_category_peers: 3, // fewer traded peers than this in a category: price it against its family
  multiple_min: 0.01,
  multiple_max: 3,
  growth_weight: 0.4, // +10% TVL in 7 days -> x1.04
  growth_min_pct: -50,
  growth_max_pct: 100,
  runway_floor: 0.7, // a protocol listed today keeps 70% of its peer value
  runway_full_days: 1095, // three years with no token earns the full multiple
  runway_unknown: 0.85,
};

/** Categories whose members are usually a product of a protocol or asset that already trades. */
export const PRODUCT_CATEGORIES = new Set(['Bridge', 'Canonical Bridge', 'Liquid Staking', 'Liquid Restaking', 'Restaked BTC', 'CEX']);
const VERSIONED = /\s(V\d+(\.\d+)?|v\d+(\.\d+)?|\d+\.\d+)$/;
const PRODUCT_WORDS = /\b(wrapped|staked|staking)\b/i;
const EXCHANGE_PREFIX = /^(Binance|Coinbase|Bybit|Kraken|Bitget|OKX|Bitfinex|Gemini)\b/;
const DAY_MS = 86_400_000;

export interface Peer { slug: string; name: string; symbol: string | null; tvl_usd: number; mcap_usd: number; multiple: number }

export interface PeerStats {
  category: string;
  basis: string; // which traded set priced it: the category itself, its family, or the market
  n: number;
  median: number; // raw category median mcap/TVL, 0 when no peers
  used: number; // the shrunk multiple the model applies
  low: number;
  high: number;
  peers: Peer[]; // the category's five largest token-bearing protocols
}

export interface Row {
  rank: number;
  slug: string;
  name: string;
  category: string;
  chains: string[];
  tvl_usd: number;
  change_7d: number | null;
  listed_at: string | null;
  age_days: number | null;
  on_watchlist: boolean;
  implied_value_usd: number;
  implied_low_usd: number;
  implied_high_usd: number;
  value_per_tvl: number;
  factors: { peer_multiple: number; growth: number; runway: number };
  confidence: number;
  confidence_tier: 'High' | 'Medium' | 'Low';
  confidence_notes: string[];
  farm: FarmStep[];
  farm_steps: string[];
}

export interface Live { slug: string; name: string; symbol: string | null; category: string; tvl_usd: number; mcap_usd: number; multiple: number; change_7d: number | null }

/** True when DefiLlama records no token for the protocol: no ticker, no CoinGecko id, no market cap. */
export function recordsNoToken(p: Protocol): boolean {
  return p.gecko_id === null && p.symbol === null && p.mcap_usd === null;
}

/**
 * Why a protocol that records no token is still kept off the board, or null when it is a launch candidate:
 * a versioned pool of another protocol, an exchange, or a wrapped, staked or bridged product of an asset
 * that already trades (WBTC is Bitcoin; Binance staked ETH is ETH). The house's watchlist rule, applied
 * to every size, not only above the floor.
 */
export function setAsideReason(p: Protocol): string | null {
  if (!recordsNoToken(p)) return 'token trades';
  if (VERSIONED.test(p.name)) return 'versioned pool of another protocol';
  if (p.category !== null && PRODUCT_CATEGORIES.has(p.category)) return `${p.category}: product of a traded asset`;
  if (PRODUCT_WORDS.test(p.name)) return 'wrapped or staked product';
  if (EXCHANGE_PREFIX.test(p.name)) return 'exchange product';
  return null;
}

export function isRankable(p: Protocol): boolean {
  return setAsideReason(p) === null;
}

export function ageDays(asOf: string, listedAt: string | null): number | null {
  if (listedAt === null) return null;
  const days = Math.floor((Date.parse(`${asOf}T00:00:00Z`) - Date.parse(`${listedAt}T00:00:00Z`)) / DAY_MS);
  return Number.isFinite(days) ? Math.max(0, days) : null;
}

/** Quantile of a sorted array by linear interpolation; q in [0, 1]. */
function quantile(sorted: number[], q: number): number {
  if (sorted.length === 0) return 0;
  const at = (sorted.length - 1) * q;
  const lo = Math.floor(at);
  const hi = Math.ceil(at);
  return sorted[lo]! + (sorted[hi]! - sorted[lo]!) * (at - lo);
}

const clamp = (x: number, lo: number, hi: number): number => Math.min(hi, Math.max(lo, x));
const round4 = (x: number): number => Math.round(x * 10_000) / 10_000;

/** Peer multiples per category from the protocols whose token trades, shrunk toward the market's. */
export function peerTable(snapshot: Snapshot): { market: PeerStats; byCategory: Map<string, PeerStats> } {
  const traded = snapshot.protocols.filter((p) => p.mcap_usd !== null && p.mcap_usd > 0 && p.tvl_usd > 0);
  const logs = (list: Protocol[]): number[] => list.map((p) => Math.log(p.mcap_usd! / p.tvl_usd)).sort((a, b) => a - b);
  const all = logs(traded);
  const g = { q25: quantile(all, 0.25), q50: quantile(all, 0.5), q75: quantile(all, 0.75) };
  const toPeers = (list: Protocol[]): Peer[] =>
    [...list]
      .sort((a, b) => b.tvl_usd - a.tvl_usd || (a.slug < b.slug ? -1 : 1))
      .slice(0, 5)
      .map((p) => ({ slug: p.slug, name: p.name, symbol: p.symbol, tvl_usd: p.tvl_usd, mcap_usd: p.mcap_usd!, multiple: round4(p.mcap_usd! / p.tvl_usd) }));
  const stats = (category: string, basis: string, list: Protocol[]): PeerStats => {
    const own = logs(list);
    const n = own.length;
    const k = PARAMS.shrink_k;
    const blend = (cat: number, mkt: number): number => clamp(Math.exp((n * cat + k * mkt) / (n + k)), PARAMS.multiple_min, PARAMS.multiple_max);
    return {
      category,
      basis,
      n,
      median: n ? round4(Math.exp(quantile(own, 0.5))) : 0,
      used: round4(blend(n ? quantile(own, 0.5) : 0, g.q50)),
      low: round4(blend(n ? quantile(own, 0.25) : 0, g.q25)),
      high: round4(blend(n ? quantile(own, 0.75) : 0, g.q75)),
      peers: toPeers(list),
    };
  };
  const cat = (p: Protocol): string => p.category ?? 'Uncategorised';
  const byCategory = new Map<string, PeerStats>();
  const categories = new Set(snapshot.protocols.map(cat));
  for (const c of [...categories].sort()) {
    const own = traded.filter((p) => cat(p) === c);
    const family = archetypeOf(c);
    const kin = family === 'other' ? [] : traded.filter((p) => archetypeOf(cat(p)) === family);
    if (own.length >= PARAMS.min_category_peers || kin.length <= own.length) byCategory.set(c, stats(c, c, own));
    else byCategory.set(c, stats(c, `${family} family (${own.length} in ${c})`, kin));
  }
  return { market: stats('All traded protocols', 'market', traded), byCategory };
}

/** The confidence score (5-100) and the reasons it lost points, worst first. */
function confidence(p: Protocol, peers: PeerStats, age: number | null, offList: boolean): { score: number; notes: string[] } {
  const hits: Array<[number, string]> = [];
  if (peers.n === 0) hits.push([30, `no token-bearing ${peers.category} peer in the snapshot: market median used`]);
  else if (peers.n <= 2) hits.push([20, `only ${peers.n} token-bearing peer${peers.n === 1 ? '' : 's'} (${peers.basis})`]);
  else if (peers.n <= 7) hits.push([10, `${peers.n} token-bearing peers (${peers.basis})`]);
  if (peers.basis !== peers.category && peers.n > 0) hits.push([5, `priced against its ${peers.basis.split(' (')[0]}, not its own category`]);
  if (offList) hits.push([25, 'above the watchlist floor yet off the house watchlist: DefiLlama likely files it under a parent protocol']);
  if (age === null) hits.push([10, 'DefiLlama gives no listing date']);
  else if (age < 90) hits.push([10, `tracked for only ${age} days`]);
  if (p.change_7d === null) hits.push([10, 'no seven-day TVL change reported']);
  else if (Math.abs(p.change_7d) > 50) hits.push([10, `TVL moved ${p.change_7d.toFixed(1)}% in 7 days`]);
  if (p.tvl_usd < 10_000_000) hits.push([10, 'TVL under $10M']);
  hits.sort((a, b) => b[0] - a[0]);
  const score = Math.max(5, 100 - hits.reduce((s, h) => s + h[0], 0));
  return { score, notes: hits.map((h) => `-${h[0]}: ${h[1]}`) };
}

/** Score every rankable pre-token protocol and return the ranked rows, highest implied value first. */
export function buildRows(snapshot: Snapshot): Row[] {
  const { market, byCategory } = peerTable(snapshot);
  const watch = new Set(snapshot.watchlist);
  const scored = snapshot.protocols
    .filter((p) => isRankable(p) || watch.has(p.slug))
    .map((p) => {
      const category = p.category ?? 'Uncategorised';
      const peers = byCategory.get(category) ?? market;
      const age = ageDays(snapshot.as_of, p.listed_at);
      const growthPct = clamp(p.change_7d ?? 0, PARAMS.growth_min_pct, PARAMS.growth_max_pct);
      const growth = round4(1 + (growthPct / 100) * PARAMS.growth_weight);
      const runway = round4(
        age === null
          ? PARAMS.runway_unknown
          : PARAMS.runway_floor + (1 - PARAMS.runway_floor) * Math.min(1, Math.log1p(age) / Math.log1p(PARAMS.runway_full_days)),
      );
      const value = (multiple: number): number => Math.max(1, Math.round(p.tvl_usd * multiple * growth * runway));
      const conf = confidence(p, peers, age, !watch.has(p.slug) && p.tvl_usd >= snapshot.floor_usd);
      const implied = value(peers.used);
      return {
        rank: 0,
        slug: p.slug,
        name: p.name,
        category,
        chains: p.chains,
        tvl_usd: p.tvl_usd,
        change_7d: p.change_7d,
        listed_at: p.listed_at,
        age_days: age,
        on_watchlist: watch.has(p.slug),
        implied_value_usd: implied,
        implied_low_usd: Math.min(implied, value(peers.low)),
        implied_high_usd: Math.max(implied, value(peers.high)),
        value_per_tvl: round4(implied / p.tvl_usd),
        factors: { peer_multiple: peers.used, growth, runway },
        confidence: conf.score,
        confidence_tier: conf.score >= 70 ? 'High' : conf.score >= 45 ? 'Medium' : 'Low',
        confidence_notes: conf.notes,
        farm: [],
        farm_steps: [],
      } satisfies Row;
    })
    .sort((a, b) => b.implied_value_usd - a.implied_value_usd || b.tvl_usd - a.tvl_usd || (a.slug < b.slug ? -1 : 1));
  scored.forEach((row, i) => {
    row.rank = i + 1;
    row.farm = farmPlan(row);
    row.farm_steps = row.farm.map((s, j) => `${j + 1}. ${s.do} Cost: ${s.cost}. Time: ${s.time}.`);
  });
  return scored;
}

/** The protocols whose token already trades, kept apart from the board: the peers the model prices from. */
export function liveTokens(snapshot: Snapshot): Live[] {
  return snapshot.protocols
    .filter((p) => p.mcap_usd !== null && p.mcap_usd > 0)
    .map((p) => ({ slug: p.slug, name: p.name, symbol: p.symbol, category: p.category ?? 'Uncategorised', tvl_usd: p.tvl_usd, mcap_usd: p.mcap_usd!, multiple: round4(p.mcap_usd! / p.tvl_usd), change_7d: p.change_7d }))
    .sort((a, b) => b.mcap_usd - a.mcap_usd || (a.slug < b.slug ? -1 : 1));
}

/** Parse and check the snapshot's shape; throws with the first field that is wrong. */
export function parseSnapshot(text: string): Snapshot {
  const raw = JSON.parse(text) as Snapshot;
  if (typeof raw.as_of !== 'string' || !Array.isArray(raw.protocols) || !Array.isArray(raw.watchlist)) {
    throw new Error('snapshot: as_of, protocols and watchlist are required');
  }
  for (const p of raw.protocols) {
    if (typeof p.slug !== 'string' || typeof p.name !== 'string' || typeof p.tvl_usd !== 'number' || !Array.isArray(p.chains)) {
      throw new Error(`snapshot: protocol ${JSON.stringify(p.slug)} lacks slug, name, chains or tvl_usd`);
    }
  }
  return raw;
}

export interface SetAside { slug: string; name: string; category: string; tvl_usd: number; reason: string }

/** Protocols that record no token but are kept off the board, with the reason, largest first. */
export function setAside(snapshot: Snapshot): SetAside[] {
  const watch = new Set(snapshot.watchlist);
  return snapshot.protocols
    .filter((p) => recordsNoToken(p) && !watch.has(p.slug) && setAsideReason(p) !== null)
    .map((p) => ({ slug: p.slug, name: p.name, category: p.category ?? 'Uncategorised', tvl_usd: p.tvl_usd, reason: setAsideReason(p)! }))
    .sort((a, b) => b.tvl_usd - a.tvl_usd || (a.slug < b.slug ? -1 : 1));
}
