export const PROFILE_LANGUAGES = [
  "English", "Hindi", "Marathi", "Bengali", "Tamil", "Telugu", "Spanish",
  "French", "German", "Arabic", "Japanese", "Korean", "Portuguese", "Chinese", "Other",
] as const;
export type ProfileLanguage = typeof PROFILE_LANGUAGES[number];
import {bioValid} from "./profile-markdown.mjs";
export {BIO_LIMIT} from "./profile-markdown.mjs";
export const BIO_EMOJIS = ["😀","😎","😂","😊","❤️","🔥","✨","⭐","💎","🏆","🎮","🌍","🌲","⚡","🎉","👍"] as const;
/** Insert at a UTF-16 textarea selection, while enforcing the same Unicode code-point limit as storage. */
export function insertBioEmoji(value:string, emoji:string, start=value.length, end=start): {value:string;caret:number}|undefined {
  const next=value.slice(0,start)+emoji+value.slice(end);
  if (!bioValid(next)) return undefined;
  return {value:next,caret:start+emoji.length};
}
export const PROFILE_PRESENCES = ["online", "idle", "dnd"] as const;
export type ProfilePresence = typeof PROFILE_PRESENCES[number];
export const PRESENCE_NAMES: Record<ProfilePresence, string> = {
  online: "Online", idle: "Idle", dnd: "Do not disturb",
};

export const SOCIAL_PLATFORMS = ["YouTube", "Reddit", "Instagram", "Snapchat", "Discord", "Pinterest", "X", "Twitch", "Facebook", "LinkedIn"] as const;
export type SocialPlatform = typeof SOCIAL_PLATFORMS[number];
export type SocialLinks = Partial<Record<SocialPlatform, string>>;
const socialHosts: Record<SocialPlatform, readonly string[]> = {
  YouTube: ["youtube.com", "www.youtube.com", "m.youtube.com"],
  Reddit: ["reddit.com", "www.reddit.com", "old.reddit.com"],
  Instagram: ["instagram.com", "www.instagram.com"],
  Snapchat: ["snapchat.com", "www.snapchat.com"],
  Discord: ["discord.com", "www.discord.com"],
  Pinterest: ["pinterest.com", "www.pinterest.com"], X: ["x.com", "www.x.com", "twitter.com", "www.twitter.com"], Twitch: ["twitch.tv", "www.twitch.tv"], Facebook: ["facebook.com", "www.facebook.com", "m.facebook.com"], LinkedIn: ["linkedin.com", "www.linkedin.com"],
};

export function usernameError(value: string): string | undefined {
  const name = value.trim();
  if (name.length < 3 || name.length > 15) return "Username must be 3–15 characters.";
  if (!/^[A-Za-z0-9_]+$/.test(name)) return "Use letters, numbers and underscores only.";
  return undefined;
}

export function normalizeLanguages(value: unknown, legacy?: unknown): ProfileLanguage[] {
  const items = Array.isArray(value) ? value : [legacy];
  return PROFILE_LANGUAGES.filter(language => items.includes(language));
}

export function normalizePresence(value: unknown): ProfilePresence | undefined {
  return PROFILE_PRESENCES.find(presence => presence === value);
}

/** Store a platform URL as a local external link, not a verified account connection. */
export function normalizeSocialLink(platform: SocialPlatform, input: unknown): string | undefined {
  if (typeof input !== "string" || input.length > 512) return undefined;
  const clean = input.trim();
  try {
    const url = new URL(clean);
    if (url.protocol !== "https:" || url.username || url.password || url.port ||
      !socialHosts[platform].includes(url.hostname) || url.pathname === "/") return undefined;
    // Keep the profile path while discarding tracking parameters and fragments.
    url.search = "";
    url.hash = "";
    return url.href;
  } catch { return undefined; }
}

export function normalizeSocialLinks(value: unknown): SocialLinks {
  if (!value || typeof value !== "object") return {};
  const source = value as Record<string, unknown>;
  const result: SocialLinks = {};
  for (const platform of SOCIAL_PLATFORMS) {
    const link = normalizeSocialLink(platform, source[platform]);
    if (link) result[platform] = link;
  }
  return result;
}

export type CaptureKind = "screenshot" | "video";
export type ProfileCapture = { id: string; kind: CaptureKind; blob: Blob; capturedAt?: number; published?: boolean; purpose?: "gallery" | "status"; publishedAt?: number };
export type CaptureFilter = "all" | "published" | CaptureKind;

export function filterCaptures(captures: readonly ProfileCapture[], filter: CaptureFilter): ProfileCapture[] {
  return captures.filter(capture => filter === "all" || (filter === "published" ? capture.published === true : capture.kind === filter));
}
