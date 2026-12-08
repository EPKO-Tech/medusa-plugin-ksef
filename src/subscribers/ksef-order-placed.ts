import type { SubscriberArgs, SubscriberConfig } from "@medusajs/framework"
import { ContainerRegistrationKeys } from "@medusajs/framework/utils"
import { createInvoiceForOrder, pluginOptions, processInvoiceById } from "../lib/issue"
import { shouldAutoIssue, type OrderLike } from "../lib/order-mapper"

/** Issues and sends the invoice after checkout, per the autoIssue option. */
export default async function ksefOrderPlaced({ event, container }: SubscriberArgs<{ id: string }>) {
  const logger = container.resolve(ContainerRegistrationKeys.LOGGER)
  const query = container.resolve(ContainerRegistrationKeys.QUERY)
  try {
    const opts = pluginOptions(container)
    const { data } = await query.graph({
      entity: "order",
      fields: ["id", "metadata"],
      filters: { id: event.data.id },
    })
    if (!data[0] || !shouldAutoIssue(data[0] as unknown as OrderLike, opts)) return
    const invoice = await createInvoiceForOrder(container, event.data.id)
    await processInvoiceById(container, invoice.id)
  } catch (e) {
    // The order must not fail because of KSeF; the admin can issue it by hand.
    logger.error(`[ksef] order ${event.data.id}: ${e instanceof Error ? e.message : String(e)}`)
  }
}

export const config: SubscriberConfig = { event: "order.placed" }
