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

import type { ThemePreference } from "@/types";

export function resolveScheme(
  preference: ThemePreference,
  systemScheme: "light" | "dark",
): "light" | "dark" {
  return preference === "auto" ? systemScheme : preference;
}

export function uniwindThemeFor(
  preference: ThemePreference,
): "light" | "dark" | "system" {
  return preference === "auto" ? "system" : preference;
}
