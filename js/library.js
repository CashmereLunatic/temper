/* Temper — the Library: browse, search and filter all reminders. Tap one to edit or delete it. */

async function renderLibrary(app) {
  const [reminders, areas] = await Promise.all([Reminders.all(), getAreas()]);
  reminders.sort((a, b) => b.createdAt - a.createdAt);   // newest first

  const names = {};
  areas.forEach(a => { names[a.id] = a.name; });
  MOODS.forEach(m => { names[m.id] = m.name; });

  // One thumbnail link per picture, made once for this visit to the screen.
  const thumbs = {};
  reminders.forEach(r => { if (r.image) thumbs[r.id] = pictureUrl(r.image); });

  // Filter chips: "All", then every area, then every mood. Only one can be on.
  const filters = [{ id: 'all', name: 'All' }, ...areas, ...MOODS];
  let filter = 'all';
  let search = '';

  app.innerHTML = `
    ${topBar('Library')}
    <div class="lib-tools">
      <input type="search" class="field" id="lib-search" placeholder="Search">
      <div class="chips scroll" id="lib-filters">${chipsHtml(filters, new Set([filter]))}</div>
    </div>
    <ul class="lib-list" id="lib-list"></ul>`;

  const list = $('#lib-list', app);

  function matches(r) {
    if (filter !== 'all' && !r.areas.includes(filter) && !r.moods.includes(filter)) return false;
    if (!search) return true;
    return (r.text + ' ' + r.source).toLowerCase().includes(search);
  }

  function itemHtml(r) {
    const tags = [...r.areas, ...r.moods].map(id => names[id]).filter(Boolean);
    const meta = [r.source, tags.join(', ')].filter(Boolean).join(' · ');
    const text = r.text || (r.image ? 'Photo' : '');
    return `<li><a class="lib-item" href="#/edit/${esc(r.id)}">
      ${r.image ? `<img class="lib-thumb" src="${thumbs[r.id]}" alt="">` : ''}
      <div class="lib-body">
        <p class="lib-text">${esc(text)}</p>
        ${meta ? `<p class="lib-meta">${esc(meta)}</p>` : ''}
      </div>
    </a></li>`;
  }

  function draw() {
    if (reminders.length === 0) {
      list.innerHTML = `<li class="empty">Nothing here yet.<br><a href="#/add">Add your first reminder</a></li>`;
      return;
    }
    const shown = reminders.filter(matches);
    list.innerHTML = shown.length
      ? shown.map(itemHtml).join('')
      : `<li class="empty">Nothing matches.</li>`;
  }
  draw();

  $('#lib-search', app).addEventListener('input', e => {
    search = e.target.value.trim().toLowerCase();
    draw();
  });
  const filterRow = $('#lib-filters', app);
  filterRow.addEventListener('click', e => {
    const chip = e.target.closest('.chip');
    if (!chip) return;
    filter = chip.dataset.id;
    $$('.chip', filterRow).forEach(c => c.setAttribute('aria-pressed', c === chip));
    draw();
  });
}
