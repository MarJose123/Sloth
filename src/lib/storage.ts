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

import * as SecureStore from "expo-secure-store";

import type { ThemePreference } from "@/types";

/**
 * Wraps expo-secure-store for small boolean/string flags (onboarding state,
 * biometric preference, theme preference, screenshots flag).
 *
 * This is NOT where the SQLCipher database key lives — that is a separate,
 * longer-lived Keychain/Keystore entry managed by db/key.ts.
 */
const KEYS = {
  onboardingComplete: "sloth.onboarding_complete",
  biometricEnabled: "sloth.biometric_enabled",
  pinHash: "sloth.pin_hash",
  pinRetryState: "sloth.pin_retry_state",
  themePreference: "sloth.theme_preference",
  screenshotsEnabled: "sloth.screenshots_enabled",
  amountsHidden: "sloth.amounts_hidden",
} as const;

export const storage = {
  // ── onboarding ──────────────────────────────────────────────────────────────

  async getOnboardingComplete(): Promise<boolean> {
    return (await SecureStore.getItemAsync(KEYS.onboardingComplete)) === "true";
  },
  async setOnboardingComplete(value: boolean): Promise<void> {
    await SecureStore.setItemAsync(KEYS.onboardingComplete, String(value));
  },

  // ── biometrics ──────────────────────────────────────────────────────────────

  async getBiometricEnabled(): Promise<boolean> {
    return (await SecureStore.getItemAsync(KEYS.biometricEnabled)) === "true";
  },
  async setBiometricEnabled(value: boolean): Promise<void> {
    await SecureStore.setItemAsync(KEYS.biometricEnabled, String(value));
  },

  // ── PIN ─────────────────────────────────────────────────────────────────────

  async setPinHash(hash: string): Promise<void> {
    await SecureStore.setItemAsync(KEYS.pinHash, hash);
    await SecureStore.deleteItemAsync(KEYS.pinRetryState);
  },
  async getPinHash(): Promise<string | null> {
    return SecureStore.getItemAsync(KEYS.pinHash);
  },
  async removePinHash(): Promise<void> {
    await SecureStore.deleteItemAsync(KEYS.pinHash);
    await SecureStore.deleteItemAsync(KEYS.pinRetryState);
  },
  async getPinRetryState(): Promise<{
    failedAttempts: number;
    retryAfter: number;
  }> {
    const value = await SecureStore.getItemAsync(KEYS.pinRetryState);
    if (!value) return { failedAttempts: 0, retryAfter: 0 };
    try {
      const state = JSON.parse(value) as {
        failedAttempts?: unknown;
        retryAfter?: unknown;
      };
      return {
        failedAttempts:
          Number.isSafeInteger(state.failedAttempts) &&
          Number(state.failedAttempts) > 0
            ? Number(state.failedAttempts)
            : 0,
        retryAfter:
          Number.isFinite(state.retryAfter) && Number(state.retryAfter) > 0
            ? Number(state.retryAfter)
            : 0,
      };
    } catch {
      return { failedAttempts: 0, retryAfter: 0 };
    }
  },
  async setPinRetryState(state: {
    failedAttempts: number;
    retryAfter: number;
  }): Promise<void> {
    await SecureStore.setItemAsync(KEYS.pinRetryState, JSON.stringify(state));
  },
  async clearPinRetryState(): Promise<void> {
    await SecureStore.deleteItemAsync(KEYS.pinRetryState);
  },

  // ── unlock method ───────────────────────────────────────────────────────────

  /**
   * Whether the user has at least one unlock method configured (PIN and/or
   * biometrics). The cold-start boot flow uses this to decide whether to gate
   * the app behind the lock screen after onboarding is complete.
   */
  async hasUnlockMethod(): Promise<boolean> {
    const [pin, biometricsEnabled] = await Promise.all([
      this.getPinHash(),
      this.getBiometricEnabled(),
    ]);
    return pin !== null || biometricsEnabled;
  },

  // ── theme ───────────────────────────────────────────────────────────────────

  /** Returns "auto" when no preference has been stored (follow system). */
  async getThemePreference(): Promise<ThemePreference> {
    return (
      ((await SecureStore.getItemAsync(
        KEYS.themePreference,
      )) as ThemePreference) ?? "auto"
    );
  },
  async setThemePreference(value: ThemePreference): Promise<void> {
    await SecureStore.setItemAsync(KEYS.themePreference, value);
  },

  // ── screenshots ─────────────────────────────────────────────────────────────

  /**
   * Defaults to false (screenshots blocked) — the secure default.
   * RootLayout applies this preference through expo-screen-capture before
   * rendering sensitive screens.
   */
  async getScreenshotsEnabled(): Promise<boolean> {
    return (await SecureStore.getItemAsync(KEYS.screenshotsEnabled)) === "true";
  },
  async setScreenshotsEnabled(value: boolean): Promise<void> {
    await SecureStore.setItemAsync(KEYS.screenshotsEnabled, String(value));
  },

  // ── amounts visibility ───────────────────────────────────────────────────────

  /** Defaults to false (amounts visible) — the dashboard eye toggle. */
  async getAmountsHidden(): Promise<boolean> {
    return (await SecureStore.getItemAsync(KEYS.amountsHidden)) === "true";
  },
  async setAmountsHidden(value: boolean): Promise<void> {
    await SecureStore.setItemAsync(KEYS.amountsHidden, String(value));
  },
};
