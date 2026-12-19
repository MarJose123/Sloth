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

export function parseDateToEpochMs(value: string): number | null {
  const input = value.trim();
  const isoDate = /^(\d{4})-(\d{2})-(\d{2})$/.exec(input);
  const isoTimestamp = /^(\d{4})-(\d{2})-(\d{2})T/.exec(input);
  const usDate = /^(\d{1,2})\/(\d{1,2})\/(\d{4})$/.exec(input);

  if (isoDate) {
    return localDateToEpochMs(
      Number(isoDate[1]),
      Number(isoDate[2]),
      Number(isoDate[3]),
    );
  }
  if (usDate) {
    return localDateToEpochMs(
      Number(usDate[3]),
      Number(usDate[1]),
      Number(usDate[2]),
    );
  }
  if (
    isoTimestamp &&
    localDateToEpochMs(
      Number(isoTimestamp[1]),
      Number(isoTimestamp[2]),
      Number(isoTimestamp[3]),
    ) === null
  ) {
    return null;
  }

  const timestamp = Date.parse(input);
  return Number.isNaN(timestamp) ? null : timestamp;
}

export function formatLocalDate(date: Date): string {
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${date.getFullYear()}-${month}-${day}`;
}

function localDateToEpochMs(
  year: number,
  month: number,
  day: number,
): number | null {
  if (year < 1000 || year > 9999 || month < 1 || month > 12 || day < 1) {
    return null;
  }

  const date = new Date(year, month - 1, day);
  if (
    date.getFullYear() !== year ||
    date.getMonth() !== month - 1 ||
    date.getDate() !== day
  ) {
    return null;
  }
  return date.getTime();
}
