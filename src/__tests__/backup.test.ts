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

import * as FileSystem from "expo-file-system/legacy";
import { Platform } from "react-native";
import {
  createEncryptedBackup,
  restoreFromBackup,
  saveEncryptedBackup,
} from "@/lib/backup";
import * as database from "@/lib/db/client";

const { Buffer } = require("node:buffer");
let mockStagedBytes: Uint8Array | null = null;

jest.mock("expo-file-system", () => {
  const mockFiles = new Map<string, Uint8Array>();

  class MockFile {
    uri: string;

    constructor(...uris: ({ uri: string } | string)[]) {
      const parts = uris.map((part) =>
        typeof part === "string" ? part : part.uri,
      );
      this.uri = parts.reduce((path, part) =>
        path.endsWith("/") ? `${path}${part}` : `${path}/${part}`,
      );
    }

    get exists() {
      return mockFiles.has(this.uri);
    }

    get size() {
      return mockFiles.get(this.uri)?.byteLength ?? null;
    }

    create() {
      mockFiles.set(this.uri, new Uint8Array());
    }

    async write(bytes: Uint8Array) {
      mockFiles.set(this.uri, Uint8Array.from(bytes));
    }

    async bytes() {
      const contents = mockFiles.get(this.uri);
      if (!contents) throw new Error("Missing test file");
      return Uint8Array.from(contents);
    }

    delete() {
      mockFiles.delete(this.uri);
    }
  }

  return {
    File: MockFile,
    Paths: { cache: { uri: "file:///cache" } },
    __mockFiles: mockFiles,
  };
});

jest.mock("expo-file-system/legacy", () => ({
  EncodingType: { Base64: "base64" },
  StorageAccessFramework: {
    requestDirectoryPermissionsAsync: jest.fn(),
    createFileAsync: jest.fn(),
  },
  readAsStringAsync: jest.fn(),
  writeAsStringAsync: jest.fn(),
  deleteAsync: jest.fn(),
  __mockSafFiles: new Map<string, Uint8Array>(),
}));

jest.mock("expo-crypto", () => {
  const {
    createCipheriv,
    createDecipheriv,
    randomBytes,
  } = require("node:crypto");
  const { Buffer } = require("node:buffer");

  class TestEncryptionKey {
    bytes: Uint8Array;

    constructor(bytes: Uint8Array) {
      this.bytes = bytes;
    }

    static async import(bytes: Uint8Array) {
      return new TestEncryptionKey(Uint8Array.from(bytes));
    }
  }

  class TestSealedData {
    nonce: Uint8Array;
    encrypted: Uint8Array;
    authTag: Uint8Array;

    constructor(nonce: Uint8Array, encrypted: Uint8Array, authTag: Uint8Array) {
      this.nonce = nonce;
      this.encrypted = encrypted;
      this.authTag = authTag;
    }

    static fromParts(
      nonce: Uint8Array,
      ciphertext: Uint8Array,
      tag: Uint8Array,
    ) {
      return new TestSealedData(nonce, ciphertext, tag);
    }

    async ciphertext() {
      return this.encrypted;
    }

    async tag() {
      return this.authTag;
    }
  }

  return {
    getRandomBytesAsync: async (length: number) =>
      new Uint8Array(randomBytes(length)),
    AESEncryptionKey: TestEncryptionKey,
    AESSealedData: TestSealedData,
    aesEncryptAsync: async (
      plaintext: Uint8Array,
      key: TestEncryptionKey,
      options: {
        nonce: { bytes: Uint8Array };
        additionalData: Uint8Array;
      },
    ) => {
      const cipher = createCipheriv(
        "aes-256-gcm",
        Buffer.from(key.bytes),
        Buffer.from(options.nonce.bytes),
      );
      cipher.setAAD(Buffer.from(options.additionalData));
      const encrypted = Buffer.concat([
        cipher.update(Buffer.from(plaintext)),
        cipher.final(),
      ]);
      return new TestSealedData(
        options.nonce.bytes,
        new Uint8Array(encrypted),
        new Uint8Array(cipher.getAuthTag()),
      );
    },
    aesDecryptAsync: async (
      sealed: TestSealedData,
      key: TestEncryptionKey,
      options: { additionalData: Uint8Array },
    ) => {
      const decipher = createDecipheriv(
        "aes-256-gcm",
        Buffer.from(key.bytes),
        Buffer.from(sealed.nonce),
      );
      decipher.setAAD(Buffer.from(options.additionalData));
      decipher.setAuthTag(Buffer.from(sealed.authTag));
      return new Uint8Array(
        Buffer.concat([
          decipher.update(Buffer.from(sealed.encrypted)),
          decipher.final(),
        ]),
      );
    },
  };
});

jest.mock("@noble/hashes/pbkdf2.js", () => {
  const { pbkdf2Sync } = require("node:crypto");
  const { Buffer } = require("node:buffer");
  return {
    pbkdf2Async: jest.fn(
      async (
        _hash: unknown,
        passphrase: string,
        salt: Uint8Array,
        options: { dkLen: number; c: number },
      ) =>
        new Uint8Array(
          pbkdf2Sync(passphrase, Buffer.from(salt), 1, options.dkLen, "sha256"),
        ),
    ),
  };
});

jest.mock("@noble/hashes/sha2.js", () => ({ sha256: "sha256" }));

jest.mock("@/lib/db/client", () => ({
  createDatabaseSnapshot: jest.fn(),
  discardStagedDatabase: jest.fn(),
  replaceDatabaseWithValidatedStage: jest.fn(),
  validateStagedDatabase: jest.fn(),
  writeStagedDatabase: jest.fn(),
}));

const PASSPHRASE = "correct horse battery staple";
const DATABASE_KEY = "0123456789abcdef".repeat(4);
const DATABASE_BYTES = new Uint8Array([83, 81, 76, 67, 73, 84, 69]);
const STAGED_PATH = "/app/sloth_restore_test.sqlite";

function backupFiles(): Map<string, Uint8Array> {
  return jest.requireMock("expo-file-system").__mockFiles as Map<
    string,
    Uint8Array
  >;
}

function safFiles(): Map<string, Uint8Array> {
  return jest.requireMock("expo-file-system/legacy").__mockSafFiles as Map<
    string,
    Uint8Array
  >;
}

const SAF_DIRECTORY_URI = "content://backup-directory";
const SAF_FILE_URI = "content://backup-directory/sloth_backup.slothbackup";
const originalPlatformOS = Object.getOwnPropertyDescriptor(Platform, "OS");

function useAndroidPlatform() {
  Object.defineProperty(Platform, "OS", {
    configurable: true,
    value: "android",
  });
}

async function createBackup(): Promise<string> {
  jest.mocked(database.createDatabaseSnapshot).mockResolvedValue({
    databaseKey: DATABASE_KEY,
    databaseBytes: Uint8Array.from(DATABASE_BYTES),
  });
  return createEncryptedBackup(PASSPHRASE);
}

function replaceBackupBytes(uri: string, bytes: Uint8Array) {
  backupFiles().set(uri, Uint8Array.from(bytes));
}

function containsBytes(bytes: Uint8Array, value: Uint8Array): boolean {
  return bytes.some((_, offset) =>
    value.every((byte, index) => bytes[offset + index] === byte),
  );
}

beforeEach(() => {
  jest.clearAllMocks();
  backupFiles().clear();
  safFiles().clear();
  mockStagedBytes = null;
  jest
    .mocked(FileSystem.StorageAccessFramework.requestDirectoryPermissionsAsync)
    .mockResolvedValue({
      granted: true,
      directoryUri: SAF_DIRECTORY_URI,
    });
  jest
    .mocked(FileSystem.StorageAccessFramework.createFileAsync)
    .mockImplementation(async () => {
      safFiles().set(SAF_FILE_URI, new Uint8Array());
      return SAF_FILE_URI;
    });
  jest.mocked(FileSystem.readAsStringAsync).mockImplementation(async (uri) => {
    const bytes = backupFiles().get(uri);
    if (!bytes) throw new Error("Missing test file");
    return Buffer.from(bytes).toString("base64");
  });
  jest
    .mocked(FileSystem.writeAsStringAsync)
    .mockImplementation(async (uri, contents) => {
      safFiles().set(uri, Uint8Array.from(Buffer.from(contents, "base64")));
    });
  jest.mocked(FileSystem.deleteAsync).mockImplementation(async (uri) => {
    safFiles().delete(uri);
  });
  jest
    .mocked(database.writeStagedDatabase)
    .mockImplementation(async (bytes) => {
      mockStagedBytes = Uint8Array.from(bytes);
      return STAGED_PATH;
    });
  jest.mocked(database.validateStagedDatabase).mockResolvedValue(undefined);
  jest
    .mocked(database.replaceDatabaseWithValidatedStage)
    .mockResolvedValue(undefined);
  jest.mocked(database.discardStagedDatabase).mockResolvedValue(undefined);
});

afterEach(() => {
  if (originalPlatformOS) {
    Object.defineProperty(Platform, "OS", originalPlatformOS);
  } else {
    Reflect.deleteProperty(Platform, "OS");
  }
});

describe("portable encrypted backup", () => {
  it("saves the encrypted source bytes to SAF only when requested", async () => {
    useAndroidPlatform();
    const uri = await createBackup();
    const encryptedBytes = backupFiles().get(uri)!;

    expect(
      FileSystem.StorageAccessFramework.requestDirectoryPermissionsAsync,
    ).not.toHaveBeenCalled();
    expect(FileSystem.readAsStringAsync).not.toHaveBeenCalled();
    expect(
      FileSystem.StorageAccessFramework.createFileAsync,
    ).not.toHaveBeenCalled();
    expect(FileSystem.writeAsStringAsync).not.toHaveBeenCalled();

    await expect(saveEncryptedBackup(uri)).resolves.toBe(true);

    expect(FileSystem.readAsStringAsync).toHaveBeenCalledWith(uri, {
      encoding: FileSystem.EncodingType.Base64,
    });
    expect(FileSystem.writeAsStringAsync).toHaveBeenCalledWith(
      SAF_FILE_URI,
      Buffer.from(encryptedBytes).toString("base64"),
      { encoding: FileSystem.EncodingType.Base64 },
    );
    expect(
      jest.mocked(FileSystem.readAsStringAsync).mock.invocationCallOrder[0],
    ).toBeLessThan(
      jest.mocked(FileSystem.StorageAccessFramework.createFileAsync).mock
        .invocationCallOrder[0],
    );
    expect(safFiles().get(SAF_FILE_URI)).toEqual(encryptedBytes);
  });

  it("returns false without creating a file when directory access is denied", async () => {
    useAndroidPlatform();
    const uri = await createBackup();
    jest
      .mocked(
        FileSystem.StorageAccessFramework.requestDirectoryPermissionsAsync,
      )
      .mockResolvedValue({ granted: false });

    await expect(saveEncryptedBackup(uri)).resolves.toBe(false);

    expect(FileSystem.readAsStringAsync).not.toHaveBeenCalled();
    expect(
      FileSystem.StorageAccessFramework.createFileAsync,
    ).not.toHaveBeenCalled();
    expect(FileSystem.writeAsStringAsync).not.toHaveBeenCalled();
  });

  it("deletes the created SAF file when writing fails", async () => {
    useAndroidPlatform();
    const uri = await createBackup();
    jest
      .mocked(FileSystem.writeAsStringAsync)
      .mockRejectedValue(new Error("Could not write backup"));

    await expect(saveEncryptedBackup(uri)).rejects.toThrow(
      "Could not write backup",
    );

    expect(FileSystem.deleteAsync).toHaveBeenCalledWith(SAF_FILE_URI, {
      idempotent: true,
    });
    expect(safFiles().has(SAF_FILE_URI)).toBe(false);
  });

  it("creates a backup that restores its database and key with the same passphrase", async () => {
    const uri = await createBackup();
    const backupBytes = backupFiles().get(uri);

    expect(backupBytes).toBeDefined();
    expect(backupBytes?.slice(0, 8)).toEqual(
      new Uint8Array([83, 76, 79, 84, 72, 66, 75, 80]),
    );
    expect(
      jest.requireMock("@noble/hashes/pbkdf2.js").pbkdf2Async,
    ).toHaveBeenCalledWith("sha256", PASSPHRASE, expect.any(Uint8Array), {
      dkLen: 32,
      c: 600_000,
    });
    expect(
      containsBytes(
        backupBytes ?? new Uint8Array(),
        Uint8Array.from(PASSPHRASE, (character) => character.charCodeAt(0)),
      ),
    ).toBe(false);
    expect(
      containsBytes(
        backupBytes ?? new Uint8Array(),
        Uint8Array.from(DATABASE_KEY, (character) => character.charCodeAt(0)),
      ),
    ).toBe(false);

    await restoreFromBackup(uri, PASSPHRASE);

    expect(database.writeStagedDatabase).toHaveBeenCalledWith(
      expect.any(Uint8Array),
    );
    expect(mockStagedBytes).toEqual(DATABASE_BYTES);
    expect(database.validateStagedDatabase).toHaveBeenCalledWith(
      STAGED_PATH,
      DATABASE_KEY,
    );
    expect(database.replaceDatabaseWithValidatedStage).toHaveBeenCalledWith(
      STAGED_PATH,
      DATABASE_KEY,
    );
    expect(database.discardStagedDatabase).toHaveBeenCalledWith(STAGED_PATH);
  });

  it("rejects a wrong passphrase before staging any database bytes", async () => {
    const uri = await createBackup();

    await expect(
      restoreFromBackup(uri, "a different passphrase"),
    ).rejects.toThrow(
      "Passphrase is incorrect or backup authentication failed",
    );
    expect(database.writeStagedDatabase).not.toHaveBeenCalled();
    expect(database.replaceDatabaseWithValidatedStage).not.toHaveBeenCalled();
  });

  it("rejects truncated backups", async () => {
    const uri = await createBackup();
    const bytes = backupFiles().get(uri);
    expect(bytes).toBeDefined();
    replaceBackupBytes(uri, bytes!.slice(0, 24));

    await expect(restoreFromBackup(uri, PASSPHRASE)).rejects.toThrow(
      "Backup file is truncated or invalid",
    );
    expect(database.writeStagedDatabase).not.toHaveBeenCalled();
  });

  it("rejects modified ciphertext and unsupported envelope versions", async () => {
    const corruptUri = await createBackup();
    const corruptBytes = backupFiles().get(corruptUri)!;
    corruptBytes[43] ^= 0x01;
    replaceBackupBytes(corruptUri, corruptBytes);
    await expect(restoreFromBackup(corruptUri, PASSPHRASE)).rejects.toThrow(
      "Passphrase is incorrect or backup authentication failed",
    );

    const unsupportedUri = await createBackup();
    const unsupportedBytes = backupFiles().get(unsupportedUri)!;
    unsupportedBytes[8] = 2;
    replaceBackupBytes(unsupportedUri, unsupportedBytes);
    await expect(restoreFromBackup(unsupportedUri, PASSPHRASE)).rejects.toThrow(
      "Unsupported backup format version",
    );
    expect(database.writeStagedDatabase).not.toHaveBeenCalled();
  });

  it("does not replace live data when staged integrity or schema validation fails", async () => {
    const uri = await createBackup();
    jest
      .mocked(database.validateStagedDatabase)
      .mockRejectedValue(new Error("Backup database schema is not supported"));

    await expect(restoreFromBackup(uri, PASSPHRASE)).rejects.toThrow(
      "Backup database schema is not supported",
    );
    expect(database.replaceDatabaseWithValidatedStage).not.toHaveBeenCalled();
    expect(database.discardStagedDatabase).toHaveBeenCalledWith(STAGED_PATH);
  });
});
