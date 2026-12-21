import { Redirect, useLocalSearchParams } from "expo-router";

import { DetailScaffold } from "@/design/detail";
import { SETTINGS_CATEGORIES, type SettingsSectionId } from "@/design/settings-catalog";
import { SettingsSection } from "@/design/settings-sections";
import { useSession } from "@/lib/session";
import { useThemeScheme } from "@/lib/theme";

export default function SettingsSectionScreen() {
  useThemeScheme();
  const { state } = useSession();
  const { section } = useLocalSearchParams<{ section: string }>();
  if (state.status === "signed-out") return <Redirect href="/sign-in" />;
  const category = SETTINGS_CATEGORIES.find((item) => item.id === section);
  if (!category) return <Redirect href="/settings" />;
  return (
    <DetailScaffold title={category.title}>
      <SettingsSection section={category.id as SettingsSectionId} />
    </DetailScaffold>
  );
}
