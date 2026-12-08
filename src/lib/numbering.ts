/** Counter period for a number format: monthly when it contains {MM}, otherwise yearly. */
export function counterPeriod(format: string, issueDate: string): string {
  const [y, m] = issueDate.split("-")
  return format.includes("{MM}") ? `${y}-${m}` : y
}

export function formatInvoiceNumber(
  format: string,
  issueDate: string,
  n: number,
  padding = 4
): string {
  const [y, m] = issueDate.split("-")
  return format
    .replace(/\{YYYY\}/g, y)
    .replace(/\{MM\}/g, m)
    .replace(/\{N\}/g, String(n).padStart(padding, "0"))
}

/** Today's date (YYYY-MM-DD) in Poland, which is what the invoice date means. */
export function warsawDate(d = new Date()): string {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "Europe/Warsaw",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(d)
}
