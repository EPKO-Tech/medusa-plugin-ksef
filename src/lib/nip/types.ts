export type ViesResult = {
  /** True when VIES confirms the number is registered for intra-EU trade. */
  valid: boolean
  name: string | null
  address: string | null
  requested_at: string
}

export type WhiteListStatusVat = "Czynny" | "Zwolniony" | "Niezarejestrowany" | string

export type WhiteListResult = {
  /** False when the Ministry of Finance register has no subject for this NIP. */
  found: boolean
  name: string | null
  status_vat: WhiteListStatusVat | null
  regon: string | null
  krs: string | null
  address: string | null
  /** Bank accounts on the register ("biała lista"), 26 digits each. */
  account_numbers: string[]
  /** Identifier of the register query, worth keeping as proof of the check. */
  request_id: string | null
  requested_at: string
}

export type SourceOutcome<T> =
  | { status: "ok"; data: T }
  | { status: "error"; message: string }
  | { status: "skipped" }

export type NipVerification = {
  nip: string
  /** The checksum passed. When false, no external source is queried. */
  checksum_valid: boolean
  vies: SourceOutcome<ViesResult>
  white_list: SourceOutcome<WhiteListResult>
  /** Convenience: company name from the white list, else from VIES. */
  name: string | null
  /** Convenience: true when the white list reports an active VAT payer. */
  active_vat_payer: boolean | null
  checked_at: string
}

export type NipPluginOptions = {
  /** Set by `nipCheck: false`: the NIP routes answer 404. */
  disabled?: boolean
  /** Query VIES (EU VAT register). Default true. */
  vies?: boolean
  /** Query the Polish Ministry of Finance white list. Default true. */
  whiteList?: boolean
  /** How long a result stays cached, in seconds. Default 21600 (6 hours). */
  cacheTtlSeconds?: number
  /** Timeout for each external request, in milliseconds. Default 8000. */
  timeoutMs?: number
  /** Override base URLs, e.g. for the white list test environment. */
  viesUrl?: string
  whiteListUrl?: string
}
