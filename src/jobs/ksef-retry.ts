import type { MedusaContainer } from "@medusajs/framework/types"
import { ContainerRegistrationKeys } from "@medusajs/framework/utils"
import { KSEF_MODULE } from "../modules/ksef"
import type KsefModuleService from "../modules/ksef/service"
import { processInvoiceById } from "../lib/issue"

/** Every 5 minutes: send pending invoices again and check the ones KSeF is processing. */
export default async function ksefRetry(container: MedusaContainer) {
  const logger = container.resolve(ContainerRegistrationKeys.LOGGER)
  const service = container.resolve<KsefModuleService>(KSEF_MODULE)
  const due = await service.listKsefInvoices(
    { status: ["pending", "sent", "error"], next_attempt_at: { $lte: new Date() } },
    { take: 20, order: { next_attempt_at: "ASC" } }
  )
  for (const inv of due) {
    try {
      const after = await processInvoiceById(container, inv.id)
      logger.info(`[ksef] ${after.number}: ${after.status}${after.ksef_number ? ` ${after.ksef_number}` : ""}`)
    } catch (e) {
      logger.error(`[ksef] ${inv.number}: ${e instanceof Error ? e.message : String(e)}`)
    }
  }
}

export const config = { name: "ksef-retry", schedule: "*/5 * * * *" }
