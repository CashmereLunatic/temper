/* Temper — guided setup. Asks a few questions per area, one at a time,
   and saves the answers as that area's Why.
   Runs by itself on first launch; can be rerun from My Whys or Settings.
   "#/setup" asks about every area, "#/setup/fitness" only about one. */

const WHY_QUESTIONS = {
  fitness: [
    'Why did I start?',
    'How did I feel at my starting point?',
    'How do I want to feel and look in 2 years?',
    'What does quitting cost me?',
  ],
  faith: [
    'What does prayer give me that nothing else does?',
    'How are my days when I pray, compared to when I skip?',
    'What kind of relationship with God do I want?',
  ],
  mental: [
    'What does scrolling actually give me?',
    'What helped the last time I was low?',
    'What would I tell a friend who felt like I do now?',
  ],
};
// For any area added later.
const GENERIC_QUESTIONS = [
  'Why does this matter to me?',
  'What does neglecting it cost me?',
  'Who do I become if I keep at it?',
];

function questionsFor(area) {
  return WHY_QUESTIONS[area.id] || GENERIC_QUESTIONS;
}

async function renderSetup(app, onlyAreaId) {
  const allAreas = await getAreas();
  const areas = onlyAreaId ? allAreas.filter(a => a.id === onlyAreaId) : allAreas;
  const firstTime = !(await Settings.get('setupDone', false));

  // One step per question, across all the areas being asked about.
  const steps = [];
  areas.forEach(area => questionsFor(area).forEach((question, i) => steps.push({ area, question, i })));
  const answers = {};   // areaId → list of answers
  let index = 0;

  showIntro();

  function showIntro() {
    const heading = firstTime ? 'Welcome.' : (onlyAreaId ? areas[0].name : 'Your Whys');
    const note = firstTime
      ? 'On a good day, write to the version of you who will need it.<br>A few questions per area. Answer in your own words, or skip any of them.'
      : 'Your answers will replace what you wrote before for that area.<br>Leave every question of an area blank to keep it as it is.';
    app.innerHTML = `
      <section class="rescue">
        <div class="rescue-body center">
          <p class="setup-title">${esc(heading)}</p>
          <p class="end-calm">${note}</p>
        </div>
        <div class="card-foot">
          <button class="btn primary" id="begin">Begin</button>
          <button class="btn quiet" id="skip">${firstTime ? 'Skip for now' : 'Cancel'}</button>
          ${firstTime ? '<a class="btn quiet link-btn" href="#/backup">Restore from a backup</a>' : ''}
        </div>
      </section>`;
    $('#begin', app).addEventListener('click', () => {
      if (!steps.length) return finish();
      index = 0;
      showQuestion();
    });
    $('#skip', app).addEventListener('click', leave);
  }

  function showQuestion() {
    const step = steps[index];
    const areaSteps = steps.filter(s => s.area === step.area);
    const previous = (answers[step.area.id] || [])[step.i] || '';
    app.innerHTML = `
      <section class="rescue">
        <div class="rescue-top">
          <button class="icon-btn" id="close" aria-label="Stop setup">${ICONS.close}</button>
          <span class="kicker" style="margin:0">${esc(step.area.name)} · ${step.i + 1} of ${areaSteps.length}</span>
          <span class="icon-spacer"></span>
        </div>
        <div class="rescue-body">
          <h2 class="rescue-q">${esc(step.question)}</h2>
          <textarea class="field setup-answer" id="answer" placeholder="In my own words…">${esc(previous)}</textarea>
        </div>
        <div class="card-foot">
          <button class="btn primary" id="next">${index === steps.length - 1 ? 'Finish' : 'Next'}</button>
          ${index > 0 ? '<button class="btn quiet" id="back">Back</button>' : ''}
        </div>
      </section>`;

    const answerEl = $('#answer', app);
    answerEl.focus();
    const keep = () => {
      answers[step.area.id] = answers[step.area.id] || [];
      answers[step.area.id][step.i] = answerEl.value.trim();
    };

    $('#next', app).addEventListener('click', async () => {
      keep();
      const nextStep = steps[index + 1];
      if (!nextStep || nextStep.area !== step.area) await saveArea(step.area);
      if (nextStep) { index++; showQuestion(); }
      else finish();
    });
    const back = $('#back', app);
    if (back) back.addEventListener('click', () => { keep(); index--; showQuestion(); });
    $('#close', app).addEventListener('click', async () => {
      keep();
      await saveArea(step.area);   // keep what was written for this area so far
      leave();
    });
  }

  // Turns the answers into one Why text: each question followed by its answer.
  async function saveArea(area) {
    const list = answers[area.id] || [];
    const parts = questionsFor(area)
      .map((q, i) => list[i] ? `${q}\n${list[i]}` : '')
      .filter(Boolean);
    if (parts.length) await Whys.save(area.id, parts.join('\n\n'));
  }

  async function finish() {
    await Settings.set('setupDone', true);
    app.innerHTML = `
      <section class="rescue end">
        <div class="rescue-body center">
          <p class="setup-title">Saved.</p>
          <p class="end-calm">It will be here on the hard days.</p>
        </div>
        <div class="card-foot"><button class="btn quiet" id="ok">Close</button></div>
      </section>`;
    $('#ok', app).addEventListener('click', leave);
  }

  async function leave() {
    await Settings.set('setupDone', true);
    if (firstTime) location.replace('#/');
    else goBack();
  }
}
