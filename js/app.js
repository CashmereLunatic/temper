/* Temper — decides which screen to show.
   The part of the address after "#/" names the screen, e.g. "#/library" or "#/edit/abc123". */

const SCREENS = {
  '':         renderHome,
  'add':      renderAdd,
  'share':    renderShare,
  'edit':     renderEdit,
  'library':  renderLibrary,
  'rescue':   renderRescue,
  'whys':     renderWhys,
  'why':      renderWhyEdit,
  'setup':    renderSetup,
  'settings': renderSettings,
  'backup':   renderBackup,
};

// Back arrow: go to the previous screen if there is one inside the app, otherwise Home.
let movedWithinApp = false;
function goBack() {
  if (movedWithinApp) history.back();
  else location.replace('#/');
}

async function showScreen() {
  releasePictureUrls();
  const [name, param] = location.hash.replace(/^#\/?/, '').split('/');
  const render = SCREENS[name] || renderHome;
  const app = $('#app');
  app.innerHTML = '';
  window.scrollTo(0, 0);
  try {
    await render(app, param ? decodeURIComponent(param) : undefined);
  } catch (err) {
    console.error(err);
    app.innerHTML = `${topBar('Something went wrong')}<p class="later">${esc(err.message)}</p>`;
  }
}

window.addEventListener('hashchange', () => { movedWithinApp = true; showScreen(); });
document.addEventListener('click', e => {
  if (e.target.closest('[data-back]')) goBack();
});

// On the very first launch, opening the app goes to the guided setup.
async function start() {
  const setupDone = await Settings.get('setupDone', false);
  const atHome = location.hash.replace(/^#\/?/, '') === '';
  if (!setupDone && atHome) location.replace('#/setup');   // this triggers showScreen
  else showScreen();
}
start();

// Turn on the offline helper (sw.js).
if ('serviceWorker' in navigator) {
  navigator.serviceWorker.register('./sw.js').catch(err => console.error('Offline support failed:', err));
}
