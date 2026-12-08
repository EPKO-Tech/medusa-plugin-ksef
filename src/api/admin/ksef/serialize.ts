/** Invoice fields the admin widget needs (without the XML body). */
export function publicInvoice(inv: Record<string, unknown> | null | undefined) {
  if (!inv) return null
  const { xml: _xml, ...rest } = inv
  return rest
}
