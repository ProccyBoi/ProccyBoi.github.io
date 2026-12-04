/* Shared board controls use each renderer's existing keyboard camera API.
 * Renderers still own CAD, draw scheduling and project-specific inspection. */
(() => {
  'use strict';
  const routes = [
    ['[data-hardware]', '.hardware-controls', '[data-hardware-canvas]', '[data-hardware-stage]', r => r.dataset.hardwareState === 'ready'],
    ['[data-pi-inspector]', '.pi-controls', '[data-pi-canvas]', '[data-pi-stage]', r => r.dataset.piState === 'ready'],
    ['[data-framework-inspector]', '.v2-assembly-controls', '[data-framework-stage]', '[data-framework-stage]'],
    ['[data-dual-usb-inspector]', '.v2-assembly-controls', '[data-dual-usb-stage]', '[data-dual-usb-stage]'],
    ['[data-coaster-inspector]', '.v2-assembly-controls', '[data-coaster-stage]', '[data-coaster-stage]'],
    ['[data-pcb-object]', '.v2-assembly-controls', '[data-pcb-object-canvas]', '.pcb-object-stage'],
    ['[data-kiku-story]', '.kiku-model-views', '[data-model-stage]', '[data-model-stage]', r => r.dataset.ready === 'true', 'kiku']
  ];
  const command = [['zoom-out','−','Zoom out','-'],['zoom-in','+','Zoom in','+'],['reset','Reset view','Reset view','Home']];
  for (const [selector, toolbarSelector, targetSelector, stageSelector, available, type] of routes) {
    document.querySelectorAll(selector).forEach(root => {
      const stage = root.querySelector(stageSelector), toolbar = root.querySelector(toolbarSelector);
      const target = root.querySelector(targetSelector);
      if (!toolbar || !target || !stage) return;
      const legacy = !available;
      const isReady = available || (r => r.dataset.explorerMounted === 'true' && !r.dataset.explorerUnavailable && r.dataset.explorerMotion !== 'unavailable');
      root.classList.add('v2-board-viewer');
      stage.classList.add('v2-board-stage');
      toolbar.classList.add('v2-board-toolbar');
      if (legacy && toolbar.nextElementSibling === stage) stage.after(toolbar);
      const panel = document.createElement('div');
      panel.className = 'v2-board-camera';
      panel.setAttribute('role','group');
      panel.setAttribute('aria-label','Camera controls');
      panel.hidden = true;
      for (const [name, title, label, key] of command) {
        const button = document.createElement('button');
        button.type = 'button';
        button.dataset.boardCommand = name;
        button.textContent = title;
        button.setAttribute('aria-label', label);
        button.addEventListener('click', () => {
          if (!isReady(root)) return;
          if (type === 'kiku' && name === 'reset') {
            toolbar.querySelector('[data-model-reset]')?.click();
          } else {
            // Legacy models expose reliable settled state via their own toggle.
            if (legacy && name === 'reset') toolbar.querySelector('[aria-pressed="true"]')?.click();
            target.dispatchEvent(new KeyboardEvent('keydown', {key, bubbles:true, cancelable:true}));
          }
        });
        panel.append(button);
      }
      if (type === 'kiku') toolbar.querySelector('[data-model-reset]')?.classList.add('v2-board-native-reset');
      toolbar.append(panel);
      const status = legacy ? document.createElement('p') : null;
      if (status) {
        const original = document.querySelector('.project-hero-media img');
        if (original) {
          const img = document.createElement('img');
          img.className = 'v2-board-poster';
          img.alt = original.alt;
          img.dataset.posterSrc = original.getAttribute('src');
          status.append(img);
        }
        const copy = document.createElement('span');
        copy.textContent = '3D unavailable. The project preview is still available.';
        status.append(copy);
        status.className = 'v2-board-offline';
        status.setAttribute('role','status');
        status.hidden = true;
        stage.append(status);
      }
      const sync = () => {
        const ready = isReady(root);
        if (panel.hidden === ready) panel.hidden = !ready;
        if (!legacy) return;
        const failed = root.dataset.explorerUnavailable === 'true' || root.dataset.explorerMotion === 'unavailable';
        root.classList.toggle('v2-board-unavailable', failed);
        if (status) {
          status.hidden = !failed;
          const img = status.querySelector('img');
          if (failed && img && !img.hasAttribute('src')) img.src = img.dataset.posterSrc;
        }
        if (failed) {
          target.setAttribute('tabindex','-1');
          target.querySelector?.('canvas')?.setAttribute('aria-hidden','true');
        }
      };
      new MutationObserver(sync).observe(root, {attributes:true,attributeFilter:['data-explorer-mounted','data-explorer-unavailable','data-explorer-motion','data-hardware-state','data-pi-state','data-ready']});
      sync();
    });
  }
})();
