import type { InvoiceDraft, InvoiceLine, VatRate } from "./fa3"
import type { KsefPluginOptions } from "./types"

/** Amounts in Medusa 2 come as numbers or BigNumber-like objects. */
type Amount = number | string | { numeric?: number; value?: string } | null | undefined

export interface OrderAddressLike {
  first_name?: string | null
  last_name?: string | null
  company?: string | null
  address_1?: string | null
  address_2?: string | null
  postal_code?: string | null
  city?: string | null
  country_code?: string | null
}

export interface OrderLike {
  id: string
  display_id?: number | null
  currency_code: string
  email?: string | null
  metadata?: Record<string, unknown> | null
  billing_address?: OrderAddressLike | null
  shipping_address?: OrderAddressLike | null
  items?: Array<{
    title: string
    variant_sku?: string | null
    quantity: Amount
    unit_price: Amount
    total?: Amount
    tax_lines?: Array<{ rate: Amount }> | null
  }> | null
  shipping_methods?: Array<{
    name: string
    amount: Amount
    total?: Amount
    tax_lines?: Array<{ rate: Amount }> | null
  }> | null
}

export function toNumber(a: Amount): number {
  if (a == null) return 0
  if (typeof a === "number") return a
  if (typeof a === "string") return Number(a)
  if (typeof a.numeric === "number") return a.numeric
  return Number(a.value ?? 0)
}

/** Major units (12.34) to grosze (1234). */
function grosze(a: Amount): number {
  return Math.round(toNumber(a) * 100)
}

export function toVatRate(rate: Amount, fallback: VatRate): VatRate {
  if (rate == null) return fallback
  const r = toNumber(rate)
  if (r === 23 || r === 8 || r === 5 || r === 0) return String(r) as VatRate
  throw new Error(`Unsupported VAT rate ${r}% (supported: 23, 8, 5, 0)`)
}

/** NIP data saved by medusa-plugin-nip on order.metadata.nip. */
export function buyerNipOf(order: OrderLike): { nip: string; company: string | null } | null {
  const raw = order.metadata?.nip as { nip?: string; company_name?: string | null } | string | undefined
  if (!raw) return null
  if (typeof raw === "string") return { nip: raw, company: null }
  return raw.nip ? { nip: raw.nip, company: raw.company_name ?? null } : null
}

function addressLines(a: OrderAddressLike) {
  const line1 = [a.address_1, a.address_2].filter(Boolean).join(" ").trim()
  const line2 = [a.postal_code, a.city].filter(Boolean).join(" ").trim()
  return {
    countryCode: (a.country_code ?? "pl").toUpperCase(),
    line1: line1 || "-",
    ...(line2 ? { line2 } : {}),
  }
}

/**
 * Builds an invoice draft from a Medusa order. Prices in Polish shops are
 * tax-inclusive, so lines use gross values (P_9B / P_11A).
 */
export function orderToDraft(
  order: OrderLike,
  opts: KsefPluginOptions,
  number: string,
  issueDate: string
): InvoiceDraft {
  if (order.currency_code.toLowerCase() !== "pln") {
    throw new Error(`Only PLN orders are supported in v0.1 (order is ${order.currency_code})`)
  }
  const fallback = opts.defaultVatRate ?? "23"
  const lines: InvoiceLine[] = []
  for (const item of order.items ?? []) {
    const quantity = toNumber(item.quantity)
    const gross = item.total != null ? grosze(item.total) : grosze(item.unit_price) * quantity
    lines.push({
      name: item.title,
      quantity,
      unitGross: quantity ? Math.round(gross / quantity) : 0,
      grossTotal: gross,
      vatRate: toVatRate(item.tax_lines?.[0]?.rate, fallback),
      ...(item.variant_sku ? { sku: item.variant_sku } : {}),
    })
  }
  for (const sm of order.shipping_methods ?? []) {
    const gross = sm.total != null ? grosze(sm.total) : grosze(sm.amount)
    if (gross === 0) continue
    lines.push({
      name: sm.name,
      quantity: 1,
      unit: "usł.",
      unitGross: gross,
      grossTotal: gross,
      vatRate: toVatRate(sm.tax_lines?.[0]?.rate, fallback),
    })
  }

  const nip = buyerNipOf(order)
  const addr = order.billing_address ?? order.shipping_address ?? null
  const person = addr ? [addr.first_name, addr.last_name].filter(Boolean).join(" ") : ""
  const name = nip?.company || addr?.company || person || order.email || "Klient"

  return {
    number,
    issueDate,
    place: opts.place,
    seller: { nip: opts.nip, ...opts.seller },
    buyer: {
      ...(nip ? { nip: nip.nip } : {}),
      name,
      ...(addr ? { address: addressLines(addr) } : {}),
      ...(order.email ? { email: order.email } : {}),
    },
    lines,
    footer: opts.footer ?? (order.display_id ? `Zamówienie nr ${order.display_id}` : undefined),
  }
}

/** Whether an order gets an invoice automatically, per the autoIssue option. */
export function shouldAutoIssue(order: OrderLike, opts: KsefPluginOptions): boolean {
  const mode = opts.autoIssue ?? "b2b"
  if (mode === "off") return false
  if (mode === "all") return true
  return buyerNipOf(order) !== null
}
