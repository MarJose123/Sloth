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
 * Tests for DonateQRModal component.
 *
 * Renders a QR donation modal with close button, title, QR image,
 * and "Save to Photos" action. Depends on expo-image, expo-file-system,
 * expo-media-library, and sonner-native.
 */

import { act, create } from "react-test-renderer";
import { DonateQRModal } from "@/components/modals/DonateQRModal";

jest.mock("heroui-native/dialog", () => {
  const React = require("react");
  const { Pressable, Text, View } = require("react-native");
  const DialogContext = React.createContext(undefined);
  const Dialog = function Dialog({ isOpen, onOpenChange, children }: any) {
    return isOpen
      ? React.createElement(
          DialogContext.Provider,
          { value: onOpenChange },
          children,
        )
      : null;
  };
  Dialog.Portal = function DialogPortal({ children }: any) {
    return React.createElement(React.Fragment, null, children);
  };
  Dialog.Overlay = function DialogOverlay() {
    return null;
  };
  Dialog.Content = function DialogContent({ children, ...props }: any) {
    return React.createElement(View, props, children);
  };
  Dialog.Title = function DialogTitle({ children, ...props }: any) {
    return React.createElement(Text, props, children);
  };
  Dialog.Description = function DialogDescription({ children, ...props }: any) {
    return React.createElement(Text, props, children);
  };
  Dialog.Close = function DialogClose({ children, ...props }: any) {
    const onOpenChange = React.useContext(DialogContext);
    return React.createElement(
      Pressable,
      { ...props, onPress: () => onOpenChange?.(false) },
      children,
    );
  };
  return { Dialog };
});

jest.mock("heroui-native/button", () => {
  const React = require("react");
  const { Pressable, Text } = require("react-native");
  const Button = function Button({ children, ...props }: any) {
    return React.createElement(Pressable, props, children);
  };
  Button.Label = Text;
  return { Button };
});

// Mock ThemeContext
jest.mock("@/theme/ThemeContext", () => {
  const colors = jest.requireActual("@/theme/colors").darkColors;
  return {
    useColors: () => colors,
    useTheme: () => ({
      preference: "auto" as const,
      resolved: "dark" as const,
      palette: colors,
      loaded: true,
      setPreference: jest.fn(),
    }),
    ThemeProvider: ({ children }: { children: React.ReactNode }) => children,
  };
});

// Mock color (ESM-only package)
jest.mock("color", () => ({
  default: (color: string) => ({
    alpha: () => ({ string: () => color }),
    string: () => color,
  }),
  __esModule: true,
}));

// Mock lucide icons
jest.mock("@react-native-vector-icons/lucide", () => {
  const RN = require("react-native");
  return {
    Lucide: ({ name }: { name: string }) => (
      <RN.View testID={`lucide-${name}`} />
    ),
  };
});

// Mock expo-image
jest.mock("expo-image", () => ({
  Image: "ExpoImage",
}));

// Mock expo-asset
jest.mock("expo-asset", () => ({
  Asset: {
    fromModule: jest.fn(() => ({
      downloadAsync: jest.fn().mockResolvedValue({
        localUri: "file:///source.jpg",
      }),
    })),
  },
}));

// Mock expo-file-system
jest.mock("expo-file-system", () => ({
  File: jest.fn().mockImplementation(() => ({
    uri: "/cache/sloth-donation-qr.jpg",
    copy: jest.fn().mockResolvedValue(undefined),
  })),
  Paths: { cache: "/cache" },
}));

// Mock expo-media-library (new class-based API)
jest.mock("expo-media-library", () => ({
  Asset: { create: jest.fn().mockResolvedValue({ id: "asset-1" }) },
  requestPermissionsAsync: jest.fn().mockResolvedValue({ status: "granted" }),
}));

// Mock sonner-native toast
jest.mock("sonner-native", () => ({
  toast: {
    error: jest.fn(),
    success: jest.fn(),
  },
}));

function render(component: React.ReactElement) {
  let renderer: ReturnType<typeof create>;
  act(() => {
    renderer = create(component);
  });
  return renderer!;
}

describe("DonateQRModal", () => {
  it("renders nothing when visible is false", () => {
    const renderer = render(
      <DonateQRModal visible={false} onClose={() => {}} />,
    );
    const json = JSON.stringify(renderer.toJSON());
    // Modal with visible=false should render null on native
    // On Jest, the Modal might still render its children but not be visible
    expect(json).not.toContain("Support Sloth");
  });

  it("renders title and description when visible", () => {
    const renderer = render(
      <DonateQRModal visible={true} onClose={() => {}} />,
    );
    const json = JSON.stringify(renderer.toJSON());
    expect(json).toContain("Support Sloth");
    expect(json).toContain("one-time donation");
  });

  it("renders close button with x icon", () => {
    const { root } = render(
      <DonateQRModal visible={true} onClose={() => {}} />,
    );
    // Should have a lucide-x icon
    const xIcons = root.findAllByProps({ testID: "lucide-x" });
    expect(xIcons.length).toBeGreaterThanOrEqual(1);
  });

  it("renders download icon for save button", () => {
    const { root } = render(
      <DonateQRModal visible={true} onClose={() => {}} />,
    );
    const downloadIcons = root.findAllByProps({ testID: "lucide-download" });
    expect(downloadIcons.length).toBeGreaterThanOrEqual(1);
  });

  it("renders 'Save to Photos' button text", () => {
    const renderer = render(
      <DonateQRModal visible={true} onClose={() => {}} />,
    );
    const json = JSON.stringify(renderer.toJSON());
    expect(json).toContain("Save to Photos");
  });

  it("renders QR image when visible", () => {
    const { root } = render(
      <DonateQRModal visible={true} onClose={() => {}} />,
    );
    // expo-image is mocked as a string "ExpoImage"
    const expoImages = root.findAllByType("ExpoImage" as any);
    expect(expoImages.length).toBeGreaterThanOrEqual(1);
  });

  it("calls onClose when close button is pressed", () => {
    const onClose = jest.fn();
    const { root } = render(<DonateQRModal visible={true} onClose={onClose} />);
    const closeButton = root.findByProps({
      accessibilityLabel: "Close donation dialog",
    });
    act(() => closeButton.props.onPress());
    expect(onClose).toHaveBeenCalled();
  });

  it("copies the resolved file:// asset and saves it to the photo library", async () => {
    jest.useFakeTimers();
    const onClose = jest.fn();
    const { root } = render(<DonateQRModal visible={true} onClose={onClose} />);

    const savePressable = root.findByProps({ testID: "donate-save-button" });
    expect(savePressable).toBeDefined();

    await act(async () => {
      await savePressable.props.onPress();
    });

    // Source must be resolved to a file:// path before copying (regression:
    // resolveAssetSource URIs use non-file schemes that File.copy() rejects)
    const FileMock = jest.requireMock("expo-file-system").File;
    expect(FileMock).toHaveBeenNthCalledWith(1, "file:///source.jpg");
    expect(FileMock).toHaveBeenNthCalledWith(
      2,
      "/cache",
      "sloth-donation-qr.jpg",
    );

    // Dest file copy then gallery save
    const mediaLibrary = jest.requireMock("expo-media-library");
    expect(mediaLibrary.Asset.create).toHaveBeenCalledWith(
      "/cache/sloth-donation-qr.jpg",
    );

    // Flush the success-toast reset timer
    act(() => {
      jest.runAllTimers();
    });
    jest.useRealTimers();
  });
});
