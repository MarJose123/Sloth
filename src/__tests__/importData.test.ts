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

import { prepareImportTransactions } from "@/lib/importData";

const categories = [
  { id: "expense-id", name: "Groceries", kind: "expense" as const },
  { id: "income-id", name: "Salary", kind: "income" as const },
  { id: "loan-id", name: "Loan payment", kind: "loan-payment" as const },
];

describe("prepareImportTransactions", () => {
  it("uses the mapped CSV category and preserves income direction", () => {
    const [transaction] = prepareImportTransactions({
      accountId: "acc-1",
      rows: [
        {
          Date: "2025-01-15",
          Description: "Payday",
          Amount: "1500.00",
          Kind: "Salary",
        },
      ],
      fileType: "csv",
      columnMapping: {
        Date: "Date",
        Description: "Merchant",
        Amount: "Amount",
        Kind: "Category",
      },
      categories,
      accountType: "savings",
    });

    expect(transaction).toMatchObject({
      categoryId: "income-id",
      merchant: "Payday",
      amountCents: 150000,
      occurredAt: new Date(2025, 0, 15).getTime(),
    });
  });

  it("uses OFX transaction type and routes loan credits to loan payments", () => {
    const [transaction] = prepareImportTransactions({
      accountId: "acc-1",
      rows: [
        {
          Date: "20250115",
          Merchant: "Payment",
          Amount: "125.00",
          Type: "CREDIT",
        },
      ],
      fileType: "ofx",
      columnMapping: {},
      categories,
      accountType: "loan",
    });

    expect(transaction).toMatchObject({
      categoryId: "loan-id",
      amountCents: 12500,
    });
  });

  it("rejects invalid dates, amounts, and incompatible mapped categories", () => {
    const base = {
      accountId: "acc-1",
      fileType: "csv" as const,
      columnMapping: {
        Date: "Date" as const,
        Merchant: "Merchant" as const,
        Amount: "Amount" as const,
        Category: "Category" as const,
      },
      categories,
      accountType: "savings" as const,
    };

    expect(() =>
      prepareImportTransactions({
        ...base,
        rows: [
          {
            Date: "2025-02-30",
            Merchant: "Bad date",
            Amount: "1.00",
            Category: "Groceries",
          },
        ],
      }),
    ).toThrow(/date/i);
    expect(() =>
      prepareImportTransactions({
        ...base,
        rows: [
          {
            Date: "2025-01-15",
            Merchant: "Bad amount",
            Amount: "2oops",
            Category: "Groceries",
          },
        ],
      }),
    ).toThrow(/amount/i);
    expect(() =>
      prepareImportTransactions({
        ...base,
        rows: [
          {
            Date: "2025-01-15",
            Merchant: "Wrong category",
            Amount: "2.00",
            Category: "Groceries",
          },
        ],
      }),
    ).toThrow(/category/i);
  });
});
