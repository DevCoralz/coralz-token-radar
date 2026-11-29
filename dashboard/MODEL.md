# The ranking model, in full

This page is one pass over one sealed snapshot. There is no clock, no network call and no
random number anywhere in the build: the same snapshot always produces the same `board.json`,
the same `data.js` and the same dossier. Every number on the page traces back to a field in
the snapshot (`tvl_usd`, `change_7d`, `mcap_usd`, `listed_at`, `category`, `chains`) and to a
constant published in `lib/model.ts`. No protocol is named anywhere in the code.

The model version is `radar-comps-1`. The coefficients below are the ones in `MODEL`; the
figures derived from this snapshot (the comparable multiple, the peer growth median, the
counts) are printed on the page itself, so they always agree with the board above them.

## 1. Who is on the board

A protocol is **pre-token** when the snapshot records no market cap, no CoinGecko id and no
symbol for it. A pre-token protocol is **rankable** when it also clears four screens:

- its category is not one that names a product of a token that already trades: `CEX`,
  `Bridge`, `Canonical Bridge`, `Liquid Staking`, `Liquid Restaking`, `Restaked BTC`;
- its name does not read as a claim on another asset (`wrapped`, `staked`, `staking`);
- its name does not end in a version marker (`V2`, `v2`, `2.0`), which in DefiLlama's data is
  a pool of another protocol rather than a protocol of its own;
- it is not already chosen.

The board is then assembled in three passes, in this order:

1. **The watchlist first.** Every slug in `snapshot.watchlist` that the snapshot carries is
   placed on the board unconditionally. The watchlist is the bounty's subject matter, so it is
   never filtered, and a watchlist protocol is ranked even when the screens above would drop it.
2. **The early pool.** Every remaining rankable protocol with `tvl_usd` below the snapshot's
   `floor_usd` is taken by TVL, largest first (ties broken by slug), up to `EARLY_ROWS` (160).
   This is the "early" count on the page: protocols under the floor that have not launched a
   token yet, which is where a launch is most likely to come from.
3. **The floor.** If the watchlist and the early pool together come to fewer than
   `MIN_BOARD_ROWS` (120) rows, a looser candidate test fills the gap by TVL: pre-token, not
   `CEX`, not versioned, no category or name screen. In this snapshot the first two passes
   already clear 120, so the floor never runs; it exists so a thinner snapshot still produces a
   board the gate accepts.

Everything else in the snapshot — every protocol whose token already trades — is listed in the
**Live** tab instead: not `CEX`, sorted by market cap, the top `LIVE_ROWS` (24). Those rows are
shown with their own market cap and are never scored, so a traded token can never crowd out a
pre-token one.

## 2. The share of the snapshot that sets the scale

Three baselines are measured on the snapshot before any row is scored. They are what make the
model a comparable valuation rather than a fixed multiple.

**The comparable multiple.** For every protocol whose token already trades (pre-token excluded,
`CEX` excluded, positive TVL and positive market cap), take `mcap_usd / tvl_usd`, keep the
ratios inside `[comparable_min, comparable_max]` = `[0.02, 25]` so a single distressed or
hyper-valued protocol cannot set the scale, and take the median. The median is then clamped
into `[comparable_floor, comparable_cap]` = `[0.05, 5]`; with no usable sample at all it falls
back to `base_multiple` (0.25). This one number is the market's own answer to "what is a dollar
of TVL worth once a token exists", computed from the snapshot rather than assumed, and it is
printed on the page next to the count of protocols behind it.

**The peer growth median and spread.** Over the rankable peers that record a 7-day change, the
median is the neutral growth rate, and the spread is `max(spread_floor, median |change -
median|)` with `spread_floor` = 2 percentage points. The spread is what turns a raw growth rate
into a comparable one: 40% growth is remarkable in a flat market and ordinary in a hot one.

**The age and chain baselines.** The median age of the rankable peers (clamped to 1 to
`maturity_days` = 1095 days, falling back to `unknown_age_days` = 365) and the median chain
count (at least 1) are the reference points tenure and multi-chain reach are measured against.
Categories with at least `min_category_samples` (4) peers also get their own median growth.

## 3. One row, one product

The implied value is a single product of six factors:

```
implied = TVL × comparable multiple × growth × tenure × category × chains × watchlist
```

Each factor is bounded, so no single input can own the board:

| factor | how it is computed | range |
| --- | --- | --- |
| growth | `1 + 0.30 × momentum`, momentum = `(growth − peer median) / spread`, held to ±1 | 0.70× to 1.30× |
| tenure | `0.60 + 0.40 × clamp(1 − age / peer median age, 0, 1)` | 0.60× to 1.00× |
| category | `1 + 0.12 × clamp((category median − peer median) / spread, −1, 1)` | 0.88× to 1.12× |
| chains | `1 + 0.08 × clamp(log2((chains + 1) / (peer chains + 1)) / 2, −1, 1)` | 0.92× to 1.08× |
| watchlist | `1.10` on the watchlist, `1.00` off it | 1.00× to 1.10× |

- **Growth** is the protocol's own 7-day TVL change, held inside `[growth_floor,
  growth_cap]` = `[-60%, 120%]` so one volatile week cannot decide a ranking; a protocol that
  records no change scores at the peer median, which is neutral by construction.
- **Tenure** is measured against the peer median age and it is a freshness tilt: a protocol
  listed this week takes the full 1.00×, one at or past the median takes the 0.60 floor. The
  floor keeps every old protocol on the board; a fresher peer of the same TVL ranks ahead of it,
  because the snapshot has only just started counting the newer one. The multiplier is
  `0.60 + 0.40 × clamp(1 − age / peer median age, 0, 1)`, and an unreported listing date is
  charged as 365 days rather than as new.
- **Category** tilts towards the categories whose peers are growing faster than the snapshot
  does, and only when there are enough peers to mean something; otherwise the category term is
  exactly 1.00. It is read from the snapshot, never from a hand-kept list of favoured sectors.
- **Chains** gives a small edge to protocols deployed on more chains than their peers, on a log
  scale so a protocol on twenty chains is a little ahead of one on five, not four times ahead.
- **Watchlist** is the only bonus that is not measured, and it is the smallest one: the
  watchlist protocols are the subject of the bounty.

The product is rounded to whole dollars and held inside `[1, max_implied_usd]`. TVL is the base
for every row, so the ranking is led by the protocols the market has already capitalised
heaviest; the five factors decide the order among comparable TVLs, which is where a naive
TVL sort would stop being informative.

**Ordering.** Rows are sorted by implied value, largest first, with the slug as the tie-break,
so equal values (a tier boundary, for example) never shuffle between runs. Ranks are then
written as 1 to N with no gaps. Before anything is written, `boardIssue()` re-checks the board
against its own rules — row count, unique slugs, every slug present in the snapshot, all 40
watchlist slugs present, contiguous ranks, non-increasing implied values, not one flat value
across the board, and three to twelve farm steps of 20 to 600 characters each — and the build
exits with a message rather than write a board that breaks them.

## 4. The farm plan

Every row carries a six-step plan. The snapshot holds no campaign, points or incentive data, so
the plan is derived from what it does hold — category, chains, TVL and age — and never from the
protocol's name. The steps are procedural, not a promise of a reward:

1. **A fresh wallet**, seed phrase offline, no capital and under $3 of gas. One wallet per
   protocol keeps a farm isolated from the positions a user actually cares about.
2. **The one qualifying action**, chosen by category: supply and hold for lending, CDP and
   collateral protocols; provide liquidity for DEX, yield and farm; bridge through the protocol
   for bridges; stake for staking and restaking; margin plus one small hedge for perps,
   derivatives and options; a market position for prediction; a vault deposit for curators and
   allocators; a mint or deposit for stable assets, RWAs and insurance; a bridge onto the chain
   for a chain's own app; a plain deposit for anything else. The capital is a tier of the
   protocol's own TVL — `$250` at `$5B` and above, `$150` at `$1B`, `$100` at `$100M`, `$50`
   below that — with an estimated network fee of `$8` or `$4`. The tier keeps the plan
   proportionate: a top-five protocol costs more gas and more slippage than a small one, and a
   plan that ignored the size of the protocol would be the same six lines for all 178 rows.
3. **A weekly qualifying action**, a deposit, borrow, swap or vote on the protocol's first
   chain, at about `$2` of gas and ten minutes a week. Snapshot-based eligibility usually wants
   activity spread over time, not one large transaction.
4. **A hold window** taken from the protocol's age: `60` days when it is younger than 180,
   `45` when it is younger than 365, `30` otherwise, and `30` when the age is unreported. A
   younger protocol needs a longer presence to be visible in two snapshots; a protocol with a
   long record already is.
5. **Claim only from the protocol's own site**, never from a link someone sent, and never pay
   to claim. That is the one place where a farm plan can lose a user real money.
6. **A log and an exit**: the wallet, the dates and every transaction, then unwind the position
   with the exit gas costed in. A position nobody unwinds is not a completed plan.

Each step is written as one sentence with its cost and its time, and `stepText()` keeps it
inside the 20 to 600 characters the gate allows. Nothing in the plan is specific to a protocol
that happened to rank well, so the same code writes a plan for rank 1 and for rank 178.

## 5. What this model does not do

- TVL is the only size signal in the snapshot. A protocol with deep deposits and no product is
  valued as if it had a product, because the snapshot cannot tell the two apart.
- There is no unlock, emission or treasury data, so the implied value says nothing about how
  much supply a future token would have to absorb.
- The model does not predict a launch, a date or an airdrop. It ranks the protocols that have
  not launched, and it says so on the page in those words.
- The coefficients are a stated judgement, published in `lib/model.ts` and repeated here, not a
  fitted result: the snapshot carries one week of price change, which is not enough to fit six
  parameters honestly. Anyone can change them and see the whole board move.
