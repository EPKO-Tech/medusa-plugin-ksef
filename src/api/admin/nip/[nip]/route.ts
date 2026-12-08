import type { AuthenticatedMedusaRequest, MedusaResponse } from "@medusajs/framework/http"
import { getNipOptions } from "../../../../lib/nip/options"
import { verifyNip } from "../../../../lib/nip/verify"

/** GET /admin/nip/:nip: the same check for admin users, without the rate limit. */
export async function GET(req: AuthenticatedMedusaRequest, res: MedusaResponse) {
  const nipOpts = getNipOptions(req.scope)
  if (nipOpts.disabled) {
    res.status(404).json({ type: "not_found", message: "NIP check is disabled" })
    return
  }
  const verification = await verifyNip(req.params.nip, nipOpts)
  res.json({ nip_verification: verification })
}
