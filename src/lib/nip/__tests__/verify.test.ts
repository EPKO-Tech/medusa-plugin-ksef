import { beforeEach, describe, expect, it, vi } from "vitest"
import { clearNipCache, verifyNip } from "../verify"
import { warsawDate } from "../white-list"

const json = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } })

const VIES_OK = {
  countryCode: "PL",
  vatNumber: "5260250274",
  requestDate: "2026-12-06T16:18:01.181Z",
  valid: true,
  name: "MINISTERSTWO FINANSÓW",
  address: "ŚWIĘTOKRZYSKA 12\n00-916 WARSZAWA",
}

const WL_OK = {
  result: {
    subject: {
      name: "MINISTERSTWO FINANSÓW",
      nip: "5260250274",
      statusVat: "Czynny",
      regon: "000002217",
      krs: null,
      workingAddress: "ŚWIĘTOKRZYSKA 12, 00-916 WARSZAWA",
      accountNumbers: ["12345678901234567890123456"],
    },
    requestId: "abc-123",
    requestDateTime: "06-12-2026 17:18:01",
  },
}

const router = (vies: () => Response, wl: () => Response) =>
  vi.fn(async (url: string) => (url.includes("vies") ? vies() : wl()))

describe("verifyNip", () => {
  beforeEach(() => clearNipCache())

  it("skips external sources when the checksum is wrong", async () => {
    const f = router(() => json(200, VIES_OK), () => json(200, WL_OK))
    const r = await verifyNip("5260250275", {}, f)
    expect(r.checksum_valid).toBe(false)
    expect(f).not.toHaveBeenCalled()
  })

  it("combines VIES and the white list", async () => {
    const f = router(() => json(200, VIES_OK), () => json(200, WL_OK))
    const r = await verifyNip("526-025-02-74", {}, f)
    expect(r.checksum_valid).toBe(true)
    expect(r.active_vat_payer).toBe(true)
    expect(r.name).toBe("MINISTERSTWO FINANSÓW")
    expect(r.vies).toMatchObject({ status: "ok", data: { valid: true, address: "ŚWIĘTOKRZYSKA 12, 00-916 WARSZAWA" } })
    expect(r.white_list).toMatchObject({ status: "ok", data: { request_id: "abc-123", regon: "000002217" } })
    const wlUrl = f.mock.calls.map((c) => c[0]).find((u) => u.includes("wl-api"))
    expect(wlUrl).toBe(`https://wl-api.mf.gov.pl/api/search/nip/5260250274?date=${warsawDate()}`)
  })

  it("keeps the white list answer when VIES is down", async () => {
    const f = router(() => json(503, { errorWrappers: [{ error: "MS_UNAVAILABLE" }] }), () => json(200, WL_OK))
    const r = await verifyNip("5260250274", {}, f)
    expect(r.vies).toEqual({ status: "error", message: "VIES unavailable (MS_UNAVAILABLE)" })
    expect(r.active_vat_payer).toBe(true)
  })

  it("reports a NIP missing from the white list", async () => {
    const f = router(
      () => json(200, { ...VIES_OK, valid: false, name: "---", address: "---" }),
      () => json(200, { result: { subject: null, requestId: "x", requestDateTime: "t" } })
    )
    const r = await verifyNip("5260250274", {}, f)
    expect(r.active_vat_payer).toBe(false)
    expect(r.name).toBeNull()
    expect(r.white_list).toMatchObject({ status: "ok", data: { found: false } })
  })

  it("passes on white list error codes", async () => {
    const f = router(() => json(200, VIES_OK), () => json(400, { code: "WL-113", message: "Pole 'NIP' ma nieprawidłową długość." }))
    const r = await verifyNip("5260250274", {}, f)
    expect(r.white_list).toEqual({ status: "error", message: "White list unavailable (WL-113: Pole 'NIP' ma nieprawidłową długość.)" })
    expect(r.active_vat_payer).toBeNull()
    expect(r.name).toBe("MINISTERSTWO FINANSÓW")
  })

  it("respects disabled sources", async () => {
    const f = router(() => json(200, VIES_OK), () => json(200, WL_OK))
    const r = await verifyNip("5260250274", { vies: false }, f)
    expect(r.vies).toEqual({ status: "skipped" })
    expect(f).toHaveBeenCalledTimes(1)
  })

  it("caches successful lookups", async () => {
    const f = router(() => json(200, VIES_OK), () => json(200, WL_OK))
    await verifyNip("5260250274", {}, f)
    await verifyNip("PL5260250274", {}, f)
    expect(f).toHaveBeenCalledTimes(2)
  })

  it("does not cache when every source failed", async () => {
    const f = router(() => json(500, {}), () => json(500, {}))
    await verifyNip("5260250274", {}, f)
    await verifyNip("5260250274", {}, f)
    expect(f).toHaveBeenCalledTimes(4)
  })
})
