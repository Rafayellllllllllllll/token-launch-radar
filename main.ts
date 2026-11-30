// Token launch radar entrypoint. Node 22 standard library only.
// Reads the sealed snapshot, writes the ranked board, copies the offline
// dashboard and screenshots, and builds dossier.json with the kit library.

import { cpSync, existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { buildDossier } from "./vendor/makefun-board.ts";
import { assertBoard, buildBoard, type Snapshot } from "./lib/radar.ts";

const root = dirname(fileURLToPath(import.meta.url));

function flag(name: string, fallback: string): string {
  const i = process.argv.indexOf(name);
  if (i >= 0 && process.argv[i + 1]) return process.argv[i + 1];
  return fallback;
}

function isPlainFileName(name: string): boolean {
  return /^[A-Za-z0-9_][A-Za-z0-9._-]{0,127}$/.test(name);
}

const inputPath = flag("--input", "/input/snapshot.json");
const outDir = process.env.MAKEFUN_OUTPUT_DIR || "/output";

const snapshot = JSON.parse(readFileSync(inputPath, "utf8")) as Snapshot;
if (!snapshot || !Array.isArray(snapshot.protocols) || !Array.isArray(snapshot.watchlist)) {
  throw new Error("snapshot is missing protocols or watchlist: " + inputPath);
}

const result = buildBoard(snapshot);
assertBoard(result, snapshot);

mkdirSync(outDir, { recursive: true });

const board = {
  as_of: snapshot.as_of,
  source: snapshot.source,
  floor_usd: snapshot.floor_usd,
  model: result.model.explanation,
  rows: result.rows.map((r) => ({
    slug: r.slug,
    name: r.name,
    rank: r.rank,
    implied_value_usd: r.implied_value_usd,
    farm_steps: r.farm_steps,
    cohort: r.cohort,
    category: r.category,
    chains: r.chains,
    tvl_usd: r.tvl_usd,
    change_7d: r.change_7d,
    listed_at: r.listed_at,
    age_days: r.age_days,
    records_token: r.records_token,
    value_parts: r.value_parts,
  })),
};

writeFileSync(join(outDir, "board.json"), JSON.stringify(board, null, 2) + "\n");

const dashSrc = join(root, "dashboard");
const dashDst = join(outDir, "dashboard");
mkdirSync(dashDst, { recursive: true });
cpSync(dashSrc, dashDst, { recursive: true });

const page = {
  as_of: snapshot.as_of,
  source: snapshot.source,
  floor_usd: snapshot.floor_usd,
  model: result.model,
  rows: result.rows,
  excluded: result.excluded,
  comps: result.comps,
  coverage: {
    watchlist: snapshot.watchlist.length,
    watchlist_on_board: snapshot.watchlist.length - result.watchlist_missing.length,
    board_rows: result.rows.length,
    excluded: result.excluded.length,
    tokened_comps: result.comps.length,
  },
};

writeFileSync(join(dashDst, "zboard.js"), "window.BOARD = " + JSON.stringify(page) + ";\n");

const shotSrc = join(root, "screenshots");
const shotDst = join(outDir, "screenshots");
let shotCount = 0;
if (existsSync(shotSrc)) {
  mkdirSync(shotDst, { recursive: true });
  for (const name of readdirSync(shotSrc).sort()) {
    if (name.startsWith(".")) continue;
    if (!isPlainFileName(name)) continue;
    if (!/\.(png|jpe?g)$/i.test(name)) continue;
    cpSync(join(shotSrc, name), join(shotDst, name));
    shotCount += 1;
  }
}

if (shotCount >= 3) {
  const dossier = buildDossier(outDir, { text_max_bytes: 65536 });
  writeFileSync(join(outDir, "dossier.json"), dossier);
  console.log("wrote board, dashboard, screenshots, dossier (" + result.rows.length + " rows, " + shotCount + " shots)");
} else {
  console.log(
    "wrote board and dashboard (" +
      result.rows.length +
      " rows). dossier skipped until screenshots/ holds at least 3 PNG or JPEG files (found " +
      shotCount +
      ").",
  );
}
