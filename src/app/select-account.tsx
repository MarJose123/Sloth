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

import { useCallback, useRef, type ComponentRef } from "react";
import {
  Image,
  ScrollView,
  Text,
  View,
  useWindowDimensions,
} from "react-native";
import { router } from "expo-router";
import { BottomSheet, type BottomSheetRef } from "heroui-native/bottom-sheet";
import { Button } from "heroui-native/button";
import { documentDirectory } from "expo-file-system/legacy";
import { useAccountsData } from "@/hooks/useAccountsData";
import { useAmountsVisibility } from "@/hooks/useAmountsVisibility";
import type { AccountWithBalance } from "@/types";
import { formatCurrency, HIDDEN_AMOUNT } from "@/lib/format";
import { useColors } from "@/theme/ThemeContext";
import { onAccountSelected } from "@/lib/selectionBus";
import { resolveLogoSrc } from "@/lib/logoResolver";
import { SkeletonList } from "@/components/ui/Skeleton";

// ─── helpers ────────────────────────────────────────────────────────────

function getInitials(name: string): string {
  const words = name.trim().split(/\s+/);
  if (words.length === 1) return (words[0] ?? "").slice(0, 2).toUpperCase();
  return words
    .slice(0, 2)
    .map((w) => (w[0] ?? "").toUpperCase())
    .join("");
}

const TYPE_LABELS: Record<string, string> = {
  wallet: "WALLET",
  savings: "SAVINGS",
  credit: "CREDITS",
  investment: "INVESTMENT",
  loan: "LOAN",
  "time-deposit": "TIME DEPOSIT",
};

// ─── Account row ─────────────────────────────────────────────────────────

function AccountRow({
  account,
  onSelect,
}: {
  account: AccountWithBalance;
  onSelect: (id: string) => void;
}) {
  const colors = useColors();
  const { amountsHidden } = useAmountsVisibility();
  const logoSrc = resolveLogoSrc(account.logoKey);
  const initials = getInitials(account.name);
  const typeLabel = TYPE_LABELS[account.type] ?? account.type.toUpperCase();

  const balanceColor =
    account.type === "credit" || account.type === "loan"
      ? account.balanceCents < 0
        ? colors.rust
        : colors.sage
      : colors.textPrimary;

  return (
    <Button
      onPress={() => onSelect(account.id)}
      className="mb-2.5 flex-row items-center gap-4 rounded-2xl border px-4 py-3.5 active:opacity-70"
      style={{
        borderColor: colors.hairline,
        backgroundColor: colors.surfaceElevated,
      }}
    >
      {/* ── Badge ── */}
      <View
        className="h-11 w-11 flex-shrink-0 items-center justify-center overflow-hidden rounded-xl"
        style={{
          backgroundColor: logoSrc ? "transparent" : account.colorHex,
        }}
      >
        {logoSrc?.type === "bundled" && logoSrc.source ? (
          <Image
            source={logoSrc.source}
            style={{ width: 46, height: 46 }}
            resizeMode="cover"
          />
        ) : logoSrc?.type === "uri" && logoSrc.uri ? (
          <Image
            source={{ uri: `${documentDirectory}${logoSrc.uri}` }}
            style={{ width: 46, height: 46 }}
            resizeMode="cover"
          />
        ) : (
          <Text
            className="font-mono-medium text-xs"
            style={{ color: colors.ink }}
          >
            {initials}
          </Text>
        )}
      </View>

      {/* ── Name + type ── */}
      <View className="flex-1">
        <Text
          className="font-manrope-bold text-[13px]"
          style={{ color: colors.textPrimary }}
          numberOfLines={1}
        >
          {account.name}
        </Text>
        <Text
          className="mt-0.5 font-mono text-[11px]"
          style={{ color: colors.textSecondary }}
        >
          {typeLabel}
        </Text>
      </View>

      {/* ── Balance ── */}
      <Text className="font-mono text-[13.5px]" style={{ color: balanceColor }}>
        {amountsHidden ? HIDDEN_AMOUNT : formatCurrency(account.balanceCents)}
      </Text>
    </Button>
  );
}

// ─── Screen ──────────────────────────────────────────────────────────────

export default function SelectAccountSheet() {
  const colors = useColors();
  const { height } = useWindowDimensions();
  const sheetRef = useRef<BottomSheetRef>(null);
  const scrollRef = useRef<ComponentRef<typeof ScrollView>>(null);
  const { state } = useAccountsData();
  const accounts: AccountWithBalance[] =
    state.status === "ready" ? state.accounts : [];
  const status = state.status;

  const handleSelect = useCallback((accountId: string) => {
    onAccountSelected.emit(accountId);
    void sheetRef.current?.dismiss();
  }, []);

  const handleDismiss = useCallback(() => {
    router.back();
  }, []);

  return (
    <BottomSheet
      ref={sheetRef}
      initialDetentIndex={0}
      detents={[0.65, 0.9]}
      maxContentHeight={height * 0.9}
      backgroundColor={colors.surfaceCard}
      dimColor={colors.ink}
      dimOpacity={0.6}
      scrollableRef={scrollRef}
      onDidDismiss={handleDismiss}
    >
      <BottomSheet.Content className="px-5 pb-8 pt-2">
        <BottomSheet.Header className="mb-5 items-stretch">
          <View className="items-center">
            <View
              className="h-1 w-9 rounded-full"
              style={{ backgroundColor: colors.hairline }}
            />
          </View>
          <BottomSheet.Title
            className="mt-4 self-stretch text-left font-fraunces-medium text-lg"
            style={{ color: colors.textPrimary }}
          >
            Select Account
          </BottomSheet.Title>
        </BottomSheet.Header>
        <BottomSheet.Body>
          <ScrollView
            ref={scrollRef}
            style={{ maxHeight: height * 0.64 }}
            showsVerticalScrollIndicator={false}
          >
            {status === "loading" && (
              <View className="py-2">
                <SkeletonList rows={4} rowHeight={58} />
              </View>
            )}
            {accounts.map((account) => (
              <AccountRow
                key={account.id}
                account={account}
                onSelect={handleSelect}
              />
            ))}
            {accounts.length === 0 && status !== "loading" && (
              <Text
                className="py-8 text-center text-sm font-manrope"
                style={{ color: colors.textSecondary }}
              >
                No accounts yet. Create one first.
              </Text>
            )}
          </ScrollView>
        </BottomSheet.Body>
      </BottomSheet.Content>
    </BottomSheet>
  );
}
