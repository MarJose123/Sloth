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

import { View } from "react-native";
import { router, usePathname, Slot } from "expo-router";
import { AddTabButton } from "@/components/navigation/AddTabButton";
import { TabBarButton } from "@/components/navigation/TabBarButton";
import {
  AccountsIcon,
  HomeIcon,
  SettingsIcon,
  TransactionsIcon,
} from "@/components/navigation/icons";
import { useColors } from "@/theme/ThemeContext";

// Routes that render inside the (app) group and show the pill tab bar.
// Root-level push screens (about, add-account, …) and the Settings screen
// must NOT show it, or it flashes underneath while their transitions run.
const TAB_BAR_SCREENS = new Set([
  "/",
  "/(app)",
  "/(app)/dashboard",
  "/dashboard",
  "/(app)/accounts",
  "/accounts",
  "/(app)/transactions",
  "/transactions",
  "/(app)/categories",
  "/categories",
]);

export default function AppLayout() {
  const pathname = usePathname();
  const colors = useColors();
  const showTabBar = TAB_BAR_SCREENS.has(pathname);

  return (
    <View style={{ flex: 1 }}>
      <Slot />

      {showTabBar && (
        <View
          className="absolute  bottom-6 left-1/2 -ml-42 w-85 h-18 flex-row items-center border rounded-4xl overflow-visible shadow-2xl px-2"
          style={{
            backgroundColor: colors.tabBar,
            borderColor: colors.hairline,
          }}
        >
          <TabBarButton
            Icon={HomeIcon}
            accessibilityLabel="Dashboard"
            isFocused={
              pathname === "/(app)/dashboard" ||
              pathname === "/dashboard" ||
              pathname === "/" ||
              pathname === "/(app)"
            }
            onPress={() => {
              router.navigate("/(app)/dashboard");
            }}
          />

          <TabBarButton
            Icon={AccountsIcon}
            accessibilityLabel="Accounts"
            isFocused={
              pathname === "/(app)/accounts" || pathname === "/accounts"
            }
            onPress={() => {
              router.navigate("/(app)/accounts");
            }}
          />

          <AddTabButton
            onPress={() => {
              router.push("/fab-sheet");
            }}
          />

          <TabBarButton
            Icon={TransactionsIcon}
            accessibilityLabel="Transactions"
            isFocused={
              pathname === "/(app)/transactions" || pathname === "/transactions"
            }
            onPress={() => {
              router.navigate("/(app)/transactions");
            }}
          />

          <TabBarButton
            Icon={SettingsIcon}
            accessibilityLabel="Settings"
            isFocused={
              pathname === "/(app)/settings" || pathname === "/settings"
            }
            onPress={() => {
              router.navigate("/(app)/settings");
            }}
          />
        </View>
      )}
    </View>
  );
}
