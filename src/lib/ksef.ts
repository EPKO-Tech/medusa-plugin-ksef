import {
  KSeFClient,
  KSeFInvoiceRejectedError,
  authenticateWithCertificate,
  authenticateWithToken,
  openOnlineSession,
} from "ksef-client-ts"
import { environmentOf } from "./options"
import type { KsefPluginOptions } from "./types"

export interface SentRefs {
  sessionRef: string
  invoiceRef: string
}

export type KsefOutcome =
  | { state: "accepted"; ksefNumber: string; acquisitionDate?: string; upoUrl?: string }
  | { state: "processing" }
  | { state: "rejected"; code: number; description: string; details: string[] }

/** The small part of KSeF the plugin uses; tests replace it with a fake. */
export interface KsefGateway {
  /** Sends one invoice. Calls onSent as soon as KSeF assigns references. */
  send(xml: string, onSent: (refs: SentRefs) => Promise<void>): Promise<KsefOutcome & Partial<SentRefs>>
  /** Checks an invoice sent earlier, without sending it again. */
  check(refs: SentRefs): Promise<KsefOutcome>
}

async function login(opts: KsefPluginOptions): Promise<KSeFClient> {
  const client = new KSeFClient({ environment: environmentOf(opts) })
  if (opts.token) {
    await authenticateWithToken(client, { nip: opts.nip, token: opts.token })
  } else if (opts.certificate) {
    await authenticateWithCertificate(client, { nip: opts.nip, ...opts.certificate })
  } else {
    throw new Error("medusa-plugin-ksef: set either the token or the certificate option")
  }
  return client
}

const PROCESSING_CODES = new Set([100, 150])

function fromStatus(st: {
  status: { code: number; description: string; details?: string[] }
  ksefNumber?: string
  acquisitionDate?: string
  upoDownloadUrl?: string
}): KsefOutcome {
  if (st.ksefNumber && st.status.code === 200) {
    return {
      state: "accepted",
      ksefNumber: st.ksefNumber,
      acquisitionDate: st.acquisitionDate,
      upoUrl: st.upoDownloadUrl,
    }
  }
  if (PROCESSING_CODES.has(st.status.code) || st.status.code < 400) return { state: "processing" }
  return {
    state: "rejected",
    code: st.status.code,
    description: st.status.description,
    details: st.status.details ?? [],
  }
}

export function createKsefGateway(opts: KsefPluginOptions): KsefGateway {
  return {
    async send(xml, onSent) {
      const client = await login(opts)
      const session = await openOnlineSession(client)
      const refs = { sessionRef: session.sessionRef, invoiceRef: "" }
      try {
        refs.invoiceRef = await session.sendInvoice(xml)
        await onSent(refs)
        const st = await session.waitForInvoice(refs.invoiceRef, { intervalMs: 2000, maxAttempts: 30 })
        return { ...fromStatus(st), ...refs }
      } catch (e) {
        if (e instanceof KSeFInvoiceRejectedError) {
          return {
            state: "rejected",
            code: e.code,
            description: e.description,
            details: e.details,
            ...refs,
          }
        }
        // Sent but still processing when polling gave up: the job checks it later.
        if (refs.invoiceRef) return { state: "processing", ...refs }
        throw e
      } finally {
        await session.close().catch(() => undefined)
      }
    },

    async check(refs) {
      const client = await login(opts)
      const st = await client.sessionStatus.getSessionInvoice(refs.sessionRef, refs.invoiceRef)
      return fromStatus(st)
    },
  }
}
