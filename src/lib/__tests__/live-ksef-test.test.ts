/**
 * Sends a real invoice to the KSeF TEST environment (no legal effect).
 * Runs only with KSEF_LIVE=1, because *.ksef.mf.gov.pl must be reachable.
 * KSeF TEST accepts a self-signed company seal for any NIP.
 */
import { describe, expect, it } from "vitest"
import { CertificateService } from "ksef-client-ts"
import { buildInvoiceXml, type InvoiceDraft } from "../fa3"
import { createKsefGateway } from "../ksef"
import { processInvoice, type InvoicePatch } from "../process"
import { warsawDate } from "../numbering"

function randomNip(): string {
  const w = [6, 5, 7, 2, 3, 4, 5, 6, 7]
  for (;;) {
    const d = [1 + Math.floor(Math.random() * 9), ...Array.from({ length: 8 }, () => Math.floor(Math.random() * 10))]
    const c = d.reduce((s, x, i) => s + x * w[i], 0) % 11
    if (c < 10) return [...d, c].join("")
  }
}

describe.skipIf(!process.env.KSEF_LIVE)("KSeF TEST (live)", () => {
  it("sends an FA(3) invoice and gets a KSeF number", async () => {
    const nip = randomNip()
    const seal = await CertificateService.generateCompanySeal(
      "Sklep Testowy medusa-plugin-ksef",
      `VATPL-${nip}`,
      "medusa-plugin-ksef CI"
    )
    const opts = {
      environment: "TEST" as const,
      nip,
      certificate: { certPem: seal.certificatePem, keyPem: seal.privateKeyPem },
      seller: { name: "Sklep Testowy", address: { countryCode: "PL", line1: "ul. Prosta 1", line2: "00-001 Warszawa" } },
    }
    const draft: InvoiceDraft = {
      number: `CI/${Date.now()}`,
      issueDate: warsawDate(),
      seller: { nip, ...opts.seller },
      buyer: { nip: randomNip(), name: "Kupujący Testowy", address: { countryCode: "PL", line1: "ul. Długa 5", line2: "30-001 Kraków" } },
      lines: [{ name: "Produkt testowy", quantity: 2, unitGross: 12_300, vatRate: "23" }],
    }
    const saved: InvoicePatch[] = []
    let patch = await processInvoice(
      { id: "live", status: "pending", xml: buildInvoiceXml(draft), attempts: 0, session_reference: null, invoice_reference: null },
      createKsefGateway(opts),
      async (p) => void saved.push(p)
    )
    // KSeF may still be processing: check again like the retry job would.
    for (let i = 0; i < 10 && patch.status === "sent"; i++) {
      await new Promise((r) => setTimeout(r, 5000))
      const refs = saved.find((p) => p.invoice_reference)!
      patch = await processInvoice(
        { id: "live", status: "sent", xml: "", attempts: i + 1, session_reference: refs.session_reference!, invoice_reference: refs.invoice_reference! },
        createKsefGateway(opts),
        async () => undefined
      )
    }
    console.log("KSeF result:", JSON.stringify(patch))
    expect(patch.error ?? null).toBeNull()
    expect(patch.status).toBe("accepted")
    expect(patch.ksef_number).toMatch(new RegExp(`^${nip}-`))
  }, 240_000)
})
