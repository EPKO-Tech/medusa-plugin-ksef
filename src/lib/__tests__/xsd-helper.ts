import { execFileSync } from "node:child_process"
import { cpSync, mkdtempSync, readFileSync, readdirSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"

const SRC = join(__dirname, "../../../node_modules/ksef-client-ts/docs/schemas/FA")

export function hasXmllint(): boolean {
  try {
    execFileSync("xmllint", ["--version"], { stdio: "ignore" })
    return true
  } catch {
    return false
  }
}

let schemaPath: string | undefined

/** Copies the official FA(3) XSD with remote imports rewritten to local files. */
function localSchema(): string {
  if (schemaPath) return schemaPath
  const dir = mkdtempSync(join(tmpdir(), "fa3-xsd-"))
  cpSync(SRC, dir, { recursive: true })
  const rewrite = (file: string) => {
    const text = readFileSync(file, "utf8").replace(
      /schemaLocation="http:\/\/[^"]*\/([^"/]+\.xsd)"/g,
      (_m, name) => `schemaLocation="${join(dir, "bazowe", name)}"`
    )
    writeFileSync(file, text)
  }
  for (const f of readdirSync(join(dir, "bazowe"))) rewrite(join(dir, "bazowe", f))
  schemaPath = join(dir, "schemat_FA(3)_v1-0E.xsd")
  rewrite(schemaPath)
  return schemaPath
}

/** Returns xmllint output; throws with the error text when the XML is invalid. */
export function validateAgainstXsd(xml: string): void {
  const dir = mkdtempSync(join(tmpdir(), "fa3-doc-"))
  const file = join(dir, "invoice.xml")
  writeFileSync(file, xml)
  try {
    execFileSync("xmllint", ["--noout", "--nonet", "--schema", localSchema(), file], {
      stdio: "pipe",
    })
  } catch (e) {
    const err = e as { stderr?: Buffer }
    throw new Error(err.stderr?.toString() ?? String(e))
  }
}
