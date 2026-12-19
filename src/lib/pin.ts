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

import * as Crypto from "expo-crypto";
import { pbkdf2Async } from "@noble/hashes/pbkdf2.js";
import { sha256 } from "@noble/hashes/sha2.js";

const PBKDF2_ITERATIONS = 600_000;
const PBKDF2_PREFIX = "pbkdf2-sha256";

/**
 * Creates a salted PBKDF2 verifier for the low-entropy PIN.
 */
export async function hashPin(pin: string): Promise<string> {
  const salt = await Crypto.getRandomBytesAsync(16);
  const derived = await pbkdf2Async(sha256, pinToBytes(pin), salt, {
    c: PBKDF2_ITERATIONS,
    dkLen: 32,
  });
  return `${PBKDF2_PREFIX}$${PBKDF2_ITERATIONS}$${toHex(salt)}$${toHex(derived)}`;
}

export interface PinVerificationResult {
  verified: boolean;
  upgradedHash?: string;
}

/** Verifies current PBKDF2 records and upgrades legacy fixed-salt hashes. */
export async function verifyPin(
  pin: string,
  storedHash: string,
): Promise<PinVerificationResult> {
  const parts = storedHash.split("$");
  if (parts[0] === PBKDF2_PREFIX) {
    const iterations = Number(parts[1]);
    const salt = fromHex(parts[2] ?? "");
    const expected = fromHex(parts[3] ?? "");
    if (
      iterations !== PBKDF2_ITERATIONS ||
      !salt ||
      salt.length !== 16 ||
      !expected ||
      expected.length !== 32
    ) {
      return { verified: false };
    }

    const actual = await pbkdf2Async(sha256, pinToBytes(pin), salt, {
      c: iterations,
      dkLen: expected.length,
    });
    return { verified: equalBytes(actual, expected) };
  }

  const legacyHash = await Crypto.digestStringAsync(
    Crypto.CryptoDigestAlgorithm.SHA256,
    `sloth-pin-salt:${pin}`,
  );
  if (legacyHash !== storedHash) return { verified: false };
  return { verified: true, upgradedHash: await hashPin(pin) };
}

export function isValidPinFormat(pin: string): boolean {
  return /^\d{6}$/.test(pin);
}

export function getPinRetryDelayMs(failedAttempts: number): number {
  if (!Number.isFinite(failedAttempts) || failedAttempts < 1) return 0;
  return Math.min(
    1000 * 2 ** Math.min(Math.floor(failedAttempts) - 1, 16),
    15 * 60 * 1000,
  );
}

function pinToBytes(pin: string): Uint8Array {
  return Uint8Array.from(Array.from(pin, (digit) => digit.charCodeAt(0)));
}

function toHex(bytes: Uint8Array): string {
  return Array.from(bytes, (byte) => byte.toString(16).padStart(2, "0")).join(
    "",
  );
}

function fromHex(hex: string): Uint8Array | null {
  if (!/^(?:[0-9a-f]{2})+$/i.test(hex)) return null;
  return Uint8Array.from(hex.match(/.{2}/g)!, (byte) => parseInt(byte, 16));
}

function equalBytes(left: Uint8Array, right: Uint8Array): boolean {
  if (left.length !== right.length) return false;
  let difference = 0;
  for (let index = 0; index < left.length; index += 1) {
    difference |= left[index]! ^ right[index]!;
  }
  return difference === 0;
}
