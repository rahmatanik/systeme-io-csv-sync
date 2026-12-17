# systeme-io-csv-sync

[![CI](https://github.com/rahmatanik/systeme-io-csv-sync/actions/workflows/ci.yml/badge.svg)](https://github.com/rahmatanik/systeme-io-csv-sync/actions/workflows/ci.yml) ![TypeScript](https://img.shields.io/badge/TypeScript-strict-3178C6?logo=typescript&logoColor=white) ![Node](https://img.shields.io/badge/node-%3E%3D22.6-339933?logo=node.js&logoColor=white) ![Zero deps](https://img.shields.io/badge/dependencies-0-brightgreen) ![License](https://img.shields.io/badge/license-MIT-blue)

Import contacts from any CSV export (WooCommerce, GHL, Google Sheets, Mailchimp, Knack…) into
**Systeme.io** through its public API — with field mapping, tags and a safe dry-run.

- Maps CSV columns → Systeme.io contact **field slugs**
- Global tags plus per-row tags from a column (`webinar;ebook`), **auto-creates missing tags**
- Finds existing contacts by email; optional `--update` of their fields
- Skips invalid emails, continues on per-row errors, prints a summary
- Retries on `429 Too Many Requests` with backoff
- Robust RFC-4180 CSV parser (quoted commas, escaped quotes, BOM, CRLF)

## Usage

```bash
export SYSTEME_API_KEY=xxxxxxxx           # Systeme.io → Settings → Public API keys
npx systeme-io-csv-sync contacts.csv -c mapping.json --dry-run
npx systeme-io-csv-sync contacts.csv -c mapping.json --update
```

`mapping.json`:

```json
{
  "emailColumn": "Email",
  "fieldMap": { "First Name": "first_name", "Last Name": "surname", "Phone": "phone_number" },
  "tags": ["imported-2026"],
  "tagColumn": "Interests"
}
```

Field slugs are listed in Systeme.io under **Contacts → Fields**. See [`examples/`](examples/).

## Library

```ts
import { SystemeClient, syncContacts, parseCsv } from "systeme-io-csv-sync";
```

## Development

```bash
npm install
npm test        # node:test, runs the TypeScript sources directly
npm run build   # compiles to dist/ with .d.ts files
```

## License

MIT © Rahmat Ullah — not affiliated with Systeme.io.
