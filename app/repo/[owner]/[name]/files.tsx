import { Fragment, memo, useCallback, useMemo, type ReactNode } from "react";
import { Linking, Pressable, ScrollView, Text, View } from "react-native";
import { useLocalSearchParams, useRouter } from "expo-router";
import {
  ChevronRight, CodeXml, ExternalLink, EyeOff, File, FileArchive,
  FileAudio, FileCode, FileCog, FileImage, FileJson, FileText, FileVideo,
  Folder, GitBranch, GitFork, Image as ImageIcon, Link2, Package, Scale,
  Terminal,
} from "lucide-react-native";

import {
  EmptyState, ErrorState, IconSquare, PreviewBanner,
  SkeletonRows, ToolbarButton,
} from "@/design/components";
import { DetailScaffold, MonoText } from "@/design/detail";
import { VirtualList } from "@/design/list";
import { IMAGE_EXTENSIONS, extensionOf, firstParam, formatBytes } from "@/design/repo-shared";
import { colors, fonts, mono, rowSubtitle } from "@/design/theme";
import type { RepoContentEntry } from "@/github/types";
import { useContents, useRepository } from "@/lib/queries";
import { useSession } from "@/lib/session";
import { useThemeScheme } from "@/lib/theme";

const CODE_EXTENSIONS = new Set([
  "ts", "tsx", "js", "jsx", "mjs", "cjs", "rs", "go", "py", "rb", "java",
  "kt", "kts", "swift", "c", "h", "cpp", "hpp", "cs", "php", "lua", "zig",
  "ex", "exs", "erl", "hs", "ml", "scala", "clj", "dart", "vue", "svelte",
  "css", "scss", "sass", "less", "sql", "graphql", "proto", "sol",
]);
const CONFIG_EXTENSIONS = new Set([
  "yml", "yaml", "toml", "ini", "cfg", "conf", "env", "properties", "xml",
  "plist", "gradle",
]);
const ARCHIVE_EXTENSIONS = new Set(["zip", "tar", "gz", "tgz", "bz2", "xz", "7z", "rar"]);
const AUDIO_EXTENSIONS = new Set(["mp3", "wav", "ogg", "flac", "m4a", "aac"]);
const VIDEO_EXTENSIONS = new Set(["mp4", "mov", "webm", "mkv", "avi"]);

function describeEntry(entry: RepoContentEntry): { icon: ReactNode; tint: string; kind: string } {
  const iconProps = { size: 17 } as const;
  if (entry.type === "dir") {
    return {
      icon: <Folder {...iconProps} color={colors.accentText} fill={colors.accentSoft} />,
      tint: colors.accentSoft,
      kind: "Folder",
    };
  }
  if (entry.type === "submodule") {
    return {
      icon: <GitFork {...iconProps} color={colors.secondary} />,
      tint: colors.washStrong,
      kind: "Submodule",
    };
  }
  if (entry.type === "symlink") {
    return {
      icon: <Link2 {...iconProps} color={colors.secondary} />,
      tint: colors.washStrong,
      kind: "Symbolic link",
    };
  }

  const lower = entry.name.toLowerCase();
  const ext = extensionOf(lower);
  if (lower === "package.json" || lower === "cargo.toml" || lower === "go.mod") {
    return { icon: <Package {...iconProps} color={colors.secondary} />, tint: colors.washStrong, kind: "Package manifest" };
  }
  if (lower.startsWith("license") || lower.startsWith("licence") || lower === "copying") {
    return { icon: <Scale {...iconProps} color={colors.bronze} />, tint: colors.washStrong, kind: "License" };
  }
  if (lower === ".gitignore" || lower === ".gitattributes" || lower === ".editorconfig") {
    return { icon: <EyeOff {...iconProps} color={colors.muted} />, tint: colors.wash, kind: "Repository config" };
  }
  if (lower.startsWith("readme") || ext === "md" || ext === "markdown" || ext === "mdx") {
    return { icon: <FileText {...iconProps} color={colors.secondary} />, tint: colors.wash, kind: "Markdown" };
  }
  if (ext === "json" || ext === "jsonc" || lower.endsWith(".lock")) {
    return { icon: <FileJson {...iconProps} color={colors.secondary} />, tint: colors.washStrong, kind: ext === "json" ? "JSON" : "Lockfile" };
  }
  if (ext === "svg") {
    return { icon: <ImageIcon {...iconProps} color={colors.secondary} />, tint: colors.washStrong, kind: "Vector image" };
  }
  if (IMAGE_EXTENSIONS.has(ext)) {
    return { icon: <FileImage {...iconProps} color={colors.secondary} />, tint: colors.washStrong, kind: "Image" };
  }
  if (ext === "html" || ext === "htm") {
    return { icon: <CodeXml {...iconProps} color={colors.secondary} />, tint: colors.washStrong, kind: "HTML" };
  }
  if (ext === "sh" || ext === "bash" || ext === "zsh" || ext === "fish" || ext === "ps1") {
    return { icon: <Terminal {...iconProps} color={colors.secondary} />, tint: colors.washStrong, kind: "Shell script" };
  }
  if (CONFIG_EXTENSIONS.has(ext) || lower.startsWith(".env")) {
    return { icon: <FileCog {...iconProps} color={colors.muted} />, tint: colors.wash, kind: "Configuration" };
  }
  if (ARCHIVE_EXTENSIONS.has(ext)) {
    return { icon: <FileArchive {...iconProps} color={colors.bronze} />, tint: colors.washStrong, kind: "Archive" };
  }
  if (AUDIO_EXTENSIONS.has(ext)) {
    return { icon: <FileAudio {...iconProps} color={colors.secondary} />, tint: colors.washStrong, kind: "Audio" };
  }
  if (VIDEO_EXTENSIONS.has(ext)) {
    return { icon: <FileVideo {...iconProps} color={colors.secondary} />, tint: colors.washStrong, kind: "Video" };
  }
  if (ext === "txt" || ext === "log" || ext === "") {
    return { icon: <FileText {...iconProps} color={colors.muted} />, tint: colors.wash, kind: "Text" };
  }
  if (CODE_EXTENSIONS.has(ext)) {
    return { icon: <FileCode {...iconProps} color={colors.secondary} />, tint: colors.washStrong, kind: "Source code" };
  }
  return { icon: <File {...iconProps} color={colors.muted} />, tint: colors.wash, kind: ext ? `${ext.toUpperCase()} file` : "File" };
}

const FileRow = memo(function FileRow({
  entry, onPressEntry,
}: {
  entry: RepoContentEntry;
  onPressEntry: (entry: RepoContentEntry) => void;
}) {
  useThemeScheme();
  const described = describeEntry(entry);
  return (
    <Pressable
      accessibilityRole="link"
      accessibilityLabel={entry.type === "dir"
        ? `Open folder ${entry.name}`
        : `Open file ${entry.name}, ${described.kind}${entry.type === "file" ? `, ${formatBytes(entry.size)}` : ""}`}
      onPress={() => onPressEntry(entry)}
      style={({ pressed }) => ({
        backgroundColor: pressed ? colors.glassPressed : "transparent",
      })}
    >
      <View
        style={{
          minHeight: 58, flexDirection: "row", alignItems: "center",
          paddingHorizontal: 16, paddingVertical: 10,
        }}
      >
        <IconSquare tint={described.tint} size={34}>{described.icon}</IconSquare>
        <View style={{ flex: 1, marginLeft: 12, paddingRight: 10 }}>
          <Text
            style={{ ...mono, fontSize: 14.5, color: colors.text }}
            numberOfLines={1}
          >
            {entry.name}
          </Text>
          <Text style={[rowSubtitle, { marginTop: 2, fontSize: 12.5 }]} numberOfLines={1}>
            {described.kind}
          </Text>
        </View>
        {entry.type === "file" ? (
          <MonoText size={12}>{formatBytes(entry.size)}</MonoText>
        ) : null}
        <ChevronRight size={16} color={colors.faint} style={{ marginLeft: 8 }} />
      </View>
    </Pressable>
  );
});

export default function FilesScreen() {
  useThemeScheme();
  const params = useLocalSearchParams<{
    owner?: string | string[];
    name?: string | string[];
    path?: string | string[];
  }>();
  const owner = firstParam(params.owner);
  const name = firstParam(params.name);
  const path = firstParam(params.path).replace(/^\/+|\/+$/g, "");
  const router = useRouter();
  const { isPreview } = useSession();

  const repository = useRepository(owner, name);
  const contents = useContents(owner, name, path);
  const branch = repository.data?.defaultBranch ?? "main";
  const segments = path ? path.split("/").filter(Boolean) : [];
  const title = segments.length > 0 ? (segments[segments.length - 1] ?? name) : name;
  const base = `/repo/${encodeURIComponent(owner)}/${encodeURIComponent(name)}`;

  const entries = useMemo(() => {
    const rank = (entry: RepoContentEntry) => (entry.type === "dir" ? 0 : 1);
    return [...(contents.data ?? [])].sort(
      (a, b) => rank(a) - rank(b) || a.name.localeCompare(b.name, undefined, { sensitivity: "base" }),
    );
  }, [contents.data]);

  const folderCount = entries.filter((entry) => entry.type === "dir").length;
  const fileCount = entries.length - folderCount;

  function openOnGitHub() {
    const encodedPath = segments.map(encodeURIComponent).join("/");
    const url = `https://github.com/${encodeURIComponent(owner)}/${encodeURIComponent(name)}/tree/${branch.split("/").map(encodeURIComponent).join("/")}${encodedPath ? `/${encodedPath}` : ""}`;
    void Linking.openURL(url);
  }

  const openEntry = useCallback((entry: RepoContentEntry) => {
    if (entry.type === "dir") {
      router.push(`${base}/files?path=${encodeURIComponent(entry.path)}`);
    } else if (entry.type === "submodule") {
      const encodedPath = entry.path.split("/").map(encodeURIComponent).join("/");
      const encodedBranch = branch.split("/").map(encodeURIComponent).join("/");
      void Linking.openURL(
        `https://github.com/${encodeURIComponent(owner)}/${encodeURIComponent(name)}/tree/${encodedBranch}/${encodedPath}`,
      );
    } else {
      router.push(`${base}/file?path=${encodeURIComponent(entry.path)}`);
    }
  }, [base, branch, name, owner, router]);

  const renderEntry = useCallback(
    ({ item: entry }: { item: RepoContentEntry }) => (
      <FileRow entry={entry} onPressEntry={openEntry} />
    ),
    [openEntry],
  );
  const showRows = !contents.isPending && entries.length > 0;

  return (
    <DetailScaffold
      title={title || "Code"}
      fragment={path ? `${owner} / ${name}` : "Every file in its place."}
      toolbar={(
        <ToolbarButton label="Open this folder on GitHub" onPress={openOnGitHub}>
          <ExternalLink size={17} color={colors.text} />
        </ToolbarButton>
      )}
      refreshing={contents.isRefetching}
      onRefresh={() => {
        void contents.refetch();
        void repository.refetch();
      }}
      virtualized
    >
      <VirtualList
        data={showRows ? entries : []}
        renderItem={renderEntry}
        keyExtractor={(entry) => `${entry.path}-${entry.sha}`}
        itemHeight={58}
        separatorInset={62}
        groupHeader={path || "Repository root"}
        groupMarginTop={14}
        header={
          <>
          {isPreview ? <PreviewBanner /> : null}

          {/* Branch and breadcrumb */}
          <View style={{ paddingHorizontal: 20, flexDirection: "row", alignItems: "center" }}>
            <View
              accessibilityLabel={`Branch ${branch}`}
              style={{
                flexDirection: "row", alignItems: "center"
              }}
            >
              <GitBranch size={13} color={colors.accentText} />
              <Text style={{ ...mono, marginLeft: 7, fontSize: 12.5, color: colors.accentText }} numberOfLines={1}>
                {branch}
              </Text>
            </View>
            {!contents.isPending && !contents.isError ? (
              <Text style={{ marginLeft: 12, fontFamily: fonts.body, fontSize: 13, color: colors.muted }}>
                {folderCount} {folderCount === 1 ? "folder" : "folders"} · {fileCount} {fileCount === 1 ? "file" : "files"}
              </Text>
            ) : null}
          </View>

          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={{ paddingHorizontal: 20, paddingVertical: 4, alignItems: "center" }}
            style={{ marginTop: 6 }}
          >
            {[{ label: name, target: "", current: segments.length === 0 },
              ...segments.map((segment, index) => ({
                label: segment,
                target: segments.slice(0, index + 1).join("/"),
                current: index === segments.length - 1,
              }))].map((crumb, index) => (
              <Fragment key={`${crumb.target}-${index}`}>
                {index > 0 ? <ChevronRight size={14} color={colors.faint} style={{ marginHorizontal: 2 }} /> : null}
                <Pressable
                  accessibilityRole="link"
                  accessibilityLabel={crumb.current ? `Current folder ${crumb.label}` : `Go to folder ${crumb.label}`}
                  accessibilityState={{ selected: crumb.current }}
                  disabled={crumb.current}
                  onPress={() => router.push(
                    crumb.target ? `${base}/files?path=${encodeURIComponent(crumb.target)}` : `${base}/files`,
                  )}
                  style={({ pressed }) => ({
                    minHeight: 44, justifyContent: "center", opacity: pressed ? 0.6 : 1,
                  })}
                >
                  <View
                    style={{
                      paddingHorizontal: 12, paddingVertical: 7, borderRadius: 14,
                      backgroundColor: crumb.current ? colors.washStrong : colors.washFaint,
                      borderWidth: 1,
                      borderColor: crumb.current ? colors.lineStrong : colors.separator,
                    }}
                  >
                    <Text
                      style={{
                        ...mono, fontSize: 12.5,
                        color: crumb.current ? colors.text : colors.muted,
                      }}
                      numberOfLines={1}
                    >
                      {crumb.label}
                    </Text>
                  </View>
                </Pressable>
              </Fragment>
            ))}
          </ScrollView>
          </>
        }
        empty={
          contents.isPending ? (
            <SkeletonRows count={8} variant="row" />
          ) : contents.isError && entries.length === 0 ? (
            <ErrorState error={contents.error} onRetry={() => void contents.refetch()} context="repository" />
          ) : (
            <EmptyState
              title="This folder is empty"
            />
          )
        }
      />
    </DetailScaffold>
  );
}
