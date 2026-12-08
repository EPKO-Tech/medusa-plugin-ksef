import type { KsefPluginOptions } from "./types"

export const PLUGIN_NAME = "medusa-plugin-ksef"

type ConfigModuleLike = {
  plugins?: Array<string | { resolve: string; options?: Record<string, unknown> }>
}

/** Reads this plugin's options from the Medusa config module. */
export function getPluginOptions(configModule: ConfigModuleLike): KsefPluginOptions {
  for (const p of configModule.plugins ?? []) {
    if (typeof p !== "string" && p.resolve === PLUGIN_NAME) {
      return assertOptions(p.options ?? {})
    }
  }
  throw new Error(`${PLUGIN_NAME} is not configured in medusa-config plugins`)
}

export function assertOptions(o: Record<string, unknown>): KsefPluginOptions {
  const opts = o as unknown as KsefPluginOptions
  if (!opts.nip) throw new Error(`${PLUGIN_NAME}: option "nip" is required`)
  if (!opts.seller?.name || !opts.seller?.address?.line1) {
    throw new Error(`${PLUGIN_NAME}: option "seller" (name, address.line1) is required`)
  }
  if (opts.environment && !["TEST", "DEMO", "PROD"].includes(opts.environment)) {
    throw new Error(`${PLUGIN_NAME}: environment must be TEST, DEMO or PROD`)
  }
  return opts
}

export function environmentOf(o: KsefPluginOptions) {
  return o.environment ?? "TEST"
}
