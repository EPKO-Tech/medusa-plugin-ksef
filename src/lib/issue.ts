import type { MedusaContainer } from "@medusajs/framework/types"
import { ContainerRegistrationKeys } from "@medusajs/framework/utils"
import { validate } from "ksef-client-ts"
import type KsefModuleService from "../modules/ksef/service"
import { KSEF_MODULE } from "../modules/ksef"
import { buildInvoiceXml, computeTotals } from "./fa3"
import { createKsefGateway, type KsefGateway } from "./ksef"
import { counterPeriod, formatInvoiceNumber, warsawDate } from "./numbering"
import { environmentOf, getPluginOptions } from "./options"
import { orderToDraft, type OrderLike } from "./order-mapper"
import { processInvoice, type InvoiceRecord } from "./process"
import type { KsefPluginOptions } from "./types"

export const ORDER_FIELDS = [
  "id",
  "display_id",
  "currency_code",
  "email",
  "metadata",
  "billing_address.*",
  "shipping_address.*",
  "items.title",
  "items.variant_sku",
  "items.quantity",
  "items.unit_price",
  "items.total",
  "items.tax_lines.rate",
  "shipping_methods.name",
  "shipping_methods.amount",
  "shipping_methods.total",
  "shipping_methods.tax_lines.rate",
]

export class InvoiceValidationError extends Error {
  constructor(public readonly errors: string[]) {
    super(`Invoice failed FA(3) validation: ${errors.join("; ")}`)
  }
}

export function pluginOptions(container: MedusaContainer): KsefPluginOptions {
  return getPluginOptions(container.resolve(ContainerRegistrationKeys.CONFIG_MODULE))
}

async function loadOrder(container: MedusaContainer, orderId: string): Promise<OrderLike> {
  const query = container.resolve(ContainerRegistrationKeys.QUERY)
  const { data } = await query.graph({
    entity: "order",
    fields: ORDER_FIELDS,
    filters: { id: orderId },
  })
  if (!data[0]) throw new Error(`Order ${orderId} not found`)
  return data[0] as unknown as OrderLike
}

async function buildChecked(order: OrderLike, opts: KsefPluginOptions, number: string, date: string) {
  const draft = orderToDraft(order, opts, number, date)
  const xml = buildInvoiceXml(draft)
  const result = await validate(xml)
  if (!result.valid) {
    throw new InvoiceValidationError(result.errors.map((e) => `${e.path ?? ""} ${e.message}`.trim()))
  }
  return { xml, gross: computeTotals(draft.lines).gross }
}

/**
 * Creates the invoice for an order (or rebuilds a rejected one with the same
 * number). Validates the XML before a number is taken, so a broken order does
 * not leave a gap in the numbering.
 */
export async function createInvoiceForOrder(container: MedusaContainer, orderId: string) {
  const opts = pluginOptions(container)
  const service = container.resolve<KsefModuleService>(KSEF_MODULE)
  const env = environmentOf(opts)
  const order = await loadOrder(container, orderId)
  const [existing] = await service.listKsefInvoices({ order_id: orderId })

  if (existing && existing.status !== "rejected") return existing

  const issueDate = existing?.issue_date ?? warsawDate()
  // Dry run with a placeholder number: fail before consuming a real one.
  await buildChecked(order, opts, "TEST/0000", issueDate)

  if (existing) {
    const { xml, gross } = await buildChecked(order, opts, existing.number, issueDate)
    return service.updateKsefInvoices({
      id: existing.id,
      xml,
      gross_total: gross,
      status: "pending",
      attempts: 0,
      error: null,
      session_reference: null,
      invoice_reference: null,
      next_attempt_at: new Date(),
    })
  }

  const format = opts.numberFormat ?? "FV/{YYYY}/{MM}/{N}"
  const seq = await service.nextInvoiceSequence(`${env}:${counterPeriod(format, issueDate)}`)
  const number = formatInvoiceNumber(format, issueDate, seq, opts.numberPadding ?? 4)
  const { xml, gross } = await buildChecked(order, opts, number, issueDate)
  return service.createKsefInvoices({
    order_id: orderId,
    number,
    issue_date: issueDate,
    environment: env,
    status: "pending",
    xml,
    gross_total: gross,
    next_attempt_at: new Date(),
  })
}

/** Sends (or checks) one invoice and saves the outcome. */
export async function processInvoiceById(
  container: MedusaContainer,
  invoiceId: string,
  gateway?: KsefGateway
) {
  const opts = pluginOptions(container)
  const service = container.resolve<KsefModuleService>(KSEF_MODULE)
  const inv = await service.retrieveKsefInvoice(invoiceId)
  await processInvoice(
    inv as unknown as InvoiceRecord,
    gateway ?? createKsefGateway(opts),
    async (patch) => {
      await service.updateKsefInvoices({ id: invoiceId, ...patch })
    },
    { maxAttempts: opts.maxAttempts ?? 8 }
  )
  return service.retrieveKsefInvoice(invoiceId)
}
