// Search box in the top bar: finds vessels and pages. Ctrl+K puts the cursor in it.
import { html, show, $, api } from './core.js';

export function setUpSearch(box, pages) {
  const input = $('input', box);
  const list = $('ul', box);
  let vessels = null;
  let marked = 0;

  const close = () => { list.hidden = true; input.setAttribute('aria-expanded', 'false'); input.removeAttribute('aria-activedescendant'); };
  function mark(index) {
    const items = list.querySelectorAll('[role=option]');
    if (!items.length) return;
    marked = (index + items.length) % items.length;
    items.forEach((item, i) => item.setAttribute('aria-selected', i === marked));
    items[marked].scrollIntoView({ block: 'nearest' });
    input.setAttribute('aria-activedescendant', items[marked].id);
  }
  function find() {
    const text = input.value.trim().toLowerCase();
    if (!text) { close(); return; }
    const found = [
      ...(vessels || []).filter((v) => `${v.name} ${v.imo_number} ${v.mmsi}`.toLowerCase().includes(text)).slice(0, 6)
        .map((v) => ({ href: `#/vessels/${v.vessel_id}`, title: v.name, about: `${v.type_name}, IMO ${v.imo_number}` })),
      ...pages.filter(([, title]) => title.toLowerCase().includes(text)).slice(0, 4).map(([id, title]) => ({ href: `#/${id}`, title, about: 'Page' })),
    ];
    show(list, found.length ? found.map((f, i) => html`<li role="option" id="found-${i}" data-href="${f.href}"><b>${f.title}</b><small>${f.about}</small></li>`)
      : html`<li class="none">No vessel or page matches "${input.value.trim()}".</li>`);
    list.hidden = false;
    input.setAttribute('aria-expanded', 'true');
    mark(0);
  }
  function open(item) {
    if (!item?.dataset.href) return;
    location.hash = item.dataset.href;
    input.value = '';
    close();
    input.blur();
  }

  input.addEventListener('focus', async () => {
    vessels = await api('/vessels').catch(() => []);   // always the newest list
    if (input.value) find();
  });
  input.addEventListener('input', find);
  input.addEventListener('blur', close);
  input.addEventListener('keydown', (e) => {
    if (e.key === 'ArrowDown') { e.preventDefault(); mark(marked + 1); }
    if (e.key === 'ArrowUp') { e.preventDefault(); mark(marked - 1); }
    if (e.key === 'Enter' && !list.hidden) open(list.querySelectorAll('[role=option]')[marked]);
    if (e.key === 'Escape') close();
  });
  list.addEventListener('mousedown', (e) => { e.preventDefault(); open(e.target.closest('li')); });
}
document.addEventListener('keydown', (e) => {
  if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k' && $('.finder input') && !$('dialog')) {
    e.preventDefault();
    $('.finder input').focus();
  }
});
