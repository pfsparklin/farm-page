// The map, drawn or satellite. A name or an outline opens that place, a dot shows that extinguisher.
const FarmMap = (() => {
  const box = $('mapBox');
  let map, set, pins, names, me, far, things = [], open = null, moving = null, got = 0;
  let shapes = [], drawn, photo, roads = [], satellite = false, turn;   // the drawn map, the pictures, and the button between them
  let inside, floors = {}, floorBox, hidden = [], bare = false, home, peeking = false, aiming = null;     // rooms, the floor shown in each building, filters, names off, the opening view, a spot being picked
  const DOTS = { Extinguisher: '#c62828', Problem: '#b35c00', Outlet: '#6a3fb5', 'Work done': '#2e7d32', Photo: '#1f5f99' };
  const MANY = { Extinguisher: 'Extinguishers', Problem: 'Problems', Outlet: 'Outlets', Photo: 'Photos' };
  const DAY = {   // back to front. Buildings stand out, everything else stays pale.
    Paddock: { color: '#a3b892', weight: 1, fillColor: '#d8e5c9', fillOpacity: 1 },
    Garden: { color: '#8fae78', weight: 1, fillColor: '#c4dbb0', fillOpacity: 1 },
    Trail: { color: '#86b596', weight: 2 },
    Water: { color: '#94bdd4', weight: 1, fillColor: '#bfdcec', fillOpacity: 1 },
    Arena: { color: '#b3b1aa', weight: 1, fillColor: '#d9d7d0', fillOpacity: 1 },
    Lot: { stroke: false, fillColor: '#fff', fillOpacity: 1 },
    Road: { color: '#fff', weight: 4 },
    Building: { color: '#6e130e', weight: 2, fillColor: '#b3261e', fillOpacity: 1 }
  };
  const NIGHT = {
    Paddock: { color: '#4a6650', weight: 1, fillColor: '#26392a', fillOpacity: 1 },
    Garden: { color: '#64885f', weight: 1, fillColor: '#355238', fillOpacity: 1 },
    Trail: { color: '#5d8a6b', weight: 2 },
    Water: { color: '#5b9cc4', weight: 1, fillColor: '#2c5a78', fillOpacity: 1 },
    Arena: { color: '#6b716a', weight: 1, fillColor: '#3a4039', fillOpacity: 1 },
    Lot: { stroke: false, fillColor: '#3a4039', fillOpacity: 1 },
    Road: { color: '#6f786f', weight: 4 },
    Building: { color: '#ffd9d2', weight: 2, fillColor: '#b8473b', fillOpacity: 1 }
  };
  const night = matchMedia('(prefers-color-scheme: dark)');
  let LOOK = night.matches ? NIGHT : DAY;
  night.onchange = () => { LOOK = night.matches ? NIGHT : DAY; if (map) { sketch(); draw(); } };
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

  /** Two fingers turn the map. Pinching alone never does: a turn starts after a clear twist, and near north it settles on north. */
  let north;
  function steady() {
    const SLACK = 12, turnTo = map.setBearing.bind(map), apart = (a, b) => ((a - b + 540) % 360 + 360) % 360 - 180;
    let from = null, slack = 0;
    map.setBearing = (to, how) => {
      if (!map.touchGestures._rotating) return turnTo(to, how);
      from ??= map.getBearing();
      if (!slack && Math.abs(apart(to, from)) < SLACK) return map;
      slack ||= Math.sign(apart(to, from)) * SLACK;
      return turnTo(to - slack);
    };
    map.on('rotate', () => { north.hidden = !map.getBearing(); north.firstChild.style.transform = `rotate(${map.getBearing()}deg)`; });
    for (const kind of ['touchend', 'touchcancel']) document.addEventListener(kind, e => {
      if (from === null || e.touches.length > 1) return;
      from = null;
      const turns = slack;
      slack = 0;
      setTimeout(() => {                                   // once the map has let go
        if (turns && Math.abs(apart(map.getBearing(), 0)) < 8) turnTo(0);
        draw();
      });
    });
  }

  const script = src => new Promise((ok, no) => document.head.append(el('script', { src, onload: ok, onerror: no })));

  async function start() {
    if (map) return;
    if (!window.L) await script('leaflet.js');
    if (!L.Map.TouchRotate) await script('leaflet-rotate.js');
    set = await Store.get('mapSet') || await Store.get('map') || (await Server.call('map')).map;
    await Store.set('mapSet', { ...set, pictures: set.pictures.map(({ box }) => ({ box })) });
    shapes = await Store.get('shapes') || (await Server.call('things').catch(() => ({}))).shapes || [];
    satellite = await Store.get('satellite') || false;
    hidden = await Store.get('hidden') || [];
    bare = await Store.get('bare') || false;
    map = L.map('map', { crs: L.CRS.Simple, minZoom: -4, maxZoom: 5, zoomSnap: .25, attributionControl: false, rotate: true, touchRotate: true, rotateControl: false });
    steady();
    const area = ([l, t, r, b]) => [[-b, l], [-t, r]];
    drawn = L.layerGroup();
    const button = L.control({ position: 'topright' });
    button.onAdd = () => {
      turn = el('button', { type: 'button', className: 'turn', onclick: async () => { satellite = !satellite; await Store.set('satellite', satellite); look(); } });
      L.DomEvent.disableClickPropagation(turn);
      return turn;
    };
    button.addTo(map);
    const compass = L.control({ position: 'topright' });
    compass.onAdd = () => {
      north = el('button', { type: 'button', className: 'turn north', hidden: true, ariaLabel: 'Turn north up', onclick: () => { map.setBearing(0); draw(); } }, el('i'), 'N');
      L.DomEvent.disableClickPropagation(north);
      return north;
    };
    compass.addTo(map);
    map.setMaxBounds(L.latLngBounds(area(set.pictures[0].box)).pad(.1));
    inside = L.layerGroup().addTo(map);
    const switcher = L.control({ position: 'bottomleft' });
    switcher.onAdd = () => { floorBox = el('div', { className: 'floors' }); L.DomEvent.disableClickPropagation(floorBox); return floorBox; };
    switcher.addTo(map);
    names = L.layerGroup().addTo(map);
    map.on('zoomend moveend', draw);
    pins = L.layerGroup().addTo(map);
    map.fitBounds(L.latLngBounds(places.filter(p => p.type === 'Building' && p.lat !== null).map(p => toMap(p.lat, p.lng))).pad(.1));
    far = map.getZoom();
    home = map.getBounds();
    new ResizeObserver(() => {                             // the panel below opens or closes: the map takes the room that is left
      if (box.hidden) return;
      map.invalidateSize({ animate: false });
      const at = aiming?.pin?.getLatLng() || (open && !moving && toMap(...spotOf(open)));
      if (at) map.panInside(at, { padding: [50, 50], animate: false });
    }).observe($('map'));
    map.on('click', e => { if (!took(e.latlng)) show(null); });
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
        if (took(e.latlng)) return;
        if (s.kind === 'Building' && hasRooms(s.place)) enter(s.place);
        else peek(s.place);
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
  const OUTSIDE = 'Outside';                                // the building closed, with what is on its outside walls
  const floorsOf = id => [...new Set(Places.rooms().filter(r => r.place === id && r.real).map(r => r.floor)), OUTSIDE];
  const floorNow = id => floors[id] || floorsOf(id)[0];
  const within = ([y, x], at) => at.reduce((odd, [b, a], i) => { const [d, c] = at[(i + 1) % at.length]; return (b > y) !== (d > y) && x < (c - a) * (y - b) / (d - b) + a ? !odd : odd; }, false);
  const middle = at => [0, 1].map(i => at.reduce((n, c) => n + c[i], 0) / at.length);
  const size = r => r.real[2] * r.real[3];
  const hasRooms = id => !!frame(id) && Places.rooms().some(r => r.place === id && r.real);
  const enter = id => { show(null); map.fitBounds(L.latLngBounds(shapes.filter(s => s.kind === 'Building' && s.place === id).flatMap(s => s.at.map(c => toMap(...c)))), { padding: [10, 10] }); };   // the rooms are inside
  const near = () => map.getZoom() > far + 1.4;           // close enough to look inside

  function drawRooms() {
    inside.clearLayers();
    floorBox.replaceChildren();
    if (!near()) return;
    const scale = 2 ** map.getZoom(), all = drawnRooms();
    for (const id of new Set(all.map(r => r.place))) {
      const mine = all.filter(r => r.place === id && r.floor === floorNow(id)), list = floorsOf(id);
      if (!map.getBounds().intersects(all.filter(r => r.place === id).flatMap(r => r.at))) continue;
      floorBox.replaceChildren(...list.map(f => el('button', { type: 'button', className: 'turn', textContent: f, ariaPressed: String(f === floorNow(id)), onclick: () => { floors[id] = f; if (!aiming) show(null); draw(); } })));
      for (const r of mine) L.polygon(r.at, night.matches ? { color: '#c9d6cf', weight: 1.5, fillColor: '#1b2421', fillOpacity: 1 } : { color: '#14241f', weight: 1.5, fillColor: '#fff', fillOpacity: 1 }).on('click', e => {
        L.DomEvent.stopPropagation(e);
        if (!took(e.latlng)) peek(id, r.name);
      }).addTo(inside);
      if (!bare) for (const name of new Set(mine.map(r => r.name))) {   // the name goes in the biggest part, once it fits
        const r = mine.filter(r => r.name === name).sort((a, b) => size(b) - size(a))[0];
        const metre = Math.hypot(r.at[1][0] - r.at[0][0], r.at[1][1] - r.at[0][1]) / r.real[2] * scale, room = Math.min(r.real[2], r.real[3]) * metre * 1.2;
        const lines = name.length * 6.2 * big < room ? [name] : name.split(' ');
        if (Math.max(...lines.map(l => l.length)) * 6.2 * big > room || lines.length * 13 * big > room) continue;
        L.marker(middle(r.at), { interactive: false, icon: L.divIcon({ className: 'room', iconSize: null, html: el('span', { textContent: lines.join('\n') }).outerHTML }) }).addTo(inside);
      }
    }
  }

  const roomOf = t => drawnRooms().filter(r => r.name === t.sub && (t.place ? r.place === t.place : places.some(p => p.id === r.place && p.area === t.area)));
  const spotOf = t => {
    // A spot far from its building is only the phone's rough guess indoors, so that dot goes to the middle of its room.
    const mine = roomOf(t).sort((a, b) => size(b) - size(a));
    const lost = mine.length && !(t.lat !== null && L.latLngBounds(shapes.filter(s => s.kind === 'Building' && s.place === mine[0].place).flatMap(s => s.at.map(c => toMap(...c)))).pad(.1).contains(toMap(t.lat, t.lng)));
    if (lost) { const c = middle(mine[0].at), s = fromMap({ lat: c[0], lng: c[1] }); return [s.lat, s.lng]; }
    if (t.lat !== null) return [t.lat, t.lng];
    const p = places.find(p => p.area === t.area && p.lat !== null) || places[0];
    return [p.lat, p.lng];
  };
  const wrong = t => t.status && t.status !== 'OK';

  const missing = t => /missing/i.test(t.status || '');
  const homeOf = t => places.find(p => p.id === t.place) || places.find(p => p.area === t.area && p.lat !== null);
  // Spots as they lie on the screen, so names and bubbles keep clear of each other when the map is turned too.
  const turned = () => map.getBearing() * Math.PI / 180;
  const point = at => map.latLngToLayerPoint(at).rotate(turned());
  const fromPoint = q => map.layerPointToLatLng(L.point(q).rotate(-turned()));
  const outline = id => shapes.filter(s => s.kind === 'Building' && s.place === id).flatMap(s => s.at.map(c => point(toMap(...c))));
  const edges = list => { const x = list.map(q => q.x), y = list.map(q => q.y); return { l: Math.min(...x), r: Math.max(...x), t: Math.min(...y), b: Math.max(...y) }; };
  const around = (q, w, h) => ({ l: q.x - w, r: q.x + w, t: q.y - h, b: q.y + h });
  const over = (a, b) => Math.max(0, Math.min(a.r, b.r) - Math.max(a.l, b.l)) * Math.max(0, Math.min(a.b, b.b) - Math.max(a.t, b.t));

  function draw() {
    if (!map || moving || map.touchGestures._gesture) return;   // drawing anew would take a name away from under a finger
    letterSize();
    drawRooms();
    drawFilters();
    const taken = drawPins(), here = freshSpot();
    if (here) taken.push(around(point(toMap(here.lat, here.lng)), 10, 10));
    for (const r of roads) r.setStyle({ weight: Math.max(3, 17 * 2 ** map.getZoom()) });
    drawNames(taken);
    if (me) me.remove();
    if (here) me = L.circleMarker(toMap(here.lat, here.lng), { radius: 7, color: '#fff', weight: 3, fillColor: '#2f7de1', fillOpacity: 1, interactive: false }).addTo(map);
  }

  const isOutside = t => /^(Exterior|Front Yard|Back Yard)$/.test(t.sub) || homeOf(t)?.type !== 'Building' || (t.lat !== null && (!t.sub || t.sub === 'General') &&
    !shapes.some(s => s.kind === 'Building' && within(toMap(t.lat, t.lng), s.at.map(c => toMap(...c)))));

  /** From afar, with one kind on, each building has one bubble with how many there are inside. With more kinds on, no bubbles.
      Up close, and outside, each thing has its own dot. */
  function drawPins() {
    pins.clearLayers();
    const groups = [], taken = [], up = near(), shown = things.filter(t => !hidden.includes(t.type) && !(t.type === 'Problem' && Places.finished(t.entry)));
    const mixed = new Set(shown.map(t => t.type)).size > 1;
    for (const t of things) {
      const room = up && roomOf(t)[0];
      if (t !== open && (!shown.includes(t) || (room && room.floor !== floorNow(room.place)))) continue;
      const at = toMap(...spotOf(t)), place = !up && !isOutside(t) && homeOf(t);
      if (t === open) groups.push({ at, list: [t], alone: true });
      if (place ? mixed : t === open) continue;
      const g = groups.find(g => !g.alone && (place ? g.place === place : !g.place && point(g.at).distanceTo(point(at)) < 20));
      if (g) g.list.push(t); else groups.push({ at, place, list: [t] });
    }
    for (const g of groups) {
      const { list, place, alone } = g, t = list[0], many = list.length > 1, number = !!place || many;
      const kinds = Object.keys(DOTS).map(k => [k, list.filter(x => x.type === k)]).filter(([, all]) => all.length);
      const count = all => all.length - all.filter(missing).length, w = kinds.length * 14, own = place ? outline(place.id) : [];
      let q = point(g.at);
      if (own.length) {   // above the building. When another one is there: on it if it is big enough, or beside it
        const e = edges(own), mid = (e.l + e.r) / 2, high = (e.t + e.b) / 2;
        const big = e.r - e.l > w * 2 + 8 && e.b - e.t > 32, others = places.filter(p => p !== place && p.type === 'Building').map(p => outline(p.id)).filter(o => o.length).map(edges);
        const tries = [L.point(mid, e.t - 13), ...(big ? [L.point(mid, high)] : []), L.point(e.r + w + 1, high), L.point(e.l - w - 1, high), L.point(mid, e.b + 13)];
        q = tries.find(q => ![...taken, ...others].some(b => over(b, around(q, w, 12)))) || tries.find(q => !taken.some(b => over(b, around(q, w, 12)))) || tries[0];
      }
      taken.push(around(q, number ? w : 9, 12));
      const says = number ? `${place ? `${place.name}: ` : ''}${kinds.map(([k, all]) => `${count(all)} ${(count(all) === 1 ? k : MANY[k] || k).toLowerCase()}${count(all) < all.length ? `, ${all.length - count(all)} missing` : ''}`).join(', ')} (${list.map(called).join(', ')})` : called(t);
      const at = fromPoint(q), flag = list.some(wrong), color = k => `style="--dot:${DOTS[k] || DOTS.Photo}"`;
      const pin = L.marker(at, { title: says, alt: says, zIndexOffset: alone ? 2000 : 1000,
        icon: L.divIcon({ className: `pin${alone ? ' on' : ''}${number ? ' count' : ''}`, iconSize: number ? [Math.max(40, w * 2), 40] : [40, 40],
          html: number ? `<b>${kinds.map(([k, all]) => `<u ${color(k)}>${count(all)}</u>`).join('')}${flag ? '<i>!</i>' : ''}</b>` : `<b ${color(t.type)}>${flag ? '!' : ''}</b>` }) })
        .on('click', () => {
          if (Date.now() - slid < 400 || took(L.latLng(at))) return;
          if (!many) show(t);
          else if (place && hasRooms(place.id)) enter(place.id);
          else choose(list);
        }).addTo(pins);
      if (!number) { t.pin = pin; holdable(t, pin.getElement()); }
    }
    return taken;
  }

  // First the buildings, always and in bold. Second the paddock numbers and the Garden, all at once or none. Third the rest, once you zoom in.
  const rank = p => p.type === 'Building' ? 1 : p.type === 'Paddock' || p.type === 'Garden' ? 2 : 3;
  let big = 1;
  /** Phones can enlarge all letters by themselves. This measures how much, follows it up to a point, and keeps names from running into each other. */
  function letterSize() {
    const probe = el('span', { className: 'probe', textContent: 'Equestrian Center' });
    $('map').append(probe);
    pen.font = `16px ${getComputedStyle(document.body).fontFamily}`;
    const phone = probe.offsetWidth / pen.measureText(probe.textContent).width || 1, rem = parseFloat(getComputedStyle(document.documentElement).fontSize) / 16;
    probe.remove();
    big = Math.min(phone * rem, 1.25);
    box.parentElement.style.setProperty('--big', big / phone);
    box.parentElement.style.setProperty('--even', 1 / phone);
  }
  const pen = document.createElement('canvas').getContext('2d');
  let settled = null;
  function drawNames(taken) {
    names.clearLayers();
    if (bare) return;
    const zoom = map.getZoom(), letters = { 1: 14 * big, 2: 11.5 * big, 3: 12 * big };
    const shown = places.filter(p => p.lat !== null && p.type !== 'Area' && (rank(p) === 1 || (rank(p) === 2 ? zoom >= far - .3 : zoom > far + (/^(WELL|PROPANE)/.test(p.id) ? 1.4 : .5))));
    const items = shown.map(p => {
      const n = rank(p), text = zoom > far + 1.2 ? p.name : p.name.replace(/^Paddock /, '');
      pen.font = `${n === 1 ? 700 : 600} ${letters[n]}px ${getComputedStyle(document.body).fontFamily}`;
      return { p, n, text, w: pen.measureText(text).width / 2 + 2, h: letters[n] * .62, pin: point(toMap(p.lat, p.lng)) };
    });
    const put = i => {
      const m = L.marker(fromPoint(i.q), { title: i.p.name, interactive: can.includes('work'), zIndexOffset: i.n === 1 ? 500 : 0,
        icon: L.divIcon({ className: `name n${i.n}`, iconSize: null, html: el('span', { textContent: i.text }).outerHTML }) });
      m.on('click', e => { if (!took(e.latlng)) peek(i.p.id); }).addTo(names);
      if (i.away) L.polyline([i.from, i.q].map(fromPoint), { color: night.matches ? '#f3f6f1' : '#2b2622', weight: 1, interactive: false }).addTo(names);
    };

    // Each building's name tries the places around it, near ones first, and settles where it covers the least.
    const first = items.filter(i => i.n === 1), second = items.filter(i => i.n === 2);
    for (const i of first) {
      const own = outline(i.p.id), e = i.box = own.length ? edges(own) : around(i.pin, 5, 5), mid = i.pin.x = (e.l + e.r) / 2, high = i.pin.y = (e.t + e.b) / 2;
      const ring = (d, cost) => [[mid, e.b + i.h + d, 0], [mid, e.t - i.h - d, 1], [e.r + i.w + d, high, 1], [e.l - i.w - d, high, 1],
        [e.r + i.w * .6 + d, e.b + i.h + d, 2], [e.l - i.w * .6 - d, e.b + i.h + d, 2], [e.r + i.w * .6 + d, e.t - i.h - d, 2], [e.l - i.w * .6 - d, e.t - i.h - d, 2]]
        .map(([x, y, c]) => ({ q: L.point(x, y), cost: c + cost, away: cost > 0 }));
      i.tries = zoom < far - .3 ? ring(2, 0) : [...ring(2, 0), ...ring(14, 14), ...ring(28, 20), ...ring(44, 28)];   // farther away, a thin line leads to it
      i.at = i.tries[0];
    }
    const frameBox = Math.abs(zoom - far) < .3 && !map.getBearing() && edges([home.getNorthWest(), home.getSouthEast()].map(point));
    const gap = (a, b) => Math.hypot(Math.max(0, a.l - b.r, b.l - a.r), Math.max(0, a.t - b.b, b.t - a.b));
    const crosses = (p, q, b) => [.1, .2, .3, .4, .5, .6, .7, .8, .9].some(k => { const x = p.x + (q.x - p.x) * k, y = p.y + (q.y - p.y) * k; return x > b.l && x < b.r && y > b.t && y < b.b; });
    const price = (i, t) => {
      const b = around(t.q, i.w, i.h);
      let n = t.cost;
      const mine = gap(b, i.box);
      for (const o of first) if (o !== i) {
        const name = around(o.at.q, o.w, o.h);
        n += (over(b, name) ? 1000 : 0) + (over(b, o.box) ? 60 : 0) + (gap(b, o.box) < mine ? 25 : 0);   // not on another building, nor closer to it
        if (t.away) n += (crosses(i.pin, t.q, name) ? 40 : 0) + (crosses(i.pin, t.q, o.box) ? 15 : 0);
        if (o.at.away) n += crosses(o.pin, o.at.q, b) ? 40 : 0;
      }
      for (const d of taken) n += over(b, d) * .3;
      for (const o of second) n += over(b, around(o.pin, o.w, o.h)) * .12;
      if (frameBox) n += 30 * (Math.max(0, frameBox.l + 4 - b.l) + Math.max(0, b.r - frameBox.r + 4));
      return n;
    };
    // Moving the map around keeps them where they are. Only a new zoom or other bubbles make them settle again.
    const o = first[0].pin, key = JSON.stringify([zoom, map.getBearing(), first.map(i => i.w), taken.map(b => [Math.round(b.l - o.x), Math.round(b.t - o.y)])]);
    let best = settled?.key === key ? settled : null;
    for (let go = best ? 8 : 0; go < 8; go++) {   // from a few different starts, the same ones each time, so names don't jump about
      first.forEach((i, k) => { i.at = i.tries[go && (go * 5 + k * 3) % i.tries.length]; });
      for (let round = 0, moved = true; moved && round < 6; round++) {
        moved = false;
        for (const i of first) for (const t of i.tries) if (price(i, t) < price(i, i.at)) { i.at = t; moved = true; }
      }
      const total = first.reduce((n, i) => n + price(i, i.at), 0);
      if (!best || total < best.total) best = { key, total, at: first.map(i => i.tries.indexOf(i.at)) };
    }
    settled = best;
    first.forEach((i, k) => { i.at = i.tries[best.at[k]]; });
    const boxes = [...taken];
    for (const i of first) {
      const b = around(i.at.q, i.w, i.h);
      if (first.some(o => o !== i && ((o.done && over(b, around(o.at.q, o.w, o.h))) || (zoom < far - .3 && over(b, o.box))))) continue;   // no room: waits until you zoom in
      Object.assign(i, { done: true, q: i.at.q, away: i.at.away, from: i.pin });
      boxes.push(b);
      put(i);
    }
    // A number steps aside inside its own paddock when a name is in the way.
    for (const i of second) {
      const at = shapes.filter(s => s.place === i.p.id && LOOK[s.kind] && s.kind !== 'Building').flatMap(s => s.at.map(c => point(toMap(...c)))).map(q => [q.y, q.x]);
      const tries = [i.pin];
      for (let d = 4; at.length && d < 60; d += 4) for (let a = 0; a < 8; a++) {
        const q = L.point(i.pin.x + d * Math.cos(a * Math.PI / 4), i.pin.y + d * Math.sin(a * Math.PI / 4));
        if (within([q.y, q.x], at)) tries.push(q);
      }
      const cover = q => boxes.reduce((n, b) => n + over(b, around(q, i.w, i.h)), 0);
      i.q = tries.find(q => !cover(q)) || tries.reduce((a, b) => cover(b) < cover(a) ? b : a);
      boxes.push(around(i.q, i.w, i.h));
      put(i);
    }
    for (const i of items.filter(i => i.n === 3)) {
      const b = around(i.q = i.pin, i.w, i.h);
      if (boxes.some(o => over(o, b))) continue;
      boxes.push(b);
      put(i);
    }
  }

  const called = t => /^FE-/.test(t.id) ? t.id : t.type;
  /** One button for each kind of thing: tap to hide it, tap to show it. */
  function drawFilters() {
    const kinds = Object.keys(DOTS).filter(k => things.some(t => t.type === k));
    $('filters').hidden = !!aiming;
    const label = el('button', { type: 'button', textContent: 'Names', ariaPressed: String(!bare), onclick: async () => { bare = !bare; draw(); await Store.set('bare', bare); } });
    $('filters').replaceChildren(label, ...kinds.map(k => {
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
    else if (draft.rooms[0] === 'Exterior') floors[draft.place] = OUTSIDE;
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
    const wall = !room && near() && hasRooms(place) && floorNow(place) === OUTSIDE && 'Exterior';
    aiming.got = { at: spot, place, room: room ? room.name : wall || '' };
    askSpot([aiming.got.room, placeName(place)].filter(Boolean).join(', '));
  }
  function stopAim(got) {
    const { done, pin } = aiming;
    aiming = null;
    pin?.remove();
    $('pin').replaceChildren();
    say('');
    done(got);
  }

  /** While a spot is being picked or a pin is being moved, a tap anywhere is that spot. */
  function took(at) {
    if (aiming) mark(at);
    else if (moving) moving.pin.setLatLng(at);
    return !!(aiming || moving);
  }

  function choose(list) {
    show(null);
    $('pin').replaceChildren(...list.map(t => el('button', { type: 'button', textContent: [called(t), t.spot || t.sub || (t.place ? placeName(t.place) : t.area)].join(', ') + (wrong(t) ? ` (${t.status})` : ''), onclick: () => show(t) })));
  }

  const line = (a, b) => b ? [el('p', { textContent: a ? `${a}: ${b}` : b })] : [];
  const title = t => el('h2', { textContent: called(t) === t.type ? t.type : `${t.type} ${t.id}` });
  const mover = t => el('button', { type: 'button', textContent: 'Move pin', onclick: () => move(t) });
  const closer = () => el('button', { type: 'button', className: 'quiet', textContent: 'Close', onclick: () => show(null) });
  const whereOf = t => [t.sub !== 'General' && t.sub, t.place ? placeName(t.place) : homeOf(t)?.name || t.area].filter(Boolean).join(', ');

  /** Tapping a dot says what it is, just below the map. More opens the whole card. */
  function show(t) {
    if ($('mapSays').textContent === 'Saved.') say('');
    open = t;
    peeking = false;
    $('pin').classList.remove('card');
    $('pin').replaceChildren(...(t ? [title(t), ...line('', whereOf(t)), ...line('', t.spot), ...(wrong(t) ? line('Status', t.status) : []),
      el('button', { type: 'button', textContent: 'More', onclick: () => card(t) }), mover(t), closer()] : []));
    draw();
  }

  /** Everything about it, with its photos. */
  function card(t) {
    const photos = el('div', { className: 'photos' });
    $('pin').classList.add('card');
    $('pin').replaceChildren(title(t), ...line('', whereOf(t)), ...line('', t.spot),
      ...(t.lat === null ? line('', 'No exact spot yet. Move the pin to where it is.') : []),
      ...line('Status', t.status), ...line('Gauge', t.gauge), ...line('Type', t.size), ...line('Next service', t.service), ...line('Notes', t.notes),
      mover(t), closer(), photos);
    $('pin').scrollTop = 0;
    if (t.entry) showPhotos(t, photos);
  }

  /** Tapping a room, a paddock or a name says what it is too. More opens its page. */
  function peek(id, room) {
    show(null);
    peeking = true;
    $('pin').replaceChildren(el('h2', { textContent: room || placeName(id) }), ...line('', room && placeName(id)),
      el('button', { type: 'button', textContent: 'More', onclick: () => go({ name: 'place', place: id, ...(room && { room }) }) }), closer());
  }

  async function showPhotos(t, into) {
    into.textContent = 'Getting the photos.';
    try {
      const { photos } = await Server.call('photos', { entry: t.entry });
      into.textContent = photos.length ? '' : 'No photos yet.';
      for (const [i, id] of photos.entries()) {
        const { data } = await Server.call('photo', { id });
        into.append(el('img', { src: URL.createObjectURL(bytes(data)), alt: `${called(t)}, photo ${i + 1}` }));
      }
    } catch (err) { into.append(el('p', { textContent: err.stop ? err.message : 'No answer. Photos need signal.' })); }
  }

  const toWall = ([y, x], r) => Math.min(...r.at.map(([b, a], i) => {   // metres
    const [d, c] = r.at[(i + 1) % 4], k = Math.max(0, Math.min(1, ((x - a) * (c - a) + (y - b) * (d - b)) / ((c - a) ** 2 + (d - b) ** 2)));
    return Math.hypot(a + k * (c - a) - x, b + k * (d - b) - y);
  })) * r.real[2] / Math.hypot(r.at[1][0] - r.at[0][0], r.at[1][1] - r.at[0][1]);
  /** The room a moved pin is in now. On a wall of its own room it stays there. */
  function roomAt(t, { lat, lng }) {
    const mine = roomOf(t), at = toMap(lat, lng), place = homeOf(t)?.id;
    if (!hasRooms(place) || floorNow(place) === OUTSIDE || mine.some(r => r.floor === floorNow(place) && (within(at, r.at) || toWall(at, r) < 1))) return '';
    return drawnRooms().find(r => r.place === place && r.floor === floorNow(place) && within(at, r.at))?.name || '';
  }

  let slid = 0;                                            // when a held pin was let go
  /** Press and hold a pin, then slide it. */
  function holdable(t, dot) {
    dot.addEventListener('contextmenu', e => e.preventDefault());
    dot.addEventListener('pointerdown', down => {
      if (aiming || moving || !down.isPrimary) return;
      const stop = new AbortController(), on = (kind, fn) => document.addEventListener(kind, fn, { signal: stop.signal });
      let pin = null, off;
      const timer = setTimeout(() => {
        map.dragging.disable();
        open = t;
        off = map.latLngToContainerPoint(t.pin.getLatLng()).subtract(map.mouseEventToContainerPoint(down));
        move(t);
        pin = t.pin;
        navigator.vibrate?.(30);
      }, 350);
      on('pointermove', e => {
        if (e.pointerId !== down.pointerId) return;
        if (pin) pin.setLatLng(map.containerPointToLatLng(map.mouseEventToContainerPoint(e).add(off)));
        else if (Math.hypot(e.clientX - down.clientX, e.clientY - down.clientY) > 8) { clearTimeout(timer); stop.abort(); }
      });
      const up = e => {
        if (e.pointerId !== down.pointerId) return;
        clearTimeout(timer);
        stop.abort();
        if (pin) { slid = Date.now(); map.dragging.enable(); }
      };
      on('pointerup', up);
      on('pointercancel', up);
    });
  }

  function move(t) {
    moving = t;
    const from = t.pin.getLatLng();
    t.pin.dragging?.enable();
    t.pin.getElement().classList.add('on');
    say('Tap where it belongs, or drag the pin.');
    const done = () => { moving = null; say(''); };
    const save = el('button', { type: 'button', className: 'main', textContent: 'Save spot', onclick: async () => {
      const to = fromMap(t.pin.getLatLng());
      save.disabled = true;
      try {
        await Server.call('move', { id: t.id, ...to, room: roomAt(t, to) });
        Object.assign(t, to);
        await Store.set('things', things.map(({ pin, ...x }) => x));
        done(); show(t); say('Saved.');
      } catch (err) { save.disabled = false; say(err.stop ? err.message : 'Not saved. Moving a pin needs signal.'); }
    } });
    $('pin').classList.remove('card');
    $('pin').replaceChildren(title(t), save,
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
      things = list.map(t => Object.assign(things.find(o => o.id === t.id) || {}, t));   // the same objects, so an open card keeps its pin
      got = Date.now();
      await Store.set('things', things);
      const still = open && things.find(t => t.id === open.id);
      if (!open && !aiming && !peeking) $('pin').replaceChildren();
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
  /** The farm as a small picture for the front. */
  let pictured = false;
  async function small(into) {
    if (pictured || !can.includes('map')) return;
    pictured = true;
    const all = await Store.get('shapes') || (await Server.call('things').catch(() => ({}))).shapes || [];
    if (!all.length) { pictured = false; return; }
    if (!await Store.get('shapes')) await Store.set('shapes', all);
    const flat = Math.cos(39.21 * Math.PI / 180), xy = ([lat, lng]) => [lng * flat * 1e5, -lat * 1e5];
    const box = all.filter(s => s.kind === 'Building').flatMap(s => s.at.map(xy)), xs = box.map(c => c[0]), ys = box.map(c => c[1]);
    const x = Math.min(...xs) - 25, y = Math.min(...ys) - 25, kinds = Object.keys(LOOK), ns = 'http://www.w3.org/2000/svg';
    const svg = document.createElementNS(ns, 'svg');
    svg.setAttribute('viewBox', `0 0 ${Math.max(...xs) - x + 25} ${Math.max(...ys) - y + 25}`);
    svg.setAttribute('preserveAspectRatio', 'xMidYMid slice');
    into.style.aspectRatio = svg.getAttribute('viewBox').split(' ').slice(2).join(' / ');   // the whole farm shows
    for (const s of all.filter(s => LOOK[s.kind]).sort((a, b) => kinds.indexOf(a.kind) - kinds.indexOf(b.kind))) {
      const line = document.createElementNS(ns, s.kind === 'Road' || s.kind === 'Trail' ? 'polyline' : 'polygon');
      line.setAttribute('points', s.at.map(xy).map(c => `${(c[0] - x).toFixed(1)},${(c[1] - y).toFixed(1)}`).join(' '));
      line.setAttribute('class', s.kind);
      svg.append(line);
    }
    into.prepend(svg);
  }
  return { small, refresh, show: shown, bytes, aim, cancel: () => { if (aiming) stopAim(null); } };
})();
