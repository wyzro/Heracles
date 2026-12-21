import type { ReactNode } from "react";
import { ActivityIndicator, Modal, Pressable, Text } from "react-native";
import { X } from "lucide-react-native";

import { colors, fonts } from "@/design/theme";

export function Dialog({
  visible, onClose, closeDisabled = false, children,
}: {
  visible: boolean;
  onClose: () => void;
  closeDisabled?: boolean;
  children: ReactNode;
}) {
  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose}>
      <Pressable
        accessibilityLabel="Close dialog"
        disabled={closeDisabled}
        onPress={onClose}
        style={{
          flex: 1, justifyContent: "center", alignItems: "center",
          paddingHorizontal: 24, backgroundColor: colors.scrim,
        }}
      >
        <Pressable
          onPress={() => undefined}
          style={{
            width: "100%", maxWidth: 340, borderRadius: 20,
            padding: 20, backgroundColor: colors.panel,
            borderWidth: 1, borderColor: colors.line,
          }}
        >
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Close"
            disabled={closeDisabled}
            hitSlop={8}
            onPress={onClose}
            style={({ pressed }) => ({
              position: "absolute", top: 10, right: 10, zIndex: 1,
              width: 32, height: 32, borderRadius: 16,
              alignItems: "center", justifyContent: "center",
              backgroundColor: pressed ? colors.washStrong : colors.wash,
              opacity: closeDisabled ? 0.4 : 1,
            })}
          >
            <X size={16} color={colors.secondary} strokeWidth={2.2} />
          </Pressable>
          {children}
        </Pressable>
      </Pressable>
    </Modal>
  );
}

export function DialogButton({
  label, onPress, tone = "primary", busy = false, disabled = false,
}: {
  label: string;
  onPress: () => void;
  tone?: "primary" | "danger" | "secondary";
  busy?: boolean;
  disabled?: boolean;
}) {
  const inactive = busy || disabled;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled: inactive, busy }}
      disabled={inactive}
      onPress={onPress}
      style={({ pressed }) => ({
        flex: 1, minHeight: 44, borderRadius: 12,
        alignItems: "center", justifyContent: "center",
        backgroundColor: tone === "danger" ? colors.danger : tone === "secondary" ? colors.wash : colors.accent,
        opacity: inactive ? 0.55 : pressed ? 0.82 : 1,
      })}
    >
      {busy ? (
        <ActivityIndicator size="small" color={tone === "danger" ? colors.onDanger : tone === "secondary" ? colors.text : colors.onAccent} />
      ) : (
        <Text style={{ fontFamily: fonts.bodySemi, fontSize: 15, color: tone === "danger" ? colors.onDanger : tone === "secondary" ? colors.text : colors.onAccent }}>
          {label}
        </Text>
      )}
    </Pressable>
  );
}
