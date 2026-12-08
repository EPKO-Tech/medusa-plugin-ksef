import { model } from "@medusajs/framework/utils"

export const KsefInvoice = model
  .define("ksef_invoice", {
    id: model.id({ prefix: "ksefinv" }).primaryKey(),
    order_id: model.text(),
    number: model.text(),
    issue_date: model.text(),
    environment: model.text(),
    status: model.enum(["pending", "sent", "accepted", "rejected", "error"]).default("pending"),
    xml: model.text(),
    gross_total: model.number(),
    attempts: model.number().default(0),
    next_attempt_at: model.dateTime().nullable(),
    session_reference: model.text().nullable(),
    invoice_reference: model.text().nullable(),
    ksef_number: model.text().nullable(),
    ksef_acquired_at: model.dateTime().nullable(),
    upo_url: model.text().nullable(),
    error: model.text().nullable(),
  })
  .indexes([
    { on: ["order_id"], unique: true },
    { on: ["number", "environment"], unique: true },
    { on: ["status", "next_attempt_at"] },
  ])

export const KsefInvoiceCounter = model
  .define("ksef_invoice_counter", {
    id: model.id({ prefix: "ksefcnt" }).primaryKey(),
    period: model.text(),
    last: model.number().default(0),
  })
  .indexes([{ on: ["period"], unique: true }])
