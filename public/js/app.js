// Page frame, navigation and routing.
import { state, api, html, show, $, formDialog, toast, logo, time } from './core.js';
import { icon } from './icons.js';
import { setUpSearch } from './search.js';
import { loadDirectory } from './visuals.js';

// Each page is one file in js/pages, loaded when it is opened.
const menu = [
  ['Overview', [['dashboard', 'Dashboard'], ['map', 'Live map']]],
  ['Vessels and owners', [['vessels', 'Vessels'], ['companies', 'Companies'], ['ownership', 'Ownership']]],
  ['Detection', [['gaps', 'Signal gaps'], ['encounters', 'Encounters'], ['zones', 'Protected zones'], ['ports', 'Ports and visits'], ['import', 'Position data']]],
  ['Enforcement', [['alerts', 'Alerts'], ['inspections', 'Inspections'], ['risk', 'Risk scores'], ['reports', 'Reports']]],
  ['Administration', [['users', 'Users', true], ['settings', 'Settings'], ['reference', 'Reference data']]],
];

let visit = 0;   // increases on every navigation, so a slow old page cannot overwrite a new one

function drawFrame() {
  const admin = state.user.role === 'Admin';
  const groups = menu.map(([group, links]) => [group, links.filter(([, , adminOnly]) => admin || !adminOnly)]);
  const initials = state.user.full_name.split(/\s+/).map((word) => word[0]).slice(0, 2).join('').toUpperCase();
  show($('#app'), html`<div class="frame">
    <aside class="side"><a class="brand" href="#/dashboard">${logo}VCMS</a>
      <nav aria-label="Main">${groups.map(([group, links]) => html`<p>${group}</p>
        ${links.map(([id, label]) => html`<a href="#/${id}" data-page="${id}">${icon(id)}${label}</a>`)}`)}</nav></aside>
    <div class="shade"></div>
    <div class="stage"><header class="topbar">
        <button class="btn menu-btn" aria-expanded="false" aria-label="Menu">${icon('menu')}</button>
        <div class="finder">${icon('search')}<input type="search" placeholder="Find a vessel or page" aria-label="Find a vessel or page" role="combobox" aria-expanded="false" aria-controls="found" autocomplete="off"><kbd>Ctrl K</kbd>
          <ul id="found" role="listbox" hidden></ul></div>
        <time class="clock" title="All times in VCMS are UTC"></time>
        <details class="me"><summary><span class="face" aria-hidden="true">${initials}</span><span class="who"><b>${state.user.full_name}</b>${state.user.role}</span></summary>
          <div><button id="password">Change password</button><button id="logout">Sign out</button></div></details>
      </header><main id="page" tabindex="-1"></main></div></div>`);

  const side = $('.side');
  const openMenu = (open) => {
    side.classList.toggle('open', open);
    $('.menu-btn').setAttribute('aria-expanded', open);
  };
  $('.menu-btn').onclick = () => openMenu(!side.classList.contains('open'));
  $('.shade').onclick = () => openMenu(false);
  setUpSearch($('.finder'), groups.flatMap(([, links]) => links));
  tick();
  $('#logout').onclick = async () => {
    await api('/auth/logout', { method: 'POST' }).catch(() => {});
    state.user = null;
    start();
  };
  $('#password').onclick = () => formDialog({
    title: 'Change password',
    submit: 'Change password',
    fields: [
      { name: 'current', label: 'Current password', type: 'password', required: true, full: true, autocomplete: 'current-password' },
      { name: 'password', label: 'New password', type: 'password', required: true, full: true, autocomplete: 'new-password', help: 'At least 8 characters, with a letter and a number.' },
    ],
    onSubmit: async (values) => {
      await api('/auth/password', { method: 'POST', body: values });
      toast('Password changed');
    },
  });
}

function tick() {
  const clock = $('.clock');
  if (clock) clock.textContent = `${time(new Date().toISOString())} UTC`;
}
setInterval(tick, 10000);
document.addEventListener('click', (e) => {
  const account = $('.me[open]');
  if (account && !e.target.closest('.me summary')) account.open = false;
});

// Number of open alerts, next to "Alerts" in the menu
async function countAlerts() {
  const rows = await api('/alerts').catch(() => []);
  const link = $('.side [data-page=alerts]');
  if (!link) return;
  $('.pill', link)?.remove();
  const open = rows.filter((r) => r.status === 'Open').length;
  if (open) link.insertAdjacentHTML('beforeend', String(html`<span class="pill" title="${open} open alerts">${open}</span>`));
}

async function openPage() {
  if (!state.user) return;
  const [path, search] = location.hash.replace(/^#\/?/, '').split('?');
  const [name = 'dashboard', id] = path ? path.split('/') : [];
  const known = menu.some(([, links]) => links.some(([page]) => page === name));
  const current = ++visit;

  document.querySelectorAll('.side nav a').forEach((link) => {
    if (link.dataset.page === name) link.setAttribute('aria-current', 'page');
    else link.removeAttribute('aria-current');
  });
  $('.side').classList.remove('open');
  $('.menu-btn').setAttribute('aria-expanded', 'false');
  countAlerts();

  const page = document.createElement('div');
  page.className = 'page';
  show(page, html`<div class="loading" role="status" aria-label="Loading"><i></i><i></i><i></i></div>`);
  $('#page').replaceChildren(page);
  window.scrollTo(0, 0);
  if (!known) {
    show(page, html`<div class="panel empty">This page does not exist. <a href="#/dashboard">Go to the dashboard</a></div>`);
    return;
  }
  try {
    const file = name === 'vessels' && id ? 'vessel-detail' : name;
    const [module] = await Promise.all([import(`./pages/${file}.js`).catch((error) => {
      console.error(error);
      throw new Error('This part of the project is not installed yet, or its page file has an error.');
    }), loadDirectory()]);
    if (current !== visit) return;
    await module.default(page, { id, search: new URLSearchParams(search), reload: openPage });
  } catch (error) {
    if (current === visit) show(page, html`<div class="error-box" role="alert">${error.message}</div>`);
  }
}

async function start() {
  if (!state.user) {
    const login = await import('./pages/login.js');
    await login.default($('#app'), (user) => {
      state.user = user;
      start();
    });
    return;
  }
  drawFrame();
  openPage();
}

window.addEventListener('hashchange', openPage);
window.addEventListener('signed-out', () => {
  toast('Your session has ended. Please sign in again.', true);
  start();
});

state.user = await api('/auth/me').catch(() => null);
start();
