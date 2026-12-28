// The map, drawn or satellite. A name or an outline opens that place, a dot shows that extinguisher.
const FarmMap = (() => {
  const box = $('mapBox');
  let map, set, pins, names, me, far, things = [], open = null, moving = null, got = 0;
  let shapes = [], drawn, photo, roads = [], satellite = false, turn;   // the drawn map, the pictures, and the button between them
  let inside, floors = {}, floorBox, hidden = [], aiming = null;     // rooms, the floor shown in each building, filters, a spot being picked
  const DOTS = { Extinguisher: '#c62828', Problem: '#b35c00', Outlet: '#6a3fb5', 'Work done': '#2e7d32', Photo: '#1f5f99' };
  const MANY = { Extinguisher: 'Extinguishers', Problem: 'Problems', Outlet: 'Outlets', Photo: 'Photos' };
  const LOOK = {   // back to front
    Paddock: { color: '#56764a', weight: 1.5, fillColor: '#c9dfb6', fillOpacity: 1 },
    Garden: { color: '#56764a', weight: 1.5, fillColor: '#b5d39c', fillOpacity: 1 },
    Trail: { color: '#3f8f5b', weight: 2.5 },
    Water: { color: '#4f8fb5', weight: 1.5, fillColor: '#9ccbe6', fillOpacity: 1 },
    Arena: { color: '#7d7d78', weight: 1.5, fillColor: '#cfcdc6', fillOpacity: 1 },
    Lot: { stroke: false, fillColor: '#fff', fillOpacity: 1 },
    Road: { color: '#fff', weight: 4 },
    Building: { color: '#33302c', weight: 1.5, fillColor: '#80776c', fillOpacity: 1 }
  };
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

  // The satellite pictures are kept on the phone after the first time, so they open without signal.
  async function pictures() {
    let kept = await Store.get('map');
    if (!kept) {
      say('Getting the satellite picture. This happens once.');
      const { map: m } = await Server.call('map');
      const got = await Promise.all(m.pictures.map(p => Server.call('picture', { id: p.id })));
      kept = { ...m, pictures: m.pictures.map((p, i) => ({ box: p.box, blob: bytes(got[i].data) })) };
      await Store.set('map', kept);
      say('');
    }
    return kept.pictures;
  }

  const script = src => new Promise((ok, no) => document.head.append(el('script', { src, onload: ok, onerror: no })));

  async function start() {
    if (map) return;
    if (!window.L) await script('leaflet.js');
    set = await Store.get('mapSet') || await Store.get('map') || (await Server.call('map')).map;
    await Store.set('mapSet', { ...set, pictures: set.pictures.map(({ box }) => ({ box })) });
    shapes = await Store.get('shapes') || (await Server.call('things').catch(() => ({}))).shapes || [];
    satellite = await Store.get('satellite') || false;
    hidden = await Store.get('hidden') || [];
    map = L.map('map', { crs: L.CRS.Simple, minZoom: -4, maxZoom: 5, zoomSnap: .25, attributionControl: false });
    const area = ([l, t, r, b]) => [[-b, l], [-t, r]];
    drawn = L.layerGroup();
    const button = L.control({ position: 'topright' });
    button.onAdd = () => {
      turn = el('button', { type: 'button', className: 'turn', onclick: async () => { satellite = !satellite; await Store.set('satellite', satellite); look(); } });
      L.DomEvent.disableClickPropagation(turn);
      return turn;
    };
    button.addTo(map);
    map.setMaxBounds(L.latLngBounds(area(set.pictures[0].box)).pad(.1));
    inside = L.layerGroup().addTo(map);
    const switcher = L.control({ position: 'bottomleft' });
    switcher.onAdd = () => { floorBox = el('div', { className: 'floors' }); L.DomEvent.disableClickPropagation(floorBox); return floorBox; };
    switcher.addTo(map);
    names = L.layerGroup().addTo(map);
    map.on('zoomend moveend', draw);
    pins = L.layerGroup().addTo(map);
    map.fitBounds(L.latLngBounds(places.filter(p => p.type === 'Building' && p.lat !== null).map(p => toMap(p.lat, p.lng))).pad(.15));
    far = map.getZoom();
    map.on('click', e => { if (aiming) mark(e.latlng); else if (!moving) show(null); });
    say('');
    sketch();
    await look();
  }

  // ---------- the drawn map ----------
  /** Draws the outlines from the "Outlines" tab of the sheet. */
  function sketch() {
    drawn.clearLayers();
    roads = [];
    const kinds = Object.keys(LOOK);
    for (const s of shapes.filter(s => LOOK[s.kind]).sort((a, b) => kinds.indexOf(a.kind) - kinds.indexOf(b.kind))) {
      const line = s.kind === 'Road' || s.kind === 'Trail', here = can.includes('work') && !line && places.some(p => p.id === s.place);
      const shape = L[line ? 'polyline' : 'polygon'](s.at.map(c => toMap(...c)), { ...LOOK[s.kind], interactive: here, smoothFactor: .5 }).addTo(drawn);
      if (s.kind === 'Road') roads.push(shape);
      if (here) shape.on('click', e => {
        L.DomEvent.stopPropagation(e);
        if (aiming) mark(e.latlng);
        else if (open) show(null);
        else if (moving) return;
        else if (s.kind === 'Building' && Places.rooms().some(r => r.place === s.place && r.real) && frame(s.place)) map.fitBounds(shape.getBounds(), { padding: [10, 10] });   // the rooms are inside
        else go({ name: 'place', place: s.place });
      });
    }
  }

  /** Shows the drawn map or the satellite picture. */
  async function look() {
    if (satellite || !shapes.length) {
      try {
        photo ||= L.layerGroup((await pictures()).map(p => L.imageOverlay(URL.createObjectURL(p.blob), [[-p.box[3], p.box[0]], [-p.box[1], p.box[2]]])));
      } catch { satellite = false; say('The satellite picture needs signal the first time.'); }
    }
    const sat = !!photo && (satellite || !shapes.length);
    if (photo) sat ? photo.addTo(map) : photo.remove();
    sat ? drawn.remove() : drawn.addTo(map);
    box.classList.toggle('drawn', !sat);
    turn.textContent = sat ? 'Map' : 'Satellite';
    turn.hidden = !shapes.length;
    draw();
  }

  // ---------- rooms ----------
  const frame = id => shapes.find(s => s.kind === 'Frame' && s.place === id)?.at;   // where the building's own metres start, and 10 m along each side
  const poly = r => { const f = frame(r.place), [x, y, w, h] = r.real; return [[x, y], [x + w, y], [x + w, y + h], [x, y + h]].map(([a, b]) => toMap(...[0, 1].map(i => f[0][i] + (f[1][i] - f[0][i]) * a / 10 + (f[2][i] - f[0][i]) * b / 10))); };
  const drawnRooms = () => Places.rooms().filter(r => r.real && frame(r.place)).map(r => ({ ...r, at: poly(r) }));
  const floorsOf = id => [...new Set(Places.rooms().filter(r => r.place === id && r.real).map(r => r.floor))];
  const floorNow = id => floors[id] || floorsOf(id)[0];
  const within = ([y, x], at) => at.reduce((odd, [b, a], i) => { const [d, c] = at[(i + 1) % at.length]; return (b > y) !== (d > y) && x < (c - a) * (y - b) / (d - b) + a ? !odd : odd; }, false);
  const middle = at => [0, 1].map(i => at.reduce((n, c) => n + c[i], 0) / at.length);
  const size = r => r.real[2] * r.real[3];
  const near = () => map.getZoom() > far + 1.4;           // close enough to look inside

  function drawRooms() {
    inside.clearLayers();
    floorBox.replaceChildren();
    if (!near()) return;
    const scale = map.latLngToLayerPoint([0, 1]).x - map.latLngToLayerPoint([0, 0]).x, all = drawnRooms();
    for (const id of new Set(all.map(r => r.place))) {
      const mine = all.filter(r => r.place === id && r.floor === floorNow(id)), list = floorsOf(id);
      if (!map.getBounds().intersects(mine.flatMap(r => r.at))) continue;
      if (list.length > 1) floorBox.replaceChildren(...list.map(f => el('button', { type: 'button', className: 'turn', textContent: f, ariaPressed: String(f === floorNow(id)), onclick: () => { floors[id] = f; if (!aiming) show(null); draw(); } })));
      for (const r of mine) L.polygon(r.at, { color: '#33302c', weight: 1.5, fillColor: '#f4efe4', fillOpacity: 1 }).on('click', e => {
        L.DomEvent.stopPropagation(e);
        if (aiming) mark(e.latlng); else if (open) show(null); else if (!moving) go({ name: 'place', place: id, room: r.name });
      }).addTo(inside);
      for (const name of new Set(mine.map(r => r.name))) {   // the name goes in the biggest part, once it fits
        const r = mine.filter(r => r.name === name).sort((a, b) => size(b) - size(a))[0];
        const metre = Math.hypot(r.at[1][0] - r.at[0][0], r.at[1][1] - r.at[0][1]) / r.real[2] * scale, room = Math.min(r.real[2], r.real[3]) * metre * 1.2;
        const lines = name.length * 6.2 < room ? [name] : name.split(' ');
        if (Math.max(...lines.map(l => l.length)) * 6.2 > room || lines.length * 13 > room) continue;
        L.marker(middle(r.at), { interactive: false, icon: L.divIcon({ className: 'room', iconSize: null, html: el('span', { textContent: lines.join('\n') }).outerHTML }) }).addTo(inside);
      }
    }
  }

  const roomOf = t => drawnRooms().filter(r => r.name === t.sub && (t.place ? r.place === t.place : places.some(p => p.id === r.place && p.area === t.area)));
  const spotOf = t => {
    // Indoors the phone only knows roughly where it is, so a dot outside its room goes to the middle of that room.
    const mine = roomOf(t);
    if (mine.length && !(t.lat !== null && mine.some(r => within(toMap(t.lat, t.lng), r.at)))) { const c = middle(mine.sort((a, b) => size(b) - size(a))[0].at), s = fromMap({ lat: c[0], lng: c[1] }); return [s.lat, s.lng]; }
    if (t.lat !== null) return [t.lat, t.lng];
    const p = places.find(p => p.area === t.area && p.lat !== null) || places[0];
    return [p.lat, p.lng];
  };
  const wrong = t => t.status && t.status !== 'OK';

  function draw() {
    if (!map || moving) return;
    pins.clearLayers();
    drawRooms();
    drawFilters();
    const apart = (a, b) => { const p = map.latLngToLayerPoint(a), q = map.latLngToLayerPoint(b); return Math.hypot(p.x - q.x, p.y - q.y); };
    // Pins that would cover each other show as one, dark when they are of different kinds. Tapping it lists them.
    const groups = [];
    for (const t of things) {
      const room = near() && roomOf(t)[0];
      if (t !== open && (hidden.includes(t.type) || (t.type === 'Problem' && Places.finished(t.entry)) || (room && room.floor !== floorNow(room.place)))) continue;
      const at = toMap(...spotOf(t));
      const g = t !== open && groups.find(g => !g.list.includes(open) && apart(g.at, at) < 20);
      if (g) g.list.push(t); else groups.push({ at, list: [t] });
    }
    for (const { at, list } of groups) {
      const t = list[0], many = list.length > 1, on = t === open;
      const says = list.map(called).join(', ');
      const pin = L.marker(at, { title: says, alt: says, zIndexOffset: on ? 2000 : 1000,
        icon: L.divIcon({ className: `pin${on ? ' on' : ''}`, iconSize: [40, 40], html: `<b style="--dot:${list.some(x => x.type !== t.type) ? '#1d1b18' : DOTS[t.type] || DOTS.Photo}">${list.some(wrong) ? '!' : ''}</b>` }) })
        .on('click', () => { if (aiming) mark(L.latLng(at)); else if (!moving) many ? choose(list) : show(t); }).addTo(pins);
      if (!many) t.pin = pin;
    }
    names.clearLayers();
    const zoom = map.getZoom(), close = zoom > far + .5, flat = box.classList.contains('drawn'), put = [];
    const dots = groups.map(g => map.latLngToLayerPoint(g.at)), here = freshSpot();
    if (here) dots.push(map.latLngToLayerPoint(toMap(here.lat, here.lng)));
    for (const r of roads) r.setStyle({ weight: Math.max(3, 17 * 2 ** zoom) });
    // Buildings always, under their outline so the building stays in sight. Paddocks by number, the rest once you zoom in.
    const first = p => p.type === 'Building' ? 0 : p.type === 'Paddock' ? 1 : 2;
    for (const p of [...places].sort((a, b) => first(a) - first(b))) {
      if (p.lat === null || p.type === 'Area' || !(first(p) === 0 || close || (flat && first(p) === 1))) continue;
      const text = zoom > far + 1.2 ? p.name : p.name.replace(/^Paddock /, ''), half = text.length * 4.2 + 6;
      const own = first(p) ? [] : shapes.filter(s => s.kind === 'Building' && s.place === p.id).flatMap(s => s.at.map(c => map.latLngToLayerPoint(toMap(...c))));
      const pin = map.latLngToLayerPoint(toMap(p.lat, p.lng));
      if (first(p) === 0 && !own.length) own.push(pin);
      let tries = [pin];
      if (own.length) {
        const x = own.map(q => q.x), y = own.map(q => q.y), mid = (Math.min(...x) + Math.max(...x)) / 2;
        tries = [L.point(mid, Math.max(...y) + 11), L.point(mid, Math.min(...y) - 11), L.point(Math.max(...x) + half, pin.y), L.point(Math.min(...x) - half, pin.y)];
      }
      // A name that would sit on top of another moves to a free side, or waits until you zoom in.
      const free = tries.filter(q => !put.some(o => Math.abs(o.q.x - q.x) < o.half + half && Math.abs(o.q.y - q.y) < 20));
      const q = free.find(q => !dots.some(d => Math.abs(d.x - q.x) < half + 9 && Math.abs(d.y - q.y) < 18)) || free[0];
      if (!q) continue;
      put.push({ q, half });
      L.marker(map.layerPointToLatLng(q), { title: p.name, interactive: can.includes('work'), icon: L.divIcon({ className: 'name', iconSize: null, html: el('span', { textContent: text }).outerHTML }) })
        .on('click', e => { if (aiming) mark(e.latlng); else if (!moving) go({ name: 'place', place: p.id }); }).addTo(names);
    }
    if (me) me.remove();
    if (here) me = L.circleMarker(toMap(here.lat, here.lng), { radius: 7, color: '#fff', weight: 3, fillColor: '#2f7de1', fillOpacity: 1, interactive: false }).addTo(map);
  }

  const called = t => /^FE-/.test(t.id) ? t.id : t.type;
  /** One button for each kind of thing: tap to hide it, tap to show it. */
  function drawFilters() {
    const kinds = Object.keys(DOTS).filter(k => things.some(t => t.type === k));
    $('filters').hidden = !!aiming || !kinds.length;
    $('filters').replaceChildren(...kinds.map(k => {
      const b = el('button', { type: 'button', ariaPressed: String(!hidden.includes(k)), onclick: async () => {
        hidden = hidden.includes(k) ? hidden.filter(x => x !== k) : [...hidden, k];
        if (open?.type === k) show(null); else draw();
        await Store.set('hidden', hidden);
      } }, el('i'), MANY[k] || k);
      b.firstChild.style.background = DOTS[k];
      return b;
    }));
  }

  // ---------- picking the spot of a photo ----------
  /** Opens the map on the place and room picked so far, and hands back the tapped spot with its place and room. */
  async function aim(draft, done) {
    if (!map) say('Getting the map.');
    aiming = { done, got: draft.tap ? { at: draft.tap } : null };
    show(null);
    await shown();
    if (!aiming) return;
    if (!map) return stopAim(null);
    const room = drawnRooms().filter(r => r.place === draft.place && r.name === draft.rooms[0]), spot = freshSpot();
    if (room[0]) floors[draft.place] = room[0].floor;
    const outline = room.length ? room.flatMap(r => r.at) : shapes.filter(s => s.place === draft.place && LOOK[s.kind]).flatMap(s => s.at.map(c => toMap(...c)));
    map.invalidateSize();
    if (outline.length) map.fitBounds(L.latLngBounds(outline).pad(.15), { animate: false });
    else if (spot) map.setView(toMap(spot.lat, spot.lng), far + 1.5, { animate: false });
    if (draft.tap) mark(L.latLng(toMap(draft.tap.lat, draft.tap.lng)));
    else askSpot('');
    draw();
  }
  function askSpot(where) {
    $('pin').replaceChildren(el('h2', { textContent: where || 'Tap the spot on the map.' }),
      ...(where ? [el('button', { type: 'button', className: 'main', textContent: 'Use this spot', onclick: () => stopAim(aiming.got) })] : []),
      el('button', { type: 'button', className: 'quiet', textContent: 'Cancel', onclick: () => stopAim(null) }));
  }
  function mark(at) {
    const here = [at.lat, at.lng], room = near() && drawnRooms().find(r => r.floor === floorNow(r.place) && within(here, r.at));
    const order = ['Building', 'Garden', 'Arena', 'Water', 'Paddock'];
    const shape = !room && shapes.filter(s => s.place && order.includes(s.kind) && within(here, s.at.map(c => toMap(...c)))).sort((a, b) => order.indexOf(a.kind) - order.indexOf(b.kind))[0];
    const spot = fromMap(at), close = places.filter(p => p.lat !== null && p.type !== 'Area').sort((a, b) => metres(spot, a) - metres(spot, b))[0];
    const place = room ? room.place : shape ? shape.place : close?.id;
    aiming.pin?.remove();
    aiming.pin = L.marker(at, { interactive: false, zIndexOffset: 3000, icon: L.divIcon({ className: 'pin on', iconSize: [40, 40], html: '<b></b>' }) }).addTo(map);
    aiming.got = { at: spot, place, room: room ? room.name : '' };
    askSpot([room && room.name, placeName(place)].filter(Boolean).join(', '));
  }
  function stopAim(got) {
    const { done, pin } = aiming;
    aiming = null;
    pin?.remove();
    $('pin').replaceChildren();
    say('');
    done(got);
  }

  function choose(list) {
    show(null);
    $('pin').replaceChildren(...list.map(t => el('button', { type: 'button', textContent: [called(t), t.spot || t.sub || (t.place ? placeName(t.place) : t.area)].join(', ') + (wrong(t) ? ` (${t.status})` : ''), onclick: () => show(t) })));
  }

  function show(t) {
    open = t;
    draw();
    if (!t) { $('pin').replaceChildren(); return; }
    const line = (a, b) => b ? [el('p', { textContent: a ? `${a}: ${b}` : b })] : [];
    const photos = el('div', { className: 'photos' });
    $('pin').replaceChildren(
      el('h2', { textContent: called(t) === t.type ? t.type : `${t.type} ${t.id}` }),
      ...line('', [t.place ? placeName(t.place) : t.area, t.sub !== 'General' && t.sub, t.spot].filter(Boolean).join(', ')),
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
    $('pin').replaceChildren(el('h2', { textContent: called(t) === t.type ? t.type : `${t.type} ${t.id}` }), save,
      el('button', { type: 'button', className: 'quiet', textContent: 'Cancel', onclick: () => { t.pin.setLatLng(from); done(); show(t); } }));
  }

  async function refresh() {
    if (box.hidden) got = 0;                              // something changed: get it when the map opens
    if (!can.includes('map') || box.hidden || !map || moving) return;
    try {
      const { things: list, shapes: lines = [] } = await Server.call('things');
      if (moving) return;
      if (JSON.stringify(lines) !== JSON.stringify(shapes)) {
        shapes = lines;
        await Store.set('shapes', shapes);
        sketch();
        await look();
      }
      things = list;
      got = Date.now();
      await Store.set('things', things);
      const still = open && things.find(t => t.id === open.id);
      if (!open && !aiming) $('pin').replaceChildren();
      if (open && !still) show(null);
      else { open = still || null; draw(); }
      if (aiming) return;
      if (!things.length) say('No pins yet. Tap Extinguisher to add one.');
      else if (/^No (pins|signal)/.test($('mapSays').textContent)) say('');
    } catch { if (!$('mapSays').textContent) say('No signal. These are the last pins this phone got.'); }
  }

  let starting = null;
  async function shown() {
    findSpot();
    if (starting) return;
    if (map) { map.invalidateSize(); if (!moving) draw(); if (Date.now() - got > 30000) refresh(); return; }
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
  return { refresh, show: shown, bytes, aim, cancel: () => { if (aiming) stopAim(null); } };
})();
