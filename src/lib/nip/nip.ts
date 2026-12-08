/**
 * Polish tax identification number (NIP) helpers.
 *
 * A NIP has 10 digits. The last one is a checksum: the first nine digits are
 * multiplied by the weights below, summed, and taken modulo 11. A remainder of
 * 10 never forms a valid NIP.
 */

const WEIGHTS = [6, 5, 7, 2, 3, 4, 5, 6, 7]

/**
 * Strips spaces, dashes and an optional "PL" prefix.
 * Returns null when what is left is not exactly 10 digits.
 */
export function normalizeNip(input: string): string | null {
  if (typeof input !== "string") {
    return null
  }
  const cleaned = input.trim().toUpperCase().replace(/^PL/, "").replace(/[\s-]/g, "")
  return /^\d{10}$/.test(cleaned) ? cleaned : null
}

/** True when the input normalizes to 10 digits with a correct checksum. */
export function isValidNip(input: string): boolean {
  const nip = normalizeNip(input)
  if (!nip) {
    return false
  }
  const digits = nip.split("").map(Number)
  const sum = WEIGHTS.reduce((acc, weight, i) => acc + weight * digits[i], 0)
  const control = sum % 11
  return control !== 10 && control === digits[9]
}

/** Formats a NIP as XXX-XXX-XX-XX, the way it is usually printed on invoices. */
export function formatNip(nip: string): string {
  const n = normalizeNip(nip)
  if (!n) {
    return nip
  }
  return `${n.slice(0, 3)}-${n.slice(3, 6)}-${n.slice(6, 8)}-${n.slice(8)}`
}
