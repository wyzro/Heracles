import { useMemo, useState, type ReactNode } from "react";
import { Image, Linking, Pressable, Text, View } from "react-native";
import { useLocalSearchParams, useRouter } from "expo-router";
import {
  Binary, ChevronRight, Download, ExternalLink, FileCode, FileWarning,
  History,
} from "lucide-react-native";

import { CodeView } from "@/design/code-view";
import {
  Avatar, ErrorState, GlassSurface, Group, IconSquare, PreviewBanner,
  SegmentedControl, Separator, SkeletonRows, ToolbarButton,
} from "@/design/components";
import { Fade, PressableScale } from "@/design/motion";
import { DetailScaffold, MonoText } from "@/design/detail";
import { Markdown } from "@/design/markdown";
import { IMAGE_EXTENSIONS, extensionOf, firstParam, formatBytes } from "@/design/repo-shared";
import { colors, fonts, mono, rowSubtitle, rowTitle } from "@/design/theme";
import { formatRelativeTime } from "@/lib/format";
import { flattenPages, useCommits, useFile } from "@/lib/queries";
import { useSession } from "@/lib/session";
import { useThemeScheme } from "@/lib/theme";


function MetaColumn({ label, value }: { label: string; value: string }) {
  return (
    <View style={{ flex: 1, alignItems: "center" }}>
      <Text style={{ ...mono, fontSize: 14, color: colors.text }} numberOfLines={1}>
        {value}
      </Text>
      <Text
        style={{
          marginTop: 3, fontFamily: fonts.bodyMedium, fontSize: 11.5,
          letterSpacing: 0.4, textTransform: "uppercase", color: colors.muted,
        }}
      >
        {label}
      </Text>
    </View>
  );
}

function StateCard({
  icon, title, body, actions,
}: {
  icon: ReactNode;
  title: string;
  body: string;
  actions: ReactNode;
}) {
  return (
    <Group index={0} style={{ marginTop: 18 }}>
      <View style={{ alignItems: "center", paddingHorizontal: 24, paddingVertical: 30 }}>
        <GlassSurface cornerRadius={14} intensity={45} style={{ width: 64, height: 64 }}>
          <View style={{ flex: 1, alignItems: "center", justifyContent: "center" }}>{icon}</View>
        </GlassSurface>
        <Text
          style={{
            marginTop: 18, fontFamily: fonts.bodySemi, fontSize: 18,
            letterSpacing: -0.3, color: colors.text, textAlign: "center",
          }}
        >
          {title}
        </Text>
        <Text
          style={{
            marginTop: 8, fontFamily: fonts.body, fontSize: 14.5, lineHeight: 20,
            color: colors.muted, textAlign: "center",
          }}
        >
          {body}
        </Text>
        <View style={{ marginTop: 20, width: "100%" }}>{actions}</View>
      </View>
    </Group>
  );
}

function ActionButton({
  label, primary = false, icon, onPress,
}: {
  label: string;
  primary?: boolean;
  icon: ReactNode;
  onPress: () => void;
}) {
  return (
    <PressableScale
      accessibilityLabel={label}
      onPress={onPress}
      style={{
        minHeight: 50, borderRadius: 14, paddingHorizontal: 20,
        flexDirection: "row", alignItems: "center", justifyContent: "center",
        backgroundColor: primary ? colors.accent : colors.wash,
        borderWidth: 1,
        borderColor: primary ? colors.accentBorder : colors.glassBorder,
      }}
    >
      {icon}
      <Text
        style={{
          marginLeft: 9, fontFamily: fonts.bodySemi, fontSize: 15.5,
          color: primary ? colors.onAccent : colors.text,
        }}
      >
        {label}
      </Text>
    </PressableScale>
  );
}

export default function FileScreen() {
  useThemeScheme();
  const params = useLocalSearchParams<{
    owner?: string | string[];
    name?: string | string[];
    path?: string | string[];
  }>();
  const owner = firstParam(params.owner);
  const name = firstParam(params.name);
  const path = firstParam(params.path).replace(/^\/+/, "");
  const router = useRouter();
  const { isPreview } = useSession();

  const file = useFile(owner, name, path);
  const history = useCommits(owner, name, path);
  const [imageFailed, setImageFailed] = useState(false);
  const [imageZoom, setImageZoom] = useState(false);
  const [markdownMode, setMarkdownMode] = useState<"preview" | "source">("preview");

  const fileName = path.split("/").filter(Boolean).pop() ?? path ?? "File";
  const directory = path.includes("/") ? path.slice(0, path.lastIndexOf("/")) : "";
  const base = `/repo/${encodeURIComponent(owner)}/${encodeURIComponent(name)}`;
  const commits = useMemo(() => flattenPages(history.data).slice(0, 5), [history.data]);

  const data = file.data;
  const ext = extensionOf(fileName);
  const isImage = IMAGE_EXTENSIONS.has(ext) && Boolean(data?.downloadUrl) && !imageFailed;
  const isMarkdown = ext === "md" || ext === "markdown" || ext === "mdx";
  const lineCount = data?.text != null
    ? data.text.replace(/\n$/, "").split("\n").length
    : null;
  const htmlUrl = data?.htmlUrl
    ?? `https://github.com/${encodeURIComponent(owner)}/${encodeURIComponent(name)}/blob/HEAD/${path.split("/").map(encodeURIComponent).join("/")}`;

  return (
    <DetailScaffold
      title={fileName}
      fragment={directory ? `${directory} /` : "Read closely."}
      toolbar={(
        <ToolbarButton label={`Open ${fileName} on GitHub`} onPress={() => void Linking.openURL(htmlUrl)}>
          <ExternalLink size={17} color={colors.text} />
        </ToolbarButton>
      )}
      refreshing={file.isRefetching}
      onRefresh={() => {
        void file.refetch();
        void history.refetch();
      }}
    >
      {isPreview ? <PreviewBanner /> : null}

      {file.isPending ? (
        <SkeletonRows count={7} variant="row" />
      ) : file.isError || !data ? (
        <ErrorState error={file.error} onRetry={() => void file.refetch()} context="repository" />
      ) : (
        <>
          {/* Metadata header */}
          <GlassSurface style={{ marginHorizontal: 16 }}>
            <View style={{ paddingHorizontal: 16, paddingTop: 15, paddingBottom: 14 }}>
              <View style={{ flexDirection: "row", alignItems: "center" }}>
                <IconSquare tint={colors.accentSoft} size={34}>
                  <FileCode size={17} color={colors.accentText} />
                </IconSquare>
                <View style={{ flex: 1, marginLeft: 12, paddingRight: 8 }}>
                  <Text style={{ ...mono, fontSize: 14.5, color: colors.text }} numberOfLines={1}>
                    {data.name}
                  </Text>
                  <Text style={{ ...mono, marginTop: 2, fontSize: 12, color: colors.muted }} numberOfLines={1}>
                    {data.path}
                  </Text>
                </View>
                <MonoText size={12}>{ext ? ext.toUpperCase() : "FILE"}</MonoText>
              </View>
              <View
                style={{
                  marginTop: 16, flexDirection: "row",
                }}
              >
                <MetaColumn label="Size" value={formatBytes(data.size)} />
                <MetaColumn label="Lines" value={lineCount !== null ? lineCount.toLocaleString("en-US") : "n/a"} />
                <MetaColumn label="SHA" value={data.sha.slice(0, 7) || "n/a"} />
              </View>
            </View>
          </GlassSurface>

          {/* Content */}
          {isImage && data.downloadUrl ? (
            <GlassSurface style={{ marginHorizontal: 16, marginTop: 18 }}>
              <View style={{ padding: 14 }}>
                <Pressable accessibilityRole="button" accessibilityLabel={imageZoom ? "Zoom image out" : "Zoom image in"} onPress={()=>setImageZoom((v)=>!v)}>
                <Image
                  source={{ uri: data.downloadUrl }}
                  accessibilityLabel={`Preview of ${data.name}`}
                  onError={() => setImageFailed(true)}
                  resizeMode="contain"
                  style={{
                    width: "100%", height: imageZoom ? 560 : 320, borderRadius: 14,
                    backgroundColor: colors.raised,
                  }}
                />
                </Pressable>
                <View
                  style={{
                    marginTop: 12, flexDirection: "row", alignItems: "center",
                    justifyContent: "space-between",
                  }}
                >
                  <Text style={{ ...mono, flex: 1, fontSize: 12.5, color: colors.muted }} numberOfLines={1}>
                    {data.name}
                  </Text>
                  <MonoText size={12}>{formatBytes(data.size)}</MonoText>
                </View>
              </View>
            </GlassSurface>
          ) : data.isBinary || (IMAGE_EXTENSIONS.has(ext) && data.text === null) ? (
            <StateCard
              icon={<Binary size={27} color={colors.secondary} />}
              title="Binary file"
              body={`${formatBytes(data.size)} of binary data.`}
              actions={(
                <>
                  <ActionButton
                    label="Open on GitHub"
                    primary
                    icon={<ExternalLink size={16} color={colors.onAccent} />}
                    onPress={() => void Linking.openURL(htmlUrl)}
                  />
                  {data.downloadUrl ? (
                    <View style={{ marginTop: 10 }}>
                      <ActionButton
                        label="Download"
                        icon={<Download size={16} color={colors.text} />}
                        onPress={() => void Linking.openURL(data.downloadUrl ?? "")}
                      />
                    </View>
                  ) : null}
                </>
              )}
            />
          ) : data.text === null ? (
            <StateCard
              icon={<FileWarning size={27} color={colors.bronze} />}
              title="Too large to preview"
              body={`${formatBytes(data.size)}. Read it on GitHub.`}
              actions={(
                <>
                  <ActionButton
                    label="Open on GitHub"
                    primary
                    icon={<ExternalLink size={16} color={colors.onAccent} />}
                    onPress={() => void Linking.openURL(htmlUrl)}
                  />
                  {data.downloadUrl ? (
                    <View style={{ marginTop: 10 }}>
                      <ActionButton
                        label="Download"
                        icon={<Download size={16} color={colors.text} />}
                        onPress={() => void Linking.openURL(data.downloadUrl ?? "")}
                      />
                    </View>
                  ) : null}
                </>
              )}
            />
          ) : isMarkdown ? (
            <View style={{ marginTop: 18 }}>
              <SegmentedControl
                options={[
                  { value: "preview", label: "Preview" },
                  { value: "source", label: "Source" },
                ]}
                value={markdownMode}
                onChange={setMarkdownMode}
              />
              {markdownMode === "preview" ? (
                <Fade key="preview">
                <Group index={1} style={{ marginTop: 16 }}>
                  <View style={{ paddingHorizontal: 18, paddingVertical: 14 }}>
                    <Markdown source={data.text} />
                  </View>
                </Group>
                </Fade>
              ) : (
                <Fade key="source" style={{ marginHorizontal: 16, marginTop: 16 }}>
                  <CodeView code={data.text} fileName={data.name} />
                </Fade>
              )}
            </View>
          ) : (
            <View style={{ marginHorizontal: 16, marginTop: 18 }}>
              <CodeView code={data.text} fileName={data.name} />
            </View>
          )}
        </>
      )}

      {/* File history */}
      <Group index={2} header="History">
        {history.isPending ? (
          <View accessibilityLabel="Loading file history" style={{ padding: 16 }}>
            {[0, 1, 2].map((index) => (
              <View
                key={index}
                style={{
                  flexDirection: "row", alignItems: "center",
                  marginTop: index === 0 ? 0 : 16,
                }}
              >
                <View
                  style={{
                    width: 36, height: 36, borderRadius: 18,
                    backgroundColor: colors.washStrong,
                  }}
                />
                <View style={{ flex: 1, marginLeft: 12 }}>
                  <View style={{ width: "72%", height: 12, borderRadius: 6, backgroundColor: colors.washStrong }} />
                  <View style={{ width: "44%", height: 10, marginTop: 8, borderRadius: 5, backgroundColor: colors.wash }} />
                </View>
              </View>
            ))}
          </View>
        ) : history.isError ? (
          <View style={{ paddingHorizontal: 16, paddingVertical: 8, flexDirection: "row", alignItems: "center" }}>
            <Text style={{ flex: 1, fontFamily: fonts.body, fontSize: 14.5, color: colors.muted }}>
              Could not load.
            </Text>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Retry loading file history"
              onPress={() => void history.refetch()}
              style={({ pressed }) => ({
                minHeight: 44, paddingHorizontal: 14, justifyContent: "center",
                opacity: pressed ? 0.55 : 1,
              })}
            >
              <Text style={{ fontFamily: fonts.bodySemi, fontSize: 14.5, color: colors.accentText }}>
                Retry
              </Text>
            </Pressable>
          </View>
        ) : commits.length === 0 ? (
          <View style={{ paddingHorizontal: 16, paddingVertical: 18, flexDirection: "row", alignItems: "center" }}>
            <IconSquare tint={colors.wash} size={34}>
              <History size={16} color={colors.muted} />
            </IconSquare>
            <Text style={{ flex: 1, marginLeft: 12, fontFamily: fonts.body, fontSize: 14.5, color: colors.muted }}>
              No commits found for this file.
            </Text>
          </View>
        ) : (
          <>
            {commits.map((commit, index) => {
              const firstLine = commit.message.split("\n")[0]?.trim() || "Commit";
              return (
                <View key={commit.sha}>
                  {index > 0 ? <Separator inset={64} /> : null}
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel={`Open commit ${commit.sha.slice(0, 7)}: ${firstLine}`}
                    accessibilityHint="Shows the full message and changed files"
                    onPress={() => router.push(`${base}/commit/${encodeURIComponent(commit.sha)}`)}
                    style={({ pressed }) => ({
                      backgroundColor: pressed ? colors.glassPressed : "transparent",
                    })}
                  >
                    <View
                      style={{
                        minHeight: 62, flexDirection: "row", alignItems: "center",
                        paddingHorizontal: 16, paddingVertical: 11,
                      }}
                    >
                      <Avatar
                        uri={commit.authorAvatarUrl ?? ""}
                        login={commit.authorLogin ?? commit.authorName}
                        size={38}
                      />
                      <View style={{ flex: 1, marginLeft: 12, paddingRight: 10 }}>
                        <Text style={[rowTitle, { fontSize: 15 }]} numberOfLines={2}>
                          {firstLine}
                        </Text>
                        <Text style={[rowSubtitle, { marginTop: 3, fontSize: 12.5 }]} numberOfLines={1}>
                          {commit.authorLogin ? `@${commit.authorLogin}` : commit.authorName}
                          {" · "}
                          {formatRelativeTime(commit.date)}
                        </Text>
                      </View>
                      <View
                        style={{
                          borderWidth: 1, borderColor: colors.separator,
                        }}
                      >
                        <Text style={{ ...mono, fontSize: 11.5, color: colors.secondary }}>
                          {commit.sha.slice(0, 7)}
                        </Text>
                      </View>
                    </View>
                  </Pressable>
                </View>
              );
            })}
            <Separator inset={64} />
            <Pressable
              accessibilityRole="link"
              accessibilityLabel={`View full history of ${fileName}`}
              onPress={() => router.push(`${base}/commits?path=${encodeURIComponent(path)}`)}
              style={({ pressed }) => ({
                minHeight: 52, flexDirection: "row", alignItems: "center",
                paddingHorizontal: 16, paddingVertical: 10,
                backgroundColor: pressed ? colors.glassPressed : "transparent",
              })}
            >
              <IconSquare tint={colors.accentSoft} size={34}>
                <History size={16} color={colors.accentText} />
              </IconSquare>
              <Text style={[rowTitle, { flex: 1, marginLeft: 12 }]}>Full history</Text>
              <ChevronRight size={17} color={colors.faint} />
            </Pressable>
          </>
        )}
      </Group>
    </DetailScaffold>
  );
}
