import { normalizeSeed } from "./world/generation";
import { normalizeLanguages, normalizePresence, normalizeSocialLinks, type ProfileLanguage, type ProfilePresence, type SocialLinks } from "./profile-model";

import {normalizeBio} from "./profile-markdown.mjs";

export const PROFILE_KEY = "blockxy.profile.v1";
export const WORLD_KEY_PREFIX = "blockxy.world.v3:";
export const MAX_AVATAR_BYTES = 2 * 1024 * 1024;
export type LocalProfile = { name: string; avatar: string; bio?: string; languages?: ProfileLanguage[]; presence?: ProfilePresence; socialLinks?: SocialLinks };
export const emptyProfile: LocalProfile = { name: "", avatar: "" };
const avatarPattern = /^data:image\/jpeg;base64,[A-Za-z0-9+/]+={0,2}$/;

export function validateProfile(value: unknown): LocalProfile {
  if (!value || typeof value !== "object") return {...emptyProfile};
  const p = value as Record<string, unknown>;
  const name = typeof p.name === "string"
    ? Array.from(Array.from(p.name).filter(c => c.charCodeAt(0) >= 32 && c.charCodeAt(0) !== 127).join("").trim()).slice(0, 32).join("")
    : "";
  const avatar = typeof p.avatar === "string" && p.avatar.length <= 100_000 && avatarPattern.test(p.avatar) ? p.avatar : "";
  const bio = typeof p.bio === "string" ? normalizeBio(p.bio) : "";
  const languages = normalizeLanguages(p.languages, p.language);
  const presence = normalizePresence(p.presence);
  const socialLinks = normalizeSocialLinks(p.socialLinks);
  return {name, avatar, ...(bio ? {bio} : {}), ...(languages.length ? {languages} : {}),
    ...(presence ? {presence} : {}), ...(Object.keys(socialLinks).length ? {socialLinks} : {})};
}

export function readProfile(storage: Pick<Storage, "getItem">): LocalProfile {
  try {
    const record = JSON.parse(storage.getItem(PROFILE_KEY) ?? "null");
    return (record?.version === 1 || record?.version === 2) ? validateProfile(record.profile) : {...emptyProfile};
  } catch { return {...emptyProfile}; }
}

export function writeProfile(storage: Pick<Storage, "setItem">, profile: LocalProfile): boolean {
  try {
    storage.setItem(PROFILE_KEY, JSON.stringify({version: 2, profile: validateProfile(profile)}));
    return true;
  } catch { return false; }
}

/** Decode allowed raster files and strip metadata by re-encoding a bounded square. */
export async function decodeAvatar(file: File): Promise<string> {
  if (!["image/jpeg", "image/png", "image/webp"].includes(file.type) || !file.size || file.size > MAX_AVATAR_BYTES)
    throw Error("Choose a PNG, JPEG or WebP image up to 2 MiB.");
  const image = await createImageBitmap(file);
  try {
    if (!image.width || !image.height || image.width > 4096 || image.height > 4096)
      throw Error("Image dimensions must be at most 4096 × 4096.");
    const canvas = document.createElement("canvas");
    canvas.width = canvas.height = 128;
    const context = canvas.getContext("2d");
    if (!context) throw Error("Image decoding unavailable.");
    const side = Math.min(image.width, image.height);
    context.fillStyle = "#e7f4fa";
    context.fillRect(0, 0, 128, 128);
    context.drawImage(image, (image.width-side)/2, (image.height-side)/2, side, side, 0, 0, 128, 128);
    const avatar = validateProfile({avatar: canvas.toDataURL("image/jpeg", .85)}).avatar;
    if (!avatar) throw Error("Could not prepare this image.");
    return avatar;
  } finally { image.close(); }
}

export type SavedWorldEntry = { seed: string; local: boolean; checkpoint: boolean };
export type SavedWorldList = { entries: SavedWorldEntry[]; partial: boolean };
function validSeed(seed: unknown): seed is string {
  return typeof seed === "string" && !!seed && seed === normalizeSeed(seed);
}

export function mergeWorldEntries(localKeys: readonly string[], checkpointKeys: readonly unknown[]): SavedWorldEntry[] {
  const entries = new Map<string, SavedWorldEntry>();
  const add = (seed: unknown, source: "local" | "checkpoint") => {
    if (!validSeed(seed)) return;
    const entry = entries.get(seed) ?? {seed, local: false, checkpoint: false};
    entry[source] = true;
    entries.set(seed, entry);
  };
  for (const key of localKeys) {
    if (!key.startsWith(WORLD_KEY_PREFIX)) continue;
    try {
      const seed = decodeURIComponent(key.slice(WORLD_KEY_PREFIX.length));
      if (key === WORLD_KEY_PREFIX + encodeURIComponent(seed)) add(seed, "local");
    } catch { /* ignore malformed keys */ }
  }
  for (const key of checkpointKeys) add(key, "checkpoint"); // ignore previous checkpoint array keys
  return [...entries.values()].sort((a,b) => a.seed.localeCompare(b.seed));
}

export async function listSavedWorlds(storage: Pick<Storage, "length" | "key">, getCheckpoints: () => Promise<unknown[]>): Promise<SavedWorldList> {
  const keys: string[] = [];
  let partial = false;
  try {
    const length = storage.length;
    for (let i = 0; i < length; i++) { const key = storage.key(i); if (key) keys.push(key); }
  } catch { partial = true; }
  let checkpointKeys: unknown[] = [];
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    checkpointKeys = await Promise.race([
      getCheckpoints(),
      new Promise<never>((_, reject) => { timer = setTimeout(() => reject(Error("Checkpoint listing timed out")), 4000); }),
    ]);
  } catch { partial = true; } finally { if (timer !== undefined) clearTimeout(timer); }
  return {entries: mergeWorldEntries(keys, checkpointKeys), partial};
}
