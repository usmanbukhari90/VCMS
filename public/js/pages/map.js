import { html, show, $, api, pageHead, time } from '../core.js';
import { createMap, addZones, addPorts, addEncounters, addShip, shipKey, L } from '../map.js';

export default async function liveMap(page) {
  const data = await api('/map');
  const dark = data.vessels.filter((v) => v.is_dark);
  const newest = data.vessels.reduce((max, v) => (v.ping_time > max ? v.ping_time : max), '');
  show(page, html`${pageHead('Live map', html`${data.vessels.length} vessels, ${dark.length} with the tracker off. Last data: ${time(newest)} UTC. Select a ship to open it.`,
    html`<label class="check"><input type="checkbox" id="show-encounters" checked>Encounters</label>
      <label class="check"><input type="checkbox" id="show-zones" checked>Protected zones</label>`)}
    <section class="panel chart-room"><div class="map tall"></div>
      <div class="replay"><button class="btn primary" id="play">Play</button>
        <input type="range" id="slider" aria-label="Time" min="0" max="0" value="0" disabled><output>Loading</output></div>
      <div class="legend">
        <span class="key">${shipKey('High')}High risk</span><span class="key">${shipKey('Medium')}Medium risk</span><span class="key">${shipKey('Low')}Low risk</span>
        <span class="key">${shipKey('Low', true)}Tracker off</span>
        <span class="key"><span class="zone-key"></span>Protected zone</span>
        <span class="key"><span class="badge"><i style="background:#a81f6b73;border:2px solid #a81f6b"></i>Encounter, filled if a tracker was off</span></span></div></section>`);

  const map = createMap($('.map', page));
  const layers = { 'show-zones': addZones(map, data.zones), 'show-encounters': addEncounters(map, data.encounters) };
  addPorts(map, data.ports);
  const ships = L.layerGroup().addTo(map);
  data.vessels.forEach((v) => addShip(ships, v));
  for (const [id, layer] of Object.entries(layers)) {
    $(`#${id}`).onchange = (e) => (e.target.checked ? layer.addTo(map) : layer.remove());
  }

  // ---- Replay: the slider moves through time in steps of one hour ----
  const [rows, settings] = await Promise.all([api('/map/replay'), api('/settings')]);
  if (!page.isConnected || !rows.length) return;
  const limit = settings.find((s) => s.setting_key === 'gap_threshold_hours').setting_value * 3600;
  const byVessel = new Map(data.vessels.map((v) => [v.vessel_id, []]));
  rows.forEach((r) => byVessel.get(r[0])?.push(r));
  const first = rows[0][1];
  const last = rows[rows.length - 1][1];
  const slider = $('#slider');
  const output = $('.replay output', page);
  slider.max = Math.ceil((last - first) / 3600);
  slider.value = slider.max;
  slider.disabled = false;

  function draw() {
    const now = Math.min(last, first + slider.value * 3600);
    output.textContent = time(new Date(now * 1000).toISOString().replace('T', ' '));
    ships.clearLayers();
    for (const vessel of data.vessels) {
      const pings = byVessel.get(vessel.vessel_id);
      let low = 0;                                   // binary search: last ping at or before "now"
      let high = pings.length;
      while (low < high) {
        const middle = (low + high) >> 1;
        if (pings[middle][1] <= now) low = middle + 1; else high = middle;
      }
      const ping = pings[low - 1];
      if (!ping) continue;
      // the replay knows whether silence follows, so a gap shows from its first hour
      const next = pings[low];
      const silent = (next ? next[1] : now) - ping[1] > limit || (!next && vessel.is_dark);
      addShip(ships, {
        ...vessel, latitude: ping[2], longitude: ping[3], heading: ping[4], is_dark: silent && now > ping[1],
        ping_time: new Date(ping[1] * 1000).toISOString().replace('T', ' '),
      });
    }
  }
  let timer = null;
  const play = $('#play');
  const stop = () => { clearInterval(timer); timer = null; play.textContent = 'Play'; };
  slider.oninput = draw;
  play.onclick = () => {
    if (timer) { stop(); return; }
    if (slider.value === slider.max) slider.value = 0;
    play.textContent = 'Pause';
    timer = setInterval(() => {
      if (!page.isConnected) { stop(); return; }
      slider.value = Number(slider.value) + 1;
      draw();
      if (slider.value === slider.max) stop();
    }, 120);
  };
  draw();
}
