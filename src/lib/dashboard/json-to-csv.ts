/**
 * Turns a JSON contact list into CSV so it can go through the CSV import
 * pipeline (upload, column mapping, review) unchanged.
 *
 * Accepts an array of flat objects, or an object whose `contacts` property is
 * one. Columns are the union of keys in first-seen order. Arrays become
 * comma-separated text (handy for tags); nested objects are kept as JSON text.
 */
export function jsonToCsv(text: string, maxRows: number): string {
  let data: unknown
  try {
    data = JSON.parse(text)
  } catch {
    throw new Error("This file isn’t valid JSON.")
  }
  const rows = Array.isArray(data)
    ? data
    : data && typeof data === "object" && Array.isArray((data as { contacts?: unknown }).contacts)
      ? (data as { contacts: unknown[] }).contacts
      : undefined
  if (!rows) throw new Error("The JSON must be a list of contacts, or an object with a “contacts” list.")
  if (!rows.length) throw new Error("The JSON file has no contacts.")
  if (rows.length > maxRows) throw new Error(`Import up to ${maxRows.toLocaleString()} contacts at a time.`)

  const columns: string[] = []
  const seen = new Set<string>()
  rows.forEach((row, index) => {
    if (!row || typeof row !== "object" || Array.isArray(row))
      throw new Error(`Contact ${index + 1} in the JSON isn’t an object.`)
    for (const key of Object.keys(row))
      if (!seen.has(key)) {
        seen.add(key)
        columns.push(key)
      }
  })

  const lines = [columns.map(escape).join(",")]
  for (const row of rows as Record<string, unknown>[])
    lines.push(columns.map((key) => escape(cell(row[key]))).join(","))
  return lines.join("\r\n") + "\r\n"
}

function cell(value: unknown): string {
  if (value === null || value === undefined) return ""
  if (Array.isArray(value)) return value.map(cell).filter(Boolean).join(", ")
  if (typeof value === "object") return JSON.stringify(value)
  return String(value)
}

function escape(value: string) {
  return /[",\r\n]/.test(value) ? `"${value.replace(/"/g, '""')}"` : value
}
