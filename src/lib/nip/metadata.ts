import { NipVerification } from "./types"

/** What the plugin keeps on cart.metadata.nip (and later order.metadata.nip). */
export type NipMetadata = {
  nip: string
  company_name: string | null
  register_name: string | null
  active_vat_payer: boolean | null
  status_vat: string | null
  vies_valid: boolean | null
  white_list_request_id: string | null
  sources: { vies: string; white_list: string }
  checked_at: string
}

export function toCartMetadata(v: NipVerification, companyName: string | null): NipMetadata {
  const wl = v.white_list.status === "ok" ? v.white_list.data : null
  const vi = v.vies.status === "ok" ? v.vies.data : null
  return {
    nip: v.nip,
    company_name: companyName?.trim() || v.name,
    register_name: v.name,
    active_vat_payer: v.active_vat_payer,
    status_vat: wl?.status_vat ?? null,
    vies_valid: vi ? vi.valid : null,
    white_list_request_id: wl?.request_id ?? null,
    sources: { vies: v.vies.status, white_list: v.white_list.status },
    checked_at: v.checked_at,
  }
}
