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

import { Image, ScrollView, Text, View } from "react-native";
import { Button } from "heroui-native/button";
import { documentDirectory } from "expo-file-system/legacy";
import type { AccountWithBalance } from "@/types";
import { useColors } from "@/theme/ThemeContext";
import { resolveLogoSrc } from "@/lib/logoResolver";
import Color from "color";

interface AccountSwitcherProps {
  accounts: AccountWithBalance[];
  selectedAccountId: string | null;
  onSelect: (accountId: string | null) => void;
}

export function AccountSwitcher({
  accounts,
  selectedAccountId,
  onSelect,
}: AccountSwitcherProps) {
  const colors = useColors();
  return (
    <ScrollView
      horizontal
      showsHorizontalScrollIndicator={false}
      className="-mx-5 mb-4.5"
    >
      <View className="flex-row gap-2 px-5">
        <AccountChip
          label="All accounts"
          dotColor={colors.brass}
          active={selectedAccountId === null}
          onPress={() => onSelect(null)}
        />
        {accounts.map((account) => (
          <AccountChip
            key={account.id}
            label={account.name}
            dotColor={account.colorHex}
            logoKey={account.logoKey}
            active={selectedAccountId === account.id}
            onPress={() => onSelect(account.id)}
          />
        ))}
      </View>
    </ScrollView>
  );
}

interface AccountChipProps {
  label: string;
  dotColor: string;
  logoKey?: string | null;
  active: boolean;
  onPress: () => void;
}

function AccountChip({
  label,
  dotColor,
  logoKey,
  active,
  onPress,
}: AccountChipProps) {
  const colors = useColors();
  const logoSrc = resolveLogoSrc(logoKey ?? null);

  return (
    <Button
      onPress={onPress}
      variant="ghost"
      accessibilityLabel={label}
      accessibilityState={{ selected: active }}
      className="flex-row items-center gap-1.5 rounded-full border px-3.5 py-2"
      style={{
        borderColor: active
          ? Color(colors.brass).alpha(0.5).toString()
          : colors.hairline,
        backgroundColor: active
          ? Color(colors.brass).alpha(0.1).toString()
          : undefined,
      }}
    >
      {logoSrc?.type === "bundled" && logoSrc.source ? (
        <Image
          source={logoSrc.source}
          style={{ width: 18, height: 18 }}
          resizeMode="cover"
          className="rounded-full"
        />
      ) : logoSrc?.type === "uri" && logoSrc.uri ? (
        <Image
          source={{ uri: `${documentDirectory}${logoSrc.uri}` }}
          style={{ width: 18, height: 18 }}
          resizeMode="cover"
          className="rounded-full"
        />
      ) : (
        <View
          className="h-[7px] w-[7px] rounded-full"
          style={{ backgroundColor: dotColor }}
        />
      )}
      <Text
        className="text-[12.5px] font-manrope-semibold"
        style={{
          color: active ? colors.textPrimary : colors.textSecondary,
        }}
      >
        {label}
      </Text>
    </Button>
  );
}
