// The map, drawn or satellite. A name or an outline opens that place, a dot shows that extinguisher.
const FarmMap = (() => {
  const box = $('mapBox'), asleep = () => box.hidden || box.inert;   // under a card it stays as it is
  let map, set, me, far, things = [], open = null, held = null, saving = 0, got = 0;   // held: a pin under a finger
  let shapes = [], drawn, photo, roads = [], satellite = false, menu;   // the drawn map, the pictures, and the button that opens the views
  let floors = {}, kinds = [], attention = true, home, peeked = null, tapped = null, marked = null;     // the floor shown in each building, the kinds switched on, whether what needs somebody shows, the opening view, what was tapped, and the mark on that spot
  const DROP = '<svg viewBox="0 0 30 40" aria-hidden="true"><path d="M15 39C15 39 28 23.5 28 14A13 13 0 0 0 2 14C2 23.5 15 39 15 39Z"/><circle cx="15" cy="14" r="5"/></svg>';
  const NEED = '#e0a92e';                                  // the one color for what waits for somebody
  // What the map can show, in groups. From afar a group has one color. Up close each kind has its own shade of it and a small sign,
  // because shades alone are hard to tell apart in the sun. Dark signs on the light shades. A new kind only needs a line here.
  const sign = d => `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="${d}"/></svg>`, inked = d => `<svg class="lines" viewBox="0 0 24 24" aria-hidden="true"><path d="${d}"/></svg>`;
  const GROUPS = {
    Safety: { color: '#d8383a', sign: sign('M12 2l8 3v6c0 5.2-3.3 9-8 11-4.7-2-8-5.8-8-11V5z'), kinds: {
      Extinguisher: ['Extinguishers', '#d8383a', sign('M9 9.5h6a1.5 1.5 0 0 1 1.5 1.5v9.5A1.5 1.5 0 0 1 15 22H9a1.5 1.5 0 0 1-1.5-1.5V11A1.5 1.5 0 0 1 9 9.5zM10.5 5.5h3v3h-3zM5 2.8h11.5v2.4H8.2L5.4 9.5 3.5 8.4z')],
      'First aid kit': ['First aid kits', '#f08a80', '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M8.7 3h6.6v5.7H21v6.6h-5.7V21H8.7v-5.7H3V8.7h5.7z"/></svg>'],
      Defibrillator: ['AEDs', '#8f1d2c', '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 22C4.6 16.2 1.5 12.6 1.5 8.5A5.6 5.6 0 0 1 12 5.7a5.6 5.6 0 0 1 10.5 2.8c0 4.1-3.1 7.7-10.5 13.5z"/><path class="bolt" d="M13.9 6.6l-5.6 6.7h3.2l-1.4 5 5.7-7h-3.3z"/></svg>'],
      'Smoke detector': ['Smoke detectors', '#f6b9b3', inked('M4 9.5h16v2a3 3 0 0 1-3 3H7a3 3 0 0 1-3-3zM9 18.5v.5M12 18.5v2.5M15 18.5v.5M8 5.5h8')] } },
    Water: { color: '#3f97e8', sign: sign('M12 2c4 5.2 6.8 8.6 6.8 12.6a6.8 6.8 0 0 1-13.6 0C5.2 10.6 8 7.2 12 2z'), kinds: {
      'Water shutoff': ['Water shutoffs', '#14508f', inked('M2.5 14h19M12 14V6M7 6h10')],
      'Yard hydrant': ['Yard hydrants', '#2a78cc', inked('M9 21V8h5v13M6 21h11M14 9h4v4M9 8V5l-4-2')],
      Spigot: ['Spigots', '#3f97e8', inked('M4 10h9a5 5 0 0 1 5 5v2M9 10V5M5.5 5h7M18 20.5v.5')],
      Waterer: ['Waterers', '#7dbbf5', inked('M3 9h18l-2 10H5zM7 13.5c1.7-1.5 3.3 1.5 5 0s3.3 1.5 5 0')],
      Well: ['Wells', '#b9dcfb', inked('M4 11h16M6 11v9h12v-9M7 11V5l5-3 5 3v6M12 5v4')],
      'Water heater': ['Water heaters', '#0b3157', inked('M7 2.5h10v19H7zM12 17.5c-2.2 0-3-1.4-3-2.8 0-1.8 1.8-2.6 2.4-4.7 1.9 1.2 3.6 2.8 3.6 4.7 0 1.6-1 2.8-3 2.8z')] } },
    HVAC: { color: '#0f9d8f', sign: inked('M12 2v20M3.4 7l17.2 10M20.6 7L3.4 17'), kinds: {
      'Mini split': ['Mini splits', '#0f9d8f', inked('M3 5h18v7H3zM6.5 9h8M7 15.5c0 2-1.5 2-1.5 4M12 15.5v4M17 15.5c0 2 1.5 2 1.5 4')],
      Thermostat: ['Thermostats', '#8fdcd2', inked('M12 14.5V6a2.5 2.5 0 0 0-5 0v8.5a4.5 4.5 0 1 0 5 0zM9.5 9v8.5M15.5 6h4M15.5 10h3')],
      'Outdoor unit': ['Outdoor units', '#0a5f57', inked('M3 4.5h18v15H3zM12 7.5a4.5 4.5 0 1 0 0 9 4.5 4.5 0 0 0 0-9zM12 7.5v9M7.5 12h9')] } },
    Fences: { color: '#9a6a3a', sign: inked('M6 4v17M18 4v17M2 9h20M2 16h20'), kinds: {
      Gate: ['Gates', '#9a6a3a', inked('M3 4v17M21 4v17M3 7h18M3 18L21 7M3 18h18')],
      'Fence energizer': ['Fence energizers', '#d3a877', sign('M13.5 2L5 13.5h5.5L9 22l9-12h-6z')] } },
    Electrical: { color: '#a85bd0', sign: sign('M13.5 2L5 13.5h5.5L9 22l9-12h-6z'), kinds: {
      'Breaker panel': ['Breaker panels', '#7a35a3', inked('M5 2.5h14v19H5zM9 7h6M9 12h6M9 17h6')],
      Generator: ['Generators', '#c98fe6', inked('M3 8h18v10H3zM7 8V5h7v3M6 18v2.5M18 18v2.5M12.8 10.2l-2.6 3h3.4l-2.4 2.8')],
      Outlet: ['Outlets', '#dfc0f3', inked('M4 3h16v18H4zM9.5 7.5v3.5M14.5 7.5v3.5M10.5 16h3')],
      Switch: ['Switches', '#4a1c68', inked('M6 2.5h12v19H6zM10.2 7.5h3.6v9h-3.6zM10.2 12h3.6')] } },
    Locks: { color: '#5c6f82', sign: inked('M5 11h14v10H5zM8 11V7.5a4 4 0 0 1 8 0V11M12 15v2.5'), kinds: {
      Lock: ['Locks', '#5c6f82', inked('M5 11h14v10H5zM8 11V7.5a4 4 0 0 1 8 0V11M12 15v2.5')] } }   // outlets, switches, lights and locks stay off the map: they belong in Plans
  };
  const KIND = { Problem: { many: 'To fix', color: '#b35c00', sign: '' }, 'Work done': { many: 'Work done', color: '#2e7d32', sign: '' }, Photo: { many: 'Photos', color: '#1f5f99', sign: '' } };
  for (const [group, g] of Object.entries(GROUPS)) for (const [k, [many, color, sign]] of Object.entries(g.kinds)) KIND[k] = { many, color, sign, group };
  const about = k => KIND[k] || KIND.Photo;
  const secret = t => ['Electrical', 'Locks'].includes(about(t.type).group);   // only Peter and Tyler get these. Nothing that starts at such a pin may end up in the shared sheets
  // The sign of a group or a kind, for the report. These two are never on the map.
  const OFF = { Item: ['#c9a227', inked('M3 7.5l9-5 9 5v9l-9 5-9-5zM3 7.5l9 5 9-5M12 12.5v9')], Photo: ['#8b979c', inked('M5 3h14v18H5zM8.5 8h7M8.5 12h7M8.5 16h4')] };
  const signFor = k => { const g = GROUPS[k], [color, sign] = g ? [g.color, g.sign] : OFF[k] || [about(k).color, about(k).sign]; return { tint: tint(color), sign }; };
  /** The color of a dot, and of the sign on it: dark where white would be hard to see. */
  const tint = c => { const [r, g, b] = [1, 3, 5].map(i => parseInt(c.slice(i, i + 2), 16) / 255).map(v => v <= .04045 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4); return `--dot:${c};--sign:${.2126 * r + .7152 * g + .0722 * b > .3 ? '#1d1b18' : '#fff'}`; };
  const DAY = {   // back to front. Buildings stand out, everything else stays pale.
    Property: { color: '#98a086', weight: 1.5, dashArray: '7 6', fill: false },
    Field: { color: '#cdd3b4', weight: 1, fillColor: '#ecebd3', fillOpacity: 1 },
    Paddock: { color: '#a3b892', weight: 1, fillColor: '#d8e5c9', fillOpacity: 1 },
    Garden: { color: '#8fae78', weight: 1, fillColor: '#c4dbb0', fillOpacity: 1 },
    Trail: { color: '#86b596', weight: 2 },
    Water: { color: '#94bdd4', weight: 1, fillColor: '#bfdcec', fillOpacity: 1 },
    Arena: { color: '#b3b1aa', weight: 1, fillColor: '#d9d7d0', fillOpacity: 1 },
    Lot: { stroke: false, fillColor: '#fff', fillOpacity: 1 },
    Dock: { color: '#8a5a2b', weight: 1.5, fillColor: '#cfa570', fillOpacity: 1 },
    Road: { color: '#fff', weight: 4 },
    Building: { color: '#6e130e', weight: 2, fillColor: '#b3261e', fillOpacity: 1 }
  };
  const NIGHT = {
    Property: { color: '#6b7a68', weight: 1.5, dashArray: '7 6', fill: false },
    Field: { color: '#4c553d', weight: 1, fillColor: '#2d3324', fillOpacity: 1 },
    Paddock: { color: '#4a6650', weight: 1, fillColor: '#26392a', fillOpacity: 1 },
    Garden: { color: '#64885f', weight: 1, fillColor: '#355238', fillOpacity: 1 },
    Trail: { color: '#5d8a6b', weight: 2 },
    Water: { color: '#5b9cc4', weight: 1, fillColor: '#2c5a78', fillOpacity: 1 },
    Arena: { color: '#6b716a', weight: 1, fillColor: '#3a4039', fillOpacity: 1 },
    Lot: { stroke: false, fillColor: '#3a4039', fillOpacity: 1 },
    Dock: { color: '#d3a877', weight: 1.5, fillColor: '#7d5a35', fillOpacity: 1 },
    Road: { color: '#6f786f', weight: 4 },
    Building: { color: '#ffd9d2', weight: 2, fillColor: '#b8473b', fillOpacity: 1 }
  };
  const night = matchMedia('(prefers-color-scheme: dark)');
  let LOOK = night.matches ? NIGHT : DAY;
  night.onchange = () => { LOOK = night.matches ? NIGHT : DAY; if (map) { sketch(); draw(); } if (mini?.about) { sketchSmall(mini.about); tidy(); } };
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

  // The satellite pictures are kept on the phone after the first time, so they open without signal.
  const fetched = new Map();                               // what came in so far, in case the signal drops half way
  async function newest(m, tell = () => {}) {
    let here = 0;
    const all = await Promise.all(m.pictures.map(async p => {
      if (!fetched.has(p.id)) fetched.set(p.id, fromBase64((await Server.call('picture', { id: p.id })).data));
      tell(++here / m.pictures.length);
      return { box: p.box, blob: fetched.get(p.id) };
    }));
    const kept = { ...m, pictures: all };
    await Store.set('map', kept);
    fetched.clear();
    return kept;
  }
  let compared = false;
  async function pictures() {
    const kept = await Store.get('map');
    if (kept) { if (!compared) { compared = true; renewed(kept).catch(() => { compared = false; }); } return kept.pictures; }
    say('Getting the satellite picture. This happens once.');
    const m = (await waiting((async () => newest((await Server.call('map')).map, progress))())).pictures;
    compared = true;
    say('');
    return m;
  }
  /** The farm got other pictures: they are fetched quietly while the old ones stay on the map, then take their place. */
  async function renewed(kept) {
    const { map: m } = await Server.call('map');
    if (m.version === kept.version) return;
    const next = await layer((await newest(m)).pictures), old = photo;
    photo = next;
    if (old && map.hasLayer(old)) { next.addTo(map); old.remove(); }
  }
  const layer = async list => L.layerGroup(await Promise.all(list.map(async p => {   // ready to show before it is put on the map
    const img = el('img', { src: URL.createObjectURL(p.blob) });
    await img.decode();
    return L.imageOverlay(img, [[-p.box[3], p.box[0]], [-p.box[1], p.box[2]]]);
  })));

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
        if (turns && Math.abs(apart(map.getBearing(), 0)) < 8) turnTo(0, { animate: true });
        draw();
      });
    });
  }

  /** One button on the map opens the views: floors, what to show, satellite. */
  function views(open) {
    if (!document.body.classList.contains('full')) return;   // with no map, the menu is simply the page
    $('views').hidden = !open;
    if (open) turnTo(fancy() ? 'mapFold' : '');             // the Fancy menu starts with what the map shows
    if (menu) menu.ariaExpanded = String(open);
  }

  const script = src => new Promise((ok, no) => document.head.append(el('script', { src, onload: ok, onerror: no })));

  let parts = null;
  const ready = () => parts ||= (async () => {
    if (!window.L) await script('leaflet.js');
    if (!L.Map.TouchRotate) await script('leaflet-rotate.js');
  })().catch(err => { parts = null; throw err; });

  /** Shows the whole farm, with some air around it. */
  function fit(now) {
    const farm = L.latLngBounds(places.filter(p => p.type === 'Building' && p.lat !== null).map(p => toMap(p.lat, p.lng)));
    const tight = farm.pad(.1);
    far = Math.log2(Math.min(innerWidth / (tight.getEast() - tight.getWest()), innerHeight / (tight.getNorth() - tight.getSouth())));   // the zoom where it fills the screen
    const whole = farm.pad(.2);
    map.fitBounds(whole, now && { animate: false });
    home = whole;                                          // only now: nothing is drawn before the map has its first view
  }

  // The front page is this map, at rest on the whole farm. Moving in is a step of its own: Back, or zooming out again, returns.
  let resting = false;
  const away = () => map.getBearing() !== 0 || Math.abs(map.getZoom() - map.getBoundsZoom(home)) > .08 || map.latLngToContainerPoint(home.getCenter()).distanceTo(map.getSize().divideBy(2)) > 30;
  function settle() {
    if (!home || asleep() || fingers || draft) return;
    if (resting && view.name === 'home' && away()) { resting = false; go({ name: 'map' }); }
    else if (!resting && view.name === 'map' && !away()) { resting = true; history.back(); }
  }
  async function whole() {
    const still = resting;
    resting = true;
    if (still || !home) return shown();
    show(null);
    say('');
    map.stop();
    if (map.getBearing()) map.setBearing(0);
    fit();
    shown();
  }

  let having = null;
  /** What both maps need: the parts of Leaflet, how the farm lies on the map, and its outlines. */
  const basics = () => having ||= (async () => {
    await ready();
    set = await Store.get('mapSet') || await Store.get('map') || (await Server.call('map')).map;
    await Store.set('mapSet', { ...set, pictures: set.pictures.map(({ box }) => ({ box })) });
    if (!shapes.length) shapes = await Store.get('shapes') || [];
    if (!shapes.length) {                                  // kept from the first time on, so opening never waits for the farm's answer again
      shapes = (await Server.call('things').catch(() => ({}))).shapes || [];
      if (shapes.length) await Store.set('shapes', shapes);
    }
  })().catch(err => { having = null; throw err; });

  async function start() {
    if (map) return;
    await basics();
    satellite = await Store.get('satellite') || false;
    map = L.map('map', { crs: L.CRS.Simple, minZoom: -4, maxZoom: 5, zoomSnap: 0, attributionControl: false, rotate: true, touchRotate: true, rotateControl: false });
    smooth();
    steady();
    const area = ([l, t, r, b]) => [[-b, l], [-t, r]];
    drawn = L.layerGroup();
    const button = L.control({ position: 'topright' });
    button.onAdd = () => {
      menu = el('button', { type: 'button', className: 'turn menu', ariaLabel: 'Menu', ariaExpanded: 'false', onclick: () => views($('views').hidden) }, el('i'), el('span'));
      L.DomEvent.disableClickPropagation(menu);
      return menu;
    };
    button.addTo(map);
    $('satellite').onclick = async () => { satellite = !satellite; if (!fancy()) views(false); look(); Store.set('satellite', satellite); };
    map.on('movestart click', () => views(false));
    const finder = L.control({ position: 'topright' });
    finder.onAdd = () => {
      const b = el('button', { type: 'button', className: 'turn me', ariaLabel: 'Zoom on me', title: 'Zoom on me', onclick: zoomOnMe });
      finderButton = b;
      findable();
      b.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="6.5"/><circle class="dot" cx="12" cy="12" r="2.6"/><path d="M12 1.5v4M12 18.5v4M1.5 12h4M18.5 12h4"/></svg>';
      L.DomEvent.disableClickPropagation(b);
      return b;
    };
    finder.addTo(map);
    const compass = L.control({ position: 'topright' });
    compass.onAdd = () => {
      north = el('button', { type: 'button', className: 'turn north', hidden: true, ariaLabel: 'Turn north up', onclick: () => map.setBearing(0, { animate: true }) }, el('i'), 'N');
      L.DomEvent.disableClickPropagation(north);
      return north;
    };
    compass.addTo(map);
    map.setMaxBounds(L.latLngBounds(area(set.pictures[0].box)).pad(.5));
    fit(true);
    new ResizeObserver(() => { if (!box.hidden) { map.invalidateSize({ animate: false }); if (resting) fit(true); letterSize(); draw(); } }).observe($('map'));
    letterSize();
    map.on('click', e => { if (near() && !peeked && !open) { const { place, room } = whereIs(e.latlng); peek(place, room, e.latlng); } else show(null); });   // open ground close by is a spot too
    map.on('moveend rotateend', () => setTimeout(settle));
    $('map').addEventListener('click', land_, true);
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
      const shape = L[line ? 'polyline' : 'polygon'](s.at.map(c => toMap(...c)), { ...LOOK[s.kind], interactive: here, smoothFactor: 0, renderer: ground }).addTo(drawn);
      if (s.kind === 'Road') roads.push(shape);
      if (here) shape.on('click', e => {
        L.DomEvent.stopPropagation(e);
        if (s.kind === 'Building' && hasRooms(s.place)) enter(s.place);
        else peek(s.place, s.room || '', e.latlng);
      });
    }
    roomsDrawn = '';
  }

  /** Shows the drawn map or the satellite picture. */
  async function look() {
    if (satellite || !shapes.length) {
      try {
        photo ||= await layer(await pictures());
      } catch { satellite = false; say('The satellite picture needs signal the first time.'); }
    }
    const sat = !!photo && (satellite || !shapes.length);
    if (photo) sat ? photo.addTo(map) : photo.remove();
    sat ? drawn.remove() : drawn.addTo(map);
    box.classList.toggle('drawn', !sat);
    $('satellite').ariaPressed = String(sat);
    $('satellite').hidden = !shapes.length;
    draw();
  }

  // ---------- rooms ----------
  const frame = id => shapes.find(s => s.kind === 'Frame' && s.place === id)?.at;   // where the building's own metres start, and 10 m along each side
  const inMetres = (id, f = frame(id)) => ([a, b]) => toMap(...[0, 1].map(i => f[0][i] + (f[1][i] - f[0][i]) * a / 10 + (f[2][i] - f[0][i]) * b / 10));
  /** Lines of a floor in the building's own metres, two ends for each. In the Outlines tab the ends stand two by two under the kind
   *  "Doors, First floor" (every gap in a wall), "Open, First floor" (the gaps with nothing to open) or "Walls, First floor" (loose walls inside a room). */
  function linesOf(kind, id, floor) {
    const own = ownOf(id, shapes.filter(s => s.kind === kind + ', ' + floor && s.place === id).flatMap(s => s.at));
    return own.flatMap((p, i) => i % 2 ? [[own[i - 1], p]] : []);
  }
  function ownOf(id, at) {
    const f = frame(id);
    if (!f || !at.length) return [];
    const [a, b] = [1, 2].map(k => [0, 1].map(i => (f[k][i] - f[0][i]) / 10)), all = a[0] * b[1] - a[1] * b[0];
    return at.map(c => { const [u, v] = [c[0] - f[0][0], c[1] - f[0][1]]; return [(u * b[1] - v * b[0]) / all, (v * a[0] - u * a[1]) / all]; });
  }
  /** The stairs you can take from a floor. In the Outlines tab each has a row: "Stairs up to second floor, First floor". The words in front of the comma stand on the map.
   *  Four corners for each flight, in the order you walk it: both ends of its first step, then both ends of its last one. */
  const stairsOf = (id, floor) => shapes.filter(s => s.place === id && /^Stairs (up|down) to /.test(s.kind) && s.kind.endsWith(', ' + floor)).map(s => {
    const says = s.kind.slice(7, -floor.length - 2);
    return { says: says[0].toUpperCase() + says.slice(1), ...flightsOf(ownOf(id, s.at)) };
  });
  /** What to draw on a floor besides its rooms: every gap, the doors that stand in one, and the loose walls. A gap that is also "Open" gets no door. */
  function doorsOf(id, floor) {
    const same = (a, b) => a.every((p, i) => Math.hypot(p[0] - b[i][0], p[1] - b[i][1]) < .1), given = linesOf('Doors', id, floor), open = linesOf('Open', id, floor);
    return { gaps: [...given, ...open], doors: given.filter(d => !open.some(o => same(d, o))), walls: linesOf('Walls', id, floor) };
  }
  const poly = r => { const [x, y, w, h] = r.real; return [[x, y], [x + w, y], [x + w, y + h], [x, y + h]].map(inMetres(r.place)); };
  /** A floor as it is drawn: the ground of every part, then its walls, open at every gap, then the doors. No wall runs through a room that has several parts. */
  function drawWalls(rooms, look, each) {
    for (const r of rooms) each(L.polygon(r.at, { ...look, stroke: false }), r.name);
    if (!rooms.length) return;
    const { place, floor } = rooms[0], { gaps, doors, walls } = doorsOf(place, floor), onMap = lines => lines.map(l => l.map(inMetres(place)));
    const line = (at, more) => at.length && each(L.polyline(onMap(at), { ...look, fill: false, interactive: false, ...more }));
    line(walls);
    for (const name of new Set(rooms.map(r => r.name))) line(wallsOf(rooms.filter(r => r.name === name).map(r => r.real), .06, gaps));
    for (const s of stairsOf(place, floor)) { line(s.steps, { weight: 1, opacity: .55 }); line(s.arrow, { color: night.matches ? '#8fc1ff' : '#1c62b8', weight: 2, lineCap: 'round' }); }
    line(leavesOf(rooms.map(r => r.real), doors), { color: night.matches ? '#e0a15a' : '#b4622d', weight: 5, lineCap: 'butt' });   // a door is a bar in the wall; an empty gap is a way through
  }
  let known = {};
  /** The rooms and building outlines in map spots, worked out once and kept until the lists change. */
  function facts() {
    const list = Places.rooms();
    if (known.list === list && known.shapes === shapes) return known;
    const rooms = list.filter(r => r.real && frame(r.place)).map(r => ({ ...r, at: poly(r) }));
    const buildings = new Map();
    for (const s of shapes.filter(s => s.kind === 'Building' && s.place && !s.room)) buildings.set(s.place, [...(buildings.get(s.place) || []), s.at.map(c => toMap(...c))]);
    return known = { list, shapes, rooms, buildings, homes: [...new Set(rooms.map(r => r.place))], spots: new WeakMap() };
  }
  const drawnRooms = () => facts().rooms;
  const OUTSIDE = 'Outside';                                // the building closed, with what is on its outside walls
  const floorsOf = id => [...new Set(Places.rooms().filter(r => r.place === id && r.real && !isYard(r)).map(r => r.floor)), OUTSIDE];
  const floorNow = id => floors[id] || floorsOf(id)[0];
  const isYard = r => r?.floor === OUTSIDE;               // a part under the open sky, such as a courtyard: its ground and its name show on every floor
  const shows = (r, floor = floorNow(r.place)) => isYard(r) || r.floor === floor;
  const within = ([y, x], at) => at.reduce((odd, [b, a], i) => { const [d, c] = at[(i + 1) % at.length]; return (b > y) !== (d > y) && x < (c - a) * (y - b) / (d - b) + a ? !odd : odd; }, false);
  const middle = at => [0, 1].map(i => at.reduce((n, c) => n + c[i], 0) / at.length);
  const size = r => r.real[2] * r.real[3];
  const hasRooms = id => !!frame(id) && Places.rooms().some(r => r.place === id && r.real);
  const enter = id => { show(null); map.fitBounds(L.latLngBounds(shapes.filter(s => s.kind === 'Building' && s.place === id).flatMap(s => s.at.map(c => toMap(...c)))), { paddingTopLeft: [10, 66], paddingBottomRight: [10, 10] }); };   // the rooms are inside
  const near = () => map.getZoom() > far + 1.4;           // close enough to look inside

  const OPEN = { stroke: false, fill: true, fillOpacity: 0 };   // nothing over the ground, but a tap finds it
  let roomsDrawn = '', roomNames = [];
  /** The rooms melt in while you zoom to a building, and out again. */
  function drawRooms(settling) {
    const { rooms, buildings, homes } = facts(), key = JSON.stringify([homes.map(id => [id, floorNow(id)]), night.matches, rooms.length, big, shapes.filter(s => /^(Doors|Open|Walls|Stairs)\b/.test(s.kind))]);
    const zoom = map.getZoom(), pane = map.getPane('rooms');
    pane.style.opacity = Math.max(0, Math.min(1, (zoom - far - .8) / .6));
    pane.classList.toggle('asleep', !near());
    if (key !== roomsDrawn) {
      roomsDrawn = key;
      inside.clearLayers();
      roomNames = [];
      stairNames = [];
      plans = {};
      const wall = night.matches ? { color: '#c9d6cf', weight: 1.5, fillColor: '#1b2421', fillOpacity: 1 } : { color: '#14241f', weight: 1.5, fillColor: '#fff', fillOpacity: 1 };
      const rest = night.matches ? { color: '#7d8b84', weight: 2.5, fillColor: '#2f3a35', fillOpacity: 1 } : { color: '#8b8d86', weight: 2.5, fillColor: '#e2e0d8', fillOpacity: 1 };   // the parts nobody has drawn yet
      for (const id of homes) {
        const mine = rooms.filter(r => r.place === id && shows(r));
        const tap = (shape, room) => shape.on('click', e => { L.DomEvent.stopPropagation(e); peek(id, room, e.latlng); }).addTo(inside);
        if (floorNow(id) !== OUTSIDE) for (const at of buildings.get(id) || []) tap(L.polygon(at, { ...rest, smoothFactor: 0, renderer: indoors }));
        for (const r of mine.filter(isYard)) tap(L.polygon(r.at, { ...OPEN, smoothFactor: 0, renderer: indoors }), r.name);
        drawWalls(mine.filter(r => !isYard(r)), { ...wall, smoothFactor: 0, renderer: indoors }, (shape, name) => name ? tap(shape, name) : shape.addTo(inside));
        for (const name of new Set(mine.map(r => r.name))) roomNames.push(roomName(id, name, mine.filter(r => r.name === name)));
        for (const s of stairsOf(id, floorNow(id))) stairNames.push(stairName(id, s));
      }
    }
    for (const n of stairNames) n.m.getElement().classList.toggle('off', !stairsSay(zoom));
    for (const id of homes) nameRooms(id, roomNames.filter(n => n.id === id), zoom, settling);
  }
  // Where stairs go is written on them, once you are close enough for the words to fit. From afar there is only the arrow.
  let stairNames = [];
  const stairsSay = zoom => 2 ** zoom * metre() > 13 * big;
  function stairName(id, { says, mid }) {
    const cut = says.indexOf(' to ') + 3, text = says.slice(0, cut) + '\n' + says.slice(cut + 1), at = inMetres(id)(mid);
    const m = new Label(at, { interactive: false, icon: L.divIcon({ className: 'room stair off', iconSize: null, html: el('span', { textContent: text }).outerHTML }) }).addTo(inside);
    pen.font = `700 ${10 * big}px ${getComputedStyle(document.body).fontFamily}`;
    return { id, m, at, w: Math.max(...text.split('\n').map(t => pen.measureText(t).width)) / 2 + 3, h: 12.5 * big };
  }

  // ---------- the names of the rooms ----------
  // Two steps: first all rooms without names, then all names at once. One that doesn't fit in its room lies beside it, with a thin line.
  // Where the names go is worked out when the map is at rest, in map spots, so they move along with the rooms.
  let plans = {};                                          // for each building: the spots in use, and the ones for the zoom where the names begin
  function roomName(id, name, parts) {
    const m = new Label(middle(parts[0].at), { interactive: true, icon: L.divIcon({ className: `room off${isYard(parts[0]) ? ' yard' : ''}`, iconSize: null, html: '<span></span>' }) }).addTo(inside);
    const n = { id, name, parts, m, line: L.polyline([[0, 0], [0, 0]], { weight: 1, opacity: 0, interactive: false, renderer: lines }).addTo(inside) };
    const big = [...parts].sort((a, b) => size(b) - size(a))[0];
    m.getElement().title = name;
    m.getElement().dataset.place = id;
    m.on('click', e => { L.DomEvent.stopPropagation(e); peek(id, name, L.latLng(middle(big.at))); });   // the same as a tap in the room
    return n;
  }
  /** A small closet is just "Closet" on the map: it lies beside its room, and a tap says which one it is. */
  const onMap = (name, parts) => / Closet$/.test(name) && parts.reduce((n, r) => n + size(r), 0) < 4.6 ? 'Closet' : name;
  /** The ways to write a name: on one line, or over two or three. */
  function forms(name) {
    const w = name.split(' '), all = [[name], ...(w.length === 2 ? [w] : w.length > 2 ? [[w[0], w.slice(1).join(' ')], [w.slice(0, -1).join(' '), w.at(-1)], w] : [])];
    pen.font = `600 ${11 * big}px ${getComputedStyle(document.body).fontFamily}`;
    return all.map(l => [l.join('\n'), Math.max(...l.map(t => pen.measureText(t).width)) / 2 + 4, l.length * 11 * big * 1.15 / 2 + 3]);
  }
  /** From this zoom on a floor shows its names. More rooms need more room, and a small building with many rooms has to come closer. */
  const namesFrom = names => { const e = edgesIn(names.flatMap(n => n.parts.map(r => r.real))), many = names.length > 10; return Math.max(far + 1.42, Math.log2(Math.max(many ? 5 : 4, many ? 240 / Math.max(e.r - e.l, e.b - e.t) : 0) * (big / 1.25) / metre())); };
  const edgesIn = boxes => ({ l: Math.min(...boxes.map(b => b[0])), t: Math.min(...boxes.map(b => b[1])), r: Math.max(...boxes.map(b => b[0] + b[2])), b: Math.max(...boxes.map(b => b[1] + b[3])) });
  function planFor(names, zoom, avoid) {
    const by = 2 ** (zoom - map.getZoom()), was = map.getPixelOrigin(), spot = at => { const q = point(at); return [q.x * by, q.y * by]; };
    return { zoom, turn: map.getBearing(), pins: avoid.key, was, spots: layNames(names.map(n => ({ parts: n.parts.map(r => r.at.map(spot)), lines: n.lines ||= forms(onMap(n.name, n.parts)) })), avoid)
      .map(t => ({ ...t, at: fromPoint([t.x / by, t.y / by]), to: t.to && fromPoint([t.to[0] / by, t.to[1] / by]) })) };
  }
  const apart = (a, b) => Math.abs(((a - b + 540) % 360 + 360) % 360 - 180);
  let thinking = 0;
  function nameRooms(id, names, zoom, settling) {
    if (!names.length) return;
    const key = [id, floorNow(id), names.length, big].join(), from = namesFrom(names), turn = map.getBearing(), on = zoom >= from;
    let p = plans[id];
    if (p?.key !== key) p = plans[id] = { key };
    const seen = () => map.getBounds().pad(.3).intersects(L.latLngBounds(names.flatMap(n => n.parts.flatMap(r => r.at))));
    const near_ = L.latLngBounds(names.flatMap(n => n.parts.flatMap(r => r.at))).pad(.15), mine = [...pinned.values(), ...marks.values()].filter(({ m }) => near_.contains(m.getLatLng()));
    const which = mine.flatMap(({ list }) => list.map(t => t.id)).sort().join();   // not how they are bundled: a pin that opens moves no name
    const pins = zoomed => { const by = 2 ** (zoomed - map.getZoom()); return Object.assign([...mine.map(({ m, list }) => { const q = point(m.getLatLng()); return around(L.point(q.x * by, q.y * by), list.length > 1 ? 24 : 16, 16); }), ...stairNames.filter(n => n.id === id).map(n => { const q = point(n.at), says = stairsSay(zoomed); return around(L.point(q.x * by, q.y * by), says ? n.w : 7, says ? n.h : 7); })], { key: which }); };
    const fit = (q, z, a) => q && Math.abs(q.zoom - z) < .1 && apart(q.turn, a) < 1 && q.pins === which;
    let next = p.now;
    if (p.better && fit(p.better, zoom, turn)) next = p.better;
    else if (settling && on && seen() && !fit(p.now, zoom, turn)) {
      if (!p.now || !p.shown || zoom < p.now.zoom || apart(p.now.turn, turn) > 1 || p.now.pins !== which) next = planFor(names, zoom, pins(zoom));
      else {                                               // closer in, the names only drift apart: the better spots can wait until the fingers have stopped
        clearTimeout(p.soon);
        p.soon = setTimeout(() => {
          if (plans[id] !== p || fingers || asleep() || map.getZoom() !== zoom || map.getBearing() !== turn) return;
          p.better = planFor(names, zoom, pins(zoom));
          draw();
        }, 220);
      }
    }
    else if (on && !p.now) next = p.first;
    else if (on && p.now && zoom < p.now.zoom - .3 && p.first && apart(p.first.turn, turn) < 5) next = p.first;   // closer together again: the spots for far away
    if (settling && !fit(p.first, from, turn) && near() && seen()) {   // got ready before they are needed
      clearTimeout(thinking);
      thinking = setTimeout(() => { if (plans[id] === p && !fingers && !asleep() && map.getBearing() === turn) p.first = planFor(names, from, pins(from)); }, 250);
    }
    if (next !== p.now) {
      const moved = !!p.now && p.shown;
      p.now = next;
      names.forEach((n, i) => {
        const t = n.t = next.spots[i], e = n.m.getElement(), span = e.firstChild;
        if (span.textContent !== t.text) span.textContent = t.text;
        e.classList.toggle('beside', !!t.to);
        if (moved) slide(span, point(n.m.getLatLng()), point(t.at));
        n.m.setLatLng(t.at);
        if (t.to) n.line.setLatLngs([t.to, t.at]);
      });
    }
    const show = p.shown = on && !!p.now;
    for (const n of names) {
      n.m.getElement().classList.toggle('off', !show);
      n.line.setStyle({ color: night.matches ? '#f3f6f1' : '#2b2622', opacity: show && n.t?.to ? .8 : 0 });
    }
  }
  /** The room names on the screen now, so other names keep clear of them. */
  const namedNow = () => roomNames.filter(n => n.t && plans[n.id]?.shown).map(n => around(point(n.t.at), n.t.w, n.t.h));
  let floorsShown = '';
  /** How much of the screen a building takes, or 1 when most of the building is in view. */
  function inSight(id) {
    const o = map.getSize(), c = map.latLngToContainerPoint(home.getCenter()).subtract(point(home.getCenter())), e = edges(facts().rooms.filter(r => r.place === id).flatMap(r => r.at.map(at => point(at).add(c))));
    const seen = over(e, { l: 0, r: o.x, t: 50, b: o.y }), all = (e.r - e.l) * (e.b - e.t);
    return seen > all * .5 ? 1 : seen / (o.x * o.y);
  }
  /** The floors of the building that is really on the screen. The menu button says which one this is. */
  function drawFloors() {
    const [, id = null] = near() ? facts().homes.map(id => [inSight(id), id]).filter(([n]) => n > .12).sort((a, b) => b[0] - a[0])[0] || [] : [];
    const key = JSON.stringify([id, id && floorNow(id), id && floorsOf(id)]);
    if (key === floorsShown) return;
    floorsShown = key;
    menu.lastChild.textContent = id ? floorNow(id) : '';
    $('floors').replaceChildren(...topDown(id ? floorsOf(id) : []).map(f => el('button', { type: 'button', textContent: f, ariaPressed: String(f === floorNow(id)), onclick: () => { floors[id] = f; views(false); if (!placing) show(null); draw(); } })));
  }

  const roomOf = t => drawnRooms().filter(r => r.name === t.sub && (!t.floor || r.floor === t.floor || isYard(r)) && (t.place ? r.place === t.place : places.some(p => p.id === r.place && p.area === t.area)));
  /** Where it is on the map and in which room, worked out once for each thing. */
  function where(t) {
    const { spots } = facts(), key = [t.lat, t.lng, t.sub, t.place, t.area].join('|');
    if (spots.get(t)?.key !== key) spots.set(t, { key, at: toMap(...spotOf(t)), room: roomOf(t)[0], outside: isOutside(t) });
    return spots.get(t);
  }
  const spotOf = t => {
    // A spot far from its building is only the phone's rough guess indoors, so that dot goes to the middle of its room.
    const mine = roomOf(t).sort((a, b) => size(b) - size(a));
    const lost = mine.length && !(t.lat !== null && L.latLngBounds(shapes.filter(s => s.kind === 'Building' && s.place === mine[0].place).flatMap(s => s.at.map(c => toMap(...c)))).pad(.1).contains(toMap(t.lat, t.lng)));
    if (lost) { const c = middle(mine[0].at), s = fromMap({ lat: c[0], lng: c[1] }); return [s.lat, s.lng]; }
    if (t.lat !== null) return [t.lat, t.lng];
    const p = places.find(p => p.area === t.area && p.lat !== null) || places[0];
    return [p.lat, p.lng];
  };
  /** "Well?" in the sheet is a well somebody thinks is there: the same thing, but not checked yet. */
  const sure = t => ({ ...t, type: t.type.replace(/\?$/, ''), guess: t.type.endsWith('?') });
  const wrong = t => t.status && t.status !== 'OK';

  /** An open job, or an extinguisher that is missing or needs service. These show by themselves, unless "Needs attention" is switched off. */
  /** A problem at several places that is done at its first one: from there on the marks of the others say it, if they are buildings. */
  const passedAt = (entry, place) => Places.doneAt(entry, place) && Places.placesLeft(entry).some(id => roofs().some(r => r.place === id));
  const passed = t => passedAt(t.entry, t.place);
  const needs = t => t.type === 'Problem' ? !Places.finished(t.entry) && !passed(t) : t.type === 'Extinguisher' && !!wrong(t);
  const missing = t => /missing/i.test(t.status || '');
  const homeOf = t => places.find(p => p.id === t.place) || places.find(p => p.area === t.area && p.lat !== null);
  // Spots as they lie on the screen, so names and bubbles keep clear of each other when the map is turned too.
  const turned = () => map.getBearing() * Math.PI / 180;
  const point = at => map.latLngToLayerPoint(at).rotate(turned());
  const fromPoint = q => map.layerPointToLatLng(L.point(q).rotate(-turned()));
  const outline = id => (facts().buildings.get(id) || []).flat().map(point);
  const edges = list => { const x = list.map(q => q.x), y = list.map(q => q.y); return { l: Math.min(...x), r: Math.max(...x), t: Math.min(...y), b: Math.max(...y) }; };
  const around = (q, w, h) => ({ l: q.x - w, r: q.x + w, t: q.y - h, b: q.y + h });
  const over = (a, b) => Math.max(0, Math.min(a.r, b.r) - Math.max(a.l, b.l)) * Math.max(0, Math.min(a.b, b.b) - Math.max(a.t, b.t));

  // ---------- moving smoothly ----------
  // Leaflet stretches a picture of the map while you zoom, and puts the real one in place afterwards. Here every step
  // is the real map: outlines, rooms, names and pins are placed again for each frame, and names keep their side of a building.
  let ground, indoors, lines, inside, Label;   // three sheets of drawing: the land, the rooms, the thin lines to names
  const calm = matchMedia('(prefers-reduced-motion: reduce)');
  function smooth() {
    Label = L.Marker.extend({ _updateZIndex(offset) { const z = this.options.zIndexOffset + offset; if (z !== this._level) this._icon.style.zIndex = this._level = z; }, update() { if (this._icon && this._map) this._setPos(this._map.latLngToLayerPoint(this._latlng)); return this; } });
    map.latLngToLayerPoint = at => map.project(L.latLng(at))._subtract(map.getPixelOrigin());   // not rounded: whole pixels make things tremble
    const sheet = (pane, z) => {
      map.createPane(pane, map.getPane('rotatePane')).style.zIndex = z;
      const s = L.svg({ pane, padding: .5 });
      s.getEvents = () => ({});                            // paint() does it, for every frame
      return s;
    };
    ground = sheet('ground', 401); indoors = sheet('rooms', 402); lines = sheet('lines', 403);
    inside = L.layerGroup().addTo(map);
    map._tryAnimatedZoom = (center, zoom, how) => how?.animate !== false && glide(center, zoom);
    map._animateZoom = (center, zoom) => glide(center, zoom, 160);
    map._animateZoomNoDelay = () => {};
    map.on('zoom move rotate viewreset', () => {
      due ||= requestAnimationFrame(step);
      clearTimeout(rest);
      rest = setTimeout(draw, 140);
    });
    map.on('moveend', () => { if (!map.touchGestures._gesture) draw(); });
  }
  /** Zooms and slides to a spot, frame by frame. */
  function glide(center, zoom, ms = 320) {
    map._stop();
    const z0 = map.getZoom(), c0 = map.getCenter(), c1 = L.latLng(center), s0 = 2 ** z0, s1 = 2 ** zoom, began = performance.now();
    const go = (c, z) => { map._move(c, z); step(); }, end = () => { go(c1, zoom); map._moveEnd(true); };
    map._moveStart(true, false);
    if (calm.matches || (Math.abs(zoom - z0) < .001 && c0.distanceTo(c1) * s0 < .5)) { end(); return true; }
    const next = now => {
      const t = Math.min(1, Math.max(0, (now - began) / ms)), k = 1 - (1 - t) ** 3;
      if (t === 1) return end();
      const z = z0 + (zoom - z0) * k, f = Math.abs(zoom - z0) < .001 ? k : (1 - s0 / 2 ** z) / (1 - s0 / s1);   // one spot stays still
      go(L.latLng(c0.lat + (c1.lat - c0.lat) * f, c0.lng + (c1.lng - c0.lng) * f), z);
      map._flyToFrame = requestAnimationFrame(next);
    };
    map._flyToFrame = requestAnimationFrame(next);
    return true;
  }

  let due = 0, rest = 0, seen = '';
  const stand = () => { const o = map.getPixelOrigin(); return [map.getZoom(), map.getBearing(), o.x, o.y].join(); };
  /** One frame while the map moves. */
  function step() {
    cancelAnimationFrame(due);
    due = 0;
    if (asleep() || !home) return;
    const now = stand();
    paint(now !== seen);
    if (now !== seen) place();
    seen = now;
  }
  function paint(moved) {
    for (const s of [ground, indoors, lines]) {
      if (!s._map) continue;
      if (moved) for (const k in s._layers) s._layers[k]._project();
      if (moved || !s._bounds.contains(map._getPaddedPixelBounds(0))) s._update();
    }
  }
  /** Something changed, or the map came to rest: names may look for a better side now. */
  function draw() {
    if (!home || asleep()) return;
    clearTimeout(rest);
    if (peeked && !busyGoing && gone(peeked.place)) return show(null);
    drawFilters();
    drawFloors();
    paint(true);
    place(true);
    seen = stand();
    sweep();
  }
  function place(settling) {
    const taken = drawPins(settling), here = freshSpot();
    drawMarks(taken, settling);
    drawRooms(settling);
    taken.push(...namedNow());
    if (here) taken.push(around(point(toMap(here.lat, here.lng)), 10, 10));
    for (const r of roads) r.setStyle({ weight: Math.max(3, 17 * 2 ** map.getZoom()) });
    drawNames(taken, settling);
    if (!here) { me?.remove(); me = null; }
    else if (me) me.setLatLng(toMap(here.lat, here.lng));
    else me = L.circleMarker(toMap(here.lat, here.lng), { radius: 7, color: '#fff', weight: 3, fillColor: '#2f7de1', fillOpacity: 1, interactive: false, renderer: lines }).addTo(map);
  }

  // What leaves the map fades first, and stays in the page while a finger is down: it may be the thing under it.
  let fingers = 0, leaving = [];
  for (const kind of ['touchstart', 'touchend', 'touchcancel']) document.addEventListener(kind, e => { fingers = e.touches.length; if (fingers) return; sweep(); setTimeout(settle, 50); }, { passive: true, capture: true });
  function leave(m) { m.getElement().classList.add('off'); m.getElement().title = ''; leaving.push({ m, at: Date.now() }); setTimeout(sweep, 200); }
  function sweep() {
    if (fingers) return;
    leaving = leaving.filter(({ m, at }) => { if (Date.now() - at < 190) return true; m.remove(); return false; });
  }
  /** Slides a pin or a name from where it was to where it is now. */
  const slide = (node, from, to, more = {}, ms = 200) => {
    if (calm.matches || !from || from.distanceTo(to) > 400) return;
    const by = from.subtract(to), own = node.matches('.name > span') ? 'translate(-50%, -50%)' : '';
    node.animate([{ transform: `translate(${by.x}px, ${by.y}px) ${own}`, ...more }, { transform: own || 'none' }], { duration: ms, easing: 'ease-out' });
  };

  const OUTDOORS = /^(Exterior|Front Yard|Back Yard)$/;
  const isOutside = t => OUTDOORS.test(t.sub) || isYard(roomOf(t)[0]) || homeOf(t)?.type !== 'Building' || (t.lat !== null && (!t.sub || t.sub === 'General') &&
    !shapes.some(s => s.kind === 'Building' && within(toMap(t.lat, t.lng), s.at.map(c => toMap(...c)))));

  /** What needs somebody: from afar the mark of its building (drawMarks), up close an amber dot of its own. A kind switched on
      in Map views shows all of its things: from afar one bubble with a count for each building, up close a dot each. */
  /** The sign on a bubble: the group's, or that of the one kind that is switched on in it. */
  const signOf = group => { const on = kinds.filter(k => about(k).group === group && things.some(t => t.type === k)); return on.length === 1 ? about(on[0]).sign : GROUPS[group].sign; };
  let waking = null;
  /** For the drawing on a building's page: its things with a sign, their floor, and their spot in the building's own metres. What stands well away from the building stays off. */
  function spotsIn(id) {
    if (!set) {                                            // the app opened right on this page: get what the drawing needs, without the map
      waking ||= basics().then(async () => { if (!things.length) things = await Store.get('things') || []; Places.again(); }).catch(() => {}).finally(() => { waking = null; });
      return [];
    }
    const f = frame(id), rooms = drawnRooms().filter(r => r.place === id);
    if (!f || !rooms.length) return [];
    const [o, a, b] = f.map(c => toMap(...c)), ax = (a[1] - o[1]) / 10, ay = (a[0] - o[0]) / 10, bx = (b[1] - o[1]) / 10, by = (b[0] - o[0]) / 10, all = ax * by - ay * bx;
    return things.filter(t => about(t.type).group && homeOf(t)?.id === id).flatMap(t => {
      const w = where(t), [y, x] = w.at, u = x - o[1], v = y - o[0], at = [(u * by - v * bx) / all, (v * ax - u * ay) / all];
      const off = Math.min(...rooms.map(({ real: [x, y, w, h] }) => Math.hypot(Math.max(0, x - at[0], at[0] - x - w), Math.max(0, y - at[1], at[1] - y - h))));
      const { group, color, sign } = about(t.type), spot = [t.sub !== 'General' && t.sub, t.spot].filter((x, i, all) => x && all.indexOf(x) === i).join(', ');
      return off > 6 ? [] : [{ id: t.id, kind: t.type, group, sign, tint: tint(needs(t) ? NEED : color), guess: !!t.guess, floor: w.outside ? '' : w.room?.floor || t.floor || '', at, name: called(t) + (spot ? ': ' + spot : '') + (wrong(t) ? ` (${t.status})` : '') + (t.guess ? ', not checked yet' : '') }];
    });
  }
  /** Opens the card of one thing on the map. */
  async function openThing(id) {
    if (starting) await starting;
    const t = home && things.find(t => t.id === id), r = t && where(t).room;
    if (!t) return;
    if (r && !isYard(r)) floors[r.place] = r.floor;
    if (!await visit(homeOf(t).id)) return;
    const mine = visiting;
    setTimeout(() => { if (mine === visiting) show(t); }, calm.matches ? 0 : 480);   // once the building is there
  }
  const pinned = new Map();                                // each pin and bubble on the map now
  let last = new Map();                                    // where each thing was a frame ago
  function drawPins(settling) {
    const groups = [], taken = [], up = near(), quiet = map.getZoom() < far + .35, on = t => kinds.includes(t.type);
    for (const t of things) {
      const w = where(t);
      if (t !== open && (!(on(t) || (attention && needs(t) && !quiet)) || (up && w.room && !shows(w.room)))) continue;
      const at = held?.t === t ? held.at : w.at, afar = !up && !w.outside && homeOf(t), home = afar && on(t) && afar;
      if (t === open) groups.push({ at, q: point(at), list: [t], alone: true });
      if (!home && (t === open || (afar && (!needs(t) || marksFor(homeOf(t).id))))) continue;
      const q = point(at), g = groups.find(g => !g.alone && (home ? g.place === home : !g.place && g.q.distanceTo(q) < 20));
      if (g) g.list.push(t); else groups.push({ at, q, place: home || null, list: [t] });
    }
    const now = new Map(), stay = new Set();
    for (const g of groups) {
      const { list, place, alone } = g, t = list[0], many = list.length > 1, number = !!place || many;
      const key = place ? 'in ' + place.id : list.map(t => t.id).join(' ');
      const part = (names, of) => names.map(k => [k, list.filter(x => of(x) === k)]).filter(([, all]) => all.length);
      const sorts = part(Object.keys(KIND), x => KIND[x.type] ? x.type : 'Photo'), teams = part([...Object.keys(GROUPS), ''], x => about(x.type).group || ''), need = !place && list.every(needs);
      const count = all => all.length - (place ? all.filter(missing).length : 0), w = need ? 14 : teams.reduce((n, [k]) => n + (k ? 21 : 14), 0), own = place ? outline(place.id) : [];
      let p = pinned.get(key), q = g.q;
      if (p && p.t !== t) { leave(p.m); pinned.delete(key); p = null; }
      if (own.length) {   // above the building. When another one is there: on it if it is big enough, or beside it
        const e = edges(own), mid = (e.l + e.r) / 2, high = (e.t + e.b) / 2, roomy = e.r - e.l > w * 2 + 8 && e.b - e.t > 32;
        const tries = [L.point(mid, e.t - 13), L.point(mid, high), L.point(e.r + w + 1, high), L.point(e.l - w - 1, high), L.point(mid, e.b + 13)];
        if (settling || !p) {
          const others = places.filter(p => p !== place && p.type === 'Building').map(p => outline(p.id)).filter(o => o.length).map(edges);
          const free = list => tries.findIndex((q, i) => (i !== 1 || roomy && !(attention && wantsAt(place.id).length)) && !list.some(b => over(b, around(q, w, 12))));
          g.pick = [free([...taken, ...others]), free(taken), 0].find(i => i >= 0);
        } else g.pick = p.pick;
        q = tries[g.pick];
      }
      taken.push(around(q, number ? w : 9, 12));
      const says = number ? `${place ? `${place.name}: ` : ''}${sorts.map(([k, all]) => `${count(all)} ${lower(count(all) === 1 ? kindName(k) : KIND[k].many)}${count(all) < all.length ? `, ${all.length - count(all)} missing` : ''}`).join(', ')} (${list.map(called).join(', ')})` : called(t) + (t.guess ? ', not checked yet' : '');
      const flag = !need && list.some(needs), wide = number ? Math.max(40, w * 2) : 40, team = GROUPS[about(t.type).group];
      const html = number ? `<b>${need ? `<u style="${tint(NEED)}">${list.length}</u>` : teams.map(([k, all]) => `<u style="${tint(k ? GROUPS[k].color : all.every(needs) ? NEED : about(all[0].type).color)}">${k ? signOf(k) : ''}${count(all)}</u>`).join('') + (flag ? '<i>!</i>' : '')}</b>`
        : `<b ${team ? `class="sign${t.guess ? ' guess' : ''}" ` : ''}style="${tint(need ? NEED : about(t.type).color)};--on:${need ? '#8a6100' : team?.color || about(t.type).color}">${about(t.type).sign}</b>`;
      const at = own.length ? fromPoint(q) : g.at;
      if (!p) {
        const m = new Label(at, { alt: says, zIndexOffset: 1000, icon: L.divIcon({ className: `pin${number ? ' count' : ''}`, iconSize: [wide, 40], html }) });
        p = { m, t, html };
        m.on('click', () => {
          const { list, place } = p;
          if (Date.now() - slid < 400) return;
          if (list.length === 1 && !place) show(list[0]);
          else if (place && hasRooms(place.id)) enter(place.id);
          else if (list.length === 1) show(list[0]);
          else choose(list);
        }).addTo(map);
        const from = list.map(t => last.get(t)).find(Boolean) || need && known_.up === false && up && marks.get(`${homeOf(t)?.id}/`)?.m.getLatLng();   // out of the bubble, the dot or the mark it was in
        slide(m.getElement().firstChild, from && point(from), q, { opacity: .3 });
        if (!from) m.getElement().firstChild.animate([{ opacity: 0 }, {}], 180);
        if (!number && t.how === undefined) holdable(t, m.getElement());   // what was read from photos moves with its list
        pinned.set(key, p);
      } else {
        if (p.html !== html) { p.html = html; p.m.getElement().innerHTML = html; }
        if (own.length && p.pick !== g.pick) slide(p.m.getElement().firstChild, point(p.m.getLatLng()), q);
        p.m.setLatLng(at);
      }
      Object.assign(p, { list, place, pick: g.pick });
      const e = p.m.getElement();
      if (e.title !== says) { e.title = says; e.setAttribute('aria-label', says); }
      e.classList.toggle('on', !!alone);
      if (p.m.options.zIndexOffset !== (alone ? 2000 : 1000)) p.m.setZIndexOffset(alone ? 2000 : 1000);
      stay.add(key);
      for (const t of list) now.set(t, at);
    }
    for (const [key, p] of pinned) if (!stay.has(key)) { leave(p.m); pinned.delete(key); }
    last = now;
    return taken;
  }

  // ---------- what needs somebody ----------
  // From afar one amber mark on each building that has something, without a number. Closer in, the mark moves to the room it is about.
  // What has a pin of its own shows there. What has no spot, or lies on another floor, stays with the building.
  let wants = [];
  const marks = new Map();
  /** Each building, and each part with a roof of its own such as the High Tunnel, with its outlines. */
  const roofs = () => { const f = facts(); return f.roofs ||= [...[...f.buildings].filter(([id]) => places.some(p => p.id === id && p.type === 'Building')).map(([place, own]) => ({ place, part: '', own })), ...shapes.filter(s => s.kind === 'Building' && s.place && s.room).map(s => ({ place: s.place, part: s.room, own: [s.at.map(c => toMap(...c))] }))]; };
  /** The middle of a building. Where that lies outside its walls, as with an L, the roomiest spot inside. */
  const heartOf = roof => roof.heart ||= (() => {
    const at = [...roof.own].sort((a, b) => spread(b) - spread(a))[0];
    let n = 0, y = 0, x = 0;
    at.forEach(([d, c], i) => { const [b, a] = at[(i + 1) % at.length], k = c * b - a * d; n += k; y += (d + b) * k; x += (c + a) * k; });
    const mid = [y / n / 3, x / n / 3], e = edges(at.map(([y, x]) => ({ x, y }))), best = within(mid, at) ? null : seenPart([at], e);
    return best ? [best.y, best.x] : mid;
  })();
  const spread = at => Math.abs(at.reduce((n, [y, x], i) => { const [b, a] = at[(i + 1) % at.length]; return n + x * b - a * y; }, 0));
  const marksFor = id => roofs().some(r => r.place === id && !r.part);
  /** Works out what needs somebody, once each time the map comes to rest. */
  function findWants() {
    const own = new Set(), add = (place, sub, about) => {
      const roof = roofs().find(r => r.place === place && r.part && r.part === sub) || roofs().find(r => r.place === place && !r.part);
      return roof ? [{ roof, room: sub && sub !== 'General' ? sub : '', ...about }] : [];
    };
    const pins = things.filter(needs).flatMap(t => {
      const job = Places.jobFor(t.entry);
      if (t.type === 'Problem' && /^Idea/.test(job?.status)) return [];
      if (t.entry) own.add(t.entry);
      return add(homeOf(t)?.id, t.sub, { t, job });
    });
    const jobs = Places.pressing().filter(j => !own.has(Places.entryOf(j))).flatMap(job => {   // one with a pin is there already
      const other = job.sub !== 'General' && places.find(p => p.area === job.area && p.sub === job.sub && !['Building', 'Water', 'Utility'].includes(p.type));   // the Outdoor Arena is no part of the building
      const p = other || places.find(p => p.area === job.area && (p.type === 'Building' || p.sub === 'General'));
      return p && !passedAt(Places.entryOf(job), p.id) ? add(p.id, job.sub, { job }) : [];
    });
    const more = Places.pressing().flatMap(job => { const e = Places.entryOf(job), first = Places.log().find(l => l.id === e)?.place; return e ? Places.placesLeft(e).filter(id => id !== first).flatMap(id => add(id, '', { job })) : []; });   // the other places of the same report
    wants = [...pins, ...jobs, ...more].sort((a, b) => (a.job?.status === 'In progress' ? 0 : 1) - (b.job?.status === 'In progress' ? 0 : 1));
  }
  const wantsAt = (id, room) => attention ? wants.filter(w => w.roof.place === id && (room ? w.room === room : !w.roof.part)) : [];
  let known_ = {};
  /** Which marks there are now, and the outline each one sits on. */
  function markSpots(up) {
    const now = new Map();
    if (attention) for (const w of wants) {
      const { place, part, own } = w.roof, r = up && w.room && roomOf({ sub: w.room, place, floor: w.t?.floor }).filter(r => shows(r)).sort((a, b) => size(b) - size(a))[0];
      if (up && w.t && (!where(w.t).room || shows(where(w.t).room))) continue;   // its own pin is on the screen
      const key = r ? `${place}/${r.floor}/${r.name}` : `${place}/${part}`;
      if (!now.has(key)) now.set(key, { place, room: r ? r.name : part, inRoom: r, roof: w.roof, own, at: r ? [r.at] : own });
    }
    return now;
  }
  function drawMarks(taken, settling) {
    if (settling) findWants();
    const up = near(), tiny = 2 ** map.getZoom() * metre() < .95;   // on a phone the whole farm is so small that a mark would cover its building
    const turns = known_.up !== undefined && known_.up !== up, before = turns && new Map([...marks].map(([k, p]) => [k, p.m.getLatLng()])), GO = 320;   // from the middle of the building to the rooms, or back
    if (settling || known_.up !== up) known_ = { up, now: markSpots(up) };   // worked out once, not for each frame of a movement
    const { now } = known_;
    for (const [key, g] of now) {
      const { own } = g, home = `${g.place}/${g.inRoom ? g.roof.part : g.room}`;
      let p = marks.get(key);
      const mid = L.point(0, 0), dots = g.at.flat().map(at => point(at));
      if (g.inRoom) { mid.x = dots.reduce((n, q) => n + q.x, 0) / dots.length; mid.y = dots.reduce((n, q) => n + q.y, 0) / dots.length; }
      const spots = g.inRoom ? dots.map(q => { const far = q.distanceTo(mid), k = Math.min(1, 22 / (far || 1)); return L.point(q.x + (mid.x - q.x) * k, q.y + (mid.y - q.y) * k); }) : up ? dots : [point(heartOf(g.roof))];   // from afar in the middle of its building. Closer in, in a corner of its room, or on a corner of the building
      if (settling || !p || p.pick >= spots.length) {
        const order = spots.map((q, i) => i).sort((a, b) => spots[b].x - spots[b].y - spots[a].x + spots[a].y);   // top right, if that is free
        const others = g.inRoom ? [] : roofs().filter(r => r.own !== own).map(r => edges(r.own.flat().map(point))), free = (i, by) => ![...taken, ...others].some(b => over(b, around(spots[i], by, by)));
        g.pick = order.find(i => free(i, 18)) ?? order.find(i => free(i, 10)) ?? order[0];   // well away from the next building, so nobody has to guess which one it means
      } else g.pick = p.pick;
      const q = spots[g.pick], at = fromPoint(q), says = `${g.room || placeName(g.place)}: needs attention`;
      taken.push(around(q, 11, 11));
      if (!p) {
        const m = new Label(at, { alt: says, zIndexOffset: 900, icon: L.divIcon({ className: 'pin mark', iconSize: [40, 40], html: `<b style="${tint(NEED)}">!</b>` }) });
        p = { m, list: [{ id: 'mark ' + key }] };
        m.on('click', () => {
          const { place, room, inRoom, at } = p;
          if (inRoom || near()) return peek(place, room, room ? L.latLng(middle(at[0])) : null);
          if (!room) return visit(place);
          peek(place, room);
          map.fitBounds(L.latLngBounds(at.flat()).pad(.3), { paddingTopLeft: [24, 76], paddingBottomRight: [24, $('pin').offsetHeight + 24] });
        }).addTo(map);
        m.getElement().title = says;
        m.getElement().setAttribute('aria-label', says);
        const from = turns && before.get(home);
        if (from) slide(m.getElement().firstChild, point(from), q, {}, GO);
        else if (!calm.matches) m.getElement().firstChild.animate([{ opacity: 0 }, {}], 180);
        marks.set(key, p);
      } else {
        if (turns || p.pick !== g.pick) slide(p.m.getElement().firstChild, point(p.m.getLatLng()), q, {}, turns ? GO : 200);
        p.m.setLatLng(at);
      }
      p.m.getElement().classList.toggle('tiny', tiny);
      Object.assign(p, g);
    }
    for (const [key, p] of marks) if (!now.has(key)) { leave(p.m); marks.delete(key); }
    if (settling && peeked) tellWants();
  }
  const few = () => innerWidth < 600 ? 2 : 3;             // a phone keeps room for the map above the card
  /** On the card of a building or a room: what needs somebody there, each a button. The room's own page has all the rest. */
  function tellWants() {
    const box = $('pin').querySelector('.wants');
    if (!box || !peeked) return;
    const { place, room } = peeked, list = wantsAt(place, room), key = JSON.stringify([place, room, list.map(w => [w.t?.id, w.t?.status, w.job?.key, w.job?.title])]);
    if (box.dataset.key === key) return;
    box.dataset.key = key;
    box.replaceChildren(...list.slice(0, list.length > few() + 1 ? few() : few() + 1).map(({ t, job, room: sub }) => {
      const e = job && asReport(job), { thing, todo } = e ? titleOf(job) : {}, isProblem = !t || t.type === 'Problem';
      const says = isProblem && e ? thing || shortOf(e) : called(t) + (wrong(t) ? ` (${t.status})` : ''), under = [!room && sub, isProblem ? todo : t.spot].filter(Boolean).join(': ');
      return el('button', { type: 'button', className: 'pick', onclick: () => t ? openThing(t.id) : Places.openJob(job, place, sub) }, isProblem ? el('i', { className: 'sg bang', textContent: '!' }) : badge(t), el('span', {}, says, ...(under ? [el('small', { textContent: under })] : [])));
    }), ...(list.length > few() + 1 ? [el('button', { type: 'button', className: 'pick all', textContent: 'Show all', onclick: () => go({ name: 'place', place, ...(room && { room }) }) })] : []));
  }

  // First the buildings, always and in bold. Second the paddock numbers and the Garden, all at once or none. Third the rest, once you zoom in.
  const rank = p => p.type === 'Building' ? 1 : p.type === 'Paddock' || p.type === 'Garden' ? 2 : 3;
  let letters = 1, big = 1, small = 1;                                   // the letters of the rooms, and of the names on the farm
  /** Phones can enlarge all letters by themselves. This measures how much, follows it up to a point, and keeps names from running into each other. */
  function letterSize() {
    const probe = el('span', { className: 'probe', textContent: 'Equestrian Center' });
    $('map').append(probe);
    pen.font = `16px ${getComputedStyle(document.body).fontFamily}`;
    const phone = probe.offsetWidth / pen.measureText(probe.textContent).width || 1, rem = parseFloat(getComputedStyle(document.documentElement).fontSize) / 16;
    probe.remove();
    big = Math.min(phone * rem, 1.25);
    letters = phone * rem;
    box.parentElement.style.setProperty('--big', big / phone);
    box.parentElement.style.setProperty('--even', 1 / phone);
    box.parentElement.style.setProperty('--name', (small = Math.min(big, .95)) / phone);
  }
  const pen = document.createElement('canvas').getContext('2d');
  let settled = null, labels = [], labelled = '';
  /** One label for each place, made once. */
  function makeLabels() {
    const key = [small, can.includes('work'), places.map(p => [p.id, p.name, p.type, p.lat, p.lng]), shapes.map(s => [s.place, s.room])].join();
    if (key === labelled) return;
    labelled = key;
    settled = null;
    for (const i of labels) { i.m.remove(); i.line?.remove(); }
    const letters = { 1: 14 * small, 2: 12.5 * small, 3: 12.5 * small }, face = getComputedStyle(document.body).fontFamily;
    const drawnParts = shapes.filter(s => s.place && s.room).map(s => ({ p: { id: s.place, name: s.room, room: s.room, roof: s.kind === 'Building' }, at: middle(s.at.map(c => toMap(...c))) }));   // a part with its own outline, such as the High Tunnel
    labels = [...places.filter(p => p.lat !== null && p.type !== 'Area').map(p => ({ p, at: toMap(p.lat, p.lng) })), ...drawnParts].map(({ p, at }) => {
      const n = rank(p), text = p.name.replace(/^Paddock /, '');   // a paddock is its number, from far and from close
      pen.font = `${n === 1 ? 700 : 600} ${letters[n]}px ${face}`;
      const wide = t => pen.measureText(t).width / 2 + 2;
      const m = new Label(at, { title: p.name, interactive: can.includes('work'), zIndexOffset: n === 1 ? 500 : 0,
        icon: L.divIcon({ className: `name n${n} off${p.roof ? ' roof' : ''}`, iconSize: null, html: el('span', { textContent: text }).outerHTML }) });
      m.on('click', e => {                                  // a name covers ground: up close, the spot under the finger counts, not where the name hangs
        const spot = near() ? map.mouseEventToLatLng(e.originalEvent) : e.latlng, got = whereIs(spot, { place: p.id });
        peek(p.id, p.room || (near() && got.place === p.id ? got.room : ''), spot);
      }).addTo(map);
      return { p, n, at, m, w: wide(text), h: letters[n] * .62, shy: /^(WELL|PROPANE)/.test(p.id) ? 1.4 : .5 };
    });
  }
  function drawNames(taken, settling) {
    makeLabels();
    const zoom = map.getZoom();
    const items = labels.filter(i => {
      const show = i.n === 1 || (i.n === 2 ? zoom >= far + .35 : zoom > far + i.shy);
      if (!show) hide(i);
      return show;
    });
    for (const i of items) i.pin = point(i.at);
    function hide(i) { i.m.getElement().classList.add('off'); i.line?.setStyle({ opacity: 0 }); }
    const put = (i, glides) => {
      if (glides && i.q) slide(i.m.getElement().firstChild, point(i.m.getLatLng()), i.to);
      i.q = i.to;
      i.m.setLatLng(fromPoint(i.q));
      i.m.getElement().classList.remove('off');
      if (i.away) {
        const ends = [i.pin, i.q].map(fromPoint);
        i.line ||= L.polyline(ends, { weight: 1, interactive: false, renderer: lines }).addTo(map);
        i.line.setLatLngs(ends).setStyle({ color: night.matches ? '#f3f6f1' : '#2b2622', opacity: 1 });
      } else i.line?.setStyle({ opacity: 0 });
    };

    // Each building's name tries the places around it, near ones first, and settles where it covers the least.
    const first = items.filter(i => i.n === 1), second = items.filter(i => i.n === 2);
    for (const i of first) {
      const own = outline(i.p.id), e = i.box = own.length ? edges(own) : around(i.pin, 5, 5), mid = i.pin.x = (e.l + e.r) / 2, high = i.pin.y = (e.t + e.b) / 2;
      const ring = (d, cost) => [[mid, e.b + i.h + d, 0], [mid, e.t - i.h - d, 1], [e.r + i.w + d, high, 1], [e.l - i.w - d, high, 1],
        [e.r + i.w * .6 + d, e.b + i.h + d, 2], [e.l - i.w * .6 - d, e.b + i.h + d, 2], [e.r + i.w * .6 + d, e.t - i.h - d, 2], [e.l - i.w * .6 - d, e.t - i.h - d, 2]]
        .map(([x, y, c]) => ({ q: L.point(x, y), cost: c + cost, away: cost > 0 }));
      i.tries = zoom < far - .3 ? ring(2, 0) : [...ring(2, 0), ...ring(14, 14), ...ring(28, 20), ...ring(44, 28)];   // farther away, a thin line leads to it
      i.side = i.tries[Math.min(i.pick || 0, i.tries.length - 1)];
    }
    const away = map.latLngToContainerPoint(home.getCenter()).subtract(point(home.getCenter())), screen = map.getSize();
    const view = { l: -away.x, t: 60 - away.y, r: screen.x - away.x, b: screen.y - away.y };
    const frameBox = Math.abs(zoom - far) < .3 && !map.getBearing() && view;
    const gap = (a, b) => Math.hypot(Math.max(0, a.l - b.r, b.l - a.r), Math.max(0, a.t - b.b, b.t - a.b));
    const crosses = (p, q, b) => [.1, .2, .3, .4, .5, .6, .7, .8, .9].some(k => { const x = p.x + (q.x - p.x) * k, y = p.y + (q.y - p.y) * k; return x > b.l && x < b.r && y > b.t && y < b.b; });
    const price = (i, t) => {
      const b = around(t.q, i.w, i.h);
      let n = t.cost + (b.l < view.l || b.r > view.r || b.t < view.t || b.b > view.b ? 4 : 0);   // whole on the screen, if it can be
      const mine = gap(b, i.box);
      for (const o of first) if (o !== i) {
        const name = around(o.side.q, o.w, o.h);
        n += (over(b, name) ? 1000 : 0) + (over(b, o.box) ? 60 : 0) + (gap(b, o.box) < mine ? 25 : 0);   // not on another building, nor closer to it
        if (t.away) n += (crosses(i.pin, t.q, name) ? 40 : 0) + (crosses(i.pin, t.q, o.box) ? 15 : 0);
        if (o.side.away) n += crosses(o.pin, o.side.q, b) ? 40 : 0;
      }
      for (const d of taken) n += over(b, d) * .3;
      for (const o of second) n += over(b, around(o.pin, o.w, o.h)) * .12;
      if (frameBox) n += 30 * (Math.max(0, frameBox.l + 4 - b.l) + Math.max(0, b.r - frameBox.r + 4));
      return n;
    };
    // While the map moves, each name keeps its side. At rest it looks for a better one, and only a clear gain makes it move.
    const o = first[0]?.pin, key = settling && o && JSON.stringify([zoom.toFixed(2), map.getBearing(), first.map(i => i.w), taken.map(b => [Math.round(b.l - o.x), Math.round(b.t - o.y)])]);
    const better = key && key !== settled, held = new Set(first.filter(i => i.pick !== undefined));
    if (better) {
      const total = () => first.reduce((n, i) => n + price(i, i.side), 0);
      const improve = keep => {
        for (let round = 0, moved = true; moved && round < 6; round++) {
          moved = false;
          for (const i of first) for (const t of i.tries) if (t !== i.side && price(i, t) + keep < price(i, i.side)) { i.side = t; moved = true; }
        }
        return { total: total(), sides: first.map(i => i.side) };
      };
      let best = held.size ? improve(2) : null;
      if (!best || best.total > 900) for (let go = 0; go < 8; go++) {   // from a few different starts, the same ones each time
        first.forEach((i, k) => { i.side = i.tries[go && (go * 5 + k * 3) % i.tries.length]; });
        const other = improve(0);
        if (!best || other.total + (held.size ? 200 : 0) < best.total) best = other;
      }
      settled = key;
      first.forEach((i, k) => { i.side = best.sides[k]; i.was = i.pick; i.pick = i.tries.indexOf(i.side); });
    }
    const boxes = [...taken];
    let done = [];
    for (const i of first) {
      const b = around(i.side.q, i.w, i.h);
      if (first.some(o => o !== i && ((done.includes(o) && over(b, around(o.side.q, o.w, o.h))) || (zoom < far - .3 && over(b, o.box))))) { hide(i); continue; }   // no room: waits until you zoom in
      done.push(i);
      i.to = i.side.q;
      i.away = i.side.away;
      boxes.push(b);
      put(i, better && held.has(i) && i.was !== i.pick);
    }
    // The others lie on their own ground, on the part of it that is on the screen, and step aside there when something is in the way.
    for (const i of [...second, ...items.filter(i => i.n === 3)]) {
      const cover = q => boxes.reduce((n, b) => n + over(b, around(q, i.w, i.h)), 0);
      if (settling || !i.spot) {
        const own = shapes.filter(s => s.place === i.p.id && (s.room || '') === (i.p.room || '') && LOOK[s.kind] && s.kind !== 'Building' || i.p.room && s.room === i.p.room && s.place === i.p.id);
        const ways = own.filter(s => s.kind === 'Road' || s.kind === 'Trail').map(s => s.at.map(c => point(toMap(...c)))), grounds = own.filter(s => s.kind !== 'Road' && s.kind !== 'Trail').map(s => s.at.map(c => { const q = point(toMap(...c)); return [q.y, q.x]; }));
        const free = { l: view.l + i.w + 4, r: view.r - i.w - 4, t: view.t + i.h, b: view.b - i.h - 6 }, onScreen = q => q.x >= free.l && q.x <= free.r && q.y >= free.t && q.y <= free.b;
        const base = onScreen(i.pin) ? i.pin : ways.length ? alongWay(ways, free) || i.pin : seenPart(grounds, free) || i.pin, tries = [base];
        if (cover(base)) for (let d = 4; d < (grounds.length ? 60 : 40); d += 4) for (let a = 0; a < 8; a++) {
          const q = L.point(base.x + d * Math.cos(a * Math.PI / 4), base.y + d * Math.sin(a * Math.PI / 4));
          if (!grounds.length || grounds.some(at => within([q.y, q.x], at))) tries.push(q);
        }
        i.to = tries.find(q => !cover(q)) || tries.reduce((a, b) => cover(b) < cover(a) ? b : a);
        const shown = i.spot && !i.m.getElement().classList.contains('off') && point(i.m.getLatLng()).distanceTo(i.to) > 2;
        i.spot = fromPoint(i.to);
        if (i.n === 3 && cover(i.to)) { hide(i); continue; }
        put(i, shown);
      } else {
        i.to = point(i.spot);
        if (i.n === 3 && cover(i.to)) { hide(i); continue; }
        put(i);
      }
      boxes.push(around(i.to, i.w, i.h));
    }
  }
  /** The roomiest spot of a paddock or field within the part of the screen that is free. */
  function seenPart(grounds, free) {
    let best = null, most = 0;
    for (const at of grounds) {
      const e = edges(at.map(([y, x]) => ({ x, y }))), l = Math.max(e.l, free.l), r = Math.min(e.r, free.r), t = Math.max(e.t, free.t), b = Math.min(e.b, free.b);
      if (l > r || t > b) continue;
      for (let i = 0; i <= 10; i++) for (let j = 0; j <= 10; j++) {
        const x = l + (r - l) * i / 10, y = t + (b - t) * j / 10;
        if (!within([y, x], at)) continue;
        const n = 1 + Math.min(...at.map((q, k) => toLine([y, x], q, at[(k + 1) % at.length])), 14 + Math.min(x - free.l, free.r - x, y - free.t, free.b - y));
        if (n > most) { most = n; best = L.point(x, y); }
      }
    }
    return best;
  }
  /** The spot of a road nearest to the middle of the screen. */
  function alongWay(ways, free) {
    const mid = L.point((free.l + free.r) / 2, (free.t + free.b) / 2);
    let best = null;
    for (const at of ways) for (let i = 1; i < at.length; i++) {
      const a = at[i - 1], b = at[i], n = Math.max(1, Math.ceil(a.distanceTo(b) / 30));
      for (let k = 0; k <= n; k++) { const q = L.point(a.x + (b.x - a.x) * k / n, a.y + (b.y - a.y) * k / n); if (q.x >= free.l && q.x <= free.r && q.y >= free.t && q.y <= free.b && (!best || q.distanceTo(mid) < best.distanceTo(mid))) best = q; }
    }
    return best;
  }

  const called = t => /^FE-/.test(t.id) ? t.id : kindName(t.type), lower = words => words.replace(/^[A-Z](?=[a-z])/, a => a.toLowerCase()), plainly = t => lower(kindName(t.type));
  /** Map views: a switch for what needs somebody, then one for each group. A group folds open to its kinds. When the app opens only "Needs attention" is on. */
  let filtersShown = '', unfolded = [], entire = '';          // "entire": the group that was just switched on, all of it
  function drawFilters() {
    const all = Object.keys(KIND).filter(k => k !== 'Problem' && things.some(t => t.type === k)), key = JSON.stringify([all, kinds, attention, unfolded, fancy() && [innerWidth, letters, $('satellite').hidden]]);
    if (key === filtersShown) return;
    filtersShown = key;
    const kept = document.activeElement?.closest?.('#filters') && document.activeElement.dataset.key;
    const dot = (color, sign) => { const i = el('i'); i.style = tint(color); i.innerHTML = sign; return i; };
    const flip = change => () => { change(); if (open && !kinds.includes(open.type) && !(attention && needs(open))) show(null); else draw(); };
    const set = (list, on) => flip(() => { kinds = [...kinds.filter(k => !list.includes(k)), ...(on ? list : [])]; });
    const button = (key, on, tap, ...inside) => { const b = el('button', { type: 'button', ariaPressed: String(on), onclick: tap }, ...inside, el('s')); b.dataset.key = key; return b; };
    if (fancy()) signs(all, dot, flip, set);
    else rows(all, dot, flip, set, button);
    if (kept) [...$('filters').querySelectorAll('button')].find(b => b.dataset.key === kept)?.focus({ preventScroll: true });
  }
  function rows(all, dot, flip, set, button) {
    $('filters').after($('satellite'));                    // out of the signs first, or it goes away with them
    const one = k => button(k, kinds.includes(k), set([k], !kinds.includes(k)), dot(about(k).color, about(k).sign), about(k).many);
    const groups = Object.entries(GROUPS).map(([name, g]) => [name, g, all.filter(k => about(k).group === name)]).filter(([, , own]) => own.length).map(([name, g, own]) => {
      if (own.length === 1 && about(own[0]).many === name) return one(own[0]);   // a group with nothing to choose
      const on = own.some(k => kinds.includes(k)), is = unfolded.includes(name);
      const fold = el('button', { type: 'button', className: 'fold', ariaExpanded: String(is), onclick: () => { unfolded = is ? unfolded.filter(x => x !== name) : [...unfolded, name]; drawFilters(); } }, dot(g.color, g.sign), name);
      const whole = button('all ' + name, on, set(own, !on));
      fold.dataset.key = 'fold ' + name;
      whole.ariaLabel = name;
      whole.className = 'whole';
      return el('div', {}, el('div', { className: 'head' }, fold, whole), el('div', { className: 'own', hidden: !is }, ...own.map(one)));
    });
    $('filters').replaceChildren(button('needs', attention, flip(() => { attention = !attention; }), dot(NEED, ''), 'Needs attention'), ...groups, ...all.filter(k => !about(k).group).map(one));
  }
  /** The Fancy menu: the same switches as signs. Right after a whole group was switched on, a tap on one kind leaves only that one. From then on each tap adds one or takes it away.
     The kinds of one group have a row of their own below the groups. That row is always there, so nothing moves: a second tap on the same spot takes it back. */
  const along = {};                                        // how far each row of kinds was slid
  const SHORT = { Extinguisher: 'Extinguishers', 'First aid kit': 'First aid', 'Water shutoff': 'Shutoffs', 'Yard hydrant': 'Hydrants', 'Fence energizer': 'Energizers', 'Breaker panel': 'Panels' };
  function signs(all, dot, flip, set) {
    const tile = (key, on, tap, color, sign, text, name) => { const b = el('button', { type: 'button', className: 'tile', ariaPressed: String(on), ariaLabel: name, onclick: tap }, dot(color, sign), text); b.style = tint(color); b.dataset.key = key; return b; };
    const teams = Object.entries(GROUPS).map(([name, g]) => [name, g, all.filter(k => about(k).group === name)]).filter(([, , own]) => own.length);
    const groups = teams.map(([name, g, own]) => {
      const on = own.some(k => kinds.includes(k)), is = unfolded.includes(name), opens = own.length > 1;
      const b = tile('all ' + name, on, () => {              // off: on, with its kinds. On with its kinds folded away: they show. Else off.
        if (on && opens && !is) { unfolded = [name]; return drawFilters(); }
        unfolded = !on && opens ? [name] : unfolded.filter(x => x !== name);
        entire = on ? '' : name;
        set(own, !on)();
      }, g.color, g.sign, name, name);
      if (opens) b.ariaExpanded = String(is);
      return b;
    });
    const open = teams.filter(([name]) => unfolded.includes(name)).at(-1)?.[2] || [];
    const grid = el('div', { className: 'tiles teams' }, tile('needs', attention, flip(() => { attention = !attention; }), NEED, '', 'Attention', 'Needs attention'), ...groups,
      ...all.filter(k => !about(k).group).map(k => tile(k, kinds.includes(k), set([k], !kinds.includes(k)), about(k).color, about(k).sign, about(k).many, about(k).many)), $('satellite'));
    grid.style.setProperty('--n', across([...grid.children].filter(b => !b.hidden).map(b => b.textContent)));
    const which = unfolded.at(-1) || '', own = el('div', { className: 'tiles own', role: 'group', ariaLabel: which, onscroll: () => { along[which] = own.scrollLeft; } }, ...(open.length > 1
      ? open.map(k => tile(k, kinds.includes(k), () => { const alone = entire === about(k).group; entire = ''; alone ? set(open.filter(x => x !== k), false)() : set([k], !kinds.includes(k))(); }, about(k).color, about(k).sign, SHORT[k] || about(k).many, about(k).many))
      : [el('p', { textContent: 'Tap a sign to see it on the map.' })]));
    const box = $('views'), at = box.scrollTop;
    $('filters').replaceChildren(grid, own);
    own.scrollLeft = along[which] || 0;
    box.scrollTop = at;
  }
  /** How many signs fit side by side, by their longest word. */
  function across(names) {
    const wide = Math.min(innerWidth - 20, 544 * letters) - 24, size = Math.min(12.8 * letters, innerWidth * .037), n = names.length;   // as in fancy.css
    pen.font = `600 ${size}px ${getComputedStyle(document.body).fontFamily}`;
    const need = Math.max(...names.map(t => pen.measureText(t).width)) + 8;
    return Math.max(1, Math.min(n < 5 ? n : n < 7 ? 3 : 4, innerWidth <= 340 ? 3 : 4, Math.floor((wide + 7) / (need + 7))));
  }

  // A phone can keep the app open for days. After half an hour away, what needs somebody shows again.
  let left = 0;
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) { left = Date.now(); return; }
    if (attention || Date.now() - left < 1800000) return;
    attention = true;
    if (map) draw();
  });

  // ---------- the pin of a report ----------
  // A small map of its own, right in the report: slide it, zoom it, and hold the pin to move it. Where the pin lands fills in the place and the room.
  const GROUND = ['Building', 'Dock', 'Garden', 'Arena', 'Water', 'Paddock', 'Field'], sizes = new WeakMap();
  const sizeOf = s => sizes.get(s) || (sizes.set(s, Math.abs(s.at.map(c => toMap(...c)).reduce((n, [y, x], i, all) => { const [b, a] = all[(i + 1) % all.length]; return n + x * b - a * y; }, 0))), sizes.get(s));
  /** What a spot lies in. The smallest outline counts: the High Tunnel lies in the Garden. */
  const shapeAt = at => shapes.filter(s => s.place && GROUND.includes(s.kind) && within(at, s.at.map(c => toMap(...c)))).sort((a, b) => sizeOf(a) - sizeOf(b))[0];
  /** The building, garden or paddock a spot of the phone lies in. */
  const under = spot => set && shapes.length ? shapeAt(toMap(spot.lat, spot.lng))?.place || null : null;
  let mini, pin, land, upstairs, tags = [], smallRooms = [], smallKey = '', drawnKey = '', landed = null;
  const roomy = () => 2 ** mini.getZoom() * metre() > 1.5;   // pixels for a metre: from here on its rooms show, and count

  /** Shows the pin of this report. "spot" is worked out here, once the map is known. Resolves to false when there is no map to show. */
  async function pinMap(about, spot, moved) {
    try { await basics(); } catch { return false; }
    if (!shapes.length) return false;
    const box = $('spotMap');
    if (!box.offsetWidth) return true;                     // the report is closed again, or behind the camera
    landed = moved;
    if (!mini) makeSmall(box);
    mini.invalidateSize({ animate: false });
    const key = [about.id, about.place, about.room].join('|'), at = spot();
    mini.about = about;
    mini.spot = at;
    if (level && (level.id !== about.id || level.place !== about.place || about.room !== level.room && !onFloor(about.place, about.room, level.floor))) level = null;
    if (level) level.room = about.room;                    // the floor they went to stays, until the report is about a room somewhere else
    sketchSmall(about);
    if (key !== smallKey) { smallKey = key; frameSmall(about, at); }
    setPin(at && L.latLng(toMap(at.lat, at.lng)));
    tidy();
    drawLevel();
    return true;
  }

  // One button goes through the floors of the building this report is about, from the lowest up. The pin goes along: it lands in the room that is there on that floor.
  let level = null, lift = null;
  const storeys = id => topDown(floorsOf(id).filter(f => f !== OUTSIDE)).reverse();
  const onFloor = (id, room, floor) => facts().rooms.some(r => r.place === id && r.name === room && r.floor === floor);
  const smallFloor = (id, { place, room }) => level?.place === id ? level.floor : id === place && facts().rooms.find(r => r.place === id && r.name === room && !isYard(r))?.floor || floorsOf(id)[0];
  function drawLevel() {
    const { place, room } = mini.about, all = place && hasRooms(place) ? storeys(place) : [], now = all.length > 1 && smallFloor(place, mini.about);
    if (!lift) {
      lift = el('button', { type: 'button', id: 'spotFloor', onclick: nextLevel }, el('span'));
      lift.insertAdjacentHTML('afterbegin', '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M8 20V5M4 9l4-4 4 4M16 4v15M12 15l4 4 4-4"/></svg>');
      $('spotMap').after(lift);
    }
    lift.hidden = !now;
    lift.lastChild.textContent = now || '';
    lift.ariaLabel = `Floor: ${now}. Tap for the next one.`;
    const home = room && !OUTDOORS.test(room) && now && !onFloor(place, room, now) && facts().rooms.find(r => r.place === place && r.name === room && !isYard(r))?.floor;   // the pin is on another floor than the one they look at
    pin?.getElement()?.classList.toggle('away', !!home);
    $('spotSays').textContent = !place ? 'Tap the map to put the pin there.' : home ? `Still on: ${home}. Tap a room to put it on this floor.` : 'Hold the pin to move it.';
  }
  function nextLevel() {
    const about = mini.about, { id, place, room } = about, all = storeys(place), was = smallFloor(place, about), floor = all[(all.indexOf(was) + 1) % all.length], from = level?.from || { floor: was, room };
    level = { id, place, floor, room, from };
    if (!roomy()) { smallKey = [id, place, room].join('|'); frameSmall({ place, room: '' }, mini.spot); }
    const at = pin?._map && pin.getLatLng(), name = OUTDOORS.test(room) ? room : floor === from.floor ? from.room : at && facts().rooms.find(r => r.place === place && r.floor === floor && within([at.lat, at.lng], r.at))?.name;
    if (at && name !== undefined && name !== room) {
      level.room = name;
      smallKey = [id, place, name].join('|');
      return landed?.({ at: mini.spot, place, room: name });
    }
    sketchSmall(about);
    tidy();
    drawLevel();
  }
  function makeSmall(box) {
    mini = L.map(box, { crs: L.CRS.Simple, minZoom: -4, maxZoom: 5, zoomSnap: 0, zoomDelta: 1, wheelPxPerZoomLevel: 120, attributionControl: false, scrollWheelZoom: false, zoomControl: false, rotateControl: false });
    L.control.zoom({ position: 'topright' }).addTo(mini);
    const area = set.pictures[0].box;
    mini.setMaxBounds(L.latLngBounds([[-area[3], area[0]], [-area[1], area[2]]]).pad(.3));
    mini.setView(toMap(set.lat0, set.lng0), 0, { animate: false });
    land = L.layerGroup().addTo(mini);
    upstairs = L.layerGroup().addTo(mini);
    mini.on('click', e => { setPin(e.latlng); drop_(e.latlng); });
    mini.on('zoomend moveend', tidy);
    new ResizeObserver(() => { if (box.offsetWidth) mini.invalidateSize({ animate: false }); }).observe(box);
    // The wheel zooms once the mouse is used on the map. Scrolling past it scrolls the report.
    let rolled = 0;
    addEventListener('wheel', () => { rolled = Date.now(); }, { passive: true, capture: true });
    box.addEventListener('mousemove', () => { if (Date.now() - rolled > 300) mini.scrollWheelZoom.enable(); });
    box.addEventListener('mouseleave', () => mini.scrollWheelZoom.disable());
  }
  function sketchSmall({ place, room }) {
    const { rooms, buildings, homes } = facts(), floorOf = id => smallFloor(id, { place, room });
    const key = JSON.stringify([night.matches, rooms.length, homes.map(floorOf)]) + shapes.length;
    if (key === drawnKey) return;
    drawnKey = key;
    land.clearLayers(); upstairs.clearLayers(); tags = []; smallRooms = [];
    const kinds = Object.keys(LOOK), still = { interactive: false, smoothFactor: 0 };
    for (const s of shapes.filter(s => LOOK[s.kind]).sort((a, b) => kinds.indexOf(a.kind) - kinds.indexOf(b.kind))) {
      const line = s.kind === 'Road' || s.kind === 'Trail', shape = L[line ? 'polyline' : 'polygon'](s.at.map(c => toMap(...c)), { ...LOOK[s.kind], ...still }).addTo(land);
      if (s.kind === 'Road') shape.road = true;
    }
    const tag = (at, text, kind, into, wide) => { const m = L.marker(at, { interactive: false, keyboard: false, icon: L.divIcon({ className: 'tag ' + kind, iconSize: null, html: el('span', { textContent: text }).outerHTML }) }).addTo(into); tags.push({ m, wide, kind }); };
    for (const p of places.filter(p => p.lat !== null && p.type !== 'Area').sort((a, b) => rank(a) - rank(b))) tag(toMap(p.lat, p.lng), p.name.replace(/^Paddock /, ''), p.type === 'Building' ? 'first' : 'next', land);
    const wall = night.matches ? { color: '#c9d6cf', weight: 1.5, fillColor: '#1b2421', fillOpacity: 1 } : { color: '#14241f', weight: 1.5, fillColor: '#fff', fillOpacity: 1 };
    const rest = night.matches ? { color: '#7d8b84', weight: 2.5, fillColor: '#2f3a35', fillOpacity: 1 } : { color: '#8b8d86', weight: 2.5, fillColor: '#e2e0d8', fillOpacity: 1 };
    for (const id of homes) {
      const mine = rooms.filter(r => r.place === id && shows(r, floorOf(id)));
      for (const at of buildings.get(id) || []) L.polygon(at, { ...rest, ...still }).addTo(upstairs);
      drawWalls(mine.filter(r => !isYard(r)), { ...wall, ...still }, shape => shape.addTo(upstairs));
      smallRooms.push(...mine);
      for (const name of new Set(mine.map(r => r.name))) { const r = mine.filter(r => r.name === name).sort((a, b) => size(b) - size(a))[0]; tag(middle(r.at), onMap(name, mine.filter(r => r.name === name)), isYard(r) ? 'inner yard' : 'inner', upstairs, Math.min(r.real[2], r.real[3] * 3) * metre()); }
    }
  }
  /** The part of the farm this report is about, with some ground around it, so the pin can go out front. */
  function frameSmall({ place, room }, at) {
    const mine = facts().rooms.filter(r => r.place === place && r.name === room);
    const list = mine.length ? mine.flatMap(r => r.at) : shapes.filter(s => s.place === place && LOOK[s.kind]).flatMap(s => s.at.map(c => toMap(...c)));
    if (at) list.push(toMap(at.lat, at.lng));
    if (!place || !list.length) return mini.fitBounds(L.latLngBounds(places.filter(p => p.type === 'Building' && p.lat !== null).map(p => toMap(p.lat, p.lng))).pad(.1), { animate: false });
    const all = L.latLngBounds(list), wide = Math.max(all.getEast() - all.getWest(), all.getNorth() - all.getSouth()), least = 40 * metre();
    mini.fitBounds(all.pad(Math.max(.15, (least / Math.max(wide, metre()) - 1) / 2)), { animate: false, paddingTopLeft: [24, 48], paddingBottomRight: [24, 0] });
  }
  /** Names that would run into each other, or out of their room, wait until you zoom in. */
  function tidy() {
    const inside = roomy(), scale = 2 ** mini.getZoom(), taken = [];
    inside ? upstairs.addTo(mini) : upstairs.remove();
    land.eachLayer(l => { if (l.road) l.setStyle({ weight: Math.max(3, 17 * scale) }); });
    if (pin?._map) { const q = mini.latLngToContainerPoint(pin.getLatLng()); taken.push({ l: q.x - 15, r: q.x + 15, t: q.y - 40, b: q.y + 4 }); }
    const homes = new Set(facts().homes.map(placeName));
    for (const { m, wide, kind } of tags) {
      const e = m.getElement();
      if (!e?.isConnected) continue;
      const span = e.firstChild, q = mini.latLngToContainerPoint(m.getLatLng()), b = around(q, span.offsetWidth / 2, span.offsetHeight / 2);
      const hide = (wide && span.offsetWidth > wide * scale * 1.1) || (inside && homes.has(span.textContent)) || taken.some(o => over(o, b));
      e.classList.toggle('off', !!hide);
      if (!hide) taken.push(b);
    }
  }
  function setPin(at) {
    if (!at) { pin?.remove(); return; }
    if (!pin) {
      pin = L.marker(at, { draggable: true, autoPan: true, autoPanPadding: [36, 44], autoPanSpeed: 8, keyboard: false, alt: 'The pin. Hold it and move it.', zIndexOffset: 2000,
        icon: L.divIcon({ className: 'drop', iconSize: [48, 56], iconAnchor: [24, 50], html: DROP }) });
      pin.on('dragend', () => { drop_(pin.getLatLng()); tidy(); });
    }
    if (!pin.dragging?.moving?.()) pin.setLatLng(at);
    if (!pin._map) pin.addTo(mini);
  }
  const drop_ = at => {
    const got = whereIs(at, mini.about, roomy() ? smallRooms : []);
    smallKey = [mini.about.id, got.place, got.room].join('|');   // the view stays as they left it
    if (level) Object.assign(level, got.place === level.place ? { room: got.room, from: { floor: level.floor, room: got.room } } : { place: '' });
    landed?.({ at: fromMap(at), ...got });
  };
  /** How many metres a spot lies from the edge of a place. Nothing drawn: from its point on the map. */
  function edge(id, [y, x]) {
    const lines = shapes.filter(s => s.place === id && LOOK[s.kind]), p = places.find(p => p.id === id);
    if (!lines.length) { if (!p || p.lat === null) return Infinity; const [b, a] = toMap(p.lat, p.lng); return Math.hypot(a - x, b - y) / metre(); }
    return Math.min(...lines.flatMap(s => { const at = s.at.map(c => toMap(...c)), open = s.kind === 'Road' || s.kind === 'Trail'; return at.slice(open ? 1 : 0).map((q, i) => toLine([y, x], at[open ? i : (i || at.length) - 1], q)); })) / metre();
  }
  const toLine = ([y, x], [b, a], [d, c]) => { const n = (c - a) ** 2 + (d - b) ** 2, k = n ? Math.max(0, Math.min(1, ((x - a) * (c - a) + (y - b) * (d - b)) / n)) : 0; return Math.hypot(a + k * (c - a) - x, b + k * (d - b) - y); };
  /** The place and the room a spot belongs to. A place they picked themselves stays while the pin is moved around it, unless it lands in another building. */
  function whereIs(at, pick = {}, rooms = []) {
    const here = [at.lat, at.lng], inner = rooms.find(r => within(here, r.at)), shape = shapeAt(here), other = inner?.place || shape?.place;
    const far = pick.place ? shape?.place === pick.place ? 0 : edge(pick.place, here) : Infinity;
    const place = other && other !== pick.place && (inner || shape.kind === 'Building' || !pick.byHand || far > 40) ? other
      : far <= 150 ? pick.place : other || places.filter(p => p.lat !== null && p.type !== 'Area').map(p => [edge(p.id, here), p.id]).sort((a, b) => a[0] - b[0])[0]?.[1];
    const same = place === pick.place, built = facts().buildings.get(place), indoors = built?.some(b => within(here, b)), atWall = built && edge(place, here) < 1.5;
    const outer = OUTDOORS.test(pick.room), has = Places.roomsOf(place).includes('Exterior');
    if (same && outer && (!indoors || atWall)) return { place, room: pick.room };
    if (inner) return { place, room: inner.name };
    if (shape?.room && shape.place === place) return { place, room: shape.room };
    if (same && shapes.some(s => s.room && s.room === pick.room && s.place === place)) return { place, room: '' };   // the pin was moved out of that part
    if (built && !indoors && !(atWall && pick.room) && has && (hasRooms(place) || same && pick.room)) return { place, room: 'Exterior' };
    return { place, room: same && !(outer && indoors) ? pick.room : '' };
  }

  function choose(list) {
    show(null);
    $('pin').replaceChildren(...list.map(t => el('button', { type: 'button', textContent: [called(t), t.spot || t.sub || (t.place ? placeName(t.place) : t.area)].join(', ') + (wrong(t) ? ` (${t.status})` : '') + (t.guess ? ', not checked yet' : ''), className: 'pick', onclick: () => show(t) }, badge(t))));
  }

  /** The sign of a thing, as on the map. Only the Fancy look shows it. */
  const badge = t => { const i = el('i', { className: 'sg' + (t.guess ? ' ring' : '') }); i.style = tint(needs(t) ? NEED : about(t.type).color); i.innerHTML = about(t.type).sign; return i; };
  const line = (a, b) => b ? [el('p', { textContent: a ? `${a}: ${b}` : b })] : [];
  const title = t => el('h2', { textContent: called(t) === t.id ? `${t.type} ${t.id}` : called(t) });
  /** The one item a problem is about. Several have their own lines, with a tick. */
  const about1 = t => { const all = Places.linksOf(t.entry).filter(l => l.kind === 'Item'); return all.length === 1 ? line('Item', all[0].name) : []; };
  /** The first lines of a card. In the Fancy look a job has its own words on top, and below how it stands. */
  function head(t) {
    const job = fancy() && t.type === 'Problem' && Places.jobFor(t.entry);
    const spot = Places.bare(t.spot, t.entry);
    if (!job) return [badge(t), title(t), ...line('', whereOf(t)), ...line('', spot), ...about1(t), ...line('', t.where), ...line('How many', t.many), ...line('', secret(t) && t.guess && (t.how !== 'room' ? 'Not sure: worked out from photos.' : t.sub === 'Exterior' ? 'Somewhere outside. The exact spot is not known.' : 'Only the room is known, not the spot.'))];
    const what = asReport(job), text = what.note, short = titleOf(job).thing || shortOf(what);
    return [badge(t), el('h2', { textContent: short }), ...line('', whereOf(t)), ...line('', text !== short ? text : ''), ...line('', spot && !text.includes(spot) ? spot : ''), ...about1(t), el('p', { className: 'soft', textContent: [job.rank, job.status.toLowerCase()].filter(Boolean).join(', ') })];
  }
  const closer = () => el('button', { type: 'button', className: 'x', textContent: 'Close', onclick: () => show(null) });
  const whereOf = t => [t.sub !== 'General' && t.sub, t.place ? placeName(t.place) : homeOf(t)?.name || t.area].filter(Boolean).join(', ');

  /** The card under the map slides down and away with a finger. So does the Fancy menu. */
  function slidesAway(card, close, may = () => true) {
    let from = null, by = 0;
    card.addEventListener('touchstart', e => { from = may() && e.touches.length === 1 && card.scrollTop <= 0 ? e.touches[0] : null; by = 0; }, { passive: true });
    card.addEventListener('touchmove', e => {
      if (!from) return;
      const down = e.touches[0].clientY - from.clientY;
      if (!by && (down < 6 || Math.abs(e.touches[0].clientX - from.clientX) > down)) { if (down < -6) from = null; return; }
      by = Math.max(1, down);
      if (e.cancelable) e.preventDefault();
      card.style.transform = `translateY(${by}px)`;
    }, { passive: false });
    const letGo = () => {
      if (by > 60) close();
      card.style.transform = '';
      from = null; by = 0;
    };
    card.addEventListener('touchend', letGo);
    card.addEventListener('touchcancel', letGo);
  }
  slidesAway($('pin'), () => show(null));
  slidesAway($('views'), () => views(false), fancy);

  /** Something breaks, or something new is put in: a report that starts at this pin, with its place, room and spot. What is private stays out of it. */
  function again(t, group, says, words = '') {
    const place = homeOf(t)?.id;
    if (!place || !can.includes('report') || secret(t)) return [];
    return [el('button', { type: 'button', textContent: says, className: group === 'Problem' ? 'go ic-warn' : 'ic-pen', onclick: () => {
      show(null);
      newReport(plainOf(group), { place, rooms: Places.roomsOf(place).includes(t.sub) ? [t.sub] : [], ...(t.lat !== null && can.includes('spot') && { tap: { lat: t.lat, lng: t.lng } }), note: words, given: words, choose: group === 'Record' });
    } })];
  }
  const broken = t => t.type === 'Problem' ? [] : again(t, 'Problem', 'Report a problem', /^FE-/.test(t.id) ? `Fire extinguisher ${t.id}: ` : `The ${plainly(t)}: `);

  /** Their own report behind this pin, open for changes: the words, the place, and whether it is a problem or a record. */
  const change = t => ownReport(t.entry) ? [el('button', { type: 'button', textContent: 'Edit', className: 'ic-pen', onclick: async e => { await editPin(t, e.target); if (draft) show(null); } })] : [];

  // ---------- no longer here ----------
  let placing = null;                                      // the thing whose new spot is being picked: the next tap on the map is that spot
  const lifting = t => can.includes('gone') && t.type !== 'Problem' && t.how === undefined ? [el('button', { type: 'button', textContent: 'No longer here', className: 'ic-x', onclick: () => went(t) })] : [];
  /** Asks what happened to it. Nothing changes until one of the two is tapped. */
  function went(t) {
    $('pin').classList.remove('card');
    $('pin').replaceChildren(badge(t), title(t), ...line('', whereOf(t)), ...line('', 'What happened to it? Its report and photos stay either way.'),
      el('button', { type: 'button', textContent: 'Moved', className: 'ic-pin', onclick: () => seek(t) }), el('button', { type: 'button', textContent: 'Removed', className: 'ic-x', onclick: () => take(t) }), closer());
    reveal(where(t).at);
  }
  function seek(t) {
    placing = t;
    $('pin').replaceChildren(el('h2', { textContent: 'Tap its new spot' }), ...line('', 'For a spot in a building, zoom in until you see the rooms.'), el('button', { type: 'button', textContent: 'Cancel', className: 'ic-undo', onclick: () => show(t) }));
  }
  /** Comes close to a spot. A building fills the part of the screen above the card. */
  function closer_(at, id) {
    const all = shapes.filter(s => s.place === id && s.kind === 'Building').flatMap(s => s.at.map(c => toMap(...c)));
    if (!all.length) return glide(at, far + 2, 350);
    const { center, zoom } = map._getBoundsCenterZoom(L.latLngBounds(all).pad(.06), { paddingTopLeft: [24, 76], paddingBottomRight: [24, $('pin').offsetHeight + 24] });
    glide(center, Math.max(far + 1.6, Math.min(zoom, 3)), 350);
  }
  /** The tap that says where it went. From far away it only comes closer, because a finger covers half a building there. */
  function land_(e) {
    if (!placing || e.target.closest('button, a')) return;
    e.stopImmediatePropagation();
    e.preventDefault();
    let at = map.mouseEventToLatLng(e);
    const t = placing, name = e.target.closest('.room'), sign = labels.find(l => l.m.getElement() === e.target.closest('.name')), lies = shapeAt([at.lat, at.lng])?.place;
    if (!near() || sign && sign.p.id !== lies) return closer_(sign ? L.latLng(sign.at) : at, sign ? sign.p.id : lies);
    if (name) {                                            // a name can lie beside its room: then it means the middle of that room
      const own = drawnRooms().filter(r => r.place === name.dataset.place && r.name === name.title && shows(r)).sort((a, b) => size(b) - size(a));
      if (own.length && !own.some(r => within([at.lat, at.lng], r.at))) at = L.latLng(middle(own[0].at));
    }
    const { place, room } = whereIs(at, { place: homeOf(t)?.id, room: t.sub }, drawnRooms().filter(r => shows(r)).sort((a, b) => isYard(a) - isYard(b)));
    drop(t, fromMap(at), room || '', false, { place, spot: '' });
  }
  /** It isn't there any more: the pin leaves the map, everything written about it stays. Undo, or the page of its place, brings it back. */
  function take(t, back) {
    const look = on => { things = things.filter(x => x !== t); if (on) things.push(t); };
    const undo = !back && el('button', { type: 'button', textContent: 'Undo', className: 'ic-undo', onclick: () => take(t, true) });
    look(back);
    show(null);
    if (undo) {
      $('pin').replaceChildren(el('h2', { textContent: 'Taken off the map' }), ...line('', `${title(t).textContent}, ${whereOf(t)}`), undo, closer());
      setTimeout(() => { if (undo.isConnected) $('pin').replaceChildren(); }, 15000);
    } else show(t);
    draw();
    saving++;
    sending = sending.then(async () => {
      try { await Server.call('gone', { id: t.id, back: !!back }); }
      catch (err) {
        look(!back);
        if (undo ? undo.isConnected : open === t) $('pin').replaceChildren();
        draw();
        const why = err.stop ? err.message : 'Not saved. This needs signal.';
        say(why);
        setTimeout(() => { if ($('mapSays').textContent === why) say(''); }, 8000);
      }
      saving--;
      await Store.set('things', things.map(({ moved, ...x }) => x));
      Places.refresh(true);
    });
  }

  /** The answer to a pin that somebody only thinks is there. */
  const answers = t => !can.includes('settle') ? [] : [...line('', 'If it is close by, hold the pin and slide it there first.'),
    ...[['Found it', 'found'], ['Nothing here', 'nothing']].map(([textContent, to]) => el('button', { type: 'button', textContent, className: to === 'found' ? 'go ic-check' : 'ic-x', onclick: () => answer(t, to) }))];
  /** Found: the pin becomes a solid one. Nothing there: it leaves the map. Undo asks again. */
  function answer(t, to) {
    const look = to => { t.guess = to !== 'found'; things = things.filter(x => x !== t); if (to !== 'nothing') things.push(t); };
    const says = to === 'found' ? `${kindName(t.type)}: found` : 'Taken off the map', undo = to !== 'open' && el('button', { type: 'button', textContent: 'Undo', className: 'ic-undo', onclick: () => answer(t, 'open') });
    look(to);
    show(null);
    if (undo) {
      $('pin').replaceChildren(el('h2', { textContent: says }), ...line('', whereOf(t)), undo, closer());
      setTimeout(() => { if (undo.isConnected) $('pin').replaceChildren(); }, 15000);
    } else show(t);
    draw();
    saving++;
    sending = sending.then(async () => {
      try { await Server.call('settle', { id: t.id, to }); }
      catch (err) {
        look(to === 'open' ? 'found' : 'open');
        if (undo ? undo.isConnected : open === t) $('pin').replaceChildren();
        draw();
        say(err.stop ? err.message : 'Not saved. This needs signal.');
      }
      saving--;
      await Store.set('things', things.map(({ moved, ...x }) => x));
    });
  }

  /** Closing the job of a pin: the pin leaves the map, and for a moment one tap brings it back. */
  function finish(t) {
    const job = Places.jobOf(t.entry);
    if (!job) return [];
    const all = Places.ticksOf(t.entry), left = all.filter(l => !l.done).map(l => l.key), card1 = $('pin').classList.contains('card'), again1 = () => { if (open === t) (card1 ? card : show)(t); };
    const tap = async (key, done) => {
      if (done && left.length === 1) return $('pin').querySelector('.go.ic-check').click();   // the last one closes the job
      const wait = Places.tick(t.entry, key, done);
      again1();
      const no = await wait;
      if (no) { say(no); setTimeout(() => { if ($('mapSays').textContent === no) say(''); }, 8000); }
      again1();
    };
    return [...Places.ticks(t.entry, tap), el('button', { type: 'button', textContent: all.length ? 'Mark all done' : 'Mark done', className: 'go ic-check', onclick: async () => {
      const wait = Places.mark(job);
      show(null);
      const back = el('button', { type: 'button', textContent: 'Undo', className: 'ic-undo', onclick: async () => { $('pin').replaceChildren(); const no = await Places.mark({ ...job, status: 'Done' }, all.length ? left : undefined); say(no || ''); draw(); } });
      $('pin').replaceChildren(el('h2', { textContent: 'Done' }), ...line('', Places.bare(t.spot, t.entry) || whereOf(t)), back, ...again(t, 'Record', 'Add a record'), closer());
      setTimeout(() => { if (back.isConnected) $('pin').replaceChildren(); }, 15000);
      const no = await wait;
      if (no) { if (back.isConnected) $('pin').replaceChildren(); say(no); setTimeout(() => { if ($('mapSays').textContent === no) say(''); }, 8000); }
      draw();
    } })];
  }

  /** Tapping a dot says what it is, just below the map. More opens the whole card. */
  function show(t, undo) {
    tapped?.remove();
    marked?.remove();
    tapped = marked = null;
    views(false);
    open = t;
    peeked = placing = null;
    $('pin').classList.remove('card');
    $('pin').replaceChildren(...(t?.guess && !secret(t) ? [badge(t), el('h2', { textContent: `Is there ${/^[AEIOU]/.test(kindName(t.type)) ? 'an' : 'a'} ${plainly(t)} here?` }), ...line('', whereOf(t)), ...line('', t.spot), ...(undo ? [undo] : []), ...answers(t), closer()] : t ? [...head(t), ...(wrong(t) ? line('Status', t.status) : []),
      ...(undo ? [undo] : []), ...(t.type === 'Problem' ? finish(t) : broken(t)), ...(t.how === undefined ? [el('button', { type: 'button', textContent: 'More', className: 'ic-more', onclick: () => card(t) })] : []), closer()] : []));
    draw();
    if (t) reveal(where(t).at);
  }
  // ---------- zoom on me ----------
  let finderButton;
  /** Away from the farm the button is of no use, so it hides. It keeps its place, so nothing else moves. When the phone does not know, it stays. */
  function findable() {
    let was = JSON.parse(localStorage.getItem('away') || 'null');
    if (was && Date.now() - was > 6 * 3600000) was = null;
    if (recent()) {
      const near = Math.min(...places.filter(p => p.lat !== null).map(p => metres(spot, p))), away = near > (was ? ON_FARM : ON_FARM + 200);   // two limits, so it does not flicker at the edge
      if (away !== !!was || away && Date.now() - was > 600000) { was = away ? Date.now() : null; away ? localStorage.setItem('away', was) : localStorage.removeItem('away'); }
    }
    if (finderButton) finderButton.style.visibility = was ? 'hidden' : '';
  }
  let seeking = 0;
  /** Slides to where the phone is, close enough to tap the exact spot. */
  async function zoomOnMe() {
    const mine = ++seeking, tell = t => { say(t); setTimeout(() => { if ($('mapSays').textContent === t) say(''); }, 8000); };
    views(false);
    show(null);
    if (!freshSpot()) say('Finding you.');
    const why = await locate();
    if (mine !== seeking || asleep()) return;
    const here = freshSpot();
    if (!here) return tell(why || 'The phone does not know where it is yet. Try again outside.');
    say('');
    const wide = Math.max(70, Math.min(300, here.acc * 3)) * metre(), size = map.getSize();   // a rough location shows more ground
    glide(L.latLng(toMap(here.lat, here.lng)), Math.min(4, Math.log2(Math.min(size.x, size.y) / wide)), 500);
    if (here.acc > 30) tell(`Your phone is only sure within ${Math.round(here.acc / 5) * 5} m (${Math.round(here.acc * 3.28 / 10) * 10} ft).`);
  }

  /** From the list of places: goes there on the map, with its small card. A building with rooms opens on its rooms. */
  let visiting = 0;
  async function visit(id) {
    if (starting) await starting;
    if (!home) return false;
    const own = shapes.filter(s => s.place === id && LOOK[s.kind]), p = places.find(p => p.id === id), spot = p.lat !== null && toMap(p.lat, p.lng);
    const all = own.flatMap(s => s.at.map(c => toMap(...c)));
    if (!all.length && !spot) return false;
    const mine = ++visiting;
    resting = false;                                       // the map is moved from here, not by a finger
    peek(id, '', all.length ? null : spot, !all.length);   // a well has no outline: there the pin shows where it is
    if (all.length && !hasRooms(id)) marked = L.layerGroup(own.map(s => { const open = s.kind === 'Road' || s.kind === 'Trail'; return L[open ? 'polyline' : 'polygon'](s.at.map(c => toMap(...c)), { color: night.matches ? '#7ccf92' : '#2c7a3f', weight: open ? 5 : 4, fill: false, interactive: false, smoothFactor: 0, renderer: lines }); })).addTo(map);   // which one it is
    const size = map.getSize(), low = $('pin').offsetHeight, least = hasRooms(id) ? 0 : 45 * metre();   // a building with rooms fills the screen, with some air for the names around it
    let area = L.latLngBounds(all.length ? all : [spot]);
    if (all.length && own.every(s => s.kind === 'Road' || s.kind === 'Trail')) area = area.pad(.05);
    if (!least) area = area.pad(.06);
    const wide = Math.max(area.getEast() - area.getWest(), area.getNorth() - area.getSouth()), more = Math.max(0, least - wide) / 2;
    area = L.latLngBounds([area.getSouth() - more, area.getWest() - more], [area.getNorth() + more, area.getEast() + more]);
    const { center, zoom } = map._getBoundsCenterZoom(area, { paddingTopLeft: [24, 76], paddingBottomRight: [24, low + 24] });
    busyGoing = true;
    setTimeout(() => { if (mine === visiting) busyGoing = false; }, 900);
    glide(center, Math.min(zoom, 3), 450);
    if (size.y && view.name === 'home') go({ name: 'map' });
    return true;
  }
  let busyGoing = false;                                   // on the way there: the card stays, though the place is not on the screen yet
  /** The place whose name is below the map has been moved off the screen. */
  function gone(id) {
    const at = shapes.filter(s => s.place === id && LOOK[s.kind]).flatMap(s => s.at.map(c => toMap(...c)));
    return at.length > 0 && !map.getBounds().intersects(L.latLngBounds(at));
  }
  /** Slides the map a little when the card would cover the spot. */
  function reveal(at) {
    if (!at) return;
    const p = map.latLngToContainerPoint(at), size = map.getSize(), low = $('pin').classList.contains('card') ? size.y * .25 - 25 : size.y - $('pin').offsetHeight - 40;   // the whole card grows as its photos come in
    const by = (v, min, max) => v < min ? v - min : v > max ? v - max : 0, move = [by(p.x, 40, size.x - 40), by(p.y, Math.min(80, low), Math.max(90, low))];
    if (move[0] || move[1]) map.panBy(move, { duration: .25 });
  }

  /** Everything about it, with its photos. */
  function card(t) {
    $('pin').classList.add('card');
    $('pin').replaceChildren(...head(t),
      ...(t.lat === null ? line('', 'No exact spot yet.') : []),
      ...line('Status', t.status), ...line('Gauge', t.gauge), ...line('Type', t.size), ...line('Next service', t.service), ...line('Notes', t.notes), ...Places.breakers(t.entry),
      ...line('', 'To move the pin, hold it and slide it.'), ...(t.type === 'Problem' ? finish(t) : broken(t)), ...change(t), ...lifting(t), closer(), ...(t.entry ? [Photos.strip(t.entry, 'No photos yet.')] : []));
    $('pin').scrollTop = 0;
    reveal(where(t).at);
  }

  /** Tapping a room, a paddock or a name says what it is too. More opens its page. */
  function peek(id, room, at, sure) {
    show(null);
    peeked = { place: id, room, at: at && (sure || near()) ? L.latLng(at) : null };
    if (peeked.at) tapped = new Label(peeked.at, { interactive: false, zIndexOffset: 3000, icon: L.divIcon({ className: 'drop', iconSize: [48, 56], iconAnchor: [24, 50], html: DROP }) }).addTo(map);
    $('pin').replaceChildren(el('h2', { textContent: room || placeName(id) }), ...line('', room && placeName(id)), el('div', { className: 'wants' }),
      ...(can.includes('report') || can.includes('work') ? [el('button', { type: 'button', className: 'make go', textContent: 'New report', onclick: e => ask(e.currentTarget, looking) })] : []),
      el('button', { type: 'button', textContent: 'More', className: 'ic-more', onclick: () => go({ name: 'place', place: id, ...(room && { room }) }) }), closer());
    tellWants();
    if (!sure) reveal(at);
  }

  const toWall = (at, r) => Math.min(...r.at.map((q, i) => toLine(at, q, r.at[(i + 1) % 4]))) * r.real[2] / Math.hypot(r.at[1][0] - r.at[0][0], r.at[1][1] - r.at[0][1]);   // metres
  /** The room a moved pin is in now. On a wall of its own room it stays there. */
  function roomAt(t, { lat, lng }) {
    const mine = roomOf(t), at = toMap(lat, lng), place = homeOf(t)?.id;
    if (!hasRooms(place) || mine.some(r => shows(r) && (within(at, r.at) || toWall(at, r) < 1))) return '';
    return drawnRooms().find(r => r.place === place && shows(r) && within(at, r.at))?.name || '';
  }

  let slid = 0;                                            // when a held pin was let go
  /** Press and hold a pin, then slide it. Letting go saves it. */
  function holdable(t, dot) {
    dot.addEventListener('contextmenu', e => e.preventDefault());
    dot.addEventListener('pointerdown', down => {
      if (held || !down.isPrimary) return;
      const stop = new AbortController(), on = (kind, fn) => document.addEventListener(kind, fn, { signal: stop.signal }), spot = e => map.mouseEventToContainerPoint(e);
      let off, far = 0;
      const timer = setTimeout(() => {
        map.dragging.disable();
        const at = L.latLng(where(t).at);
        off = map.latLngToContainerPoint(at).subtract(spot(down));
        const tag = named(t) && labels.find(l => l.p === named(t))?.m;
        held = { t, at, tag, from: tag?.getLatLng(), start: at };
        dot.classList.add('held');
        navigator.vibrate?.(30);
      }, 350);
      on('pointermove', e => {
        if (e.pointerId !== down.pointerId) return;
        const by = Math.hypot(e.clientX - down.clientX, e.clientY - down.clientY);
        if (held) {
          far = Math.max(far, by);
          held.at = map.containerPointToLatLng(spot(e).add(off));
          pinned.get(t.id)?.m.setLatLng(held.at);
          held.tag?.setLatLng([held.from.lat + held.at.lat - held.start.lat, held.from.lng + held.at.lng - held.start.lng]);
        } else if (by > 8) { clearTimeout(timer); stop.abort(); }
      });
      const up = e => {
        if (e.pointerId !== down.pointerId) return;
        clearTimeout(timer);
        stop.abort();
        if (!held) return;
        const { at } = held;
        held = null;
        slid = Date.now();
        dot.classList.remove('held');
        map.dragging.enable();
        if (e.type === 'pointerup' && far > 4) drop(t, fromMap(at)); else show(t);
      };
      on('pointerup', up);
      on('pointercancel', up);
    });
  }

  let sending = Promise.resolve();
  /** The place that is this very thing: "Farmhouse Well" is the well itself. Its name goes along with its pin, here and on the server. */
  const named = t => t.type === 'Well' ? places.find(p => p.id === t.place && /^WELL-/.test(p.id)) : undefined;
  const CARRIED = ['First aid kit', 'Defibrillator', 'Smoke detector'];   // as on the server: their words say where they hang
  /** The pin is in its new spot at once, and the server hears about it meanwhile. Undo puts it back. */
  function drop(t, to, room = roomAt(t, to), back, went) {
    const was = { lat: t.lat, lng: t.lng, sub: t.sub, guess: t.guess, place: t.place, area: t.area, spot: t.spot }, home = homeOf(t)?.id, mine = t.moved = {};
    Object.assign(t, to, room && { sub: room }, secret(t) && { guess: false });
    if (went) {                                            // picked on the map: it may be in another building now
      const p = places.find(p => p.id === went.place), far = went.place !== home || room !== was.sub;
      Object.assign(t, { area: p.area, sub: room || (t.place ? '' : p.sub) }, t.place && { place: p.id }, far && (/^FE-/.test(t.id) || CARRIED.includes(t.type)) && { spot: went.spot });
    }
    const own = named(t), stood = own && { lat: own.lat, lng: own.lng };
    if (own) Object.assign(own, to);
    const undo = !back && was.lat !== null && el('button', { type: 'button', textContent: 'Undo', className: 'ic-undo', onclick: () => drop(t, { lat: was.lat, lng: was.lng }, was.sub, true, went && home && { place: home, spot: was.spot }) });
    if (undo) setTimeout(() => undo.remove(), 10000);
    show(t, undo);
    say('Saving');
    saving++;
    sending = sending.then(async () => {
      try {
        await Server.call('move', { id: t.id, ...to, room, ...went });
        if (t.moved === mine) { say('Saved.'); setTimeout(() => { if ($('mapSays').textContent === 'Saved.') say(''); }, 3000); }
      } catch (err) {
        if (t.moved === mine) { Object.assign(t, was); if (own) Object.assign(own, stood); if (open === t) show(t); else draw(); say(err.stop ? err.message : 'Not saved, so the pin went back. Moving a pin needs signal.'); }
      }
      saving--;
      await Store.set('things', things.map(({ moved, ...x }) => x));
      if (own) await Store.set('places', places);
      if (went) Places.refresh(true);
    });
  }

  async function refresh() {
    if (asleep()) got = 0;                              // something changed: get it when the map opens
    if (!can.includes('map') || asleep() || !map || held || saving) return;
    try {
      const { things: list, shapes: lines = [] } = await Server.call('things');
      if (held || saving) return;
      if (JSON.stringify(lines) !== JSON.stringify(shapes)) {
        shapes = lines;
        await Store.set('shapes', shapes);
        sketch();
        await look();
      }
      things = list.map(t => Object.assign(things.find(o => o.id === t.id) || {}, sure(t)));   // the same objects, so an open card keeps its pin
      got = Date.now();
      await Store.set('things', things);
      const still = open && things.find(t => t.id === open.id);
      if (!open && !peeked && ![...$('pin').children].some(e => e.textContent === 'Undo')) $('pin').replaceChildren();
      if (open && !still) show(null);
      else { open = still || null; draw(); }
      Places.again();
      if (/^No signal/.test($('mapSays').textContent)) say('');
    } catch { if (!$('mapSays').textContent) say('No signal, so the map may not be up to date.'); }
  }

  let starting = null;
  async function open_() {
    starting ||= (async () => {
      try {
        await start();
        things = await Store.get('things') || [];
        draw();
        Places.again();
        refresh();
      } catch (err) { console.error(err); say('The map needs signal the first time.'); }
    })();
    await starting;
    starting = null;
  }
  async function shown() {
    findSpot();
    if (!home) return open_();
    map.invalidateSize({ animate: false });
    letterSize();
    draw();
    if (Date.now() - got > 30000) refresh();
  }
  /** What the open card is about, so a report can start there. */
  function looking() {
    if (!$('pin').childElementCount) return {};
    const place = peeked?.place || open && homeOf(open)?.id, room = peeked ? peeked.room : open?.sub;
    return place ? { place, rooms: room && Places.roomsOf(place).includes(room) ? [room] : [], ...(peeked?.at && can.includes('spot') && { tap: fromMap(peeked.at) }) } : {};
  }
  const metre = () => { const [a] = toMap(set.lat0, set.lng0), [b] = toMap(set.lat0 + .0009, set.lng0); return Math.abs(b - a) / 100.1; };   // one metre on the map
  /** Where a pin goes when nobody tapped the map: outdoors where the phone is, indoors in the middle of the room, or else on the place itself. */
  function spotFor(id, room, here) {
    if (!set) return here && { lat: here.lat, lng: here.lng };
    const t = { place: id, area: places.find(p => p.id === id)?.area, sub: room, lat: here?.lat ?? null, lng: here?.lng ?? null }, own = facts().buildings.get(id) || [];
    const indoors = places.find(p => p.id === id)?.type === 'Building' && !isOutside({ ...t, lat: null });
    if (indoors && t.lat !== null && !own.some(at => within(toMap(t.lat, t.lng), at))) t.lat = null;
    const ground = shapes.filter(s => s.place === id && LOOK[s.kind]).flatMap(s => s.at.map(c => toMap(...c)));
    if (t.lat !== null && ground.length && !L.latLngBounds(ground).pad(1.5).contains(toMap(t.lat, t.lng))) t.lat = null;   // written up later, from somewhere else
    if (indoors && roomOf(t).length) t.lat = null;         // a phone can't tell rooms apart
    const mine = roomOf(t).sort((a, b) => size(b) - size(a))[0];
    if (t.lat === null && mine) { const [lat, lng] = middle(mine.at); return fromMap({ lat, lng }); }
    if (t.lat !== null) return { lat: t.lat, lng: t.lng };
    const part = room && shapes.find(s => s.place === id && s.room === room);
    if (part) { const [lat, lng] = [0, 1].map(k => part.at.reduce((n, c) => n + c[k], 0) / part.at.length); return { lat, lng }; }
    const p = places.find(p => p.id === id);
    return p && p.lat !== null ? { lat: p.lat, lng: p.lng } : null;
  }
  return { signOf: signFor, groups: Object.keys(GROUPS), spotsIn, open: openThing, visit, findable, whole, looking, unpick: () => { if (map) show(null); }, under, spotFor, pinMap, menu: views, zoomBy: by => { map._move(map.getCenter(), map.getZoom() + by); step(); }, refresh, show: shown, doorsOf, stairsOf };
})();
