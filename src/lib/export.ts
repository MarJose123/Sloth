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

import { File, Paths } from "expo-file-system";
import * as FileSystem from "expo-file-system/legacy";
import * as IntentLauncher from "expo-intent-launcher";
import { parseDateToEpochMs, formatLocalDate } from "@/lib/date";
import type { TransactionLedgerItem } from "@/types";
import { Platform, Share } from "react-native";

/**
 * Exports a CSV file and asks the user to choose where to share it (iOS) or
 * save it (Android).
 *
 * The export is entirely local — no data ever leaves the device except
 * through the user's explicit share or save action.
 *
 * @param transactions — Array of transaction ledger items to export.
 * @param accountLabel — Optional label included in the filename (e.g. "Checking").
 * @param dateRangeLabel — Optional date range label for the filename (e.g. "2024-01").
 * @returns The file URI of the exported CSV, or null if sharing/saving was cancelled.
 */

export interface ExportDateRange {
  start?: number;
  end?: number;
}

export function getExportDateRange(
  startDate: string,
  endDate: string,
): ExportDateRange | undefined {
  const start = parseExportDate(startDate);
  const endDay = parseExportDate(endDate);

  if (start !== undefined && endDay !== undefined && start > endDay) {
    throw new Error("Start date must be on or before end date.");
  }

  if (start === undefined && endDay === undefined) return undefined;

  const range: ExportDateRange = {};
  if (start !== undefined) range.start = start;
  if (endDay !== undefined) {
    const end = new Date(endDay);
    end.setDate(end.getDate() + 1);
    range.end = end.getTime();
  }
  return range;
}

function parseExportDate(value: string): number | undefined {
  const trimmed = value.trim();
  if (!trimmed) return undefined;
  if (!/^\d{4}-\d{2}-\d{2}$/.test(trimmed)) {
    throw new Error("Enter dates using YYYY-MM-DD.");
  }
  const timestamp = parseDateToEpochMs(trimmed);
  if (timestamp === null) throw new Error("Enter a valid calendar date.");
  return timestamp;
}

// ─── RFC 4180 field escaping ──────────────────────────────────────────────────

/**
 * Escapes a single CSV field per RFC 4180:
 * - Fields containing commas, quotes, or newlines are quoted.
 * - Embedded quotes are doubled ("").
 */
function escapeCsvField(value: string | number | null | undefined): string {
  if (value === null || value === undefined) return "";
  const str = String(value);
  if (
    str.includes(",") ||
    str.includes('"') ||
    str.includes("\n") ||
    str.includes("\r")
  ) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

/**
 * Builds a complete CSV string from transaction data.
 * Columns: Date, Merchant, Category, Account, Amount, Note, Source.
 */
export function buildCsvContent(
  transactions: readonly TransactionLedgerItem[],
): string {
  const header = [
    "Date",
    "Merchant",
    "Category",
    "Account",
    "Amount",
    "Note",
    "Source",
  ];

  const rows = transactions.map((tx) => {
    const date = formatLocalDate(new Date(tx.occurredAt));
    const amount = formatCentsForCsv(tx.amountCents);

    return [
      escapeCsvField(date),
      escapeCsvField(tx.merchant),
      escapeCsvField(tx.categoryName ?? ""),
      escapeCsvField(tx.accountName),
      escapeCsvField(amount),
      escapeCsvField(tx.note ?? ""),
      escapeCsvField(tx.source),
    ].join(",");
  });

  return [header.join(","), ...rows].join("\r\n");
}

/**
 * Generates a filename for the export.
 * Format: Sloth_export_{accountLabel}_{dateLabel}.csv
 */
export function buildExportFilename(
  accountLabel?: string,
  dateRangeLabel?: string,
): string {
  const parts = ["Sloth_export"];
  const accountPart = sanitizeFilenamePart(accountLabel);
  const datePart = sanitizeFilenamePart(dateRangeLabel);
  if (accountPart) parts.push(accountPart);
  if (datePart) parts.push(datePart);
  return `${parts.join("_")}.csv`;
}

function sanitizeFilenamePart(value?: string): string {
  return (value ?? "")
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-zA-Z0-9_-]+/g, "_")
    .replace(/_+/g, "_")
    .replace(/^[_-]+|[_-]+$/g, "")
    .slice(0, 48);
}

// ─── public API ───────────────────────────────────────────────────────────────

export async function exportTransactionsToCsv(
  transactions: TransactionLedgerItem[],
  accountLabel?: string,
  dateRangeLabel?: string,
): Promise<string | null> {
  const csvContent = buildCsvContent(transactions);
  const filename = buildExportFilename(accountLabel, dateRangeLabel);
  const cacheDir = Paths.cache;
  const file = new File(cacheDir, filename);

  await file.write(csvContent);

  if (Platform.OS === "android") {
    const result = await IntentLauncher.startActivityAsync(
      "android.intent.action.CREATE_DOCUMENT",
      {
        type: "text/csv",
        category: "android.intent.category.OPENABLE",
        extra: { "android.intent.extra.TITLE": filename },
      },
    );
    if (
      result.resultCode !== IntentLauncher.ResultCode.Success ||
      !result.data
    ) {
      return null;
    }
    await FileSystem.writeAsStringAsync(result.data, csvContent);
    return result.data;
  } else if (Platform.OS === "ios") {
    const result = await Share.share(
      { url: file.uri, title: "Export transactions" },
      { subject: "Sloth transaction export" },
    );
    if (result.action === Share.dismissedAction) return null;
  } else {
    throw new Error("File sharing is not supported on this platform.");
  }

  return file.uri;
}

/**
 * Formats cents as a dollar string for CSV output (no $ sign, no grouping).
 * e.g. -1840 → "-18.40", 150000 → "1500.00"
 */
export function formatCentsForCsv(cents: number): string {
  if (!Number.isSafeInteger(cents)) {
    throw new Error("Transaction amount must be safe integer cents.");
  }
  const absoluteCents = Math.abs(cents);
  const whole = Math.floor(absoluteCents / 100);
  const fraction = String(absoluteCents % 100).padStart(2, "0");
  return `${cents < 0 ? "-" : ""}${whole}.${fraction}`;
}
