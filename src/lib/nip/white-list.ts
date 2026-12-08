import { fetchJson, FetchLike } from "./http"
import { WhiteListResult } from "./types"

/** Production API of the Polish VAT payers register ("biała lista"). */
export const DEFAULT_WHITE_LIST_URL = "https://wl-api.mf.gov.pl"

/** Date in Europe/Warsaw, YYYY-MM-DD: the register is queried "as of" a day. */
export function warsawDate(now = new Date()): string {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "Europe/Warsaw",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(now)
}

/**
 * Looks a NIP up in the Ministry of Finance white list.
 *
 * Mind the register's limits: the search endpoint allows a limited number of
 * queries per day per IP address, so results should be cached (the plugin
 * does this) and the endpoint should not be called on every page view.
 */
export async function checkWhiteList(
  nip: string,
  opts: { fetchImpl?: FetchLike; baseUrl?: string; timeoutMs?: number; now?: Date } = {}
): Promise<WhiteListResult> {
  const base = (opts.baseUrl ?? DEFAULT_WHITE_LIST_URL).replace(/\/$/, "")
  const url = `${base}/api/search/nip/${nip}?date=${warsawDate(opts.now)}`
  const { status, body } = await fetchJson(
    opts.fetchImpl ?? fetch,
    url,
    { method: "GET", headers: { Accept: "application/json" } },
    opts.timeoutMs ?? 8000
  )
  if (status !== 200 || !body?.result) {
    const code = body?.code ? `${body.code}: ${body.message ?? ""}`.trim() : `HTTP_${status}`
    throw new Error(`White list unavailable (${code})`)
  }
  const subject = body.result.subject
  const requested_at = body.result.requestDateTime ?? new Date().toISOString()
  const request_id = body.result.requestId ?? null
  if (!subject) {
    return {
      found: false,
      name: null,
      status_vat: null,
      regon: null,
      krs: null,
      address: null,
      account_numbers: [],
      request_id,
      requested_at,
    }
  }
  return {
    found: true,
    name: subject.name ?? null,
    status_vat: subject.statusVat ?? null,
    regon: subject.regon ?? null,
    krs: subject.krs ?? null,
    address: subject.workingAddress ?? subject.residenceAddress ?? null,
    account_numbers: Array.isArray(subject.accountNumbers) ? subject.accountNumbers : [],
    request_id,
    requested_at,
  }
}
