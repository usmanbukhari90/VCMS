import { html, show, $, api, logo } from '../core.js';
import { icon } from '../icons.js';
import { createOcean } from '../ocean.js';

const label = (id, name) => html`<div class="ais" id="${id}" hidden><i></i><span><b>${name}</b><small></small></span></div>`;

export default async function login(root, onSignedIn) {
  let creating = false;
  let ocean = null;

  show(root, html`<div class="login">
    <div class="sea" aria-hidden="true"><canvas></canvas>${label('near', 'MV Indus Carrier')}${label('far', 'MT Gulf Horizon')}
      <div class="gulls">${[0, 1, 2, 3, 4].map((i) => html`<svg viewBox="0 0 40 16" style="--i:${i}"><path d="M2 5Q12 1 20 9Q28 1 38 5"/></svg>`)}</div></div>
    <div class="story"><p>Some ships switch off their trackers. <span>We find out where they were, who they met and who owns them.</span></p>
      <ul>${[['map', 'Follow every ship on a live map'], ['gaps', 'Notice when a tracker goes silent'], ['ownership', 'Trace the real owner behind a ship']].map(([name, text]) => html`<li>${icon(name)}${text}</li>`)}</ul></div>
    <main class="card"><span class="brand">${logo}VCMS</span><div id="form"></div></main></div>`);

  // The far ship goes silent for a while, again and again: this is what VCMS detects.
  function placeLabels({ near, far, seconds }) {
    const silent = seconds % 16 > 7;
    for (const [id, spot, text] of [['near', near, 'Tracker on, 14.2 knots'],
      ['far', far, silent ? `Tracker off for ${Math.floor(seconds % 16) - 6} h` : 'Tracker on, 11.6 knots']]) {
      const element = $(`#${id}`);
      if (!element) return;
      element.hidden = seconds < 1.6;
      element.style.transform = `translate(${spot.x}px, ${spot.y}px)`;
      element.classList.toggle('off', id === 'far' && silent);
      const small = $('small', element);
      if (small.textContent !== text) small.textContent = text;
    }
  }
  createOcean($('.sea canvas'), {
    near: { type: 'Container Ship', name: 'MV Indus Carrier' },
    far: { type: 'Oil Tanker', name: 'MT Gulf Horizon' },
  }, placeLabels).then((result) => { ocean = result; }).catch(console.error);

  function draw() {
    show($('#form'), html`<h1>${creating ? 'Create an account' : 'Vessel Compliance Monitoring System'}</h1>
      <p class="about">${creating ? 'New accounts can view everything. An administrator can give you more rights.' : 'Sign in to see the fleet.'}</p>
      <form novalidate>
        ${creating && html`<label>Full name<input name="full_name" autocomplete="name"></label>`}
        <label>Username<input name="username" autocomplete="username" autocapitalize="none" spellcheck="false"></label>
        <label>Password<span class="reveal"><input name="password" type="password" autocomplete="${creating ? 'new-password' : 'current-password'}">
          <button type="button" aria-pressed="false">Show</button></span>
          ${creating && html`<small>At least 8 characters, with a letter and a number.</small>`}</label>
        <div class="error-box" role="alert" hidden></div>
        <button class="btn primary big">${creating ? 'Create account' : 'Sign in'}</button>
        <p class="switch">${creating ? 'Already registered?' : 'No account yet?'} <button type="button" class="linkish">${creating ? 'Sign in' : 'Create an account'}</button></p>
      </form>`);
    const form = $('#form form');
    form.elements[0].focus({ preventScroll: true });
    $('.linkish', form).onclick = () => { creating = !creating; draw(); };
    $('.reveal button', form).onclick = (e) => {
      const hidden = form.password.type === 'password';
      form.password.type = hidden ? 'text' : 'password';
      e.target.textContent = hidden ? 'Hide' : 'Show';
      e.target.setAttribute('aria-pressed', hidden);
    };
    form.onsubmit = async (e) => {
      e.preventDefault();
      const button = $('.primary', form);
      const text = button.textContent;
      button.disabled = true;
      button.textContent = 'Checking…';
      try {
        const user = await api(creating ? '/auth/register' : '/auth/login', { method: 'POST', body: Object.fromEntries(new FormData(form)) });
        $('.login').classList.add('leaving');
        await ocean?.dive();
        onSignedIn(user);
      } catch (error) {
        const box = $('.error-box', form);
        box.textContent = error.message;
        box.hidden = false;
        button.disabled = false;
        button.textContent = text;
      }
    };
  }
  draw();
}
