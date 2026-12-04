export type Protocol = {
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
};

export type Snapshot = {
  as_of: string;
  source: unknown;
  floor_usd: number;
  protocols: Protocol[];
  watchlist: string[];
};

type Step = { title: string; action: string; effort: string; allowance: string };
const DAY = 86_400_000;
const MIN = 5_000_000;
const CAP = 100_000_000_000_000;
const EXCLUDED = new Set(['Bridge','Canonical Bridge','Liquid Staking','Liquid Restaking','Restaked BTC','CEX','Stablecoin Wrapper']);
const groupMap = new Map([
  ['Lending','Credit'],['Uncollateralized Lending','Credit'],['Collateral Markets','Credit'],['CDP','Credit'],
  ['Risk Curators','Vaults'],['Onchain Capital Allocator','Vaults'],['Yield','Vaults'],['Yield Aggregator','Vaults'],
  ['DEX Aggregator','Trading'],['Dexs','Trading'],['Liquidity Manager','Trading'],['Derivatives','Trading'],['Basis Trading','Trading'],
  ['RWA','Real assets'],['Restaking','Security'],['Staking Pool','Security'],['Chain','Networks'],['Payments','Networks'],
]);

const clamp = (x: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, x));
const group = (p: Protocol) => groupMap.get(p.category || '') || 'Other';
const recorded = (p: Protocol) => Boolean(p.gecko_id || p.symbol || (p.mcap_usd ?? 0) > 0);
const eligible = (p: Protocol) => p.tvl_usd >= MIN && !recorded(p) && !EXCLUDED.has(p.category || '') &&
  !/\b(wrapped|staked|staking)\b|\s+v?\d+(\.\d+)?$/i.test(p.name);

function quantile(values: number[], p: number) {
  if (!values.length) return 0;
  const ranked = values.slice().sort((a, b) => a - b);
  const at = p * (ranked.length - 1);
  const lo = Math.floor(at);
  return ranked[lo] + (ranked[Math.ceil(at)] - ranked[lo]) * (at - lo);
}

function peerModel(snapshot: Snapshot) {
  const unique = new Map<string, Protocol>();
  for (const p of snapshot.protocols) {
    if (!recorded(p) || (p.mcap_usd ?? 0) < MIN || p.tvl_usd < MIN || EXCLUDED.has(p.category || '')) continue;
    const key = p.gecko_id || p.symbol?.toLowerCase() || p.slug;
    if (p.tvl_usd > (unique.get(key)?.tvl_usd ?? 0)) unique.set(key, p);
  }
  const ratios = [...unique.values()].map(p => ({
    segment: group(p),
    log: Math.log(clamp(p.mcap_usd! / p.tvl_usd, .06, 5)),
  }));
  const all = ratios.map(r => r.log);
  const global = all.length ? quantile(all, .5) : Math.log(.55);
  const groupEstimates = new Map<string, { base: number; spread: number; count: number }>();
  for (const segment of new Set([...groupMap.values(), 'Other'])) {
    const peers = ratios.filter(r => r.segment === segment).map(r => r.log);
    const weight = peers.length / (peers.length + 10);
    const mid = peers.length ? quantile(peers, .5) : global;
    const peerBand = (quantile(peers, .8) - quantile(peers, .2)) / 2;
    groupEstimates.set(segment, {
      base: Math.exp(global * (1 - weight) + mid * weight),
      spread: clamp(.42 + weight * peerBand * .6, .42, 1.05),
      count: peers.length,
    });
  }
  return { global: Math.exp(global), peerCount: all.length, groupEstimates };
}

type Route = { check: string; probe: string; exit: string };
const routes: Record<string, Route> = {
  Credit: {
    check: 'Find the supply market, the named collateral and the current borrow ceiling; filter down to one asset.',
    probe: 'Preview a supply and a matching withdrawal at the smallest supported size. Record the lending asset units and utilization.',
    exit: 'Recheck the market’s available liquidity and the oracle/collateral exposure before adding to the position.',
  },
  Vaults: {
    check: 'Find an open vault, the accepted deposit asset, curator, fees, and the underlying markets.',
    probe: 'Preview the smallest deposit and redemption, then compare share units and the previewed assets out.',
    exit: 'Check idle liquidity and the vault’s queued or delayed redemption path. Record any exit delay.',
  },
  Trading: {
    check: 'Select one deep spot pair and read its fees, minimums, and slippage. Avoid leveraged routes for a trial.',
    probe: 'Compare one minimum-size quote in each direction and record the round-trip cost at the same timestamp.',
    exit: 'If a public liquidity route exists, preview a withdrawal first and compare asset mix and fees.',
  },
  'Real assets': {
    check: 'Read the public product terms for jurisdiction, investor eligibility, deposit asset, redemption windows and minimums.',
    probe: 'Compare indicative NAV per share with the published redemption terms. Keep the route on paper if access is gated.',
    exit: 'Record the settlement currency, request cutoff and expected redemption date. Avoid treating secondary-market depth as redemption capacity.',
  },
  Security: {
    check: 'Find a public pool, its native collateral, operator set, lock duration and slashing terms.',
    probe: 'Preview the smallest supported stake and model one unlock. Record rewards separately from principal.',
    exit: 'Write down the unbonding deadline and conditions for slashing or paused exits.',
  },
  Networks: {
    check: 'Identify a real public network function and check the official entry and exit paths for its native asset.',
    probe: 'Compare a test environment transfer or channel open/close to a spot quote, with fees entered separately.',
    exit: 'Record the reserve, minimum transfer size and the process for recovering funds if a route closes.',
  },
  Other: {
    check: 'Read the project’s public documentation to locate one available product, its asset and terms.',
    probe: 'Use any available public simulator to compare the smallest supported entry and exit. Leave the route in research if access is restricted.',
    exit: 'Record the trade or withdrawal cost, settlement time, and the conditions that would prevent closing.',
  },
};

const specific: Record<string, Route> = {
  'steakhouse-financial': {
    check: 'Compare a Steakhouse-curated Morpho or Kamino vault. Read the vault asset, curator, allocation and fee schedule.',
    probe: 'Preview a small supply and redemption on the underlying lending platform. Record the share price and withdrawal quote on the same chain.',
    exit: 'Use available liquidity and collateral exposure to assess an exit. Track the curator’s risk changes before increasing exposure.',
  },
  veda: {
    check: 'Read the vault-specific Teller terms and identify accepted assets, share lock and the Accountant’s rate.',
    probe: 'Compare a deposit share quote and a redemption preview from the same vault. Write down which asset the redemption pays.',
    exit: 'Identify whether the vault supports instant exits. If it uses BoringQueue, check its solver terms and estimated wait first.',
  },
  symbiotic: {
    check: 'Inspect the vault’s collateral, epoch length, public access, operators and slashing configuration.',
    probe: 'Preview a permitted deposit and withdrawal request. Record the epoch in which a withdrawal would become claimable.',
    exit: 'Model both withdrawal and claim. Requested collateral can remain slashable until the next epoch ends.',
  },
};

const assetNotes: Record<string,string> = {
  usdd: 'USDD already circulates as a stablecoin. The board keeps this registry row for watchlist coverage and values a hypothetical separate protocol token.',
  'bittensor-dtao': 'Subnet alpha tokens already trade against TAO. The board keeps this registry row for watchlist coverage and treats its launch value as a separate scenario.',
};

function actionPlan(protocol: Protocol, segment: string): Step[] {
  const p = protocol;
  const route = specific[p.slug] || routes[segment];
  const chain = p.chains[0] || 'a supported network';
  const fee = /^(Ethereum|Bitcoin)$/.test(chain) ? 'Set a $20 fee ceiling' : 'Set a $3 fee ceiling';
  return [
    { title: 'Identify the route', action: p.name + ' on ' + chain + '. ' + route.check, effort: '8–12 min', allowance: '$0 lookup' },
    { title: 'Price a round trip', action: route.probe, effort: '5–15 min', allowance: '$0 preview' },
    { title: 'Set an exit condition', action: route.exit, effort: '5–10 min', allowance: '$0 review' },
    { title: 'Monitor meaningful activity', action: 'Record eligibility terms and the all-in fee for one useful action. Keep a paper trail only when terms and an exit fit. Capture time, route and units in your own log.', effort: '3 min weekly', allowance: fee },
  ];
}

export function buildRadar(snapshot: Snapshot) {
  const watch = new Set(snapshot.watchlist);
  const peers = peerModel(snapshot);
  const asOf = Date.parse(snapshot.as_of);
  const rankings = snapshot.protocols.filter(p => watch.has(p.slug) || eligible(p)).map(p => {
    const segment = group(p);
    const comp = peers.groupEstimates.get(segment)!;
    const age = p.listed_at ? Math.max(0, Math.round((asOf - Date.parse(p.listed_at)) / DAY)) : null;
    const trend = p.change_7d === null ? 1 : 1 + .27 * Math.tanh(p.change_7d / 35);
    const maturity = age === null || !Number.isFinite(age) ? 1 : .80 + .30 * Math.min(1, Math.log1p(age)/Math.log1p(730));
    const market = Math.round(clamp(p.tvl_usd * comp.base * trend * maturity, 1, CAP));
    const spread = comp.spread + (age === null ? .10 : 0) + (p.change_7d === null ? .12 : 0);
    const plan = actionPlan(p, segment);
    return {
      slug: p.slug, name: p.name, category: p.category ?? 'Unclassified', segment,
      chains: p.chains, tvl: p.tvl_usd, week: p.change_7d, age: age !== null && Number.isFinite(age) ? age : null,
      implied_value_usd: market,
      low: Math.max(1, Math.round(market * Math.exp(-spread))),
      high: Math.min(CAP, Math.round(market * Math.exp(spread))),
      multiple: comp.base, peers: comp.count, trend, maturity,
      scope: watch.has(p.slug) ? 'Watchlist' : 'Early',
      assetNote: assetNotes[p.slug] ?? null,
      plan,
      farm_steps: plan.map(s => s.title + ' (' + s.effort + ', ' + s.allowance + '). ' + s.action),
    };
  }).sort((a,b) => b.implied_value_usd-a.implied_value_usd || (a.slug < b.slug ? -1 : 1));
  const keepOutside = Math.max(160, 100 - watch.size);
  const early = new Set(rankings.filter(p => p.scope === 'Early').slice(0, keepOutside).map(p => p.slug));
  const rows = rankings.filter(p => watch.has(p.slug) || early.has(p.slug)).map((p,i) => ({rank:i+1, ...p}));
  const live = snapshot.protocols.filter(p => recorded(p)).map(p => ({
    slug: p.slug, name: p.name, symbol: p.symbol, cap: p.mcap_usd, tvl: p.tvl_usd, segment: group(p), chains: p.chains,
  })).sort((a,b) => (b.cap ?? -1) - (a.cap ?? -1) || (a.slug < b.slug ? -1 : 1));
  return { date:snapshot.as_of, rows, live, peerCount:peers.peerCount, typical:peers.global, watch:watch.size };
}

export function dataScript(radar: ReturnType<typeof buildRadar>) {
  return 'window.FATHOM = ' + JSON.stringify(radar).replaceAll('<','\\u003c') + ';\n';
}
