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

import { Button } from "heroui-native/button";
import { useColors } from "@/theme/ThemeContext";

interface TextLinkProps {
  label: string;
  onPress: () => void;
  className?: string;
}

export function TextLink({ label, onPress, className = "" }: TextLinkProps) {
  const colors = useColors();
  return (
    <Button
      onPress={onPress}
      accessibilityRole="button"
      variant="ghost"
      className={`items-center py-1 ${className}`}
    >
      <Button.Label
        className="text-center text-[14.5px] underline"
        style={{ color: colors.textSecondary }}
      >
        {label}
      </Button.Label>
    </Button>
  );
}
