import { html, show, $, api, time, badge } from '../core.js';
import { icon } from '../icons.js';
import { flag, shipPhoto, shipType, vesselOf } from '../visuals.js';
import { createMap, addZones, addPorts, addEncounters, addShip, addTrack, shipIcon, shipText, mapLegend, colors, L } from '../map.js';
import { placeAt, eventsOf, eventItem, eventPopup, seconds, clock } from '../journey.js';
import { shipView, shipFacts } from '../ship-card.js';

const speeds = [[1, '1 hour a second'], [3, '3 hours a second'], [8, '8 hours a second'], [24, '1 day a second']];

export default async function liveMap(page, { search }) {
  const [data, visits, gaps, incursions, settings] = await Promise.all([api('/map'), api('/port-visits'), api('/gaps'), api('/incursions'), api('/settings')]);
  const ships = data.vessels.map((v) => ({ ...vesselOf(v.vessel_id), ...v }));
  const story = { visits, gaps, incursions, encounters: data.encounters, ports: data.ports };
  const limit = settings.find((s) => s.setting_key === 'gap_threshold_hours').setting_value * 3600;

  show(page, html`<div class="live">
    <aside class="panel live-side"></aside>
    <section class="panel live-main"><div class="map-bar"><h1>Live map</h1>
        <label class="check"><input type="checkbox" id="routes">All routes</label>
        <label class="check"><input type="checkbox" id="show-encounters" checked>Encounters</label>
        <label class="check"><input type="checkbox" id="show-zones" checked>Zones</label>
        <label class="check"><input type="checkbox" id="show-ports" checked>Ports</label></div>
      <div class="map"></div>
      <div class="player"><button class="btn" id="back" aria-label="Previous event" title="Previous event">${icon('arrow')}</button>
        <button class="btn primary" id="play" disabled>Play</button>
        <button class="btn" id="next" aria-label="Next event" title="Next event">${icon('arrow')}</button>
        <div class="track-bar"><div class="ticks"></div><input type="range" id="slider" aria-label="Time" min="0" max="1" value="1" step="any" disabled></div>
        <output>Loading</output>
        <select id="speed" aria-label="Speed">${speeds.map(([hours, text]) => html`<option value="${hours}" ${hours === 3 ? 'selected' : ''}>${text}</option>`)}</select>
        <label class="check" id="stops-label"><input type="checkbox" id="stops" checked>Stop at events</label></div>
      ${mapLegend}</section></div>`);

  const map = createMap($('.map', page));
  const layers = { 'show-zones': addZones(map, data.zones), 'show-encounters': addEncounters(map, data.encounters), 'show-ports': addPorts(map, data.ports) };
  for (const [id, layer] of Object.entries(layers)) $(`#${id}`).onchange = (e) => (e.target.checked ? layer.addTo(map) : layer.remove());
  const markers = new Map(ships.map((v) => [v.vessel_id, addShip(map, v, () => select(v.vessel_id))]));

  // ---- Data for the replay ----
  const pings = new Map(ships.map((v) => [v.vessel_id, []]));          // the last 30 days of all ships
  const tracks = new Map();                                             // the whole history of ships that were selected
  const rows = await api('/map/replay');
  if (!page.isConnected) return;
  rows.forEach(([id, ...ping]) => pings.get(id)?.push(ping));
  const allEvents = ships.flatMap((v) => eventsOf(v.vessel_id, story, (id) => pings.get(id))).sort((a, b) => a.t - b.t);
  const nameOf = (id) => ships.find((v) => v.vessel_id === id).name;

  let selected = null;       // ship, or null for all ships
  let events = [];
  let first = rows[0]?.[1] ?? 0;
  let last = rows[rows.length - 1]?.[1] ?? 0;
  let now = last;
  let playing = false;
  let waitUntil = 0;
  let routeLayer = null;
  let allRoutes = null;
  let popup = null;
  const slider = $('#slider');
  const side = $('.live-side', page);
  const playButton = $('#play');
  const setPlaying = (on) => { playing = on; playButton.textContent = on ? 'Pause' : 'Play'; };

  function draw() {
    slider.value = (now - first) / Math.max(1, last - first);
    $('.player output', page).textContent = `${time(clock(now))} UTC`;
    for (const v of ships) {
      const marker = markers.get(v.vessel_id);
      const visible = !selected || selected === v;
      const place = visible && placeAt(selected ? tracks.get(v.vessel_id) : pings.get(v.vessel_id), now, limit, v.is_dark);
      if (!place) { marker.setOpacity(0); marker.getElement()?.classList.add('gone'); continue; }
      marker.setOpacity(1);
      marker.setLatLng([place.lat, place.lon]);
      const look = [place.silent, place.moving, selected === v].join();
      const drawnHull = marker.getElement()?.querySelector('.hull');
      if (marker.look !== look || !drawnHull) {
        marker.look = look;
        marker.setIcon(shipIcon({ ...v, heading: place.heading, is_dark: place.silent, speed_knots: place.moving ? 10 : 0, selected: selected === v }));
      } else drawnHull.style.transform = `rotate(${(Number(place.heading) || 0) - 90}deg)`;
      marker.getElement()?.classList.remove('gone');
      marker.setTooltipContent(shipText({ ...v, latitude: place.lat, longitude: place.lon, is_dark: place.silent, ping_time: clock(place.since) }));
    }
    markEvents();
  }

  // ---- Panel on the left: list of ships, or the selected ship ----
  let shown = -1;
  function markEvents() {
    const index = events.findLastIndex((e) => e.t <= now + 1);
    if (index === shown) return;
    shown = index;
    if (selected) {
      side.querySelectorAll('.event').forEach((item, i) => {
        item.classList.toggle('past', i <= index);
        item.classList.toggle('now', i === index);
        if (i === index && playing) item.parentElement.scrollTo({ top: item.offsetTop - 60, behavior: 'smooth' });
      });
    } else {
      const latest = events.slice(Math.max(0, index - 11), index + 1).reverse();
      show($('.news', side), latest.length ? latest.map((e) => eventItem(e, events.indexOf(e), nameOf(e.vessel_id))) : html`<li class="hint">Nothing has happened yet.</li>`);
    }
  }
  const setEvents = (list) => {
    events = list;
    shown = -2;
    const inside = list.filter((e) => e.t >= first && e.t <= last);
    show($('.ticks', page), selected ? inside.map((e) => html`<i class="${e.tone}" style="left:${((e.t - first) / (last - first)) * 100}%"></i>`) : '');
  };

  function drawList() {
    show(side, html`<h2>Ships</h2><p class="hint">Select one to follow its whole route.</p>
      <input type="search" placeholder="Name, type, flag or owner" aria-label="Find a ship">
      <div class="ship-list"></div><h2>What happened</h2><ol class="events news"></ol>`);
    const list = (text = '') => show($('.ship-list', side), ships.filter((v) => `${v.name} ${v.type_name} ${v.flag_country} ${v.registered_owner}`.toLowerCase().includes(text.trim().toLowerCase()))
      .map((v) => html`<button type="button" data-ship="${v.vessel_id}">${shipPhoto(v.type_name)}<span><b>${v.name}</b><small>${flag(v.flag_country)} ${v.type_name}</small></span>${badge(v.risk_level)}</button>`));
    list();
    $('input', side).oninput = (e) => list(e.target.value);
  }
  function drawShip(v) {
    show(side, html`<button type="button" class="linkish" id="all">Back to all ships</button>
      ${shipView(v, !(v.speed_knots > 0.5))}
      <h2>${flag(v.flag_country)} ${v.name}</h2><p class="hint">${shipType(v.type_name)}</p>${shipFacts(v)}
      <a class="btn" href="#/vessels/${v.vessel_id}">All details</a>
      <h2>Its route, step by step</h2>${events.length ? html`<ol class="events">${events.map((e, i) => eventItem(e, i))}</ol>` : html`<p class="hint">No ports, meetings or silent periods recorded.</p>`}`);
    $('#all', side).onclick = () => select(null);
  }

  function closePopup() { if (popup) { popup.remove(); popup = null; } }
  function openEvent(e, move = false) {
    closePopup();
    if (move) map.flyTo([e.lat, e.lon], Math.max(map.getZoom(), 7), { duration: 0.7 });
    popup = L.popup({ offset: [0, -16], maxWidth: 290, autoPan: !move, closeButton: true, className: 'story-popup' }).setLatLng([e.lat, e.lon]).setContent(eventPopup(e, nameOf(e.vessel_id))).openOn(map);
  }
  function jump(e) {
    setPlaying(false);
    now = Math.min(last, Math.max(first, e.t));
    draw();
    openEvent(e, true);
  }

  async function select(id) {
    setPlaying(false);
    closePopup();
    const v = ships.find((s) => s.vessel_id === id) || null;
    if (v && !tracks.has(id)) {
      const track = await api(`/vessels/${id}/track`);
      if (!page.isConnected) return;
      v.track = track;
      tracks.set(id, track.pings.map((p) => [seconds(p.ping_time), p.latitude, p.longitude, p.heading]));
    }
    selected = v;
    routeLayer?.remove();
    routeLayer = null;
    history.replaceState(null, '', v ? `#/map?ship=${id}` : '#/map');
    const range = v ? tracks.get(id) : rows.map((r) => [r[1]]);
    first = range[0]?.[0] ?? 0;
    last = range[range.length - 1]?.[0] ?? 0;
    now = last;
    setEvents(v ? eventsOf(id, story, (key) => tracks.get(key)) : allEvents);
    if (v) {
      routeLayer = addTrack(map, v.track.pings, v.track.gaps, { weight: 3.5 });
      const spots = new Map();                                  // events at the same place share one label
      events.forEach((e, i) => {
        const key = `${e.lat.toFixed(1)} ${e.lon.toFixed(1)}`;
        spots.set(key, [...(spots.get(key) || []), i]);
      });
      for (const list of spots.values()) {
        const e = events[list[0]];
        const text = list.length > 3 ? `${list[0] + 1} ${list[1] + 1} +${list.length - 2}` : list.map((i) => i + 1).join(' ');
        let turn = 0;
        L.marker([e.lat, e.lon], { icon: L.divIcon({ className: `step ${(events[list.find((i) => events[i].tone === 'bad')] || e).tone}`, html: String(html`<span>${text}</span>`), iconSize: [22, 22], iconAnchor: [-8, 26] }), alt: `Event ${text}`, zIndexOffset: 800 })
          .on('click', () => { jump(events[list[turn % list.length]]); turn += 1; }).addTo(routeLayer);
      }
      drawShip(v);
    } else {
      drawList();
      map.flyTo(map.home.center, map.home.zoom, { duration: 0.6 });
    }
    $('#stops-label').hidden = !v;
    draw();
  }

  side.addEventListener('click', (e) => {
    const ship = e.target.closest('[data-ship]');
    const event = e.target.closest('[data-event]');
    if (ship) select(Number(ship.dataset.ship));
    if (event) jump(events[event.dataset.event]);
  });
  $('#routes').onchange = (e) => {
    allRoutes?.remove();
    allRoutes = null;
    if (!e.target.checked) return;
    allRoutes = L.layerGroup().addTo(map);
    for (const v of ships) {
      const points = pings.get(v.vessel_id).map((p) => ({ latitude: p[1], longitude: p[2], ping_time: clock(p[0]) }));
      addTrack(map, points, gaps.filter((g) => g.vessel_id === v.vessel_id), { fit: false, color: colors[v.risk_level], weight: 1.6 }).addTo(allRoutes);
    }
  };

  // ---- Playing ----
  const near = (direction) => (direction > 0 ? events.find((e) => e.t > now + 1) : events.findLast((e) => e.t < now - 1));
  $('#back').onclick = () => { const e = near(-1); if (e) jump(e); };
  $('#next').onclick = () => { const e = near(1); if (e) jump(e); };
  slider.oninput = () => { closePopup(); setPlaying(false); now = first + slider.value * (last - first); draw(); };
  playButton.onclick = () => {
    if (!playing && now >= last - 1) now = first;
    waitUntil = 0;
    closePopup();
    setPlaying(!playing);
  };
  let before = performance.now();
  function frame(at) {
    if (!page.isConnected) return;
    requestAnimationFrame(frame);
    const passed = Math.min(0.1, (at - before) / 1000);
    before = at;
    if (!playing || at < waitUntil) return;
    const from = now;
    let step = passed * $('#speed').value * 3600;
    if (selected) {
      const place = placeAt(tracks.get(selected.vessel_id), now, limit, selected.is_dark);
      if (place && !place.moving && !place.silent) step *= 8;                    // do not wait for days in a port
    }
    now = Math.min(last, now + step);
    const passedEvent = selected && events.find((e) => e.t > from && e.t <= now);
    if (passedEvent) {
      if ($('#stops').checked) { now = passedEvent.t; waitUntil = at + 2600; }
      openEvent(passedEvent);
    } else if (popup && selected) closePopup();
    if (selected) {
      const point = markers.get(selected.vessel_id).getLatLng();
      if (!map.getBounds().pad(-0.18).contains(point)) map.panTo(point, { duration: 0.8 });
    }
    draw();
    if (now >= last) setPlaying(false);
  }
  requestAnimationFrame(frame);
  slider.disabled = playButton.disabled = !rows.length;
  await select(Number(search.get('ship')) || null);
}
