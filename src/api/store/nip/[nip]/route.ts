import type { MedusaRequest, MedusaResponse } from "@medusajs/framework/http"
import { MedusaError } from "@medusajs/framework/utils"
import { getNipOptions } from "../../../../lib/nip/options"
import { allowRequest } from "../../../../lib/nip/rate-limit"
import { verifyNip } from "../../../../lib/nip/verify"

/**
 * GET /store/nip/:nip
 * Checks a Polish NIP (checksum, VIES, white list) for the checkout form.
 * Requires the publishable API key, like every /store route.
 */
export async function GET(req: MedusaRequest, res: MedusaResponse) {
  const nipOpts = getNipOptions(req.scope)
  if (nipOpts.disabled) {
    res.status(404).json({ type: "not_found", message: "NIP check is disabled" })
    return
  }
  if (!allowRequest(`store:${req.ip ?? "unknown"}`)) {
    throw new MedusaError(MedusaError.Types.NOT_ALLOWED, "Too many NIP checks, try again later")
  }
  const verification = await verifyNip(req.params.nip, nipOpts)
  res.json({ nip_verification: verification })
}
