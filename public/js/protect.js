// Basic content protection for shared cards.
// NOTE: Browsers cannot reliably block screenshots or screen recording. These measures only
// discourage casual copying and show a friendly warning when a capture attempt is detectable.
import { h } from './dom.js';

export function enableProtection(root = document.body) {
  root.classList.add('protected');

  const block = (e) => e.preventDefault();
  document.addEventListener('contextmenu', block);
  document.addEventListener('dragstart', (e) => { if (e.target.tagName === 'IMG') e.preventDefault(); });
  document.addEventListener('copy', (e) => {
    e.preventDefault();
    flash('Copying is turned off for this card 💝');
  });

  const overlay = h('div', { class: 'capture-shield', 'aria-hidden': 'true' },
    h('div', { class: 'capture-shield-inner' },
      h('div', { class: 'capture-shield-icon' }, '🔒'),
      h('p', null, 'This surprise is private.'),
      h('small', null, 'Please don\'t screenshot or record it.')));
  document.body.appendChild(overlay);

  let flashTimer;
  function flash(msg) {
    overlay.querySelector('p').textContent = msg || 'This surprise is private.';
    overlay.classList.add('show');
    clearTimeout(flashTimer);
    flashTimer = setTimeout(() => overlay.classList.remove('show'), 1800);
  }

  document.addEventListener('keydown', (e) => {
    const k = (e.key || '').toLowerCase();
    const mod = e.ctrlKey || e.metaKey;
    if (k === 'printscreen') { flash(); try { navigator.clipboard?.writeText(''); } catch { /* ignore */ } }
    if (mod && ['s', 'p', 'u'].includes(k)) { e.preventDefault(); flash('Saving & printing are turned off for this card'); }
    if (mod && e.shiftKey && ['3', '4', '5', 's'].includes(k)) flash(); // macOS / Windows snipping shortcuts
  });
  document.addEventListener('keyup', (e) => { if ((e.key || '').toLowerCase() === 'printscreen') flash(); });

  // Some capture tools briefly take focus; blur the content while the window is not focused.
  window.addEventListener('blur', () => document.body.classList.add('capture-blur'));
  window.addEventListener('focus', () => document.body.classList.remove('capture-blur'));

  // If this page itself is ever being captured via the Screen Capture API (e.g. a tab-share),
  // some browsers expose it through CaptureController / display-capture permission state.
  try {
    navigator.permissions?.query({ name: 'display-capture' }).then((st) => {
      const check = () => { if (st.state === 'granted') flash(); };
      st.onchange = check;
    }).catch(() => {});
  } catch { /* unsupported */ }

  window.addEventListener('beforeprint', () => flash('Printing is turned off for this card'));
}
