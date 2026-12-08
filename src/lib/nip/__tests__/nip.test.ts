import { describe, expect, it } from "vitest"
import { formatNip, isValidNip, normalizeNip } from "../nip"

describe("normalizeNip", () => {
  it("strips dashes, spaces and the PL prefix", () => {
    expect(normalizeNip("526-025-02-74")).toBe("5260250274")
    expect(normalizeNip(" PL 526 025 02 74 ")).toBe("5260250274")
    expect(normalizeNip("pl5260250274")).toBe("5260250274")
  })
  it("rejects anything that is not 10 digits", () => {
    expect(normalizeNip("526025027")).toBeNull()
    expect(normalizeNip("52602502745")).toBeNull()
    expect(normalizeNip("52602502a4")).toBeNull()
    expect(normalizeNip(undefined as unknown as string)).toBeNull()
  })
})

describe("isValidNip", () => {
  it("accepts numbers with a correct checksum", () => {
    expect(isValidNip("5260250274")).toBe(true) // Ministerstwo Finansów
    expect(isValidNip("PL 123-456-32-18")).toBe(true)
  })
  it("rejects a wrong check digit", () => {
    expect(isValidNip("5260250275")).toBe(false)
  })
  it("rejects numbers whose checksum remainder is 10", () => {
    // 1234567890: weighted sum 6+10+21+8+15+24+35+48+63 = 230, 230 % 11 = 10
    expect(isValidNip("1234567890")).toBe(false)
  })
})

describe("formatNip", () => {
  it("prints the invoice format", () => {
    expect(formatNip("5260250274")).toBe("526-025-02-74")
  })
})
