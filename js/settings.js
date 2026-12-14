/* Temper — Settings: areas (with their small-action suggestions) and a trusted person.
   Nothing is saved until you tap Save. */

async function renderSettings(app) {
  // Work on a copy, so nothing changes until Save.
  const areas = JSON.parse(JSON.stringify(await getAreas()));
  const trusted = (await Settings.get('trustedPerson', null)) || { name: '', phone: '' };
  const ACTION_SLOTS = 3;

  function areaHtml(area, i) {
    const actions = [...area.actions];
    while (actions.length < ACTION_SLOTS) actions.push('');
    return `
      <div class="area-card" data-i="${i}">
        <input class="field area-name" value="${esc(area.name)}" placeholder="Area name" aria-label="Area name">
        <p class="mini-label">Small actions</p>
        ${actions.map(a => `<input class="field act" value="${esc(a)}" placeholder="A small action" aria-label="Small action">`).join('')}
        <button type="button" class="btn quiet remove-area">Remove area</button>
      </div>`;
  }

  function draw() {
    app.innerHTML = `
      ${topBar('Settings')}
      <form class="form" autocomplete="off">
        <p class="label">Areas</p>
        <div id="area-list">${areas.map(areaHtml).join('')}</div>
        <button type="button" class="btn" id="add-area">Add an area</button>

        <p class="label">Trusted person</p>
        <p class="help">Offered as a call after Sad or Overwhelmed moments. Optional.</p>
        <input class="field" id="t-name" placeholder="Name" value="${esc(trusted.name)}" aria-label="Name">
        <input class="field" id="t-phone" type="tel" placeholder="Phone number" value="${esc(trusted.phone)}" aria-label="Phone number" style="margin-top:10px">

        <p class="label">Setup</p>
        <a class="btn link-btn" href="#/setup">Run the first-launch questions again</a>

        <div class="save-bar"><div class="inner">
          <button type="submit" class="btn primary">Save</button>
        </div></div>
      </form>`;

    $('#add-area', app).addEventListener('click', () => {
      collect();
      areas.push({ id: makeId(), name: '', actions: [] });
      draw();
      const names = $$('.area-name', app);
      names[names.length - 1].focus();
    });

    $('#area-list', app).addEventListener('click', e => {
      const btn = e.target.closest('.remove-area');
      if (!btn) return;
      collect();
      const i = Number(btn.closest('.area-card').dataset.i);
      if (areas.length === 1) { toast('Keep at least one area.'); return; }
      const label = areas[i].name || 'this area';
      if (!confirm(`Remove ${label}? Your reminders stay in the Library.`)) return;
      areas.splice(i, 1);
      draw();
    });

    $('form', app).addEventListener('submit', save);
  }

  // Copies what's typed in the boxes back into `areas` and `trusted`.
  function collect() {
    $$('.area-card', app).forEach(card => {
      const area = areas[Number(card.dataset.i)];
      area.name = $('.area-name', card).value.trim();
      area.actions = $$('.act', card).map(input => input.value.trim()).filter(Boolean);
    });
    trusted.name = $('#t-name', app).value.trim();
    trusted.phone = $('#t-phone', app).value.trim();
  }

  async function save(e) {
    e.preventDefault();
    collect();
    if (areas.some(a => !a.name)) { toast('Every area needs a name.'); return; }
    if (Boolean(trusted.name) !== Boolean(trusted.phone)) {
      toast('Add both a name and a phone number, or leave both empty.');
      return;
    }
    await Settings.set('areas', areas);
    await Settings.set('trustedPerson', trusted.name ? { name: trusted.name, phone: trusted.phone } : null);
    toast('Saved.');
  }

  draw();
}
