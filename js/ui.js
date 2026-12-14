/* Temper — small shared helpers for building screens. */

const $ = (selector, root = document) => root.querySelector(selector);
const $$ = (selector, root = document) => [...root.querySelectorAll(selector)];

// Makes text safe to put inside HTML (so typing "<" can't break the page).
function esc(value) {
  return String(value ?? '').replace(/[&<>"']/g, c => (
    { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]
  ));
}

// Short message at the bottom of the screen.
let toastTimer;
function toast(message) {
  const el = $('#toast');
  el.textContent = message;
  el.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => el.classList.remove('show'), 2400);
}

// Pictures saved in the database are shown through temporary links.
// They are cleaned up every time we change screen.
let screenUrls = [];
function pictureUrl(blob) {
  const url = URL.createObjectURL(blob);
  screenUrls.push(url);
  return url;
}
function releasePictureUrls() {
  screenUrls.forEach(u => URL.revokeObjectURL(u));
  screenUrls = [];
}

// Simple line icons.
const ICONS = {
  back: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M15 5l-7 7 7 7"/></svg>',
  menu: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"><path d="M4 7h16M4 12h16M4 17h16"/></svg>',
  close: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"><path d="M6 6l12 12M18 6L6 18"/></svg>',
  plus: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"><path d="M12 5v14M5 12h14"/></svg>',
};

// Header with a back arrow, used on every screen except Home.
function topBar(title) {
  return `<header class="bar">
    <button class="icon-btn" data-back aria-label="Back">${ICONS.back}</button>
    <h2>${esc(title)}</h2>
  </header>`;
}

// A row of on/off chips. `items` is a list of {id, name}; `selected` is a Set of ids.
function chipsHtml(items, selected) {
  return items.map(item =>
    `<button type="button" class="chip" data-id="${esc(item.id)}" aria-pressed="${selected.has(item.id)}">${esc(item.name)}</button>`
  ).join('');
}
// Makes the chips inside `container` toggle on tap and keep `selected` up to date.
function wireChips(container, selected) {
  container.addEventListener('click', e => {
    const chip = e.target.closest('.chip');
    if (!chip) return;
    const id = chip.dataset.id;
    if (selected.has(id)) selected.delete(id); else selected.add(id);
    chip.setAttribute('aria-pressed', selected.has(id));
  });
}
