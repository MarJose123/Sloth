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

import type { TransactionLedgerItem } from "@/types";
import {
  buildCsvContent,
  buildExportFilename,
  exportTransactionsToCsv,
  formatCentsForCsv,
  getExportDateRange,
} from "@/lib/export";

const mockShare = jest.fn();
const mockWrite = jest.fn();
const mockWriteToUri = jest.fn();
const mockStartActivityAsync = jest.fn();
let mockPlatformOS = "ios";

jest.mock("expo-file-system", () => ({
  Paths: { cache: "file:///cache" },
  File: class {
    uri: string;

    constructor(_directory: string, filename: string) {
      this.uri = `file:///cache/${filename}`;
    }

    write = mockWrite;
  },
}));

jest.mock("expo-file-system/legacy", () => ({
  writeAsStringAsync: (...args: unknown[]) => mockWriteToUri(...args),
}));

jest.mock("expo-intent-launcher", () => ({
  ResultCode: { Success: -1 },
  startActivityAsync: (...args: unknown[]) => mockStartActivityAsync(...args),
}));

jest.mock("react-native", () => {
  return {
    Platform: {
      get OS() {
        return mockPlatformOS;
      },
    },
    Share: {
      dismissedAction: "dismissedAction",
      share: (...args: unknown[]) => mockShare(...args),
    },
  };
});

const transaction: TransactionLedgerItem = {
  id: "tx-1",
  merchant: "Cafe",
  amountCents: -1234,
  occurredAt: new Date(2025, 0, 1, 1).getTime(),
  createdAt: 0,
  accountId: "account-1",
  accountName: "Wallet",
  categoryName: "Dining",
  categoryIcon: "🍽",
  categoryKind: "expense",
  note: null,
  source: "manual",
};

beforeEach(() => {
  jest.clearAllMocks();
  mockPlatformOS = "ios";
  mockShare.mockResolvedValue({ action: "sharedAction" });
  mockWrite.mockResolvedValue(undefined);
  mockWriteToUri.mockResolvedValue(undefined);
  mockStartActivityAsync.mockResolvedValue({
    resultCode: -1,
    data: "content://sloth/export.csv",
  });
});

describe("buildCsvContent", () => {
  it("returns the header for an empty export", () => {
    expect(buildCsvContent([])).toBe(
      "Date,Merchant,Category,Account,Amount,Note,Source",
    );
  });

  it("escapes commas, quotes, and embedded newlines using RFC 4180 records", () => {
    const csv = buildCsvContent([
      {
        ...transaction,
        merchant: 'Cafe, "Blue"\nMarket',
        note: "line 1\r\nline 2",
      },
    ]);

    expect(csv).toBe(
      'Date,Merchant,Category,Account,Amount,Note,Source\r\n2025-01-01,"Cafe, ""Blue""\nMarket",Dining,Wallet,-12.34,"line 1\r\nline 2",manual',
    );
  });

  it("formats transaction dates using the local calendar day", () => {
    const previousTimezone = process.env.TZ;
    process.env.TZ = "Asia/Manila";
    try {
      const localMorning = new Date(2025, 0, 1, 1).getTime();
      expect(
        buildCsvContent([{ ...transaction, occurredAt: localMorning }]),
      ).toContain("2025-01-01,Cafe");
    } finally {
      if (previousTimezone === undefined) delete process.env.TZ;
      else process.env.TZ = previousTimezone;
    }
  });
});

describe("getExportDateRange", () => {
  it("turns an inclusive end date into the next local midnight", () => {
    const range = getExportDateRange("2025-02-28", "2025-03-01");

    expect(range).toEqual({
      start: new Date(2025, 1, 28).getTime(),
      end: new Date(2025, 2, 2).getTime(),
    });
  });

  it("includes the full end date up to, but not including, next local midnight", () => {
    const range = getExportDateRange("2025-03-09", "2025-03-09");

    expect(range?.start).toBe(new Date(2025, 2, 9).getTime());
    expect(range?.end).toBe(new Date(2025, 2, 10).getTime());
  });

  it("supports one-sided ranges and rejects invalid or reversed dates", () => {
    expect(getExportDateRange("2025-01-01", "")).toEqual({
      start: new Date(2025, 0, 1).getTime(),
    });
    expect(() => getExportDateRange("2025-02-30", "")).toThrow(
      "Enter a valid calendar date.",
    );
    expect(() => getExportDateRange("2025-02-02", "2025-02-01")).toThrow(
      "Start date must be on or before end date.",
    );
  });
});

describe("CSV formatting and sharing", () => {
  it("formats signed integer cents without floating-point rounding", () => {
    expect(formatCentsForCsv(-1840)).toBe("-18.40");
    expect(formatCentsForCsv(150001)).toBe("1500.01");
    expect(() => formatCentsForCsv(1.5)).toThrow(
      "Transaction amount must be safe integer cents.",
    );
  });

  it("sanitizes account and date labels before using them in a filename", () => {
    expect(buildExportFilename("../../Finance/📁", "../2025/01")).toBe(
      "Sloth_export_Finance_2025_01.csv",
    );
  });

  it("shares the file URL without putting transaction content in the message", async () => {
    await exportTransactionsToCsv(
      [{ ...transaction, merchant: "PRIVATE MERCHANT" }],
      "Wallet",
    );

    const [content] = mockShare.mock.calls[0] as [Record<string, string>];
    expect(content.url).toBe("file:///cache/Sloth_export_Wallet.csv");
    expect(content).not.toHaveProperty("message");
    expect(JSON.stringify(content)).not.toContain("PRIVATE MERCHANT");
  });

  it("returns null when the iOS share sheet is dismissed", async () => {
    mockShare.mockResolvedValue({ action: "dismissedAction" });

    await expect(exportTransactionsToCsv([transaction])).resolves.toBeNull();
  });

  it("opens Android's save picker and writes the CSV to the selected document", async () => {
    mockPlatformOS = "android";

    const uri = await exportTransactionsToCsv([transaction]);

    expect(mockStartActivityAsync).toHaveBeenCalledWith(
      "android.intent.action.CREATE_DOCUMENT",
      {
        type: "text/csv",
        category: "android.intent.category.OPENABLE",
        extra: { "android.intent.extra.TITLE": "Sloth_export.csv" },
      },
    );
    expect(mockWriteToUri).toHaveBeenCalledWith(
      "content://sloth/export.csv",
      expect.stringContaining("Cafe"),
    );
    expect(uri).toBe("content://sloth/export.csv");
    expect(mockShare).not.toHaveBeenCalled();
  });

  it("returns null when Android's save picker is cancelled", async () => {
    mockPlatformOS = "android";
    mockStartActivityAsync.mockResolvedValue({ resultCode: 0 });

    await expect(exportTransactionsToCsv([transaction])).resolves.toBeNull();
    expect(mockWriteToUri).not.toHaveBeenCalled();
  });
});
