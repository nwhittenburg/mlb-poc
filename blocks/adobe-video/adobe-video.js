import { trackVideoComplete, trackVideoStart } from '../../scripts/analytics.js';
import {
  ADOBE_TV_HOST,
  ADOBE_TV_ORIGIN,
  findAdobeVideoUrl,
  getAdobeVideoId,
} from '../../scripts/utils/adobe-video.js';

export { getAdobeVideoId };

const thumbnailCache = new Map();

/**
 * Gets the thumbnail image URL of an Adobe TV video from the oEmbed endpoint.
 * Results are cached for the page visit.
 * The endpoint only answers on domains approved for the video account.
 * @param {string} url - The Adobe TV URL
 * @returns {Promise<string|null>} The thumbnail URL, or null if unavailable
 */
export function getAdobeVideoThumbnail(url) {
  const id = getAdobeVideoId(url);
  if (!id) return Promise.resolve(null);
  if (!thumbnailCache.has(id)) {
    const videoUrl = encodeURIComponent(`${ADOBE_TV_ORIGIN}/v/${id}/`);
    const request = fetch(`${ADOBE_TV_ORIGIN}/oembed?url=${videoUrl}&format=json`)
      .then((resp) => (resp.ok ? resp.json() : null))
      .then((data) => data?.thumbnail_url || null)
      .catch(() => null);
    thumbnailCache.set(id, request);
  }
  return thumbnailCache.get(id);
}

/**
 * Creates a lazily loaded thumbnail image
 * @param {string} src - The image URL
 * @param {string} alt - The alt text
 * @returns {HTMLImageElement}
 */
export function createThumbnailImage(src, alt) {
  const img = document.createElement('img');
  img.src = src;
  img.alt = alt;
  img.loading = 'lazy';
  img.decoding = 'async';
  return img;
}

/**
 * Builds the embeddable player URL, keeping any authored query params (e.g. pls=1)
 * @param {string} url - The authored Adobe TV URL
 * @param {boolean} autoplay - Whether the player should start automatically
 * @returns {string|null} The embed URL
 */
export function getEmbedUrl(url, autoplay = false) {
  const id = getAdobeVideoId(url);
  if (!id) return null;
  let params;
  try {
    params = new URL(url).searchParams;
  } catch (e) {
    params = new URLSearchParams();
  }
  if (autoplay) params.set('autoplay', 'true');
  const query = params.toString();
  return `${ADOBE_TV_ORIGIN}/v/${id}/${query ? `?${query}` : ''}`;
}

/**
 * Creates the Adobe TV player iframe
 * @param {string} src - The embed URL
 * @param {string} title - The video title
 * @returns {HTMLIFrameElement}
 */
function createPlayerIframe(src, title) {
  const iframe = document.createElement('iframe');
  iframe.src = src;
  iframe.title = title || 'Adobe video player';
  iframe.loading = 'lazy';
  iframe.setAttribute('allow', 'autoplay; fullscreen; encrypted-media; picture-in-picture');
  iframe.setAttribute('allowfullscreen', '');
  iframe.setAttribute('scrolling', 'no');
  return iframe;
}

/**
 * Tracks video start/complete for a player iframe.
 * The Adobe TV player reports its state to the parent window via postMessage.
 * @param {HTMLIFrameElement} iframe - The player iframe
 * @param {string} videoName - The video name used for analytics
 * @returns {Function} Cleanup function that removes the listener
 */
function trackPlayer(iframe, videoName) {
  let started = false;
  let completed = false;

  const onMessage = (event) => {
    if (event.origin !== ADOBE_TV_ORIGIN || event.source !== iframe.contentWindow) return;
    let { data } = event;
    if (typeof data === 'string') {
      try {
        data = JSON.parse(data);
      } catch (e) {
        return;
      }
    }
    const state = data?.state;
    if (state === 'play' && !started) {
      started = true;
      trackVideoStart({ videoName });
    } else if ((state === 'ended' || state === 'complete') && !completed) {
      completed = true;
      trackVideoComplete({ videoName });
    }
  };

  window.addEventListener('message', onMessage);
  return () => window.removeEventListener('message', onMessage);
}

/**
 * Opens a video modal with the Adobe TV player
 * @param {string} videoUrl - The Adobe TV video URL
 * @param {string} title - The video title
 */
export function openAdobeVideoModal(videoUrl, title) {
  const src = getEmbedUrl(videoUrl, true);
  if (!src) return;
  const videoName = title || 'Video';

  const modal = document.createElement('div');
  modal.className = 'adobe-video-modal';
  modal.setAttribute('role', 'dialog');
  modal.setAttribute('aria-modal', 'true');
  modal.setAttribute('aria-label', title || 'Video');

  const modalContent = document.createElement('div');
  modalContent.className = 'adobe-video-modal-content';

  const closeButton = document.createElement('button');
  closeButton.className = 'adobe-video-modal-close';
  closeButton.setAttribute('type', 'button');
  closeButton.setAttribute('aria-label', 'Close video');
  closeButton.innerHTML = '&times;';

  const videoContainer = document.createElement('div');
  videoContainer.className = 'adobe-video-modal-player';

  const iframe = createPlayerIframe(src, title);
  iframe.loading = 'eager';
  videoContainer.appendChild(iframe);
  const stopTracking = trackPlayer(iframe, videoName);

  modalContent.appendChild(closeButton);
  modalContent.appendChild(videoContainer);
  modal.appendChild(modalContent);

  const { scrollY } = window;
  const scrollbarWidth = window.innerWidth - document.documentElement.clientWidth;
  Object.assign(document.body.style, {
    position: 'fixed',
    top: `-${scrollY}px`,
    right: '0',
    left: '0',
    paddingRight: `${scrollbarWidth}px`,
    overflow: 'hidden',
  });

  let closeModal;
  const handleEscape = (e) => {
    if (e.key === 'Escape') closeModal();
  };
  closeModal = () => {
    modal.classList.add('closing');
    document.removeEventListener('keydown', handleEscape);
    stopTracking();
    // remove the iframe right away so playback stops
    iframe.remove();
    setTimeout(() => {
      modal.remove();
      ['position', 'top', 'right', 'left', 'paddingRight', 'overflow'].forEach(
        (prop) => { document.body.style[prop] = ''; },
      );
      window.scrollTo(0, scrollY);
    }, 300);
  };

  closeButton.addEventListener('click', (e) => {
    e.stopPropagation();
    closeModal();
  });

  modal.addEventListener('click', (e) => {
    if (e.target === modal) closeModal();
  });

  document.addEventListener('keydown', handleEscape);
  document.body.appendChild(modal);
  requestAnimationFrame(() => {
    modal.classList.add('show');
    closeButton.focus();
  });
}

/**
 * Creates the poster button (image + play icon).
 * Uses the authored image if there is one, otherwise the video's own thumbnail.
 * @param {string} videoUrl - The Adobe TV video URL
 * @param {Element} posterImage - Optional authored picture element
 * @param {string} videoTitle - The video title
 * @returns {HTMLButtonElement}
 */
function createPosterButton(videoUrl, posterImage, videoTitle) {
  const btn = document.createElement('button');
  btn.className = 'video-container';
  btn.type = 'button';
  btn.setAttribute('aria-label', `Play video: ${videoTitle || 'Video'}`);
  const alt = videoTitle || 'Video player';

  const posterUrl = posterImage?.querySelector('img')?.src;
  if (posterUrl) {
    btn.appendChild(createThumbnailImage(posterUrl, alt));
  } else {
    // keep the dark placeholder until (or unless) the thumbnail is found
    btn.classList.add('no-poster');
    getAdobeVideoThumbnail(videoUrl).then((thumbnailUrl) => {
      if (!thumbnailUrl) return;
      btn.prepend(createThumbnailImage(thumbnailUrl, alt));
      btn.classList.remove('no-poster');
    });
  }

  const playIcon = document.createElement('div');
  playIcon.className = 'video-play-icon';
  btn.appendChild(playIcon);

  return btn;
}

/**
 * Appends the title heading to a video item
 */
function appendTitle(videoItem, videoTitle) {
  if (!videoTitle) return;
  const titleElement = document.createElement('h3');
  titleElement.className = 'video-title';
  titleElement.textContent = videoTitle;
  videoItem.appendChild(titleElement);
}

/**
 * Creates a video item that plays in a modal on click
 * @param {string} videoUrl - The video URL
 * @param {Element} posterImage - Optional poster image element
 * @param {string} videoTitle - Optional video title text
 * @returns {Element} The video item element
 */
function createModalVideoItem(videoUrl, posterImage, videoTitle) {
  if (!getAdobeVideoId(videoUrl)) return null;

  const videoItem = document.createElement('div');
  videoItem.className = 'video-item';

  const btn = createPosterButton(videoUrl, posterImage, videoTitle);
  btn.addEventListener('click', () => openAdobeVideoModal(videoUrl, videoTitle));
  videoItem.appendChild(btn);

  appendTitle(videoItem, videoTitle);
  return videoItem;
}

/**
 * Creates a single inline video item.
 * With a poster: shows the poster with a play button, swaps in the player on click.
 * Without a poster: the player is embedded when the block scrolls into view.
 * @param {string} videoUrl - The video URL
 * @param {Element} posterImage - Optional poster image element
 * @param {string} videoTitle - Optional video title text
 * @returns {Element} The video item element
 */
function createInlineVideoItem(videoUrl, posterImage, videoTitle) {
  if (!getAdobeVideoId(videoUrl)) return null;
  const videoName = videoTitle || 'Video';

  const videoItem = document.createElement('div');
  videoItem.className = 'video-item';

  const embedPlayer = (container, autoplay) => {
    const iframe = createPlayerIframe(getEmbedUrl(videoUrl, autoplay), videoTitle);
    trackPlayer(iframe, videoName);
    container.replaceChildren(iframe);
    container.classList.add('has-player');
  };

  if (posterImage?.querySelector('img')) {
    const btn = createPosterButton(videoUrl, posterImage, videoTitle);
    btn.addEventListener('click', () => {
      const container = document.createElement('div');
      container.className = 'video-container';
      btn.replaceWith(container);
      embedPlayer(container, true);
    }, { once: true });
    videoItem.appendChild(btn);
  } else {
    const container = document.createElement('div');
    container.className = 'video-container';
    videoItem.appendChild(container);

    const observer = new IntersectionObserver((entries) => {
      entries.forEach((entry) => {
        if (entry.isIntersecting) {
          observer.disconnect();
          embedPlayer(container, false);
        }
      });
    }, { rootMargin: '100px' });
    observer.observe(container);
  }

  appendTitle(videoItem, videoTitle);
  return videoItem;
}

/**
 * Parses video data from a row
 * Returns { videoUrl, posterImage, title }
 */
function parseVideoRow(row) {
  // links pasted from email may be wrapped (e.g. Outlook safelinks)
  let videoUrl = [...row.querySelectorAll('a')]
    .map((a) => findAdobeVideoUrl(a))
    .find(Boolean);
  if (!videoUrl) {
    const [url] = row.textContent.match(/https?:\/\/video\.tv\.adobe\.com\/v\/\d+[^\s<]*/) || [];
    if (url) videoUrl = url;
  }
  const picture = row.querySelector('picture');

  // Use the first text that isn't the URL as the title
  const textBlocks = [...row.querySelectorAll('p, h1, h2, h3, h4, h5, h6')]
    .map((el) => el.textContent.trim());
  const allText = textBlocks.length
    ? textBlocks
    : row.textContent.split('\n').map((t) => t.trim());
  const title = allText.find((text) => text && !text.includes(ADOBE_TV_HOST)) || '';

  return {
    videoUrl,
    posterImage: picture,
    title,
  };
}

/**
 * Decorates the adobe-video block
 * @param {Element} block The block element
 */
export default async function decorate(block) {
  const rows = Array.from(block.querySelectorAll(':scope > div'));
  if (rows.length === 0) return;

  const videoGrid = document.createElement('div');
  videoGrid.className = 'video-grid';

  const videoData = rows
    .map((row) => parseVideoRow(row))
    .filter(({ videoUrl }) => getAdobeVideoId(videoUrl));

  const isMulti = videoData.length >= 2 || block.classList.contains('contained');
  videoGrid.classList.add(isMulti ? 'video-grid-multi' : 'video-grid-single');

  const createItem = isMulti ? createModalVideoItem : createInlineVideoItem;
  videoData.forEach(({ videoUrl, posterImage, title }) => {
    const videoItem = createItem(videoUrl, posterImage, title);
    if (videoItem) videoGrid.appendChild(videoItem);
  });

  block.replaceChildren(videoGrid);
}
