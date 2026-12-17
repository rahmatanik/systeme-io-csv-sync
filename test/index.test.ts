import { test } from "node:test";
import assert from "node:assert/strict";
import { parseCsv, SystemeClient, syncContacts } from "../src/index.ts";
import type { FetchLike } from "../src/systeme.ts";

test("csv parser handles quotes, commas and CRLF", () => {
  const rows = parseCsv('﻿Email,Name\r\n"a@b.com","Smith, ""JJ"""\r\nc@d.com,Ann\r\n\r\n');
  assert.deepEqual(rows, [{ Email: "a@b.com", Name: 'Smith, "JJ"' }, { Email: "c@d.com", Name: "Ann" }]);
});

function fakeApi() {
  const tags = [{ id: 1, name: "existing" }];
  const contacts: { id: number; email: string; tags: { id: number; name: string }[] }[] = [{ id: 10, email: "old@x.com", tags: [] }];
  const log: string[] = [];
  const fn: FetchLike = async (url, init) => {
    const u = new URL(url);
    const body = init.body ? JSON.parse(init.body) : undefined;
    log.push(`${init.method} ${u.pathname}`);
    let out: unknown = {};
    if (u.pathname === "/api/tags" && init.method === "GET") out = { items: tags, hasMore: false };
    else if (u.pathname === "/api/tags") { const t = { id: tags.length + 1, name: body.name }; tags.push(t); out = t; }
    else if (u.pathname === "/api/contacts" && init.method === "GET") out = { items: contacts.filter((c) => c.email === u.searchParams.get("email")) };
    else if (u.pathname === "/api/contacts") { const c = { id: 100 + contacts.length, email: body.email, tags: [] }; contacts.push(c); out = c; }
    return { status: 200, headers: { get: () => null }, text: async () => JSON.stringify(out) };
  };
  return { fn, log, tags };
}

test("sync creates contacts, reuses and creates tags, skips invalid emails", async () => {
  const api = fakeApi();
  const client = new SystemeClient({ apiKey: "k", fetch: api.fn });
  const rows = [
    { Email: "New@X.com", First: "Ann", Tags: "existing; vip" },
    { Email: "old@x.com", First: "", Tags: "" },
    { Email: "nope", First: "x", Tags: "" },
  ];
  const r = await syncContacts(client, rows, { emailColumn: "Email", fieldMap: { First: "first_name" }, tagColumn: "Tags" });
  assert.deepEqual({ c: r.created, u: r.updated, s: r.skipped, f: r.failed.length }, { c: 1, u: 1, s: 1, f: 0 });
  assert.deepEqual(api.tags.map((t) => t.name), ["existing", "vip"]);
  assert.equal(api.log.filter((l) => l === "POST /api/contacts/101/tags").length, 2);
});

test("dry run makes no API calls", async () => {
  const api = fakeApi();
  const r = await syncContacts(new SystemeClient({ apiKey: "k", fetch: api.fn }), [{ Email: "a@b.co" }], { emailColumn: "Email", fieldMap: {}, dryRun: true });
  assert.equal(r.created, 1);
  assert.equal(api.log.length, 0);
});
