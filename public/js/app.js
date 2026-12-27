// Page frame, navigation and routing.
import { state, api, html, show, $, formDialog, toast, logo } from './core.js';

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
  show($('#app'), html`<div class="frame">
    <header class="side"><a class="brand" href="#/dashboard">${logo}VCMS</a>
      <button class="btn small menu-btn" aria-expanded="false">Menu</button>
      <nav aria-label="Main">${menu.map(([group, links]) => html`<p>${group}</p>
        ${links.filter(([, , adminOnly]) => admin || !adminOnly).map(([id, label]) => html`<a href="#/${id}" data-page="${id}">${label}</a>`)}`)}</nav>
      <div class="me"><b>${state.user.full_name}</b>${state.user.role}<br>
        <button class="linkish" id="password">Password</button><button class="linkish" id="logout">Sign out</button></div>
    </header><main id="page" tabindex="-1"></main></div>`);

  const side = $('.side');
  $('.menu-btn').onclick = (e) => {
    side.classList.toggle('open');
    e.target.setAttribute('aria-expanded', side.classList.contains('open'));
  };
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

  const page = document.createElement('div');
  show(page, html`<p class="empty">Loading</p>`);
  $('#page').replaceChildren(page);
  window.scrollTo(0, 0);
  if (!known) {
    show(page, html`<div class="panel empty">This page does not exist. <a href="#/dashboard">Go to the dashboard</a></div>`);
    return;
  }
  try {
    const file = name === 'vessels' && id ? 'vessel-detail' : name;
    const module = await import(`./pages/${file}.js`).catch((error) => {
      console.error(error);
      throw new Error('This part of the project is not installed yet, or its page file has an error.');
    });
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
