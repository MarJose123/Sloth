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

import { mockDbInstance } from "@/__tests__/setup";
import { getDb } from "@/lib/db/client";

describe("getDb initialization recovery", () => {
  it("clears a rejected initialization promise so a retry can succeed", async () => {
    mockDbInstance.execute.mockImplementation(async (sql: string) => {
      if (sql === "PRAGMA user_version;")
        return { rows: [{ user_version: 0 }] };
      return { rows: [] };
    });
    mockDbInstance.transaction.mockRejectedValueOnce(
      new Error("migration failed"),
    );

    await expect(getDb()).rejects.toThrow("migration failed");

    mockDbInstance.transaction.mockImplementationOnce(
      async (cb: (tx: { execute: jest.Mock }) => Promise<void>) => {
        await cb({ execute: jest.fn(async () => ({ rows: [] })) });
      },
    );

    await expect(getDb()).resolves.toBe(mockDbInstance);
  });
});
