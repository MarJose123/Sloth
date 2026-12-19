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

import { useCallback, useState } from "react";
import { StyleSheet, Text, View } from "react-native";
import { router, useFocusEffect, useLocalSearchParams } from "expo-router";
import Animated, { FadeInDown } from "react-native-reanimated";
import { PinDots } from "@/components/ui/PinDots";
import { Keypad } from "@/components/Keypad";
import { SlothAppIcon } from "@/components/SlothAppIcon";
import { BrassButton } from "@/components/ui/BrassButton";
import { TextLink } from "@/components/ui/TextLink";
import { GlowBackdrop } from "@/components/ui/GlowBackdrop";
import { getPinRetryDelayMs, hashPin, verifyPin } from "@/lib/pin";
import { storage } from "@/lib/storage";
import {
  clearPinRecovery,
  isSessionUnlocked,
  markPinRecovery,
  markSessionUnlocked,
} from "@/lib/sessionLock";
import {
  checkBiometricAvailability,
  authenticateWithBiometrics,
} from "@/lib/biometrics";
import { useColors } from "@/theme/ThemeContext";

const PIN_LENGTH = 6;

const BIOMETRICS_LOST_MESSAGE =
  "Face ID / Touch ID is no longer available on this device. Set a backup PIN to get back in.";
const BIOMETRICS_FAILED_MESSAGE = "Biometric didn't match. Try again.";

type LockMode = "lock" | "set";
type ViewState =
  | { screen: "resolving" }
  | { screen: "biometric"; error?: string }
  | { screen: "pin_verify"; error?: string };

export default function LockScreen() {
  const colors = useColors();
  const params = useLocalSearchParams<{ mode?: string }>();
  // "set" mode is only honored inside an already-unlocked session (a
  // settings-driven change-PIN flow). A cold-start deep link to
  // sloth://lock?mode=set must NOT be able to overwrite the PIN without
  // authenticating — it is forced into the normal unlock flow instead.
  const mode: LockMode =
    params.mode === "set" && isSessionUnlocked() ? "set" : "lock";

  const [view, setView] = useState<ViewState>({ screen: "resolving" });
  const [pinInput, setPinInput] = useState("");
  const [shakeKey, setShakeKey] = useState(0);
  const [bioUsable, setBioUsable] = useState(false);
  const [hasPin, setHasPin] = useState(false);
  const [pinFailedAttempts, setPinFailedAttempts] = useState(0);
  const [pinRetryUntil, setPinRetryUntil] = useState(0);

  // ── resolve unlock method on focus ─────────────────────────────────────────
  // useFocusEffect (not useEffect) so returning from the backup-PIN recovery
  // flow re-resolves and picks up the newly created PIN.
  useFocusEffect(
    useCallback(() => {
      let cancelled = false;

      async function resolveUnlockMethod() {
        clearPinRecovery();
        setView({ screen: "resolving" });

        if (mode === "set") {
          // Setting a new PIN — show PIN entry directly
          if (!cancelled) setView({ screen: "pin_verify" });
          return;
        }

        const [availability, biometricsEnabled, pinHash, retryState] =
          await Promise.all([
            checkBiometricAvailability(),
            storage.getBiometricEnabled(),
            storage.getPinHash(),
            storage.getPinRetryState(),
          ]);
        if (cancelled) return;

        const usable = availability.available && biometricsEnabled;
        const pinExists = pinHash !== null;
        setBioUsable(usable);
        setHasPin(pinExists);
        setPinFailedAttempts(retryState.failedAttempts);
        setPinRetryUntil(retryState.retryAfter);

        // No auto-prompt: land on the biometric screen so the user can
        // choose biometrics or PIN (when one exists) from the UI itself.
        setView(
          !usable
            ? pinExists
              ? { screen: "pin_verify" }
              : {
                  screen: "biometric",
                  error: BIOMETRICS_LOST_MESSAGE,
                }
            : { screen: "biometric" },
        );
      }

      resolveUnlockMethod();
      return () => {
        cancelled = true;
      };
    }, [mode]),
  );

  // ── PIN digit handler ────────────────────────────────────────────────────────
  const handleDigit = useCallback(
    async (digit: string) => {
      if (pinInput.length >= PIN_LENGTH) return;
      if (mode === "lock" && pinRetryUntil > Date.now()) {
        const seconds = Math.ceil((pinRetryUntil - Date.now()) / 1000);
        setView({
          screen: "pin_verify",
          error: `Too many attempts. Try again in ${seconds} seconds.`,
        });
        setPinInput("");
        return;
      }
      const next = pinInput + digit;
      setPinInput(next);

      if (next.length !== PIN_LENGTH) return;

      if (mode === "set") {
        // In set mode, we just return — parent handles redirect after pin-setup
        // This screen for "set" mode is used from settings to change PIN
        const hash = await hashPin(next);
        await storage.setPinHash(hash);
        router.back();
        return;
      }

      // lock mode — verify
      const storedHash = await storage.getPinHash();
      const result = storedHash
        ? await verifyPin(next, storedHash)
        : { verified: false };

      if (result.verified) {
        if (result.upgradedHash) await storage.setPinHash(result.upgradedHash);
        await storage.clearPinRetryState();
        markSessionUnlocked();
        router.replace("/(app)/dashboard");
      } else {
        const failedAttempts = pinFailedAttempts + 1;
        const delay = getPinRetryDelayMs(failedAttempts);
        const retryAfter = Date.now() + delay;
        await storage.setPinRetryState({ failedAttempts, retryAfter });
        setPinFailedAttempts(failedAttempts);
        setPinRetryUntil(retryAfter);
        setView({
          screen: "pin_verify",
          error: `Incorrect PIN. Try again in ${Math.ceil(delay / 1000)} seconds.`,
        });
        // Shake animation trigger
        setShakeKey((k) => k + 1);
        setPinInput("");
      }
    },
    [pinInput, mode, pinRetryUntil, pinFailedAttempts],
  );

  const handleBackspace = useCallback(() => {
    setPinInput((prev) => prev.slice(0, -1));
  }, []);

  const handleBiometricFallback = useCallback(async () => {
    const availability = await checkBiometricAvailability();
    if (!availability.available) return;
    const success = await authenticateWithBiometrics(
      "Unlock Sloth",
      hasPin ? "Use PIN instead" : "Cancel",
    );
    if (success) {
      await storage.clearPinRetryState();
      markSessionUnlocked();
      router.replace("/(app)/dashboard");
    } else {
      setView({
        screen: "biometric",
        error: hasPin
          ? "Biometric didn't match. Try again or use your PIN."
          : BIOMETRICS_FAILED_MESSAGE,
      });
    }
  }, [hasPin]);

  // ── render ───────────────────────────────────────────────────────────────────

  if (view.screen === "resolving") {
    // Brief gate while the unlock method resolves — avoids flashing the wrong
    // screen (e.g. biometric UI for a PIN-only user).
    return (
      <View
        className="flex-1"
        style={{
          backgroundColor: colors.surfaceBg,
        }}
      />
    );
  }

  if (view.screen === "biometric") {
    const lockedOut = !bioUsable && !hasPin;
    return (
      <View className="flex-1 " style={{ backgroundColor: colors.surfaceBg }}>
        {/* Glow layer anchored to the full screen — unaffected by content padding */}
        <View style={StyleSheet.absoluteFill} pointerEvents="none">
          <GlowBackdrop />
        </View>
        <View className="flex-1 items-center justify-center px-5">
          <Animated.View
            entering={FadeInDown.duration(450)}
            className="items-center"
          >
            {/* Brass brand-mark */}
            <View className="mb-2">
              <Text
                className="text-center font-mono text-[12.5px] uppercase tracking-[2px] "
                style={{ color: colors.brassText }}
              >
                Sloth
              </Text>
            </View>

            {/* Biometric ring with app logo */}
            <SlothAppIcon size={90} />

            <Text
              className="mb-2 mt-8 text-center font-fraunces-medium text-[24px] "
              style={{ color: colors.textPrimary }}
            >
              Welcome back
            </Text>
            <Text
              className="mb-10 text-center text-[14.5px]"
              style={{ color: colors.textSecondary }}
            >
              Unlock to see your accounts
            </Text>

            {bioUsable ? (
              <>
                <BrassButton
                  label="Unlock with Biometric"
                  onPress={handleBiometricFallback}
                />
                {view.error && (
                  <Text
                    className="mt-4 text-center text-[12.5px]"
                    style={{ color: colors.rust }}
                  >
                    {view.error}
                  </Text>
                )}
              </>
            ) : lockedOut ? (
              <>
                <Text
                  className="mb-4 text-center text-[12.5px]"
                  style={{ color: colors.rust }}
                >
                  {view.error ?? BIOMETRICS_LOST_MESSAGE}
                </Text>
                <TextLink
                  label="Set a backup PIN"
                  onPress={() => {
                    markPinRecovery();
                    router.push("/pin-setup");
                  }}
                />
              </>
            ) : null}

            {hasPin && (
              <TextLink
                label="Use PIN instead"
                onPress={() => setView({ screen: "pin_verify" })}
                className="mt-6"
              />
            )}
          </Animated.View>
        </View>
      </View>
    );
  }

  // PIN verify screen
  return (
    <View className="flex-1" style={{ backgroundColor: colors.surfaceBg }}>
      {/* Glow layer anchored to the full screen — unaffected by content padding */}
      <View style={StyleSheet.absoluteFill} pointerEvents="none">
        <GlowBackdrop />
      </View>
      <View className="flex-1 px-5 pb-5 pt-safe">
        <Animated.View entering={FadeInDown.duration(450)} className="flex-1">
          {/* Sloth locked eyebrow */}
          <Text
            className="mb-2 mt-15 text-center font-mono text-[12.5px] uppercase tracking-[2px]"
            style={{ color: colors.brassText }}
          >
            Sloth locked
          </Text>

          {/* Title */}
          <Text
            className="mb-8 mt-2.5 text-center font-fraunces-medium text-[22px]"
            style={{ color: colors.textPrimary }}
          >
            {mode === "set" ? "Create a 6-digit PIN" : "Enter your PIN"}
          </Text>

          {/* PIN dots */}
          <PinDots length={PIN_LENGTH} filledCount={pinInput.length} />
          {view.screen === "pin_verify" &&
            view.error &&
            pinInput.length === 0 && (
              <Text
                className="-mt-6 mb-5 text-center text-[12px]"
                style={{ color: colors.rust }}
              >
                {view.error}
              </Text>
            )}

          {/* Spacer pushes keypad to bottom */}
          <View className="flex-1" />

          {/* Keypad */}
          <Keypad
            key={shakeKey}
            onDigit={handleDigit}
            onBackspace={handleBackspace}
          />

          {/* Biometric fallback link */}
          {mode === "lock" && bioUsable && (
            <TextLink
              label="Use Biometric instead"
              onPress={handleBiometricFallback}
              className="mt-5"
            />
          )}
        </Animated.View>
      </View>
    </View>
  );
}
