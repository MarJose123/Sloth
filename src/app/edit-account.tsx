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

import { useCallback, useEffect, useMemo, useState } from "react";
import {
  Image,
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  Text,
  View,
} from "react-native";
import { Button } from "heroui-native/button";
import { Input } from "heroui-native/input";
import { router, useLocalSearchParams } from "expo-router";
import Animated, { FadeInDown } from "react-native-reanimated";
import * as DocumentPicker from "expo-document-picker";
import {
  documentDirectory,
  makeDirectoryAsync,
  copyAsync,
} from "expo-file-system/legacy";
import { ImageManipulator, SaveFormat } from "expo-image-manipulator";
import {
  getAccountById,
  updateAccount,
  type AccountType,
} from "@/lib/db/repositories/accounts";
import { Lucide } from "@react-native-vector-icons/lucide";
import type { LucideIconName } from "@react-native-vector-icons/lucide";
import { useColors } from "@/theme/ThemeContext";
import { colors } from "@/theme/colors";
import { BANK_LOGOS } from "@/lib/logoResolver";
import { FormField } from "@/components/ui/FormField";
import { SkeletonList } from "@/components/ui/Skeleton";
import { useToast } from "@/hooks/useToast";
import { useForm, Controller, type Resolver } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import Color from "color";
import { TimeDepositFields } from "@/components/ui/TimeDepositFields";
import {
  type AccountFormData,
  interestPayoutFieldSchema,
  interestRateFieldSchema,
  interestRateFromBps,
  interestRateToBps,
  parsePlacementTermMonths,
  placementTermFieldSchema,
} from "@/lib/timeDeposit";
import type { InterestPayout } from "@/types";

// ─── schema ────────────────────────────────────────────────────────────────

function buildAccountSchema(isTimeDeposit: boolean) {
  if (!isTimeDeposit) {
    return z.object({
      name: z.string().min(1, "Enter an account name"),
      interestRate: z.string().optional(),
      placementTerm: z.string().optional(),
      interestPayout: z.string().optional(),
      note: z.string().optional(),
    });
  }
  return z.object({
    name: z.string().min(1, "Enter an account name"),
    interestRate: interestRateFieldSchema,
    placementTerm: placementTermFieldSchema,
    interestPayout: interestPayoutFieldSchema,
    note: z.string().optional(),
  });
}

// ─── constants ────────────────────────────────────────────────────────────────

const ACCOUNT_TYPES: {
  type: AccountType;
  label: string;
  icon: LucideIconName;
}[] = [
  { type: "wallet", label: "Wallet", icon: "wallet" },
  { type: "savings", label: "Savings", icon: "piggy-bank" },
  { type: "credit", label: "Credits", icon: "credit-card" },
  { type: "investment", label: "Investment", icon: "trending-up" },
  { type: "loan", label: "Loan", icon: "hand-coins" },
  { type: "time-deposit", label: "Time Deposit", icon: "calendar-clock" },
];

const BADGE_MODES: {
  key: "logo" | "custom";
  label: string;
  icon: LucideIconName;
}[] = [
  { key: "logo", label: "Logo", icon: "building" },
  { key: "custom", label: "Custom", icon: "upload" },
];

// ─── helpers ─────────────────────────────────────────────────────────────────

// ─── logo grid item ───────────────────────────────────────────────────────────

function LogoGridItem({
  source,
  name,
  selected,
  onPress,
}: {
  source: ReturnType<typeof require>;
  name: string;
  selected: boolean;
  onPress: () => void;
}) {
  const c = useColors();
  return (
    <Button
      variant="ghost"
      onPress={onPress}
      className="active:opacity-70"
      style={{ width: "30%" }}
    >
      <View
        className="items-center justify-center rounded-[13px] border p-3"
        style={{
          borderColor: selected ? colors.brass : c.hairline,
          backgroundColor: selected
            ? Color(colors.brass).alpha(0.1).toString()
            : c.surfaceCard,
          borderWidth: selected ? 2 : 1,
        }}
      >
        <Image
          source={source}
          style={{ width: 48, height: 48, resizeMode: "contain" }}
        />
        <Text
          className="mt-1 text-[10px] font-manrope-medium text-center"
          style={{ color: c.textSecondary }}
          numberOfLines={1}
        >
          {name}
        </Text>
      </View>
    </Button>
  );
}

// ─── screen ───────────────────────────────────────────────────────────────────

export default function EditAccountScreen() {
  const c = useColors();
  const toast = useToast();
  const { id } = useLocalSearchParams<{ id: string }>();
  const [isLoading, setIsLoading] = useState(true);
  const [isSaving, setIsSaving] = useState(false);
  const [selectedType, setSelectedType] = useState<AccountType>("wallet");
  const isTimeDeposit = selectedType === "time-deposit";
  const [badgeMode, setBadgeMode] = useState<"logo" | "custom">("logo");
  const [storedColorHex, setStoredColorHex] = useState<string>(colors.brass);
  const [selectedLogoKey, setSelectedLogoKey] = useState<string | null>(null);
  const [customLogoUri, setCustomLogoUri] = useState<string | null>(null);
  const [isProcessing, setIsProcessing] = useState(false);

  const {
    handleSubmit,
    control,
    reset,
    formState: { errors },
  } = useForm<AccountFormData>({
    resolver: useMemo(
      () =>
        zodResolver(
          buildAccountSchema(isTimeDeposit),
        ) as unknown as Resolver<AccountFormData>,
      [isTimeDeposit],
    ),
    defaultValues: {
      name: "",
      interestRate: "",
      placementTerm: "",
      interestPayout: "",
      note: "",
    },
  });

  // ── Load account data ──────────────────────────────────────────────────

  useEffect(() => {
    if (!id) return;

    (async () => {
      try {
        const account = await getAccountById(id);
        if (!account) {
          toast.error("Account not found");
          router.back();
          return;
        }

        reset({
          name: account.name,
          interestRate: interestRateFromBps(account.interestRateBps),
          placementTerm: account.placementTermMonths?.toString() ?? "",
          interestPayout: account.interestPayout ?? "",
          note: account.note ?? "",
        });
        setSelectedType(account.type);
        setStoredColorHex(account.colorHex);

        // Determine badge mode from logoKey
        if (account.logoKey && account.logoKey.startsWith("bank/")) {
          setBadgeMode("logo");
          setSelectedLogoKey(account.logoKey);
        } else if (account.logoKey && account.logoKey.startsWith("custom/")) {
          setBadgeMode("custom");
          const filename = account.logoKey.slice("custom/".length);
          const uri = `${documentDirectory}account-logos/${filename}`;
          setCustomLogoUri(uri);
        } else {
          // No logo selected — keep the badge unset and let the user pick
          // Logo or Custom. colorHex is preserved as a display fallback.
          setBadgeMode("logo");
        }
      } catch (err) {
        toast.error("Could not load account", {
          description:
            err instanceof Error ? err.message : "Something went wrong.",
        });
        router.back();
      } finally {
        setIsLoading(false);
      }
    })();
  }, [id, reset]); // eslint-disable-line react-hooks/exhaustive-deps

  // ── Derived preview ────────────────────────────────────────────────────

  let resolvedLogoKey: string | null = null;
  let previewSource: ReturnType<typeof require> | { uri: string } | null = null;

  if (badgeMode === "logo" && selectedLogoKey) {
    resolvedLogoKey = selectedLogoKey;
    const found = BANK_LOGOS.find((l) => l.key === selectedLogoKey);
    if (found) previewSource = found.source;
  } else if (badgeMode === "custom" && customLogoUri) {
    resolvedLogoKey = `custom/${customLogoUri.split("/").pop()}`;
    previewSource = { uri: customLogoUri };
  }

  // ── Save handler ───────────────────────────────────────────────────────

  const onSubmit = useCallback(
    async (data: AccountFormData) => {
      if (!id) return;
      setIsSaving(true);
      try {
        await updateAccount({
          id,
          name: data.name.trim(),
          type: selectedType,
          colorHex: storedColorHex,
          logoKey: resolvedLogoKey,
          timeDeposit: isTimeDeposit
            ? {
                interestRateBps: interestRateToBps(data.interestRate ?? ""),
                placementTermMonths: parsePlacementTermMonths(
                  data.placementTerm ?? "",
                ),
                interestPayout: data.interestPayout as InterestPayout,
                note: data.note,
              }
            : undefined,
        });
        router.back();
      } catch (err) {
        toast.error("Could not save changes", {
          description:
            err instanceof Error ? err.message : "Something went wrong.",
        });
      } finally {
        setIsSaving(false);
      }
    },
    [id, selectedType, storedColorHex, resolvedLogoKey, toast, isTimeDeposit],
  );

  const handleSave = handleSubmit(onSubmit, (fieldErrors) => {
    const entry = Object.entries(fieldErrors)[0];
    if (entry) {
      const [, error] = entry;
      toast.warning("Name", { description: error.message as string });
    }
  });

  // ── Custom image picker ────────────────────────────────────────────────

  const handlePickImage = useCallback(async () => {
    try {
      const result = await DocumentPicker.getDocumentAsync({
        type: "image/*",
        copyToCacheDirectory: true,
      });

      if (result.canceled) return;
      const asset = result.assets?.[0];
      if (!asset?.uri) return;

      setIsProcessing(true);

      const context = ImageManipulator.manipulate(asset.uri);
      context.resize({ width: 400 });
      const imageRef = await context.renderAsync();
      const manipResult = await imageRef.saveAsync({
        format: SaveFormat.PNG,
        compress: 0.9,
      });

      const destDir = `${documentDirectory}account-logos/`;
      await makeDirectoryAsync(destDir, { intermediates: true });
      const dest = `${destDir}${Date.now()}.png`;
      await copyAsync({ from: manipResult.uri, to: dest });

      setCustomLogoUri(dest);
      setBadgeMode("custom");
      setSelectedLogoKey(null);
    } catch {
      toast.error("Could not process the image", {
        description: "Please try again.",
      });
    } finally {
      setIsProcessing(false);
    }
  }, [toast]);

  const handleCropToSquare = useCallback(async () => {
    if (!customLogoUri) return;
    setIsProcessing(true);
    try {
      const context = ImageManipulator.manipulate(customLogoUri);
      context.resize({ width: 400, height: 400 });
      const imageRef = await context.renderAsync();
      const manipResult = await imageRef.saveAsync({
        format: SaveFormat.PNG,
        compress: 0.9,
      });

      const destDir = `${documentDirectory}account-logos/`;
      await makeDirectoryAsync(destDir, { intermediates: true });
      const dest = `${destDir}${Date.now()}-cropped.png`;
      await copyAsync({ from: manipResult.uri, to: dest });

      setCustomLogoUri(dest);
    } catch {
      toast.error("Could not crop the image");
    } finally {
      setIsProcessing(false);
    }
  }, [customLogoUri, toast]);

  const handleBadgeModeChange = (mode: "logo" | "custom") => {
    setBadgeMode(mode);
    if (mode !== "logo") setSelectedLogoKey(null);
    if (mode !== "custom") setCustomLogoUri(null);
  };

  // ── Loading state ──────────────────────────────────────────────────────

  if (isLoading) {
    return (
      <View
        className="flex-1 px-5 pt-safe"
        style={{ backgroundColor: c.surfaceBg }}
      >
        <View className="py-10">
          <SkeletonList rows={4} rowHeight={68} />
        </View>
      </View>
    );
  }

  return (
    <View className="flex-1 pt-safe" style={{ backgroundColor: c.surfaceBg }}>
      <KeyboardAvoidingView
        behavior={Platform.OS === "ios" ? "padding" : "height"}
        style={{ flex: 1 }}
      >
        <ScrollView
          className="flex-1 px-5"
          contentContainerStyle={{ paddingTop: 8, paddingBottom: 32 }}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
        >
          <Animated.View entering={FadeInDown.duration(450)}>
            {/* ── Header ── */}
            <View className="mb-8 flex-row items-center justify-between">
              <Button
                variant="ghost"
                onPress={() => router.back()}
                className="active:opacity-60"
              >
                <Text
                  className="text-[14.5px]"
                  style={{ color: c.textSecondary }}
                >
                  Cancel
                </Text>
              </Button>
              <Text
                className="font-fraunces-medium text-[20px]"
                style={{ color: c.textPrimary }}
              >
                Edit account
              </Text>
              <Button
                variant="ghost"
                onPress={() => void handleSave()}
                isDisabled={isSaving}
                className="active:opacity-60"
              >
                <Text
                  className="font-manrope-bold text-[13px]"
                  style={{ opacity: isSaving ? 0.4 : 1, color: c.brass }}
                >
                  Save
                </Text>
              </Button>
            </View>
          </Animated.View>

          {/* ── Account name ── */}
          <FormField label="Account name" error={errors.name?.message}>
            <Controller
              control={control}
              name="name"
              render={({ field: { onChange, onBlur, value } }) => (
                <Input
                  value={value}
                  onChangeText={onChange}
                  onBlur={onBlur}
                  placeholder="e.g. BPI Savings"
                  placeholderTextColor={c.textSecondary}
                  className="text-sm"
                  autoCapitalize="words"
                  returnKeyType="next"
                  style={{ color: c.textPrimary }}
                />
              )}
            />
          </FormField>

          <View className="mb-5" />

          {/* ── Type selector ── */}
          <Text
            className="mb-2 font-mono text-[10.5px] uppercase tracking-[0.08em]"
            style={{ color: c.brassText }}
          >
            Type
          </Text>
          <View className="mb-5 flex-row flex-wrap gap-2">
            {ACCOUNT_TYPES.map(({ type, label, icon }) => {
              const active = selectedType === type;
              return (
                <Button
                  variant="ghost"
                  key={type}
                  onPress={() => setSelectedType(type)}
                  className="flex-1 basis-[45%] flex-col gap-2 rounded-[13px] border p-3.5 active:opacity-80"
                  style={{
                    borderColor: active
                      ? Color(colors.brass).alpha(0.5).toString()
                      : c.hairline,
                    backgroundColor: active
                      ? Color(colors.brass).alpha(0.1).toString()
                      : c.surfaceCard,
                  }}
                >
                  <Lucide
                    name={icon}
                    size={20}
                    color={active ? colors.brass : c.textSecondary}
                  />
                  <Text
                    className="text-[12.5px] font-manrope-semibold"
                    style={{ color: active ? c.textPrimary : c.textSecondary }}
                  >
                    {label}
                  </Text>
                </Button>
              );
            })}
          </View>

          {/* ── Time-deposit details (conditional) ── */}
          {isTimeDeposit && (
            <View className="mb-5">
              <Text
                className="mb-2 font-mono text-[10.5px] uppercase tracking-[0.08em]"
                style={{ color: c.brassText }}
              >
                Time deposit details
              </Text>
              <TimeDepositFields control={control} errors={errors} />
            </View>
          )}

          {/* ── Badge ── */}
          <Text
            className="mb-2 font-mono text-[10.5px] uppercase tracking-[0.08em]"
            style={{ color: c.brassText }}
          >
            Badge
          </Text>

          {/* Preview badge */}
          <View className="mb-4 items-center">
            {previewSource ? (
              // Distinct keys so React mounts/unmounts the branches instead of
              // reusing one View whose className swaps CSS variables (which
              // would reset state and re-mount children).
              <View
                key="badge-preview"
                className="h-16 w-16 items-center justify-center overflow-hidden rounded-2xl"
              >
                <Image
                  source={previewSource}
                  style={{ width: 56, height: 56 }}
                  resizeMode="cover"
                />
              </View>
            ) : (
              <View
                key="badge-placeholder"
                className="h-16 w-16 items-center justify-center rounded-2xl border-2 border-dashed"
                style={{ borderColor: c.hairline }}
              >
                <Lucide name="image" size={22} color={c.textSecondary} />
              </View>
            )}
          </View>

          {/* ── Mode pills ── */}
          <View
            className="mb-4 flex-row rounded-[10px] p-0.5"
            style={{ backgroundColor: c.surfaceElevated }}
          >
            {BADGE_MODES.map((mode) => {
              const active = badgeMode === mode.key;
              return (
                <Button
                  variant="ghost"
                  key={mode.key}
                  onPress={() => handleBadgeModeChange(mode.key)}
                  className="flex-1 flex-row items-center justify-center gap-1.5 rounded-lg px-2 py-2 active:opacity-80"
                  style={{
                    backgroundColor: active ? c.brassButton : undefined,
                  }}
                >
                  <Lucide
                    name={mode.icon}
                    size={14}
                    color={active ? c.buttonLabel : c.textSecondary}
                  />
                  <Text
                    className="text-[11px] font-manrope-bold"
                    style={{
                      color: active ? c.buttonLabel : c.textSecondary,
                    }}
                  >
                    {mode.label}
                  </Text>
                </Button>
              );
            })}
          </View>

          {/* ── Mode content ── */}
          {badgeMode === "logo" && (
            <ScrollView
              className="mb-5"
              style={{ maxHeight: 260 }}
              nestedScrollEnabled
              showsVerticalScrollIndicator={false}
            >
              <View className="flex-row flex-wrap gap-2 mb-4">
                {BANK_LOGOS.map((logo) => (
                  <LogoGridItem
                    key={logo.key}
                    source={logo.source}
                    name={logo.name}
                    selected={selectedLogoKey === logo.key}
                    onPress={() => setSelectedLogoKey(logo.key)}
                  />
                ))}
              </View>
            </ScrollView>
          )}

          {badgeMode === "custom" && (
            <View className="mb-5 items-center">
              {isProcessing ? (
                <View className="items-center gap-3 py-8">
                  <Text
                    className="text-[13px] font-manrope-semibold"
                    style={{ color: c.textSecondary }}
                  >
                    Processing image\u2026
                  </Text>
                </View>
              ) : customLogoUri ? (
                <View className="items-center gap-3">
                  <View
                    className="h-[120px] w-[120px] items-center justify-center overflow-hidden rounded-2xl"
                    style={{ backgroundColor: "transparent" }}
                  >
                    <Image
                      source={{ uri: customLogoUri }}
                      style={{ width: 100, height: 100 }}
                      resizeMode="contain"
                    />
                  </View>
                  <View className="flex-row gap-2">
                    <Button
                      variant="ghost"
                      onPress={handleCropToSquare}
                      className="rounded-lg px-4 py-2 active:opacity-70"
                      style={{ backgroundColor: c.surfaceElevated }}
                    >
                      <Text
                        className="text-[12px] font-manrope-semibold"
                        style={{ color: c.brassText }}
                      >
                        Crop to square
                      </Text>
                    </Button>
                    <Button
                      variant="ghost"
                      onPress={handlePickImage}
                      className="rounded-lg px-4 py-2 active:opacity-70"
                      style={{ backgroundColor: c.surfaceElevated }}
                    >
                      <Text
                        className="text-[12px] font-manrope-semibold"
                        style={{ color: c.brassText }}
                      >
                        Change image
                      </Text>
                    </Button>
                  </View>
                </View>
              ) : (
                <Button
                  variant="ghost"
                  onPress={handlePickImage}
                  className="w-full items-center gap-2 rounded-2xl border-2 border-dashed py-8 active:opacity-70"
                  style={{ borderColor: c.hairline }}
                >
                  <Lucide name="image-plus" size={32} color={c.textSecondary} />
                  <Text
                    className="text-[13px] font-manrope-semibold"
                    style={{ color: c.textSecondary }}
                  >
                    Tap to upload an image
                  </Text>
                  <Text
                    className="text-[11px] font-manrope"
                    style={{ color: c.textSecondary }}
                  >
                    PNG, JPG, WEBP
                  </Text>
                </Button>
              )}
            </View>
          )}

          <View className="mb-8" />

          {/* ── Save button ── */}
          <Button
            variant="ghost"
            onPress={() => void handleSave()}
            isDisabled={isSaving}
            className="rounded-2xl py-4 active:opacity-80"
            style={{
              opacity: isSaving ? 0.6 : 1,
              backgroundColor: c.brassButton,
            }}
          >
            <Text
              className="text-center font-manrope-bold text-sm"
              style={{ color: c.buttonLabel }}
            >
              {isSaving ? "Saving\u2026" : "Save changes"}
            </Text>
          </Button>
        </ScrollView>
      </KeyboardAvoidingView>
    </View>
  );
}
