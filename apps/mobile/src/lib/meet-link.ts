// No React Native imports: the demo server uses this too.

const MEET_CODE = /^[a-z]{3}-[a-z]{4}-[a-z]{3}$/;

/**
 * A Meet link as pasted (full link, without https, with ?authuser=…, or just the
 * code) → https://meet.google.com/xxx-xxxx-xxx, or null. Same rule as the API.
 */
export function parseMeetLink(input: string): string | null {
  const raw = input.trim();
  if (MEET_CODE.test(raw.toLowerCase())) return `https://meet.google.com/${raw.toLowerCase()}`;
  let url: URL;
  try {
    url = new URL(/^https?:\/\//i.test(raw) ? raw : `https://${raw}`);
  } catch {
    return null;
  }
  if (url.protocol !== 'https:' || url.hostname.toLowerCase() !== 'meet.google.com' || url.username || url.password || url.port) return null;
  const code = url.pathname.replace(/^\/+|\/+$/g, '').toLowerCase();
  return MEET_CODE.test(code) ? `https://meet.google.com/${code}` : null;
}
