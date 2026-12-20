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

import { useState, useEffect } from "react";
import { ScrollView, Text, View } from "react-native";
import { Button } from "heroui-native/button";
import { router } from "expo-router";
import Animated, { FadeInDown } from "react-native-reanimated";
import * as DocumentPicker from "expo-document-picker";
import { File } from "expo-file-system";
import { Lucide } from "@react-native-vector-icons/lucide";
import {
  ArrowRightIcon,
  ChevronRightIcon,
} from "@/components/navigation/icons";
import { useColors } from "@/theme/ThemeContext";
import { onAccountSelected } from "@/lib/selectionBus";
import { useToast } from "@/hooks/useToast";
import { parseCsv, parseOfx } from "@/lib/csvParser";
import { useAccountsData } from "@/hooks/useAccountsData";
import { insertTransactionsAtomically } from "@/lib/db/repositories/transactions";
import { listAllCategories } from "@/lib/db/repositories/categories";
import { prepareImportTransactions, type ImportField } from "@/lib/importData";

// ─── types ────────────────────────────────────────────────────────────────────

interface ParsedFile {
  name: string;
  rowCount: number;
  columns: string[];
  preview: Record<string, string>[];
  rawRows: Record<string, string>[];
  type: "csv" | "ofx";
}

// ─── column mapping helpers ───────────────────────────────────────────────────

const MAX_IMPORT_SIZE_BYTES = 5 * 1024 * 1024;
const MAX_IMPORT_ROWS = 10_000;

const DEFAULT_MAPPING: Record<string, ImportField> = {
  "Trans. Date": "Date",
  Date: "Date",
  Description: "Merchant",
  Merchant: "Merchant",
  Amount: "Amount",
  Category: "Category",
};

// ─── screen ───────────────────────────────────────────────────────────────────

/**
 * CSV / OFX import screen — Screen 14.
 *
 * Uses `expo-document-picker` for file selection and `csvParser.ts`
 * for parsing content locally on-device.
 */
export default function ImportScreen() {
  const colors = useColors();
  const toast = useToast();
  const { state: accountsState } = useAccountsData();

  const [parsedFile, setParsedFile] = useState<ParsedFile | null>(null);
  const [selectedAccountId, setSelectedAccountId] = useState<string | null>(
    null,
  );
  const [columnMapping, setColumnMapping] =
    useState<Record<string, ImportField>>(DEFAULT_MAPPING);
  const [isImporting, setIsImporting] = useState(false);

  // ── Picker sheet subscriptions ──
  useEffect(() => {
    const unsubAccount = onAccountSelected.subscribe((id) => {
      setSelectedAccountId(id);
    });
    return () => {
      unsubAccount();
    };
  }, []);

  const handlePickFile = async () => {
    try {
      const result = await DocumentPicker.getDocumentAsync({
        type: [
          "text/csv",
          "text/comma-separated-values",
          "application/vnd.ms-excel",
          "application/x-ofx",
          "application/ofx",
        ],
        copyToCacheDirectory: true,
      });

      if (result.canceled) return;

      const file = result.assets[0];
      const selectedFile = new File(file.uri);
      const fileSize = file.size ?? selectedFile.size;
      if (fileSize > MAX_IMPORT_SIZE_BYTES) {
        throw new Error("Choose a file smaller than 5 MB.");
      }
      const content = await selectedFile.text();
      const fileName = file.name.toLowerCase();

      if (fileName.endsWith(".csv")) {
        const { headers, rows } = parseCsv(content);
        if (rows.length > MAX_IMPORT_ROWS) {
          throw new Error("Imports are limited to 10,000 rows.");
        }
        setParsedFile({
          name: file.name,
          rowCount: rows.length,
          columns: headers,
          preview: rows.slice(0, 3),
          rawRows: rows,
          type: "csv",
        });

        // Try to auto-map common headers
        const newMapping = { ...DEFAULT_MAPPING };
        headers.forEach((h) => {
          if (h.toLowerCase().includes("date")) newMapping[h] = "Date";
          if (
            h.toLowerCase().includes("desc") ||
            h.toLowerCase().includes("merch")
          )
            newMapping[h] = "Merchant";
          if (h.toLowerCase().includes("amount")) newMapping[h] = "Amount";
        });
        setColumnMapping(newMapping);
      } else if (fileName.endsWith(".ofx") || fileName.endsWith(".qfx")) {
        const transactions = parseOfx(content);
        if (transactions.length > MAX_IMPORT_ROWS) {
          throw new Error("Imports are limited to 10,000 rows.");
        }
        const rows = transactions.map((t) => ({
          Date: t.datePosted,
          Merchant: t.name,
          Amount: t.amount,
          Memo: t.memo,
          Type: t.type,
        }));

        setParsedFile({
          name: file.name,
          rowCount: rows.length,
          columns: ["Date", "Merchant", "Amount", "Memo"],
          preview: rows.slice(0, 3),
          rawRows: rows,
          type: "ofx",
        });
        setColumnMapping({
          Date: "Date",
          Merchant: "Merchant",
          Amount: "Amount",
          Memo: "Note",
        });
      } else {
        toast.error("Unsupported format", {
          description: "Please choose a .csv or .ofx file.",
        });
      }
    } catch (err) {
      toast.error("Error picking file", {
        description:
          err instanceof Error
            ? err.message
            : "Could not read the selected file.",
      });
      console.error(err);
    }
  };

  const handleImport = async () => {
    if (!parsedFile || !selectedAccountId) return;
    const selectedAccount =
      accountsState.status === "ready"
        ? accountsState.accounts.find(
            (account) => account.id === selectedAccountId,
          )
        : undefined;
    if (!selectedAccount) {
      toast.error("Account unavailable", {
        description: "Select an account before importing.",
      });
      return;
    }

    setIsImporting(true);
    try {
      const allCategories = await listAllCategories();
      const transactions = prepareImportTransactions({
        accountId: selectedAccountId,
        rows: parsedFile.rawRows,
        fileType: parsedFile.type,
        columnMapping,
        categories: allCategories,
        accountType: selectedAccount.type,
      });
      const imported = await insertTransactionsAtomically(transactions);

      toast.success("Import complete", {
        description: `Successfully imported ${imported.length} transactions.`,
      });
      router.back();
    } catch (err) {
      toast.error("Import failed", {
        description:
          err instanceof Error
            ? err.message
            : "An error occurred during import.",
      });
    } finally {
      setIsImporting(false);
    }
  };

  const selectedAccountName =
    accountsState.status === "ready"
      ? (accountsState.accounts.find((a) => a.id === selectedAccountId)?.name ??
        "Select account…")
      : "Loading accounts…";

  const canImport =
    parsedFile !== null && selectedAccountId !== null && !isImporting;

  return (
    <View
      className="flex-1 pt-safe"
      style={{ backgroundColor: colors.surfaceBg }}
    >
      <ScrollView
        className="flex-1 px-5"
        contentContainerStyle={{ paddingTop: 8, paddingBottom: 32 }}
        showsVerticalScrollIndicator={false}
      >
        <Animated.View entering={FadeInDown.duration(450)}>
          {/* ── Header ── */}
          <View className="mb-6 flex-row items-center justify-between">
            <Button
              onPress={() => router.back()}
              variant="ghost"
              className="min-h-11 justify-center active:opacity-60"
            >
              <Text
                className="text-[14.5px]"
                style={{ color: colors.textSecondary }}
              >
                {"Cancel"}
              </Text>
            </Button>
            <Text
              className="font-fraunces-medium text-[22px]"
              style={{ color: colors.textPrimary }}
            >
              {"Import"}
            </Text>
            <Button
              onPress={handleImport}
              isDisabled={!canImport}
              variant="ghost"
              className="min-h-11 justify-center active:opacity-60"
            >
              <Text
                className="font-manrope-bold text-[14.5px]"
                style={{
                  opacity: canImport ? 1 : 0.35,
                  color: colors.brassText,
                }}
              >
                {isImporting ? "Working…" : "Import"}
              </Text>
            </Button>
          </View>
        </Animated.View>

        {/* ── File drop zone ── */}
        <Button
          onPress={handlePickFile}
          variant="ghost"
          accessibilityLabel={
            parsedFile
              ? `Choose another file, current file ${parsedFile.name}`
              : "Choose a CSV or OFX file"
          }
          className="mb-5 rounded-2xl border border-dashed px-4 py-5 active:opacity-70"
          style={{
            borderColor: colors.hairline,
            backgroundColor: colors.surfaceCard,
          }}
        >
          {parsedFile ? (
            <>
              <View className="mb-1 flex-row items-center gap-2">
                <Lucide name="file-text" size={16} color={colors.brass} />
                <Text
                  className="text-[14.5px] font-manrope-bold"
                  style={{ color: colors.textPrimary }}
                >
                  {parsedFile.name}
                </Text>
              </View>
              <Text
                className="text-[12px]"
                style={{ color: colors.textSecondary }}
              >
                {parsedFile.rowCount} {"rows detected · parsed on this device"}
              </Text>
            </>
          ) : (
            <Text
              className="text-center text-[14.5px]"
              style={{ color: colors.textSecondary }}
            >
              {"Tap to choose a CSV or OFX file"}
            </Text>
          )}
        </Button>

        {parsedFile && (
          <>
            {/* ── Target account ── */}
            <Text
              className="mb-2 font-mono text-[11.5px] uppercase tracking-[0.08em]"
              style={{ color: colors.brassText }}
            >
              {"Import into"}
            </Text>
            <Button
              onPress={() => {
                if (accountsState.status === "ready") {
                  if (accountsState.accounts.length === 0) {
                    toast.warning("No accounts", {
                      description: "Create an account first.",
                    });
                    return;
                  }
                  router.push("/select-account");
                }
              }}
              variant="ghost"
              accessibilityLabel={`Import into ${selectedAccountName}`}
              className="mb-5 min-h-11 flex-row items-center justify-between rounded-2xl border px-4 py-3.5 active:opacity-70"
              style={{
                borderColor: colors.hairline,
                backgroundColor: colors.surfaceCard,
              }}
            >
              <Text
                className="text-[14.5px]"
                style={{ color: colors.textPrimary }}
              >
                {selectedAccountName}
              </Text>
              <ChevronRightIcon size={18} color={colors.textSecondary} />
            </Button>

            {/* ── Column mapping ── */}
            {parsedFile.type === "csv" && (
              <>
                <Text
                  className="mb-2 font-mono text-[11.5px] uppercase tracking-[0.08em]"
                  style={{ color: colors.brassText }}
                >
                  {"Column mapping"}
                </Text>
                <View
                  className="mb-5 overflow-hidden rounded-2xl border"
                  style={{
                    borderColor: colors.hairline,
                    backgroundColor: colors.surfaceCard,
                  }}
                >
                  {parsedFile.columns.map((col, i) => (
                    <View
                      key={col}
                      className={`flex-row items-center gap-3 px-4 py-3 ${i > 0 ? "border-t" : ""}`}
                      style={
                        i > 0 ? { borderTopColor: colors.hairline } : undefined
                      }
                    >
                      <Text
                        className="flex-1 font-mono text-[13px]"
                        style={{ color: colors.textSecondary }}
                        numberOfLines={1}
                      >
                        {'"'}
                        {col}
                        {'"'}
                      </Text>
                      <ArrowRightIcon size={14} color={colors.brass} />
                      <Button
                        onPress={() => {
                          const options: ImportField[] = [
                            "Date",
                            "Merchant",
                            "Amount",
                            "Category",
                            "Note",
                            "\u2014",
                          ];
                          const current = columnMapping[col] ?? "\u2014";
                          const idx = options.indexOf(current);
                          const next = options[(idx + 1) % options.length];
                          setColumnMapping((prev) => ({
                            ...prev,
                            [col]: next,
                          }));
                          toast.show(`"${col}" mapped to ${next}`, {
                            duration: 1500,
                          });
                        }}
                        variant="ghost"
                        accessibilityLabel={`Map ${col} column`}
                        className="min-h-11 flex-1 justify-center"
                      >
                        <Text
                          className="text-right text-[13.5px] font-manrope-semibold"
                          style={{ color: colors.textPrimary }}
                        >
                          {columnMapping[col] ?? "—"}
                        </Text>
                      </Button>
                    </View>
                  ))}
                </View>
              </>
            )}

            {/* ── Preview ── */}
            <Text
              className="mb-2 font-mono text-[12px] uppercase tracking-[1px]"
              style={{ color: colors.textSecondary }}
            >
              {"Preview — first rows"}
            </Text>
            {parsedFile.preview.map((row, idx) => {
              const merchant =
                row["Merchant"] ||
                row["Description"] ||
                Object.values(row)[1] ||
                "—";
              const amount = row["Amount"] || Object.values(row)[2] || "";
              const isPositive =
                amount.toString().startsWith("+") ||
                (!amount.toString().startsWith("-") &&
                  parseFloat(amount.toString()) > 0);
              return (
                <View
                  key={idx}
                  className={`flex-row justify-between py-2 ${idx > 0 ? "border-t" : ""}`}
                  style={
                    idx > 0 ? { borderTopColor: colors.hairline } : undefined
                  }
                >
                  <Text
                    className="flex-1 text-[13px]"
                    style={{ color: colors.textPrimary }}
                    numberOfLines={1}
                  >
                    {merchant}
                  </Text>
                  <Text
                    className="font-mono text-[13px]"
                    style={{
                      color: isPositive ? colors.sage : colors.textSecondary,
                    }}
                  >
                    {amount}
                  </Text>
                </View>
              );
            })}
          </>
        )}
      </ScrollView>
    </View>
  );
}
