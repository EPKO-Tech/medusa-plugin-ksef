import type { MedusaRequest, MedusaResponse } from "@medusajs/framework/http"
import { ContainerRegistrationKeys, MedusaError } from "@medusajs/framework/utils"
import { updateCartWorkflow } from "@medusajs/medusa/core-flows"
import { getNipOptions } from "../../../../../lib/nip/options"
import { allowRequest } from "../../../../../lib/nip/rate-limit"
import { toCartMetadata } from "../../../../../lib/nip/metadata"
import { verifyNip } from "../../../../../lib/nip/verify"

type Body = { nip?: string | null; company_name?: string | null }

/**
 * POST /store/carts/:id/nip  { nip, company_name? }
 * Verifies the NIP and stores the result in cart.metadata.nip, which Medusa
 * copies to the order on checkout. Send { nip: null } to remove it.
 * An invalid checksum is rejected; an unreachable register is not, because a
 * government API outage should not block a sale (the result records it).
 */
export async function POST(req: MedusaRequest<Body>, res: MedusaResponse) {
  const nipOpts = getNipOptions(req.scope)
  if (nipOpts.disabled) {
    res.status(404).json({ type: "not_found", message: "NIP check is disabled" })
    return
  }
  const query = req.scope.resolve(ContainerRegistrationKeys.QUERY)
  const { data } = await query.graph({
    entity: "cart",
    fields: ["id", "metadata", "completed_at"],
    filters: { id: req.params.id },
  })
  const cart = data[0]
  if (!cart) {
    throw new MedusaError(MedusaError.Types.NOT_FOUND, `Cart ${req.params.id} not found`)
  }
  if (cart.completed_at) {
    throw new MedusaError(MedusaError.Types.NOT_ALLOWED, "Cart is already completed")
  }

  const metadata: Record<string, unknown> = { ...(cart.metadata ?? {}) }
  const nipInput = req.body?.nip

  if (nipInput === null || nipInput === "") {
    delete metadata.nip
  } else {
    if (typeof nipInput !== "string") {
      throw new MedusaError(MedusaError.Types.INVALID_DATA, "nip must be a string")
    }
    if (!allowRequest(`cart:${req.ip ?? "unknown"}`)) {
      throw new MedusaError(MedusaError.Types.NOT_ALLOWED, "Too many NIP checks, try again later")
    }
    const verification = await verifyNip(nipInput, nipOpts)
    if (!verification.checksum_valid) {
      throw new MedusaError(MedusaError.Types.INVALID_DATA, "Invalid NIP")
    }
    metadata.nip = toCartMetadata(verification, req.body?.company_name ?? null)
  }

  await updateCartWorkflow(req.scope).run({ input: { id: cart.id, metadata } })
  res.json({ nip: metadata.nip ?? null })
}
