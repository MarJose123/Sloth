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
import { ActivityIndicator, ScrollView, Text, View } from "react-native";
import { Button } from "heroui-native/button";
import { Input } from "heroui-native/input";
import { router } from "expo-router";
import Animated, { FadeInDown } from "react-native-reanimated";
import { Lucide } from "@react-native-vector-icons/lucide";
import { FormField } from "@/components/ui/FormField";
import { useAccountsData } from "@/hooks/useAccountsData";
import { useExportTransactions } from "@/hooks/useExportTransactions";
import { useToast } from "@/hooks/useToast";
import { useColors } from "@/theme/ThemeContext";
import type { AccountWithBalance } from "@/types";

function AccountOption({
  account,
  selected,
  onPress,
}: {
  account?: AccountWithBalance;
  selected: boolean;
  onPress: () => void;
}) {
  const colors = useColors();
  return (
    <Button
      variant="ghost"
      onPress={onPress}
      accessibilityRole="radio"
      accessibilityState={{ selected }}
      className="mr-2 min-h-11 justify-center rounded-full border px-4"
      style={{
        borderColor: selected ? colors.brass : colors.hairline,
        backgroundColor: selected ? colors.brass + "20" : colors.surfaceCard,
      }}
    >
      <Text
        className="font-manrope-semibold text-[13px]"
        style={{ color: selected ? colors.brassText : colors.textPrimary }}
        numberOfLines={1}
      >
        {account?.name ?? "All accounts"}
      </Text>
    </Button>
  );
}

export default function ExportScreen() {
  const colors = useColors();
  const toast = useToast();
  const { state: accountsState } = useAccountsData();
  const { isExporting, exportTransactions } = useExportTransactions();
  const [accountId, setAccountId] = useState<string | null>(null);
  const [startDate, setStartDate] = useState("");
  const [endDate, setEndDate] = useState("");
  const [error, setError] = useState<string | null>(null);
  const accounts =
    accountsState.status === "ready" ? accountsState.accounts : [];

  const handleExport = async () => {
    setError(null);
    try {
      const selectedAccount = accounts.find(
        (account) => account.id === accountId,
      );
      const count = await exportTransactions({
        accountId,
        accountLabel: selectedAccount?.name,
        startDate,
        endDate,
      });
      if (count === null) return;
      if (count === 0) {
        toast.warning("No transactions found", {
          description: "Try changing the account or date filters.",
        });
      } else {
        toast.success(
          `CSV ready with ${count} transaction${count === 1 ? "" : "s"}`,
        );
      }
    } catch (exportError) {
      const message =
        exportError instanceof Error
          ? exportError.message
          : "Could not export transactions.";
      setError(message);
    }
  };

  return (
    <View
      className="flex-1 pt-safe"
      style={{ backgroundColor: colors.surfaceBg }}
    >
      <ScrollView
        className="flex-1 px-5"
        contentContainerStyle={{ paddingTop: 8, paddingBottom: 48 }}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
      >
        <Animated.View entering={FadeInDown.duration(450)}>
          <View className="mb-[22px] flex-row items-center gap-3">
            <Button
              variant="ghost"
              onPress={() => router.back()}
              accessibilityRole="button"
              accessibilityLabel="Go back"
              hitSlop={8}
              className="active:opacity-60"
            >
              <Lucide name="arrow-left" size={22} color={colors.textPrimary} />
            </Button>
            <Text
              className="font-fraunces-medium text-[22px]"
              style={{ color: colors.textPrimary }}
            >
              Export transactions
            </Text>
          </View>
        </Animated.View>

        <Text
          className="mb-4 text-[13px] leading-5"
          style={{ color: colors.textSecondary }}
        >
          Choose which local transaction records to include in your CSV file.
        </Text>

        <Text
          className="mb-2 font-mono text-[11px] uppercase tracking-[0.08em]"
          style={{ color: colors.brassText }}
        >
          Account
        </Text>
        <ScrollView horizontal showsHorizontalScrollIndicator={false}>
          <AccountOption
            selected={accountId === null}
            onPress={() => setAccountId(null)}
          />
          {accounts.map((account) => (
            <AccountOption
              key={account.id}
              account={account}
              selected={accountId === account.id}
              onPress={() => setAccountId(account.id)}
            />
          ))}
        </ScrollView>

        {accountsState.status === "error" ? (
          <Text className="mt-2 text-[12px]" style={{ color: colors.rust }}>
            Accounts could not be loaded. You can still export all accounts.
          </Text>
        ) : null}

        <Text
          className="mb-2 mt-6 font-mono text-[11px] uppercase tracking-[0.08em]"
          style={{ color: colors.brassText }}
        >
          Date range
        </Text>
        <View className="gap-3">
          <FormField label="From (inclusive)">
            <Input
              value={startDate}
              onChangeText={setStartDate}
              accessibilityLabel="Start date, inclusive"
              autoCapitalize="none"
              autoCorrect={false}
              keyboardType="numbers-and-punctuation"
              maxLength={10}
              placeholder="YYYY-MM-DD"
              placeholderTextColor={colors.textSecondary}
              className="py-1 font-mono text-[14px]"
              style={{ color: colors.textPrimary }}
            />
          </FormField>
          <FormField label="To (inclusive)">
            <Input
              value={endDate}
              onChangeText={setEndDate}
              accessibilityLabel="End date, inclusive"
              autoCapitalize="none"
              autoCorrect={false}
              keyboardType="numbers-and-punctuation"
              maxLength={10}
              placeholder="YYYY-MM-DD"
              placeholderTextColor={colors.textSecondary}
              className="py-1 font-mono text-[14px]"
              style={{ color: colors.textPrimary }}
            />
          </FormField>
        </View>

        {error ? (
          <Text
            accessibilityRole="alert"
            className="mt-3 text-[12px]"
            style={{ color: colors.rust }}
          >
            {error}
          </Text>
        ) : null}

        <Button
          variant="ghost"
          onPress={handleExport}
          isDisabled={isExporting}
          accessibilityRole="button"
          accessibilityLabel="Create and share CSV export"
          className="mt-6 min-h-12 items-center justify-center rounded-[14px] p-4 active:opacity-80"
          style={{ backgroundColor: colors.brassButton }}
        >
          {isExporting ? (
            <ActivityIndicator color={colors.buttonLabel} />
          ) : (
            <Text
              className="font-manrope-bold text-[15px]"
              style={{ color: colors.buttonLabel }}
            >
              Export CSV
            </Text>
          )}
        </Button>
        <Text
          className="mt-3 text-center text-[11px] leading-4"
          style={{ color: colors.textSecondary }}
        >
          After you tap export, choose how to share or save the CSV in the
          system prompt.
        </Text>
      </ScrollView>
    </View>
  );
}
