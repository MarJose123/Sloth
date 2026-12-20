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

import type { ReactNode } from "react";
import { useState, useCallback } from "react";
import { Alert, ScrollView, StyleSheet, Text, View } from "react-native";
import { Button } from "heroui-native/button";
import { router, useFocusEffect } from "expo-router";
import Animated, { FadeInDown } from "react-native-reanimated";
import * as ScreenCapture from "expo-screen-capture";
import { storage } from "@/lib/storage";
import { isSessionUnlocked, lockSession } from "@/lib/sessionLock";
import { useAmountsVisibility } from "@/hooks/useAmountsVisibility";
import { Toggle } from "@/components/ui/Toggle";
import { DonateQRModal } from "@/components/modals/DonateQRModal";
import { GlowBackdrop } from "@/components/ui/GlowBackdrop";
import * as Application from "expo-application";
import { Lucide } from "@react-native-vector-icons/lucide";
import type { LucideIconName } from "@react-native-vector-icons/lucide";
import { ChevronRightIcon } from "@/components/navigation/icons";
import type { ThemePreference } from "@/types";
import { useTheme, useColors } from "@/theme/ThemeContext";
import { useToast } from "@/hooks/useToast";

// ─── local primitives ────────────────────────────────────────────────────────

const THEME_OPTIONS: ThemePreference[] = ["light", "dark", "auto"];

function SegmentedThemeControl({
  value,
  onChange,
}: {
  value: ThemePreference;
  onChange: (v: ThemePreference) => void;
}) {
  const colors = useColors();
  return (
    <View
      className="flex-row rounded-[10px] p-0.5"
      style={{
        backgroundColor: colors.surfaceElevated,
      }}
    >
      {THEME_OPTIONS.map((option) => (
        <Button
          key={option}
          onPress={() => onChange(option)}
          variant="ghost"
          size="sm"
          accessibilityLabel={`${option} theme`}
          accessibilityState={{ selected: option === value }}
          className="h-8 min-h-0 rounded-lg px-2 py-1"
          style={{
            backgroundColor: option === value ? colors.brassText : undefined,
          }}
        >
          <Text
            className="text-[11.5px] font-manrope-bold capitalize"
            style={{
              color: option === value ? colors.parchment : colors.textSecondary,
            }}
          >
            {option}
          </Text>
        </Button>
      ))}
    </View>
  );
}

function SectionLabel({ label }: { label: string }) {
  const colors = useColors();
  return (
    <Text
      className="mb-2.5 mt-6 font-mono text-[11.5px] uppercase tracking-[0.08em]"
      style={{
        color: colors.brassText,
      }}
    >
      {label}
    </Text>
  );
}

function Chevron() {
  const colors = useColors();
  return <ChevronRightIcon size={18} color={colors.textSecondary} />;
}

function SettingsGroup({ children }: { children: ReactNode }) {
  const colors = useColors();
  return (
    <View
      className="rounded-2xl border px-3"
      style={{
        backgroundColor: colors.surfaceCard,
        borderColor: colors.hairline,
      }}
    >
      {children}
    </View>
  );
}

interface SettingsRowProps {
  icon: LucideIconName;
  title: string;
  description?: string;
  right?: ReactNode;
  onPress?: () => void;
  isLast?: boolean;
}

function SettingsRow({
  icon,
  title,
  description,
  right,
  onPress,
  isLast = false,
}: SettingsRowProps) {
  const colors = useColors();
  const content = (
    <View
      className="flex-row items-start gap-3 py-3.5"
      style={{
        borderColor: colors.hairline,
        borderBottomWidth: isLast ? 0 : StyleSheet.hairlineWidth,
      }}
    >
      <View
        className="h-[30px] w-[30px] flex-shrink-0 items-center justify-center rounded-[9px]"
        style={{
          backgroundColor: colors.surfaceElevated,
        }}
      >
        <Lucide name={icon} size={14} color={colors.brass} />
      </View>
      <View className="min-w-0 flex-1 flex-row flex-wrap items-start gap-x-3 gap-y-2">
        <View className="min-w-[72px] flex-1">
          <Text
            className="text-[14.5px] font-manrope-semibold"
            style={{
              color: colors.textPrimary,
            }}
          >
            {title}
          </Text>
          {description !== undefined && (
            <Text
              className="mt-0.5 text-[12px]"
              style={{
                color: colors.textSecondary,
              }}
            >
              {description}
            </Text>
          )}
        </View>
        {right}
      </View>
    </View>
  );

  if (onPress !== undefined) {
    return (
      <Button
        onPress={onPress}
        variant="ghost"
        accessibilityLabel={title}
        className="h-auto self-stretch active:opacity-70"
      >
        {content}
      </Button>
    );
  }

  return content;
}

// ─── screen ───────────────────────────────────────────────────────────────────

const APP_VERSION = Application.nativeApplicationVersion ?? "1.0.0";
const APP_BUILD_NUMBER = Application.nativeBuildVersion ?? "1";

export default function SettingsScreen() {
  const [biometricEnabled, setBiometricEnabled] = useState(false);
  const [screenshotsEnabled, setScreenshotsEnabled] = useState(false);
  const [pinHash, setPinHash] = useState<string | null>(null);
  const [showDonate, setShowDonate] = useState(false);
  const colors = useColors();
  const toast = useToast();
  const { amountsHidden, toggleAmountsHidden } = useAmountsVisibility();

  const { preference, loaded, setPreference } = useTheme();

  // Reload the persisted security flags on every focus — not just mount — so
  // the rows reflect PIN/biometric changes made on pushed screens (e.g. after
  // creating a backup PIN in /pin-setup and coming back).
  useFocusEffect(
    useCallback(() => {
      let cancelled = false;
      (async () => {
        const [bio, screenshots, storedPin] = await Promise.all([
          storage.getBiometricEnabled(),
          storage.getScreenshotsEnabled(),
          storage.getPinHash(),
        ]);
        if (cancelled) return;
        setBiometricEnabled(bio);
        setScreenshotsEnabled(screenshots);
        setPinHash(storedPin);
      })();
      return () => {
        cancelled = true;
      };
    }, []),
  );

  // ── preference handlers ──────────────────────────────────────────────────────

  const handleBiometricToggle = async (value: boolean) => {
    // Disabling biometrics requires a backup PIN to avoid lockout
    if (!value) {
      const hash = await storage.getPinHash();
      if (!hash) {
        toast.warning("Backup PIN required", {
          description:
            "Set a 6-digit backup PIN first so you can still access Sloth if biometrics fail.",
        });
        router.push("/pin-setup");
        return; // keep toggle on
      }
    }
    setBiometricEnabled(value);
    await storage.setBiometricEnabled(value);
  };

  const handleScreenshotsToggle = async (value: boolean) => {
    setScreenshotsEnabled(value);
    await storage.setScreenshotsEnabled(value);
    if (value) {
      await ScreenCapture.allowScreenCaptureAsync();
    } else {
      await ScreenCapture.preventScreenCaptureAsync();
    }
  };

  const handleThemeChange = (newPreference: ThemePreference) => {
    setPreference(newPreference);
  };

  // ── navigation / action helpers ──────────────────────────────────────────────

  const handleLockNow = useCallback(() => {
    if (!isSessionUnlocked()) return; // no unlock method configured
    lockSession();
    router.replace("/lock");
  }, []);

  // ── render ───────────────────────────────────────────────────────────────────

  return (
    <View
      className="flex-1 pt-safe"
      style={{
        backgroundColor: colors.surfaceBg,
      }}
    >
      {/* Glow layer anchored to the full screen — unaffected by content padding */}
      <View style={StyleSheet.absoluteFill} pointerEvents="none">
        <GlowBackdrop />
      </View>
      <ScrollView
        className="flex-1 px-5"
        contentContainerStyle={{ paddingTop: 8, paddingBottom: 48 }}
        showsVerticalScrollIndicator={false}
      >
        <Animated.View entering={FadeInDown.duration(450)}>
          <View className="mb-1 flex-row items-center gap-3">
            <Button
              onPress={() => router.back()}
              hitSlop={8}
              variant="ghost"
              isIconOnly
              accessibilityLabel="Back"
              className="active:opacity-60"
            >
              <Lucide name="arrow-left" size={22} color={colors.textPrimary} />
            </Button>
            <Text
              className="font-fraunces-medium text-[26px]"
              style={{ color: colors.textPrimary }}
            >
              Settings
            </Text>
          </View>
        </Animated.View>

        {/* ── Appearance ──────────────────────────────────────────────────── */}
        <SectionLabel label="Appearance" />
        <SettingsGroup>
          <SettingsRow
            icon="palette"
            title="Theme"
            description={
              preference === "auto"
                ? "Auto — follows your device theme"
                : preference === "dark"
                  ? "Dark theme active"
                  : "Light theme active"
            }
            right={
              loaded ? (
                <SegmentedThemeControl
                  value={preference}
                  onChange={handleThemeChange}
                />
              ) : null
            }
            isLast
          />
        </SettingsGroup>

        {/* ── Security ────────────────────────────────────────────────────── */}
        <SectionLabel label="Security" />
        <SettingsGroup>
          <SettingsRow
            icon="fingerprint"
            title="Face / Touch ID"
            description="Unlock Sloth with biometrics"
            right={
              <Toggle
                value={biometricEnabled}
                onValueChange={handleBiometricToggle}
                accessibilityLabel="Face / Touch ID"
              />
            }
          />
          <SettingsRow
            icon="key-round"
            title="Backup PIN"
            description={
              pinHash
                ? "Change or remove your backup PIN"
                : "Not set — add a backup PIN"
            }
            onPress={() => {
              if (!pinHash) {
                router.push("/pin-setup");
                return;
              }
              // Ask first — only open the PIN screen if the user chooses Update.
              Alert.alert(
                "Backup PIN",
                "Do you want to remove your backup PIN or set a new one?\n\nIf you remove it, biometrics can no longer be disabled unless you set a new backup PIN.",
                [
                  {
                    text: "Remove",
                    style: "destructive",
                    onPress: async () => {
                      await storage.removePinHash();
                      setPinHash(null);
                      toast.success("Backup PIN removed");
                    },
                  },
                  {
                    text: "Update",
                    onPress: () => router.push("/pin-setup"),
                  },
                  { text: "Cancel", style: "cancel" },
                ],
              );
            }}
            right={<Chevron />}
          />
          {(pinHash !== null || biometricEnabled) && (
            <SettingsRow
              icon="lock"
              title="Lock now"
              description="Lock the app immediately"
              onPress={handleLockNow}
            />
          )}
          <SettingsRow
            icon="shield"
            title="Allow screenshots"
            description={
              screenshotsEnabled
                ? "On — screen visible in app switcher"
                : "Off — screen hidden in app switcher"
            }
            right={
              <Toggle
                value={screenshotsEnabled}
                onValueChange={handleScreenshotsToggle}
                accessibilityLabel="Allow screenshots"
              />
            }
          />
          <SettingsRow
            icon="eye-off"
            title="Hide amounts"
            description={
              amountsHidden
                ? "On — balances and amounts are masked"
                : "Off — balances and amounts are visible"
            }
            right={
              <Toggle
                value={amountsHidden}
                onValueChange={toggleAmountsHidden}
                accessibilityLabel="Hide amounts"
              />
            }
            isLast
          />
        </SettingsGroup>

        {/* ── Data ────────────────────────────────────────────────────────── */}
        <SectionLabel label="Data" />
        <SettingsGroup>
          <SettingsRow
            icon="wallet"
            title="Accounts"
            description="Manage your accounts"
            onPress={() => router.navigate("/(app)/accounts")}
            right={<Chevron />}
          />
          <SettingsRow
            icon="tags"
            title="Categories"
            description="Manage expense types"
            onPress={() => router.push("/(app)/categories")}
            right={<Chevron />}
          />
          <SettingsRow
            icon="download"
            title="Export data"
            description="Export filtered transaction history as CSV"
            onPress={() => router.push("/export")}
            right={<Chevron />}
          />
          <SettingsRow
            icon="database"
            title="Backup & restore"
            description="Save or restore a passphrase-encrypted backup"
            onPress={() => router.push("/backup")}
            right={<Chevron />}
            isLast
          />
        </SettingsGroup>

        {/* ── Support ─────────────────────────────────────────────────────── */}
        <SectionLabel label="Support" />
        <SettingsGroup>
          <SettingsRow
            icon="heart"
            title="Donate"
            description="Support development directly"
            onPress={() => setShowDonate(true)}
            right={<Chevron />}
            isLast
          />
        </SettingsGroup>

        {/* ── About ───────────────────────────────────────────────────────── */}
        <SectionLabel label="About" />
        <SettingsGroup>
          <SettingsRow
            icon="info"
            title="About Sloth"
            description={`Version ${APP_VERSION} · license, source code`}
            onPress={() => router.push("/about")}
            right={<Chevron />}
            isLast
          />
        </SettingsGroup>

        {/* ── Build stamp ── */}
        <Text
          className="mt-8 text-center font-mono text-[11.5px]"
          style={{ color: colors.textSecondary }}
        >
          Sloth {APP_VERSION} ({APP_BUILD_NUMBER}) · GPLv3
        </Text>
      </ScrollView>

      {/* ── Donate modal ── */}
      <DonateQRModal
        visible={showDonate}
        onClose={() => setShowDonate(false)}
      />
    </View>
  );
}
