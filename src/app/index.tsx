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

import { useEffect, useState } from "react";
import { Redirect } from "expo-router";
import { Text, View } from "react-native";
import { Button } from "heroui-native/button";
import { SplashScreen as CustomSplash } from "@/screens/SplashScreen";
import { storage } from "@/lib/storage";
import { getDb } from "@/lib/db/client";
import { isSessionUnlocked } from "@/lib/sessionLock";
import { useColors } from "@/theme/ThemeContext";

type BootState =
  | { status: "checking" }
  | { status: "error"; message: string }
  | { status: "needs_onboarding" }
  | { status: "locked" }
  | { status: "ready" };

export default function Index() {
  const [boot, setBoot] = useState<BootState>({ status: "checking" });
  const [retryToken, setRetryToken] = useState(0);
  const colors = useColors();

  useEffect(() => {
    let cancelled = false;

    async function resolveBootState() {
      try {
        await getDb(); // opens (or creates) the encrypted DB and runs migrations
        const onboardingComplete = await storage.getOnboardingComplete();
        if (cancelled) return;
        if (!onboardingComplete) {
          setBoot({ status: "needs_onboarding" });
          return;
        }
        // Returning user: if they set up a PIN and/or biometrics during
        // onboarding, gate the app behind the lock screen on cold start.
        // (Skip the gate when already unlocked this session.)
        const hasUnlockMethod = await storage.hasUnlockMethod();
        if (cancelled) return;
        setBoot(
          hasUnlockMethod && !isSessionUnlocked()
            ? { status: "locked" }
            : { status: "ready" },
        );
      } catch (err) {
        if (cancelled) return;
        setBoot({
          status: "error",
          message:
            err instanceof Error ? err.message : "Failed to open database",
        });
      }
    }

    resolveBootState();
    return () => {
      cancelled = true;
    };
  }, [retryToken]);

  if (boot.status === "checking") return <CustomSplash />;
  if (boot.status === "error") {
    return (
      <View
        className="flex-1 items-center justify-center px-8 pt-safe"
        style={{ backgroundColor: colors.surfaceBg }}
      >
        <Text
          className="mb-3 text-center font-fraunces-medium text-[24px]"
          style={{ color: colors.textPrimary }}
        >
          {"Sloth couldn't open your data"}
        </Text>
        <Text
          className="mb-6 text-center text-[13px]"
          style={{ color: colors.textSecondary }}
        >
          {boot.message}
        </Text>
        <Button
          onPress={() => {
            setBoot({ status: "checking" });
            setRetryToken((token) => token + 1);
          }}
          variant="ghost"
          accessibilityLabel="Try again"
          className="min-h-11 rounded-2xl px-6 py-3 active:opacity-70"
          style={{ backgroundColor: colors.brassButton }}
        >
          <Text
            className="font-manrope-bold text-[14px]"
            style={{ color: colors.buttonLabel }}
          >
            {"Try again"}
          </Text>
        </Button>
      </View>
    );
  }
  if (boot.status === "needs_onboarding")
    return <Redirect href="/onboarding/welcome" />;
  if (boot.status === "locked") return <Redirect href="/lock" />;
  return <Redirect href="/(app)/dashboard" />;
}
