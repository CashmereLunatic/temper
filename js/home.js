/* Temper — the home screen. Deliberately almost empty. */

function renderHome(app) {
  app.innerHTML = `
    <section class="home">
      <div class="top">
        <button class="icon-btn" id="open-menu" aria-label="Menu">${ICONS.menu}</button>
      </div>
      <h1 class="brand">Temper</h1>
      <p class="tagline">Written on good days, for bad days.</p>
      <div class="need-wrap">
        <button class="need-btn" id="need">I need it<br>now</button>
      </div>
      <a class="add-fab" href="#/add" aria-label="Add a reminder">${ICONS.plus}</a>
    </section>`;

  $('#need', app).addEventListener('click', () => { location.hash = '#/rescue'; });
  $('#open-menu', app).addEventListener('click', openMenu);
}

function openMenu() {
  const backdrop = document.createElement('div');
  backdrop.className = 'sheet-backdrop';
  backdrop.innerHTML = `
    <nav class="sheet" aria-label="Menu">
      <a href="#/library">Library</a>
      <a href="#/whys">My Whys</a>
      <a href="#/settings">Settings</a>
      <a href="#/backup">Backup</a>
    </nav>`;
  // Tapping a link or the dark area outside closes the menu.
  backdrop.addEventListener('click', () => backdrop.remove());
  document.body.appendChild(backdrop);
  window.addEventListener('hashchange', () => backdrop.remove(), { once: true });
}
