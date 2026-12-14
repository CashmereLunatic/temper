/* Temper — Quick Add, and editing an existing reminder (same form).
   The add screen never shows existing reminders: it's only for capturing. */

function renderAdd(app) {
  return renderReminderForm(app, null);
}

async function renderEdit(app, id) {
  const reminder = await Reminders.get(id);
  if (!reminder) {
    toast('That reminder no longer exists.');
    location.replace('#/library');
    return;
  }
  return renderReminderForm(app, reminder);
}

// Something shared from another app (Instagram, Chrome, Gallery…) arrives here.
// The service worker (sw.js) has kept it for us; we read it once, then clear it.
async function renderShare(app) {
  const shared = { text: '', source: '', imageFile: null };
  try {
    const cache = await caches.open('temper-share');
    const details = await cache.match('shared-details');
    const image = await cache.match('shared-image');
    if (details) {
      const { title, text, url } = await details.json();
      shared.text = (text || '').trim() || (title || '').trim();
      shared.source = (url || '').trim();
      if (!shared.text) { shared.text = shared.source; shared.source = ''; }
    }
    if (image) shared.imageFile = await image.blob();
    await cache.delete('shared-details');
    await cache.delete('shared-image');
  } catch (err) {
    console.error(err);
  }
  return renderReminderForm(app, null, shared);
}

async function renderReminderForm(app, existing, shared) {
  const areas = await getAreas();
  const isEdit = Boolean(existing);

  // Everything the form is holding while you fill it in.
  const state = {
    kind: (existing && existing.type === 'quote') || shared ? 'quote' : 'my-words',
    image: existing ? existing.image : null,   // compressed picture, or null
    busy: false,                                // true while a photo is being shrunk
    areas: new Set(existing ? existing.areas : []),
    moods: new Set(existing ? existing.moods : []),
  };
  const kinds = [{ id: 'my-words', name: 'My words' }, { id: 'quote', name: 'Quote' }];

  app.innerHTML = `
    ${topBar(isEdit ? 'Edit' : 'Add')}
    <form class="form" autocomplete="off">
      <textarea class="field" id="f-text" placeholder="Write it, or paste it…">${esc(existing ? existing.text : shared ? shared.text : '')}</textarea>

      <img class="photo-preview" id="f-preview" alt="" hidden>
      <div class="photo-row">
        <button type="button" class="btn" id="f-photo">Add photo</button>
        <button type="button" class="btn quiet" id="f-remove-photo" hidden>Remove photo</button>
      </div>
      <input type="file" id="f-file" accept="image/*" hidden>

      <p class="label">This is</p>
      <div class="chips" id="f-kind">${chipsHtml(kinds, new Set([state.kind]))}</div>

      <p class="label">Source <span style="text-transform:none">(optional)</span></p>
      <input class="field" id="f-source" placeholder="Who said it, or where it's from" value="${esc(existing ? existing.source : shared ? shared.source : '')}">

      <p class="label">Areas</p>
      <div class="chips" id="f-areas">${chipsHtml(areas, state.areas)}</div>

      <p class="label">When I feel</p>
      <div class="chips" id="f-moods">${chipsHtml(MOODS, state.moods)}</div>

      ${isEdit ? '<p style="margin-top:36px"><button type="button" class="btn danger" id="f-delete">Delete this reminder</button></p>' : ''}

      <div class="save-bar"><div class="inner">
        <button type="submit" class="btn primary" id="f-save">Save</button>
      </div></div>
    </form>`;

  const form = $('form', app);
  const textEl = $('#f-text', app);
  const sourceEl = $('#f-source', app);
  const fileEl = $('#f-file', app);
  const preview = $('#f-preview', app);
  const removeBtn = $('#f-remove-photo', app);
  const photoBtn = $('#f-photo', app);
  const saveBtn = $('#f-save', app);

  function showPhoto() {
    if (state.image) {
      preview.src = pictureUrl(state.image);
      preview.hidden = false;
      removeBtn.hidden = false;
      photoBtn.textContent = 'Change photo';
    } else {
      preview.hidden = true;
      removeBtn.hidden = true;
      photoBtn.textContent = 'Add photo';
    }
  }
  showPhoto();

  // "My words" / "Quote": exactly one is on.
  const kindChips = $('#f-kind', app);
  kindChips.addEventListener('click', e => {
    const chip = e.target.closest('.chip');
    if (!chip) return;
    state.kind = chip.dataset.id;
    $$('.chip', kindChips).forEach(c => c.setAttribute('aria-pressed', c === chip));
  });
  wireChips($('#f-areas', app), state.areas);
  wireChips($('#f-moods', app), state.moods);

  photoBtn.addEventListener('click', () => fileEl.click());
  removeBtn.addEventListener('click', () => { state.image = null; showPhoto(); });
  fileEl.addEventListener('change', async () => {
    const file = fileEl.files[0];
    fileEl.value = '';
    if (file) await usePhoto(file);
  });

  async function usePhoto(file) {
    state.busy = true;
    saveBtn.disabled = true;
    saveBtn.textContent = 'Preparing photo…';
    try {
      state.image = await compressImage(file);
      showPhoto();
    } catch (err) {
      toast(err.message);
    } finally {
      state.busy = false;
      saveBtn.disabled = false;
      saveBtn.textContent = 'Save';
    }
  }

  form.addEventListener('submit', async e => {
    e.preventDefault();
    if (state.busy) return;
    const text = textEl.value.trim();
    if (!text && !state.image) {
      toast('Write something or add a photo.');
      textEl.focus();
      return;
    }
    const fields = {
      type: state.image ? 'image' : state.kind,
      text,
      image: state.image,
      source: sourceEl.value.trim(),
      areas: [...state.areas],
      moods: [...state.moods],
    };
    if (isEdit) {
      await Reminders.save(Object.assign(existing, fields));
    } else {
      await Reminders.save(Reminders.create(fields));
    }
    toast('Saved.');
    goBack();
  });

  if (isEdit) {
    $('#f-delete', app).addEventListener('click', async () => {
      if (!confirm('Delete this reminder? This cannot be undone.')) return;
      await Reminders.remove(existing.id);
      toast('Deleted.');
      goBack();
    });
  } else if (shared && shared.imageFile) {
    usePhoto(shared.imageFile);   // a shared picture: shrink it and show it straight away
  } else if (!shared) {
    textEl.focus();
  }
}
