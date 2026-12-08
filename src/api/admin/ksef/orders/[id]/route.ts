import type { AuthenticatedMedusaRequest, MedusaResponse } from "@medusajs/framework/http"
import { KSEF_MODULE } from "../../../../../modules/ksef"
import type KsefModuleService from "../../../../../modules/ksef/service"
import {
  InvoiceValidationError,
  createInvoiceForOrder,
  pluginOptions,
  processInvoiceById,
} from "../../../../../lib/issue"
import { environmentOf } from "../../../../../lib/options"
import { publicInvoice } from "../../serialize"

/** GET /admin/ksef/orders/:id: the order's invoice, if any. */
export async function GET(req: AuthenticatedMedusaRequest, res: MedusaResponse) {
  const service = req.scope.resolve<KsefModuleService>(KSEF_MODULE)
  const [invoice] = await service.listKsefInvoices({ order_id: req.params.id })
  res.json({
    invoice: publicInvoice(invoice as unknown as Record<string, unknown>),
    environment: environmentOf(pluginOptions(req.scope)),
  })
}

/**
 * POST /admin/ksef/orders/:id: issue the invoice and send it to KSeF now.
 * For a rejected invoice it rebuilds the XML from the current order data
 * (same number) and sends it again.
 */
export async function POST(req: AuthenticatedMedusaRequest, res: MedusaResponse) {
  try {
    const created = await createInvoiceForOrder(req.scope, req.params.id)
    const invoice =
      created.status === "accepted" ? created : await processInvoiceById(req.scope, created.id)
    res.json({ invoice: publicInvoice(invoice as unknown as Record<string, unknown>) })
  } catch (e) {
    if (e instanceof InvoiceValidationError) {
      res.status(400).json({ type: "invalid_data", message: e.message, errors: e.errors })
      return
    }
    res.status(400).json({ type: "invalid_data", message: e instanceof Error ? e.message : String(e) })
  }
}
