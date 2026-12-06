/* Independent enhancement for the v2 editorial pages. All content and category
   anchor links remain usable when JavaScript is unavailable. */
(() => {
  'use strict';
  const sectionLinks = [...document.querySelectorAll('[data-v2-section]')];
  const sections = sectionLinks.map(link => ({link, target: document.getElementById(new URL(link.href).hash.slice(1))})).filter(item => item.target);
  const progress = document.querySelector('[data-v2-progress]');
  if (sections.length) {
    let queued = false;
    const sync = () => {
      queued = false;
      const marker = (document.querySelector('.v2-header')?.offsetHeight || 0) + (document.querySelector('.v2-case-nav')?.offsetHeight || 0) + 48;
      let active = sections[0];
      sections.forEach(item => { if (item.target.getBoundingClientRect().top <= marker) active = item; });
      sections.forEach(item => item === active ? item.link.setAttribute('aria-current', 'location') : item.link.removeAttribute('aria-current'));
      if (progress) {
        const scrollable = document.documentElement.scrollHeight - innerHeight;
        progress.style.transform = `scaleX(${scrollable > 0 ? Math.min(1, Math.max(0, scrollY / scrollable)) : 1})`;
      }
    };
    const request = () => { if (!queued) { queued = true; requestAnimationFrame(sync); } };
    addEventListener('scroll', request, {passive: true});
    addEventListener('resize', request);
    addEventListener('load', sync, {once: true});
    sync();
  }

  const search = document.querySelector('[data-v2-search]');
  if (search) {
    const groups = [...document.querySelectorAll('[data-v2-project-group]')];
    const categories = [...document.querySelectorAll('[data-v2-category]')];
    const status = document.querySelector('[data-v2-search-status]');
    const clear = document.querySelector('[data-v2-clear-filters]');
    const controls = document.querySelector('.v2-collection-controls');
    const normalize = value => value.trim().toLocaleLowerCase().replace(/\s+/g, ' ');
    const searchable = new Map(groups.flatMap(group => [...group.querySelectorAll('[data-v2-project]')].map(card => [card, normalize([card.textContent, card.dataset.v2Keywords, card.closest('.v2-project-family')?.querySelector('[data-v2-project-subentry]')?.textContent].filter(Boolean).join(' '))])));
    const editorial = document.body.classList.contains('v2-collection-editorial');
    const validCategory = value => editorial && value === 'archive' ? 'hardware' : categories.some(link => link.dataset.v2Category === value) ? value : 'all';
    const params = new URLSearchParams(location.search);
    let category = validCategory(params.get('category'));
    search.value = params.get('q') || '';
    document.querySelector('[data-v2-search-wrap]').hidden = false;
    // A shared result should reopen at the catalogue, not at the aircraft intro.
    // Other versions also import this controller, but have a different collection.
    const anchoredResults = (location.pathname.startsWith('/v2/') || document.documentElement.dataset.portfolioEdition === 'current') && controls?.id === 'collection';
    const resultURL = (value, section) => {
      const url = new URL(location.href);
      value ? url.searchParams.set('q', value) : url.searchParams.delete('q');
      section === 'all' ? url.searchParams.delete('category') : url.searchParams.set('category', section);
      url.hash = anchoredResults ? controls.id : '';
      return url.pathname + url.search + url.hash;
    };
    const apply = (updateURL = false) => {
      const query = normalize(search.value);
      const terms = query ? query.split(' ') : [];
      let total = 0;
      let relatedTools = 0;
      groups.forEach(group => {
        let visible = 0;
        group.querySelectorAll('[data-v2-project]').forEach(card => {
          const matches = (category === 'all' || category === group.dataset.v2ProjectGroup) && terms.every(term => searchable.get(card).includes(term));
          card.hidden = !matches;
          if (matches) {
            visible++;
            // Demo shortcuts and teaching tools are separate from the project inventory.
            if (!card.closest('.v2-related-tool')) total++;
            else relatedTools++;
          }
        });
        group.hidden = !visible;
      });
      categories.forEach(link => link.dataset.v2Category === category ? link.setAttribute('aria-current', 'true') : link.removeAttribute('aria-current'));
      status.hidden = !query && category === 'all';
      if (clear) clear.hidden = status.hidden;
      document.querySelectorAll('.v2-project-family').forEach(family => {
        family.hidden = Boolean(family.querySelector('[data-v2-project]')?.hidden);
      });
      const resultParts = [];
      if (total) resultParts.push(`${total} ${total === 1 ? 'project' : 'projects'}`);
      if (relatedTools) resultParts.push(`${relatedTools} ${editorial ? (relatedTools === 1 ? 'interactive demo' : 'interactive demos') : (relatedTools === 1 ? 'demo or tool' : 'demos and tools')}`);
      const resultSummary = total && relatedTools ? `${total + relatedTools} results: ${resultParts.join('; ')}` : resultParts.join('');
      status.textContent = resultParts.length ? `${resultSummary}${query ? ` matching “${search.value.trim()}”` : ''}.` : editorial ? 'No results match. Reset the filters or try another term.' : 'No results match these filters. Clear filters to see all projects, demos and tools, or try another term.';
      if (anchoredResults) categories.forEach(link => {
        link.href = resultURL(search.value.trim(), link.dataset.v2Category);
      });
      if (updateURL) history.replaceState(history.state, '', resultURL(search.value.trim(), category));
    };
    categories.forEach(link => link.addEventListener('click', event => {
      if (anchoredResults && (event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey)) return;
      event.preventDefault();
      category = link.dataset.v2Category;
      apply(true);
      const headerHeight = document.querySelector('.v2-waybar')?.offsetHeight || document.querySelector('.v2-header')?.offsetHeight || 0;
      if (controls.getBoundingClientRect().top < headerHeight) scrollTo({top: controls.offsetTop - headerHeight, behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth'});
    }));
    search.addEventListener('input', () => apply(true));
    search.addEventListener('keydown', event => { if (event.key === 'Escape') { search.value = ''; apply(true); } });
    clear?.addEventListener('click', () => {
      category = 'all';
      search.value = '';
      apply(true);
      search.focus({preventScroll: true});
    });
    addEventListener('popstate', () => {
      const current = new URLSearchParams(location.search);
      category = validCategory(current.get('category'));
      search.value = current.get('q') || '';
      apply();
    });
    // Normalize older parameter-only links before the deferred aircraft
    // controller decides which section to restore. Explicit story hashes win.
    apply(anchoredResults && !location.hash && (search.value.trim() !== '' || category !== 'all'));
  }
  // Shared viewers also supply copy when a board or component changes. Keep
  // their facts and controls while giving the v2 pages the same direct wording.
  const displayNodes = [...document.querySelectorAll('[data-board-heading], [data-board-copy], [data-pcb-name], [data-pcb-copy], [data-object-copy], [data-mode-title], [data-mode-copy]')];
  if (displayNodes.length) {
    const clean = value => value
      .replace('The finished object.', 'Assembly')
      .replace('Two layers carry the map.', 'Copper layers')
      .replace('Position becomes address.', 'LED data order')
      .replace('Start with the board as it was designed to be seen. Select a marked component to find out what it contributes.', 'Select a marked component to see its role in the circuit.')
      .replace('The bright front layer and burnished back layer are direct fabrication exports. Pads, vias, pours and every routed segment retain their actual board geometry.', 'Switch between front and back copper to inspect the routed signal paths, pads, vias and ground pours.')
      .replace('TramTrace production board', 'TramTrace')
      .replace('Rev 1 · exact KiCad outline and 144 physical placements. G*** TfNSW logo remains part of the source-derived board artwork.', 'Rev 1 · 207.81 × 94.55 mm · 144 physical components.')
      .replace('Metroboard V3 · 300 × 305.7 × 1.6 mm black PCB. All 291 WS2812B-2020 pixels and 31 physical controller/support packages use their exact KiCad centres and rotations; the 323rd source footprint is board-art logo geometry.', 'Metroboard V3 · 300 × 305.7 × 1.6 mm PCB, with 291 RGB pixels and 31 controller and support parts.')
      .replace(/ · exact KiCad (?:footprint centre and rotation|3D model)\.?/g, '')
      .replace(/ at its exact KiCad footprint centre and rotation\./g, '.');
    const syncCopy = () => displayNodes.forEach(node => {
      const value = clean(node.textContent);
      if (node.textContent !== value) node.textContent = value;
    });
    syncCopy();
    const observer = new MutationObserver(syncCopy);
    displayNodes.forEach(node => observer.observe(node, {childList: true, characterData: true, subtree: true}));
  }
})();
