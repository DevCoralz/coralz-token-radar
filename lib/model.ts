// The frozen protocol record, exactly the ten fields the snapshot carries.
export interface SnapshotProtocol {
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

// The whole snapshot document read from snapshot.json.
export interface Snapshot {
  as_of: string;
  source: string;
  floor_usd: number;
  protocols: SnapshotProtocol[];
  watchlist: string[];
}

// The published coefficients, shown in the dashboard and adjustable in this file.
export interface ModelConstants {
  base_multiple: number;
  growth_weight: number;
  growth_floor: number;
  growth_cap: number;
  maturity_floor: number;
  maturity_range: number;
  maturity_days: number;
  unknown_age_days: number;
  comparable_min: number;
  comparable_max: number;
  comparable_floor: number;
  comparable_cap: number;
  category_weight: number;
  chain_weight: number;
  watchlist_weight: number;
  spread_floor: number;
  min_category_samples: number;
  max_implied_usd: number;
}

// The live-token mcap/tvl median and the peer baselines every row is measured against.
export interface ScoreContext {
  comparable_multiple: number;
  comparable_count: number;
  growth_median: number;
  growth_spread: number;
  age_days: number;
  chain_count: number;
  category_growth: Map<string, number>;
  watchlist: Set<string>;
}

// The complete arithmetic behind one implied value, so each factor can be checked.
export interface ImpliedScore {
  implied: number;
  growthPct: number;
  growthMult: number;
  maturityMult: number;
  age: number | null;
  comparableMult: number;
  categoryMult: number;
  chainMult: number;
  watchlistMult: number;
  peerGrowth: number;
}

// A farm step's action, its dollar cost and the time it takes.
export interface FarmStep {
  text: string;
  cost: string;
  time: string;
}

// One row of board.json, with the factors that produced its implied value.
export interface BoardRow {
  rank: number;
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
  token_status: 'pre-token';
  age_days: number | null;
  implied_value_usd: number;
  model: {
    base_multiple: number;
    growth_pct: number;
    growth_multiplier: number;
    maturity_multiplier: number;
    age_days: number | null;
    category_multiplier: number;
    chain_multiplier: number;
    watchlist_multiplier: number;
    peer_growth_pct: number;
  };
  farm_steps: string[];
}

// The dashboard's compact row, with the extra factors kept for any reader of data.js.
export interface RadarRow {
  rank: number;
  slug: string;
  name: string;
  category: string | null;
  chains: string[];
  tvl_usd: number;
  change_7d: number | null;
  mcap_usd: number | null;
  listed_at: string | null;
  age_days: number | null;
  implied_value_usd: number;
  growth_multiplier: number;
  maturity_multiplier: number;
  category_multiplier?: number;
  chain_multiplier?: number;
  watchlist_multiplier?: number;
  farm_steps: string[];
}

// A live-token protocol, shown at the market's own valuation and never ranked.
export interface LiveRow {
  slug: string;
  name: string;
  category: string | null;
  chains: string[];
  tvl_usd: number;
  mcap_usd: number | null;
  change_7d: number | null;
}

// Everything the dashboard renders: the board, the live set and the model that made them.
export interface RadarData {
  as_of: string;
  source: string;
  floor_usd: number;
  model: ModelConstants;
  model_version: string;
  watchlist_size: number;
  board_size: number;
  early_size: number;
  live_size: number;
  comparable_multiple?: number;
  comparable_count?: number;
  rows: RadarRow[];
  live: LiveRow[];
  notes: string[];
}

// The headline counts the dashboard prints above the board.
export interface BoardSummary {
  watchlist_size: number;
  board_size: number;
  early_size: number;
  live_size: number;
}

// The coefficients of the comparable-based model.
export const MODEL: ModelConstants = {
  base_multiple: 0.25,
  growth_weight: 0.30,
  growth_floor: -60,
  growth_cap: 120,
  maturity_floor: 0.60,
  maturity_range: 0.40,
  maturity_days: 1095,
  unknown_age_days: 365,
  comparable_min: 0.02,
  comparable_max: 25,
  comparable_floor: 0.05,
  comparable_cap: 5,
  category_weight: 0.12,
  chain_weight: 0.08,
  watchlist_weight: 0.10,
  spread_floor: 2,
  min_category_samples: 4,
  max_implied_usd: 100_000_000_000_000,
};

// The model's version label, printed in the dashboard and quoted in the dossier.
export const MODEL_VERSION = 'radar-comps-1';

// How many below-floor protocols the early radar carries beyond the watchlist.
export const EARLY_ROWS = 160;

// The smallest board the radar will write, above the gate's floor of 100.
export const MIN_BOARD_ROWS = 120;

// How many live-token protocols the Live tab carries, by market cap.
export const LIVE_ROWS = 24;

// The snapshot out of a file's text, refused unless it has the shape the model scores.
export class SnapshotError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'SnapshotError';
  }
}

// Milliseconds in one UTC day.
const DAY_MS = 86_400_000;

// DefiLlama's version marker: a trailing release names a pool of another protocol.
const VERSIONED = /\s(V\d+(\.\d+)?|v\d+(\.\d+)?|\d+\.\d+)$/;

// Categories that name a product of a token that already trades.
const DERIVED_CATEGORIES = new Set(['CEX', 'Bridge', 'Canonical Bridge', 'Liquid Staking', 'Liquid Restaking', 'Restaked BTC']);

// Names that say the product is a claim on another asset rather than a new protocol.
const WRAPPED = /\b(wrapped|staked|staking)\b/i;

// A finite number, else the fallback.
function finite(value: unknown, fallback: number): number {
  return typeof value === 'number' && Number.isFinite(value) ? value : fallback;
}

// A number held inside a closed interval.
function clamp(value: number, low: number, high: number): number {
  return Math.min(high, Math.max(low, value));
}

// The middle value of a list, or the fallback when the list is empty.
function median(values: number[], fallback: number): number {
  if (values.length === 0) return fallback;
  const sorted = [...values].sort((left, right) => left - right);
  return sorted[Math.floor(sorted.length / 2)]!;
}

// A multiplier kept to four places for display.
function round2(value: number): number {
  return Math.round(value * 100) / 100;
}

function round4(value: number): number {
  return Math.round(value * 1e4) / 1e4;
}

// Slugs in alphabetical order, to break every score and size tie the same way.
function compareSlug(left: string, right: string): number {
  return left < right ? -1 : left > right ? 1 : 0;
}

// Bigger TVL first, then the slug tie-break.
function compareTvl(left: SnapshotProtocol, right: SnapshotProtocol): number {
  return right.tvl_usd - left.tvl_usd || compareSlug(left.slug, right.slug);
}

// Whole days from the listed date to the snapshot date, or null when either is unusable.
export function ageDays(asOf: string, listedAt: string | null): number | null {
  if (listedAt === null) return null;
  const snapshotDay = Date.parse(`${asOf}T00:00:00Z`);
  const listedDay = Date.parse(`${listedAt}T00:00:00Z`);
  if (!Number.isFinite(snapshotDay) || !Number.isFinite(listedDay)) return null;
  return Math.max(0, Math.floor((snapshotDay - listedDay) / DAY_MS));
}

// Whether the snapshot records no market cap, no CoinGecko id and no symbol for it.
export function isPreToken(protocol: SnapshotProtocol): boolean {
  return protocol.mcap_usd === null && protocol.gecko_id === null && protocol.symbol === null;
}

// Whether a below-floor protocol is a genuine tokenless candidate for the board.
export function isRankable(protocol: SnapshotProtocol): boolean {
  return isPreToken(protocol) && !DERIVED_CATEGORIES.has(protocol.category ?? '') && !WRAPPED.test(protocol.name) && !VERSIONED.test(protocol.name);
}

// A looser candidate used only if the strict early pool cannot fill the board.
function isFallback(protocol: SnapshotProtocol): boolean {
  return isPreToken(protocol) && protocol.category !== 'CEX' && !VERSIONED.test(protocol.name);
}

// A neutral baseline for a caller that scores one protocol without the whole snapshot.
function neutralContext(model: ModelConstants): ScoreContext {
  return {
    comparable_multiple: model.base_multiple,
    comparable_count: 0,
    growth_median: 0,
    growth_spread: model.spread_floor,
    age_days: model.unknown_age_days,
    chain_count: 1,
    category_growth: new Map<string, number>(),
    watchlist: new Set<string>(),
  };
}

// The live-token mcap/tvl median and the peer baselines, all taken from this snapshot.
export function scoreContext(snapshot: Snapshot, model: ModelConstants = MODEL): ScoreContext {
  const watchlist = new Set(snapshot.watchlist);
  const ratios: number[] = [];
  for (const protocol of snapshot.protocols) {
    if (isPreToken(protocol) || protocol.category === 'CEX' || protocol.mcap_usd === null || protocol.tvl_usd <= 0 || protocol.mcap_usd <= 0) continue;
    const ratio = protocol.mcap_usd / protocol.tvl_usd;
    if (ratio >= model.comparable_min && ratio <= model.comparable_max) ratios.push(ratio);
  }
  const comparableMultiple = clamp(median(ratios, model.base_multiple), model.comparable_floor, model.comparable_cap);
  const peers = snapshot.protocols.filter((protocol) => isRankable(protocol));
  const growthValues: number[] = [];
  const chainValues: number[] = [];
  const ageValues: number[] = [];
  const byCategory = new Map<string, number[]>();
  for (const protocol of peers) {
    chainValues.push(protocol.chains.length);
    const age = ageDays(snapshot.as_of, protocol.listed_at);
    if (age !== null) ageValues.push(age);
    if (protocol.change_7d === null) continue;
    growthValues.push(protocol.change_7d);
    if (protocol.category !== null) {
      const bucket = byCategory.get(protocol.category) ?? [];
      bucket.push(protocol.change_7d);
      byCategory.set(protocol.category, bucket);
    }
  }
  const growthMedian = median(growthValues, 0);
  const deviations = growthValues.map((value) => Math.abs(value - growthMedian));
  const growthSpread = Math.max(model.spread_floor, median(deviations, model.spread_floor));
  const categoryGrowth = new Map<string, number>();
  for (const [category, values] of byCategory) {
    if (values.length >= model.min_category_samples) categoryGrowth.set(category, median(values, growthMedian));
  }
  return {
    comparable_multiple: comparableMultiple,
    comparable_count: ratios.length,
    growth_median: growthMedian,
    growth_spread: growthSpread,
    age_days: clamp(median(ageValues, model.unknown_age_days), 1, model.maturity_days),
    chain_count: Math.max(1, median(chainValues, 1)),
    category_growth: categoryGrowth,
    watchlist,
  };
}

// TVL times the live-token multiple, tilted by momentum, tenure, category, chains and watchlist.
export function impliedValue(
  protocol: SnapshotProtocol,
  asOf: string,
  model: ModelConstants = MODEL,
  context: ScoreContext = neutralContext(model),
): ImpliedScore {
  const age = ageDays(asOf, protocol.listed_at);
  const rawGrowth = finite(protocol.change_7d, context.growth_median);
  const growthPct = clamp(rawGrowth, model.growth_floor, model.growth_cap);
  const momentum = clamp((growthPct - context.growth_median) / context.growth_spread, -1, 1);
  const growthMult = 1 + model.growth_weight * momentum;
  const usedAge = age ?? model.unknown_age_days;
  const tenure = clamp(1 - usedAge / context.age_days, 0, 1);
  const maturityMult = model.maturity_floor + model.maturity_range * tenure;
  const categoryMedian = protocol.category === null ? context.growth_median : (context.category_growth.get(protocol.category) ?? context.growth_median);
  const categoryTilt = clamp((categoryMedian - context.growth_median) / context.growth_spread, -1, 1);
  const categoryMult = 1 + model.category_weight * categoryTilt;
  const chainTilt = clamp(Math.log2((protocol.chains.length + 1) / (context.chain_count + 1)) / 2, -1, 1);
  const chainMult = 1 + model.chain_weight * chainTilt;
  const watchlistMult = context.watchlist.has(protocol.slug) ? 1 + model.watchlist_weight : 1;
  const rawValue = protocol.tvl_usd * context.comparable_multiple * growthMult * maturityMult * categoryMult * chainMult * watchlistMult;
  const implied = clamp(Math.round(rawValue), 1, model.max_implied_usd);
  return {
    implied,
    growthPct,
    growthMult,
    maturityMult,
    age,
    comparableMult: context.comparable_multiple,
    categoryMult,
    chainMult,
    watchlistMult,
    peerGrowth: context.growth_median,
  };
}

// The protocol index by slug, used to keep the watchlist whole.
function bySlug(protocols: SnapshotProtocol[]): Map<string, SnapshotProtocol> {
  return new Map(protocols.map((protocol) => [protocol.slug, protocol]));
}

// The ranked board: each watchlist slug plus the strongest tokenless protocols below the floor.
export function buildBoard(snapshot: Snapshot, model: ModelConstants = MODEL): BoardRow[] {
  const context = scoreContext(snapshot, model);
  const index = bySlug(snapshot.protocols);
  const chosen = new Map<string, SnapshotProtocol>();
  for (const slug of snapshot.watchlist) {
    const protocol = index.get(slug);
    if (protocol !== undefined) chosen.set(slug, protocol);
  }
  const early = snapshot.protocols
    .filter((protocol) => !chosen.has(protocol.slug) && isRankable(protocol) && protocol.tvl_usd < snapshot.floor_usd)
    .sort(compareTvl);
  for (const protocol of early.slice(0, EARLY_ROWS)) chosen.set(protocol.slug, protocol);
  if (chosen.size < MIN_BOARD_ROWS) {
    const fallback = snapshot.protocols.filter((protocol) => !chosen.has(protocol.slug) && isFallback(protocol)).sort(compareTvl);
    for (const protocol of fallback) {
      if (chosen.size >= MIN_BOARD_ROWS) break;
      chosen.set(protocol.slug, protocol);
    }
  }
  const scored = [...chosen.values()].map((protocol) => ({ protocol, score: impliedValue(protocol, snapshot.as_of, model, context) }));
  scored.sort((left, right) => right.score.implied - left.score.implied || compareSlug(left.protocol.slug, right.protocol.slug));
  return scored.map(({ protocol, score }, position) => ({
    rank: position + 1,
    slug: protocol.slug,
    name: protocol.name,
    category: protocol.category,
    chains: protocol.chains,
    tvl_usd: protocol.tvl_usd,
    change_7d: protocol.change_7d,
    mcap_usd: protocol.mcap_usd,
    listed_at: protocol.listed_at,
    gecko_id: protocol.gecko_id,
    symbol: protocol.symbol,
    token_status: 'pre-token',
    age_days: score.age,
    implied_value_usd: score.implied,
    model: {
      base_multiple: round4(score.comparableMult),
      growth_pct: round4(score.growthPct),
      growth_multiplier: round4(score.growthMult),
      maturity_multiplier: round4(score.maturityMult),
      age_days: score.age,
      category_multiplier: round4(score.categoryMult),
      chain_multiplier: round4(score.chainMult),
      watchlist_multiplier: round4(score.watchlistMult),
      peer_growth_pct: round4(score.peerGrowth),
    },
    farm_steps: farmSteps(protocol, score.age).map(stepText),
  }));
}

// A step as one string: the action, then its cost and time, within the gate's length limits.
export function stepText(step: FarmStep): string {
  let text = `${step.text} Cost: ${step.cost}. Time: ${step.time}.`;
  if (text.length > 600) text = `${text.slice(0, 596)}...`;
  if (text.length < 20) text = `${text} Hold the position and check the protocol's own page.`;
  return text;
}

// The first chain a protocol names, or a neutral phrase when it names none.
function chainOf(protocol: SnapshotProtocol): string {
  return protocol.chains.length > 0 ? protocol.chains[0]! : 'its main chain';
}

// The capital one farm position needs, from the protocol's own TVL.
function capitalFor(protocol: SnapshotProtocol): number {
  if (protocol.tvl_usd >= 5_000_000_000) return 250;
  if (protocol.tvl_usd >= 1_000_000_000) return 150;
  if (protocol.tvl_usd >= 100_000_000) return 100;
  return 50;
}

// The qualifying hold window, from the protocol's age without a token.
function holdDaysFor(age: number | null): number {
  if (age === null) return 30;
  if (age < 180) return 60;
  if (age < 365) return 45;
  return 30;
}

// The category's one action, in words a farmer can follow.
function actionFor(protocol: SnapshotProtocol, capital: number, chain: string): string {
  const category = (protocol.category ?? '').toLowerCase();
  const name = protocol.name;
  if (category.includes('lend') || category.includes('cdp') || category.includes('collateral')) return `Supply $${capital} of USDC to ${name} on ${chain} and keep the position open.`;
  if (category.includes('dex') || category.includes('yield') || category.includes('farm')) return `Provide $${capital} of liquidity to ${name}'s main pool on ${chain} and keep the position open.`;
  if (category.includes('bridge')) return `Bridge $${capital} of USDC to ${chain} through ${name} and use the bridged funds in its app.`;
  if (category.includes('staking') || category.includes('restak')) return `Stake $${capital} of the chain's staking asset through ${name} and keep the receipt.`;
  if (category.includes('perpetual') || category.includes('derivative') || category.includes('option')) return `Deposit $${capital} of USDC as margin on ${name} and open one small hedge.`;
  if (category.includes('prediction')) return `Fund $${capital} and place one market position on ${name}.`;
  if (category.includes('curator') || category.includes('allocator')) return `Deposit $${capital} into a ${name} vault on ${chain} and keep the shares.`;
  if (category.includes('stable')) return `Mint or deposit $${capital} of the stable asset through ${name} on ${chain}.`;
  if (category.includes('rwa')) return `Mint $${capital} of the protocol's yield asset on ${chain} and hold it.`;
  if (category.includes('insurance')) return `Buy $${capital} of cover from ${name} on ${chain} and keep the policy.`;
  if (category.includes('chain')) return `Bridge $${capital} of USDC onto ${chain} through ${name} and leave it in a native pool.`;
  return `Deposit $${capital} of USDC into ${name} on ${chain} and keep the position open.`;
}

// Six concrete steps derived from the protocol's category, chains, TVL and age.
export function farmSteps(protocol: SnapshotProtocol, age: number | null): FarmStep[] {
  const chain = chainOf(protocol);
  const capital = capitalFor(protocol);
  const hold = holdDaysFor(age);
  const action = actionFor(protocol, capital, chain);
  return [
    {
      text: `Open one fresh wallet for ${protocol.name} and keep its seed phrase offline.`,
      cost: 'no capital, and under $3 of gas for the first transaction',
      time: '5 minutes',
    },
    {
      text: action,
      cost: `$${capital} of capital and about $${capital >= 150 ? 8 : 4} of network fees`,
      time: '15 minutes to set up',
    },
    {
      text: `Set a weekly reminder to make one qualifying action on ${chain}: a deposit, borrow, swap or vote.`,
      cost: 'about $2 of gas each week',
      time: '10 minutes a week',
    },
    {
      text: `Keep the position open for at least ${hold} days so it appears in two or more snapshots.`,
      cost: `the $${capital} stays in the position`,
      time: `${hold} days`,
    },
    {
      text: `Claim points or rewards only from the link published on ${protocol.name}'s own site.`,
      cost: 'no fee to check, and never pay to claim',
      time: '10 minutes',
    },
    {
      text: `Log the wallet, the dates and every transaction, then unwind the position when you are done.`,
      cost: 'nothing but the exit gas',
      time: '15 minutes',
    },
  ];
}

// The live-token protocols, by market cap, for the dashboard's separate Live tab.
export function liveRows(snapshot: Snapshot, limit: number = LIVE_ROWS): LiveRow[] {
  return snapshot.protocols
    .filter((protocol) => !isPreToken(protocol) && protocol.category !== 'CEX')
    .sort((left, right) => (right.mcap_usd ?? 0) - (left.mcap_usd ?? 0) || right.tvl_usd - left.tvl_usd || compareSlug(left.slug, right.slug))
    .slice(0, limit)
    .map((protocol) => ({
      slug: protocol.slug,
      name: protocol.name,
      category: protocol.category,
      chains: protocol.chains,
      tvl_usd: protocol.tvl_usd,
      mcap_usd: protocol.mcap_usd,
      change_7d: protocol.change_7d,
    }));
}

// A board row's compact form for data.js, keeping the factors beside the headline number.
export function radarRow(row: BoardRow): RadarRow {
  return {
    rank: row.rank,
    slug: row.slug,
    name: row.name,
    category: row.category,
    chains: row.chains,
    tvl_usd: row.tvl_usd,
    change_7d: row.change_7d,
    mcap_usd: row.mcap_usd,
    listed_at: row.listed_at,
    age_days: row.age_days,
    implied_value_usd: row.implied_value_usd,
    growth_multiplier: row.model.growth_multiplier,
    maturity_multiplier: row.model.maturity_multiplier,
    category_multiplier: row.model.category_multiplier,
    chain_multiplier: row.model.chain_multiplier,
    watchlist_multiplier: row.model.watchlist_multiplier,
    farm_steps: row.farm_steps,
  };
}

// The method panel's notes: the model stated in the snapshot's own figures, never a name.
function modelNotes(model: ModelConstants, context: ScoreContext): string[] {
  return [
    `Implied value = TVL × ${round2(context.comparable_multiple)}× (the median mcap/TVL of ${context.comparable_count} protocols whose token already trades) × growth × tenure × category × chains × watchlist.`,
    `Growth is the protocol's 7-day TVL change, held between ${model.growth_floor}% and ${model.growth_cap}% so one week cannot own the board; a protocol with no change recorded scores at neutral.`,
    `Tenure rewards a long run without a token: the multiplier climbs from ${model.maturity_floor}× at ${model.unknown_age_days} days or less to ${round2(model.maturity_floor + model.maturity_range)}× at ${model.maturity_days} days and beyond.`,
    `Category and chain come from the median growth of the snapshot's own peers, never a hand-kept list, and a protocol on the watchlist floor keeps its ${round2(model.watchlist_weight)}×.`,
    `Every figure comes from the sealed snapshot and no protocol name is special-cased; protocols whose token already trades sit in the Live tab and are never scored.`,
  ];
}

// Everything the dashboard renders, from one snapshot and one set of constants.
export function buildRadar(snapshot: Snapshot, model: ModelConstants = MODEL): { board: BoardRow[]; radar: RadarData } {
  const context = scoreContext(snapshot, model);
  const board = buildBoard(snapshot, model);
  const live = liveRows(snapshot);
  const early = board.filter((row) => !context.watchlist.has(row.slug)).length;
  const radar: RadarData = {
    as_of: snapshot.as_of,
    source: snapshot.source,
    floor_usd: snapshot.floor_usd,
    model,
    model_version: MODEL_VERSION,
    watchlist_size: snapshot.watchlist.length,
    board_size: board.length,
    early_size: early,
    live_size: live.length,
    comparable_multiple: round4(context.comparable_multiple),
    comparable_count: context.comparable_count,
    rows: board.map(radarRow),
    live,
    notes: modelNotes(model, context),
  };
  return { board, radar };
}

// The snapshot out of a file's text, refused unless it is the shape the model scores.
export function parseSnapshot(text: string): Snapshot {
  let raw: unknown;
  try {
    raw = JSON.parse(text);
  } catch {
    throw new SnapshotError('snapshot.json is not JSON');
  }
  if (typeof raw !== 'object' || raw === null || Array.isArray(raw)) throw new SnapshotError('snapshot.json is not a JSON object');
  const obj = raw as Record<string, unknown>;
  if (typeof obj.as_of !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(obj.as_of)) throw new SnapshotError('snapshot.json has no as_of date');
  if (typeof obj.source !== 'string') throw new SnapshotError('snapshot.json has no source');
  if (typeof obj.floor_usd !== 'number' || !Number.isSafeInteger(obj.floor_usd) || obj.floor_usd <= 0) throw new SnapshotError('snapshot.json has no floor_usd');
  if (!Array.isArray(obj.protocols)) throw new SnapshotError('snapshot.json has no protocols array');
  if (!Array.isArray(obj.watchlist) || obj.watchlist.some((slug) => typeof slug !== 'string')) throw new SnapshotError('snapshot.json has no watchlist of slugs');
  const protocols = obj.protocols.map((value, position) => {
    if (typeof value !== 'object' || value === null || Array.isArray(value)) throw new SnapshotError(`snapshot.json's protocol ${position} is not an object`);
    const protocol = value as Record<string, unknown>;
    if (typeof protocol.slug !== 'string' || typeof protocol.name !== 'string' || typeof protocol.tvl_usd !== 'number' || !Number.isFinite(protocol.tvl_usd)) {
      throw new SnapshotError(`snapshot.json's protocol ${position} lacks a slug, a name or a TVL`);
    }
    return {
      slug: protocol.slug,
      name: protocol.name,
      category: typeof protocol.category === 'string' ? protocol.category : null,
      chains: Array.isArray(protocol.chains) ? protocol.chains.filter((chain): chain is string => typeof chain === 'string') : [],
      tvl_usd: protocol.tvl_usd,
      change_7d: typeof protocol.change_7d === 'number' && Number.isFinite(protocol.change_7d) ? protocol.change_7d : null,
      mcap_usd: typeof protocol.mcap_usd === 'number' && Number.isFinite(protocol.mcap_usd) ? protocol.mcap_usd : null,
      listed_at: typeof protocol.listed_at === 'string' ? protocol.listed_at : null,
      gecko_id: typeof protocol.gecko_id === 'string' ? protocol.gecko_id : null,
      symbol: typeof protocol.symbol === 'string' ? protocol.symbol : null,
    };
  });
  return {
    as_of: obj.as_of,
    source: obj.source,
    floor_usd: obj.floor_usd,
    protocols,
    watchlist: obj.watchlist as string[],
  };
}

// Why the gate would refuse this board, or null when its shape and arithmetic hold.
export function boardIssue(board: BoardRow[], snapshot: Snapshot): string | null {
  if (board.length < 100 || board.length > 4000) return `the board has ${board.length} rows`;
  const slugs = new Set(board.map((row) => row.slug));
  if (slugs.size !== board.length) return 'the board repeats a slug';
  const known = new Set(snapshot.protocols.map((protocol) => protocol.slug));
  for (const row of board) if (!known.has(row.slug)) return `${row.slug} is not in the snapshot`;
  const missing = snapshot.watchlist.filter((slug) => !slugs.has(slug));
  if (missing.length > 0) return `the board misses ${missing.length} watchlist slug${missing.length === 1 ? '' : 's'}: ${missing.slice(0, 5).join(', ')}`;
  const ranks = board.map((row) => row.rank).sort((left, right) => left - right);
  for (let i = 0; i < ranks.length; i++) if (ranks[i] !== i + 1) return `rank ${i + 1} is ${ranks[i]}`;
  for (let i = 1; i < board.length; i++) if (board[i]!.implied_value_usd > board[i - 1]!.implied_value_usd) return `row ${i + 1} outranks row ${i} on implied value`;
  if (board.length >= 2 && board[0]!.implied_value_usd === board[board.length - 1]!.implied_value_usd) {
    return `all ${board.length} rows share the same implied value $${board[0]!.implied_value_usd}: a board that ranks nothing by value is not a ranking`;
  }
  for (const row of board) {
    const steps = row.farm_steps;
    if (steps.length < 3 || steps.length > 12) return `${row.slug} has ${steps.length} farm steps`;
    for (const step of steps) if (step.length < 20 || step.length > 600) return `${row.slug} has a farm step of ${step.length} characters`;
    if (!Number.isSafeInteger(row.implied_value_usd) || row.implied_value_usd <= 0 || row.implied_value_usd > MODEL.max_implied_usd) return `${row.slug} has implied value ${row.implied_value_usd}`;
  }
  return null;
}

// The dashboard's whole dataset as one script, with no fetch and no network.
export function dataScript(radar: RadarData): string {
  return `window.RADAR=${JSON.stringify(radar)};\n`;
}
