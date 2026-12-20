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
import { File, Paths } from "expo-file-system";
import * as FileSystem from "expo-file-system/legacy";
import { pbkdf2Async } from "@noble/hashes/pbkdf2.js";
import { sha256 } from "@noble/hashes/sha2.js";
import { Platform, Share } from "react-native";
import {
  createDatabaseSnapshot,
  discardStagedDatabase,
  replaceDatabaseWithValidatedStage,
  validateStagedDatabase,
  writeStagedDatabase,
} from "@/lib/db/client";

/**
 * Encrypted backup and restore for the SQLCipher database.
 *
 * The SQLCipher file and its key are encrypted together with a passphrase.
 * The passphrase is never persisted. The archive is binary and versioned;
 * its complete header is authenticated as AES-GCM additional data.
 */

const MAGIC = new Uint8Array([83, 76, 79, 84, 72, 66, 75, 80]); // SLOTHBKP
const FORMAT_VERSION = 1;
const KDF_ID_PBKDF2_SHA256 = 1;
const CIPHER_ID_AES_256_GCM = 1;
// Version 1 fixes the work factor to prevent attacker-controlled KDF costs.
const PBKDF2_ITERATIONS = 600_000;
const SALT_BYTES = 16;
const NONCE_BYTES = 12;
const TAG_BYTES = 16;
const DB_KEY_BYTES = 64;
const HEADER_BYTES = MAGIC.length + 1 + 1 + 1 + 4 + SALT_BYTES + NONCE_BYTES;
const MAX_BACKUP_BYTES = 128 * 1024 * 1024;

function concatenate(...parts: Uint8Array[]): Uint8Array {
  const result = new Uint8Array(
    parts.reduce((total, part) => total + part.byteLength, 0),
  );
  let offset = 0;
  for (const part of parts) {
    result.set(part, offset);
    offset += part.byteLength;
  }
  return result;
}

function encodeIterations(iterations: number): Uint8Array {
  return new Uint8Array([
    (iterations >>> 24) & 0xff,
    (iterations >>> 16) & 0xff,
    (iterations >>> 8) & 0xff,
    iterations & 0xff,
  ]);
}

function readIterations(bytes: Uint8Array, offset: number): number {
  return (
    ((bytes[offset] << 24) |
      (bytes[offset + 1] << 16) |
      (bytes[offset + 2] << 8) |
      bytes[offset + 3]) >>>
    0
  );
}

function createHeader(salt: Uint8Array, nonce: Uint8Array): Uint8Array {
  return concatenate(
    MAGIC,
    new Uint8Array([
      FORMAT_VERSION,
      KDF_ID_PBKDF2_SHA256,
      CIPHER_ID_AES_256_GCM,
    ]),
    encodeIterations(PBKDF2_ITERATIONS),
    salt,
    nonce,
  );
}

async function deriveKey(passphrase: string, salt: Uint8Array) {
  return pbkdf2Async(sha256, passphrase, salt, {
    dkLen: 32,
    c: PBKDF2_ITERATIONS,
  });
}

function encodeDatabaseKey(key: string): Uint8Array {
  if (!/^[\da-f]{64}$/i.test(key)) {
    throw new Error("Database encryption key is invalid");
  }
  return new Uint8Array(
    Array.from(key, (character) => character.charCodeAt(0)),
  );
}

async function encryptPayload(
  passphrase: string,
  databaseKey: string,
  databaseBytes: Uint8Array,
): Promise<Uint8Array> {
  const salt = await Crypto.getRandomBytesAsync(SALT_BYTES);
  const nonce = await Crypto.getRandomBytesAsync(NONCE_BYTES);
  const header = createHeader(salt, nonce);
  const plaintext = concatenate(encodeDatabaseKey(databaseKey), databaseBytes);
  const derivedKey = await deriveKey(passphrase, salt);
  try {
    const key = await Crypto.AESEncryptionKey.import(derivedKey);
    const sealed = await Crypto.aesEncryptAsync(plaintext, key, {
      nonce: { bytes: nonce },
      tagLength: TAG_BYTES,
      additionalData: header,
    });
    const ciphertext = await sealed.ciphertext({ encoding: "bytes" });
    const tag = await sealed.tag("bytes");
    return concatenate(header, ciphertext, tag);
  } finally {
    plaintext.fill(0);
    derivedKey.fill(0);
  }
}

function parseHeader(bytes: Uint8Array) {
  if (bytes.byteLength < HEADER_BYTES + TAG_BYTES + DB_KEY_BYTES + 1) {
    throw new Error("Backup file is truncated or invalid");
  }
  if (!MAGIC.every((value, index) => bytes[index] === value)) {
    throw new Error("Unsupported backup format");
  }
  if (bytes[8] !== FORMAT_VERSION) {
    throw new Error("Unsupported backup format version");
  }
  if (
    bytes[9] !== KDF_ID_PBKDF2_SHA256 ||
    bytes[10] !== CIPHER_ID_AES_256_GCM
  ) {
    throw new Error("Unsupported backup encryption format");
  }
  if (readIterations(bytes, 11) !== PBKDF2_ITERATIONS) {
    throw new Error("Unsupported backup key derivation settings");
  }

  return {
    header: bytes.slice(0, HEADER_BYTES),
    salt: bytes.slice(15, 15 + SALT_BYTES),
    nonce: bytes.slice(15 + SALT_BYTES, HEADER_BYTES),
    ciphertext: bytes.slice(HEADER_BYTES, bytes.byteLength - TAG_BYTES),
    tag: bytes.slice(bytes.byteLength - TAG_BYTES),
  };
}

async function decryptPayload(
  passphrase: string,
  backupBytes: Uint8Array,
): Promise<{ databaseKey: string; databaseBytes: Uint8Array }> {
  const { header, salt, nonce, ciphertext, tag } = parseHeader(backupBytes);
  const derivedKey = await deriveKey(passphrase, salt);
  let plaintext: Uint8Array;
  try {
    const key = await Crypto.AESEncryptionKey.import(derivedKey);
    const sealed = Crypto.AESSealedData.fromParts(nonce, ciphertext, tag);
    plaintext = await Crypto.aesDecryptAsync(sealed, key, {
      additionalData: header,
    });
  } catch {
    throw new Error("Passphrase is incorrect or backup authentication failed");
  } finally {
    derivedKey.fill(0);
  }

  try {
    const databaseKey = String.fromCharCode(
      ...plaintext.slice(0, DB_KEY_BYTES),
    );
    if (!/^[\da-f]{64}$/i.test(databaseKey)) {
      throw new Error("Backup payload is invalid");
    }
    const databaseBytes = plaintext.slice(DB_KEY_BYTES);
    if (databaseBytes.byteLength === 0) {
      throw new Error("Backup payload is invalid");
    }
    return { databaseKey, databaseBytes };
  } finally {
    plaintext.fill(0);
  }
}

export async function createEncryptedBackup(
  passphrase: string,
): Promise<string> {
  if (passphrase.length < 12) {
    throw new Error("Use a passphrase with at least 12 characters");
  }
  const { databaseKey, databaseBytes } = await createDatabaseSnapshot();
  const output = new File(
    Paths.cache,
    `sloth_backup_${Date.now()}.slothbackup`,
  );
  if (
    databaseBytes.byteLength + HEADER_BYTES + TAG_BYTES + DB_KEY_BYTES >
    MAX_BACKUP_BYTES
  ) {
    databaseBytes.fill(0);
    throw new Error("Database is too large to back up on this device");
  }

  try {
    const encryptedBytes = await encryptPayload(
      passphrase,
      databaseKey,
      databaseBytes,
    );
    output.create();
    await output.write(encryptedBytes);
    encryptedBytes.fill(0);
    return output.uri;
  } catch (error) {
    if (output.exists) output.delete();
    throw error;
  } finally {
    databaseBytes.fill(0);
  }
}

export async function saveEncryptedBackup(uri: string): Promise<boolean> {
  if (Platform.OS === "android") {
    const permission =
      await FileSystem.StorageAccessFramework.requestDirectoryPermissionsAsync();
    if (!permission.granted) return false;
    const contents = await FileSystem.readAsStringAsync(uri, {
      encoding: FileSystem.EncodingType.Base64,
    });
    const filename = `sloth_backup_${Date.now()}.slothbackup`;
    const destination = await FileSystem.StorageAccessFramework.createFileAsync(
      permission.directoryUri,
      filename,
      "application/octet-stream",
    );
    try {
      await FileSystem.writeAsStringAsync(destination, contents, {
        encoding: FileSystem.EncodingType.Base64,
      });
      return true;
    } catch (error) {
      await FileSystem.deleteAsync(destination, { idempotent: true });
      throw error;
    }
  }
  if (Platform.OS === "ios") {
    const result = await Share.share(
      { url: uri, title: "Sloth encrypted backup" },
      { subject: "Sloth encrypted backup" },
    );
    return result.action !== Share.dismissedAction;
  }
  throw new Error("Saving backups is not supported on this platform");
}

export async function restoreFromBackup(
  uri: string,
  passphrase: string,
): Promise<void> {
  if (!passphrase) throw new Error("Enter the backup passphrase");
  const backupFile = new File(uri);
  if (
    !backupFile.exists ||
    !backupFile.size ||
    backupFile.size > MAX_BACKUP_BYTES
  ) {
    throw new Error("Backup file is missing, empty, or too large");
  }
  const backupBytes = await backupFile.bytes();
  if (backupBytes.byteLength > MAX_BACKUP_BYTES) {
    throw new Error("Backup file is too large");
  }
  const payload = await decryptPayload(passphrase, backupBytes);
  let stagedPath: string | null = null;
  try {
    stagedPath = await writeStagedDatabase(payload.databaseBytes);
    await validateStagedDatabase(stagedPath, payload.databaseKey);
    await replaceDatabaseWithValidatedStage(stagedPath, payload.databaseKey);
  } finally {
    payload.databaseBytes.fill(0);
    if (stagedPath) {
      try {
        await discardStagedDatabase(stagedPath);
      } catch {
        // Keep the restore error as the reported failure.
      }
    }
  }
}
