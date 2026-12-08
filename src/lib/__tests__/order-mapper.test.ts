import { describe, expect, it } from "vitest"
import { validate } from "ksef-client-ts"
import { buildInvoiceXml, computeTotals } from "../fa3"
import { orderToDraft, shouldAutoIssue, toVatRate, type OrderLike } from "../order-mapper"
import { counterPeriod, formatInvoiceNumber, warsawDate } from "../numbering"
import type { KsefPluginOptions } from "../types"

const opts: KsefPluginOptions = {
  nip: "1234563218",
  seller: {
    name: "Sklep Testowy sp. z o.o.",
    address: { countryCode: "PL", line1: "ul. Prosta 1", line2: "00-001 Warszawa" },
  },
  place: "Warszawa",
}

const order: OrderLike = {
  id: "order_1",
  display_id: 1042,
  currency_code: "pln",
  email: "zakupy@example.com",
  metadata: { nip: { nip: "5260001246", company_name: "Kupujący S.A." } },
  billing_address: {
    first_name: "Anna",
    last_name: "Nowak",
    address_1: "ul. Długa 5",
    postal_code: "30-001",
    city: "Kraków",
    country_code: "pl",
  },
  items: [
    {
      title: "Pralka X100",
      variant_sku: "PX100",
      quantity: 1,
      unit_price: 1999,
      total: { numeric: 1899 },
      tax_lines: [{ rate: 23 }],
    },
    { title: "Kabel", quantity: 3, unit_price: "9.99", tax_lines: [{ rate: 23 }] },
  ],
  shipping_methods: [
    { name: "Kurier", amount: 19.99, total: 19.99, tax_lines: [{ rate: 23 }] },
    { name: "Odbiór osobisty", amount: 0 },
  ],
}

describe("orderToDraft", () => {
  it("maps items, discounts, shipping and the NIP from medusa-plugin-nip", async () => {
    const d = orderToDraft(order, opts, "FV/2026/12/0001", "2026-12-06")
    expect(d.buyer).toMatchObject({ nip: "5260001246", name: "Kupujący S.A." })
    expect(d.buyer.address).toEqual({ countryCode: "PL", line1: "ul. Długa 5", line2: "30-001 Kraków" })
    expect(d.lines.map((l) => [l.name, l.grossTotal])).toEqual([
      ["Pralka X100", 189_900],
      ["Kabel", 2_997],
      ["Kurier", 1_999],
    ])
    expect(computeTotals(d.lines).gross).toBe(194_896)
    expect(d.footer).toBe("Zamówienie nr 1042")
    expect((await validate(buildInvoiceXml(d))).valid).toBe(true)
  })

  it("uses the person's name when there is no NIP", () => {
    const d = orderToDraft({ ...order, metadata: null }, opts, "X", "2026-12-06")
    expect(d.buyer.nip).toBeUndefined()
    expect(d.buyer.name).toBe("Anna Nowak")
  })

  it("refuses other currencies", () => {
    expect(() => orderToDraft({ ...order, currency_code: "eur" }, opts, "X", "2026-12-06")).toThrow(/PLN/)
  })
})

describe("toVatRate", () => {
  it("maps supported rates and uses the fallback", () => {
    expect(toVatRate(8, "23")).toBe("8")
    expect(toVatRate(undefined, "5")).toBe("5")
    expect(() => toVatRate(7, "23")).toThrow(/Unsupported/)
  })
})

describe("shouldAutoIssue", () => {
  it("issues for B2B orders by default", () => {
    expect(shouldAutoIssue(order, opts)).toBe(true)
    expect(shouldAutoIssue({ ...order, metadata: {} }, opts)).toBe(false)
    expect(shouldAutoIssue({ ...order, metadata: {} }, { ...opts, autoIssue: "all" })).toBe(true)
    expect(shouldAutoIssue(order, { ...opts, autoIssue: "off" })).toBe(false)
  })
})

describe("numbering", () => {
  it("formats numbers and picks the counter period", () => {
    expect(formatInvoiceNumber("FV/{YYYY}/{MM}/{N}", "2026-12-06", 7)).toBe("FV/2026/12/0007")
    expect(formatInvoiceNumber("{N}/{YYYY}", "2026-12-06", 12, 2)).toBe("12/2026")
    expect(counterPeriod("FV/{YYYY}/{MM}/{N}", "2026-12-06")).toBe("2026-12")
    expect(counterPeriod("{N}/{YYYY}", "2026-12-06")).toBe("2026")
  })

  it("uses the Warsaw calendar day", () => {
    expect(warsawDate(new Date("2026-12-31T23:30:00Z"))).toBe("2027-01-01")
  })
})
