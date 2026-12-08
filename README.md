# medusa-plugin-ksef

> **Beta.** Version 0.x. It talks to the TEST environment of KSeF by default. Before switching to `PROD`, check a few invoices with your accountant. Invoices sent to KSeF PROD are legal documents and cannot be deleted, only corrected.

[KSeF](https://ksef.podatki.gov.pl) (Krajowy System e-Faktur) e-invoicing for [Medusa 2](https://medusajs.com) stores in Poland. Since 2026 Polish VAT payers issue B2B invoices through KSeF. This plugin turns a Medusa order into a structured FA(3) invoice, sends it to the KSeF API 2.0 and keeps the KSeF number with the order. No external invoicing service in between.

- **FA(3) from the order**: items, discounts, shipping, VAT 23/8/5/0% and exempt (`zw`), gross prices as Polish shops show them.
- **Buyer NIP checked at checkout**: checksum, VIES and the Ministry of Finance white list (VAT status, plus the register's request id as proof of the check). Saved on the order and used on the invoice. Without a NIP the invoice is issued to a consumer.
- **Checked before sending**: every invoice is validated locally against the FA(3) rules. The test suite also checks the XML against the official XSD from the Ministry of Finance.
- **Own numbering** (`FV/2026/12/0001`, configurable), with no gaps when an order has bad data: the XML is validated before a number is taken.
- **Retries without duplicates**: if KSeF is down, a job retries with backoff (1, 2, 4 ... minutes, up to 6 hours). Once KSeF returns a reference, the plugin only asks for the status and never sends the same invoice twice.
- **Admin widget** on the order page: status, KSeF number, rejection reason, "Wyślij do KSeF", "Sprawdź teraz", XML download.

Built on [`ksef-client-ts`](https://www.npmjs.com/package/ksef-client-ts) (MIT).

## Install

> **Coming soon to npm.** `medusa-plugin-ksef` is not published yet, so the command below will fail until the first release (`0.1.0`). Watch this repository (Releases only) to get notified. Want to try it before that? Clone the repository, run `npm ci && npm run build`, and add it to your store with `npm install /path/to/medusa-plugin-ksef`.

```bash
npm install medusa-plugin-ksef
npx medusa db:migrate
```

```ts
// medusa-config.ts
module.exports = defineConfig({
  // ...
  plugins: [
    {
      resolve: "medusa-plugin-ksef",
      options: {
        environment: "TEST",               // TEST (default), DEMO or PROD
        nip: process.env.KSEF_NIP,         // seller NIP
        token: process.env.KSEF_TOKEN,     // KSeF token generated in the KSeF app
        // or: certificate: { certPem, keyPem, keyPassword }
        seller: {
          name: "Sklep sp. z o.o.",
          address: { countryCode: "PL", line1: "ul. Prosta 1", line2: "00-001 Warszawa" },
          email: "faktury@example.com",    // optional
        },
        place: "Warszawa",                 // optional, place of issue
        numberFormat: "FV/{YYYY}/{MM}/{N}",// optional; {N} restarts monthly when {MM} is used, otherwise yearly
        numberPadding: 4,                  // optional
        autoIssue: "b2b",                  // "b2b" (orders with a NIP), "all" or "off"
        defaultVatRate: "23",              // optional, for items without a tax line
        maxAttempts: 8,                    // optional
        footer: "Dziękujemy za zakupy",    // optional; default "Zamówienie nr <display_id>"
        nipCheck: {                        // optional; false turns the NIP routes off
          vies: true,                      // query VIES
          whiteList: true,                 // query the MF white list
          cacheTtlSeconds: 21600,
          timeoutMs: 8000,
        },
      },
    },
  ],
})
```

Keep the token and the certificate in environment variables, never in the repository. Requires Medusa 2.10 or newer and Node 22.

## How it works

1. `order.placed`: if `autoIssue` matches, the plugin builds the invoice, validates it, takes the next number and sends it.
2. KSeF answers asynchronously. When it accepts the invoice, the KSeF number (`NIP-YYYYMMDD-...`) is saved. If it is still processing, the `ksef-retry` job (every 5 minutes) asks again.
3. If KSeF rejects the invoice (for example a wrong buyer NIP), the reason is shown in the admin. Fix the order data and click "Popraw i wyślij ponownie": the invoice is rebuilt with the same number.

The plugin never blocks checkout: a KSeF outage only delays the invoice.

## NIP check

The store sends the buyer's NIP to `POST /store/carts/:id/nip`; the result lands in `cart.metadata.nip`, Medusa copies it to the order, and the invoice uses it. A government API outage never blocks checkout: the result says which source failed.


### `GET /store/nip/:nip`

For the checkout form. Needs the publishable API key, like every `/store` route. Accepts `5260250274`, `526-025-02-74` or `PL5260250274`.

```json
{
  "nip_verification": {
    "nip": "5260250274",
    "checksum_valid": true,
    "vies": { "status": "ok", "data": { "valid": true, "name": "MINISTERSTWO FINANSÓW", "address": "ŚWIĘTOKRZYSKA 12, 00-916 WARSZAWA", "requested_at": "..." } },
    "white_list": { "status": "ok", "data": { "found": true, "name": "MINISTERSTWO FINANSÓW", "status_vat": "Czynny", "regon": "...", "krs": null, "address": "...", "account_numbers": ["..."], "request_id": "...", "requested_at": "..." } },
    "name": "MINISTERSTWO FINANSÓW",
    "active_vat_payer": true,
    "checked_at": "..."
  }
}
```

Each source is `{ "status": "ok", "data": ... }`, `{ "status": "error", "message": ... }` or `{ "status": "skipped" }`.

### `POST /store/carts/:id/nip`

Body: `{ "nip": "526-025-02-74", "company_name": "optional, as typed by the buyer" }`.

Verifies the number and saves a summary in `cart.metadata.nip`. Medusa copies cart metadata to the order, so the NIP, VAT status and the white list `requestId` end up on `order.metadata.nip`. An invalid checksum returns 400. Send `{ "nip": null }` to remove the NIP from the cart.

### `GET /admin/nip/:nip`

The same check for logged-in admin users.

### Admin

A widget in the order sidebar shows the buyer's NIP, company name, white list VAT status, VIES status and the time of the check.

### Rate limits and caching

The white list limits the number of queries per day per server IP. The plugin caches successful lookups in memory (`cacheTtlSeconds`) and limits the public store routes to 20 checks per 10 minutes per client IP. The cache and the limiter are per process; with several Medusa instances behind a load balancer, put a shared rate limit in front of `/store/nip`.

### Using the helpers directly

```ts
import { isValidNip, verifyNip } from "medusa-plugin-ksef/lib"

isValidNip("526-025-02-74") // true
const result = await verifyNip("5260250274", { vies: false })
```

## Admin API

| Route | What it does |
| --- | --- |
| `GET /admin/ksef/orders/:id` | The order's invoice (without XML) and the environment |
| `POST /admin/ksef/orders/:id` | Issue and send now; rebuild and resend a rejected invoice |
| `POST /admin/ksef/invoices/:id/check` | Send a pending invoice now or ask KSeF for the status |
| `GET /admin/ksef/invoices/:id/xml` | The FA(3) XML as sent |

## Library

The FA(3) builder works without Medusa:

```ts
import { buildInvoiceXml } from "medusa-plugin-ksef/lib"

const xml = buildInvoiceXml({
  number: "FV/2026/12/0001",
  issueDate: "2026-12-06",
  seller: { nip: "1234563218", name: "Sklep", address: { countryCode: "PL", line1: "ul. Prosta 1", line2: "00-001 Warszawa" } },
  buyer: { nip: "5260001246", name: "Firma S.A." },
  lines: [{ name: "Pralka", quantity: 1, unitGross: 199900, vatRate: "23" }], // amounts in grosze
})
```

## Not in 0.x yet

- Correction invoices (`KOR`), advance invoices, foreign currencies, OSS, margin schemes, split payment (MPP) and GTU codes.
- Downloading purchase invoices from KSeF.
- Offline mode (invoices issued during a KSeF outage with a QR code).
- A PDF view of the invoice for the buyer.

Issues and pull requests are welcome.

## Testing against KSeF TEST

KSeF TEST accepts a self-signed company seal for any NIP, so you can try the full flow without real credentials:

```bash
KSEF_LIVE=1 npx vitest run src/lib/__tests__/live-ksef-test.test.ts
```

## License

MIT, © 2026 [EPKO](https://epko.tech)

---

Built and maintained by **[EPKO](https://epko.tech/en)**. We build custom software, automations and AI assistants for companies, and stay with them after launch. We run our own products in production, so we know what happens to a system in its second and third year. Need KSeF or Medusa work done for your store? [Talk to us](https://epko.tech/en/contact).
