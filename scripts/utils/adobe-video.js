/**
 * Shared helpers for Adobe video (video.tv.adobe.com) links.
 * Dependency-free, so link decoration (ak.js) can use them without loading the block.
 */

export const ADOBE_TV_ORIGIN = 'https://video.tv.adobe.com';
export const ADOBE_TV_HOST = 'video.tv.adobe.com';
const ADOBE_URL_PATTERN = /https?:\/\/video\.tv\.adobe\.com\/v\/\d+[^\s&<>"]*/;

/**
 * Extracts the video ID from an Adobe video URL
 * e.g. https://video.tv.adobe.com/v/3495665/?pls=1 -> 3495665
 * @param {string} url - The Adobe video URL
 * @returns {string|null} The video ID
 */
export function getAdobeVideoId(url) {
  const match = url?.match(/video\.tv\.adobe\.com\/v\/(\d+)/);
  return match ? match[1] : null;
}

/**
 * Finds an Adobe video URL in a string, also inside wrapped/encoded links
 * (e.g. Outlook safelinks copied from an email).
 * @param {string} text - An href or text
 * @returns {string|null} The Adobe video URL, including its query params
 */
export function findAdobeVideoUrl(text) {
  if (!text) return null;
  let decoded = text;
  try {
    decoded = decodeURIComponent(text);
  } catch (e) {
    // keep the raw value
  }
  return decoded.match(ADOBE_URL_PATTERN)?.[0] || null;
}

/**
 * Finds the Adobe video a link points to, from its href or, for links wrapped
 * by email safelinks, from its text
 * @param {HTMLAnchorElement} a - The link
 * @returns {string|null} The Adobe video URL
 */
export function findAdobeVideoLinkUrl(a) {
  return findAdobeVideoUrl(a?.href) || findAdobeVideoUrl(a?.textContent);
}
