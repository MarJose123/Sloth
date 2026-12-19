/*
 * Copyright (C) 2026
 *
 * Owner: MarJose123 (https://github.com/MarJose123/sloth)
 * Project: Sloth
 * License: GPLv3 <https://choosealicense.com/licenses/gpl-3.0/>
 *
 * Everyone is permitted to copy and distribute verbatim copies
 *  of this license document, but changing it is not allowed.
 */

/**
 * Tests for src/lib/pin.ts
 *
 * PIN hashing and validation utilities.
 * hashPin uses expo-crypto (mocked in setup.ts).
 */

import {
  getPinRetryDelayMs,
  hashPin,
  isValidPinFormat,
  verifyPin,
} from "@/lib/pin";

// ─── isValidPinFormat ──────────────────────────────────────────────────────

describe("isValidPinFormat", () => {
  it("accepts exactly 6 digits", () => {
    expect(isValidPinFormat("123456")).toBe(true);
    expect(isValidPinFormat("000000")).toBe(true);
  });

  it("rejects non-digit characters", () => {
    expect(isValidPinFormat("12345a")).toBe(false);
    expect(isValidPinFormat("12 456")).toBe(false);
  });

  it("rejects wrong length", () => {
    expect(isValidPinFormat("12345")).toBe(false);
    expect(isValidPinFormat("1234567")).toBe(false);
    expect(isValidPinFormat("")).toBe(false);
  });
});

// ─── hashPin ───────────────────────────────────────────────────────────────

describe("hashPin", () => {
  it("returns a salted PBKDF2 verifier and verifies it", async () => {
    const hash = await hashPin("123456");
    expect(hash).toMatch(/^pbkdf2-sha256\$600000\$[\da-f]{32}\$[\da-f]{64}$/);
    await expect(verifyPin("123456", hash)).resolves.toEqual({
      verified: true,
    });
    await expect(verifyPin("654321", hash)).resolves.toEqual({
      verified: false,
    });
  });

  it("upgrades a matching legacy verifier after successful verification", async () => {
    const result = await verifyPin("123456", "hashed:sloth-pin-salt:123456");
    expect(result.verified).toBe(true);
    expect(result.upgradedHash).toMatch(/^pbkdf2-sha256\$/);
  });
});

describe("getPinRetryDelayMs", () => {
  it("increases delays exponentially and caps them", () => {
    expect(getPinRetryDelayMs(0)).toBe(0);
    expect(getPinRetryDelayMs(1)).toBe(1000);
    expect(getPinRetryDelayMs(3)).toBe(4000);
    expect(getPinRetryDelayMs(100)).toBe(15 * 60 * 1000);
  });
});
