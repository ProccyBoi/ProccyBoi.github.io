/* A silent capture of the real Reflow model, not a second WebGL scene. */
(() => {
  const preview = document.querySelector('.v2-build-reflow');
  const video = preview?.querySelector('video[data-preview-src]');
  if (!video || typeof matchMedia !== 'function') return;
  const motion = matchMedia('(prefers-reduced-motion: no-preference)');
  const hover = matchMedia('(hover: hover) and (pointer: fine)');
  const stop = () => { video.pause(); preview.classList.remove('is-previewing'); };
  const allowed = () => !document.hidden && motion.matches && navigator.connection?.saveData !== true;
  const play = () => {
    if (!allowed()) return;
    if (!video.hasAttribute('src')) video.src = video.dataset.previewSrc;
    video.play()?.catch(stop);
  };
  video.addEventListener('playing', () => { if (allowed() && !video.paused) preview.classList.add('is-previewing'); });
  preview.addEventListener('pointerenter', () => { if (hover.matches) play(); });
  preview.addEventListener('pointerleave', stop);
  preview.addEventListener('focus', () => { if (preview.matches(':focus-visible')) play(); });
  preview.addEventListener('blur', stop);
  motion.addEventListener?.('change', () => { if (!allowed()) stop(); });
  document.addEventListener('visibilitychange', () => { if (document.hidden) stop(); });
  if ('IntersectionObserver' in window) {
    const visibility = new IntersectionObserver(([entry]) => {
      if (!entry.isIntersecting) stop();
    });
    visibility.observe(preview);
  }
  addEventListener('pagehide', stop);
})();
