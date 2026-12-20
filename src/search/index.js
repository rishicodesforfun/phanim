import { config } from "./config.js";
import { QueryCache } from "./cache.js";
import { searchAlbums, searchSongs } from "./itunes.js";
import { searchReleaseGroups } from "./musicbrainz.js";
import { groupEditions, normalize, score } from "./rank.js";
import { readResponseBlob } from "../engine/response-blob.js";
import { loadImage, maxImageBytes } from "../engine/image.js";
const cache = new QueryCache();
export async function suggest(query, signal, kind = "typeahead") {
  const key = normalize(query),
    cacheKey = (kind === "songs" ? "song:" : "album:") + key;
  if (key.length < config.MIN_CHARS) return [];
  const exact = cache.get(cacheKey);
  if (exact) return exact;
  const local = cache.prefix(cacheKey).filter((row) => score(row, key));
  if (kind === "typeahead" && local.length >= config.PREFIX_MATCHES)
    return local.slice(0, config.MAX_ROWS);
  const results =
    kind === "songs"
      ? await searchSongs(query, { signal })
      : await searchAlbums(query, { signal, kind });
  const groups = results.length
    ? groupEditions(results, key)
    : await searchReleaseGroups(query, signal);
  return cache.set(cacheKey, groups.slice(0, config.MAX_ROWS));
}
export async function variants(album, signal) {
  const { resolveVariants } = await import("./variants.js");
  return resolveVariants(album, signal);
}
export async function fetchArtwork(option, signal) {
  for (const url of new Set([option.full, option.fallback].filter(Boolean))) {
    const response = await fetch(url, { mode: "cors", signal });
    if (response.status === 404) {
      await response.body?.cancel();
      continue;
    }
    if (!response.ok) throw new Error("Artwork unavailable");
    const blob = await readResponseBlob(response, maxImageBytes);
    if (!blob.type.startsWith("image/")) throw new Error("Artwork unavailable");
    return blob;
  }
  throw new Error("Artwork unavailable");
}
export const decodeArtwork = (blob) =>
  loadImage(new File([blob], "cover", { type: blob.type.split(";")[0] }));
