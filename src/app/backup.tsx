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

import { useState } from "react";
import { ActivityIndicator, Alert, ScrollView, Text, View } from "react-native";
import { Button } from "heroui-native/button";
import { Input } from "heroui-native/input";
import * as DocumentPicker from "expo-document-picker";
import { router } from "expo-router";
import { Lucide } from "@react-native-vector-icons/lucide";
import { useColors } from "@/theme/ThemeContext";
import {
  createEncryptedBackup,
  restoreFromBackup,
  saveEncryptedBackup,
} from "@/lib/backup";

type BusyAction = "create" | "save" | "pick" | "restore" | null;

function ActionButton({
  label,
  onPress,
  disabled,
  busy,
}: {
  label: string;
  onPress: () => void;
  disabled?: boolean;
  busy?: boolean;
}) {
  const colors = useColors();
  return (
    <Button
      variant="ghost"
      onPress={onPress}
      isDisabled={Boolean(disabled || busy)}
      accessibilityRole="button"
      accessibilityState={{ disabled: Boolean(disabled || busy) }}
      className="min-h-12 flex-row items-center justify-center rounded-[14px] px-4"
      style={{
        backgroundColor: colors.brassButton,
        opacity: disabled || busy ? 0.6 : 1,
      }}
    >
      {busy ? (
        <ActivityIndicator color={colors.buttonLabel} />
      ) : (
        <Text
          className="text-center font-manrope-bold text-[13px]"
          style={{ color: colors.buttonLabel }}
        >
          {label}
        </Text>
      )}
    </Button>
  );
}

function PassphraseField({
  label,
  value,
  onChangeText,
}: {
  label: string;
  value: string;
  onChangeText: (value: string) => void;
}) {
  const colors = useColors();
  return (
    <View className="gap-2">
      <Text
        className="font-mono text-[11px] uppercase tracking-[0.08em]"
        style={{ color: colors.textSecondary }}
      >
        {label}
      </Text>
      <Input
        value={value}
        onChangeText={onChangeText}
        secureTextEntry
        autoCapitalize="none"
        autoCorrect={false}
        maxLength={128}
        accessibilityLabel={label}
        placeholder="At least 12 characters"
        placeholderTextColor={colors.textSecondary}
        className="min-h-12 rounded-xl border px-3 py-2 font-manrope text-[14px]"
        style={{
          color: colors.textPrimary,
          backgroundColor: colors.surfaceElevated,
          borderColor: colors.hairline,
        }}
      />
    </View>
  );
}

export default function BackupScreen() {
  const colors = useColors();
  const [busy, setBusy] = useState<BusyAction>(null);
  const [createPassphrase, setCreatePassphrase] = useState("");
  const [confirmPassphrase, setConfirmPassphrase] = useState("");
  const [restorePassphrase, setRestorePassphrase] = useState("");
  const [backupUri, setBackupUri] = useState<string | null>(null);
  const [backupName, setBackupName] = useState<string | null>(null);
  const [restoreFile, setRestoreFile] = useState<{
    uri: string;
    name: string;
  } | null>(null);
  const [createError, setCreateError] = useState<string | null>(null);
  const [restoreError, setRestoreError] = useState<string | null>(null);
  const [saveMessage, setSaveMessage] = useState<string | null>(null);

  const handleCreate = async () => {
    setCreateError(null);
    setSaveMessage(null);
    if (createPassphrase.length < 12) {
      setCreateError("Use a passphrase with at least 12 characters.");
      return;
    }
    if (createPassphrase !== confirmPassphrase) {
      setCreateError("The passphrases do not match.");
      return;
    }

    setBusy("create");
    try {
      const uri = await createEncryptedBackup(createPassphrase);
      setBackupUri(uri);
      setBackupName(uri.slice(uri.lastIndexOf("/") + 1));
      setCreatePassphrase("");
      setConfirmPassphrase("");
    } catch (error) {
      setCreateError(
        error instanceof Error ? error.message : "Could not create the backup.",
      );
    } finally {
      setBusy(null);
    }
  };

  const handleSave = async () => {
    if (!backupUri) return;
    setBusy("save");
    setSaveMessage(null);
    try {
      const saved = await saveEncryptedBackup(backupUri);
      setSaveMessage(
        saved
          ? "Encrypted backup saved. Keep its passphrase separately."
          : "Save cancelled. The backup remains available in this app for now.",
      );
    } catch (error) {
      setSaveMessage(
        error instanceof Error ? error.message : "Could not save the backup.",
      );
    } finally {
      setBusy(null);
    }
  };

  const handlePickRestore = async () => {
    setRestoreError(null);
    setBusy("pick");
    try {
      const result = await DocumentPicker.getDocumentAsync({
        type: "application/octet-stream",
        copyToCacheDirectory: true,
      });
      if (result.canceled || !result.assets[0]) return;
      setRestoreFile({
        uri: result.assets[0].uri,
        name: result.assets[0].name,
      });
    } catch (error) {
      setRestoreError(
        error instanceof Error ? error.message : "Could not open that file.",
      );
    } finally {
      setBusy(null);
    }
  };

  const confirmRestore = () => {
    if (!restoreFile || !restorePassphrase) {
      setRestoreError("Choose a backup file and enter its passphrase.");
      return;
    }
    Alert.alert(
      "Replace this device’s data?",
      "Restoring replaces the current on-device database. Sloth validates the backup first and uses rollback if replacement fails. This action cannot be undone.",
      [
        { text: "Cancel", style: "cancel" },
        {
          text: "Restore backup",
          style: "destructive",
          onPress: () => void performRestore(),
        },
      ],
    );
  };

  const performRestore = async () => {
    if (!restoreFile) return;
    setBusy("restore");
    setRestoreError(null);
    try {
      await restoreFromBackup(restoreFile.uri, restorePassphrase);
      setRestorePassphrase("");
      router.replace("/(app)/dashboard");
    } catch (error) {
      setRestoreError(
        error instanceof Error
          ? error.message
          : "Could not restore this backup. Your current data was kept.",
      );
    } finally {
      setBusy(null);
    }
  };

  return (
    <View
      className="flex-1 pt-safe"
      style={{ backgroundColor: colors.surfaceBg }}
    >
      <ScrollView
        className="flex-1 px-5"
        contentContainerStyle={{ paddingTop: 8, paddingBottom: 48 }}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
      >
        <View className="mb-[22px] flex-row items-center gap-3">
          <Button
            variant="ghost"
            onPress={() => router.back()}
            accessibilityRole="button"
            accessibilityLabel="Go back"
            hitSlop={8}
            className="min-h-11 min-w-11 items-center justify-center active:opacity-60"
          >
            <Lucide name="arrow-left" size={22} color={colors.textPrimary} />
          </Button>
          <Text
            className="font-fraunces-medium text-[22px]"
            style={{ color: colors.textPrimary }}
          >
            Backup & restore
          </Text>
        </View>

        <Text
          className="mb-5 text-[13px] leading-5"
          style={{ color: colors.textSecondary }}
        >
          Backups contain your encrypted database and its key, protected by your
          passphrase. Sloth never stores the passphrase. Keep it separate from
          the backup; if it is lost, the backup cannot be opened.
        </Text>

        <View
          className="mb-5 gap-4 rounded-2xl border p-4"
          style={{
            backgroundColor: colors.surfaceCard,
            borderColor: colors.hairline,
          }}
        >
          <Text
            className="font-manrope-bold text-[15px]"
            style={{ color: colors.textPrimary }}
          >
            Create a backup
          </Text>
          <PassphraseField
            label="New passphrase"
            value={createPassphrase}
            onChangeText={setCreatePassphrase}
          />
          <PassphraseField
            label="Confirm passphrase"
            value={confirmPassphrase}
            onChangeText={setConfirmPassphrase}
          />
          {createError ? (
            <Text
              accessibilityRole="alert"
              className="text-[12px] leading-5"
              style={{ color: colors.rust }}
            >
              {createError}
            </Text>
          ) : null}
          <ActionButton
            label="Create encrypted backup"
            onPress={() => void handleCreate()}
            disabled={busy !== null}
            busy={busy === "create"}
          />
          {backupUri ? (
            <View className="gap-3">
              <Text
                className="text-[12px] leading-5"
                style={{ color: colors.textSecondary }}
              >
                {backupName} is in temporary app storage. Save it somewhere safe
                before leaving this screen.
              </Text>
              <ActionButton
                label="Save encrypted backup"
                onPress={() => void handleSave()}
                disabled={busy !== null}
                busy={busy === "save"}
              />
              {saveMessage ? (
                <Text
                  accessibilityRole="alert"
                  className="text-[12px] leading-5"
                  style={{ color: colors.textSecondary }}
                >
                  {saveMessage}
                </Text>
              ) : null}
            </View>
          ) : null}
        </View>

        <View
          className="gap-4 rounded-2xl border p-4"
          style={{
            backgroundColor: colors.surfaceCard,
            borderColor: colors.hairline,
          }}
        >
          <Text
            className="font-manrope-bold text-[15px]"
            style={{ color: colors.textPrimary }}
          >
            Restore a backup
          </Text>
          <Button
            variant="ghost"
            onPress={() => void handlePickRestore()}
            isDisabled={busy !== null}
            accessibilityRole="button"
            accessibilityLabel="Choose encrypted backup file"
            accessibilityState={{ disabled: busy !== null }}
            className="min-h-12 flex-row items-center justify-center gap-2 rounded-xl border px-4"
            style={{
              borderColor: colors.hairline,
              backgroundColor: colors.surfaceElevated,
              opacity: busy !== null ? 0.6 : 1,
            }}
          >
            {busy === "pick" ? (
              <ActivityIndicator color={colors.brass} />
            ) : (
              <>
                <Lucide name="folder-open" size={17} color={colors.brass} />
                <Text
                  className="font-manrope-semibold text-[13px]"
                  style={{ color: colors.textPrimary }}
                >
                  {restoreFile ? restoreFile.name : "Choose backup file"}
                </Text>
              </>
            )}
          </Button>
          <PassphraseField
            label="Backup passphrase"
            value={restorePassphrase}
            onChangeText={setRestorePassphrase}
          />
          {restoreError ? (
            <Text
              accessibilityRole="alert"
              className="text-[12px] leading-5"
              style={{ color: colors.rust }}
            >
              {restoreError}
            </Text>
          ) : null}
          <ActionButton
            label="Restore and replace data"
            onPress={confirmRestore}
            disabled={busy !== null || !restoreFile || !restorePassphrase}
            busy={busy === "restore"}
          />
        </View>
      </ScrollView>
    </View>
  );
}
