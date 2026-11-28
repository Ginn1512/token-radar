// Farm plans: concrete steps, each with what it costs and how long it takes.
//
// The snapshot holds no yields, gas prices or points programs, so a plan never claims one. What it uses
// from the snapshot: the category (which action earns usage), the chains (where it is cheapest to act),
// the TVL (how small a test position is next to the pool) and the age (how long the protocol has gone
// without a token). Gas and fee figures are stated assumptions, listed once in ASSUMPTIONS and shown on
// the page, never presented as snapshot data.

export interface FarmStep { do: string; cost: string; time: string }

interface FarmInput {
  name: string;
  category: string;
  chains: string[];
  tvl_usd: number;
  age_days: number | null;
  on_watchlist: boolean;
}

/** Stated assumptions behind every cost in a plan (not from the snapshot). */
export const ASSUMPTIONS = {
  test_position_usd: 500,
  core_position_usd: 2_500,
  gas_l1_usd: '$2-$15 per transaction on Ethereum or Bitcoin mainnet',
  gas_l2_usd: '$0.01-$0.50 per transaction on an L2 or alt-L1',
  swap_fee: '0.05-0.3% per swap',
  bridge_fee: '$1-$10',
};

const L1_ONLY = new Set(['Ethereum', 'Bitcoin']);

/** The cheapest chain to act on: the first non-Ethereum chain it lists, else its first chain. */
export function cheapestChain(chains: string[]): { chain: string; gas: string } {
  const alt = chains.find((c) => !L1_ONLY.has(c));
  if (alt !== undefined) return { chain: alt, gas: ASSUMPTIONS.gas_l2_usd };
  return { chain: chains[0] ?? 'Ethereum', gas: ASSUMPTIONS.gas_l1_usd };
}

export type Archetype = 'dex' | 'lend' | 'vault' | 'perp' | 'rwa' | 'stake' | 'bridge' | 'chain' | 'other';

const ARCHETYPE: Record<string, Archetype> = {
  Dexs: 'dex', 'DEX Aggregator': 'dex', 'Liquidity Manager': 'dex', Launchpad: 'dex',
  Lending: 'lend', CDP: 'lend', 'Collateral Markets': 'lend', 'Uncollateralized Lending': 'lend', 'NFT Lending': 'lend',
  Yield: 'vault', 'Yield Aggregator': 'vault', 'Risk Curators': 'vault', 'Onchain Capital Allocator': 'vault',
  'Basis Trading': 'vault', Farm: 'vault', 'Leveraged Farming': 'vault', CeDeFi: 'vault', 'Insurance': 'vault',
  Derivatives: 'perp', Options: 'perp', 'Options Vault': 'perp', 'Prediction Market': 'perp',
  RWA: 'rwa', 'RWA Lending': 'rwa',
  'Liquid Staking': 'stake', 'Liquid Restaking': 'stake', Restaking: 'stake', 'Restaked BTC': 'stake', 'Staking Pool': 'stake',
  'Anchor BTC': 'stake', 'Decentralized BTC': 'stake',
  Bridge: 'bridge', 'Canonical Bridge': 'bridge', 'Cross Chain Bridge': 'bridge',
  Chain: 'chain',
};

export function archetypeOf(category: string): Archetype {
  return ARCHETYPE[category] ?? 'other';
}

/** Whole dollars with thousands commas, without Intl, so the bytes never depend on the runtime's ICU. */
const usd = (n: number): string => `$${String(Math.round(n)).replace(/\B(?=(\d{3})+(?!\d))/g, ',')}`;

/** The step that earns usage, by what kind of protocol it is. */
function coreSteps(kind: Archetype, name: string, chain: string, gas: string): FarmStep[] {
  const core = usd(ASSUMPTIONS.core_position_usd);
  switch (kind) {
    case 'dex':
      return [
        { do: `On ${chain}, add ${core} of liquidity to one of ${name}'s two or three deepest pools (a stable or major pair keeps impermanent loss small).`, cost: `${gas} x 2 plus ${ASSUMPTIONS.swap_fee} on the swap that balances the pair`, time: '15 minutes, then hold 60+ days' },
        { do: `Make 4-8 swaps a month through ${name} on ${chain} so the wallet shows trading as well as liquidity.`, cost: `${ASSUMPTIONS.swap_fee} each plus gas`, time: '5 minutes a week' },
      ];
    case 'lend':
      return [
        { do: `Supply ${core} of a major asset (USDC or ETH) to ${name} on ${chain}.`, cost: `${gas} x 2 (approve and supply)`, time: '10 minutes, then hold 60+ days' },
        { do: `Borrow 20-30% of the supply's value and keep the health factor above 2: lenders often weigh borrowing more than supply.`, cost: 'borrow interest at the market rate, plus gas', time: '10 minutes, check weekly' },
      ];
    case 'vault':
      return [
        { do: `Deposit ${core} into one of ${name}'s largest stablecoin or ETH vaults on ${chain}; prefer the vault with the longest record.`, cost: `${gas} x 2 plus any vault fee shown at deposit`, time: '10 minutes, then hold 90+ days' },
        { do: `Read the vault's curator, collateral and withdrawal queue before depositing: a curated vault can take days to exit.`, cost: 'free', time: '20 minutes once' },
      ];
    case 'perp':
      return [
        { do: `Deposit ${usd(ASSUMPTIONS.test_position_usd)} of margin on ${name} (${chain}) and trade small, low-leverage (1-2x) positions in liquid markets.`, cost: 'trading fees of roughly 0.02-0.1% of notional, plus funding', time: '10 minutes a week for 8+ weeks' },
        { do: 'Spread volume across several weeks rather than one burst; keep a stop on every position so a farm never becomes a bet.', cost: 'fees scale with notional', time: 'ongoing' },
      ];
    case 'rwa':
      return [
        { do: `Check whether ${name} needs KYC or accredited status before buying in; many RWA issuers do.`, cost: 'free, KYC may take 1-5 days', time: '30 minutes once' },
        { do: `Mint or buy ${core} of its tokenised asset on ${chain} and hold it; RWA products tend to reward balance held over time.`, cost: `${gas} x 2 plus any mint or redemption fee`, time: 'hold 90+ days' },
      ];
    case 'stake':
      return [
        { do: `Stake ${core} of the base asset through ${name} on ${chain} and keep the receipt token in the same wallet.`, cost: `${gas} x 2; unstaking may wait days in a queue`, time: '10 minutes, then hold 90+ days' },
        { do: 'Use the receipt token in one partner pool if the docs list one; points often stack across both.', cost: `${gas} x 2`, time: '10 minutes' },
      ];
    case 'bridge':
      return [
        { do: `Bridge ${usd(ASSUMPTIONS.test_position_usd)} through ${name} between two of its chains, then back, once a month.`, cost: `${ASSUMPTIONS.bridge_fee} per hop plus gas on both ends`, time: '20 minutes a month' },
        { do: 'Vary the route and amount a little each month; identical round trips read as farming.', cost: 'as above', time: 'monthly' },
      ];
    case 'chain':
      return [
        { do: `Bridge ${core} to ${name} and use its three largest apps: one swap, one deposit, one lending position.`, cost: `${ASSUMPTIONS.bridge_fee} per bridge hop plus local gas`, time: '1 hour, then monthly activity' },
        { do: 'Keep a balance on the chain and transact in several different weeks.', cost: 'local gas only', time: '10 minutes a week' },
      ];
    default:
      return [
        { do: `Use ${name}'s main product on ${chain} with ${usd(ASSUMPTIONS.test_position_usd)}-${core} for real, the way its docs describe.`, cost: `${gas} per action`, time: '20 minutes, then monthly' },
        { do: 'Repeat a meaningful action in several different weeks rather than once.', cost: `${gas} per action`, time: '10 minutes a week' },
      ];
  }
}

/** A protocol's farm plan: 5 to 7 steps, each with an action, a cost and a time. */
export function farmPlan(p: FarmInput): FarmStep[] {
  const { chain, gas } = cheapestChain(p.chains);
  const kind = archetypeOf(p.category);
  const share = (ASSUMPTIONS.core_position_usd / p.tvl_usd) * 100;
  const shareText = share < 0.0001 ? 'under 0.0001%' : `${share.toPrecision(2)}%`;
  const ageText = p.age_days === null ? 'an unknown time' : `${p.age_days} days`;
  const steps: FarmStep[] = [
    {
      do: `Confirm ${p.name} still records no token: check its official docs and announcements for a token, points or airdrop page (DefiLlama has tracked it for ${ageText} with none recorded).`,
      cost: 'free',
      time: '15 minutes',
    },
    {
      do: `Use a fresh wallet funded only for this plan and act on ${chain} (cheapest of its ${p.chains.length} chain${p.chains.length === 1 ? '' : 's'}).`,
      cost: gas,
      time: '10 minutes',
    },
    ...coreSteps(kind, p.name, chain, gas),
    {
      do: `Size it small: ${usd(ASSUMPTIONS.core_position_usd)} is ${shareText} of its ${usd(p.tvl_usd)} TVL, so the position earns usage without moving the pool. Never farm with money you cannot lock up.`,
      cost: 'opportunity cost of the locked capital',
      time: 'for the whole plan',
    },
    {
      do: 'Every 2 weeks, log balance and actions in a sheet; if a token or points programme is announced, claim, then decide to hold or sell by the plan you wrote before the claim.',
      cost: 'gas to claim',
      time: '10 minutes every 2 weeks',
    },
  ];
  return steps;
}
