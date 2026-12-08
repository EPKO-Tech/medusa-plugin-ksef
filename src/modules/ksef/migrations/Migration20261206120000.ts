import { Migration } from "@medusajs/framework/mikro-orm/migrations"

export class Migration20261206120000 extends Migration {
  override async up(): Promise<void> {
    this.addSql(`create table if not exists "ksef_invoice" (
      "id" text not null,
      "order_id" text not null,
      "number" text not null,
      "issue_date" text not null,
      "environment" text not null,
      "status" text check ("status" in ('pending', 'sent', 'accepted', 'rejected', 'error')) not null default 'pending',
      "xml" text not null,
      "gross_total" integer not null,
      "attempts" integer not null default 0,
      "next_attempt_at" timestamptz null,
      "session_reference" text null,
      "invoice_reference" text null,
      "ksef_number" text null,
      "ksef_acquired_at" timestamptz null,
      "upo_url" text null,
      "error" text null,
      "created_at" timestamptz not null default now(),
      "updated_at" timestamptz not null default now(),
      "deleted_at" timestamptz null,
      constraint "ksef_invoice_pkey" primary key ("id")
    );`)
    this.addSql(`create index if not exists "IDX_ksef_invoice_deleted_at" on "ksef_invoice" ("deleted_at") where "deleted_at" is null;`)
    this.addSql(`create unique index if not exists "IDX_ksef_invoice_order_id_unique" on "ksef_invoice" ("order_id") where "deleted_at" is null;`)
    this.addSql(`create unique index if not exists "IDX_ksef_invoice_number_environment_unique" on "ksef_invoice" ("number", "environment") where "deleted_at" is null;`)
    this.addSql(`create index if not exists "IDX_ksef_invoice_status_next_attempt_at" on "ksef_invoice" ("status", "next_attempt_at") where "deleted_at" is null;`)

    this.addSql(`create table if not exists "ksef_invoice_counter" (
      "id" text not null,
      "period" text not null,
      "last" integer not null default 0,
      "created_at" timestamptz not null default now(),
      "updated_at" timestamptz not null default now(),
      "deleted_at" timestamptz null,
      constraint "ksef_invoice_counter_pkey" primary key ("id")
    );`)
    this.addSql(`create index if not exists "IDX_ksef_invoice_counter_deleted_at" on "ksef_invoice_counter" ("deleted_at") where "deleted_at" is null;`)
    this.addSql(`create unique index if not exists "IDX_ksef_invoice_counter_period_unique" on "ksef_invoice_counter" ("period") where "deleted_at" is null;`)
  }

  override async down(): Promise<void> {
    this.addSql(`drop table if exists "ksef_invoice" cascade;`)
    this.addSql(`drop table if exists "ksef_invoice_counter" cascade;`)
  }
}
