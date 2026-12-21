import { Pressable, Switch, Text, View } from "react-native";
import { X } from "lucide-react-native";

import { SegmentedControl } from "@/design/components";
import { haptic } from "@/design/motion";
import { colors, fonts, groupHeader } from "@/design/theme";

export function ToggleRow({
  title, subtitle, value, onChange,
}: {
  title: string;
  subtitle?: string;
  value: boolean;
  onChange: (value: boolean) => void;
}) {
  return (
    <View style={{ flexDirection: "row", alignItems: "center", paddingHorizontal: 16, paddingVertical: 12, gap: 12 }}>
      <View style={{ flex: 1, minWidth: 0 }}>
        <Text style={{ fontFamily: fonts.bodyMedium, fontSize: 15.5, color: colors.text }}>{title}</Text>
        {subtitle ? (
          <Text style={{ marginTop: 3, fontFamily: fonts.body, fontSize: 13, lineHeight: 17, color: colors.muted }}>
            {subtitle}
          </Text>
        ) : null}
      </View>
      <Switch
        accessibilityLabel={title}
        value={value}
        onValueChange={(next) => {
          haptic();
          onChange(next);
        }}
        trackColor={{ false: colors.raisedStrong, true: colors.accent }}
        thumbColor={value ? colors.onAccent : colors.secondary}
        ios_backgroundColor={colors.raisedStrong}
      />
    </View>
  );
}

export function OptionGroup<T extends string>({
  header, footer, options, value, onChange, index,
}: {
  header: string;
  footer?: string;
  options: { value: T; label: string }[];
  value: T;
  onChange: (value: T) => void;
  index: number;
}) {
  return (
    <View style={{ marginTop: 24 }}>
      <Text style={[groupHeader, { color: colors.muted }, { marginHorizontal: 20, marginBottom: 9 }]}>{header}</Text>
      <SegmentedControl options={options} value={value} onChange={onChange} />
      {footer ? (
        <Text style={{ marginHorizontal: 20, marginTop: 9, fontFamily: fonts.body, fontSize: 12.5, lineHeight: 17, color: colors.muted }}>
          {footer}
        </Text>
      ) : null}
      <Text style={{ display: "none" }}>{index}</Text>
    </View>
  );
}

export function ConfirmRow({
  message, confirmLabel, busy, onConfirm, onCancel,
}: {
  message: string;
  confirmLabel: string;
  busy: boolean;
  onConfirm: () => void;
  onCancel: () => void;
}) {
  return (
    <View style={{ padding: 16, backgroundColor: colors.dangerSoft }}>
      <Text style={{ fontFamily: fonts.body, fontSize: 14.5, lineHeight: 20, color: colors.text }}>
        {message}
      </Text>
      <View style={{ flexDirection: "row", marginTop: 14 }}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={confirmLabel}
          accessibilityState={{ disabled: busy, busy }}
          disabled={busy}
          onPress={onConfirm}
          style={({ pressed }) => ({
            flex: 1, minHeight: 44, borderRadius: 12,
            alignItems: "center", justifyContent: "center",
            backgroundColor: pressed ? colors.raisedStrong : colors.stamp,
            opacity: busy ? 0.5 : 1,
          })}
        >
          <Text style={{ fontFamily: fonts.bodySemi, fontSize: 15, color: colors.onAccent }}>
            {busy ? "Working" : confirmLabel}
          </Text>
        </Pressable>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Cancel"
          disabled={busy}
          onPress={onCancel}
          style={({ pressed }) => ({
            width: 44, height: 44, borderRadius: 12, marginLeft: 8,
            alignItems: "center", justifyContent: "center",
            backgroundColor: pressed ? colors.glassPressed : colors.glassStrong,
            borderWidth: 1, borderColor: colors.glassBorder,
            opacity: busy ? 0.5 : 1,
          })}
        >
          <X size={18} color={colors.text} />
        </Pressable>
      </View>
    </View>
  );
}

