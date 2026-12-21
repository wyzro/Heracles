import { useState } from "react";
import {
  ActivityIndicator, Modal, Pressable, ScrollView, Text, TextInput, View,
} from "react-native";
import Animated, {
  FadeIn, FadeOut, SlideInDown, SlideOutDown,
} from "react-native-reanimated";
import { useRouter, type Href } from "expo-router";
import { CircleDot, FileCode2, Link2, Plus, Search, X } from "lucide-react-native";

import { GlassSurface } from "@/design/components";
import { haptic, useReducedMotion } from "@/design/motion";
import { colors, fonts, radius } from "@/design/theme";
import { describeError } from "@/github/errors";
import { useCreateIssue, useOwnRepositories } from "@/lib/queries";

/**
 * Create actions, kept from the former center dock button and now
 * reached from a plain plus in the Home header: new issue, new
 * gist, search, and open a pasted link.
 */
export function CreateButton() {
  const [open, setOpen] = useState(false);
  return (
    <>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="Create"
        hitSlop={4}
        onPress={() => { haptic(); setOpen(true); }}
        style={({ pressed }) => ({
          width: 44, height: 44, borderRadius: 22,
          alignItems: "center", justifyContent: "center",
          backgroundColor: pressed ? colors.wash : "transparent",
        })}
      >
        <Plus size={23} color={colors.text} strokeWidth={2.1} />
      </Pressable>
      <CreateSheet open={open} onClose={() => setOpen(false)} />
    </>
  );
}

type SheetStep = "menu" | "link" | "issue";

/** Parse a pasted GitHub URL into an in-app route, or null. */
function routeForLink(raw: string): Href | null {
  const match = raw.trim().match(
    /(?:github\.com\/)?([\w.-]+)\/([\w.-]+?)(?:\/(issues|pull)\/(\d+))?\/?(?:[?#].*)?$/,
  );
  if (!match) {
    const user = raw.trim().match(/(?:github\.com\/)?([\w-]+)\/?$/);
    return user ? (`/user/${user[1]}` as Href) : null;
  }
  const [, owner, name, kind, number] = match;
  if (kind && number) {
    return (kind === "issues"
      ? `/repo/${owner}/${name}/issues/${number}`
      : `/repo/${owner}/${name}/pulls/${number}`) as Href;
  }
  return `/repo/${owner}/${name}` as Href;
}

function SheetRow({
  Icon, title, onPress,
}: {
  Icon: typeof Plus;
  title: string;
  onPress: () => void;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={title}
      onPress={onPress}
      style={({ pressed }) => ({
        flexDirection: "row", alignItems: "center", gap: 14,
        minHeight: 56, paddingHorizontal: 16, borderRadius: radius.md,
        backgroundColor: pressed ? colors.wash : "transparent",
      })}
    >
      <Icon size={21} color={colors.accentText} strokeWidth={2} />
      <Text style={{ fontFamily: fonts.bodySemi, fontSize: 16, color: colors.text }}>{title}</Text>
    </Pressable>
  );
}

export function CreateSheet({ open, onClose }: { open: boolean; onClose: () => void }) {
  const router = useRouter();
  const reduced = useReducedMotion();
  const [step, setStep] = useState<SheetStep>("menu");
  const [link, setLink] = useState("");
  const [linkError, setLinkError] = useState<string | null>(null);
  const [repo, setRepo] = useState<{ owner: string; name: string } | null>(null);
  const [title, setTitle] = useState("");
  const [body, setBody] = useState("");
  const [error, setError] = useState<string | null>(null);
  const repos = useOwnRepositories();
  const createIssue = useCreateIssue();
  const ownRepos = (repos.data?.pages[0] ?? []).slice(0, 6);

  const close = () => {
    onClose();
    setStep("menu"); setLink(""); setLinkError(null);
    setRepo(null); setTitle(""); setBody(""); setError(null);
  };
  const go = (href: Href) => { close(); router.push(href); };

  const openLink = () => {
    const href = routeForLink(link);
    if (!href) { setLinkError("That does not look like a GitHub link."); return; }
    go(href);
  };

  const submitIssue = async () => {
    if (!repo || !title.trim() || createIssue.isPending) return;
    setError(null);
    try {
      const issue = await createIssue.mutateAsync({
        owner: repo.owner, name: repo.name, title: title.trim(), body: body.trim(),
      });
      go(`/repo/${repo.owner}/${repo.name}/issues/${issue.number}` as Href);
    } catch (cause) {
      setError(describeError(cause).body);
    }
  };

  if (!open) return null;
  return (
    <Modal transparent animationType="none" onRequestClose={close}>
      <Animated.View
        entering={reduced ? undefined : FadeIn.duration(180)}
        exiting={reduced ? undefined : FadeOut.duration(150)}
        style={{ flex: 1, backgroundColor: colors.scrim }}
      >
        <Pressable accessibilityLabel="Close" style={{ flex: 1 }} onPress={close} />
        <Animated.View
          entering={reduced ? undefined : SlideInDown.springify().damping(26).stiffness(260)}
          exiting={reduced ? undefined : SlideOutDown.duration(200)}
          style={{ paddingHorizontal: 12, paddingBottom: 12 }}
        >
          <GlassSurface cornerRadius={radius.sheet} intensity={64}>
            <View style={{ padding: 12, paddingBottom: 16 }}>
              <View style={{ flexDirection: "row", alignItems: "center", paddingHorizontal: 8, paddingTop: 4, paddingBottom: 8 }}>
                <Text style={{ flex: 1, fontFamily: fonts.bodyBold, fontSize: 17, letterSpacing: -0.3, color: colors.text }}>
                  {step === "menu" ? "Create" : step === "link" ? "Open link" : "New issue"}
                </Text>
                <Pressable accessibilityLabel="Close" hitSlop={10} onPress={close}>
                  <X size={20} color={colors.muted} />
                </Pressable>
              </View>

              {step === "menu" ? (
                <View>
                  <SheetRow Icon={CircleDot} title="New issue" onPress={() => setStep("issue")} />
                  <SheetRow Icon={FileCode2} title="New gist" onPress={() => go("/gists/new" as Href)} />
                  <SheetRow Icon={Search} title="Search GitHub" onPress={() => go("/search" as Href)} />
                  <SheetRow Icon={Link2} title="Open a link" onPress={() => setStep("link")} />
                </View>
              ) : null}

              {step === "link" ? (
                <View style={{ paddingHorizontal: 8 }}>
                  <TextInput
                    autoFocus
                    value={link}
                    onChangeText={(value) => { setLink(value); setLinkError(null); }}
                    onSubmitEditing={openLink}
                    placeholder="github.com/owner/repository"
                    placeholderTextColor={colors.faint}
                    autoCapitalize="none"
                    autoCorrect={false}
                    keyboardType="url"
                    style={{
                      minHeight: 50, borderRadius: radius.md, paddingHorizontal: 16,
                      backgroundColor: colors.wash, fontSize: 15.5, color: colors.text,
                      fontFamily: fonts.body,
                    }}
                  />
                  {linkError ? (
                    <Text style={{ marginTop: 8, fontFamily: fonts.body, fontSize: 13.5, color: colors.danger }}>
                      {linkError}
                    </Text>
                  ) : null}
                  <Pressable
                    accessibilityRole="button"
                    onPress={openLink}
                    style={{
                      marginTop: 12, minHeight: 50, borderRadius: radius.pill,
                      backgroundColor: colors.accent, alignItems: "center", justifyContent: "center",
                    }}
                  >
                    <Text style={{ fontFamily: fonts.bodyBold, fontSize: 15.5, color: colors.onAccent }}>Open</Text>
                  </Pressable>
                </View>
              ) : null}

              {step === "issue" ? (
                <ScrollView keyboardShouldPersistTaps="handled" style={{ maxHeight: 430 }}>
                  <View style={{ paddingHorizontal: 8 }}>
                    <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8, paddingVertical: 4 }}>
                      {ownRepos.map((item) => {
                        const selected = repo?.name === item.name && repo?.owner === item.ownerLogin;
                        return (
                          <Pressable
                            key={item.id}
                            accessibilityRole="button"
                            accessibilityState={{ selected }}
                            onPress={() => setRepo({ owner: item.ownerLogin, name: item.name })}
                            style={{
                              minHeight: 38, paddingHorizontal: 14, borderRadius: radius.pill,
                              alignItems: "center", justifyContent: "center",
                              backgroundColor: selected ? colors.accent : colors.wash,
                            }}
                          >
                            <Text style={{
                              fontFamily: fonts.bodySemi, fontSize: 13.5,
                              color: selected ? colors.onAccent : colors.secondary,
                            }}>
                              {item.name}
                            </Text>
                          </Pressable>
                        );
                      })}
                    </ScrollView>
                    <TextInput
                      value={title}
                      onChangeText={setTitle}
                      placeholder="Issue title"
                      placeholderTextColor={colors.faint}
                      style={{
                        marginTop: 10, minHeight: 50, borderRadius: radius.md, paddingHorizontal: 16,
                        backgroundColor: colors.wash, fontSize: 15.5, color: colors.text,
                        fontFamily: fonts.bodySemi,
                      }}
                    />
                    <TextInput
                      value={body}
                      onChangeText={setBody}
                      placeholder="Details (optional)"
                      placeholderTextColor={colors.faint}
                      multiline
                      style={{
                        marginTop: 8, minHeight: 84, borderRadius: radius.md, paddingHorizontal: 16,
                        paddingTop: 14, backgroundColor: colors.wash, fontSize: 15,
                        color: colors.text, fontFamily: fonts.body, textAlignVertical: "top",
                      }}
                    />
                    {error ? (
                      <Text style={{ marginTop: 8, fontFamily: fonts.body, fontSize: 13.5, lineHeight: 18, color: colors.danger }}>
                        {error}
                      </Text>
                    ) : null}
                    <Pressable
                      accessibilityRole="button"
                      accessibilityState={{ disabled: !repo || !title.trim() }}
                      onPress={() => void submitIssue()}
                      style={{
                        marginTop: 12, minHeight: 50, borderRadius: radius.pill,
                        backgroundColor: repo && title.trim() ? colors.accent : colors.washStrong,
                        alignItems: "center", justifyContent: "center",
                      }}
                    >
                      {createIssue.isPending ? (
                        <ActivityIndicator color={colors.onAccent} />
                      ) : (
                        <Text style={{
                          fontFamily: fonts.bodyBold, fontSize: 15.5,
                          color: repo && title.trim() ? colors.onAccent : colors.muted,
                        }}>
                          Create issue
                        </Text>
                      )}
                    </Pressable>
                  </View>
                </ScrollView>
              ) : null}
            </View>
          </GlassSurface>
        </Animated.View>
      </Animated.View>
    </Modal>
  );
}
