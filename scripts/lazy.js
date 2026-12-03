import { findAdobeVideoUrl } from './utils/adobe-video.js';

(function loadLazy() {
  import('./utils/fonts.js').then(({ default: loadFonts }) => loadFonts());
  import('./utils/lazyhash.js');
  import('./utils/footer.js').then(({ default: footer }) => footer());
  import('../tools/sidekick/sidekick.js');

  const buildVideoParams = (searchParams) => {
    const params = new URLSearchParams(searchParams);
    params.delete('v');
    const videoParams = {};
    params.forEach((value, key) => {
      const num = Number(value);
      videoParams[key] = Number.isNaN(num) ? value : num;
    });
    return videoParams;
  };

  const openAdobeVideo = (videoUrl, title = '') => {
    Promise.all([
      import('../blocks/adobe-video/adobe-video.js'),
      import('./ak.js'),
    ]).then(([{ openAdobeVideoModal }, { loadStyle }]) => {
      loadStyle('/blocks/adobe-video/adobe-video.css').then(() => openAdobeVideoModal(videoUrl, title));
    });
  };

  // ?v=<number> is an Adobe TV video ID, any other value is a Vidyard UUID
  const openVideoFromParam = (videoId, fullSearchParams) => {
    if (/^\d+$/.test(videoId)) {
      openAdobeVideo(`https://video.tv.adobe.com/v/${videoId}/`);
      return;
    }
    const videoParams = buildVideoParams(fullSearchParams);
    Promise.all([
      import('../blocks/video/video.js'),
      import('./ak.js'),
    ]).then(([{ openVideoModal }, { loadStyle }]) => {
      loadStyle('/blocks/video/video.css').then(() => openVideoModal(videoId, '', videoParams));
    });
  };

  const pageSearchParams = new URLSearchParams(window.location.search);
  const pageVideoId = pageSearchParams.get('v');
  if (pageVideoId) openVideoFromParam(pageVideoId, pageSearchParams);

  document.addEventListener('click', (e) => {
    // let ctrl/cmd/shift/middle clicks open the link as usual
    if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey) return;
    const a = e.target.closest('a[href]');
    if (!a) return;

    // links straight to an Adobe TV video (possibly wrapped by email safelinks)
    const adobeVideoUrl = findAdobeVideoUrl(a);
    if (adobeVideoUrl) {
      e.preventDefault();
      openAdobeVideo(adobeVideoUrl, a.textContent.trim());
      return;
    }

    if (!a.href.includes('v=')) return;
    const url = new URL(a.href, window.location.origin);
    if (url.origin !== window.location.origin || url.pathname !== window.location.pathname) return;
    const v = url.searchParams.get('v');
    if (!v) return;
    e.preventDefault();
    window.history.pushState({}, '', a.href);
    openVideoFromParam(v, url.searchParams);
  });

  const searchCSS = document.createElement('link');
  searchCSS.rel = 'stylesheet';
  searchCSS.href = '/blocks/search-results/search-results.css';
  document.head.appendChild(searchCSS);

  window.setTimeout(() => {
    import('./martech.js').then(({ martechDelayed, isMartechInitialized }) => {
      if (isMartechInitialized()) martechDelayed();
    });
  }, 3000);
}());
