import { defineWidgetConfig } from "@medusajs/admin-sdk"
import type { AdminOrder, DetailWidgetProps } from "@medusajs/framework/types"
import { Badge, Container, Heading, Text } from "@medusajs/ui"

type NipMeta = {
  nip?: string
  company_name?: string | null
  register_name?: string | null
  active_vat_payer?: boolean | null
  status_vat?: string | null
  vies_valid?: boolean | null
  white_list_request_id?: string | null
  checked_at?: string
}

const formatNip = (n?: string) =>
  n && /^\d{10}$/.test(n) ? `${n.slice(0, 3)}-${n.slice(3, 6)}-${n.slice(6, 8)}-${n.slice(8)}` : n ?? ""

const Row = ({ label, children }: { label: string; children: React.ReactNode }) => (
  <div className="grid grid-cols-2 items-center px-6 py-3">
    <Text size="small" weight="plus" leading="compact">
      {label}
    </Text>
    <div className="text-ui-fg-subtle">{children}</div>
  </div>
)

/** Shows the buyer's NIP and its verification result on the order page. */
const OrderNipWidget = ({ data }: DetailWidgetProps<AdminOrder>) => {
  const meta = (data.metadata?.nip ?? null) as NipMeta | null
  if (!meta?.nip) {
    return null
  }
  const vat =
    meta.active_vat_payer === true ? (
      <Badge color="green" size="2xsmall">Czynny podatnik VAT</Badge>
    ) : meta.active_vat_payer === false ? (
      <Badge color="red" size="2xsmall">{meta.status_vat ?? "Brak w wykazie"}</Badge>
    ) : (
      <Badge color="grey" size="2xsmall">Nie sprawdzono</Badge>
    )
  return (
    <Container className="divide-y p-0">
      <div className="px-6 py-4">
        <Heading level="h2">NIP do faktury</Heading>
      </div>
      <Row label="NIP">
        <Text size="small">{formatNip(meta.nip)}</Text>
      </Row>
      <Row label="Firma">
        <Text size="small">{meta.company_name ?? meta.register_name ?? "-"}</Text>
      </Row>
      <Row label="Biała lista">{vat}</Row>
      <Row label="VIES">
        <Text size="small">
          {meta.vies_valid === true ? "Aktywny" : meta.vies_valid === false ? "Nieaktywny" : "Nie sprawdzono"}
        </Text>
      </Row>
      {meta.white_list_request_id ? (
        <Row label="Id zapytania MF">
          <Text size="small" className="break-all">{meta.white_list_request_id}</Text>
        </Row>
      ) : null}
      {meta.checked_at ? (
        <Row label="Sprawdzono">
          <Text size="small">{new Date(meta.checked_at).toLocaleString("pl-PL")}</Text>
        </Row>
      ) : null}
    </Container>
  )
}

export const config = defineWidgetConfig({
  zone: "order.details.side",
})

export default OrderNipWidget
