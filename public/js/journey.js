// The story of a ship: positions between two pings, and everything that happened
// on the way (ports, silent trackers, meetings, protected zones) in one list.
import { html, time } from './core.js';
import { icon } from './icons.js';
import { flag, zoneSign } from './visuals.js';
import { encounterSign } from './map.js';

export const seconds = (text) => Date.parse(`${text.replace(' ', 'T')}Z`) / 1000;
export const clock = (t) => new Date(t * 1000).toISOString().replace('T', ' ').slice(0, 19);

// pings: [[time, latitude, longitude, heading], …] in order of time. limit: longest silence allowed, in seconds.
export function placeAt(pings, now, limit = Infinity, darkAtEnd = false) {
  let low = 0;                                   // binary search: last ping at or before "now"
  let high = pings.length;
  while (low < high) {
    const middle = (low + high) >> 1;
    if (pings[middle][0] <= now) low = middle + 1; else high = middle;
  }
  const a = pings[low - 1];
  if (!a) return null;
  const b = pings[low];
  // the replay knows whether silence follows, so a gap shows from its first hour
  const silent = now > a[0] && (b ? b[0] - a[0] > limit : darkAtEnd);
  if (!b || silent) return { lat: a[1], lon: a[2], heading: a[3], silent, moving: false, since: a[0] };
  const part = (now - a[0]) / (b[0] - a[0]);
  const moving = Math.hypot(b[1] - a[1], b[2] - a[2]) > 0.004;
  return { lat: a[1] + (b[1] - a[1]) * part, lon: a[2] + (b[2] - a[2]) * part, heading: moving ? b[3] : a[3], silent: false, moving, since: a[0] };
}

// data: { visits, gaps, encounters, incursions, ports }. pingsOf(id) gives the positions of a ship.
export function eventsOf(id, data, pingsOf) {
  const events = [];
  const add = (at, tone, picture, title, text, lat, lon) => {
    let place = lat === undefined ? placeAt(pingsOf(id) || [], seconds(at)) : { lat, lon };
    if (place) events.push({ vessel_id: id, t: seconds(at), at, tone, picture, title, text, lat: place.lat, lon: place.lon });
  };
  for (const v of data.visits.filter((r) => r.vessel_id === id)) {
    const port = data.ports.find((p) => p.port_id === v.port_id);
    if (!port) continue;
    add(v.arrival_time, 'port', icon('ports'), html`Arrived in ${port.name}`, html`${flag(port.country)} ${port.country}. ${v.departure_time ? `It stayed for ${v.hours} hours.` : 'It is still in port.'}`, port.latitude, port.longitude);
    if (v.departure_time) add(v.departure_time, 'port', icon('arrow'), html`Left ${port.name}`, html`${flag(port.country)} The ship goes back to sea.`, port.latitude, port.longitude);
  }
  for (const g of data.gaps.filter((r) => r.vessel_id === id)) {
    add(g.gap_start, 'bad', icon('gaps'), 'Tracker went silent', html`${g.zone_name ? html`Close to or inside <b>${g.zone_name}</b>. ` : ''}${g.gap_end ? `Nobody knew where the ship was for ${g.duration_hours} hours.` : 'It has not come back since.'}`, g.start_lat, g.start_lon);
    if (g.gap_end) add(g.gap_end, 'good', icon('signal'), 'Tracker is back on', `The ship is visible again after ${g.duration_hours} hours.`, g.end_lat, g.end_lon);
  }
  for (const e of data.encounters.filter((r) => r.vessel_a_id === id || r.vessel_b_id === id)) {
    const other = e.vessel_a_id === id ? e.vessel_b : e.vessel_a;
    add(e.start_time, e.signal_off_flag ? 'bad' : 'meet', encounterSign(e.signal_off_flag), html`Met ${other} at sea`, `They stayed together for ${e.duration_hours} hours. ${e.signal_off_flag ? 'A tracker was off, so goods may have changed ships in secret.' : 'Both trackers were on.'}`, e.latitude, e.longitude);
  }
  let last = {};
  for (const z of data.incursions.filter((r) => r.vessel_id === id).sort((a, b) => (a.first_seen < b.first_seen ? -1 : 1))) {
    const violation = Number(z.is_violation);
    const again = last.zone_id === z.zone_id && seconds(z.first_seen) - seconds(last.last_seen) < 864e2 && !(violation && !last.violation);
    last = { ...z, violation };
    if (!again) add(z.first_seen, violation ? 'bad' : 'zone', zoneSign(z.zone_type), html`Entered ${z.zone_name}`, violation ? `${z.zone_type}. This counts as a violation.` : `${z.zone_type}. Passing through is allowed.`);
  }
  return events.sort((a, b) => a.t - b.t);
}

export const eventItem = (e, i, name = '') => html`<li class="event ${e.tone}"><button type="button" data-event="${i}"><i>${e.picture}</i>
  <span><b>${name && html`${name}: `}${e.title}</b><small>${time(e.at)}</small><small>${e.text}</small></span></button></li>`;
export const eventPopup = (e, name) => String(html`<div class="event-popup ${e.tone}"><i>${e.picture}</i><div><small>${name}, ${time(e.at)}</small><b>${e.title}</b><p>${e.text}</p></div></div>`);
