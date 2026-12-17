import type { SystemeClient, Tag } from "./systeme.ts";

export interface SyncConfig {
  /** CSV column holding the email address. */
  emailColumn: string;
  /** CSV column -> Systeme.io field slug, e.g. { "First Name": "first_name" } */
  fieldMap: Record<string, string>;
  /** Tags added to every contact. */
  tags?: string[];
  /** CSV column with comma/semicolon separated tags. */
  tagColumn?: string;
  updateExisting?: boolean;
  dryRun?: boolean;
}

export interface SyncReport { created: number; updated: number; skipped: number; failed: { row: number; email: string; error: string }[] }

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export async function syncContacts(client: SystemeClient, rows: Record<string, string>[], cfg: SyncConfig, log: (m: string) => void = () => {}): Promise<SyncReport> {
  const report: SyncReport = { created: 0, updated: 0, skipped: 0, failed: [] };
  const tagCache = new Map<string, Tag>();
  if (!cfg.dryRun) for (const t of await client.listTags()) tagCache.set(t.name.toLowerCase(), t);

  async function tagId(name: string): Promise<number> {
    const key = name.toLowerCase();
    let tag = tagCache.get(key);
    if (!tag) {
      tag = await client.createTag(name);
      tagCache.set(key, tag);
      log(`  + created tag "${name}"`);
    }
    return tag.id;
  }

  for (let i = 0; i < rows.length; i++) {
    const row = rows[i];
    const email = (row[cfg.emailColumn] ?? "").trim().toLowerCase();
    if (!EMAIL.test(email)) {
      report.skipped++;
      log(`row ${i + 2}: skipped (invalid email "${email}")`);
      continue;
    }
    const fields = Object.entries(cfg.fieldMap)
      .map(([col, slug]) => ({ slug, value: (row[col] ?? "").trim() }))
      .filter((f) => f.value !== "");
    const tags = [...(cfg.tags ?? []), ...(cfg.tagColumn ? (row[cfg.tagColumn] ?? "").split(/[;,]/) : [])]
      .map((t) => t.trim()).filter(Boolean);

    if (cfg.dryRun) {
      log(`row ${i + 2}: would sync ${email} fields=${fields.map((f) => f.slug).join("|")} tags=${tags.join("|")}`);
      report.created++;
      continue;
    }
    try {
      let contact = await client.findContactByEmail(email);
      if (contact) {
        if (cfg.updateExisting && fields.length) await client.updateContact(contact.id, fields);
        report.updated++;
      } else {
        contact = await client.createContact(email, fields);
        report.created++;
      }
      const existing = new Set((contact.tags ?? []).map((t) => t.name.toLowerCase()));
      for (const t of tags) if (!existing.has(t.toLowerCase())) await client.assignTag(contact.id, await tagId(t));
      log(`row ${i + 2}: ok ${email}`);
    } catch (e) {
      report.failed.push({ row: i + 2, email, error: (e as Error).message });
      log(`row ${i + 2}: FAILED ${email} — ${(e as Error).message}`);
    }
  }
  return report;
}
