import { describe, expect, it } from "vitest"
import { toCartMetadata } from "../metadata"
import { NipVerification } from "../types"

const base: NipVerification = {
  nip: "5260250274",
  checksum_valid: true,
  vies: { status: "error", message: "down" },
  white_list: {
    status: "ok",
    data: {
      found: true,
      name: "MINISTERSTWO FINANSÓW",
      status_vat: "Czynny",
      regon: null,
      krs: null,
      address: null,
      account_numbers: [],
      request_id: "req-1",
      requested_at: "t",
    },
  },
  name: "MINISTERSTWO FINANSÓW",
  active_vat_payer: true,
  checked_at: "2026-12-06T16:00:00.000Z",
}

describe("toCartMetadata", () => {
  it("keeps the proof of the check and the source states", () => {
    expect(toCartMetadata(base, null)).toEqual({
      nip: "5260250274",
      company_name: "MINISTERSTWO FINANSÓW",
      register_name: "MINISTERSTWO FINANSÓW",
      active_vat_payer: true,
      status_vat: "Czynny",
      vies_valid: null,
      white_list_request_id: "req-1",
      sources: { vies: "error", white_list: "ok" },
      checked_at: "2026-12-06T16:00:00.000Z",
    })
  })
  it("prefers the name the buyer typed", () => {
    expect(toCartMetadata(base, "  MF Sp. z o.o. ").company_name).toBe("MF Sp. z o.o.")
  })
})
