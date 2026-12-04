/* Give the opening to the work without withholding keyboard navigation. */
(() => {
  const root = document.documentElement;
  if (!root.classList.contains('v2-home-quiet')) return;
  function reveal() {
    // Keep the rail available for this visit once discovered. In particular,
    // a mobile dialog can transiently restore scrollY to zero on Back.
    root.classList.remove('v2-home-quiet');
    removeEventListener('keydown', keyboard);
    removeEventListener('scroll', update);
    removeEventListener('hashchange', update);
    removeEventListener('pageshow', update);
  }
  function keyboard(event) { if (event.key === 'Tab') reveal(); }
  function update() { if (scrollY >= 72 || location.hash) reveal(); }
  addEventListener('keydown', keyboard);
  addEventListener('scroll', update, {passive:true});
  addEventListener('hashchange', update);
  addEventListener('pageshow', update);
  update();
})();
