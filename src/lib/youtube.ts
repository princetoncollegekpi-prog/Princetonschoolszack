/** Extracts the 11-character video id from any common YouTube link (watch, youtu.be, shorts, embed, live). Returns "" if it is not YouTube. */
export function youtubeId(input: unknown): string {
  if (typeof input !== "string") return "";
  const value = input.trim();
  if (!value || value.length > 300) return "";
  let url: URL;
  try { url = new URL(/^https?:\/\//i.test(value) ? value : `https://${value}`); } catch { return ""; }
  if (url.protocol !== "https:" && url.protocol !== "http:") return "";
  const host = url.hostname.replace(/^(www\.|m\.|music\.)/, "").toLowerCase();
  let id = "";
  if (host === "youtu.be") id = url.pathname.split("/")[1] ?? "";
  else if (host === "youtube.com" || host === "youtube-nocookie.com") {
    const [, first, second] = url.pathname.split("/");
    id = first === "watch" ? url.searchParams.get("v") ?? "" : ["embed", "shorts", "live", "v"].includes(first ?? "") ? second ?? "" : "";
  }
  return /^[A-Za-z0-9_-]{11}$/.test(id) ? id : "";
}
export const youtubeWatchUrl = (id: string) => `https://www.youtube.com/watch?v=${id}`;
export const youtubeThumbnail = (id: string) => `https://i.ytimg.com/vi/${id}/hqdefault.jpg`;
