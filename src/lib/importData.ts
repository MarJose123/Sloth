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

import type {
  AccountType,
  CategoryKind,
  InsertTransactionInput,
} from "@/types";
import { parseDateToEpochMs } from "@/lib/date";
import { ofxAmountToCents, ofxDateToEpochMs } from "@/lib/csvParser";

export type ImportField =
  "Date" | "Merchant" | "Amount" | "Category" | "Note" | "—";

interface ImportCategory {
  id: string;
  name: string;
  kind: CategoryKind;
}

interface PrepareImportTransactionsInput {
  accountId: string;
  rows: Record<string, string>[];
  fileType: "csv" | "ofx";
  columnMapping: Record<string, ImportField>;
  categories: ImportCategory[];
  accountType: AccountType;
}

export function prepareImportTransactions({
  accountId,
  rows,
  fileType,
  columnMapping,
  categories,
  accountType,
}: PrepareImportTransactionsInput): InsertTransactionInput[] {
  if (rows.length === 0)
    throw new Error("The selected file has no transactions");

  const mappedColumn = (field: ImportField) =>
    Object.keys(columnMapping).find(
      (column) => columnMapping[column] === field,
    );

  return rows.map((row, index) => {
    const rowNumber = index + 1;
    const date =
      fileType === "ofx"
        ? ofxDateToEpochMs(row.Date ?? "")
        : parseDateToEpochMs(row[mappedColumn("Date") ?? ""] ?? "");
    if (date === null) throw new Error(`Row ${rowNumber} has an invalid date`);

    const amountText =
      fileType === "ofx"
        ? (row.Amount ?? "")
        : (row[mappedColumn("Amount") ?? ""] ?? "");
    let amountCents = ofxAmountToCents(amountText);
    if (amountCents === null || amountCents === 0) {
      throw new Error(`Row ${rowNumber} has an invalid amount`);
    }

    if (fileType === "ofx") {
      const type = (row.Type ?? "").toUpperCase();
      if (
        [
          "DEBIT",
          "CHECK",
          "PAYMENT",
          "ATM",
          "POS",
          "FEE",
          "SRVCHG",
          "DIRECTDEBIT",
          "REPEATPMT",
        ].includes(type)
      ) {
        amountCents = -Math.abs(amountCents);
      } else if (["CREDIT", "DEP", "DIRECTDEP", "INT", "DIV"].includes(type)) {
        amountCents = Math.abs(amountCents);
      }
    }

    const expectedKind: CategoryKind =
      accountType === "loan" && amountCents > 0
        ? "loan-payment"
        : amountCents < 0
          ? "expense"
          : "income";
    if (accountType === "time-deposit" && amountCents < 0) {
      throw new Error(`Row ${rowNumber}: time deposits cannot have expenses`);
    }

    const categoryColumn =
      fileType === "csv" ? mappedColumn("Category") : undefined;
    const categoryName = categoryColumn
      ? (row[categoryColumn] ?? "").trim()
      : "";
    const category = categoryColumn
      ? categories.find(
          (item) =>
            item.name.trim().toLowerCase() === categoryName.toLowerCase() &&
            item.kind === expectedKind,
        )
      : categories.find((item) => item.kind === expectedKind);

    if (!category || category.kind !== expectedKind) {
      throw new Error(
        `Row ${rowNumber} has a missing or incompatible category`,
      );
    }

    const merchant =
      fileType === "ofx" ? row.Merchant : row[mappedColumn("Merchant") ?? ""];
    const note =
      fileType === "ofx" ? row.Memo : row[mappedColumn("Note") ?? ""];

    return {
      accountId,
      categoryId: category.id,
      merchant: merchant?.trim() || "Imported Transaction",
      amountCents,
      occurredAt: date,
      note: note?.trim() || undefined,
      source: "import",
    };
  });
}
