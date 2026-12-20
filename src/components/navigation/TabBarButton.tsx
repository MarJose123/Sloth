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
import { Button } from "heroui-native/button";
import { useColors } from "@/theme/ThemeContext";
import type { TabIconProps } from "@/types";

interface TabBarButtonProps {
  Icon: React.ComponentType<TabIconProps>;
  accessibilityLabel?: string;
  isFocused?: boolean;
  onPress: () => void;
}

export function TabBarButton({
  Icon,
  accessibilityLabel = "Tab",
  isFocused,
  onPress,
}: TabBarButtonProps) {
  const colors = useColors();
  const color = isFocused ? colors.brass : colors.textSecondary;

  return (
    <Button
      onPress={onPress}
      variant="ghost"
      accessibilityRole="tab"
      accessibilityLabel={accessibilityLabel}
      accessibilityState={{ selected: isFocused }}
      className="min-h-11 flex-1 items-center justify-center active:opacity-70"
    >
      <View className="items-center justify-center w-8 h-8">
        <Icon size={24} color={color} />
      </View>
    </Button>
  );
}
