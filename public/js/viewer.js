// Public viewer for published cards: /c/<share-token>
import { h } from './dom.js';
import { api } from './api.js';
import { mountCard } from './card-runtime.js';
import { enableProtection } from './protect.js';

const root = document.getElementById('card');
const share = (location.pathname.match(/^\/c\/([A-Za-z0-9_-]{16})/) || [])[1];

function showError(title, text) {
  root.replaceChildren(h('div', { class: 'viewer-error' },
    h('div', { class: 'big' }, '🎁'), h('h1', null, title), h('p', null, text),
    h('a', { href: '/', class: 'viewer-cta' }, 'Make your own card ✨')));
}

(async () => {
  if (!share) return showError('Card not found', 'This link looks incomplete. Please ask the sender to share it again.');
  try {
    const { card } = await api.publicCard(share);
    document.title = `A surprise for ${card.receiver_name || 'you'} 🎁`;
    enableProtection(document.body);
    const footer = h('div', { class: 'made-with' }, h('a', { href: '/', target: '_blank', rel: 'noopener' }, 'Made with 💝 CuteLink — create your own'));
    mountCard(root, { ...card, photoUrl: (pid) => `/api/public/${share}/photos/${encodeURIComponent(pid)}` }, { mode: 'live', opening: true, footer });
  } catch (e) {
    showError(e.status === 404 ? 'This card isn\'t available' : 'Couldn\'t load the card', e.status === 404 ? 'The link may be wrong, or the card hasn\'t been published yet.' : 'Please check your connection and try again.');
  }
})();
