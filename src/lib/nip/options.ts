import { MedusaContainer } from "@medusajs/framework/types"
import { PLUGIN_NAME } from "../options"
import { NipPluginOptions } from "./types"

/** NIP check options: the `nipCheck` key of this plugin's options in medusa-config. */
export function getNipOptions(scope: MedusaContainer): NipPluginOptions {
  try {
    const config = scope.resolve("configModule") as {
      plugins?: Array<string | { resolve: string; options?: { nipCheck?: NipPluginOptions | false } }>
    }
    const entry = config.plugins?.find((p) => typeof p !== "string" && p.resolve?.includes(PLUGIN_NAME))
    const o = entry && typeof entry !== "string" ? entry.options?.nipCheck : undefined
    return o === false ? { disabled: true } : o ?? {}
  } catch {
    return {}
  }
}
