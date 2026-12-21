import type { ReactNode } from "react";
import { Modal, Pressable, Text, View } from "react-native";
import Animated, { FadeIn, FadeOut, SlideInDown, SlideOutDown } from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { X } from "lucide-react-native";

import { useReducedMotion } from "@/design/motion";
import { colors, fonts } from "@/design/theme";

export function BottomSheet({
  visible, title, onClose, children, maxHeight = "88%",
}: {
  visible: boolean;
  title: string;
  onClose: () => void;
  children: ReactNode;
  maxHeight?: `${number}%`;
}) {
  const insets = useSafeAreaInsets();
  const reduced = useReducedMotion();
  if (!visible) return null;
  return (
    <Modal transparent animationType="none" onRequestClose={onClose}>
      <Animated.View
        entering={reduced ? undefined : FadeIn.duration(180)}
        exiting={reduced ? undefined : FadeOut.duration(150)}
        style={{ flex: 1, backgroundColor: colors.scrim, justifyContent: "flex-end" }}
      >
        <Pressable accessibilityLabel="Close" style={{ flex: 1 }} onPress={onClose} />
        <Animated.View
          entering={reduced ? undefined : SlideInDown.duration(240)}
          exiting={reduced ? undefined : SlideOutDown.duration(200)}
          style={{
            maxHeight,
            borderTopLeftRadius: 28,
            borderTopRightRadius: 28,
            backgroundColor: colors.panel,
            borderTopWidth: 1,
            borderColor: colors.line,
            paddingBottom: Math.max(insets.bottom, 12) + 8,
            shadowColor: colors.shadow,
            shadowOpacity: 0.28,
            shadowRadius: 24,
            shadowOffset: { width: 0, height: -6 },
            elevation: 18,
          }}
        >
          <View style={{ alignItems: "center", paddingTop: 10, paddingBottom: 4 }}>
            <View style={{ width: 40, height: 5, borderRadius: 3, backgroundColor: colors.lineStrong }} />
          </View>
          <View
            style={{
              flexDirection: "row", alignItems: "center",
              paddingHorizontal: 20, paddingTop: 8, paddingBottom: 12,
            }}
          >
            <Text
              style={{
                flex: 1, fontFamily: fonts.bodyBold, fontSize: 18,
                lineHeight: 23, letterSpacing: -0.3, color: colors.text,
              }}
            >
              {title}
            </Text>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Close"
              hitSlop={8}
              onPress={onClose}
              style={({ pressed }) => ({
                width: 32, height: 32, borderRadius: 16,
                alignItems: "center", justifyContent: "center",
                backgroundColor: pressed ? colors.washStrong : colors.wash,
              })}
            >
              <X size={16} color={colors.secondary} strokeWidth={2.2} />
            </Pressable>
          </View>
          {children}
        </Animated.View>
      </Animated.View>
    </Modal>
  );
}

export function SheetActions({ children }: { children: ReactNode }) {
  return (
    <View
      style={{
        flexDirection: "row", gap: 12,
        paddingHorizontal: 20, paddingTop: 16,
      }}
    >
      {children}
    </View>
  );
}
