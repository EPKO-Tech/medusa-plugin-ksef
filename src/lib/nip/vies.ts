import { fetchJson, FetchLike } from "./http"
import { ViesResult } from "./types"

export const DEFAULT_VIES_URL =
  "https://ec.europa.eu/taxation_customs/vies/rest-api/check-vat-number"

const clean = (v: unknown): string | null =>
  typeof v === "string" && v.trim() && v.trim() !== "---" ? v.trim() : null

/** Checks a Polish NIP in VIES, the EU VAT Information Exchange System. */
export async function checkVies(
  nip: string,
  opts: { fetchImpl?: FetchLike; url?: string; timeoutMs?: number } = {}
): Promise<ViesResult> {
  const { status, body } = await fetchJson(
    opts.fetchImpl ?? fetch,
    opts.url ?? DEFAULT_VIES_URL,
    {
      method: "POST",
      headers: { "Content-Type": "application/json", Accept: "application/json" },
      body: JSON.stringify({ countryCode: "PL", vatNumber: nip }),
    },
    opts.timeoutMs ?? 8000
  )
  if (status !== 200 || typeof body?.valid !== "boolean") {
    // VIES answers 200 with an errorWrappers array when a member state is down.
    const code = body?.errorWrappers?.[0]?.error ?? `HTTP_${status}`
    throw new Error(`VIES unavailable (${code})`)
  }
  return {
    valid: body.valid,
    name: clean(body.name),
    address: clean(body.address)?.replace(/\n/g, ", ") ?? null,
    requested_at: typeof body.requestDate === "string" ? body.requestDate : new Date().toISOString(),
  }
}
