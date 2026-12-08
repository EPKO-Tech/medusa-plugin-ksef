import type { AuthenticatedMedusaRequest, MedusaResponse } from "@medusajs/framework/http"
import { KSEF_MODULE } from "../../../../../../modules/ksef"
import type KsefModuleService from "../../../../../../modules/ksef/service"

/** GET /admin/ksef/invoices/:id/xml: the FA(3) XML as sent to KSeF. */
export async function GET(req: AuthenticatedMedusaRequest, res: MedusaResponse) {
  const service = req.scope.resolve<KsefModuleService>(KSEF_MODULE)
  const inv = await service.retrieveKsefInvoice(req.params.id)
  const file = `${inv.number.replace(/[^\w.-]+/g, "_")}.xml`
  res.setHeader("Content-Type", "application/xml; charset=utf-8")
  res.setHeader("Content-Disposition", `attachment; filename="${file}"`)
  res.send(inv.xml)
}
