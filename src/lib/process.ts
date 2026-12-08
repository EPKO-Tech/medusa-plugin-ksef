import type { KsefGateway, KsefOutcome } from "./ksef"
import type { InvoiceStatus } from "./types"

export interface InvoiceRecord {
  id: string
  status: InvoiceStatus
  xml: string
  attempts: number
  session_reference: string | null
  invoice_reference: string | null
}

export interface InvoicePatch {
  status?: InvoiceStatus
  attempts?: number
  session_reference?: string | null
  invoice_reference?: string | null
  ksef_number?: string | null
  ksef_acquired_at?: Date | null
  upo_url?: string | null
  error?: string | null
  next_attempt_at?: Date | null
}

/** Minutes until the next attempt: 1, 2, 4 ... capped at 6 hours. */
export function backoffMinutes(attempts: number): number {
  return Math.min(2 ** Math.max(0, attempts - 1), 360)
}

function outcomePatch(o: KsefOutcome): InvoicePatch {
  switch (o.state) {
    case "accepted":
      return {
        status: "accepted",
        ksef_number: o.ksefNumber,
        ksef_acquired_at: o.acquisitionDate ? new Date(o.acquisitionDate) : new Date(),
        upo_url: o.upoUrl ?? null,
        error: null,
        next_attempt_at: null,
      }
    case "rejected":
      return {
        status: "rejected",
        error: [`${o.code}: ${o.description}`, ...o.details].join("\n"),
        next_attempt_at: null,
      }
    case "processing":
      return { status: "sent" }
  }
}

/**
 * One step for an invoice: send it, or check it when KSeF already has it.
 * Never sends an invoice twice once KSeF returned its reference.
 */
export async function processInvoice(
  inv: InvoiceRecord,
  gateway: KsefGateway,
  save: (patch: InvoicePatch) => Promise<void>,
  { maxAttempts = 8, now = new Date() }: { maxAttempts?: number; now?: Date } = {}
): Promise<InvoicePatch> {
  if (inv.status === "accepted" || inv.status === "rejected") return {}
  const attempts = inv.attempts + 1
  let patch: InvoicePatch
  try {
    if (inv.session_reference && inv.invoice_reference) {
      patch = outcomePatch(
        await gateway.check({ sessionRef: inv.session_reference, invoiceRef: inv.invoice_reference })
      )
    } else {
      const res = await gateway.send(inv.xml, (refs) =>
        save({ status: "sent", session_reference: refs.sessionRef, invoice_reference: refs.invoiceRef })
      )
      patch = {
        ...outcomePatch(res),
        ...(res.sessionRef ? { session_reference: res.sessionRef } : {}),
        ...(res.invoiceRef ? { invoice_reference: res.invoiceRef } : {}),
      }
    }
    patch.attempts = attempts
    if (patch.status === "sent") {
      patch.next_attempt_at = new Date(now.getTime() + backoffMinutes(attempts) * 60_000)
    }
  } catch (e) {
    const message = e instanceof Error ? e.message : String(e)
    const giveUp = attempts >= maxAttempts
    patch = {
      status: inv.invoice_reference ? "sent" : "error",
      attempts,
      error: giveUp ? `${message} (stopped after ${attempts} attempts)` : message,
      next_attempt_at: giveUp ? null : new Date(now.getTime() + backoffMinutes(attempts) * 60_000),
    }
  }
  await save(patch)
  return patch
}
