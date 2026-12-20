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

import { useCallback } from "react";
import {
  Pressable,
  ScrollView,
  Text,
  useWindowDimensions,
  View,
} from "react-native";
import { router } from "expo-router";
import { Lucide } from "@react-native-vector-icons/lucide";
import type { LucideIconName } from "@react-native-vector-icons/lucide";
import { useColors } from "@/theme/ThemeContext";
import Color from "color";

// ─── action definition ────────────────────────────────────────────────────────

interface FabAction {
  icon: LucideIconName;
  label: string;
  description: string;
  route: string;
}

const ACTIONS: FabAction[] = [
  {
    icon: "pen-line",
    label: "Manual transaction",
    description: "Enter an expense or income by hand",
    route: "/add-transaction",
  },
  {
    icon: "camera",
    label: "Scan receipt",
    description: "Use the camera to capture receipt details",
    route: "/receipt-scan",
  },
  {
    icon: "credit-card",
    label: "New account",
    description:
      "Add a wallet, savings, credits, investment, loan, or time deposit account",
    route: "/add-account",
  },
  {
    icon: "file-spreadsheet",
    label: "Import CSV/OFX",
    description: "Bulk import transactions from a file",
    route: "/import",
  },
];

// ─── screen ───────────────────────────────────────────────────────────────────

export default function FabSheetScreen() {
  const colors = useColors();
  const { height } = useWindowDimensions();
  const handleAction = useCallback((route: string) => {
    router.navigate(route);
  }, []);

  const handleDismiss = useCallback(() => {
    router.back();
  }, []);

  return (
    <View
      className="flex-1 justify-end"
      style={{ backgroundColor: "rgba(8,9,13,0.6)" }}
    >
      {/* Tappable scrim — dismisses the sheet */}
      <Pressable
        onPress={handleDismiss}
        className="flex-1"
        accessibilityLabel="Close action sheet"
        accessibilityRole="button"
      />

      {/* Bottom sheet */}
      <View
        className="rounded-t-[22px] border-t px-5 pb-8 pt-2"
        style={{
          backgroundColor: colors.surfaceCard,
          borderTopColor: colors.hairline,
          maxHeight: height * 0.68,
        }}
      >
        {/* Drag handle */}
        <View className="mb-5">
          <View className="items-center">
            <View
              className="h-1 w-9 rounded-full"
              style={{ backgroundColor: colors.hairline }}
            />
          </View>
          <Text
            className="mt-4 self-stretch text-left font-fraunces-medium text-lg"
            style={{ color: colors.textPrimary }}
          >
            Add to Sloth
          </Text>
        </View>

        {/* Action rows */}
        <ScrollView
          style={{ flexShrink: 1 }}
          showsVerticalScrollIndicator={false}
        >
          {ACTIONS.map((action) => (
            <Pressable
              key={action.label}
              onPress={() => handleAction(action.route)}
              className="mb-2.5 flex-row items-center gap-4 rounded-2xl border px-4 py-3.5 active:opacity-70"
              accessibilityRole="button"
              accessibilityLabel={action.label}
              accessibilityHint={action.description}
              style={{
                borderColor: colors.hairline,
                backgroundColor: colors.surfaceElevated,
              }}
            >
              {/* Icon tile */}
              <View
                className="h-11 w-11 flex-shrink-0 items-center justify-center rounded-xl border"
                style={{
                  borderColor: Color(colors.brass).alpha(0.3).toString(),
                  backgroundColor: colors.surfaceElevated,
                }}
              >
                <Lucide name={action.icon} size={20} color={colors.brass} />
              </View>

              {/* Label + description */}
              <View className="flex-1 gap-0.5">
                <Text
                  className="font-manrope-bold text-[13px]"
                  style={{
                    color: colors.textPrimary,
                  }}
                >
                  {action.label}
                </Text>
                <Text
                  className="text-[11.5px] leading-4"
                  style={{ color: colors.textSecondary }}
                >
                  {action.description}
                </Text>
              </View>
            </Pressable>
          ))}
        </ScrollView>
      </View>
    </View>
  );
}
