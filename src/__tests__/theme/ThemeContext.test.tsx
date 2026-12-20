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

import { resolveScheme, uniwindThemeFor } from "@/theme/themeUtils";

describe("theme mappings", () => {
  it.each([
    ["light", "dark", "light"],
    ["dark", "light", "dark"],
    ["auto", "light", "light"],
    ["auto", "dark", "dark"],
  ] as const)(
    "resolves %s preference with %s system appearance to %s",
    (preference, systemScheme, expected) => {
      expect(resolveScheme(preference, systemScheme)).toBe(expected);
    },
  );

  it.each([
    ["light", "light"],
    ["dark", "dark"],
    ["auto", "system"],
  ] as const)(
    "maps %s preference to Uniwind theme %s",
    (preference, expected) => {
      expect(uniwindThemeFor(preference)).toBe(expected);
    },
  );
});
