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

import { useCallback, useRef, useState } from "react";
import { Text, View } from "react-native";
import { Dialog } from "heroui-native/dialog";
import { Button } from "heroui-native/button";
import { Lucide } from "@react-native-vector-icons/lucide";
import { Asset } from "expo-asset";
import { Image } from "expo-image";
import { File, Paths } from "expo-file-system";
import {
  Asset as MediaAsset,
  requestPermissionsAsync,
} from "expo-media-library";
import { useColors } from "@/theme/ThemeContext";
import { toast } from "@/hooks/useToast";

// ─── asset ────────────────────────────────────────────────────────────────────

const QR_ASSET = require("../../../assets/donationQrph.jpg");

// ─── component ────────────────────────────────────────────────────────────────

interface DonateQRModalProps {
  visible: boolean;
  onClose: () => void;
}

export function DonateQRModal({ visible, onClose }: DonateQRModalProps) {
  const colors = useColors();
  const [saved, setSaved] = useState(false);
  const toastTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const handleSave = useCallback(async () => {
    try {
      // Request photo library permission (write-only is enough to save)
      const { status } = await requestPermissionsAsync(true);
      if (status !== "granted") {
        toast.error("Permission Required", {
          description:
            "Sloth needs access to your photo library to save the QR code.",
        });
        return;
      }

      // Resolve the bundled asset to a real file:// path, then copy to a
      // writable location (resolveAssetSource URIs use non-file schemes that
      // File.copy() rejects).
      const asset = await Asset.fromModule(QR_ASSET).downloadAsync();
      const sourceFile = new File(asset.localUri ?? asset.uri);
      const destFile = new File(Paths.cache, "sloth-donation-qr.jpg");
      await sourceFile.copy(destFile, { overwrite: true });

      // Save to device gallery via the class-based API
      await MediaAsset.create(destFile.uri);

      // Show success toast
      setSaved(true);
      if (toastTimer.current) clearTimeout(toastTimer.current);
      toastTimer.current = setTimeout(() => setSaved(false), 2500);
    } catch (err) {
      const message =
        err instanceof Error ? err.message : "An unexpected error occurred.";
      toast.error("Save Failed", { description: message });
      console.error("Error saving QR code:", err);
    }
  }, []);

  return (
    <Dialog
      isOpen={visible}
      onOpenChange={(isOpen) => {
        if (!isOpen) onClose();
      }}
    >
      <Dialog.Portal unstable_accessibilityContainerViewIsModal>
        <Dialog.Overlay />
        <Dialog.Content
          className="w-[82%] rounded-[22px] border p-[26px]"
          style={{
            borderColor: colors.hairline,
            backgroundColor: colors.surfaceCard,
            overflow: "visible",
          }}
        >
          {/* ── Close button ── */}
          <Dialog.Close
            accessibilityRole="button"
            accessibilityLabel="Close donation dialog"
            className="absolute right-4 top-3.5 z-10"
            hitSlop={{ top: 12, bottom: 12, left: 12, right: 12 }}
          >
            <Lucide name="x" size={20} color={colors.textSecondary} />
          </Dialog.Close>

          {/* ── Title ── */}
          <Dialog.Title
            className="mt-1 text-center font-fraunces-medium text-[19px]"
            style={{ color: colors.textPrimary }}
          >
            Support Sloth
          </Dialog.Title>
          <Dialog.Description
            className="mt-1.5 text-center text-[12px] leading-relaxed"
            style={{ color: colors.textSecondary }}
          >
            {
              " Scan to send a one-time donation. Sloth has no ads, no subscriptions, and no tracking — this is the only way it's funded."
            }
          </Dialog.Description>

          {/* ── QR code image ── */}
          <View
            className="mx-auto mt-5 h-[168px] w-[168px] items-center justify-center rounded-[14px] p-2"
            style={{
              backgroundColor: colors.parchment,
            }}
          >
            <Image
              source={QR_ASSET}
              style={{ width: "100%", height: "100%", borderRadius: 8 }}
              contentFit="cover"
            />
          </View>

          {/* ── Save button ── */}
          <Button
            testID="donate-save-button"
            onPress={handleSave}
            className="mt-4 flex-row items-center justify-center gap-2 rounded-[12px] py-[13px]"
            style={{ backgroundColor: colors.brassButton }}
          >
            <Lucide name="download" size={16} color={colors.buttonLabel} />
            <Button.Label
              className="font-manrope-bold text-[13.5px]"
              style={{ color: colors.buttonLabel }}
            >
              Save to Photos
            </Button.Label>
          </Button>

          {/* ── Success toast ── */}
          {saved && (
            <View className="mt-2.5 flex-row items-center justify-center gap-1.5">
              <Lucide name="check" size={14} color={colors.sage} />
              <Text
                className="text-center font-mono text-[11px]"
                style={{ color: colors.sage }}
                accessibilityLiveRegion="polite"
              >
                Saved to gallery
              </Text>
            </View>
          )}
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog>
  );
}
