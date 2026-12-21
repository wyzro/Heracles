import { useState } from "react";
import { Switch, Text, TextInput, View } from "react-native";
import { useRouter, type Href } from "expo-router";

import { Group, PreviewBanner, PrimaryButton } from "@/design/components";
import { DetailScaffold } from "@/design/detail";
import { Rise } from "@/design/motion";
import { colors, fonts, mono } from "@/design/theme";
import { describeError } from "@/github/errors";
import { useCreateGist } from "@/lib/queries";
import { useSession } from "@/lib/session";
import { useThemeScheme } from "@/lib/theme";

function Field({
  label,
  error,
  children,
}: {
  label: string;
  error?: string | null;
  children: React.ReactNode;
}) {
  return (
    <View style={{ marginTop: 18 }}>
      <Text
        style={{
          marginLeft: 4, marginBottom: 8, fontFamily: fonts.bodySemi,
          fontSize: 11, letterSpacing: 0.8, textTransform: "uppercase",
          color: colors.muted,
        }}
      >
        {label}
      </Text>
      {children}
      {error ? (
        <Text
          style={{
            marginLeft: 4, marginTop: 8, fontFamily: fonts.body,
            fontSize: 13.5, lineHeight: 18, color: colors.secondary,
          }}
        >
          {error}
        </Text>
      ) : null}
    </View>
  );
}

function inputStyle() {
  return {
    borderRadius: 20,
    backgroundColor: colors.card,
    paddingHorizontal: 16,
    paddingVertical: 12,
    fontSize: 16,
    color: colors.text,
  } as const;
}

export default function NewGist() {
  useThemeScheme();
  const router = useRouter();
  const { isPreview } = useSession();
  const createGist = useCreateGist();
  const [description, setDescription] = useState("");
  const [filename, setFilename] = useState("");
  const [content, setContent] = useState("");
  const [isPublic, setIsPublic] = useState(false);
  const [attempted, setAttempted] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);

  const trimmedFilename = filename.trim();
  const filenameError =
    trimmedFilename.length === 0
      ? "Filename is required."
      : /[\s/\\]/.test(trimmedFilename)
        ? "Filename cannot contain spaces or slashes."
        : null;
  const contentError = content.trim().length === 0 ? "Content is required." : null;
  const valid = filenameError === null && contentError === null;

  function submit() {
    setAttempted(true);
    setSubmitError(null);
    if (!valid || createGist.isPending) return;
    createGist.mutate(
      {
        description: description.trim(),
        filename: trimmedFilename,
        content,
        isPublic,
      },
      {
        onSuccess: (gist) => {
          router.replace(`/gists/${encodeURIComponent(gist.id)}` as Href);
        },
        onError: (error) => {
          const described = describeError(error);
          setSubmitError(`${described.title}. ${described.body}`);
        },
      },
    );
  }

  return (
    <DetailScaffold title="New gist">
      {isPreview ? <PreviewBanner /> : null}
      <Rise index={0} style={{ marginHorizontal: 16 }}>
        <Field label="Description">
          <TextInput
            accessibilityLabel="Description"
            value={description}
            onChangeText={setDescription}
            placeholder="What is this gist?"
            placeholderTextColor={colors.faint}
            returnKeyType="next"
            style={[{ ...inputStyle(), fontFamily: fonts.body, minHeight: 50 }, { outlineStyle: "none" } as never]}
          />
        </Field>

        <Field label="Filename" error={attempted ? filenameError : null}>
          <TextInput
            accessibilityLabel="Filename"
            value={filename}
            onChangeText={setFilename}
            placeholder="notes.md"
            placeholderTextColor={colors.faint}
            autoCapitalize="none"
            autoCorrect={false}
            returnKeyType="next"
            style={[{ ...inputStyle(), ...mono, fontSize: 15, minHeight: 50 }, { outlineStyle: "none" } as never]}
          />
        </Field>

        <Field label="Content" error={attempted ? contentError : null}>
          <TextInput
            accessibilityLabel="Content"
            value={content}
            onChangeText={setContent}
            placeholder="Write or paste code"
            placeholderTextColor={colors.faint}
            autoCapitalize="none"
            autoCorrect={false}
            multiline
            textAlignVertical="top"
            style={[
              { ...inputStyle(), ...mono, fontSize: 14, lineHeight: 20, minHeight: 220 },
              { outlineStyle: "none" } as never,
            ]}
          />
        </Field>
      </Rise>

      <Group index={1} style={{ marginTop: 22 }}>
        <View
          style={{
            minHeight: 56, flexDirection: "row", alignItems: "center",
            paddingHorizontal: 16, paddingVertical: 10,
          }}
        >
          <View style={{ flex: 1, minWidth: 0, paddingRight: 12 }}>
            <Text
              style={{
                fontFamily: fonts.bodySemi, fontSize: 16,
                letterSpacing: -0.2, color: colors.text,
              }}
            >
              Public
            </Text>
            <Text
              style={{
                marginTop: 2, fontFamily: fonts.bodyMedium, fontSize: 13,
                lineHeight: 18, color: colors.muted,
              }}
            >
              {isPublic ? "Anyone can find this gist." : "Only people with the link."}
            </Text>
          </View>
          <Switch
            accessibilityLabel="Public gist"
            value={isPublic}
            onValueChange={setIsPublic}
            trackColor={{ false: colors.raised, true: colors.whisperSoft }}
            thumbColor={colors.text}
          />
        </View>
      </Group>

      {submitError ? (
        <Group index={2} style={{ marginTop: 16 }}>
          <View style={{ padding: 16, backgroundColor: colors.dangerSoft }}>
            <Text style={{ fontFamily: fonts.body, fontSize: 14, lineHeight: 20, color: colors.text }}>
              {submitError}
            </Text>
          </View>
        </Group>
      ) : null}

      <Rise index={3} style={{ marginHorizontal: 16, marginTop: 22 }}>
        <PrimaryButton
          label="Create gist"
          loading={createGist.isPending}
          success={createGist.isSuccess}
          disabled={attempted && !valid}
          onPress={submit}
        />
      </Rise>
    </DetailScaffold>
  );
}
