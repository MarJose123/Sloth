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

import { parseDateToEpochMs } from "@/lib/date";

describe("parseDateToEpochMs", () => {
  it("parses ISO dates as local calendar dates", () => {
    expect(parseDateToEpochMs("2025-01-15")).toBe(
      new Date(2025, 0, 15).getTime(),
    );
  });

  it("parses the form's month/day/year format", () => {
    expect(parseDateToEpochMs("01/15/2025")).toBe(
      new Date(2025, 0, 15).getTime(),
    );
  });

  it("rejects invalid and normalized calendar dates", () => {
    expect(parseDateToEpochMs("2025-02-30")).toBeNull();
    expect(parseDateToEpochMs("2025-02-30T12:00:00Z")).toBeNull();
    expect(parseDateToEpochMs("not a date")).toBeNull();
  });

  it("keeps ISO date-only values on the local calendar day east of UTC", () => {
    const previousTimezone = process.env.TZ;
    process.env.TZ = "Asia/Manila";
    try {
      expect(parseDateToEpochMs("2025-01-15")).toBe(
        new Date(2025, 0, 15).getTime(),
      );
    } finally {
      if (previousTimezone === undefined) delete process.env.TZ;
      else process.env.TZ = previousTimezone;
    }
  });
});
