/* Temper — My Whys: one Why per area, in my own words. */

async function renderWhys(app) {
  const [areas, whys] = await Promise.all([getAreas(), Whys.all()]);
  const textFor = id => ((whys.find(w => w.areaId === id) || {}).text || '').trim();

  app.innerHTML = `
    ${topBar('My Whys')}
    <ul class="lib-list">
      ${areas.map(a => {
        const text = textFor(a.id);
        return `<li><a class="lib-item" href="#/why/${esc(a.id)}">
          <div class="lib-body">
            <p class="kicker" style="margin-bottom:6px">${esc(a.name)}</p>
            <p class="lib-text ${text ? '' : 'muted'}">${text ? esc(text) : 'Not written yet'}</p>
          </div>
        </a></li>`;
      }).join('')}
    </ul>
    <p style="text-align:center"><a class="btn quiet link-btn" href="#/setup">Answer all the questions again</a></p>`;
}

async function renderWhyEdit(app, areaId) {
  const areas = await getAreas();
  const area = areas.find(a => a.id === areaId);
  if (!area) { location.replace('#/whys'); return; }
  const why = await Whys.get(areaId);

  app.innerHTML = `
    ${topBar(area.name)}
    <form class="form">
      <p class="label" style="margin-top:4px">Why this matters to me</p>
      <textarea class="field why-edit" id="why-text" placeholder="In my own words…">${esc(why ? why.text : '')}</textarea>
      <p style="text-align:center;margin-top:20px">
        <a class="btn quiet link-btn" href="#/setup/${esc(area.id)}">Answer the guided questions instead</a>
      </p>
      <div class="save-bar"><div class="inner">
        <button type="submit" class="btn primary">Save</button>
      </div></div>
    </form>`;

  $('form', app).addEventListener('submit', async e => {
    e.preventDefault();
    await Whys.save(area.id, $('#why-text', app).value.trim());
    toast('Saved.');
    goBack();
  });
}
