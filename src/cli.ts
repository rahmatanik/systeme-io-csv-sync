#!/usr/bin/env node
import { readFileSync } from "node:fs";
import { parseArgs } from "node:util";
import { parseCsv } from "./csv.ts";
import { SystemeClient } from "./systeme.ts";
import { syncContacts, type SyncConfig } from "./sync.ts";

const { values, positionals } = parseArgs({
  allowPositionals: true,
  options: {
    config: { type: "string", short: "c" },
    "dry-run": { type: "boolean", default: false },
    update: { type: "boolean", default: false },
  },
});

if (!positionals[0] || !values.config) {
  console.error("Usage: systeme-io-csv-sync contacts.csv -c mapping.json [--dry-run] [--update]\n  env: SYSTEME_API_KEY");
  process.exit(1);
}

const cfg: SyncConfig = { ...JSON.parse(readFileSync(values.config, "utf8")), dryRun: values["dry-run"], updateExisting: values.update };
const apiKey = process.env.SYSTEME_API_KEY ?? "";
if (!apiKey && !cfg.dryRun) {
  console.error("Set SYSTEME_API_KEY (Systeme.io → Settings → Public API keys)");
  process.exit(1);
}

const rows = parseCsv(readFileSync(positionals[0], "utf8"));
const report = await syncContacts(new SystemeClient({ apiKey }), rows, cfg, (m) => console.log(m));
console.log(`\ncreated=${report.created} updated=${report.updated} skipped=${report.skipped} failed=${report.failed.length}`);
process.exit(report.failed.length ? 1 : 0);
