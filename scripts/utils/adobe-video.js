/**
 * Shared helpers for Adobe TV (Media Publishing Cloud) video links.
 * Kept dependency-free so they can be used synchronously from link handlers.
 */

export const ADOBE_TV_ORIGIN = 'https://video.tv.adobe.com';
export const ADOBE_TV_HOST = 'video.tv.adobe.com';

const ADOBE_TV_URL_RE = /https?:\/\/video\.tv\.adobe\.com\/v\/\d+[^\s&<"]*/;

/**
 * Extracts the video ID from an Adobe TV URL
 * e.g. https://video.tv.adobe.com/v/3495665/?pls=1 -> 3495665
 * @param {string} url - The Adobe TV URL
 * @returns {string|null} The video ID
 */
export function getAdobeVideoId(url) {
  const match = url?.match(/video\.tv\.adobe\.com\/v\/(\d+)/);
  return match ? match[1] : null;
}

/**
 * Finds the Adobe TV video URL a link points to.
 * Links pasted from email may be wrapped (e.g. Outlook safelinks), so the
 * decoded href and the link text are both checked for the real video URL.
 * @param {HTMLAnchorElement} a - The link
 * @returns {string|null} The Adobe TV URL
 */
export function findAdobeVideoUrl(a) {
  if (!a) return null;
  let decoded = a.href || '';
  try {
    decoded = decodeURIComponent(decoded);
  } catch (e) {
    // keep the raw href
  }
  return [decoded, a.textContent || '']
    .map((candidate) => candidate.match(ADOBE_TV_URL_RE)?.[0])
    .find(Boolean) || null;
}
