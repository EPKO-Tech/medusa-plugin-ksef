import type { InvoiceAddress, VatRate } from "./fa3"

export type KsefEnvironment = "TEST" | "DEMO" | "PROD"

/** When invoices are created automatically after `order.placed`. */
export type AutoIssue = "b2b" | "all" | "off"

export interface KsefPluginOptions {
  /** KSeF environment. Defaults to TEST; PROD must be set explicitly. */
  environment?: KsefEnvironment
  /** Seller NIP (the KSeF context). */
  nip: string
  /** KSeF authorisation token generated in the KSeF app for this NIP. */
  token?: string
  /** Alternative to the token: qualified seal/signature certificate in PEM. */
  certificate?: { certPem: string; keyPem: string; keyPassword?: string }
  seller: { name: string; address: InvoiceAddress; email?: string }
  /** Place of issue printed on the invoice (P_1M). */
  place?: string
  /** Invoice number pattern. Tokens: {YYYY} {MM} {N}. Default "FV/{YYYY}/{MM}/{N}". */
  numberFormat?: string
  /** Digits of {N}, zero padded. Default 4. */
  numberPadding?: number
  /** "b2b" (default): orders with metadata.nip; "all": every order; "off": only manually. */
  autoIssue?: AutoIssue
  /** Rate used when an item has no tax line. Default "23". */
  defaultVatRate?: VatRate
  /** Sending attempts before an invoice stays in "error". Default 8. */
  maxAttempts?: number
  /** Text in the invoice footer (Stopka). */
  footer?: string
}

export type InvoiceStatus = "pending" | "sent" | "accepted" | "rejected" | "error"
