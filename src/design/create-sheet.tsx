import { useState } from "react";
import {
  Pressable, ScrollView, Text, TextInput, View,
} from "react-native";
import { useRouter, type Href } from "expo-router";
import { ChevronRight, CircleDot, FileCode2, Link2, Plus, Search } from "lucide-react-native";

import { DialogButton } from "@/design/dialog";
import { BottomSheet, SheetActions } from "@/design/sheet";
import { haptic } from "@/design/motion";
import { colors, fonts, radius } from "@/design/theme";
import { describeError } from "@/github/errors";
import { useCreateIssue, useOwnRepositories } from "@/lib/queries";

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
        minHeight: 58, paddingHorizontal: 20,
        backgroundColor: pressed ? colors.washFaint : "transparent",
      })}
    >
      <View style={{ width: 36, height: 36, borderRadius: 12, alignItems: "center", justifyContent: "center", backgroundColor: colors.wash }}>
        <Icon size={19} color={colors.secondary} strokeWidth={2} />
      </View>
      <Text style={{ flex: 1, fontFamily: fonts.bodySemi, fontSize: 16, lineHeight: 21, color: colors.text }}>{title}</Text>
      <ChevronRight size={18} color={colors.faint} strokeWidth={2} />
    </Pressable>
  );
}

export function CreateSheet({ open, onClose }: { open: boolean; onClose: () => void }) {
  const router = useRouter();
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

  const sheetTitle = step === "menu" ? "Create" : step === "link" ? "Open link" : "New issue";
  return (
    <BottomSheet visible={open} title={sheetTitle} onClose={close}>
              {step === "menu" ? (
                <View>
                  <SheetRow Icon={CircleDot} title="New issue" onPress={() => setStep("issue")} />
                  <View style={{ height: 1, marginLeft: 70, backgroundColor: colors.line }} />
                  <SheetRow Icon={FileCode2} title="New gist" onPress={() => go("/gists/new" as Href)} />
                  <View style={{ height: 1, marginLeft: 70, backgroundColor: colors.line }} />
                  <SheetRow Icon={Search} title="Search GitHub" onPress={() => go("/search" as Href)} />
                  <View style={{ height: 1, marginLeft: 70, backgroundColor: colors.line }} />
                  <SheetRow Icon={Link2} title="Open a link" onPress={() => setStep("link")} />
                </View>
              ) : null}

              {step === "link" ? (
                <View>
                  <View style={{ paddingHorizontal: 20 }}>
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
                      minHeight: 46, borderRadius: radius.md, paddingHorizontal: 14,
                      backgroundColor: colors.wash, fontSize: 15.5, color: colors.text,
                      fontFamily: fonts.body,
                    }}
                  />
                  {linkError ? (
                    <Text style={{ marginTop: 8, fontFamily: fonts.body, fontSize: 13.5, color: colors.danger }}>
                      {linkError}
                    </Text>
                  ) : null}
                  </View>
                  <SheetActions>
                    <DialogButton label="Cancel" tone="secondary" onPress={() => setStep("menu")} />
                    <DialogButton label="Open" onPress={openLink} />
                  </SheetActions>
                </View>
              ) : null}

              {step === "issue" ? (
                <ScrollView keyboardShouldPersistTaps="handled" style={{ maxHeight: 430 }}>
                  <View style={{ paddingHorizontal: 20 }}>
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
                        marginTop: 10, minHeight: 46, borderRadius: radius.md, paddingHorizontal: 14,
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
                  </View>
                  <SheetActions>
                    <DialogButton label="Cancel" tone="secondary" disabled={createIssue.isPending} onPress={() => setStep("menu")} />
                    <DialogButton label="Create issue" busy={createIssue.isPending} disabled={!repo || !title.trim()} onPress={() => void submitIssue()} />
                  </SheetActions>
                </ScrollView>
              ) : null}
    </BottomSheet>
  );
}
