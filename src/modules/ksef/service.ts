import type { Context } from "@medusajs/framework/types"
import {
  InjectManager,
  MedusaContext,
  MedusaService,
  generateEntityId,
} from "@medusajs/framework/utils"
import type { SqlEntityManager } from "@medusajs/framework/mikro-orm/postgresql"
import { KsefInvoice, KsefInvoiceCounter } from "./models/ksef-invoice"

class KsefModuleService extends MedusaService({ KsefInvoice, KsefInvoiceCounter }) {
  /** Next sequential number for a period ("2026-12" or "2026"), atomic under concurrency. */
  @InjectManager()
  async nextInvoiceSequence(
    period: string,
    @MedusaContext() sharedContext: Context<SqlEntityManager> = {}
  ): Promise<number> {
    const rows = await sharedContext.manager!.execute(
      `insert into "ksef_invoice_counter" ("id", "period", "last") values (?, ?, 1)
       on conflict ("period") where "deleted_at" is null
       do update set "last" = "ksef_invoice_counter"."last" + 1, "updated_at" = now()
       returning "last"`,
      [generateEntityId(undefined, "ksefcnt"), period]
    )
    return Number((rows as Array<{ last: number | string }>)[0].last)
  }
}

export default KsefModuleService
