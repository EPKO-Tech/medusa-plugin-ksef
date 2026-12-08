import type { AuthenticatedMedusaRequest, MedusaResponse } from "@medusajs/framework/http"
import { processInvoiceById } from "../../../../../../lib/issue"
import { publicInvoice } from "../../../serialize"

/** POST /admin/ksef/invoices/:id/check: send now or ask KSeF for the status. */
export async function POST(req: AuthenticatedMedusaRequest, res: MedusaResponse) {
  const invoice = await processInvoiceById(req.scope, req.params.id)
  res.json({ invoice: publicInvoice(invoice as unknown as Record<string, unknown>) })
}
