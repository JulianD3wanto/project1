/* ── Site Selector ──────────────────────────────────────── */
/* Shared catalog + dropdown logic for multi-page sidebar.  */
/* Persists selected site id in localStorage and dispatches   */
/* a custom "minesight:sitechange" event on every change.     */

(function () {
  'use strict';

  var STORAGE_KEY = 'minesight-selected-site';

  var SITES = [
    { id: 'kalsel', name: 'Kalimantan Selatan', center: [-3.111, 115.496], production: 8420, availability: 91.6, safety: 127, environment: 96, cameras: 8, units: 48, active: 41, idle: 4, maintenance: 3 },
    { id: 'kaltim', name: 'Kalimantan Timur', center: [0.52, 116.43], production: 9760, availability: 94.2, safety: 218, environment: 93, cameras: 10, units: 56, active: 51, idle: 3, maintenance: 2 },
    { id: 'papua', name: 'Papua', center: [-4.25, 136.88], production: 6810, availability: 87.8, safety: 96, environment: 89, cameras: 7, units: 42, active: 36, idle: 3, maintenance: 3 },
    { id: 'kalbar', name: 'Kalimantan Barat', center: [-0.25, 111.48], production: 7340, availability: 89.5, safety: 154, environment: 91, cameras: 6, units: 44, active: 39, idle: 3, maintenance: 2 },
    { id: 'sumsel', name: 'Sumatera Selatan', center: [-3.32, 104.72], production: 8890, availability: 92.4, safety: 183, environment: 95, cameras: 9, units: 50, active: 46, idle: 2, maintenance: 2 }
  ];

  var DEFAULT_ID = 'kalsel';

  function getStoredId() {
    try { return localStorage.getItem(STORAGE_KEY) || DEFAULT_ID; }
    catch (_e) { return DEFAULT_ID; }
  }

  function storeId(id) {
    try { localStorage.setItem(STORAGE_KEY, id); } catch (_e) { /* storage unavailable */ }
  }

  function findSite(id) {
    for (var i = 0; i < SITES.length; i++) {
      if (SITES[i].id === id) return SITES[i];
    }
    return null;
  }

  function getSelectedSite() {
    var stored = findSite(getStoredId());
    return stored || findSite(DEFAULT_ID) || SITES[0];
  }

  /* ── Render & interact ──────────────────────────────────── */

  function initSelector(root) {
    if (!root || root.dataset.initialized === '1') return;
    root.dataset.initialized = '1';

    var trigger  = root.querySelector('.site-selector-trigger');
    var label    = root.querySelector('.site-selector-name');
    var list     = root.querySelector('.site-selector-list');
    if (!trigger || !label || !list) return;

    var selected = getSelectedSite();

    /* Render options */
    list.innerHTML = SITES.map(function (s) {
      return '<div class="site-selector-option' + (s.id === selected.id ? ' selected' : '') +
             '" role="option" tabindex="-1" data-site-id="' + s.id + '"' +
             ' aria-selected="' + (s.id === selected.id ? 'true' : 'false') + '">' +
             '<span class="site-selector-option-name">' + s.name + '</span>' +
             (s.id === selected.id ? '<span class="site-selector-check">✓</span>' : '') +
             '</div>';
    }).join('');

    /* Update trigger label */
    label.textContent = selected.name;

    /* Open / close */
    function open() {
      root.classList.add('open');
      trigger.setAttribute('aria-expanded', '1');
      var currentOption = list.querySelector('.selected');
      if (currentOption) currentOption.focus();
      else list.firstElementChild && list.firstElementChild.focus();
    }
    function close() {
      root.classList.remove('open');
      trigger.setAttribute('aria-expanded', '0');
    }
    function toggle() {
      root.classList.contains('open') ? close() : open();
    }

    trigger.addEventListener('click', function (e) {
      e.stopPropagation();
      toggle();
    });

    /* Select an option */
    function selectOption(optionEl) {
      if (!optionEl) return;
      var id = optionEl.dataset.siteId;
      if (id === selected.id) { close(); return; }

      selected = findSite(id) || SITES[0];
      storeId(selected.id);
      label.textContent = selected.name;

      /* Re-render selected state */
      var opts = list.querySelectorAll('.site-selector-option');
      for (var i = 0; i < opts.length; i++) {
        var isMatch = opts[i].dataset.siteId === selected.id;
        opts[i].classList.toggle('selected', isMatch);
        opts[i].setAttribute('aria-selected', isMatch ? 'true' : 'false');
        /* Update check mark */
        var existingCheck = opts[i].querySelector('.site-selector-check');
        if (isMatch && !existingCheck) {
          opts[i].insertAdjacentHTML('beforeend', '<span class="site-selector-check">✓</span>');
        } else if (!isMatch && existingCheck) {
          existingCheck.remove();
        }
      }

      close();

      /* Dispatch custom event */
      var event;
      try {
        event = new CustomEvent('minesight:sitechange', { bubbles: true, detail: { site: selected } });
      } catch (_e) {
        event = document.createEvent('CustomEvent');
        event.initCustomEvent('minesight:sitechange', true, false, { site: selected });
      }
      document.dispatchEvent(event);
    }

    /* Click on option */
    list.addEventListener('click', function (e) {
      var optionEl = e.target.closest('.site-selector-option');
      if (optionEl) selectOption(optionEl);
    });

    /* Keyboard on trigger */
    trigger.addEventListener('keydown', function (e) {
      if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); toggle(); }
      if (e.key === 'ArrowDown') { e.preventDefault(); open(); }
    });

    /* Keyboard within list */
    list.addEventListener('keydown', function (e) {
      var opts = list.querySelectorAll('.site-selector-option');
      var focusIndex = -1;
      for (var i = 0; i < opts.length; i++) { if (opts[i] === document.activeElement) { focusIndex = i; break; } }

      if (e.key === 'Escape') { e.preventDefault(); close(); trigger.focus(); }
      else if (e.key === 'ArrowDown') { e.preventDefault(); if (focusIndex < opts.length - 1) opts[focusIndex + 1].focus(); }
      else if (e.key === 'ArrowUp') { e.preventDefault(); if (focusIndex > 0) opts[focusIndex - 1].focus(); else { close(); trigger.focus(); } }
      else if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); if (focusIndex >= 0) selectOption(opts[focusIndex]); }
      else if (e.key === 'Home') { e.preventDefault(); opts.length && opts[0].focus(); }
      else if (e.key === 'End') { e.preventDefault(); opts.length && opts[opts.length - 1].focus(); }
    });
  }

  /* ── Click-outside dismissal ────────────────────────────── */
  document.addEventListener('click', function (e) {
    var openSelectors = document.querySelectorAll('[data-site-selector].open');
    for (var i = 0; i < openSelectors.length; i++) {
      if (!openSelectors[i].contains(e.target)) {
        openSelectors[i].classList.remove('open');
        var trig = openSelectors[i].querySelector('.site-selector-trigger');
        if (trig) trig.setAttribute('aria-expanded', '0');
      }
    }
  });

  document.addEventListener('keydown', function (e) {
    if (e.key !== 'Escape') return;
    var openSelectors = document.querySelectorAll('[data-site-selector].open');
    for (var i = 0; i < openSelectors.length; i++) {
      openSelectors[i].classList.remove('open');
      var trig = openSelectors[i].querySelector('.site-selector-trigger');
      if (trig) { trig.setAttribute('aria-expanded', '0'); trig.focus(); }
    }
  });

  /* ── Auto-init on DOM ready ─────────────────────────────── */
  function initAll() {
    var elements = document.querySelectorAll('[data-site-selector]');
    for (var i = 0; i < elements.length; i++) initSelector(elements[i]);
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', initAll);
  } else {
    initAll();
  }

  /* ── Public API (for manual use by page scripts) ────────── */
  window.MineSightSites = {
    SITES: SITES,
    getSelected: getSelectedSite,
    find: findSite
  };
})();
