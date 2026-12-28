// The map. Names and pins are the buttons: a name opens that place, a pin shows that extinguisher.
const FarmMap = (() => {
  const box = $('mapBox');
  let map, set, pins, names, me, far, things = [], open = null, moving = null;
  const say = t => { $('mapSays').textContent = t; };

  // latitude and longitude to map spot, and back
  const toMap = (lat, lng) => {
    const u = (lng - set.lng0) * 1e4, v = (lat - set.lat0) * 1e4;
    return [-(set.y[0] * u + set.y[1] * v + set.y[2]), set.x[0] * u + set.x[1] * v + set.x[2]];
  };
  const fromMap = ({ lat: y, lng: x }) => {
    const [a, b, c] = set.x, [d, e, f] = set.y, X = x - c, Y = -y - f, k = a * e - b * d;
    return { lng: set.lng0 + (e * X - b * Y) / k / 1e4, lat: set.lat0 + (a * Y - d * X) / k / 1e4 };
  };
  const bytes = b64 => new Blob([Uint8Array.from(atob(b64), c => c.charCodeAt(0))], { type: 'image/jpeg' });

  // The pictures are kept on the phone after the first time, so the map opens without signal.
  async function pictures() {
    let kept = await Store.get('map');
    if (!kept) {
      say('Getting the map. This happens once.');
      const { map: m } = await Server.call('map');
      const got = await Promise.all(m.pictures.map(p => Server.call('picture', { id: p.id })));
      kept = { ...m, pictures: m.pictures.map((p, i) => ({ box: p.box, blob: bytes(got[i].data) })) };
      await Store.set('map', kept);
    }
    return kept;
  }

  const script = src => new Promise((ok, no) => document.head.append(el('script', { src, onload: ok, onerror: no })));

  async function start() {
    if (map) return;
    if (!window.L) await script('leaflet.js');
    set = await pictures();
    map = L.map('map', { crs: L.CRS.Simple, minZoom: -4, maxZoom: 2, zoomSnap: .25, attributionControl: false });
    const area = ([l, t, r, b]) => [[-b, l], [-t, r]];
    for (const p of set.pictures) L.imageOverlay(URL.createObjectURL(p.blob), area(p.box)).addTo(map);
    map.setMaxBounds(L.latLngBounds(area(set.pictures[0].box)).pad(.1));
    names = L.layerGroup().addTo(map);
    map.on('zoomend', draw);
    pins = L.layerGroup().addTo(map);
    map.fitBounds(L.latLngBounds(places.filter(p => p.type === 'Building' && p.lat !== null).map(p => toMap(p.lat, p.lng))).pad(.15));
    far = map.getZoom();
    map.on('click', () => { if (!moving) show(null); });
    say('');
  }

  const spotOf = t => {
    if (t.lat !== null) return [t.lat, t.lng];
    const p = places.find(p => p.area === t.area && p.lat !== null) || places[0];
    return [p.lat, p.lng];
  };
  const wrong = t => t.status && t.status !== 'OK';

  function draw() {
    if (!map || moving) return;
    pins.clearLayers();
    const near = (a, b) => { const p = map.latLngToLayerPoint(a), q = map.latLngToLayerPoint(b); return Math.hypot(p.x - q.x, p.y - q.y); };
    // Pins that would cover each other show as one, such as "×3". Tapping it lists them.
    const groups = [];
    for (const t of things) {
      const at = toMap(...spotOf(t));
      const g = t !== open && groups.find(g => !g.list.includes(open) && near(g.at, at) < 34);
      if (g) g.list.push(t); else groups.push({ at, list: [t] });
    }
    for (const { at, list } of groups) {
      const t = list[0], many = list.length > 1, on = t === open;
      const text = (many ? '×' + list.length : Number(t.id.replace(/\D/g, ''))) + (list.some(wrong) ? '!' : '');
      const pin = L.marker(at, { title: list.map(x => x.id).join(', '), alt: list.map(x => x.id).join(', '), zIndexOffset: on ? 1000 : 0,
        icon: L.divIcon({ className: `pin${on ? ' on' : ''}`, iconSize: [38, 38], html: `<b>${text}</b>` }) })
        .on('click', () => { if (!moving) many ? choose(list) : show(t); }).addTo(pins);
      if (!many) t.pin = pin;
    }
    // Building names, leaving out any that would sit on top of another.
    names.clearLayers();
    const put = [];
    // Buildings always; paddocks, fields and the rest once you zoom in.
    const first = p => p.type === 'Building' ? 0 : 1;
    for (const p of [...places].sort((a, b) => first(a) - first(b))) if (p.lat !== null && (!first(p) || map.getZoom() > far + .5)) {
      const at = toMap(p.lat, p.lng), q = map.latLngToLayerPoint(at), half = p.name.length * 4.2 + 6;
      if (put.some(o => Math.abs(o.q.x - q.x) < o.half + half && Math.abs(o.q.y - q.y) < 30)) continue;
      put.push({ q, half });
      L.marker(at, { title: p.name, interactive: can.includes('work'), icon: L.divIcon({ className: 'name', iconSize: null, html: el('span', { textContent: p.name }).outerHTML }) })
        .on('click', () => { if (!moving) go({ name: 'place', place: p.id }); }).addTo(names);
    }
    const here = freshSpot();
    if (me) me.remove();
    if (here) me = L.circleMarker(toMap(here.lat, here.lng), { radius: 7, color: '#fff', weight: 3, fillColor: '#2f7de1', fillOpacity: 1, interactive: false }).addTo(map);
  }

  function choose(list) {
    show(null);
    $('pin').replaceChildren(...list.map(t => el('button', { type: 'button', textContent: [t.id, t.spot || t.area].join(', ') + (wrong(t) ? ` (${t.status})` : ''), onclick: () => show(t) })));
  }

  function show(t) {
    open = t;
    draw();
    if (!t) { $('pin').replaceChildren(); return; }
    const line = (a, b) => b ? [el('p', { textContent: a ? `${a}: ${b}` : b })] : [];
    const photos = el('div', { className: 'photos' });
    $('pin').replaceChildren(
      el('h2', { textContent: `${t.type} ${t.id}` }),
      ...line('', [t.area, t.spot].filter(Boolean).join(', ')),
      ...(t.lat === null ? line('', 'No exact spot yet. Move the pin to where it is.') : []),
      ...line('Status', t.status), ...line('Gauge', t.gauge), ...line('Type', t.size), ...line('Next service', t.service), ...line('Notes', t.notes),
      ...(t.entry ? [el('button', { type: 'button', textContent: 'Show photos', onclick: e => showPhotos(t, photos, e.target) })] : []),
      el('button', { type: 'button', textContent: 'Move pin', onclick: () => move(t) }),
      el('button', { type: 'button', className: 'quiet', textContent: 'Close', onclick: () => show(null) }), photos);
  }

  async function showPhotos(t, into, button) {
    button.disabled = true;
    try {
      const { photos } = await Server.call('photos', { entry: t.entry });
      if (!photos.length) into.textContent = 'No photos yet.';
      for (const [i, id] of photos.entries()) {
        const { data } = await Server.call('photo', { id });
        into.append(el('img', { src: URL.createObjectURL(bytes(data)), alt: `${t.id}, photo ${i + 1}` }));
      }
      button.remove();
    } catch (err) { button.disabled = false; say(err.stop ? err.message : 'No answer. Photos need signal.'); }
  }

  function move(t) {
    moving = t;
    const from = t.pin.getLatLng();
    t.pin.dragging.enable();
    t.pin.getElement().classList.add('on');
    say('Hold the pin and drag it.');
    const done = () => { moving = null; say(''); };
    const save = el('button', { type: 'button', textContent: 'Save spot', onclick: async () => {
      const to = fromMap(t.pin.getLatLng());
      save.disabled = true;
      try {
        await Server.call('move', { id: t.id, ...to });
        Object.assign(t, to);
        await Store.set('things', things.map(({ pin, ...x }) => x));
        done(); show(t); say('Saved.');
      } catch (err) { save.disabled = false; say(err.stop ? err.message : 'Not saved. Moving a pin needs signal.'); }
    } });
    $('pin').replaceChildren(el('h2', { textContent: `${t.type} ${t.id}` }), save,
      el('button', { type: 'button', className: 'quiet', textContent: 'Cancel', onclick: () => { t.pin.setLatLng(from); done(); show(t); } }));
  }

  async function refresh() {
    if (!can.includes('map') || box.hidden || !map || moving) return;
    try {
      const got = (await Server.call('things')).things;
      if (moving) return;
      things = got;
      await Store.set('things', things);
      const still = open && things.find(t => t.id === open.id);
      if (!open) $('pin').replaceChildren();
      if (open && !still) show(null);
      else { open = still || null; draw(); }
      if (!things.length) say('No pins yet. Tap Extinguisher to add one.');
      else if (/^No (pins|signal)/.test($('mapSays').textContent)) say('');
    } catch { if (!$('mapSays').textContent) say('No signal. These are the last pins this phone got.'); }
  }

  let starting = null;
  async function shown() {
    findSpot();
    if (starting) return;
    if (map) { map.invalidateSize(); if (!moving) draw(); return; }
    starting = (async () => {
      try {
        await start();
        things = await Store.get('things') || [];
        draw();
        await refresh();
      } catch { say('The map needs signal the first time.'); }
    })();
    await starting;
    starting = null;
  }
  return { refresh, show: shown, bytes };
})();
