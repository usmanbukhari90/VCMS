import { html, show, $, api, logo } from '../core.js';

export default async function login(root, onSignedIn) {
  let creating = false;

  show(root, html`<div class="login"><div class="map" aria-hidden="true"></div><main class="card">
    <span class="brand">${logo}VCMS</span><div id="form"></div></main></div>`);
  import('../map.js').then(({ createMap }) => createMap($('.login .map'), {
    zoomControl: false, dragging: false, scrollWheelZoom: false, doubleClickZoom: false, keyboard: false,
  })).catch(() => {});

  function draw() {
    show($('#form'), html`<h1>${creating ? 'Create an account' : 'Vessel Compliance Monitoring System'}</h1>
      <p class="hint" style="margin:8px 0 20px">${creating ? 'New accounts can view everything. An administrator can give you more rights.'
        : 'Find ships that switch off their trackers, meet at sea, or hide their owners.'}</p>
      <form novalidate>
        ${creating && html`<label>Full name<input name="full_name" autocomplete="name"></label>`}
        <label>Username<input name="username" autocomplete="username" autocapitalize="none"></label>
        <label>Password<input name="password" type="password" autocomplete="${creating ? 'new-password' : 'current-password'}">
          ${creating && html`<small>At least 8 characters, with a letter and a number.</small>`}</label>
        <div class="error-box" role="alert" hidden></div>
        <button class="btn primary">${creating ? 'Create account' : 'Sign in'}</button>
        <p>${creating ? 'Already registered?' : 'No account yet?'} <button type="button" class="linkish">${creating ? 'Sign in' : 'Create an account'}</button></p>
      </form>`);
    const form = $('#form form');
    form.elements[0].focus();
    $('.linkish', form).onclick = () => { creating = !creating; draw(); };
    form.onsubmit = async (e) => {
      e.preventDefault();
      const button = $('.primary', form);
      button.disabled = true;
      try {
        onSignedIn(await api(creating ? '/auth/register' : '/auth/login', { method: 'POST', body: Object.fromEntries(new FormData(form)) }));
      } catch (error) {
        const box = $('.error-box', form);
        box.textContent = error.message;
        box.hidden = false;
        button.disabled = false;
      }
    };
  }
  draw();
}
