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

import { useCallback, useRef, useState } from "react";
import {
  Alert,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { Button } from "heroui-native/button";
import { router } from "expo-router";
import Animated, {
  FadeInDown,
  makeMutable,
  useAnimatedStyle,
  withTiming,
} from "react-native-reanimated";
import ReanimatedSwipeable from "react-native-gesture-handler/ReanimatedSwipeable";
import { Lucide } from "@react-native-vector-icons/lucide";
import { useTransactionsData } from "@/hooks/useTransactionsData";
import { useAccountsData } from "@/hooks/useAccountsData";
import { useAmountsVisibility } from "@/hooks/useAmountsVisibility";
import { deleteTransaction } from "@/lib/db/repositories/transactions";
import { AccountSwitcher } from "@/components/dashboard/AccountSwitcher";
import type { MonthRange, TransactionLedgerItem } from "@/types";
import {
  formatMonthLabel,
  formatRelativeDate,
  formatSignedCurrency,
  HIDDEN_AMOUNT,
} from "@/lib/format";
import { useColors } from "@/theme/ThemeContext";
import { GlowBackdrop } from "@/components/ui/GlowBackdrop";
import { SkeletonList } from "@/components/ui/Skeleton";

// ─── helpers ──────────────────────────────────────────────────────────────────

/** Builds a MonthRange for the month containing `date`. */
function monthRange(date: Date): MonthRange {
  const start = new Date(date.getFullYear(), date.getMonth(), 1).getTime();
  const end = new Date(date.getFullYear(), date.getMonth() + 1, 1).getTime();
  return { start, end };
}

/** Moves a Date forward or backward by `delta` months. */
function shiftMonth(reference: Date, delta: number): Date {
  const d = new Date(reference);
  d.setMonth(d.getMonth() + delta);
  return d;
}

// ─── transaction row ──────────────────────────────────────────────────────────

function TransactionLedgerRow({
  transaction,
}: {
  transaction: TransactionLedgerItem;
}) {
  const colors = useColors();
  const { amountsHidden } = useAmountsVisibility();
  const isIncome =
    transaction.categoryKind === "income" || transaction.amountCents > 0;

  return (
    <View
      className="flex-row items-center gap-3 border-b  py-[11px]"
      style={{
        borderColor: colors.hairline,
      }}
    >
      {/* ── Category icon badge ── */}
      <View
        className="h-9 w-9 flex-shrink-0 items-center justify-center rounded-full "
        style={{
          backgroundColor: transaction.categoryIcon
            ? colors.surfaceElevated
            : colors.surfaceCard,
        }}
      >
        <Text style={{ fontSize: 18 }}>{transaction.categoryIcon ?? "·"}</Text>
      </View>

      {/* ── Details ── */}
      <View className="flex-1 pr-2">
        <Text
          className="text-[14.5px] font-manrope-semibold "
          numberOfLines={1}
          style={{ color: colors.textPrimary }}
        >
          {transaction.merchant}
        </Text>
        <Text
          className="mt-0.5 text-[12px] "
          numberOfLines={1}
          style={{ color: colors.textSecondary }}
        >
          {transaction.categoryName ?? "Uncategorized"} ·{" "}
          {transaction.accountName} ·{" "}
          {formatRelativeDate(transaction.occurredAt)}
          {transaction.source !== "manual" && (
            <Text style={{ color: colors.textSecondary }}>
              {" "}
              · {transaction.source}
            </Text>
          )}
        </Text>
      </View>

      {/* ── Amount ── */}
      <Text
        className="font-mono text-[14.5px]"
        style={{
          color: isIncome ? colors.sage : colors.textPrimary,
        }}
      >
        {amountsHidden
          ? HIDDEN_AMOUNT
          : formatSignedCurrency(transaction.amountCents)}
      </Text>
    </View>
  );
}

/** True when two epoch-ms timestamps fall on the same calendar day (local tz). */
function isSameDay(a: number, b: number): boolean {
  const da = new Date(a);
  const db = new Date(b);
  return (
    da.getFullYear() === db.getFullYear() &&
    da.getMonth() === db.getMonth() &&
    da.getDate() === db.getDate()
  );
}

/** Width reserved for the swipe-revealed action area. */
const DELETE_ACTION_WIDTH = 60;

/**
 * Shared opacity for the swipe-revealed trash icon. Declared at module scope
 * (AGENTS.md §6) so the React Compiler permits mutating `.value` from handlers.
 */
const DELETE_ICON_OPACITY = makeMutable(1);

// ─── swipeable transaction row ───────────────────────────────────────────────

function SwipeableTransactionRow({
  transaction,
  onDelete,
}: {
  transaction: TransactionLedgerItem;
  onDelete: () => void;
}) {
  const colors = useColors();
  const swipeableRef = useRef<any>(null);

  // Only allow deletion if the transaction was created today. Evaluated once
  // at mount because Date.now() is impure and cannot run during render.
  const [deletable] = useState(() =>
    isSameDay(transaction.createdAt, Date.now()),
  );

  const iconStyle = useAnimatedStyle(() => ({
    opacity: DELETE_ICON_OPACITY.value,
  }));

  const handleDelete = useCallback(() => {
    // Fade the icon out in 5ms before the Alert appears
    DELETE_ICON_OPACITY.value = withTiming(0, { duration: 4 });
    Alert.alert(
      "Delete transaction",
      `Remove "${transaction.merchant}" (${formatSignedCurrency(transaction.amountCents)})? This cannot be undone.`,
      [
        {
          text: "Cancel",
          style: "cancel",
          onPress: () => {
            DELETE_ICON_OPACITY.value = withTiming(1, { duration: 4 });
          },
        },
        {
          text: "Delete",
          style: "destructive",
          onPress: () => {
            // Reset the shared opacity so other rows (which share the
            // module-scope mutable) keep a visible trash icon.
            DELETE_ICON_OPACITY.value = 1;
            onDelete();
          },
        },
      ],
    );
  }, [transaction, onDelete]);

  // Render the trash icon — the Swipeable handles the slide-in/slide-out
  // animation natively, with a 4ms opacity fade on the icon.
  const renderRightActions = useCallback(
    () => (
      <View
        className="ml-2 h-full items-center justify-center"
        style={{ width: DELETE_ACTION_WIDTH }}
      >
        <Animated.View style={iconStyle}>
          <Lucide name="trash-2" size={20} color={colors.rust} />
        </Animated.View>
      </View>
    ),
    [colors.rust, iconStyle],
  );

  // Close the swipeable and show confirmation immediately when the user
  // swipes far enough — prevents the action area from ever fully opening
  // and avoids layout overlap when the Alert dialog appears.
  const onSwipeableWillOpen = useCallback(
    (direction: string) => {
      if (direction === "left") {
        swipeableRef.current?.close();
        handleDelete();
      }
    },
    [handleDelete],
  );

  // When not deletable (older than today), render the plain row
  if (!deletable) {
    return <TransactionLedgerRow transaction={transaction} />;
  }

  return (
    <ReanimatedSwipeable
      ref={swipeableRef}
      renderRightActions={renderRightActions}
      onSwipeableWillOpen={onSwipeableWillOpen}
      overshootRight={false}
      rightThreshold={40}
    >
      <TransactionLedgerRow transaction={transaction} />
    </ReanimatedSwipeable>
  );
}

// ─── screen ───────────────────────────────────────────────────────────────────

export default function TransactionsScreen() {
  const [selectedAccountId, setSelectedAccountId] = useState<string | null>(
    null,
  );
  const [selectedRange, setSelectedRange] = useState<MonthRange | null>(
    monthRange(new Date()),
  );

  const anchorDate = selectedRange ? new Date(selectedRange.start) : new Date();

  const { state, refresh } = useTransactionsData(
    selectedAccountId ?? undefined,
    selectedRange ?? undefined,
  );
  const { state: accountsState } = useAccountsData();
  const colors = useColors();

  const onRefresh = useCallback(() => {
    refresh();
  }, [refresh]);

  if (state.status === "error") {
    return (
      <View
        className="flex-1 items-center justify-center px-8 pt-safe"
        style={{ backgroundColor: colors.surfaceBg }}
      >
        <Text className="text-center text-sm" style={{ color: colors.rust }}>
          {state.message}
        </Text>
      </View>
    );
  }

  const transactions = state.status === "ready" ? state.transactions : [];
  const isRefreshing = state.status === "ready" ? state.isRefreshing : false;
  const isLoading = state.status === "loading";

  return (
    <View
      className="flex-1 pt-safe "
      style={{ backgroundColor: colors.surfaceBg }}
    >
      {/* Glow layer anchored to the full screen — unaffected by content padding */}
      <View style={StyleSheet.absoluteFill} pointerEvents="none">
        <GlowBackdrop />
      </View>
      <ScrollView
        className="flex-1 px-5"
        contentContainerStyle={{ paddingTop: 8, paddingBottom: 100 }}
        showsVerticalScrollIndicator={false}
        refreshControl={
          <RefreshControl
            refreshing={isRefreshing}
            onRefresh={onRefresh}
            tintColor={colors.brass}
          />
        }
      >
        <Animated.View entering={FadeInDown.duration(450)}>
          {/* ── Header ── */}
          <View className="mb-5 flex-row items-center justify-between">
            <Text
              className="font-fraunces-medium text-[22px] "
              style={{ color: colors.textPrimary }}
            >
              Transactions
            </Text>
            <Button
              onPress={() => router.push("/add-transaction")}
              variant="ghost"
              className="min-h-11 justify-center"
            >
              <Text
                className="font-manrope-bold text-[14.5px] "
                style={{ color: colors.brassText }}
              >
                + Add
              </Text>
            </Button>
          </View>
        </Animated.View>

        {/* ── Account filter ── */}
        {accountsState.status === "ready" && (
          <AccountSwitcher
            accounts={accountsState.accounts}
            selectedAccountId={selectedAccountId}
            onSelect={setSelectedAccountId}
          />
        )}

        {/* ── Date range filter ── */}
        <View className="mb-4 mt-0.5 flex-row items-center justify-between">
          <View className="flex-row items-center gap-0.5">
            <Button
              onPress={() =>
                setSelectedRange(monthRange(shiftMonth(anchorDate, -1)))
              }
              variant="ghost"
              isIconOnly
              accessibilityLabel="Previous month"
              className="h-11 w-11 items-center justify-center rounded-full p-0"
              style={{ backgroundColor: colors.surfaceElevated }}
            >
              <Text
                className="text-base leading-none "
                style={{ color: colors.textSecondary }}
              >
                {"\u2039"}
              </Text>
            </Button>

            <Button
              onPress={() => setSelectedRange(monthRange(new Date()))}
              variant="ghost"
              className="min-h-11 justify-center"
            >
              <Text
                className="min-w-[100px] text-center font-fraunces-medium text-[16px] "
                style={{ color: colors.textPrimary }}
              >
                {selectedRange ? formatMonthLabel(anchorDate) : "All time"}
              </Text>
            </Button>

            <Button
              onPress={() =>
                setSelectedRange(monthRange(shiftMonth(anchorDate, 1)))
              }
              variant="ghost"
              isIconOnly
              accessibilityLabel="Next month"
              className="h-11 w-11 items-center justify-center rounded-full p-0"
              style={{ backgroundColor: colors.surfaceElevated }}
            >
              <Text
                className="text-base leading-none "
                style={{ color: colors.textSecondary }}
              >
                {"\u203A"}
              </Text>
            </Button>
          </View>

          {selectedRange ? (
            <Button
              onPress={() => setSelectedRange(null)}
              variant="ghost"
              className="min-h-11 justify-center rounded-full px-3 py-1"
              style={{ backgroundColor: colors.surfaceElevated }}
            >
              <Text
                className="font-mono text-[11px] "
                style={{ color: colors.textSecondary }}
              >
                All time
              </Text>
            </Button>
          ) : (
            <Button
              onPress={() => setSelectedRange(monthRange(new Date()))}
              variant="ghost"
              className="min-h-11 justify-center rounded-full px-3 py-1"
              style={{ backgroundColor: colors.surfaceElevated }}
            >
              <Text
                className="font-mono text-[11px] "
                style={{ color: colors.brassText }}
              >
                This month
              </Text>
            </Button>
          )}
        </View>

        {/* ── Loading skeleton ── */}
        {isLoading && (
          <View className="py-2">
            <SkeletonList rows={6} rowHeight={58} />
          </View>
        )}

        {/* ── Empty state ── */}
        {!isLoading && transactions.length === 0 && (
          <View
            className="items-center rounded-2xl border px-6 py-10"
            style={{
              backgroundColor: colors.surfaceCard,
              borderColor: colors.hairline,
            }}
          >
            <Text
              className="mb-2 font-fraunces-medium text-xl"
              style={{
                color: colors.textPrimary,
              }}
            >
              No transactions yet
            </Text>
            <Text
              className="mb-6 text-center text-sm leading-[1.55]"
              style={{
                color: colors.textSecondary,
              }}
            >
              Tap Add to record your first transaction, scan a receipt, or
              import from a CSV file.
            </Text>
            <Button
              onPress={() => router.push("/add-transaction")}
              variant="ghost"
              className="rounded-2xl px-6 py-3.5"
              style={{
                backgroundColor: colors.brassButton,
              }}
            >
              <Text
                className="font-manrope-bold text-sm"
                style={{ color: colors.buttonLabel }}
              >
                Add transaction
              </Text>
            </Button>
          </View>
        )}

        {/* ── Ledger list ── */}
        {!isLoading &&
          transactions.map((tx) => (
            <SwipeableTransactionRow
              key={tx.id}
              transaction={tx}
              onDelete={async () => {
                await deleteTransaction(tx.id);
                refresh();
              }}
            />
          ))}

        {/* ── End of list note ── */}
        {!isLoading && transactions.length > 0 && (
          <Text
            className="mt-5 text-center font-mono text-[11px] "
            style={{
              color: colors.textSecondary,
            }}
          >
            {transactions.length} transaction
            {transactions.length !== 1 ? "s" : ""} · all stored on this device
          </Text>
        )}
      </ScrollView>
    </View>
  );
}
