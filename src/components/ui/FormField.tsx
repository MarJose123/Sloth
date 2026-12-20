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

/**
 * FormField.tsx
 *
 * Reusable form field wrapper that renders a label, children (the input),
 * and an inline error message when the field has a validation error.
 */

import type { ReactNode } from "react";
import { TextField } from "heroui-native/text-field";
import { Label } from "heroui-native/label";
import { FieldError } from "heroui-native/field-error";
import { useColors } from "@/theme/ThemeContext";

interface FormFieldProps {
  label: string;
  error?: string;
  children: ReactNode;
}

export function FormField({ label, error, children }: FormFieldProps) {
  const colors = useColors();
  return (
    <TextField
      isInvalid={Boolean(error)}
      className="rounded-2xl border px-4 py-3.5"
      style={{
        borderColor: colors.hairline,
        backgroundColor: colors.surfaceCard,
      }}
    >
      <Label isInvalid={Boolean(error)} className="mb-1">
        <Label.Text
          className="font-mono text-[10.5px] uppercase tracking-[0.06em]"
          style={{ color: colors.textSecondary }}
        >
          {label}
        </Label.Text>
      </Label>
      {children}
      {error ? (
        <FieldError
          isInvalid
          className="mt-1"
          textProps={{
            className: "font-mono text-[10px]",
            style: { color: colors.rust },
          }}
        >
          {error}
        </FieldError>
      ) : null}
    </TextField>
  );
}
