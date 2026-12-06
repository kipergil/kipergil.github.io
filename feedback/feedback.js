/*! Feedback widget 1.3.0
 *  One script for every app: a small "Feedback" button that sends messages to a Directus collection and records
 *  which site and page they came from. No dependencies, no cookies. Styles live in a shadow root, so it never
 *  clashes with the host app's CSS.
 *
 *  <script defer src="https://kipergil.github.io/feedback/feedback.js"
 *          data-endpoint="https://YOUR-DIRECTUS-URL" data-app="RallySheet"></script>
 *
 *  Options (all data attributes on the script tag):
 *    data-endpoint    Directus base URL (required)
 *    data-app         Friendly app name (default: the site's hostname)
 *    data-collection  Directus collection (default: feedback)
 *    data-position    right | left (default: right)
 *    data-color       Accent colour, e.g. #C8102E (default: follows light/dark)
 *    data-lang        en | tr (default: the page language, then the browser's)
 *    data-label       Tooltip and screen-reader name of the button (default: Feedback / Geri bildirim)
 *    data-offset      Distance from the bottom edge in px (default: 88 on phones and tablets, 20 on desktop,
 *                     so it clears a bottom menu)
 *    data-variant     "pill" shows the word next to the icon instead of a small round icon
 *    data-title       Panel heading
 *    data-intro       Line under the heading
 *    data-privacy     Address of your privacy page (default: https://kipergil.github.io/privacy.html);
 *                     use "none" to hide the link
 *    data-trigger     "none" hides the floating button; open it from your own element
 *                     with <button data-feedback-open> or AppFeedback.open()
 */
(function () {
  'use strict';

  var VERSION = '1.3.0';
  var script = document.currentScript || document.querySelector('script[data-endpoint][src*="feedback"]');
  if (!script || window.AppFeedback) return;

  var cfg = script.dataset;
  var endpoint = (cfg.endpoint || '').replace(/\/+$/, '');
  if (!endpoint) { console.warn('[feedback] Missing data-endpoint on the script tag.'); return; }
  var collection = cfg.collection || 'feedback';

  /* ---------- text ---------- */

  var TEXT = {
    en: {
      button: 'Feedback', title: 'Send feedback', intro: "What's on your mind? I read every message.",
      idea: 'Idea', problem: 'Problem', praise: 'Thanks', type: 'What kind of feedback?',
      message: 'Your message', placeholder: "Tell me what you think, what's missing, or what went wrong…",
      email: 'Email (optional)', emailHint: "Only if you'd like a reply.",
      send: 'Send', sending: 'Sending…', close: 'Close',
      thanksTitle: 'Thanks for the feedback', thanks: 'Your message is on its way to me. It really helps.', done: 'Done', privacy: 'How your message is used',
      errShort: 'Please write a little more (at least 3 characters).',
      errEmail: "That email address doesn't look right.",
      errSend: "Couldn't send your message. Check your connection and try again.",
      errLimit: "You've sent a few messages already. Please try again later."
    },
    tr: {
      button: 'Geri bildirim', title: 'Geri bildirim gönder', intro: 'Aklında ne var? Her mesajı okuyorum.',
      idea: 'Fikir', problem: 'Sorun', praise: 'Teşekkür', type: 'Ne tür bir geri bildirim?',
      message: 'Mesajın', placeholder: 'Ne düşündüğünü, neyin eksik olduğunu ya da neyin yanlış gittiğini yaz…',
      email: 'E-posta (isteğe bağlı)', emailHint: 'Yalnızca cevap istersen.',
      send: 'Gönder', sending: 'Gönderiliyor…', close: 'Kapat',
      thanksTitle: 'Geri bildirimin için teşekkürler', thanks: 'Mesajın bana ulaştı. Çok işe yarıyor.', done: 'Tamam', privacy: 'Mesajın nasıl kullanılır',
      errShort: 'Lütfen biraz daha yaz (en az 3 karakter).',
      errEmail: 'E-posta adresi doğru görünmüyor.',
      errSend: 'Mesaj gönderilemedi. Bağlantını kontrol edip tekrar dene.',
      errLimit: 'Birkaç mesaj gönderdin. Lütfen daha sonra tekrar dene.'
    }
  };

  var langCode = (cfg.lang || document.documentElement.lang || navigator.language || 'en').toLowerCase().slice(0, 2);
  var t = TEXT[langCode] || TEXT.en;
  var label = cfg.label || t.button;
  var title = cfg.title || t.title;
  var intro = cfg.intro || t.intro;

  /* ---------- helpers ---------- */

  function esc(s) {
    return String(s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }

  function onAccent(hex) {
    var m = /^#?([0-9a-f]{6})$/i.exec(hex || '');
    if (!m) return '#fff';
    var n = parseInt(m[1], 16);
    var lum = (0.299 * (n >> 16) + 0.587 * ((n >> 8) & 255) + 0.114 * (n & 255)) / 255;
    return lum > 0.6 ? '#17213A' : '#fff';
  }

  var RATE_KEY = 'appfb:sent';
  function recentSends() {
    try {
      var cutoff = Date.now() - 3600e3;
      return JSON.parse(localStorage.getItem(RATE_KEY) || '[]').filter(function (x) { return x > cutoff; });
    } catch (e) { return []; }
  }
  function rememberSend() {
    try { var a = recentSends(); a.push(Date.now()); localStorage.setItem(RATE_KEY, JSON.stringify(a)); } catch (e) { /* storage blocked */ }
  }

  /* ---------- markup and styles (shadow DOM) ---------- */

  var side = cfg.position === 'left' ? 'left' : 'right';
  var offsetPx = parseInt(cfg.offset, 10);
  var hasOffset = isFinite(offsetPx) && offsetPx >= 0;
  var pill = cfg.variant === 'pill';
  var privacyUrl = cfg.privacy === 'none' ? '' : (cfg.privacy || 'https://kipergil.github.io/privacy.html');
  var custom = /^#[0-9a-f]{6}$/i.test(cfg.color || '');

  var css = [
    ':host{all:initial}',
    '*,*::before,*::after{box-sizing:border-box}',
    '[hidden]{display:none!important}',
    ':host{--bg:#fff;--text:#17213A;--muted:#5B6578;--line:#D8DDE6;--field:#F4F6F9;--accent:' + (custom ? cfg.color : '#17213A') + ';--on-accent:' + (custom ? onAccent(cfg.color) : '#fff') + ';--err:#B3261E;--focus:#2457D6;--ease:cubic-bezier(0.22,1,0.36,1);--offset:' + (hasOffset ? offsetPx : 20) + 'px}',
    hasOffset ? '' : '@media (max-width:768px){:host{--offset:88px}}',
    custom ? '' : '@media (prefers-color-scheme:dark){:host{--bg:#1F1F1F;--text:#EDEDED;--muted:#A8A8A8;--line:#313131;--field:#181818;--accent:#EDEDED;--on-accent:#131209;--err:#FF8A80;--focus:#8FB0FF}}',
    '.ui{font:15px/1.45 system-ui,-apple-system,"Segoe UI",Roboto,sans-serif;color:var(--text)}',
    'button,input,textarea{font:inherit;color:inherit}',
    ':focus-visible{outline:3px solid var(--focus);outline-offset:2px}',
    '.fab{position:fixed;bottom:calc(var(--offset) + env(safe-area-inset-bottom,0px));' + side + ':16px;z-index:2147483000;display:inline-flex;align-items:center;justify-content:center;gap:8px;width:40px;height:40px;padding:0;border:0;border-radius:999px;background:var(--accent);color:var(--on-accent);font-weight:600;cursor:pointer;opacity:.92;box-shadow:0 4px 14px rgba(0,0,0,.28);transition:opacity 300ms var(--ease),transform 300ms var(--ease)}',
    '.fab:active,.send:active,.again:active,.x:active{transform:scale(.98)}',
    '.send,.again,.x{transition:transform 300ms var(--ease),opacity 300ms var(--ease),background 300ms var(--ease)}',
    '.fab:hover,.fab:focus-visible{opacity:1}',
    '.fab .lbl{position:absolute;width:1px;height:1px;overflow:hidden;clip:rect(0 0 0 0);white-space:nowrap}',
    '.fab.pill{width:auto;height:auto;min-height:44px;padding:0 16px}',
    '.fab.pill .lbl{position:static;width:auto;height:auto;overflow:visible;clip:auto}',
    '.fab svg{width:20px;height:20px;fill:currentColor}',
    '.backdrop{display:none}',
    '.panel{position:fixed;z-index:2147483001;bottom:calc(var(--offset) + 52px + env(safe-area-inset-bottom,0px));' + side + ':16px;width:360px;max-width:calc(100vw - 32px);max-height:calc(100vh - var(--offset) - 76px);max-height:calc(100dvh - var(--offset) - 76px);overflow:auto;padding:16px;background:var(--bg);border:1px solid var(--line);border-radius:16px;box-shadow:0 18px 50px rgba(0,0,0,.3)}',
    '@media (prefers-reduced-motion:no-preference){.panel{animation:rise 300ms var(--ease)}@keyframes rise{from{opacity:0;transform:translateY(8px)}}}',
    '.head{display:flex;align-items:flex-start;justify-content:space-between;gap:12px}',
    'h2{margin:0;font-size:18px;line-height:1.25;font-weight:700}',
    '.x{flex-shrink:0;width:32px;height:32px;margin:-4px -8px 0 0;border:0;border-radius:8px;background:none;color:var(--muted);font-size:20px;line-height:1;cursor:pointer}',
    '.x:hover{background:var(--field);color:var(--text)}',
    '.intro{margin:8px 0 16px;color:var(--muted)}',
    '.types{display:flex;gap:8px;margin:0 0 16px;padding:0;border:0}',
    '.types legend{position:absolute;width:1px;height:1px;overflow:hidden;clip:rect(0 0 0 0)}',
    '.types label{flex:1}',
    '.types input{position:absolute;opacity:0;pointer-events:none}',
    '.types svg{width:16px;height:16px;fill:currentColor;vertical-align:-3px;margin-right:6px}',
    '.types span{display:block;padding:8px 8px;text-align:center;font-weight:600;font-size:14px;border:1.5px solid var(--line);border-radius:12px;cursor:pointer}',
    '.types input:checked+span{border-color:var(--accent);background:var(--accent);color:var(--on-accent)}',
    '.types input:focus-visible+span{outline:3px solid var(--focus);outline-offset:2px}',
    '.field{display:block;margin:0 0 12px}',
    '.field>span{display:block;margin-bottom:4px;font-weight:600;font-size:14px}',
    '.field small{display:block;margin-top:4px;color:var(--muted);font-size:12px}',
    'textarea,input[type=email]{width:100%;padding:12px 12px;font-size:16px;background:var(--field);border:1.5px solid var(--line);border-radius:12px}',
    'textarea{min-height:104px;resize:vertical}',
    'textarea:focus,input[type=email]:focus{outline:none;border-color:var(--focus)}',
    '.privacy{display:block;margin-top:12px;text-align:center;font-size:12px;color:var(--muted);text-decoration:underline;text-underline-offset:3px}',
    '.privacy:hover{color:var(--text)}',
    '.hp{position:absolute!important;left:-9999px;width:1px;height:1px;opacity:0}',
    '.msg{min-height:20px;margin:0 0 8px;color:var(--err);font-size:14px}',
    '.send,.again{display:inline-flex;align-items:center;justify-content:center;width:100%;min-height:44px;border:0;border-radius:12px;background:var(--accent);color:var(--on-accent);font-weight:700;cursor:pointer}',
    '.send[disabled]{opacity:.6;cursor:default}',
    '.done{padding:16px 0 4px;text-align:center}',
    '.done h2{margin-bottom:8px}',
    '.done p{margin:0 0 16px;color:var(--muted)}',
    '@media (max-width:520px){',
    '.backdrop{display:block;position:fixed;inset:0;z-index:2147483001;background:rgba(0,0,0,.5)}',
    '.panel{left:0;right:0;bottom:0;width:auto;max-width:none;max-height:92vh;max-height:92dvh;z-index:2147483002;border-radius:16px 16px 0 0;padding:18px 18px calc(18px + env(safe-area-inset-bottom))}',
    '}'
  ].join('');

  var html =
    '<div class="ui">' +
    (cfg.trigger === 'none' ? '' :
      '<button class="fab' + (pill ? ' pill' : '') + '" type="button" aria-haspopup="dialog" aria-expanded="false" title="' + esc(label) + '">' +
      '<svg viewBox="0 0 256 256" aria-hidden="true"><path d="M128,24A104,104,0,0,0,36.18,176.88L24.83,210.93a16,16,0,0,0,20.24,20.24l34.05-11.35A104,104,0,1,0,128,24Zm0,192a87.87,87.87,0,0,1-44.06-11.81,8,8,0,0,0-6.54-.67L40,216,52.47,178.6a8,8,0,0,0-.66-6.54A88,88,0,1,1,128,216Z"/></svg>' +
      '<span class="lbl">' + esc(label) + '</span></button>') +
    '<div class="backdrop" hidden></div>' +
    '<section class="panel" role="dialog" aria-labelledby="fb-title" hidden>' +
    '<form novalidate>' +
    '<div class="head"><h2 id="fb-title">' + esc(title) + '</h2>' +
    '<button class="x" type="button" aria-label="' + esc(t.close) + '">&times;</button></div>' +
    '<p class="intro">' + esc(intro) + '</p>' +
    '<fieldset class="types"><legend>' + esc(t.type) + '</legend>' +
    '<label><input type="radio" name="type" value="idea"><span><svg viewBox="0 0 256 256" aria-hidden="true"><path d="M176,232a8,8,0,0,1-8,8H88a8,8,0,0,1,0-16h80A8,8,0,0,1,176,232Zm40-128a87.55,87.55,0,0,1-33.64,69.21A16.24,16.24,0,0,0,176,186v6a16,16,0,0,1-16,16H96a16,16,0,0,1-16-16v-6a16,16,0,0,0-6.23-12.66A87.59,87.59,0,0,1,40,104.49C39.74,56.83,78.26,17.14,125.88,16A88,88,0,0,1,216,104Zm-16,0a72,72,0,0,0-73.74-72c-39,.92-70.47,33.39-70.26,72.39a71.65,71.65,0,0,0,27.64,56.3A32,32,0,0,1,96,186v6h64v-6a32.15,32.15,0,0,1,12.47-25.35A71.65,71.65,0,0,0,200,104Zm-16.11-9.34a57.6,57.6,0,0,0-46.56-46.55,8,8,0,0,0-2.66,15.78c16.57,2.79,30.63,16.85,33.44,33.45A8,8,0,0,0,176,104a9,9,0,0,0,1.35-.11A8,8,0,0,0,183.89,94.66Z"/></svg> ' + esc(t.idea) + '</span></label>' +
    '<label><input type="radio" name="type" value="problem"><span><svg viewBox="0 0 256 256" aria-hidden="true"><path d="M144,92a12,12,0,1,1,12,12A12,12,0,0,1,144,92ZM100,80a12,12,0,1,0,12,12A12,12,0,0,0,100,80Zm116,64A87.76,87.76,0,0,1,213,167l22.24,9.72A8,8,0,0,1,232,192a7.89,7.89,0,0,1-3.2-.67L207.38,182a88,88,0,0,1-158.76,0L27.2,191.33A7.89,7.89,0,0,1,24,192a8,8,0,0,1-3.2-15.33L43,167A87.76,87.76,0,0,1,40,144v-8H16a8,8,0,0,1,0-16H40v-8a87.76,87.76,0,0,1,3-23L20.8,79.33a8,8,0,1,1,6.4-14.66L48.62,74a88,88,0,0,1,158.76,0l21.42-9.36a8,8,0,0,1,6.4,14.66L213,89.05a87.76,87.76,0,0,1,3,23v8h24a8,8,0,0,1,0,16H216ZM56,120H200v-8a72,72,0,0,0-144,0Zm64,95.54V136H56v8A72.08,72.08,0,0,0,120,215.54ZM200,144v-8H136v79.54A72.08,72.08,0,0,0,200,144Z"/></svg> ' + esc(t.problem) + '</span></label>' +
    '<label><input type="radio" name="type" value="praise"><span><svg viewBox="0 0 256 256" aria-hidden="true"><path d="M240,102c0,70-103.79,126.66-108.21,129a8,8,0,0,1-7.58,0C119.79,228.66,16,172,16,102A62.07,62.07,0,0,1,78,40c20.65,0,38.73,8.88,50,23.89C139.27,48.88,157.35,40,178,40A62.07,62.07,0,0,1,240,102Z"/></svg> ' + esc(t.praise) + '</span></label>' +
    '</fieldset>' +
    '<label class="field"><span>' + esc(t.message) + '</span>' +
    '<textarea name="message" maxlength="2000" required placeholder="' + esc(t.placeholder) + '"></textarea></label>' +
    '<label class="field"><span>' + esc(t.email) + '</span>' +
    '<input type="email" name="email" maxlength="200" autocomplete="email" inputmode="email">' +
    '<small>' + esc(t.emailHint) + '</small></label>' +
    '<input class="hp" type="text" name="website" tabindex="-1" autocomplete="off" aria-hidden="true">' +
    '<p class="msg" role="alert"></p>' +
    '<button class="send" type="submit">' + esc(t.send) + '</button>' +
    (privacyUrl ? '<a class="privacy" href="' + esc(privacyUrl) + '" target="_blank" rel="noopener">' + esc(t.privacy) + '</a>' : '') +
    '</form>' +
    '<div class="done" hidden><h2>' + esc(t.thanksTitle) + '</h2><p>' + esc(t.thanks) + '</p>' +
    '<button class="again" type="button">' + esc(t.done) + '</button></div>' +
    '</section></div>';

  var host = document.createElement('div');
  host.setAttribute('data-app-feedback', '');
  if (custom) host.setAttribute('data-custom', '');
  var root = host.attachShadow({ mode: 'open' });
  root.innerHTML = '<style>' + css + '</style>' + html;

  var $ = function (sel) { return root.querySelector(sel); };
  var fab = $('.fab'), panel = $('.panel'), backdrop = $('.backdrop'), form = $('form'), done = $('.done');
  var msg = $('.msg'), sendBtn = $('.send');
  var openedAt = 0, returnFocus = null;

  /* ---------- open / close ---------- */

  function open() {
    if (!panel.hidden) return;
    returnFocus = document.activeElement;
    resetForm();
    panel.hidden = false;
    backdrop.hidden = false;
    if (fab) fab.setAttribute('aria-expanded', 'true');
    openedAt = Date.now();
    setTimeout(function () { form.message.focus(); }, 30);
  }

  function close() {
    if (panel.hidden) return;
    panel.hidden = true;
    backdrop.hidden = true;
    if (fab) fab.setAttribute('aria-expanded', 'false');
    var target = fab || returnFocus;
    if (target && target.focus) target.focus();
  }

  function resetForm() {
    form.reset();
    form.hidden = false;
    done.hidden = true;
    setError('');
    busy(false);
  }

  function setError(text) { msg.textContent = text || ''; }
  function busy(on) { sendBtn.disabled = on; sendBtn.textContent = on ? t.sending : t.send; }

  /* ---------- send ---------- */

  function showDone() {
    form.hidden = true;
    done.hidden = false;
    $('.again').focus();
  }

  function submit(e) {
    e.preventDefault();
    var text = form.message.value.trim();
    var email = form.email.value.trim();
    var kind = (form.querySelector('input[name=type]:checked') || {}).value || null;

    if (text.length < 3) { setError(t.errShort); form.message.focus(); return; }
    if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) { setError(t.errEmail); form.email.focus(); return; }

    // Bots fill the hidden field or submit instantly. Pretend it worked and send nothing.
    if (form.website.value || Date.now() - openedAt < 1500) { showDone(); return; }
    if (recentSends().length >= 5) { setError(t.errLimit); return; }

    var payload = {
      app: cfg.app || location.hostname,
      source_host: location.hostname,
      source_url: (location.origin + location.pathname).slice(0, 500),
      page_title: (document.title || '').slice(0, 250),
      type: kind,
      message: text,
      email: email || null,
      language: (navigator.language || '').slice(0, 20),
      viewport: window.innerWidth + 'x' + window.innerHeight,
      user_agent: (navigator.userAgent || '').slice(0, 250),
      widget_version: VERSION
    };

    setError('');
    busy(true);

    fetch(endpoint + '/items/' + encodeURIComponent(collection), {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload)
    }).then(function (res) {
      if (!res.ok) throw new Error('HTTP ' + res.status);
      rememberSend();
      showDone();
      try { if (window.umami && window.umami.track) window.umami.track('feedback-sent', { type: kind || 'none' }); } catch (err) { /* analytics is optional */ }
      try { window.dispatchEvent(new CustomEvent('appfeedback:sent', { detail: { app: payload.app, type: kind } })); } catch (err) { /* old browser */ }
    }).catch(function () {
      setError(t.errSend);
      busy(false);
    });
  }

  /* ---------- wire up ---------- */

  form.addEventListener('submit', submit);
  $('.x').addEventListener('click', close);
  $('.again').addEventListener('click', close);
  backdrop.addEventListener('click', close);
  if (fab) fab.addEventListener('click', function () { panel.hidden ? open() : close(); });
  document.addEventListener('keydown', function (e) { if (e.key === 'Escape' && !panel.hidden) close(); });
  document.addEventListener('click', function (e) {
    var el = e.target && e.target.closest && e.target.closest('[data-feedback-open]');
    if (el) { e.preventDefault(); open(); }
  });

  window.AppFeedback = { open: open, close: close, version: VERSION };

  function mount() { if (!host.isConnected) document.body.appendChild(host); }
  if (document.body) mount(); else document.addEventListener('DOMContentLoaded', mount);
})();
