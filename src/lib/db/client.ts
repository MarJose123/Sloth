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

import { open, type DB } from "@op-engineering/op-sqlite";
import { File } from "expo-file-system";
import {
  getDbEncryptionKey,
  getOrCreateDbEncryptionKey,
  restoreDbEncryptionKey,
  setDbEncryptionKey,
} from "./key";
import { runMigrations } from "./migrations";

let dbInstance: DB | null = null;
let initPromise: Promise<DB> | null = null;
const MAX_SUPPORTED_SCHEMA_VERSION = 9;

/**
 * Lazily opens the single app-wide DB connection. Per op-sqlite guidance,
 * exactly one connection should exist for the app's lifetime — callers
 * should import `getDb()`, never call `open()` directly elsewhere.
 */
export async function getDb(): Promise<DB> {
  if (dbInstance) return dbInstance;
  if (!initPromise) {
    initPromise = (async () => {
      let db: DB | null = null;
      try {
        const encryptionKey = await getOrCreateDbEncryptionKey();

        db = open({
          name: "sloth.sqlite",
          encryptionKey,
        });

        await runMigrations(db);

        dbInstance = db;
        return db;
      } catch (error) {
        try {
          await db?.closeAsync();
        } catch {
          // Keep the initialization error as the reported failure.
        }
        throw error;
      }
    })();
  }

  try {
    return await initPromise;
  } catch (error) {
    initPromise = null;
    throw error;
  }
}

function toFileUri(path: string): string {
  if (path.startsWith("file://")) return path;
  return `file://${path.startsWith("/") ? "" : "/"}${path}`;
}

function getPathParts(path: string): { directory: string; filename: string } {
  const separator = path.lastIndexOf("/");
  if (separator <= 0 || separator === path.length - 1) {
    throw new Error("Could not locate the database file");
  }
  return {
    directory: path.slice(0, separator),
    filename: path.slice(separator + 1),
  };
}

function databaseSiblingPath(databasePath: string, filename: string): string {
  const { directory } = getPathParts(databasePath);
  return `${directory}/${filename}`;
}

function rowValues(rows: Record<string, unknown>[]): string[] {
  return rows.flatMap((row) =>
    Object.values(row).map((value) => String(value).toLowerCase()),
  );
}

async function assertCipherIntegrity(db: DB): Promise<void> {
  const { rows } = await db.execute("PRAGMA cipher_integrity_check;");
  if (rowValues(rows).some((value) => value !== "ok")) {
    throw new Error("Backup database encryption integrity check failed");
  }
}

async function assertSqliteIntegrity(db: DB): Promise<void> {
  const { rows } = await db.execute("PRAGMA integrity_check;");
  const results = rowValues(rows);
  if (results.length !== 1 || results[0] !== "ok") {
    throw new Error("Backup database integrity check failed");
  }
}

async function assertCurrentSchema(db: DB): Promise<void> {
  await db.execute(
    "SELECT id, name, type, starting_balance, logo_key, color_hex, created_at, archived_at, interest_rate_bps, placement_term_months, interest_payout, note FROM accounts LIMIT 0;",
  );
  await db.execute(
    "SELECT id, name, icon, color_hex, kind, created_at, archived_at FROM categories LIMIT 0;",
  );
  await db.execute(
    "SELECT id, account_id, category_id, merchant, amount_cents, occurred_at, note, source, created_at FROM transactions LIMIT 0;",
  );
  await db.execute("SELECT key, value FROM settings LIMIT 0;");
}

async function checkpointDatabase(db: DB): Promise<void> {
  const { rows } = await db.execute("PRAGMA wal_checkpoint(TRUNCATE);");
  const busy = Number(rows[0]?.busy ?? 0);
  if (busy !== 0) throw new Error("The database is busy; try again shortly");
}

export async function closeDbPreserving(): Promise<void> {
  if (initPromise) await initPromise;
  const db = dbInstance;
  if (!db) return;
  await db.closeAsync();
  if (dbInstance === db) {
    dbInstance = null;
    initPromise = null;
  }
}

export async function createDatabaseSnapshot(): Promise<{
  databaseKey: string;
  databaseBytes: Uint8Array;
}> {
  const db = await getDb();
  const databaseKey = await getDbEncryptionKey();
  if (!databaseKey) throw new Error("Database encryption key is unavailable");
  const databasePath = db.getDbPath();

  await checkpointDatabase(db);
  await closeDbPreserving();
  try {
    const databaseFile = new File(toFileUri(databasePath));
    if (!databaseFile.exists || databaseFile.size === 0) {
      throw new Error("Could not read the database file");
    }
    return { databaseKey, databaseBytes: await databaseFile.bytes() };
  } finally {
    await getDb();
  }
}

export async function writeStagedDatabase(
  databaseBytes: Uint8Array,
): Promise<string> {
  const databasePath = (await getDb()).getDbPath();
  const stagedPath = databaseSiblingPath(
    databasePath,
    `sloth_restore_${Date.now()}_${Math.random().toString(36).slice(2)}.sqlite`,
  );
  const stagedFile = new File(toFileUri(stagedPath));
  if (stagedFile.exists)
    throw new Error("Could not create a restore staging file");
  stagedFile.create();
  try {
    await stagedFile.write(databaseBytes);
    return stagedPath;
  } catch (error) {
    if (stagedFile.exists) stagedFile.delete();
    throw error;
  }
}

export async function discardStagedDatabase(stagedPath: string): Promise<void> {
  const stagedFile = new File(toFileUri(stagedPath));
  if (stagedFile.exists) stagedFile.delete();
}

export async function validateStagedDatabase(
  stagedPath: string,
  encryptionKey: string,
): Promise<void> {
  const { directory, filename } = getPathParts(stagedPath);
  const stagedDb = open({
    name: filename,
    location: directory,
    encryptionKey,
    failOnCreate: true,
  });
  let valid = false;
  try {
    await assertCipherIntegrity(stagedDb);
    await assertSqliteIntegrity(stagedDb);
    const { rows } = await stagedDb.execute("PRAGMA user_version;");
    const schemaVersion = Number(rows[0]?.user_version);
    if (
      !Number.isInteger(schemaVersion) ||
      schemaVersion < 1 ||
      schemaVersion > MAX_SUPPORTED_SCHEMA_VERSION
    ) {
      throw new Error("Backup database schema is not supported");
    }
    if (schemaVersion < MAX_SUPPORTED_SCHEMA_VERSION) {
      await runMigrations(stagedDb);
    }
    const { rows: migratedRows } = await stagedDb.execute(
      "PRAGMA user_version;",
    );
    if (
      Number(migratedRows[0]?.user_version) !== MAX_SUPPORTED_SCHEMA_VERSION
    ) {
      throw new Error("Backup database schema is not supported");
    }
    await assertCurrentSchema(stagedDb);
    await assertCipherIntegrity(stagedDb);
    await assertSqliteIntegrity(stagedDb);
    valid = true;
  } finally {
    try {
      await stagedDb.closeAsync();
    } finally {
      if (!valid) await discardStagedDatabase(stagedPath);
    }
  }
}

export async function replaceDatabaseWithValidatedStage(
  stagedPath: string,
  encryptionKey: string,
): Promise<void> {
  if (!/^[\da-f]{64}$/i.test(encryptionKey)) {
    throw new Error("Invalid database encryption key");
  }

  const currentDb = await getDb();
  const databasePath = currentDb.getDbPath();
  const liveParts = getPathParts(databasePath);
  const stagedParts = getPathParts(stagedPath);
  if (liveParts.directory !== stagedParts.directory) {
    throw new Error("Restore staging file is not beside the live database");
  }

  const previousKey = await getDbEncryptionKey();
  if (!previousKey) throw new Error("Database encryption key is unavailable");

  const liveFile = new File(toFileUri(databasePath));
  const stagedFile = new File(toFileUri(stagedPath));
  const rollbackPath = databaseSiblingPath(
    databasePath,
    `sloth_rollback_${Date.now()}_${Math.random().toString(36).slice(2)}.sqlite`,
  );
  const rollbackFile = new File(toFileUri(rollbackPath));
  if (!liveFile.exists || !stagedFile.exists || rollbackFile.exists) {
    throw new Error("Could not safely prepare the database replacement");
  }

  await checkpointDatabase(currentDb);
  await closeDbPreserving();

  let rollbackCreated = false;
  let liveReplaced = false;
  try {
    await liveFile.copy(rollbackFile);
    rollbackCreated = true;
    liveFile.delete();
    liveReplaced = true;
    await stagedFile.copy(liveFile);
    await setDbEncryptionKey(encryptionKey);

    const restoredDb = await getDb();
    await assertCipherIntegrity(restoredDb);
    await assertSqliteIntegrity(restoredDb);
    await assertCurrentSchema(restoredDb);
    rollbackFile.delete();
  } catch (error) {
    let recoveryError: unknown;
    try {
      await closeDbPreserving();
      if (liveReplaced && rollbackCreated) {
        if (liveFile.exists) liveFile.delete();
        await rollbackFile.copy(liveFile);
      }
      await restoreDbEncryptionKey(previousKey);
      await getDb();
      if (rollbackCreated && rollbackFile.exists) {
        try {
          rollbackFile.delete();
        } catch {
          // Keep the original database and key usable if cleanup is unavailable.
        }
      }
    } catch (restoreError) {
      recoveryError = restoreError;
    }
    if (recoveryError) {
      throw new Error(
        "Restore failed and automatic database recovery could not complete. Keep the app open and contact support.",
      );
    }
    throw error;
  }
}

/** For an explicit "erase all data" settings action only. */
export async function closeAndDeleteDb(): Promise<void> {
  if (initPromise) await initPromise;
  const db = dbInstance;
  if (!db) return;
  await db.closeAsync();
  db.delete();
  dbInstance = null;
  initPromise = null;
}
