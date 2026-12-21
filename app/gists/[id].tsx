import { Linking, Pressable, Text, View } from "react-native";
import { useLocalSearchParams, useRouter, type Href } from "expo-router";
import { ExternalLink } from "lucide-react-native";

import {
  Avatar, ErrorState, Group, ListRow, PreviewBanner, Separator,
  SkeletonRows, ToolbarButton,
} from "@/design/components";
import { CodeView } from "@/design/code-view";
import { DetailScaffold } from "@/design/detail";
import { Rise } from "@/design/motion";
import { colors, fonts, mono } from "@/design/theme";
import { formatCount, formatRelativeTime } from "@/lib/format";
import { useGist } from "@/lib/queries";
import { useSession } from "@/lib/session";
import { useThemeScheme } from "@/lib/theme";

export default function GistDetail() {
  useThemeScheme();
  const router = useRouter();
  const params = useLocalSearchParams<{ id?: string | string[] }>();
  const id = (Array.isArray(params.id) ? params.id[0] : params.id) ?? "";
  const { isPreview } = useSession();
  const gistQuery = useGist(id);
  const gist = gistQuery.data;

  const title = gist?.description?.trim() || gist?.files[0]?.filename || "Gist";

  return (
    <DetailScaffold
      title={title}
      toolbar={
        gist?.htmlUrl ? (
          <ToolbarButton
            label="Open gist on GitHub"
            onPress={() => void Linking.openURL(gist.htmlUrl)}
          >
            <ExternalLink size={17} color={colors.text} />
          </ToolbarButton>
        ) : undefined
      }
      refreshing={gistQuery.isRefetching}
      onRefresh={() => void gistQuery.refetch()}
    >
      {isPreview ? <PreviewBanner /> : null}
      {gistQuery.isPending ? (
        <SkeletonRows count={5} variant="row" />
      ) : gistQuery.isError || !gist ? (
        <ErrorState error={gistQuery.error} onRetry={() => void gistQuery.refetch()} />
      ) : (
        <>
          <Rise index={0} style={{ paddingHorizontal: 16, marginTop: 6 }}>
            <Text
              style={{
                fontFamily: fonts.bodyBold, fontSize: 22, lineHeight: 28,
                letterSpacing: -0.4, color: colors.text,
              }}
            >
              {title}
            </Text>
            <Text
              style={{
                marginTop: 6, fontFamily: fonts.body, fontSize: 13.5,
                lineHeight: 18, color: colors.muted,
              }}
            >
              {gist.isPublic ? "Public" : "Secret"}
              {" · updated "}
              {formatRelativeTime(gist.updatedAt)}
              {gist.comments > 0
                ? ` · ${formatCount(gist.comments)} ${gist.comments === 1 ? "comment" : "comments"}`
                : ""}
            </Text>
          </Rise>

          <Group index={1} style={{ marginTop: 18 }}>
            <ListRow
              icon={<Avatar uri={gist.ownerAvatarUrl} login={gist.ownerLogin} size={20} />}
              title={gist.ownerLogin}
              chevron
              onPress={() =>
                router.push(`/user/${encodeURIComponent(gist.ownerLogin)}` as Href)
              }
            />
            <Separator inset={48} />
            <ListRow
              icon={<ExternalLink size={18} color={colors.secondary} />}
              title="Open on GitHub"
              chevron
              onPress={() => void Linking.openURL(gist.htmlUrl)}
            />
          </Group>

          {gist.files.map((file, index) => (
            <Rise
              key={file.filename}
              index={index + 2}
              style={{ marginHorizontal: 16, marginTop: 22 }}
            >
              <View
                style={{
                  flexDirection: "row", alignItems: "center",
                  justifyContent: "space-between", marginBottom: 8,
                }}
              >
                <Text
                  style={{ ...mono, flex: 1, fontSize: 13, color: colors.secondary }}
                  numberOfLines={1}
                >
                  {file.filename}
                  {file.language ? ` · ${file.language}` : ""}
                </Text>
                {file.rawUrl ? (
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel={`Open raw ${file.filename}`}
                    hitSlop={8}
                    onPress={() => void Linking.openURL(file.rawUrl)}
                    style={{
                      minHeight: 44, paddingHorizontal: 8,
                      flexDirection: "row", alignItems: "center",
                    }}
                  >
                    <Text
                      style={{
                        fontFamily: fonts.bodyMedium, fontSize: 13.5,
                        color: colors.muted, marginRight: 5,
                      }}
                    >
                      Raw
                    </Text>
                    <ExternalLink size={14} color={colors.muted} />
                  </Pressable>
                ) : null}
              </View>
              {file.content !== undefined ? (
                <CodeView code={file.content} fileName={file.filename} />
              ) : (
                <Text
                  style={{
                    fontFamily: fonts.body, fontSize: 14, lineHeight: 20,
                    color: colors.muted,
                  }}
                >
                  Content is too large to show here. Open the raw file.
                </Text>
              )}
            </Rise>
          ))}
        </>
      )}
    </DetailScaffold>
  );
}
