/**
 * Shared consent gate for redriverbbq.com.
 * Non-essential scripts (GA4, Metricool) are injected only after Accept.
 */
(function () {
  'use strict';

  if (window.rrConsent) return;

  var STORAGE_KEY = 'rr_consent_v1';
  var COOKIE_NAME = 'rr_consent';
  var MAX_AGE_SEC = 180 * 24 * 60 * 60;
  var MAX_AGE_MS = MAX_AGE_SEC * 1000;
  var GA_ID = 'G-FFGNW7YPL7';
  var GA_SRC = 'https://www.googletagmanager.com/gtag/js?id=' + GA_ID;
  var METRICOOL_SRC = 'https://tracker.metricool.com/resources/be.js';

  var lastTrigger = null;

  function gpcOn() {
    return navigator.globalPrivacyControl === true;
  }

  function readCookie() {
    var parts = document.cookie ? document.cookie.split(';') : [];
    for (var i = 0; i < parts.length; i++) {
      var piece = parts[i].replace(/^\s+/, '');
      if (piece.indexOf(COOKIE_NAME + '=') !== 0) continue;
      var value = decodeURIComponent(piece.slice(COOKIE_NAME.length + 1));
      var bits = value.split('.');
      if (bits[0] !== 'accepted' && bits[0] !== 'declined') return null;
      var ts = parseInt(bits[1], 10);
      if (!ts) ts = 0;
      return { choice: bits[0], ts: ts };
    }
    return null;
  }

  function readStored() {
    var choice = null;
    var ts = 0;
    try {
      var raw = localStorage.getItem(STORAGE_KEY);
      if (raw) {
        var parsed = JSON.parse(raw);
        if (parsed && (parsed.choice === 'accepted' || parsed.choice === 'declined')) {
          choice = parsed.choice;
          ts = parsed.ts || 0;
        }
      }
    } catch (error) {}
    var fromCookie = readCookie();
    if (fromCookie && fromCookie.ts >= ts) {
      choice = fromCookie.choice;
      ts = fromCookie.ts;
    }
    if (!choice) return null;
    if (!ts || Date.now() - ts > MAX_AGE_MS) {
      clearStored();
      return null;
    }
    return { choice: choice, ts: ts };
  }

  function writeStored(choice) {
    var record = { choice: choice, ts: Date.now() };
    try { localStorage.setItem(STORAGE_KEY, JSON.stringify(record)); } catch (error) {}
    var secure = location.protocol === 'https:' ? '; Secure' : '';
    document.cookie = COOKIE_NAME + '=' + encodeURIComponent(choice + '.' + record.ts) +
      '; Path=/; Max-Age=' + MAX_AGE_SEC + '; SameSite=Lax' + secure;
  }

  function clearStored() {
    try { localStorage.removeItem(STORAGE_KEY); } catch (error) {}
    document.cookie = COOKIE_NAME + '=; Path=/; Max-Age=0; SameSite=Lax';
  }

  function expireCookie(name) {
    var host = location.hostname;
    var domains = ['', host, '.' + host];
    if (host.indexOf('www.') === 0) {
      domains.push(host.slice(4), '.' + host.slice(4));
    }
    var parts = host.split('.');
    if (parts.length > 2) domains.push('.' + parts.slice(-2).join('.'));
    domains.forEach(function (domain) {
      document.cookie = name + '=; Path=/; Max-Age=0; SameSite=Lax' + (domain ? '; Domain=' + domain : '');
    });
  }

  function clearNonEssentialCookies() {
    var prefixes = ['_ga', '_gid', '_gat', '_gcl', '_dc_gtm', 'amp_', 'be_', '_metricool'];
    var names = [];
    (document.cookie || '').split(';').forEach(function (part) {
      var name = part.split('=')[0].replace(/^\s+|\s+$/g, '');
      if (!name || name === COOKIE_NAME) return;
      var lower = name.toLowerCase();
      for (var i = 0; i < prefixes.length; i++) {
        if (lower.indexOf(prefixes[i]) === 0) {
          names.push(name);
          break;
        }
      }
    });
    names.push('_ga', '_gid', '_gat', '_ga_' + GA_ID.replace(/-/g, ''));
    names.forEach(expireCookie);
  }

  function granted() {
    if (gpcOn()) return false;
    var stored = readStored();
    return !!(stored && stored.choice === 'accepted');
  }

  function removeTrackerScripts() {
    window.__rrGaLoaded = false;
    window.__rrMetricoolLoaded = false;
    var nodes = document.querySelectorAll('script[src]');
    nodes.forEach(function (node) {
      var src = node.getAttribute('src') || '';
      if (src.indexOf('googletagmanager.com/gtag/js') !== -1 || src.indexOf('tracker.metricool.com') !== -1) {
        if (node.parentNode) node.parentNode.removeChild(node);
      }
    });
  }

  function loadGa() {
    if (!granted()) return;
    window['ga-disable-' + GA_ID] = false;
    if (window.__rrGaLoaded) return;
    window.__rrGaLoaded = true;
    window.dataLayer = window.dataLayer || [];
    window.gtag = function () { window.dataLayer.push(arguments); };
    window.gtag('js', new Date());
    window.gtag('config', GA_ID);
    var script = document.createElement('script');
    script.async = true;
    script.src = GA_SRC;
    document.head.appendChild(script);
  }

  function loadMetricool() {
    if (!granted()) return;
    var host = location.hostname;
    if (host !== 'redriverbbq.com' && host !== 'www.redriverbbq.com') return;
    if (window.__rrMetricoolLoaded) return;
    var path = location.pathname.toLowerCase().replace(/\/+$/, '');
    var hash = '';
    if (path === '/katy' || path.indexOf('/katy/') === 0) hash = 'e81ee56b98ed91f5706de8dfe7c12e9e';
    if (path === '/league-city' || path.indexOf('/league-city/') === 0) hash = 'd0caed994a84d2078905b234b80096c8';
    if (!hash) return;
    window.__rrMetricoolLoaded = true;
    var script = document.createElement('script');
    script.async = true;
    script.src = METRICOOL_SRC;
    script.onload = function () {
      if (!granted()) return;
      if (window.beTracker && typeof window.beTracker.t === 'function') {
        window.beTracker.t({ hash: hash });
      }
    };
    document.head.appendChild(script);
  }


  /* ---- Meta Pixel 1525562062565758 (staged 2026-12-20, not live) ----
     Loads only when the visitor explicitly chose Accept AND Global Privacy Control is off.
     fbq('consent','revoke') is queued before init; 'grant' only after the Accept check. */
  var META_PIXEL_ID = '1525562062565758';
  var metaBound = false;
  var metaPageViewSent = false;

  function metaAllowed() {
    if (navigator.globalPrivacyControl === true) return false;
    return granted();
  }

  function metaStub(onReady) {
    if (window.fbq && window.fbq.callMethod) { onReady(); return; }
    if (!window.fbq) {
      var n = window.fbq = function () {
        n.callMethod ? n.callMethod.apply(n, arguments) : n.queue.push(arguments);
      };
      if (!window._fbq) window._fbq = n;
      n.push = n; n.loaded = true; n.version = '2.0'; n.queue = [];
    }
    var existing = document.querySelector('script[data-rr-meta-pixel="true"]');
    if (existing) { existing.addEventListener('load', onReady); return; }
    var t = document.createElement('script');
    t.async = true;
    t.src = 'https://connect.facebook.net/en_US/fbevents.js';
    t.setAttribute('data-rr-meta-pixel', 'true');
    t.addEventListener('load', onReady);
    var s = document.getElementsByTagName('script')[0];
    s.parentNode.insertBefore(t, s);
  }

  function metaIsMenuPage() {
    var p = location.pathname.toLowerCase();
    return /(^|\/)[^\/]*menu[^\/]*(\/|$)/.test(p);
  }

  function metaIsDirections(href) {
    try {
      var u = new URL(href, location.href);
      var h = u.hostname.toLowerCase();
      return h === 'maps.app.goo.gl' || (h === 'goo.gl') ||
        (h.indexOf('google.') !== -1 && (u.pathname.toLowerCase().indexOf('/maps') !== -1 || u.searchParams.has('destination')));
    } catch (e) { return false; }
  }

  function metaTrack(name, params) {
    if (window.__rrMetaStopped || !metaAllowed() || !window.__rrMetaInitialized || typeof window.fbq !== 'function') return;
    window.fbq('track', name, params || {});
  }

  function metaBindEvents() {
    if (metaBound) return;
    metaBound = true;
    document.addEventListener('click', function (event) {
      var a = event.target && event.target.closest && event.target.closest('a[href]');
      if (!a) return;
      var href = a.getAttribute('href') || '';
      if (href.indexOf('tel:') === 0) metaTrack('Contact', { content_name: 'phone_click' });
      else if (metaIsDirections(href)) metaTrack('Contact', { content_name: 'directions_click' });
    }, true);
    /* Lead is fired by the catering form success handlers via window.rrMetaLead(). */
  }

  /* Catering form handlers call this on their Formspree success path only. */
  window.rrMetaLead = function (name) {
    metaTrack('Lead', { content_name: name || 'catering_inquiry' });
  };

  function loadMetaPixel() {
    if (!metaAllowed()) return;
    metaStub(configureMetaPixel);
  }

  /* Runs only after fbevents.js has loaded: a consent command queued BEFORE the
     library loads stops the pixel from initializing (verified locally 2026-12-20). */
  function configureMetaPixel() {
    if (!metaAllowed() || !(window.fbq && window.fbq.callMethod)) return;
    window.__rrMetaStopped = false;
    if (!window.__rrMetaInitialized) {
      window.fbq('consent', 'revoke');
      window.fbq('init', META_PIXEL_ID);
      window.__rrMetaInitialized = true;
    }
    window.fbq('consent', 'grant');
    if (!metaPageViewSent) {
      metaPageViewSent = true;
      window.fbq('track', 'PageView');
      if (metaIsMenuPage()) window.fbq('track', 'ViewContent', { content_name: document.title, content_category: 'menu' });
    }
    metaBindEvents();
  }

  function clearMetaCookies() {
    var host = location.hostname;
    ['_fbp', '_fbc'].forEach(function (name) {
      ['', host, '.' + host, '.' + host.replace(/^www\./, '')].forEach(function (d) {
        document.cookie = name + '=; Path=/; Max-Age=0; SameSite=Lax' + (d ? '; Domain=' + d : '');
      });
    });
  }

  function stopMetaPixel() {
    if (window.__rrMetaInitialized && typeof window.fbq === 'function') {
      try { window.fbq('consent', 'revoke'); } catch (e) {}
    }
    metaPageViewSent = false;
    window.__rrMetaStopped = true;
    clearMetaCookies();
  }
  /* ---- end Meta Pixel ---- */
  function loadTrackers() {
    if (!granted()) return;
    loadGa();
    loadMetricool();
    loadMetaPixel();
  }

  function stopTrackers() {
    window['ga-disable-' + GA_ID] = true;
    window.gtag = function () {};
    removeTrackerScripts();
    clearNonEssentialCookies();
    stopMetaPixel();
  }

  function syncBannerOffset() {
    var banner = document.getElementById('rr-consent');
    if (!document.body) return;
    if (!banner || banner.hidden) document.body.style.paddingBottom = '';
    else document.body.style.paddingBottom = banner.offsetHeight + 'px';
  }

  function hideBanner() {
    var banner = document.getElementById('rr-consent');
    if (banner) banner.hidden = true;
    syncBannerOffset();
  }

  function ensureStyles() {
    if (document.getElementById('rr-consent-styles')) return;
    var style = document.createElement('style');
    style.id = 'rr-consent-styles';
    style.textContent = [
      '.skip-to-main{position:fixed;left:.75rem;top:.75rem;z-index:100001;transform:translateY(-200%);background:#111;color:#fff;padding:.75rem 1rem;font-family:Oswald,Arial,sans-serif;font-weight:700;text-decoration:none;border-radius:.25rem;border:2px solid #fff;}',
      '.skip-to-main:focus{transform:none;}',
      ':focus-visible{outline:3px solid #fff !important;outline-offset:2px !important;box-shadow:0 0 0 5px #111 !important;}',
      '#rr-consent{position:fixed;left:0;right:0;bottom:0;z-index:100000;background:#1a120e;color:#fff;padding:1rem 1.25rem 1.25rem;box-shadow:0 -8px 24px rgba(0,0,0,.35);font-family:"Open Sans",Arial,sans-serif;}',
      '#rr-consent[hidden]{display:none !important;}',
      '#rr-consent-title{font-family:Oswald,Arial,sans-serif;font-size:1.35rem;margin:0 0 .4rem;letter-spacing:.02em;}',
      '#rr-consent p{margin:.35rem 0;line-height:1.5;max-width:70rem;}',
      '#rr-consent a{color:#fff;font-weight:700;}',
      '.rr-consent-actions{display:flex;gap:.75rem;margin-top:.85rem;}',
      '.rr-consent-actions .rr-choice{flex:1 1 0;min-height:44px;min-width:0;background:#fff;color:#1a120e;border:2px solid #fff;border-radius:.3rem;font:inherit;font-weight:700;cursor:pointer;}',
      '.rr-consent-actions .rr-choice:hover{background:#f4e4c4;}',
      '.rr-form-privacy{font-size:.875rem;line-height:1.5;margin:.75rem 0;}',
      '.rr-site-policy-link a,.rr-site-policy-link button{display:inline-block;min-height:44px;line-height:44px;padding:0 .35rem;}',
      '@media (prefers-reduced-motion: reduce){#rr-consent,.skip-to-main{transition:none;}}'
    ].join('');
    document.head.appendChild(style);
  }

  function bannerCopy(gpc) {
    var text = 'We use optional analytics cookies and the Meta Pixel (advertising measurement) only after you choose Accept. Decline keeps those tools off, and the site works either way.';
    if (gpc) {
      text = 'Your browser sent Global Privacy Control. We treat that signal as Decline so analytics and the Meta Pixel stay off while it is on. ' + text;
    }
    return text;
  }

  function showBanner(options) {
    options = options || {};
    ensureStyles();
    var banner = document.getElementById('rr-consent');
    if (!banner) {
      banner = document.createElement('div');
      banner.id = 'rr-consent';
      banner.setAttribute('role', 'dialog');
      banner.setAttribute('aria-modal', 'false');
      banner.setAttribute('aria-labelledby', 'rr-consent-title');
      banner.setAttribute('aria-describedby', 'rr-consent-text');
      banner.innerHTML =
        '<p id="rr-consent-title">Cookie Choices</p>' +
        '<p id="rr-consent-text"></p>' +
        '<p><a href="/privacy-policy/">Privacy Policy</a></p>' +
        '<div class="rr-consent-actions">' +
          '<button type="button" class="rr-choice" id="rr-consent-decline">Decline</button>' +
          '<button type="button" class="rr-choice" id="rr-consent-accept">Accept</button>' +
        '</div>';
      document.body.appendChild(banner);
      banner.querySelector('#rr-consent-accept').addEventListener('click', function () {
        applyChoice('accepted');
      });
      banner.querySelector('#rr-consent-decline').addEventListener('click', function () {
        applyChoice('declined');
      });
    }
    banner.querySelector('#rr-consent-text').textContent = bannerCopy(!!options.gpc || gpcOn());
    banner.dataset.mode = options.settings ? 'settings' : 'first';
    banner.hidden = false;
    syncBannerOffset();
    if (options.settings) {
      var decline = document.getElementById('rr-consent-decline');
      if (decline) decline.focus();
    }
  }

  function applyChoice(choice) {
    writeStored(choice);
    if (choice === 'accepted') loadTrackers();
    else stopTrackers();
    hideBanner();
    if (lastTrigger && typeof lastTrigger.focus === 'function') {
      lastTrigger.focus();
      lastTrigger = null;
    }
    try {
      document.dispatchEvent(new CustomEvent('rr-consent-change', { detail: { choice: choice } }));
    } catch (error) {}
  }

  function openSettings(trigger) {
    lastTrigger = trigger || document.activeElement;
    showBanner({ settings: true, gpc: gpcOn() });
  }

  function annotateForms() {
    document.querySelectorAll('form').forEach(function (form) {
      var personal = false;
      form.querySelectorAll('input, textarea, select').forEach(function (field) {
        var type = (field.getAttribute('type') || '').toLowerCase();
        if (type === 'hidden' || type === 'submit' || type === 'button') return;
        if ((field.getAttribute('name') || '') === '_gotcha') return;
        personal = true;
      });
      if (!personal || form.querySelector('.rr-form-privacy')) return;
      var submit = form.querySelector('button[type="submit"], input[type="submit"]');
      if (!submit) return;
      var note = document.createElement('p');
      note.className = 'rr-form-privacy';
      note.innerHTML = 'See our <a href="/privacy-policy/">Privacy Policy</a> for how this form uses your information.';
      var anchor = submit;
      var parent = submit.parentElement;
      if (parent && parent !== form && parent.querySelectorAll('input, textarea, select, button').length === 1) {
        anchor = parent;
      }
      anchor.parentNode.insertBefore(note, anchor);
    });

    document.querySelectorAll('[id]').forEach(function (el) {
      if (!/(FormMessage|FormStatus|formStatus|FormError)$/.test(el.id)) return;
      if (!el.getAttribute('role')) el.setAttribute('role', 'status');
      if (!el.getAttribute('aria-live')) el.setAttribute('aria-live', 'polite');
    });
  }

  document.addEventListener('click', function (event) {
    var btn = event.target && event.target.closest && event.target.closest('[data-cookie-settings]');
    if (!btn) return;
    event.preventDefault();
    openSettings(btn);
  });

  window.addEventListener('resize', syncBannerOffset);

  document.addEventListener('keydown', function (event) {
    if (event.key !== 'Escape') return;
    var banner = document.getElementById('rr-consent');
    if (!banner || banner.hidden || banner.dataset.mode !== 'settings') return;
    hideBanner();
    if (lastTrigger && typeof lastTrigger.focus === 'function') {
      lastTrigger.focus();
      lastTrigger = null;
    }
  });

  window.rrConsent = {
    granted: granted,
    open: openSettings,
    choice: function () {
      var stored = readStored();
      return stored ? stored.choice : (gpcOn() ? 'declined' : null);
    }
  };

  ensureStyles();

  var existing = readStored();
  if (!existing && gpcOn()) {
    writeStored('declined');
    clearNonEssentialCookies();
    existing = readStored();
    document.documentElement.setAttribute('data-rr-gpc', '1');
  }

  if (existing && existing.choice === 'accepted') {
    loadTrackers();
  } else if (existing && existing.choice === 'declined') {
    window['ga-disable-' + GA_ID] = true;
    clearMetaCookies();
    clearNonEssentialCookies();
  }

  function onReady(fn) {
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', fn);
    else fn();
  }

  onReady(function () {
    ensureStyles();
    annotateForms();
    if (!readStored()) showBanner({ gpc: gpcOn() });
    else if (document.documentElement.getAttribute('data-rr-gpc') === '1') showBanner({ gpc: true });
  });
})();
