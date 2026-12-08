import { FetchLike } from "./http"
import { isValidNip, normalizeNip } from "./nip"
import { NipPluginOptions, NipVerification, SourceOutcome } from "./types"
import { checkVies } from "./vies"
import { checkWhiteList } from "./white-list"

type CacheEntry = { expires: number; value: NipVerification }
const cache = new Map<string, CacheEntry>()
const MAX_CACHE = 5000

export function clearNipCache() {
  cache.clear()
}

async function settle<T>(enabled: boolean, run: () => Promise<T>): Promise<SourceOutcome<T>> {
  if (!enabled) {
    return { status: "skipped" }
  }
  try {
    return { status: "ok", data: await run() }
  } catch (e) {
    return { status: "error", message: e instanceof Error ? e.message : String(e) }
  }
}

/**
 * Verifies a NIP: checksum first, then VIES and the white list in parallel.
 * A failure of one source never hides the answer of the other. Results with
 * at least one successful source are cached for `cacheTtlSeconds`.
 */
export async function verifyNip(
  input: string,
  options: NipPluginOptions = {},
  fetchImpl?: FetchLike
): Promise<NipVerification> {
  const nip = normalizeNip(input) ?? String(input ?? "").trim()
  const checked_at = new Date().toISOString()

  if (!isValidNip(nip)) {
    return {
      nip,
      checksum_valid: false,
      vies: { status: "skipped" },
      white_list: { status: "skipped" },
      name: null,
      active_vat_payer: null,
      checked_at,
    }
  }

  const ttl = (options.cacheTtlSeconds ?? 21600) * 1000
  const hit = cache.get(nip)
  if (hit && hit.expires > Date.now()) {
    return hit.value
  }

  const timeoutMs = options.timeoutMs ?? 8000
  const [vies, white_list] = await Promise.all([
    settle(options.vies !== false, () =>
      checkVies(nip, { fetchImpl, url: options.viesUrl, timeoutMs })
    ),
    settle(options.whiteList !== false, () =>
      checkWhiteList(nip, { fetchImpl, baseUrl: options.whiteListUrl, timeoutMs })
    ),
  ])

  const wl = white_list.status === "ok" ? white_list.data : null
  const vi = vies.status === "ok" ? vies.data : null
  const result: NipVerification = {
    nip,
    checksum_valid: true,
    vies,
    white_list,
    name: wl?.name ?? vi?.name ?? null,
    active_vat_payer: wl ? wl.found && wl.status_vat === "Czynny" : null,
    checked_at,
  }

  if (ttl > 0 && (vies.status === "ok" || white_list.status === "ok")) {
    if (cache.size >= MAX_CACHE) {
      cache.delete(cache.keys().next().value as string)
    }
    cache.set(nip, { expires: Date.now() + ttl, value: result })
  }
  return result
}
