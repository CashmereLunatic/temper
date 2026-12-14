/* Temper — the rescue flow behind "I need it now".
   Steps: choose → breathe (5 s) → your Why → 3–5 reminders → (talk to someone) → one small action → end. */

let rescueRun = 0;   // lets an old 5-second timer know it's been replaced

async function renderRescue(app) {
  const run = ++rescueRun;
  const [areas, reminders, whys, trusted] = await Promise.all([
    getAreas(), Reminders.all(), Whys.all(), Settings.get('trustedPerson', null),
  ]);

  let choice = null;       // { mood: 'sad' } or { area: 'fitness' }
  let steps = [];          // the cards to swipe through
  let index = 0;           // which card is showing
  let actionArea = null;   // whose small-action suggestions to offer
  const helped = new Set();

  const areaName = id => (areas.find(a => a.id === id) || {}).name || '';
  const stillHere = () => rescueRun === run && location.hash === '#/rescue';

  showChoice();

  /* ---------- a. How do you feel / what are you avoiding ---------- */
  function showChoice() {
    app.innerHTML = `
      <section class="rescue">
        ${rescueTop('')}
        <div class="rescue-body">
          <h2 class="rescue-q">How do you feel?</h2>
          <div class="options">${MOODS.map(m =>
            `<button class="option" data-mood="${m.id}">${esc(m.name)}</button>`).join('')}</div>
          <h2 class="rescue-q">Or what are you avoiding?</h2>
          <div class="options">${areas.map(a =>
            `<button class="option" data-area="${esc(a.id)}">${esc(a.name)}</button>`).join('')}</div>
        </div>
      </section>`;
    $('.rescue-body', app).addEventListener('click', e => {
      const btn = e.target.closest('.option');
      if (!btn) return;
      choice = btn.dataset.mood ? { mood: btn.dataset.mood } : { area: btn.dataset.area };
      buildSteps();
      showPause();
    });
  }

  /* ---------- Decide what to show ---------- */
  function buildSteps() {
    const areaIds = new Set(areas.map(a => a.id));
    const written = whys.filter(w => w.text && w.text.trim() && areaIds.has(w.areaId));

    // c. The Why: the chosen area's, or a random one if a mood was chosen.
    let why = null;
    if (choice.area) why = written.find(w => w.areaId === choice.area) || null;
    else if (written.length) why = written[Math.floor(Math.random() * written.length)];

    // d. Reminders: matching ones first, topped up with others if there are fewer than 3.
    const fits = r => choice.area ? r.areas.includes(choice.area) : r.moods.includes(choice.mood);
    const matching = reminders.filter(fits);
    let picked = pickReminders(matching, Math.min(5, matching.length));
    if (picked.length < 3) {
      picked = picked.concat(pickReminders(reminders.filter(r => !fits(r)), 3 - picked.length));
    }
    const fewMatches = matching.length < 3;

    // Which area's small actions to suggest at the end: the chosen area, or for a mood,
    // the area I most often tag on reminders for that mood (then the Why's area).
    actionArea = areas.find(a => a.id === choice.area)
      || areas.find(a => a.id === mostCommonArea(matching))
      || (why && areas.find(a => a.id === why.areaId))
      || areas[0];

    steps = [];
    if (why) steps.push({ kind: 'why', why });
    picked.forEach((r, i) => steps.push({ kind: 'reminder', reminder: r, fewNote: fewMatches && i === picked.length - 1 }));
    if (picked.length === 0) steps.push({ kind: 'empty' });
    // g. After Sad or Overwhelmed: offer to call the trusted person, if one is set.
    if ((choice.mood === 'sad' || choice.mood === 'overwhelmed') && trusted && trusted.name && trusted.phone) {
      steps.push({ kind: 'talk' });
    }
  }

  /* ---------- b. Breathe ---------- */
  function showPause() {
    app.innerHTML = `
      <section class="rescue pause">
        <div class="breathe-circle"></div>
        <p class="breathe-word">Breathe.</p>
      </section>`;
    setTimeout(() => { if (stillHere()) { index = 0; showCard(); } }, 5000);
  }

  /* ---------- c–e, g. One card per screen; tap or swipe for the next ---------- */
  function showCard() {
    const step = steps[index];
    let body = '';
    let foot = '';

    if (step.kind === 'why') {
      body = `<p class="kicker">My why · ${esc(areaName(step.why.areaId))}</p>
              <div class="why-text">${esc(step.why.text)}</div>`;
    }

    if (step.kind === 'reminder') {
      const r = step.reminder;
      const long = (r.text || '').length > 180;
      body = `
        ${r.image ? `<img class="card-img" src="${pictureUrl(r.image)}" alt="">` : ''}
        ${r.text ? `<p class="card-text ${long ? 'long' : ''}">${esc(r.text)}</p>` : ''}
        ${r.source ? `<p class="card-source">— ${esc(r.source)}</p>` : ''}
        ${step.fewNote ? `<p class="few-note">Not many reminders for this yet. On a good day, add a few more.</p>` : ''}`;
      foot = helped.has(r.id)
        ? `<button class="btn quiet" disabled>Glad it helped</button>`
        : `<button class="btn" id="helped">This helped</button>`;
      // Remember when it was last shown, so it rests for a while next time.
      if (!step.marked) {
        step.marked = true;
        r.lastShownAt = Date.now();
        Reminders.save(r);
      }
    }

    if (step.kind === 'empty') {
      body = `<p class="card-text">Nothing saved here yet.</p>
              <p class="few-note">On a good day, tap + on the home screen and write to the version of you reading this.</p>`;
    }

    if (step.kind === 'talk') {
      const phone = trusted.phone.replace(/[^\d+]/g, '');
      body = `<p class="card-text">Talk to ${esc(trusted.name)}.</p>
              <p class="few-note">You don't have to carry this alone.</p>`;
      foot = `<a class="btn primary call" href="tel:${esc(phone)}">Call ${esc(trusted.name)}</a>`;
    }

    const last = index === steps.length - 1;
    app.innerHTML = `
      <section class="rescue">
        ${rescueTop(dots())}
        <div class="card" id="card"><div class="card-inner">${body}</div></div>
        <div class="card-foot">
          ${foot}
          <p class="hint">${last ? 'Tap to continue' : 'Tap or swipe for next'}</p>
        </div>
      </section>`;

    const helpedBtn = $('#helped', app);
    if (helpedBtn) {
      helpedBtn.addEventListener('click', () => {
        const r = step.reminder;
        r.helpfulCount = (r.helpfulCount || 0) + 1;
        Reminders.save(r);
        helped.add(r.id);
        helpedBtn.outerHTML = `<button class="btn quiet" disabled>Glad it helped</button>`;
      });
    }

    // Tapping the card (not a button) goes forward.
    $('#card', app).addEventListener('click', e => {
      if (e.target.closest('button, a')) return;
      next();
    });
    // Swiping left goes forward, right goes back.
    const section = $('.rescue', app);
    let startX = null, startY = null;
    section.addEventListener('touchstart', e => { startX = e.touches[0].clientX; startY = e.touches[0].clientY; }, { passive: true });
    section.addEventListener('touchend', e => {
      if (startX === null) return;
      const dx = e.changedTouches[0].clientX - startX;
      const dy = e.changedTouches[0].clientY - startY;
      startX = null;
      if (Math.abs(dx) < 50 || Math.abs(dx) < Math.abs(dy)) return;
      if (dx < 0) next(); else previous();
    });
  }

  function next() {
    if (index < steps.length - 1) { index++; showCard(); }
    else showAction();
  }
  function previous() {
    if (index > 0) { index--; showCard(); }
  }
  function dots() {
    return `<div class="dots">${steps.map((_, i) => `<span class="${i === index ? 'on' : ''}"></span>`).join('')}</div>`;
  }

  /* ---------- f. One small action ---------- */
  function showAction() {
    const suggestions = actionArea ? actionArea.actions : [];
    let chosen = null;
    app.innerHTML = `
      <section class="rescue">
        ${rescueTop('')}
        <div class="rescue-body">
          <h2 class="rescue-q">One small action right now?</h2>
          <div class="options single" id="acts">
            ${suggestions.map(a => `<button class="option" aria-pressed="false">${esc(a)}</button>`).join('')}
            <button class="option own" id="own-btn" aria-pressed="false">Write my own</button>
          </div>
          <input class="field" id="own" placeholder="My small action" hidden>
        </div>
        <div class="card-foot"><button class="btn primary" id="done">Done</button></div>
      </section>`;

    const ownInput = $('#own', app);
    $('#acts', app).addEventListener('click', e => {
      const btn = e.target.closest('.option');
      if (!btn) return;
      $$('.option', app).forEach(b => b.setAttribute('aria-pressed', b === btn));
      if (btn.id === 'own-btn') {
        chosen = null;
        ownInput.hidden = false;
        ownInput.focus();
      } else {
        chosen = btn.textContent;
        ownInput.hidden = true;
      }
    });
    $('#done', app).addEventListener('click', () => {
      const own = ownInput.hidden ? '' : ownInput.value.trim();
      showEnd(own || chosen);
    });
  }

  /* ---------- Calm ending (no way into the Library from here) ---------- */
  function showEnd(action) {
    app.innerHTML = `
      <section class="rescue end">
        <div class="rescue-body center">
          ${action ? `<p class="kicker">Now</p><p class="end-action">${esc(action)}</p>` : ''}
          <p class="end-calm">That's enough for now.<br>Go gently.</p>
        </div>
        <div class="card-foot"><button class="btn quiet" data-back>Close</button></div>
      </section>`;
  }
}

// Top row of every rescue screen: a close button and (optionally) progress dots.
function rescueTop(middle) {
  return `<div class="rescue-top">
    <button class="icon-btn" data-back aria-label="Close">${ICONS.close}</button>
    ${middle}
    <span class="icon-spacer"></span>
  </div>`;
}

/* ---------- Choosing reminders ----------
   A random pick where some reminders are more likely than others:
   - each "This helped" makes it more likely (up to a limit),
   - something shown in the last 3 days is much less likely, in the last 2 weeks somewhat less. */
function reminderWeight(r, now) {
  let weight = 1 + Math.min(r.helpfulCount || 0, 10) * 0.5;
  if (r.lastShownAt) {
    const days = (now - r.lastShownAt) / 86400000;
    if (days < 3) weight *= 0.1;
    else if (days < 14) weight *= 0.4;
  }
  return weight;
}

function pickReminders(list, count) {
  const now = Date.now();
  const pool = list.map(r => ({ r, w: reminderWeight(r, now) }));
  const picked = [];
  while (picked.length < count && pool.length) {
    const total = pool.reduce((sum, p) => sum + p.w, 0);
    let roll = Math.random() * total;
    let i = 0;
    while (i < pool.length - 1 && roll > pool[i].w) { roll -= pool[i].w; i++; }
    picked.push(pool.splice(i, 1)[0].r);
  }
  return picked;
}

function mostCommonArea(reminders) {
  const counts = {};
  reminders.forEach(r => r.areas.forEach(id => { counts[id] = (counts[id] || 0) + 1; }));
  return Object.keys(counts).sort((a, b) => counts[b] - counts[a])[0];
}
