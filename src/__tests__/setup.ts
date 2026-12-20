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
 * Global Jest setup — mocks for native modules used by Sloth.
 * These are required because jest-expo cannot auto-mock every package.
 */

// ─── @op-engineering/op-sqlite ─────────────────────────────────────────────
const mockDbInstance = {
  execute: jest.fn(),
  close: jest.fn(),
  closeAsync: jest.fn(async () => undefined),
  delete: jest.fn(),
  getDbPath: jest.fn(() => "/app/sloth.sqlite"),
  transaction: jest.fn(
    async (cb: (tx: { execute: jest.Mock }) => Promise<void>) => {
      // execute resolves a bare query result so migrations (statement or
      // function-based) can run inside tests.
      const tx = { execute: jest.fn(async () => ({ rows: [] })) };
      await cb(tx);
    },
  ),
};

jest.mock("@op-engineering/op-sqlite", () => ({
  open: jest.fn(() => mockDbInstance),
}));

// ─── expo-crypto ───────────────────────────────────────────────────────────
jest.mock("expo-crypto", () => ({
  randomUUID: jest.fn(() => "00000000-0000-0000-0000-000000000001"),
  digestStringAsync: jest.fn((_algorithm: string, data: string) =>
    Promise.resolve(`hashed:${data}`),
  ),
  getRandomBytesAsync: jest.fn((byteLength: number) =>
    Promise.resolve(new Uint8Array(byteLength)),
  ),
  CryptoDigestAlgorithm: { SHA256: "SHA-256" },
}));

// ─── expo-secure-store ─────────────────────────────────────────────────────
const secureStore: Record<string, string> = {};
jest.mock("expo-secure-store", () => ({
  getItemAsync: jest.fn((key: string) => {
    return Promise.resolve(secureStore[key] ?? null);
  }),
  setItemAsync: jest.fn((key: string, value: string) => {
    secureStore[key] = value;
    return Promise.resolve();
  }),
  deleteItemAsync: jest.fn((key: string) => {
    delete secureStore[key];
    return Promise.resolve();
  }),
  WHEN_UNLOCKED_THIS_DEVICE_ONLY: "WhenUnlocked",
}));

// ─── expo-mlkit-ocr ────────────────────────────────────────────────────────
jest.mock("expo-mlkit-ocr", () => ({
  recognizeText: jest.fn((_imageUri: string) =>
    Promise.resolve({
      blocks: [
        {
          lines: [{ text: "Sample Store" }, { text: "Total: ₱150.00" }],
        },
      ],
    }),
  ),
}));

export { mockDbInstance };
