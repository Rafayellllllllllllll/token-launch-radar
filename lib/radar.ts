// Implied-value model and farm plans for the token launch radar.
// Values are derived only from the sealed snapshot's figures, never from a
// hardcoded list of protocol names. Implied value is what a token would be
// worth if the protocol's record stayed as it is; it is not a forecast of
// whether or when a token is issued.

export type Proto = {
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
  source: string;
  floor_usd: number;
  protocols: Proto[];
  watchlist: string[];
};

export type Cohort = "watchlist" | "early" | "unlisted";

export type ValueParts = {
  tvl_usd: number;
  category: string;
  family: string;
  multiple: number;
  multiple_source: string;
  comps_used: number;
  growth_factor: number;
  seasoning_factor: number;
  chain_factor: number;
  haircut: number;
  haircut_reason: string;
  raw_usd: number;
  implied_value_usd: number;
  implied_flat_usd: number;
};

export type BoardRow = {
  slug: string;
  name: string;
  rank: number;
  implied_value_usd: number;
  farm_steps: string[];
  cohort: Cohort;
  category: string | null;
  chains: string[];
  tvl_usd: number;
  change_7d: number | null;
  listed_at: string | null;
  age_days: number | null;
  records_token: false;
  value_parts: ValueParts;
};

export type ExcludedRow = {
  slug: string;
  name: string;
  category: string | null;
  tvl_usd: number;
  change_7d: number | null;
  reasons: string[];
};

export type CompRow = {
  slug: string;
  name: string;
  symbol: string | null;
  category: string | null;
  family: string;
  tvl_usd: number;
  mcap_usd: number;
  multiple: number;
  listed_at: string | null;
};

export type ModelCard = {
  as_of: string;
  source: string;
  floor_usd: number;
  global_multiple: number;
  family_multiples: Record<string, { multiple: number; comps: number }>;
  category_multiples: Record<string, { multiple: number; comps: number; family: string }>;
  explanation: string;
};

export type BoardResult = {
  rows: BoardRow[];
  excluded: ExcludedRow[];
  comps: CompRow[];
  model: ModelCard;
  watchlist_missing: string[];
};

const EXCLUDED_CATEGORIES = new Set([
  "Bridge",
  "Canonical Bridge",
  "Liquid Staking",
  "Liquid Restaking",
  "Restaked BTC",
  "CEX",
]);

const VERSION_MARK = /\s(V\d+(\.\d+)?|v\d+(\.\d+)?|\d+\.\d+)$/;
const WRAP_WORD = /\b(wrapped|staked|staking)\b/i;
const EXCHANGE_PREFIX = /^(Binance|Coinbase|Bybit|Kraken|Bitget|OKX|Bitfinex|Gemini)\b/;

const MAJOR_CHAINS = new Set([
  "Ethereum",
  "Solana",
  "Base",
  "Arbitrum",
  "Binance",
  "Avalanche",
  "Optimism",
  "Polygon",
  "Hyperliquid L1",
  "Bitcoin",
]);

const FAMILY_OF: Record<string, string> = {
  Dexs: "liquidity",
  "Liquidity Manager": "liquidity",
  Yield: "liquidity",
  "Yield Aggregator": "liquidity",
  Farm: "liquidity",
  "Leveraged Farming": "liquidity",
  Lending: "credit",
  "Uncollateralized Lending": "credit",
  CDP: "credit",
  "CDP Manager": "credit",
  "Collateral Markets": "credit",
  "Collateral Management": "credit",
  "Risk Curators": "allocate",
  "Onchain Capital Allocator": "allocate",
  Indexes: "allocate",
  RWA: "rwa",
  "Stablecoin Wrapper": "rwa",
  "Dual-Token Stablecoin": "rwa",
  "Algo-Stables": "rwa",
  "Stablecoin Issuer": "rwa",
  Derivatives: "trading",
  "Basis Trading": "trading",
  Options: "trading",
  "Options Vault": "trading",
  "Interest Rate Derivatives": "trading",
  "Prediction Market": "trading",
  Synthetics: "trading",
  Chain: "infra",
  Payments: "infra",
  "Cross Chain Bridge": "infra",
  "Crypto Card Issuer": "infra",
  "Staking Pool": "stake",
  Restaking: "stake",
  Insurance: "other",
  CeDeFi: "other",
  "Governance Incentives": "other",
  "Anchor BTC": "other",
  "Decentralized BTC": "other",
  "OTC Marketplace": "other",
};

const MULTIPLE_CAP = 5;
const MULTIPLE_FLOOR = 0.03;
const OUTLIER_RATIO = 20;

export const recordsNoToken = (p: Proto): boolean => p.gecko_id === null && p.symbol === null;

export function familyOf(category: string | null): string {
  if (!category) return "other";
  return FAMILY_OF[category] ?? "other";
}

export function wrapperReasons(p: Proto): string[] {
  const reasons: string[] = [];
  if (p.category && EXCLUDED_CATEGORIES.has(p.category)) reasons.push("category:" + p.category);
  if (p.name && VERSION_MARK.test(p.name)) reasons.push("versioned-name");
  if (p.name && WRAP_WORD.test(p.name)) reasons.push("wrapped-or-staked-name");
  if (p.name && EXCHANGE_PREFIX.test(p.name)) reasons.push("exchange-prefix");
  return reasons;
}

export function ageDays(listedAt: string | null, asOf: string): number | null {
  if (!listedAt) return null;
  const [ay, am, ad] = asOf.split("-").map((x) => Number(x));
  const [ly, lm, ld] = listedAt.split("-").map((x) => Number(x));
  if (!ay || !am || !ad || !ly || !lm || !ld) return null;
  const ms = Date.UTC(ay, am - 1, ad) - Date.UTC(ly, lm - 1, ld);
  return Math.max(0, Math.round(ms / 86400000));
}

function sortNums(values: number[]): number[] {
  return values.slice().sort((a, b) => a - b);
}

function median(values: number[]): number {
  const s = sortNums(values);
  if (s.length === 0) return 0;
  const mid = Math.floor(s.length / 2);
  return s.length % 2 ? s[mid] : (s[mid - 1] + s[mid]) / 2;
}

function robustMultiple(ratios: number[]): number | null {
  const clean = ratios.filter((r) => r > 0 && r <= OUTLIER_RATIO);
  if (clean.length === 0) return null;
  const s = sortNums(clean);
  const trim = s.length >= 8 ? Math.floor(s.length * 0.1) : 0;
  const core = trim ? s.slice(trim, s.length - trim) : s;
  const m = median(core);
  return Math.min(MULTIPLE_CAP, Math.max(MULTIPLE_FLOOR, m));
}

function growthFactor(change7d: number | null): number {
  if (change7d === null || !Number.isFinite(change7d)) return 1;
  const clamped = Math.max(-30, Math.min(50, change7d));
  return 1 + 0.006 * clamped;
}

function seasoningFactor(days: number | null): number {
  if (days === null) return 0.95;
  return 0.88 + 0.22 * (1 - Math.exp(-days / 400));
}

function chainFactor(chains: string[]): number {
  const major = chains.filter((c) => MAJOR_CHAINS.has(c)).length;
  const breadth = Math.min(Math.max(0, chains.length - 1), 6);
  return 1 + 0.03 * Math.min(major, 4) + 0.012 * breadth;
}

function dollars(n: number): string {
  const abs = Math.abs(n);
  if (abs >= 1e12) return "$" + (n / 1e12).toFixed(2) + "T";
  if (abs >= 1e9) return "$" + (n / 1e9).toFixed(2) + "B";
  if (abs >= 1e6) return "$" + (n / 1e6).toFixed(2) + "M";
  if (abs >= 1e3) return "$" + (n / 1e3).toFixed(1) + "K";
  return "$" + Math.round(n).toString();
}

function gasBand(chains: string[]): string {
  const set = new Set(chains);
  if (set.has("Ethereum") && chains.length === 1) return "$8–40 in L1 gas";
  if (set.has("Ethereum")) return "$8–40 on Ethereum plus $0.20–2 on any L2 leg";
  if (set.has("Solana") && !set.has("Ethereum")) return "$0.05–0.80 in Solana fees";
  if (["Base", "Optimism", "Arbitrum", "Polygon"].some((c) => set.has(c))) return "$0.20–3 in L2 gas";
  return "$1–15 in network fees";
}

function clipStep(text: string): string {
  const t = text.replace(/\s+/g, " ").trim();
  if (t.length < 20) throw new Error("farm step shorter than 20 characters: " + t);
  if (t.length <= 600) return t;
  const cut = t.slice(0, 600);
  const sp = cut.lastIndexOf(" ");
  return (sp > 20 ? cut.slice(0, sp) : cut).slice(0, 600);
}

function categoryAction(p: Proto, lead: string): string[] {
  const cat = p.category || "unclassified";
  const tvl = dollars(p.tvl_usd);
  const steps: string[] = [];
  switch (cat) {
    case "Risk Curators":
    case "Onchain Capital Allocator":
      steps.push(
        "Open the vaults this allocator publishes on " +
          lead +
          " and deposit a reserve asset they already accept, starting at $500–2,000 so the position is large enough to accrue points but small enough to unwind in one day.",
      );
      steps.push(
        "Record the vault address, curator name, and share balance after deposit; many allocator seasons credit the wallet that holds the receipt token, not the wallet that only approved the spend.",
      );
      break;
    case "RWA":
    case "Stablecoin Wrapper":
    case "Dual-Token Stablecoin":
      steps.push(
        "Complete any onboarding the " +
          cat +
          " product requires (often 1–5 business days of KYC) and subscribe with $1,000–5,000 of the accepted cash or stablecoin, matching the tenor already used to support this " +
          tvl +
          " book.",
      );
      steps.push(
        "Hold the receipt through the next official subscription window (typically 30–90 days) and keep the issuer's confirmation PDF or on-chain receipt; early redemptions often forfeit a distribution.",
      );
      break;
    case "Lending":
    case "Uncollateralized Lending":
    case "Collateral Markets":
      steps.push(
        "Supply a deep asset (usually a major stablecoin or ETH) on " +
          lead +
          " into this lending market, starting at $1,000–3,000, and leave a 20% free-collateral buffer if you later borrow against it.",
      );
      steps.push(
        "Do not loop past a 1.4x supply-to-borrow ratio on the first pass; a 7-day TVL swing like the one in this snapshot can liquidate a tight loop before any points vest.",
      );
      break;
    case "Dexs":
    case "Liquidity Manager":
      steps.push(
        "Route a first $250–500 swap through the protocol on " +
          lead +
          " to establish volume, then provide $1,000–4,000 of two-sided liquidity in its deepest pair, out of range by no more than 20% if the venue is concentrated.",
      );
      steps.push(
        "Rebalance or harvest at most twice a week so fee income is real but gas does not eat the position; keep LP receipts for a 4–8 week volume window.",
      );
      break;
    case "Yield":
    case "Yield Aggregator":
    case "Farm":
    case "Leveraged Farming":
      steps.push(
        "Deposit $500–2,500 into the flagged vault on " +
          lead +
          " and enable auto-compound only if the harvest cost is below 10% of a week's expected yield on this " +
          tvl +
          " book.",
      );
      steps.push(
        "Set a 6–10 week hold and a withdrawal rule: exit if the vault share price lags the underlying by more than 3% or if withdrawals queue longer than 7 days.",
      );
      break;
    case "Basis Trading":
    case "Derivatives":
    case "Options":
    case "Options Vault":
    case "Interest Rate Derivatives":
    case "Prediction Market":
    case "Synthetics":
      steps.push(
        "Open a hedged or market-making account on " +
          lead +
          " with $1,000–5,000 of margin, using the venue's official interface only, and size each contract so a 10% move cannot liquidate the wallet.",
      );
      steps.push(
        "Trade or provide inventory on at least 8 distinct days over a 6-week window; one-week volume spikes are easy to ignore when a later snapshot is drawn.",
      );
      break;
    case "CDP":
    case "CDP Manager":
      steps.push(
        "Deposit $1,500–4,000 of accepted collateral on " +
          lead +
          ", mint only enough of the protocol's unit to keep the collateral ratio at least 180%, and budget the stability fee in cash, not in the receipt.",
      );
      steps.push(
        "Check the ratio after any 7-day TVL drop and add collateral within 24 hours if it falls under 160%; under-collateralised mints are usually ineligible for a later drop.",
      );
      break;
    case "Chain":
    case "Payments":
    case "Crypto Card Issuer":
      steps.push(
        "Move a working balance of $200–1,000 onto " +
          lead +
          " and use the chain or payment rail for real transfers (at least 10 settled transactions over 30 days), not empty self-sends.",
      );
      steps.push(
        "If a validator, paymaster, or merchant programme is open, join with the smallest advertised bond and keep it bonded for 8–12 weeks; unbonding the week of a snapshot usually zeroes the credit.",
      );
      break;
    case "Staking Pool":
    case "Restaking":
      steps.push(
        "Delegate or restake $500–2,000 of the accepted asset in this pool on " +
          lead +
          " and leave it bonded through the advertised unbonding period plus 14 days.",
      );
      steps.push(
        "Avoid points markets that transfer the receipt away from your wallet unless the official rules say the buyer keeps the credit; keep the delegation tx hash.",
      );
      break;
    case "Insurance":
      steps.push(
        "Underwrite or buy a covered policy of $500–2,000 on " +
          lead +
          " and keep it in force for at least 60 days, paying the premium in the accepted asset rather than farming it with borrowed funds.",
      );
      break;
    case "CeDeFi":
      steps.push(
        "Deposit $1,000–3,000 through the on-chain door of this CeDeFi product on " +
          lead +
          " and hold for 8 weeks; withdraw to self-custody the moment a withdrawal queue appears or attestations slip a cycle.",
      );
      break;
    default:
      steps.push(
        "Use the protocol's primary live product on " +
          lead +
          " with a first ticket of $500–2,000, in a way that leaves an on-chain receipt tied to your wallet for at least 6 weeks.",
      );
      steps.push(
        "Prefer the action that contributes to this " +
          tvl +
          " TVL (deposit, inventory, or settled usage) over off-chain sign-ups that cannot be audited later.",
      );
  }
  return steps;
}

export function farmSteps(p: Proto, cohort: Cohort, parts: ValueParts, asOf: string): string[] {
  const n = p.chains.length;
  const lead = n ? p.chains[0] : "its primary chain";
  const named = n <= 3 ? p.chains.join(", ") : p.chains.slice(0, 3).join(", ") + ", and " + (n - 3) + " more";
  const gas = gasBand(p.chains);
  const tvl = dollars(p.tvl_usd);
  const chg =
    p.change_7d === null ? "an unreported 7-day TVL change" : p.change_7d >= 0 ? "a " + p.change_7d.toFixed(1) + "% 7-day TVL rise" : "a " + p.change_7d.toFixed(1) + "% 7-day TVL drop";
  const daysTracked = ageDays(p.listed_at, asOf);
  const ageText = daysTracked !== null
    ? "DefiLlama began tracking it on " + p.listed_at + ", " + daysTracked + " days before this snapshot"
    : "its listing date is unreported in this snapshot";

  const cohortText =
    cohort === "watchlist"
      ? "it sits on the house watchlist (TVL at or above the $50M floor, no token recorded, and not a wrapper or exchange product)"
      : cohort === "early"
        ? "it is a below-floor pre-token protocol the radar adds so the book is not only the $50M cut"
        : "it passes the visible no-token and non-wrapper tests but is not on the house watchlist, so treat a parent-protocol risk as live";

  const steps: string[] = [];
  steps.push(
    "Read this snapshot's record first: " +
      p.name +
      " (" +
      p.slug +
      ") still has an empty CoinGecko id and an empty ticker, so say it records no token, never that it has none. " +
      ageText +
      ", and " +
      cohortText +
      ".",
  );
  steps.push(
    "Open a position on " +
      lead +
      (n ? " (among " + n + " tracked chains: " + named + ")" : "") +
      ". Budget " +
      gas +
      " for approvals and a test transaction, then fund the wallet with the deposit plus a 10% cash buffer. This book currently shows " +
      tvl +
      " of TVL and " +
      chg +
      ".",
  );
  for (const s of categoryAction(p, lead)) steps.push(s);
  steps.push(
    "Hold through at least one full eligibility window of 6–12 weeks and do not withdraw in the 14 days before any announced snapshot; implied value here is " +
      dollars(parts.implied_value_usd) +
      " at a " +
      parts.multiple.toFixed(2) +
      "x " +
      parts.multiple_source +
      " multiple (" +
      dollars(parts.implied_flat_usd) +
      " if the 7-day TVL change is treated as flat), which is a valuation claim, not a promise that a token will issue.",
  );
  steps.push(
    "Cap the first ticket at the lesser of $1,000 or 1% of liquid net worth, and exit if TVL falls 30% from this snapshot's " +
      tvl +
      " or if a ticker or CoinGecko id appears on the official record. Keep tx hashes, share balances, and dates for 90 days after any launch.",
  );
  return steps.map(clipStep);
}

export function buildBoard(snapshot: Snapshot): BoardResult {
  const watch = new Set(snapshot.watchlist);
  const asOf = snapshot.as_of;
  const floor = snapshot.floor_usd;

  const comps: CompRow[] = [];
  const ratiosByCat = new Map<string, number[]>();
  const ratiosByFam = new Map<string, number[]>();
  const globalRatios: number[] = [];

  for (const p of snapshot.protocols) {
    if (p.mcap_usd && p.mcap_usd > 0 && p.tvl_usd > 0 && (p.gecko_id || p.symbol)) {
      const ratio = p.mcap_usd / p.tvl_usd;
      const fam = familyOf(p.category);
      const cat = p.category || "(none)";
      comps.push({
        slug: p.slug,
        name: p.name,
        symbol: p.symbol,
        category: p.category,
        family: fam,
        tvl_usd: p.tvl_usd,
        mcap_usd: p.mcap_usd,
        multiple: ratio,
        listed_at: p.listed_at,
      });
      if (ratio > 0 && ratio <= OUTLIER_RATIO) {
        globalRatios.push(ratio);
        const catList = ratiosByCat.get(cat) ?? [];
        catList.push(ratio);
        ratiosByCat.set(cat, catList);
        const famList = ratiosByFam.get(fam) ?? [];
        famList.push(ratio);
        ratiosByFam.set(fam, famList);
      }
    }
  }
  comps.sort((a, b) => (a.slug < b.slug ? -1 : 1));

  const globalMultiple = robustMultiple(globalRatios) ?? 0.2;
  const family_multiples: ModelCard["family_multiples"] = {};
  for (const [fam, rs] of [...ratiosByFam.entries()].sort((a, b) => (a[0] < b[0] ? -1 : 1))) {
    const m = robustMultiple(rs);
    if (m !== null) family_multiples[fam] = { multiple: m, comps: rs.length };
  }
  const category_multiples: ModelCard["category_multiples"] = {};
  for (const [cat, rs] of [...ratiosByCat.entries()].sort((a, b) => (a[0] < b[0] ? -1 : 1))) {
    const m = robustMultiple(rs);
    if (m !== null) {
      category_multiples[cat] = { multiple: m, comps: rs.length, family: familyOf(cat === "(none)" ? null : cat) };
    }
  }

  function pickMultiple(category: string | null): { multiple: number; source: string; comps_used: number; family: string } {
    const fam = familyOf(category);
    const cat = category || "(none)";
    const catHit = category_multiples[cat];
    if (catHit && catHit.comps >= 4) {
      return { multiple: catHit.multiple, source: "category median (" + cat + ")", comps_used: catHit.comps, family: fam };
    }
    const famHit = family_multiples[fam];
    if (famHit && famHit.comps >= 4) {
      return { multiple: famHit.multiple, source: "family median (" + fam + ")", comps_used: famHit.comps, family: fam };
    }
    if (catHit && catHit.comps >= 2) {
      const blended = 0.5 * catHit.multiple + 0.5 * globalMultiple;
      return { multiple: blended, source: "blend of thin category median (" + cat + ") and global median", comps_used: catHit.comps, family: fam };
    }
    if (famHit) {
      const blended = 0.5 * famHit.multiple + 0.5 * globalMultiple;
      return { multiple: blended, source: "blend of thin family median (" + fam + ") and global median", comps_used: famHit.comps, family: fam };
    }
    return { multiple: globalMultiple, source: "global robust median", comps_used: globalRatios.length, family: fam };
  }

  const excluded: ExcludedRow[] = [];
  const candidates: Proto[] = [];
  for (const p of snapshot.protocols) {
    if (!recordsNoToken(p)) continue;
    const reasons = wrapperReasons(p);
    if (reasons.length && !watch.has(p.slug)) {
      excluded.push({
        slug: p.slug,
        name: p.name,
        category: p.category,
        tvl_usd: p.tvl_usd,
        change_7d: p.change_7d,
        reasons,
      });
      continue;
    }
    candidates.push(p);
  }
  excluded.sort((a, b) => (a.slug < b.slug ? -1 : 1));

  const built: BoardRow[] = [];
  for (const p of candidates) {
    const cohort: Cohort = watch.has(p.slug) ? "watchlist" : p.tvl_usd >= floor ? "unlisted" : "early";
    const picked = pickMultiple(p.category);
    const days = ageDays(p.listed_at, asOf);
    const g = growthFactor(p.change_7d);
    const s = seasoningFactor(days);
    const c = chainFactor(p.chains);
    const haircut = cohort === "unlisted" ? 0.55 : 1;
    const haircut_reason =
      cohort === "unlisted"
        ? "45% haircut: passes visible filters but is absent from the house watchlist, so a hidden parent protocol is possible"
        : "no haircut";
    const raw = p.tvl_usd * picked.multiple * g * s * c * haircut;
    const rawFlat = p.tvl_usd * picked.multiple * 1 * s * c * haircut;
    const implied = Math.max(1, Math.min(100000000000000, Math.round(raw)));
    const impliedFlat = Math.max(1, Math.min(100000000000000, Math.round(rawFlat)));
    const parts: ValueParts = {
      tvl_usd: p.tvl_usd,
      category: p.category || "(none)",
      family: picked.family,
      multiple: picked.multiple,
      multiple_source: picked.source,
      comps_used: picked.comps_used,
      growth_factor: g,
      seasoning_factor: s,
      chain_factor: c,
      haircut,
      haircut_reason,
      raw_usd: raw,
      implied_value_usd: implied,
      implied_flat_usd: impliedFlat,
    };
    built.push({
      slug: p.slug,
      name: p.name,
      rank: 0,
      implied_value_usd: implied,
      farm_steps: farmSteps(p, cohort, parts, asOf),
      cohort,
      category: p.category,
      chains: p.chains.slice(),
      tvl_usd: p.tvl_usd,
      change_7d: p.change_7d,
      listed_at: p.listed_at,
      age_days: days,
      records_token: false,
      value_parts: parts,
    });
  }

  built.sort((a, b) => {
    if (b.implied_value_usd !== a.implied_value_usd) return b.implied_value_usd - a.implied_value_usd;
    if (b.tvl_usd !== a.tvl_usd) return b.tvl_usd - a.tvl_usd;
    return a.slug < b.slug ? -1 : a.slug > b.slug ? 1 : 0;
  });
  built.forEach((row, i) => {
    row.rank = i + 1;
  });

  const present = new Set(built.map((r) => r.slug));
  const watchlist_missing = snapshot.watchlist.filter((s) => !present.has(s));

  const model: ModelCard = {
    as_of: snapshot.as_of,
    source: snapshot.source,
    floor_usd: snapshot.floor_usd,
    global_multiple: globalMultiple,
    family_multiples,
    category_multiples,
    explanation:
      "Implied value = TVL × robust comparable multiple × 7-day growth factor × seasoning × chain breadth × any off-list haircut, rounded to a whole dollar. The multiple is the winsorised median of mcap/TVL for protocols in the same category that already record a token, falling back to a category family, then to the global median; ratios at or below 0 or above 20× are dropped, and the multiple is clamped to 0.03–5×. Growth scales 1 + 0.006 × the 7-day TVL percent, clipped to −30%…+50%. Seasoning rises with days since listed_at (0.88 for a new listing, approaching 1.10). Chain breadth adds a small premium for major venues and for more than one chain. Protocols that record a token, and no-token records that look like CEX, bridge, LST, wrapped or exchange-branded products, are kept off this ranked book. The figure is the entry's own claim of what a token would be worth if the record stayed as it is, not a forecast that a token will issue.",
  };

  return { rows: built, excluded, comps, model, watchlist_missing };
}

export function assertBoard(result: BoardResult, snapshot: Snapshot): void {
  const rows = result.rows;
  if (rows.length < 100 || rows.length > 4000) throw new Error("row count out of range: " + rows.length);
  if (result.watchlist_missing.length) throw new Error("watchlist missing: " + result.watchlist_missing.join(", "));
  const slugs = new Set<string>();
  const proto = new Set(snapshot.protocols.map((p) => p.slug));
  const values = new Set<number>();
  for (let i = 0; i < rows.length; i++) {
    const r = rows[i];
    if (r.rank !== i + 1) throw new Error("ranks are not 1..N in order");
    if (!r.slug || /\s/.test(r.slug) || r.slug.length > 128 || slugs.has(r.slug)) throw new Error("bad slug " + r.slug);
    slugs.add(r.slug);
    if (!proto.has(r.slug)) throw new Error("invented slug " + r.slug);
    if (!r.name) throw new Error("empty name " + r.slug);
    if (!Number.isInteger(r.implied_value_usd) || r.implied_value_usd < 1 || r.implied_value_usd > 100000000000000) {
      throw new Error("bad implied value " + r.slug);
    }
    values.add(r.implied_value_usd);
    if (i > 0 && r.implied_value_usd > rows[i - 1].implied_value_usd) throw new Error("value rises as rank ascends at " + r.slug);
    if (!Array.isArray(r.farm_steps) || r.farm_steps.length < 3 || r.farm_steps.length > 12) {
      throw new Error("farm_steps count " + r.slug);
    }
    for (const s of r.farm_steps) {
      const t = s.trim();
      if (t.length < 20 || t.length > 600) throw new Error("farm step length " + r.slug + " " + t.length);
    }
  }
  if (rows.length >= 2 && values.size === 1) throw new Error("all implied values are identical");
}
