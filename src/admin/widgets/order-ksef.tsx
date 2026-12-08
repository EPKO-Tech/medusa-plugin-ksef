import { defineWidgetConfig } from "@medusajs/admin-sdk"
import type { AdminOrder, DetailWidgetProps } from "@medusajs/framework/types"
import { Badge, Button, Container, Heading, Text, toast } from "@medusajs/ui"
import { useCallback, useEffect, useState } from "react"

declare const __BACKEND_URL__: string | undefined

type Invoice = {
  id: string
  number: string
  issue_date: string
  status: "pending" | "sent" | "accepted" | "rejected" | "error"
  ksef_number: string | null
  ksef_acquired_at: string | null
  attempts: number
  next_attempt_at: string | null
  error: string | null
  environment: string
}

const base = () => (typeof __BACKEND_URL__ !== "undefined" && __BACKEND_URL__ ? __BACKEND_URL__ : "")

async function call<T>(path: string, method: "GET" | "POST" = "GET"): Promise<T> {
  const res = await fetch(`${base()}${path}`, { method, credentials: "include" })
  const body = await res.json().catch(() => ({}))
  if (!res.ok) throw new Error(body?.message ?? `HTTP ${res.status}`)
  return body as T
}

const STATUS: Record<Invoice["status"], { label: string; color: "green" | "orange" | "red" | "grey" | "blue" }> = {
  pending: { label: "Czeka na wysyłkę", color: "grey" },
  sent: { label: "Wysłana, KSeF przetwarza", color: "blue" },
  accepted: { label: "Przyjęta w KSeF", color: "green" },
  rejected: { label: "Odrzucona przez KSeF", color: "red" },
  error: { label: "Błąd wysyłki", color: "orange" },
}

const Row = ({ label, children }: { label: string; children: React.ReactNode }) => (
  <div className="grid grid-cols-2 items-center px-6 py-3">
    <Text size="small" weight="plus" leading="compact">
      {label}
    </Text>
    <div className="text-ui-fg-subtle">{children}</div>
  </div>
)

/** Invoice status in KSeF on the order page, with a "send to KSeF" button. */
const OrderKsefWidget = ({ data }: DetailWidgetProps<AdminOrder>) => {
  const [invoice, setInvoice] = useState<Invoice | null>(null)
  const [env, setEnv] = useState<string>("TEST")
  const [busy, setBusy] = useState(false)
  const [loaded, setLoaded] = useState(false)

  const load = useCallback(async () => {
    try {
      const r = await call<{ invoice: Invoice | null; environment: string }>(`/admin/ksef/orders/${data.id}`)
      setInvoice(r.invoice)
      setEnv(r.environment)
    } finally {
      setLoaded(true)
    }
  }, [data.id])

  useEffect(() => {
    load().catch(() => undefined)
  }, [load])

  const run = async (path: string) => {
    setBusy(true)
    try {
      const r = await call<{ invoice: Invoice }>(path, "POST")
      setInvoice(r.invoice)
      const s = STATUS[r.invoice.status]
      toast[r.invoice.status === "accepted" ? "success" : "info"](s.label)
    } catch (e) {
      toast.error(e instanceof Error ? e.message : String(e))
    } finally {
      setBusy(false)
    }
  }

  if (!loaded) return null
  const s = invoice ? STATUS[invoice.status] : null
  const canSend = !invoice || invoice.status === "rejected"
  const canCheck = invoice && ["pending", "sent", "error"].includes(invoice.status)

  return (
    <Container className="divide-y p-0">
      <div className="flex items-center justify-between px-6 py-4">
        <Heading level="h2">Faktura KSeF</Heading>
        {env !== "PROD" ? <Badge size="2xsmall" color="orange">Środowisko {env}</Badge> : null}
      </div>
      {invoice ? (
        <>
          <Row label="Numer">
            <Text size="small">{invoice.number}</Text>
          </Row>
          <Row label="Status">
            <Badge size="2xsmall" color={s!.color}>{s!.label}</Badge>
          </Row>
          {invoice.ksef_number ? (
            <Row label="Numer KSeF">
              <Text size="small" className="break-all">{invoice.ksef_number}</Text>
            </Row>
          ) : null}
          {invoice.error ? (
            <div className="px-6 py-3">
              <Text size="small" className="whitespace-pre-wrap text-ui-fg-error">{invoice.error}</Text>
            </div>
          ) : null}
          {invoice.next_attempt_at && invoice.status !== "accepted" ? (
            <Row label="Następna próba">
              <Text size="small">{new Date(invoice.next_attempt_at).toLocaleString("pl-PL")}</Text>
            </Row>
          ) : null}
        </>
      ) : (
        <div className="px-6 py-3">
          <Text size="small" className="text-ui-fg-subtle">Do tego zamówienia nie ma jeszcze faktury.</Text>
        </div>
      )}
      <div className="flex flex-wrap gap-2 px-6 py-4">
        {canSend ? (
          <Button size="small" isLoading={busy} onClick={() => run(`/admin/ksef/orders/${data.id}`)}>
            {invoice ? "Popraw i wyślij ponownie" : "Wyślij do KSeF"}
          </Button>
        ) : null}
        {canCheck ? (
          <Button size="small" variant="secondary" isLoading={busy} onClick={() => run(`/admin/ksef/invoices/${invoice!.id}/check`)}>
            Sprawdź teraz
          </Button>
        ) : null}
        {invoice ? (
          <a href={`${base()}/admin/ksef/invoices/${invoice.id}/xml`} target="_blank" rel="noreferrer">
            <Button size="small" variant="transparent">Pobierz XML</Button>
          </a>
        ) : null}
      </div>
    </Container>
  )
}

export const config = defineWidgetConfig({ zone: "order.details.side" })

export default OrderKsefWidget
