import { describe, expect, it } from "vitest"
import { validate } from "ksef-client-ts"
import { buildInvoiceXml, computeTotals, money, type InvoiceDraft } from "../fa3"
import { hasXmllint, validateAgainstXsd } from "./xsd-helper"

const seller = {
  nip: "1234563218",
  name: "Sklep Testowy sp. z o.o.",
  address: { countryCode: "PL", line1: "ul. Prosta 1", line2: "00-001 Warszawa" },
}

const draft: InvoiceDraft = {
  number: "FV/2026/12/0001",
  issueDate: "2026-12-01",
  saleDate: "2026-11-30",
  place: "Warszawa",
  seller,
  buyer: {
    nip: "526-000-12-46",
    name: "Kupujący S.A.",
    address: { countryCode: "PL", line1: "ul. Długa 5", line2: "30-001 Kraków" },
    email: "faktury@example.com",
  },
  lines: [
    { name: "Pralka X100", quantity: 1, unitGross: 199_900, vatRate: "23", sku: "PX100" },
    { name: "Książka", quantity: 2, unitGross: 4_990, vatRate: "5" },
    { name: "Dostawa", quantity: 1, unitGross: 1_999, vatRate: "23" },
  ],
  createdAt: new Date("2026-12-01T10:00:00Z"),
}

describe("money", () => {
  it("formats grosze", () => {
    expect(money(0)).toBe("0.00")
    expect(money(5)).toBe("0.05")
    expect(money(123456)).toBe("1234.56")
    expect(money(-150)).toBe("-1.50")
  })
})

describe("computeTotals", () => {
  it("computes VAT from gross per rate", () => {
    const t = computeTotals(draft.lines)
    expect(t.byRate["23"]).toEqual({ gross: 201_899, vat: 37_753, net: 164_146 })
    expect(t.byRate["5"]).toEqual({ gross: 9_980, vat: 475, net: 9_505 })
    expect(t.gross).toBe(211_879)
    expect(t.net + t.vat).toBe(t.gross)
  })
})

describe("buildInvoiceXml", () => {
  it("passes ksef-client-ts validation", async () => {
    const xml = buildInvoiceXml(draft)
    const result = await validate(xml)
    expect(result.errors).toEqual([])
    expect(result.valid).toBe(true)
    expect(xml).toContain("<P_2>FV/2026/12/0001</P_2>")
    expect(xml).toContain("<NIP>5260001246</NIP>")
    expect(xml).toContain("<P_15>2118.79</P_15>")
  })

  it.skipIf(!hasXmllint())("validates against the official FA(3) XSD", () => {
    expect(() => validateAgainstXsd(buildInvoiceXml(draft))).not.toThrow()
  })

  it.skipIf(!hasXmllint())("supports buyers without NIP and exempt lines", async () => {
    const xml = buildInvoiceXml({
      ...draft,
      buyer: { name: "Jan Kowalski" },
      lines: [{ name: "Szkolenie", quantity: 1, unitGross: 10_000, vatRate: "zw" }],
      exemptionBasis: "art. 43 ust. 1 pkt 29 lit. c ustawy o VAT",
    })
    expect(xml).toContain("<BrakID>1</BrakID>")
    expect(xml).toContain("<P_13_7>100.00</P_13_7>")
    expect(() => validateAgainstXsd(xml)).not.toThrow()
    expect((await validate(xml)).valid).toBe(true)
  })

  it("requires the exemption basis for zw lines", () => {
    expect(() =>
      buildInvoiceXml({ ...draft, lines: [{ name: "X", quantity: 1, unitGross: 100, vatRate: "zw" }] })
    ).toThrow(/exemptionBasis/)
  })
})
