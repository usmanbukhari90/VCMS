// Window with a real photo of a port, what it is, and the ships in it.
import { html, api, viewDialog, time, position, hours } from './core.js';
import { flag, shipCell } from './visuals.js';
import { portPhotos } from './port-photos.js';

export const portPicture = (name, credit = false) => {
  const photo = portPhotos[name];
  return photo ? html`<figure class="port-photo"><img src="/img/ports/${photo.file}" alt="${photo.about}" loading="lazy">
    ${credit && html`<figcaption>${photo.about}. Photo: <a href="${photo.page}" target="_blank" rel="noreferrer">${photo.by}</a>, ${photo.license}, Wikimedia Commons</figcaption>`}</figure>`
    : html`<figure class="port-photo none"><span>No photo of this port yet</span></figure>`;
};

export async function openPort({ port_id: id }) {
  const [ports, visits] = await Promise.all([api('/ports'), api('/port-visits')]);
  const port = ports.find((p) => p.port_id === id);
  const here = visits.filter((v) => v.port_id === id);
  const inPort = here.filter((v) => !v.departure_time);
  viewDialog(html`${portPicture(port.name, true)}<div class="view-body"><h2>${flag(port.country)} Port of ${port.name}</h2>
    <p class="hint">${port.country}, at ${position(port.latitude, port.longitude)}</p>${port.description && html`<p>${port.description}</p>`}
    <h3>In port now</h3>${inPort.length ? html`<div class="pick-list">${inPort.map((v) => html`<div>${shipCell(v.vessel_id, v.vessel_name)}<span class="hint">since ${time(v.arrival_time)}</span></div>`)}</div>` : html`<p class="hint">No monitored ship is here at the moment.</p>`}
    <h3>Last visits</h3>${here.length > inPort.length ? html`<div class="pick-list">${here.filter((v) => v.departure_time).slice(0, 5).map((v) => html`<div>${shipCell(v.vessel_id, v.vessel_name)}<span class="hint">${time(v.arrival_time)}<br>${hours(v.hours)}</span></div>`)}</div>` : html`<p class="hint">No earlier visits.</p>`}</div>`, 'wide');
}
