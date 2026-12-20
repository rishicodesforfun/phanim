import { config } from "./config.js";
import { RateLimit, limiter } from "./limiter.js";
import { readResponseJSON } from "../engine/response-blob.js";
export const countryCode = () =>
  navigator.language
    .split("-")
    .find((item, i) => i && /^[a-z]{2}$/i.test(item))
    ?.toUpperCase() || "US";
export function trusted(value, archive = false) {
  try {
    const url = new URL(value);
    if (url.protocol !== "https:" || url.username || url.password || url.port) return null;
    if (url.hostname.endsWith(".mzstatic.com")) return url.href;
    if (
      archive &&
      (url.hostname === "coverartarchive.org" ||
        url.hostname.endsWith(".archive.org") ||
        url.hostname === "archive.org")
    )
      return url.href;
  } catch {
    /* Reject malformed addresses. */
  }
  return null;
}
export const artworkSize = (url, size) =>
  url.replace(/\d+x\d+(?=bb)/, `${size}x${size}`);
async function search(
  query,
  { country = countryCode(), signal, kind = "typeahead" } = {},
  entity,
) {
  limiter.take(kind);
  const params = new URLSearchParams({
    term: query,
    media: "music",
    entity,
    country,
    limit: config.APPLE_LIMIT,
  });
  const res = await fetch(`https://itunes.apple.com/search?${params}`, {
    signal,
    credentials: "omit",
    redirect: "error",
    referrerPolicy: "no-referrer",
  });
  if (res.status === 403 || res.status === 429) throw new RateLimit();
  if (!res.ok) throw new Error("Apple search unavailable");
  const { results } = await readResponseJSON(res);
  return (Array.isArray(results) ? results : []).slice(0, config.APPLE_LIMIT)
    .filter((row) => row && typeof row.collectionName === "string")
    .map((row) => ({
      id: row.collectionId ?? row.trackId,
      title:
        entity === "song"
          ? (typeof row.trackName === "string" ? row.trackName : row.collectionName)
          : row.collectionName,
      album: row.collectionName,
      artist: typeof row.artistName === "string" ? row.artistName : "",
      year: typeof row.releaseDate === "string" ? row.releaseDate.slice(0, 4) : "",
      art100: trusted(row.artworkUrl100),
      country,
    }))
    .filter((row) => row.art100 && row.title);
}
export const searchAlbums = (query, options) => search(query, options, "album");
export const searchSongs = (query, options) =>
  search(query, { ...options, kind: "explicit" }, "song");
