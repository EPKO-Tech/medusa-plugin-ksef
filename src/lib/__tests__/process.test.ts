import { describe, expect, it, vi } from "vitest"
import type { KsefGateway } from "../ksef"
import { backoffMinutes, processInvoice, type InvoiceRecord } from "../process"

const base: InvoiceRecord = {
  id: "ksefinv_1",
  status: "pending",
  xml: "<Faktura/>",
  attempts: 0,
  session_reference: null,
  invoice_reference: null,
}
const now = new Date("2026-12-06T10:00:00Z")

function gateway(partial: Partial<KsefGateway>): KsefGateway {
  return {
    send: vi.fn(async () => {
      throw new Error("send not expected")
    }),
    check: vi.fn(async () => {
      throw new Error("check not expected")
    }),
    ...partial,
  }
}

describe("backoffMinutes", () => {
  it("doubles and caps at 6 hours", () => {
    expect([1, 2, 3, 4].map(backoffMinutes)).toEqual([1, 2, 4, 8])
    expect(backoffMinutes(20)).toBe(360)
  })
})

describe("processInvoice", () => {
  it("saves references as soon as KSeF returns them, then the KSeF number", async () => {
    const saves: unknown[] = []
    const gw = gateway({
      send: vi.fn(async (_xml, onSent) => {
        await onSent({ sessionRef: "S1", invoiceRef: "I1" })
        return { state: "accepted" as const, ksefNumber: "1234563218-20261206-ABC", sessionRef: "S1", invoiceRef: "I1" }
      }),
    })
    const patch = await processInvoice(base, gw, async (p) => void saves.push(p), { now })
    expect(saves[0]).toEqual({ status: "sent", session_reference: "S1", invoice_reference: "I1" })
    expect(patch).toMatchObject({ status: "accepted", ksef_number: "1234563218-20261206-ABC", attempts: 1 })
  })

  it("checks instead of sending again when the invoice already has references", async () => {
    const gw = gateway({ check: vi.fn(async () => ({ state: "accepted" as const, ksefNumber: "K1" })) })
    const patch = await processInvoice(
      { ...base, status: "sent", session_reference: "S1", invoice_reference: "I1" },
      gw,
      async () => undefined,
      { now }
    )
    expect(gw.send).not.toHaveBeenCalled()
    expect(gw.check).toHaveBeenCalledWith({ sessionRef: "S1", invoiceRef: "I1" })
    expect(patch.status).toBe("accepted")
  })

  it("stores the rejection reason and stops retrying", async () => {
    const gw = gateway({
      send: vi.fn(async () => ({
        state: "rejected" as const,
        code: 450,
        description: "Błąd weryfikacji semantyki dokumentu faktury",
        details: ["P_15 niezgodne"],
      })),
    })
    const patch = await processInvoice(base, gw, async () => undefined, { now })
    expect(patch.status).toBe("rejected")
    expect(patch.error).toContain("450")
    expect(patch.next_attempt_at).toBeNull()
  })

  it("schedules a retry when KSeF is unreachable", async () => {
    const gw = gateway({ send: vi.fn(async () => Promise.reject(new Error("ECONNRESET"))) })
    const patch = await processInvoice({ ...base, attempts: 2 }, gw, async () => undefined, { now })
    expect(patch).toMatchObject({ status: "error", attempts: 3, error: "ECONNRESET" })
    expect(patch.next_attempt_at).toEqual(new Date(now.getTime() + 4 * 60_000))
  })

  it("gives up after maxAttempts", async () => {
    const gw = gateway({ send: vi.fn(async () => Promise.reject(new Error("timeout"))) })
    const patch = await processInvoice({ ...base, attempts: 7 }, gw, async () => undefined, { now, maxAttempts: 8 })
    expect(patch.next_attempt_at).toBeNull()
    expect(patch.error).toMatch(/stopped after 8 attempts/)
  })

  it("keeps an invoice that KSeF still processes in 'sent' with a next check", async () => {
    const gw = gateway({ check: vi.fn(async () => ({ state: "processing" as const })) })
    const patch = await processInvoice(
      { ...base, status: "sent", attempts: 1, session_reference: "S", invoice_reference: "I" },
      gw,
      async () => undefined,
      { now }
    )
    expect(patch.status).toBe("sent")
    expect(patch.next_attempt_at).toEqual(new Date(now.getTime() + 2 * 60_000))
  })

  it("does nothing for accepted invoices", async () => {
    const gw = gateway({})
    expect(await processInvoice({ ...base, status: "accepted" }, gw, async () => undefined)).toEqual({})
  })
})
