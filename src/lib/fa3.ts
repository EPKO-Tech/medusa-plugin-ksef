import { buildFakturaXml, type FakturaInput, type XmlObject } from "ksef-client-ts"

/** VAT rates supported in v0.1 (domestic sales). */
export type VatRate = "23" | "8" | "5" | "0" | "zw"

export interface InvoiceAddress {
  /** ISO 3166-1 alpha-2, e.g. "PL". */
  countryCode: string
  /** Street and number, e.g. "ul. Prosta 1/2". */
  line1: string
  /** Postal code and city, e.g. "00-001 Warszawa". */
  line2?: string
}

export interface InvoiceParty {
  /** Polish NIP, 10 digits. Buyer without NIP (consumer) leaves it empty. */
  nip?: string
  name: string
  address?: InvoiceAddress
  email?: string
}

export interface InvoiceLine {
  name: string
  quantity: number
  /** Unit of measure, e.g. "szt.". */
  unit?: string
  /** Unit price INCLUDING VAT, in the smallest currency unit (grosze). */
  unitGross: number
  vatRate: VatRate
  /** Line value INCLUDING VAT after discounts, in grosze. Defaults to unitGross x quantity. */
  grossTotal?: number
  /** Product code / SKU (FA(3) "Indeks"). */
  sku?: string
}

export interface InvoiceDraft {
  /** Invoice number (P_2), unique per seller. */
  number: string
  /** Issue date YYYY-MM-DD (P_1). */
  issueDate: string
  /** Sale / delivery date YYYY-MM-DD (P_6), when it differs from the issue date. */
  saleDate?: string
  /** Place of issue (P_1M). */
  place?: string
  currency?: "PLN"
  seller: InvoiceParty & { nip: string; address: InvoiceAddress }
  buyer: InvoiceParty
  lines: InvoiceLine[]
  /** Legal basis for "zw" lines (P_19A), required when any line is "zw". */
  exemptionBasis?: string
  /** Free text shown in Stopka/Informacje. */
  footer?: string
  /** Timestamp for DataWytworzeniaFa; defaults to now. */
  createdAt?: Date
}

export interface RateTotals {
  net: number
  vat: number
  gross: number
}

export interface InvoiceTotals {
  byRate: Partial<Record<VatRate, RateTotals>>
  net: number
  vat: number
  gross: number
}

const RATE_FIELDS: Record<VatRate, { net: string; vat?: string; p12: string }> = {
  "23": { net: "P_13_1", vat: "P_14_1", p12: "23" },
  "8": { net: "P_13_2", vat: "P_14_2", p12: "8" },
  "5": { net: "P_13_3", vat: "P_14_3", p12: "5" },
  "0": { net: "P_13_6_1", p12: "0 KR" },
  zw: { net: "P_13_7", p12: "zw" },
}

const RATE_PERCENT: Record<VatRate, number> = { "23": 23, "8": 8, "5": 5, "0": 0, zw: 0 }

/** Formats grosze as "123.45". */
export function money(grosze: number): string {
  const sign = grosze < 0 ? "-" : ""
  const abs = Math.abs(Math.round(grosze))
  return `${sign}${Math.floor(abs / 100)}.${String(abs % 100).padStart(2, "0")}`
}

function quantity(q: number): string {
  return Number.isInteger(q) ? String(q) : q.toFixed(6).replace(/0+$/, "").replace(/\.$/, "")
}

export function lineGross(line: InvoiceLine): number {
  return line.grossTotal ?? Math.round(line.unitGross * line.quantity)
}

/**
 * Totals per VAT rate, computed from gross amounts (art. 106e ust. 7-8 VAT:
 * gross-price invoices compute the tax from the sum of gross values per rate).
 */
export function computeTotals(lines: InvoiceLine[]): InvoiceTotals {
  const byRate: Partial<Record<VatRate, RateTotals>> = {}
  for (const line of lines) {
    const gross = lineGross(line)
    const t = (byRate[line.vatRate] ??= { net: 0, vat: 0, gross: 0 })
    t.gross += gross
  }
  let net = 0
  let vat = 0
  let gross = 0
  for (const [rate, t] of Object.entries(byRate) as [VatRate, RateTotals][]) {
    const pct = RATE_PERCENT[rate]
    t.vat = Math.round((t.gross * pct) / (100 + pct))
    t.net = t.gross - t.vat
    net += t.net
    vat += t.vat
    gross += t.gross
  }
  return { byRate, net, vat, gross }
}

function address(a: InvoiceAddress): XmlObject {
  const out: XmlObject = { KodKraju: a.countryCode.toUpperCase(), AdresL1: a.line1 }
  if (a.line2) out.AdresL2 = a.line2
  return out
}

function digits(nip: string): string {
  return nip.replace(/\D/g, "")
}

/** Maps an invoice draft to the FA(3) structure used by ksef-client-ts. */
export function toFakturaInput(draft: InvoiceDraft): FakturaInput {
  if (!draft.lines.length) throw new Error("Invoice has no lines")
  const totals = computeTotals(draft.lines)
  const hasExempt = Boolean(totals.byRate.zw)
  if (hasExempt && !draft.exemptionBasis) {
    throw new Error("exemptionBasis is required when a line has the 'zw' rate")
  }

  const buyerId: XmlObject = draft.buyer.nip
    ? { NIP: digits(draft.buyer.nip), Nazwa: draft.buyer.name }
    : { BrakID: 1, Nazwa: draft.buyer.name }
  const podmiot2: XmlObject = { DaneIdentyfikacyjne: buyerId }
  if (draft.buyer.address) podmiot2.Adres = address(draft.buyer.address)
  if (draft.buyer.email) podmiot2.DaneKontaktowe = { Email: draft.buyer.email }
  podmiot2.JST = 2
  podmiot2.GV = 2

  const podmiot1: XmlObject = {
    DaneIdentyfikacyjne: { NIP: digits(draft.seller.nip), Nazwa: draft.seller.name },
    Adres: address(draft.seller.address),
  }
  if (draft.seller.email) podmiot1.DaneKontaktowe = { Email: draft.seller.email }

  const fa: XmlObject = { KodWaluty: draft.currency ?? "PLN", P_1: draft.issueDate }
  if (draft.place) fa.P_1M = draft.place
  fa.P_2 = draft.number
  if (draft.saleDate && draft.saleDate !== draft.issueDate) fa.P_6 = draft.saleDate
  for (const [rate, t] of Object.entries(totals.byRate) as [VatRate, RateTotals][]) {
    const f = RATE_FIELDS[rate]
    fa[f.net] = money(t.net)
    if (f.vat) fa[f.vat] = money(t.vat)
  }
  fa.P_15 = money(totals.gross)
  fa.Adnotacje = {
    P_16: 2,
    P_17: 2,
    P_18: 2,
    P_18A: 2,
    Zwolnienie: hasExempt ? { P_19: 1, P_19A: draft.exemptionBasis! } : { P_19N: 1 },
    NoweSrodkiTransportu: { P_22N: 1 },
    P_23: 2,
    PMarzy: { P_PMarzyN: 1 },
  }
  fa.RodzajFaktury = "VAT"
  fa.FaWiersz = draft.lines.map((line, i) => {
    const row: XmlObject = { NrWierszaFa: i + 1, P_7: line.name }
    if (line.sku) row.Indeks = line.sku
    row.P_8A = line.unit ?? "szt."
    row.P_8B = quantity(line.quantity)
    row.P_9B = money(line.unitGross)
    row.P_11A = money(lineGross(line))
    row.P_12 = RATE_FIELDS[line.vatRate].p12
    return row
  })

  const input: FakturaInput = {
    Naglowek: {
      KodFormularza: { "@_kodSystemowy": "FA (3)", "@_wersjaSchemy": "1-0E", "#text": "FA" },
      WariantFormularza: 3,
      DataWytworzeniaFa: (draft.createdAt ?? new Date()).toISOString().replace(/\.\d{3}Z$/, "Z"),
      SystemInfo: "medusa-plugin-ksef",
    },
    Podmiot1: podmiot1,
    Podmiot2: podmiot2,
    Fa: fa,
  }
  if (draft.footer) input.Stopka = { Informacje: { StopkaFaktury: draft.footer } }
  return input
}

/** Builds FA(3) XML for an invoice draft. */
export function buildInvoiceXml(draft: InvoiceDraft): string {
  return buildFakturaXml(toFakturaInput(draft), { schema: "FA3" })
}
