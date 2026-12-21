import { useMemo, useState } from "react";
import { Pressable, Text, TextInput, View } from "react-native";
import { Redirect, useRouter, type Href } from "expo-router";
import { Search, X } from "lucide-react-native";

import { Group, IconSquare, ListRow, PreviewBanner, Separator } from "@/design/components";
import { DetailScaffold } from "@/design/detail";
import {
  SETTINGS_CATEGORIES, SETTINGS_SEARCH_INDEX,
} from "@/design/settings-catalog";
import { colors, fonts } from "@/design/theme";
import { useSession } from "@/lib/session";
import { useThemeScheme } from "@/lib/theme";

export default function SettingsHome() {
  useThemeScheme();
  const router = useRouter();
  const { isPreview, state } = useSession();
  const [query, setQuery] = useState("");
  const [focused, setFocused] = useState(false);

  if (state.status === "signed-out") return <Redirect href="/sign-in" />;
  const trimmed = query.trim().toLowerCase();
  const results = useMemo(() => {
    if (!trimmed) return [];
    return SETTINGS_SEARCH_INDEX.filter(
      (entry) =>
        entry.title.toLowerCase().includes(trimmed) ||
        entry.keywords.includes(trimmed),
    );
  }, [trimmed]);

  return (
    <DetailScaffold title="Settings">
      {isPreview ? <PreviewBanner /> : null}
      <View style={{ paddingHorizontal: 16, marginTop: 2 }}>
        <View
          style={{
            flexDirection: "row", alignItems: "center", minHeight: 50,
            borderRadius: 999, paddingLeft: 16, paddingRight: 6,
            backgroundColor: colors.panel,
            borderWidth: 1,
            borderColor: focused ? colors.accentBorder : colors.separator,
          }}
        >
          <Search size={18} color={colors.muted} />
          <TextInput
            accessibilityLabel="Search settings"
            value={query}
            onChangeText={setQuery}
            onFocus={() => setFocused(true)}
            onBlur={() => setFocused(false)}
            placeholder="Search settings"
            placeholderTextColor={colors.faint}
            autoCapitalize="none"
            autoCorrect={false}
            returnKeyType="search"
            style={[
              { flex: 1, height: 50, paddingHorizontal: 10, color: colors.text, fontFamily: fonts.body, fontSize: 15.5 },
              { outlineStyle: "none" } as never,
            ]}
          />
          {query ? (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Clear settings search"
              hitSlop={6}
              onPress={() => setQuery("")}
              style={{ width: 38, height: 38, alignItems: "center", justifyContent: "center" }}
            >
              <X size={17} color={colors.muted} />
            </Pressable>
          ) : null}
        </View>
      </View>

      {trimmed ? (
        results.length > 0 ? (
          <Group index={0} header="Results">
            {results.map((entry, index) => {
              const category = SETTINGS_CATEGORIES.find((item) => item.id === entry.section);
              return (
                <View key={entry.title}>
                  {index > 0 ? <Separator inset={16} /> : null}
                  <ListRow
                    title={entry.title}
                    subtitle={category?.title}
                    chevron
                    onPress={() => router.push(`/settings/${entry.section}` as Href)}
                  />
                </View>
              );
            })}
          </Group>
        ) : (
          <View style={{ alignItems: "center", paddingHorizontal: 32, paddingVertical: 48 }}>
            <Search size={26} color={colors.faint} />
            <Text style={{ marginTop: 14, fontFamily: fonts.bodySemi, fontSize: 16, color: colors.text }}>
              No setting matches
            </Text>
            <Text style={{ marginTop: 5, textAlign: "center", fontFamily: fonts.body, fontSize: 14, lineHeight: 19, color: colors.muted }}>
              Try a shorter word, like token, motion, or cache.
            </Text>
          </View>
        )
      ) : (
        <Group index={0}>
          {SETTINGS_CATEGORIES.map((category, index) => {
            const Icon = category.icon;
            return (
              <View key={category.id}>
                {index > 0 ? <Separator inset={58} /> : null}
                <ListRow
                  icon={
                    <IconSquare tint={colors.wash}>
                      <Icon size={17} color={colors.secondary} />
                    </IconSquare>
                  }
                  title={category.title}
                  subtitle={category.subtitle}
                  chevron
                  onPress={() => router.push(`/settings/${category.id}` as Href)}
                />
              </View>
            );
          })}
        </Group>
      )}
    </DetailScaffold>
  );
}
