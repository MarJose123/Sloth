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

import * as SecureStore from "expo-secure-store";
import { mockDbInstance } from "@/__tests__/setup";
import {
  closeDbPreserving,
  replaceDatabaseWithValidatedStage,
  validateStagedDatabase,
} from "@/lib/db/client";

jest.mock("expo-file-system", () => {
  const state = {
    files: new Map<string, Uint8Array>(),
    failCopyFrom: null as string | null,
  };

  class MockFile {
    uri: string;

    constructor(uri: string) {
      this.uri = uri;
      if (!uri.startsWith("file://")) {
        this.uri = `file://${uri.startsWith("/") ? "" : "/"}${uri}`;
      }
    }

    get exists() {
      return state.files.has(this.uri);
    }

    get size() {
      return state.files.get(this.uri)?.byteLength ?? null;
    }

    create() {
      state.files.set(this.uri, new Uint8Array());
    }

    async write(bytes: Uint8Array) {
      state.files.set(this.uri, Uint8Array.from(bytes));
    }

    async copy(destination: MockFile) {
      if (state.failCopyFrom === this.uri) {
        state.failCopyFrom = null;
        throw new Error("Injected file swap failure");
      }
      const contents = state.files.get(this.uri);
      if (!contents) throw new Error("Missing test file");
      state.files.set(destination.uri, Uint8Array.from(contents));
    }

    delete() {
      state.files.delete(this.uri);
    }
  }

  return { File: MockFile, __mockState: state };
});

const DB_KEY_NAME = "sloth.db_encryption_key";
const OLD_KEY = "0123456789abcdef".repeat(4);
const NEW_KEY = "abcdef0123456789".repeat(4);
const LIVE_PATH = "/app/sloth.sqlite";
const LIVE_URI = "file:///app/sloth.sqlite";
const STAGE_PATH = "/app/sloth_restore_stage.sqlite";
const STAGE_URI = "file:///app/sloth_restore_stage.sqlite";
const ORIGINAL_DB = new Uint8Array([1, 2, 3, 4]);
const RESTORED_DB = new Uint8Array([5, 6, 7, 8]);

function fileState() {
  return jest.requireMock("expo-file-system").__mockState as {
    files: Map<string, Uint8Array>;
    failCopyFrom: string | null;
  };
}

function configureDb(options?: {
  version?: number;
  cipherIntegrity?: string;
  integrity?: string;
  failAccountsSchema?: boolean;
}) {
  const {
    version = 9,
    cipherIntegrity,
    integrity = "ok",
    failAccountsSchema = false,
  } = options ?? {};
  mockDbInstance.execute.mockImplementation(async (query: string) => {
    if (query === "PRAGMA user_version;") {
      return { rows: [{ user_version: version }] };
    }
    if (query === "PRAGMA wal_checkpoint(TRUNCATE);") {
      return { rows: [{ busy: 0 }] };
    }
    if (query === "PRAGMA cipher_integrity_check;") {
      return {
        rows: cipherIntegrity
          ? [{ cipher_integrity_check: cipherIntegrity }]
          : [],
      };
    }
    if (query === "PRAGMA integrity_check;") {
      return { rows: [{ integrity_check: integrity }] };
    }
    if (query.startsWith("SELECT id, name, type")) {
      if (failAccountsSchema) throw new Error("Missing accounts columns");
      return { rows: [] };
    }
    return { rows: [] };
  });
}

beforeEach(async () => {
  await closeDbPreserving().catch(() => undefined);
  jest.clearAllMocks();
  const openDatabase = jest.requireMock("@op-engineering/op-sqlite")
    .open as jest.Mock;
  openDatabase.mockReset();
  openDatabase.mockImplementation(() => mockDbInstance);
  const state = fileState();
  state.files.clear();
  state.failCopyFrom = null;
  state.files.set(LIVE_URI, Uint8Array.from(ORIGINAL_DB));
  state.files.set(STAGE_URI, Uint8Array.from(RESTORED_DB));
  mockDbInstance.getDbPath.mockReturnValue(LIVE_PATH);
  mockDbInstance.closeAsync.mockResolvedValue(undefined);
  configureDb();
  await SecureStore.setItemAsync(DB_KEY_NAME, OLD_KEY);
});

describe("staged database validation", () => {
  it("accepts a supported schema after SQLCipher and SQLite integrity checks", async () => {
    await expect(
      validateStagedDatabase(STAGE_PATH, OLD_KEY),
    ).resolves.toBeUndefined();
    expect(mockDbInstance.execute).toHaveBeenCalledWith(
      "PRAGMA cipher_integrity_check;",
    );
    expect(mockDbInstance.execute).toHaveBeenCalledWith(
      "PRAGMA integrity_check;",
    );
  });

  it("rejects unsupported schema versions", async () => {
    configureDb({ version: 10 });
    await expect(validateStagedDatabase(STAGE_PATH, OLD_KEY)).rejects.toThrow(
      "Backup database schema is not supported",
    );
  });

  it("rejects failed integrity and incompatible required columns", async () => {
    configureDb({ cipherIntegrity: "corrupt" });
    await expect(validateStagedDatabase(STAGE_PATH, OLD_KEY)).rejects.toThrow(
      "Backup database encryption integrity check failed",
    );

    configureDb({ integrity: "corrupt" });
    await expect(validateStagedDatabase(STAGE_PATH, OLD_KEY)).rejects.toThrow(
      "Backup database integrity check failed",
    );

    configureDb({ failAccountsSchema: true });
    await expect(validateStagedDatabase(STAGE_PATH, OLD_KEY)).rejects.toThrow(
      "Missing accounts columns",
    );
  });
});

describe("database replacement rollback", () => {
  it("restores the original database and key when the file swap fails", async () => {
    fileState().failCopyFrom = STAGE_URI;

    await expect(
      replaceDatabaseWithValidatedStage(STAGE_PATH, NEW_KEY),
    ).rejects.toThrow("Injected file swap failure");

    expect(fileState().files.get(LIVE_URI)).toEqual(ORIGINAL_DB);
    expect(await SecureStore.getItemAsync(DB_KEY_NAME)).toBe(OLD_KEY);
  });

  it("restores the original database and key when SecureStore fails after writing the new key", async () => {
    const setItem = SecureStore.setItemAsync as jest.Mock;
    const originalSetItem = setItem.getMockImplementation();
    jest
      .spyOn(SecureStore, "setItemAsync")
      .mockImplementationOnce(async (key, value, options) => {
        await originalSetItem?.(key, value, options);
        throw new Error("Injected SecureStore failure");
      });

    await expect(
      replaceDatabaseWithValidatedStage(STAGE_PATH, NEW_KEY),
    ).rejects.toThrow("Injected SecureStore failure");

    expect(fileState().files.get(LIVE_URI)).toEqual(ORIGINAL_DB);
    expect(await SecureStore.getItemAsync(DB_KEY_NAME)).toBe(OLD_KEY);
  });

  it("restores the original database and key if the replacement cannot reopen", async () => {
    const openDatabase = jest.requireMock("@op-engineering/op-sqlite")
      .open as jest.Mock;
    openDatabase.mockImplementation((options: { encryptionKey: string }) => {
      if (options.encryptionKey === NEW_KEY) {
        throw new Error("Injected replacement open failure");
      }
      return mockDbInstance;
    });

    await expect(
      replaceDatabaseWithValidatedStage(STAGE_PATH, NEW_KEY),
    ).rejects.toThrow("Injected replacement open failure");

    expect(fileState().files.get(LIVE_URI)).toEqual(ORIGINAL_DB);
    expect(await SecureStore.getItemAsync(DB_KEY_NAME)).toBe(OLD_KEY);
  });
});
