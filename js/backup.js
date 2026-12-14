/* Temper — Backup.
   Export: everything (reminders with their photos, Whys, settings) goes into one .json file.
   Import: adds whatever from a backup file isn't already here. Nothing is ever deleted. */

/* ---------- Building the backup file ---------- */
async function buildBackup() {
  const [reminders, whys, settings] = await Promise.all([
    Reminders.all(), Whys.all(), DB.getAll('settings'),
  ]);
  // Photos are turned into text so they fit inside the file.
  const remindersOut = [];
  for (const r of reminders) {
    remindersOut.push({ ...r, image: r.image ? await blobToText(r.image) : null });
  }
  return {
    app: 'temper',
    version: 1,
    exportedAt: Date.now(),
    reminders: remindersOut,
    whys,
    settings: settings.filter(s => s.key !== 'lastExport'),
  };
}

function blobToText(blob) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result);     // "data:image/jpeg;base64,..."
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(blob);
  });
}

async function textToBlob(dataUrl) {
  const res = await fetch(dataUrl);
  return res.blob();
}

function backupFileName() {
  const d = new Date();
  const pad = n => String(n).padStart(2, '0');
  return `temper-backup-${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}.json`;
}

/* ---------- Restoring (merging) a backup file ---------- */
async function importBackup(data) {
  if (!data || data.app !== 'temper' || !Array.isArray(data.reminders)) {
    throw new Error("That file doesn't look like a Temper backup.");
  }
  const result = { added: 0, alreadyHere: 0, whys: 0 };

  // Reminders: same id, or same words with no photo, counts as already here.
  const local = await Reminders.all();
  const byId = new Map(local.map(r => [r.id, r]));
  const wordsKey = r => !r.image && r.text ? `${r.type}|${r.text.trim()}|${(r.source || '').trim()}` : null;
  const localWords = new Set(local.map(wordsKey).filter(Boolean));

  for (const incoming of data.reminders) {
    const mine = byId.get(incoming.id);
    if (mine) {
      // Keep the higher "This helped" count and the latest "last shown" time.
      mine.helpfulCount = Math.max(mine.helpfulCount || 0, incoming.helpfulCount || 0);
      mine.lastShownAt = Math.max(mine.lastShownAt || 0, incoming.lastShownAt || 0) || null;
      await Reminders.save(mine);
      result.alreadyHere++;
      continue;
    }
    const key = wordsKey(incoming);
    if (key && localWords.has(key)) { result.alreadyHere++; continue; }

    const r = { ...incoming };
    r.image = incoming.image ? await textToBlob(incoming.image) : null;
    r.areas = r.areas || [];
    r.moods = r.moods || [];
    await Reminders.save(r);
    if (key) localWords.add(key);
    result.added++;
  }

  // Whys: fill in empty ones; if both have text, keep the most recently edited.
  for (const w of data.whys || []) {
    const mine = await Whys.get(w.areaId);
    const mineEmpty = !mine || !(mine.text || '').trim();
    if (!(w.text || '').trim()) continue;
    if (mineEmpty || (mine.text !== w.text && (w.updatedAt || 0) > (mine.updatedAt || 0))) {
      await DB.put('whys', w);
      result.whys++;
    }
  }

  // Settings: add any areas I don't have; keep my own versions of the ones I do.
  const incomingSettings = Object.fromEntries((data.settings || []).map(s => [s.key, s.value]));
  if (Array.isArray(incomingSettings.areas)) {
    const areas = await getAreas();
    const ids = new Set(areas.map(a => a.id));
    incomingSettings.areas.forEach(a => { if (!ids.has(a.id)) areas.push(a); });
    await Settings.set('areas', areas);
  }
  if (incomingSettings.trustedPerson && !(await Settings.get('trustedPerson', null))) {
    await Settings.set('trustedPerson', incomingSettings.trustedPerson);
  }
  if (incomingSettings.setupDone) await Settings.set('setupDone', true);

  return result;
}

/* ---------- The Backup screen ---------- */
async function renderBackup(app) {
  const lastExport = await Settings.get('lastExport', null);
  const lastText = lastExport
    ? new Date(lastExport).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' })
    : 'Never';
  const canShareFiles = Boolean(navigator.canShare);

  app.innerHTML = `
    ${topBar('Backup')}
    <p class="help">Everything lives only on this phone. Now and then, export a backup and keep the file somewhere safe, like Google Drive or an email to yourself.</p>
    <p class="backup-date">Last export: <strong>${esc(lastText)}</strong></p>
    <button class="btn primary" id="export">Export backup</button>
    ${canShareFiles ? '<button class="btn quiet" id="share" style="width:100%;margin-top:6px">Send the backup to an app instead</button>' : ''}

    <p class="label" style="margin-top:40px">Restore</p>
    <p class="help">Adds everything from a backup file that isn't already here. Nothing is deleted.</p>
    <button class="btn" id="import" style="width:100%">Import a backup file</button>
    <input type="file" id="import-file" hidden>
    <p class="help" id="import-result" style="margin-top:16px"></p>`;

  async function makeFile() {
    const json = JSON.stringify(await buildBackup());
    return new File([json], backupFileName(), { type: 'application/json' });
  }
  async function markExported() {
    await Settings.set('lastExport', Date.now());
    toast('Backup exported.');
    renderBackup(app);
  }

  $('#export', app).addEventListener('click', async () => {
    const file = await makeFile();
    const url = URL.createObjectURL(file);
    const link = document.createElement('a');
    link.href = url;
    link.download = file.name;
    document.body.appendChild(link);
    link.click();
    link.remove();
    setTimeout(() => URL.revokeObjectURL(url), 10000);
    await markExported();
  });

  const shareBtn = $('#share', app);
  if (shareBtn) {
    shareBtn.addEventListener('click', async () => {
      const file = await makeFile();
      if (!navigator.canShare({ files: [file] })) { toast('Sharing files is not available here.'); return; }
      try {
        await navigator.share({ files: [file], title: 'Temper backup' });
        await markExported();
      } catch (err) { /* closed the share sheet: nothing to do */ }
    });
  }

  const fileInput = $('#import-file', app);
  $('#import', app).addEventListener('click', () => fileInput.click());
  fileInput.addEventListener('change', async () => {
    const file = fileInput.files[0];
    fileInput.value = '';
    if (!file) return;
    const out = $('#import-result', app);
    out.textContent = 'Restoring…';
    try {
      const data = JSON.parse(await file.text());
      const r = await importBackup(data);
      out.textContent = `Restored ${r.added} reminder${r.added === 1 ? '' : 's'} and ${r.whys} Why${r.whys === 1 ? '' : 's'}.`
        + (r.alreadyHere ? ` ${r.alreadyHere} ${r.alreadyHere === 1 ? 'was' : 'were'} already here.` : '');
    } catch (err) {
      out.textContent = err instanceof SyntaxError ? "That file doesn't look like a Temper backup." : err.message;
    }
  });
}
