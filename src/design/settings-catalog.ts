import {
  Accessibility, Bell, Braces, Info, Palette, SlidersHorizontal, UserRound,
  type LucideIcon,
} from "lucide-react-native";

export type SettingsSectionId =
  | "account" | "appearance" | "notifications" | "content"
  | "accessibility" | "advanced" | "about";

export interface SettingsCategory {
  id: SettingsSectionId;
  title: string;
  subtitle: string;
  icon: LucideIcon;
  keywords: string;
}

export const SETTINGS_CATEGORIES: SettingsCategory[] = [
  { id: "account", title: "Account", subtitle: "Profile, keys, token check, allowance", icon: UserRound, keywords: "profile token key check permission sign out allowance rate limit" },
  { id: "appearance", title: "Appearance", subtitle: "Theme and image quality", icon: Palette, keywords: "theme light dark system avatar image quality" },
  { id: "notifications", title: "Notifications", subtitle: "Inbox key and polling", icon: Bell, keywords: "inbox bell classic token polling interval" },
  { id: "content", title: "Content and code", subtitle: "Feed, page size, code view", icon: Braces, keywords: "feed source page size code font wrap syntax highlighting" },
  { id: "accessibility", title: "Accessibility", subtitle: "Reduce motion, text size, haptics", icon: Accessibility, keywords: "reduce motion animation text size font haptics vibration" },
  { id: "advanced", title: "Advanced", subtitle: "Cache, data saver, debug, reset", icon: SlidersHorizontal, keywords: "cache clear data saver debug reset preferences advanced" },
  { id: "about", title: "About", subtitle: "Version, updates, license", icon: Info, keywords: "version update license about" },
];

export const SETTINGS_SEARCH_INDEX: { title: string; section: SettingsSectionId; keywords: string }[] = [
  { title: "Check token", section: "account", keywords: "permission key capability features ready blocked" },
  { title: "Manage tokens", section: "account", keywords: "fine grained classic key expiry" },
  { title: "GitHub allowance", section: "account", keywords: "rate limit requests remaining" },
  { title: "Sign out", section: "account", keywords: "logout exit session" },
  { title: "Theme", section: "appearance", keywords: "light dark system appearance" },
  { title: "Accent color", section: "appearance", keywords: "accent color acid violet blue pink orange teal neutral" },
  { title: "Avatar quality", section: "appearance", keywords: "image size avatar quality" },
  { title: "Notifications token", section: "notifications", keywords: "inbox classic key bell" },
  { title: "Polling interval", section: "notifications", keywords: "refresh interval inbox poll" },
  { title: "Feed source", section: "content", keywords: "home activity following own feed" },
  { title: "Page size", section: "content", keywords: "pagination items per page list" },
  { title: "Code font size", section: "content", keywords: "code viewer font size" },
  { title: "Code line wrap", section: "content", keywords: "wrap lines code default" },
  { title: "Syntax highlighting", section: "content", keywords: "highlight code colors toggle" },
  { title: "Reduce motion", section: "accessibility", keywords: "animation motion calm transitions" },
  { title: "Text size", section: "accessibility", keywords: "font size larger text" },
  { title: "Haptics", section: "accessibility", keywords: "vibration touch feedback" },
  { title: "Clear cache", section: "advanced", keywords: "cache clear storage" },
  { title: "Data saver", section: "advanced", keywords: "data saver bandwidth smaller" },
  { title: "Copy debug info", section: "advanced", keywords: "debug diagnostics copy support" },
  { title: "Reset preferences", section: "advanced", keywords: "reset defaults preferences" },
  { title: "Updates", section: "about", keywords: "version update check" },
];

