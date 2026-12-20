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

import { useState } from "react";
import { listTransactionsForExport } from "@/lib/db/repositories/transactions";
import { exportTransactionsToCsv, getExportDateRange } from "@/lib/export";

export function useExportTransactions() {
  const [isExporting, setIsExporting] = useState(false);

  const exportTransactions = async (input: {
    accountId: string | null;
    accountLabel?: string;
    startDate: string;
    endDate: string;
  }): Promise<number | null> => {
    setIsExporting(true);
    try {
      const range = getExportDateRange(input.startDate, input.endDate);
      const transactions = await listTransactionsForExport(
        input.accountId ?? undefined,
        range,
      );
      if (transactions.length === 0) return 0;

      const dateRangeLabel =
        input.startDate.trim() || input.endDate.trim()
          ? `${input.startDate.trim() || "beginning"}_to_${input.endDate.trim() || "latest"}`
          : undefined;
      const uri = await exportTransactionsToCsv(
        transactions,
        input.accountLabel,
        dateRangeLabel,
      );
      if (uri === null) return null;
      return transactions.length;
    } finally {
      setIsExporting(false);
    }
  };

  return { isExporting, exportTransactions };
}
