const $ = id => document.getElementById(id);
const RANKS = ['High', 'Medium', 'Low'];
// Floors are always listed as the house stands: the attic on top, the basement at the bottom, then Outside. The sheet's order only says which one opens first.
const storey = f => /outside/i.test(f) ? -9 : /basement|cellar/i.test(f) ? -1 : /attic|loft/i.test(f) ? 9 : Math.max(0, ['first', 'second', 'third', 'fourth'].findIndex(w => f.toLowerCase().startsWith(w)) + 1);
const topDown = floors => [...floors].sort((a, b) => storey(b) - storey(a));
// Every type of report: what the log calls it, how urgent it starts, and the photos it asks for. To add one, add a line.
// The round button asks for the group only. The plain one is what a group means until they tap a kind, so nobody has to.
// Finished work is no report: marking the job done takes the pin off the map and writes the log line.
// "needs" is what the server must know for it, "hint" is what the empty note asks.
// "secret" is kept apart: only the people the server names for it can see it, and it can't turn into another kind.
const GROUPS = ['Problem', 'Record'];
const REPORTS = {
  animal: { group: 'Problem', name: 'Animal', kind: 'Problem', rank: 'High', steps: ['The animal', 'Close up'] },
  broken: { group: 'Problem', name: 'Broken', kind: 'Problem', steps: ['The whole thing', 'Close up'] },
  electrical: { group: 'Problem', name: 'Electrical', kind: 'Problem', rank: 'High', steps: ['Where it is', 'Close up'] },
  fence: { group: 'Problem', name: 'Fence or gate', kind: 'Problem', steps: ['The whole stretch', 'Close up'] },
  landscaping: { group: 'Problem', name: 'Landscaping', kind: 'Problem', rank: 'Low', steps: ['The whole bed or lawn', 'Close up'] },
  road: { group: 'Problem', name: 'Road or gravel', kind: 'Problem', steps: ['The stretch of road', 'Close up'] },
  low: { group: 'Problem', name: 'Low supplies', was: 'Running low', kind: 'Problem', rank: 'Low', steps: ['What is left'] },
  tree: { group: 'Problem', name: 'Tree or branch', kind: 'Problem', steps: ['The whole tree', 'What it blocks'] },
  water: { group: 'Problem', name: 'Water or leak', kind: 'Problem', rank: 'High', steps: ['Where the water is', 'Where it comes in', 'The same spot outside'] },
  blank: { group: 'Problem', name: 'Other', plain: true, kind: 'Problem', steps: [] },
  // "type" is the group it has on the map, "indoors" that it belongs to a building, "also" the other words people look for it with.
  extinguisher: { group: 'Record', type: 'Safety', name: 'Fire extinguisher', kind: 'Extinguisher', needs: 'extinguisher', indoors: true, also: 'FE', steps: ['Place in room', 'Close up of tank', 'Close up of label'] },
  firstaid: { group: 'Record', type: 'Safety', name: 'First aid kit', kind: 'First aid kit', needs: 'safety', indoors: true, also: 'bandages medical', steps: ['Place in room', 'Close up'] },
  aed: { group: 'Record', type: 'Safety', name: 'AED', kind: 'Defibrillator', needs: 'safety', indoors: true, also: 'defibrillator heart', hint: 'Dates on the pads and the battery, if you see them', steps: ['Place in room', 'Close up', 'Label with the dates'] },
  smoke: { group: 'Record', type: 'Safety', name: 'Smoke detector', kind: 'Smoke detector', needs: 'kinds', indoors: true, also: 'fire alarm carbon monoxide CO', hint: 'Its date, if you see one', steps: ['Where it is', 'Close up'] },
  shutoff: { group: 'Record', type: 'Water', name: 'Water shutoff', kind: 'Water shutoff', needs: 'shutoff', also: 'valve shut off', hint: 'What does it turn off?', steps: ['Where it is', 'Close up of the valve'] },
  hydrant: { group: 'Record', type: 'Water', name: 'Yard hydrant', kind: 'Yard hydrant', needs: 'kinds', also: 'frost free pump faucet', hint: 'Does it work?', steps: ['Where it is', 'Close up'] },
  spigot: { group: 'Record', type: 'Water', name: 'Spigot', kind: 'Spigot', needs: 'kinds', also: 'faucet hose bib tap', hint: 'Does it work?', steps: ['Where it is', 'Close up'] },
  waterer: { group: 'Record', type: 'Water', name: 'Waterer', kind: 'Waterer', needs: 'kinds', also: 'trough tank horse', hint: 'Who drinks from it?', steps: ['Where it is', 'Close up'] },
  well: { group: 'Record', type: 'Water', name: 'Well', kind: 'Well', needs: 'kinds', also: 'pump', hint: 'What does it supply?', steps: ['Where it is', 'Close up'] },
  heater: { group: 'Record', type: 'Water', name: 'Water heater', kind: 'Water heater', needs: 'kinds', indoors: true, also: 'hot tankless boiler', hint: 'Gas or electric?', steps: ['Where it is', 'Label with the numbers'] },
  minisplit: { group: 'Record', type: 'HVAC', name: 'Mini split', kind: 'Mini split', needs: 'kinds', indoors: true, also: 'heating cooling AC air conditioner heat pump', hint: 'What does it heat and cool?', steps: ['Where it is', 'Label with the numbers'] },
  thermostat: { group: 'Record', type: 'HVAC', name: 'Thermostat', kind: 'Thermostat', needs: 'kinds', indoors: true, also: 'heating cooling temperature', hint: 'What does it control?', steps: ['Where it is', 'Close up'] },
  unit: { group: 'Record', type: 'HVAC', name: 'Outdoor unit', kind: 'Outdoor unit', needs: 'kinds', indoors: true, also: 'heating cooling AC air conditioner condenser heat pump', hint: 'What does it heat and cool?', steps: ['Where it is', 'Label with the numbers'] },
  gate: { group: 'Record', type: 'Fences', name: 'Gate', kind: 'Gate', needs: 'kinds', also: 'door', hint: 'Where does it lead?', steps: ['The whole gate', 'Hinges and latch'] },
  energizer: { group: 'Record', type: 'Fences', name: 'Fence energizer', kind: 'Fence energizer', needs: 'kinds', also: 'charger electric shocker', hint: 'Which fence does it power?', steps: ['Where it is', 'Close up'] },
  outlet: { group: 'Record', type: 'Electrical', name: 'Outlet or switch', kind: 'Outlet', needs: 'breakers', secret: true, indoors: true, also: 'plug receptacle light', hint: 'Which breaker is it on?', steps: ['The wall it is on', 'Close up'] },
  breaker: { group: 'Record', type: 'Electrical', name: 'Breaker panel', kind: 'Breaker panel', needs: 'breakers', secret: true, indoors: true, also: 'fuse box', hint: 'Which panel is it?', steps: ['The whole panel', 'Close up of the labels'] },
  generator: { group: 'Record', type: 'Electrical', name: 'Generator', kind: 'Generator', needs: 'kinds', secret: true, indoors: true, also: 'backup power outage', hint: 'What does it power?', steps: ['Where it is', 'Label with the numbers'] },
  item: { group: 'Record', name: 'Equipment or tool', kind: 'Item', needs: 'stock', indoors: true, also: 'inventory item thing', hint: 'What is it?', steps: ['The whole thing', 'Label with the numbers'] },
  note: { group: 'Record', name: 'Note', plain: true, kind: 'Photo', also: 'photo picture other', steps: [] },
};
const RECORDED = Object.entries(REPORTS).filter(([, r]) => r.group === 'Record' && !r.plain);
const kindName = k => k === 'Defibrillator' ? 'AED' : k;   // what the app calls a kind; the sheets keep their own word
/** The words that a report starts with, by its kind now or by what the app called that before. */
const leadOf = (r, t) => [r.name, r.was].find(n => n && (t === n || t.startsWith(n + ': '))) || '';
const REPORT_OF = { Problem: 'blank', ...Object.fromEntries(RECORDED.map(([k, r]) => [r.kind, k])) };
const PINNED = ['Problem', ...RECORDED.map(([, r]) => r.kind).filter(k => k !== 'Item' && k !== 'Extinguisher')];   // these get a pin by themselves
const LEAD = new RegExp(`^(${RECORDED.map(([, r]) => r.kind).join('|')}): `);   // how the log says what kind it is, on a line of the sort "Photo"
const usable = group => Object.keys(REPORTS).filter(k => REPORTS[k].group === group && (!REPORTS[k].needs || can.includes(REPORTS[k].needs)) && (!REPORTS[k].secret || can.includes('breakers')));
const NEAR = 6;            // place buttons shown; the rest are in the list
const MAX_SIDE = 2560;     // pixels on the photo's long side: labels stay readable, and it sends on weak signal
const GOOD_FIX = 100;      // metres; a rougher location than this is not written down
const SHIFT = { lat: -2.7 / 111030, lng: .8 / 86264 };   // 2.7 m south, .8 m east: how our map lies against a phone's location (measured with the laser survey, Dec 2026)
const ON_FARM = 1500;      // metres from the nearest place; farther away, such as at home, the location says nothing

let places = [], can = [], draft = null, spot = null, watching = null, lastSaved = null, lastEdited = false, busy = false, note = '';

// ---------- small helpers ----------
const two = n => String(n).padStart(2, '0');
const day = d => `${d.getFullYear()}-${two(d.getMonth() + 1)}-${two(d.getDate())}`;
const clock = d => `${two(d.getHours())}:${two(d.getMinutes())}:${two(d.getSeconds())}`;
const hour = t => new Date(t).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
const hex = bytes => [...crypto.getRandomValues(new Uint8Array(bytes))].map(b => b.toString(16).padStart(2, '0')).join('');
const el = (tag, props = {}, ...kids) => { const e = Object.assign(document.createElement(tag), props); e.append(...kids); return e; };
const placeName = id => (places.find(p => p.id === id) || { name: id }).name;
const metres = (a, b) => {
  const r = Math.PI / 180, x = (b.lng - a.lng) * r * Math.cos((a.lat + b.lat) / 2 * r), y = (b.lat - a.lat) * r;
  return Math.hypot(x, y) * 6371000;
};

// ---------- two looks, Basic and Fancy ----------
// Both dress the same page: a class on <html>, and fancy.css. The class is set in the head already, so nothing flashes.
const fancy = () => document.documentElement.classList.contains('fancy');
const INK = { false: ['#ffffff', '#121816'], true: ['#eceeec', '#1c1e1f'] };   // the phone's own bar above the page
function dressed() {
  document.querySelectorAll('meta[name=theme-color]').forEach((m, i) => { m.content = INK[fancy()][i]; });
  for (const b of $('lookBy').querySelectorAll('button')) b.ariaPressed = String((b.textContent === 'Fancy') === fancy());
  tabs();
}
/** The lowest row of the Fancy menu. It never moves: what it opens comes above it. */
function tabs() {
  for (const b of $('tabs').children) { const to = $(b.dataset.for); b.hidden = to.hidden; if (to.tagName === 'DETAILS') b.ariaPressed = String(to.open); }
}
function turnTo(id) {
  for (const x of ['mapFold', 'setFold']) $(x).open = x === id;
  tabs();
}
for (const b of $('tabs').children) b.onclick = () => $(b.dataset.for).tagName === 'DETAILS' ? turnTo(b.dataset.for) : $(b.dataset.for).click();
$('lookBy').append(...['Basic', 'Fancy'].map(t => el('button', { type: 'button', textContent: t, onclick: () => {
  if ((t === 'Fancy') === fancy()) return;
  try { localStorage.look = t.toLowerCase(); } catch {}
  document.documentElement.classList.toggle('fancy', t === 'Fancy');
  turnTo('setFold');                                       // still open at the switch, so one tap goes back
  dressed();
  dispatchEvent(new Event('resize'));                      // the round button has its own spot in each look
  show();
} })));

// ---------- the slim bar at the top, for what takes longer than a moment ----------
// The page itself shows it from the first instant, so a slow opening never looks stuck. It waits a third of a second, so quick things show nothing.
let waits = 1;                           // the opening
const bar = () => { $('bar').className = waits ? 'on' : ''; $('bar').firstChild.style.width = ''; };
/** Shows the bar until this is done. Gives back the same promise. */
function waiting(promise) {
  waits++;
  if (waits === 1) bar();
  const over = () => { waits = Math.max(0, waits - 1); if (!waits) bar(); };
  promise.then(over, over);
  return promise;
}
/** For work in steps, how far it is. */
const progress = part => { if (waits) { $('bar').className = 'on part'; $('bar').firstChild.style.width = Math.round(part * 100) + '%'; } };

// ---------- location ----------
let denied = false;
function findSpot() {
  if (watching !== null || !navigator.geolocation) return;
  watching = navigator.geolocation.watchPosition(p => {
    // The only place where a location comes in. From here on everything is in the map's own positions: the dot, the nearest place, what gets saved.
    spot = { lat: p.coords.latitude + SHIFT.lat, lng: p.coords.longitude + SHIFT.lng, acc: p.coords.accuracy, at: Date.now() };
    denied = false;
    FarmMap.findable();
    // It fills in the place once. After that, and while they are choosing one, nothing here moves by itself.
    if (draft && !draft.place && !$('draft').hidden && !$('whereFold').contains(document.activeElement)) { fillPlace(); if (draft.place) showPlaces(); }
  }, err => { if (err.code === 1) { denied = true; stopSpot(); } }, { enableHighAccuracy: true, maximumAge: 15000 });
}
/** Waits until the phone knows where it is. Says why when it can't. */
function locate() {
  if (freshSpot()) return Promise.resolve('');
  if (!navigator.geolocation) return Promise.resolve('This device has no location.');
  stopSpot();                                              // asked again, so the phone looks again
  findSpot();
  return new Promise(done => {
    const began = Date.now(), wait = setInterval(() => {
      if (freshSpot()) { clearInterval(wait); done(''); }
      else if (recent()) { clearInterval(wait); done('You are not on the farm now.'); }
      else if (denied) { clearInterval(wait); done('Location is off for Field Notes. Turn it on in the phone\u2019s settings.'); }
      else if (Date.now() - began > 15000) { clearInterval(wait); done(''); }
    }, 100);
  });
}
function stopSpot() {
  if (watching !== null) navigator.geolocation.clearWatch(watching);
  watching = null;
}
const recent = () => spot && Date.now() - spot.at < 120000;
/** Where the phone is, when that is recent and on the farm. */
const freshSpot = () => recent() && places.some(q => q.lat !== null && metres(spot, q) < ON_FARM) ? spot : null;

// ---------- taking a photo ----------
/** Draws a picture no larger than this on its long side. */
function copyOf(img, side, quality, as = 'image/jpeg') {
  const k = Math.min(1, side / Math.max(img.width, img.height)), c = el('canvas', { width: Math.round(img.width * k), height: Math.round(img.height * k) });
  c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
  return new Promise(ok => c.toBlob(ok, as, quality));
}
/** The photo as it is sent, and a small copy that shows at once later. */
async function shrink(file) {
  try {
    const img = await createImageBitmap(file, { imageOrientation: 'from-image' });
    const blob = await copyOf(img, MAX_SIDE, .85), small = await copyOf(img, 1200, .8).catch(() => null);
    img.close();
    if (blob) return { blob, small };
  } catch {}
  if (file.type === 'image/jpeg') return { blob: file };
  throw new Error('That file is not a photo this page can read.');
}

// "auto" lists what was filled in for them: it shows in green until they change it. "step" is the photo it asks for now,
// past the last one it takes any photo, and null is the form.
const fresh = (more = {}) => {
  const now = new Date(), { kind, rank = 'Medium' } = REPORTS[more.report || 'blank'];
  return { id: hex(4), at: now.getTime(), date: day(now), report: 'blank', place: null, also: [], rooms: [], items: [], kind, rank, note: '', photos: [], step: null, seen: 0,
    auto: ['kind', 'rank', ...(more.place ? ['place'] : []), ...(more.rooms?.length ? ['room'] : [])], ...more };
};
const start = more => { reopened = ''; broad = null; $('findKind').value = ''; typing = false; $('other').value = $('findItem').value = ''; return fresh(more); };
const steps = () => draft.edit ? [] : REPORTS[draft.report].steps;   // a saved report asks for nothing more
/** Another type for the report that is open: it fills in what it knows, but never over their own pick. */
function retype(report) {
  Object.assign(draft, { report, kind: REPORTS[report].kind });
  if (draft.auto.includes('rank')) draft.rank = REPORTS[report].rank || 'Medium';
  for (const p of draft.photos) delete p.step;
  draft.seen = 0;
  mine('kind');
  keepDraft();
  showKinds(); showShots(); showPlaces(); showItems();
  if (note.startsWith('Add a')) say('');
}
/** The round button, wherever it is, opens two words next to itself. One of them opens the report. */
let asked = 0;
function ask(by, at) {
  asked = Date.now();
  const box = $('start'), was = !box.hidden;
  box.hidden = true;
  if (was || draft || busy) return;
  box.replaceChildren(...GROUPS.map(g => button(g, () => { box.hidden = true; const where = at(); FarmMap.unpick(); newReport(plainOf(g), where); })));
  box.hidden = false;
  const b = by.getBoundingClientRect(), w = box.offsetWidth, h = box.offsetHeight, fit = (v, most) => Math.max(8, Math.min(most - 8, v));
  box.style.left = fit(b.left + b.width / 2 > innerWidth / 2 ? b.right - w : b.left, innerWidth - w) + 'px';
  box.style.top = fit(b.top - h - 8 < 8 ? b.bottom + 8 : b.top - h - 8, innerHeight - h) + 'px';
}
addEventListener('pointerdown', e => { if (!$('start').hidden && !e.target.closest('#start, #take, .make, .main')) $('start').hidden = true; }, true);
/** The Esc key closes what lies on top: the list of the round button, the menu, a pin, a card, and then a building. While somebody types it only leaves the box. */
addEventListener('keydown', e => {
  if (e.key !== 'Escape' || e.defaultPrevented || picking) return;
  const typing = document.activeElement?.matches('input, textarea, select') && document.activeElement;
  if (typing) return typing.blur();
  if (!$('start').hidden) $('start').hidden = true;
  else if (!$('views').hidden) FarmMap.menu(false);
  else if ($('pin').childElementCount) FarmMap.unpick();
  else if (document.body.classList.contains('carded')) closeCard();
  else if ($('back').offsetWidth && $('back').textContent === 'Whole farm') $('back').click();
});
/** Opens a report: boxes for the photos, one for words, and the rest folded below. The camera waits for a tap. */
async function newReport(report, at = {}) {
  $('start').hidden = true;
  if (draft || busy) return;
  draft = start({ report, ...at });
  note = '';
  history.pushState({ ...view, entry: true }, '');         // so the phone's back button leaves the report, not the app
  findSpot();
  fillPlace();
  await show();
  scrollTo(0, 0);
}
/** Takes that step back out again, once the report is saved or thrown away. */
function leave() {
  if (!history.state?.entry) return;
  left = true;
  history.back();
}
async function addPhoto(file) {
  const now = new Date();
  const photo = { blob: file, taken: `${day(now)} ${clock(now)}` };     // shown and kept as it is; made smaller meanwhile
  draft ||= start();
  if (snapping() && draft.step < steps().length) {
    photo.step = draft.step;
    draft.photos = [...draft.photos.filter(p => p.step !== photo.step), photo].sort((a, b) => (a.step ?? 99) - (b.step ?? 99));   // extra photos come last
    nextStep();
  } else draft.photos.push(photo);
  const mine = draft, kept = keepDraft();   // on the phone before anything else can go wrong
  note = '';
  findSpot();
  await show();
  await kept;
  shrinking = shrinking.then(async () => {
    try { Object.assign(photo, await shrink(file)); if (draft === mine) await keepDraft(); }
    catch (err) {
      mine.photos = mine.photos.filter(p => p !== photo);
      if (draft !== mine) return;
      if (photo.step !== undefined) mine.step = photo.step;
      await keepDraft();
      await show();
      say(err.message);
    }
  });
}
let shrinking = Promise.resolve();       // Save waits for this
const shoot = step => { draft.step = step; show(); scrollTo(0, 0); };
$('camera').onchange = async () => {
  const file = $('camera').files[0];
  $('camera').value = '';
  if (file) await addPhoto(file).catch(err => say(err.message));
};
// Photos somebody texted or emailed: picked from the phone, several at once.
$('gallery').onclick = () => $('album').click();
$('album').onchange = async () => {
  const files = [...$('album').files];
  $('album').value = '';
  if (!files.length || !draft) return;
  for (const file of files) await addPhoto(file).catch(err => say(err.message));
  if (snapping() && draft.step >= steps().length) await toForm();
};
/** From the camera to the form. */
async function toForm() {
  draft.step = null;
  fillPlace();
  await keepDraft();
  await show();
  scrollTo(0, 0);
}
/** Something shared to this app from Messages or Mail opens as a report. It waits while another one is open. */
async function takeShared() {
  const got = !draft && await Store.get('shared');
  if (!got) return;
  await Store.del('shared');
  draft = start({ note: got.text.slice(0, 5000) });
  await keepDraft();
  for (const file of got.files) await addPhoto(file).catch(err => say(err.message));
  findSpot();
  await show();
}

// ---------- the camera inside the page: the photos a ready-made report asks for, then as many as they like ----------
let film = null, filming = null;       // the camera while it is on; the promise while it starts
const snapping = () => !!draft && draft.step !== null;

function nextStep() {                  // after a retake, go straight back to the form
  draft.seen = Math.max(draft.seen, draft.step + 1);
  draft.step = draft.seen < steps().length ? draft.seen : null;
  if (draft.step === null) fillPlace();
  scrollTo(0, 0);
}
function fillPlace() {
  if (draft.place || !(draft.place = guessPlace())) return;
  draft.auto.push('place');
}
/** The paddock or field we stand in, else the building we are in, or null when two are about equally close. Going round one building, it stays with that one. */
function guessPlace() {
  const here = freshSpot();
  if (!here || here.acc > GOOD_FIX) return null;
  const field = here.acc <= 25 && !REPORTS[draft.report].indoors && FarmMap.under(here);
  if (field) return field;
  const near = places.filter(p => p.type === 'Building' && p.lat !== null).map(p => ({ id: p.id, m: metres(here, p) })).sort((a, b) => a.m - b.m);
  const last = JSON.parse(localStorage.getItem('lastUnit') || 'null');
  const same = last && Date.now() - last.at < 3600000 && near.find(n => n.id === last.place);
  if (same && same.m < 80 && same.m - near[0].m < 25) return same.id;
  return near[0]?.m < 80 && !(near[1]?.m - near[0].m < 20) ? near[0].id : null;
}
function openCamera() {
  if (film || !navigator.mediaDevices?.getUserMedia) return Promise.resolve();
  return filming ||= navigator.mediaDevices.getUserMedia({ audio: false, video: { facingMode: { ideal: 'environment' }, width: { ideal: 3840 }, height: { ideal: 2160 } } })
    .then(async s => {
      if (!snapping() || document.hidden) return s.getTracks().forEach(t => t.stop());
      film = s;
      s.getVideoTracks()[0].onended = () => { closeCamera(); };
      $('film').srcObject = s;
      await $('film').play().catch(() => {});
    }).catch(() => {})                 // not allowed or busy: the button opens the phone's own camera
    .finally(() => { filming = null; $('film').hidden = !film; });
}
function closeCamera() {
  film?.getTracks().forEach(t => t.stop());
  film = null;
  $('film').srcObject = null;
  $('film').hidden = true;
}
async function snap() {
  const track = film.getVideoTracks()[0], v = $('film');
  try {                                // a real photo is sharper than a picture from the film
    const shot = new ImageCapture(track).takePhoto();
    const blob = await Promise.race([shot, new Promise((_, no) => setTimeout(no, 5000))]);
    if (blob?.size) return blob;
  } catch {}
  const c = el('canvas', { width: v.videoWidth, height: v.videoHeight });
  c.getContext('2d').drawImage(v, 0, 0);
  return new Promise((ok, no) => c.toBlob(b => b ? ok(b) : no(new Error('The photo did not work. Try again.')), 'image/jpeg', .92));
}
$('snap').onclick = async () => {
  if (busy) return;
  await filming;
  if (!film) return $('camera').click();
  busy = true;
  $('snap').disabled = true;
  $('film').pause();                   // the picture stands still: it was taken
  try { await addPhoto(await snap()); } catch (err) { say(err.message); }
  finally { busy = false; $('snap').disabled = false; }
};
$('skip').onclick = async () => {        // past this photo, or on to the form
  if (busy) return;
  nextStep();
  await keepDraft();
  await show();
};
$('cancel').onclick = () => { if (!busy) { draft.step = null; show(); } };   // back to the form
async function showSnap() {
  const { name } = REPORTS[draft.report], all = steps(), extra = draft.step >= all.length, n = draft.photos.length;
  $('snapTitle').textContent = extra ? n ? 'More photos' : 'Take photos' : all[draft.step];
  $('cardName').textContent = extra ? $('cardName').textContent : `${name}, ${draft.step + 1}\u00a0of\u00a0${all.length}`;
  $('skip').textContent = extra ? 'Done' : 'Skip';
  $('skip').hidden = extra && !n || !!draft.photos.find(p => p.step !== undefined && p.step === draft.step);
  pictures($('taken'), draft.photos.filter(p => p.blob).slice(-4).map(p => el('img', { alt: '', src: URL.createObjectURL(p.blob) })));
  await openCamera();
  $('film').play().catch(() => {});
}
const keepDraft = () => Store.set('draft', draft);
function pictures(into, list) {
  into.querySelectorAll('img').forEach(i => URL.revokeObjectURL(i.src));
  into.replaceChildren(...list);
}

// ---------- filling it in ----------
// Places and rooms work the same: tap one and the others go away. Change brings them back, Add another keeps both.
let reopened = '', typing = false;       // the list that Change or Add another opened again; "Other" is open
const mine = what => { draft.auto = draft.auto.filter(x => x !== what); };   // changed by hand: no longer filled in for them
const button = (text, onclick, more = {}) => el('button', { type: 'button', textContent: text, onclick, ...more });

/** The line of a list keeps its spot on the screen, whatever opens, closes or grows around it. */
function hold(line, change) {
  const was = line.getBoundingClientRect().top;
  change();
  const y = scrollY + line.parentElement.getBoundingClientRect().top - was;   // the line itself can be stuck to the top
  let room = 0;
  roomBelow(0);
  for (let i = 0; i < 8; i++) {                            // a page too short to be scrolled this far gets room at its end
    const short = y + innerHeight - document.documentElement.scrollHeight;
    if (short <= 0) break;
    roomBelow(room += Math.ceil(short));
  }
  scrollTo(0, y);
  const off = line.getBoundingClientRect().top - was;      // an open one can have a little more air around it
  if (off && Math.abs(off) < 9) scrollBy(0, off);
}
const roomBelow = px => $('card').style.setProperty('--room', px + 'px');
/** Every line that unfolds, on every card. */
$('card').addEventListener('click', e => {
  const line = e.target.closest('summary');
  if (!line) return;
  e.preventDefault();
  const fold = line.parentElement;
  hold(line, () => { fold.open = !fold.open; });           // in a report the others shut by themselves
  if (fold.open) peek(line);
});
/** Opened at the very bottom, where nothing of it can be seen: a moment later it comes up just far enough. Not at once, so a second tap in the same spot shuts it again. */
function peek(line) {
  clearTimeout(peeking);
  const low = () => line.getBoundingClientRect().bottom, inner = line.parentElement.getBoundingClientRect().bottom - low();
  if (innerHeight - low() >= Math.min(40, inner)) return;
  peeking = setTimeout(() => {
    const more = low() + Math.min(inner, 170) - innerHeight;
    if (line.isConnected && line.parentElement.open && more > 0) scrollBy({ top: more, behavior: 'smooth' });
  }, 600);
}
let peeking = 0;

/** All of them, the picked ones first. A tap picks one and folds the list; Add another keeps both. On one that was filled in for them, the first tap says yes. */
function choices(name, all, picked, set) {
  const fold = $(name).closest('details'), adding = reopened === name, filled = draft.auto.includes(name === 'where' ? 'place' : 'room');
  const put = list => {
    mine(name === 'where' ? 'place' : 'room');
    reopened = ''; typing = false;
    set(list);
    keepDraft();
    hold($(name + 'Label'), () => {
      showPlaces();
      fold.open = !list.length;
      if (name === 'where' && list.length && !draft.rooms.length && !$('roomBox').hidden) $('roomBox').open = true;   // the next question, right under it
    });
    if (note === 'Pick a place.') say('');
  };
  $(name).replaceChildren(
    ...[...picked, ...all.filter(x => !picked.includes(x))].map(x => button(name === 'where' ? placeName(x) : x,
      () => put(filled && picked.includes(x) ? picked : picked.includes(x) ? picked.filter(y => y !== x) : adding ? [...picked, x] : [x]), { ariaPressed: String(picked.includes(x)) })),
    ...(picked.length && !adding ? [button('Add another', () => { reopened = name; showPlaces(); }, { className: 'quiet' })] : []));
  $(name + 'Now').textContent = picked.map(x => name === 'where' ? placeName(x) : x).join(', ') || (name === 'where' ? 'Pick a place' : 'Pick a room');
  $(name + 'Now').classList.toggle('auto', picked.length > 0 && draft.auto.includes('place') && (name === 'where' || draft.auto.includes('room')));
  return { open: true, put };
}

let left = false;                        // the step back in the phone's history is taken
/** The small map: the pin sits where it will be saved. Moving it fills in the place and the room too. */
async function showSpot() {
  const open = draft, box = $('spotBox');
  if (!can.includes('spot') || draft.kind === 'Item') { box.hidden = true; return; }   // an item is carried around: a room, no pin
  box.hidden = false;
  const about = { id: draft.id, place: draft.place, room: draft.rooms[0] || '', byHand: !draft.auto.includes('place') && !draft.pinned };
  const there = await FarmMap.pinMap(about, () => draft?.place && pinSpot(draft.rooms[0]), async got => {
    if (!draft) return;
    mine('place'); mine('room');
    if (got.place && got.place !== draft.place) Object.assign(draft, { place: got.place, also: [], rooms: [], pinned: true });   // the pin picked it, so the pin may change it again
    if (!draft.rooms.includes(got.room)) draft.rooms = got.room ? [got.room] : [];
    draft.tap = got.at;
    reopened = ''; typing = false;
    if (note === 'Pick a place.') say('');
    hold($('whereLabel'), showPlaces);
    await keepDraft();
  });
  if (draft === open) box.hidden = !there;
}
/** Where the pin of this report is: where they put it, or else in its room, by the phone, or on the place itself. */
const pinSpot = room => { const here = !draft.edit && freshSpot(); return draft.tap || FarmMap.spotFor(draft.place, room, here && here.acc <= GOOD_FIX ? here : null); };
const pickedPlaces = () => draft.place ? [draft.place, ...(draft.also || [])] : [];
function showPlaces() {
  const here = freshSpot();
  const used = JSON.parse(localStorage.getItem('used') || '[]');
  const order = here
    ? places.filter(p => p.lat !== null && p.type !== 'Area').map(p => [metres(here, p), p]).sort((a, b) => a[0] - b[0]).map(x => x[1])
    : [...used.map(id => places.find(p => p.id === id)).filter(Boolean), ...places.filter(p => !used.includes(p.id))];
  const unit = draft.kind === 'Extinguisher', top = order.filter(p => !unit || !here || p.type === 'Building').slice(0, unit ? 4 : NEAR).map(p => p.id);
  const where = choices('where', top, pickedPlaces(), ([first = null, ...rest]) => {
    if (first !== draft.place) { draft.rooms = []; draft.tap = null; draft.pinned = false; }
    draft.place = first;
    draft.also = rest;
  });
  $('allPlaces').hidden = !where.open;
  showSpot();
  const rest = [...places].sort((a, b) => a.name.localeCompare(b.name, undefined, { numeric: true })).filter(p => !pickedPlaces().includes(p.id)), key = JSON.stringify(rest.map(p => [p.id, p.name]));
  if ($('allPlaces').dataset.key !== key) {                // an open list closes when it is filled again
    $('allPlaces').dataset.key = key;
    $('allPlaces').replaceChildren(el('option', { value: '', textContent: 'All places' }), ...rest.map(p => el('option', { value: p.id, textContent: p.name })));
  }
  $('allPlaces').value = '';
  $('allPlaces').onchange = e => { if (e.target.value) where.put([...(reopened === 'where' ? pickedPlaces() : []), e.target.value]); };

  const all = Places.roomsOf(draft.place).sort((a, b) => a.localeCompare(b));
  $('roomBox').hidden = !all.length;
  const rooms = choices('room', all, draft.rooms, list => { if (list[0] !== draft.rooms[0]) draft.tap = null; draft.rooms = list; });
  if (rooms.open) $('room').append(button('Other', () => { typing = true; showPlaces(); $('other').focus(); }, { hidden: typing }));
  $('otherBox').hidden = !rooms.open || !typing;
  $('useOther').onclick = () => {
    const text = $('other').value.trim();
    if (!text) return $('other').focus();
    $('other').value = '';
    rooms.put([...new Set([...draft.rooms, text])]);
  };
}
$('other').onkeydown = e => { if (e.key === 'Enter') { e.preventDefault(); $('useOther').click(); } };

// ---------- the items a report is about ----------
/** Only a problem or a note: a gate or a new item is about itself. */
const hasItems = () => can.includes('links') && (draft.kind === 'Problem' || !!REPORTS[draft.report].plain) && (Places.items().length > 0 || draft.items.length > 0);
const pickedItems = () => hasItems() ? draft.items : [];
/** Typing finds them, a tap picks one, and another tap takes it out. The box stays where it is, so the next one can be typed right away. */
function showItems() {
  $('itemBox').hidden = !hasItems();
  if (!hasItems()) return;
  const text = $('findItem').value.trim(), picked = draft.items, found = text ? Items.search(Places.items().filter(i => i.id && !picked.includes(i.id)), text) : null;
  const put = list => {
    draft.items = list;
    draft.itemsPicked = true;
    $('findItem').value = '';
    const first = Places.items().find(i => i.id === list[0]), p = !draft.place && first && Places.placeOf(first);   // nobody said where yet: where the item is
    if (p) { Object.assign(draft, { place: p.id, rooms: Places.roomsOf(p.id).includes(first.sub) ? [first.sub] : [] }); showPlaces(); }
    keepDraft();
    showItems();
  };
  $('itemNow').textContent = picked.map(Places.itemName).join(', ') || 'none';
  $('itemPicks').className = text ? 'found' : 'choices';
  $('itemPicks').replaceChildren(...(!text ? picked.map(id => button(Places.itemName(id), () => put(picked.filter(x => x !== id)), { ariaPressed: 'true' }))
    : found.items.length ? found.items.slice(0, 6).map(i => { const b = button('', () => put([...picked, i.id])); b.append(el('span', {}, Items.short(i), el('small', { textContent: Items.where(i) }))); return b; })
    : [el('p', { textContent: 'Nothing found.' })]));
}
$('findItem').oninput = () => showItems();
$('findItem').onkeydown = e => { if (e.key !== 'Enter') return; e.preventDefault(); const all = $('itemPicks').querySelectorAll('button'); if (e.target.value.trim() && all.length === 1) all[0].click(); else e.target.blur(); };

/** The words of a report without the items and places that stand behind them ("Jack bent. Items: Trailer, Truck. Also: Hay Barn"). A room or a place nobody can tap stays. */
function bareOf(text, items, places) {
  let t = String(text || ''), rest = [];
  const m = places.length && / ?Also: ([^:]*)$/.exec(t);
  if (m) { rest = m[1].split(', ').filter(n => !places.includes(n)); t = t.slice(0, m.index); }
  if (items) { const all = [...t.matchAll(/(^|\s)Items?: /g)]; if (all.length) t = t.slice(0, all.at(-1).index); }
  if (!rest.length && t.length < String(text || '').length) t = t.trim().replace(/([^.])\.$/, '$1');   // the dot came with them
  return [t.trim(), rest.length ? 'Also: ' + rest.join(', ') : ''].filter(Boolean).join(' ');
}
/** One entry has one place and one listed room. Anything more, or typed by hand, is written in its note. */
function written() {
  const known = Places.roomsOf(draft.place), typed = $('other').value.trim();
  const rooms = typed && !$('otherBox').hidden ? [...draft.rooms, typed] : draft.rooms;
  const [first = '', ...more] = [...rooms].sort((a, b) => known.includes(b) - known.includes(a));
  const room = known.includes(first) ? first : '', also = [...more, ...(draft.also || []).map(placeName)], items = pickedItems().map(Places.itemName);
  const { name, kind, plain } = REPORTS[draft.report], type = kind === 'Problem' && !plain ? name : '';   // the job says what type it is
  const text = [type, first && !room ? first : '', draft.note.trim().replace(/:$/, draft.given ? '' : ':')].filter(Boolean).join(': ');
  return { room, note: [text.replace(/([^.!?:])$/, also.length || items.length ? '$1.' : '$1'), items.length ? `Item${items.length > 1 ? 's' : ''}: ${items.join(', ')}${also.length ? '.' : ''}` : '', also.length ? 'Also: ' + also.join(', ') : ''].filter(Boolean).join(' ') };
}
/** The words of a saved report as they were typed, without the type, room and other places that went in front of and behind them. */
function typed(e) {
  if (e.said !== undefined) return e.said;
  const { name, kind, plain } = REPORTS[draft.report];
  let text = bareOf(e.note, draft.items.length, [...draft.also.map(placeName), ...draft.rooms.slice(1)]);
  for (const lead of [kind === 'Problem' && !plain ? name : '', ...draft.rooms.filter(r => r !== e.room)]) if (lead && (text === lead || text.startsWith(lead + ': '))) text = text.slice(lead.length + 2);
  return text;
}
/** Opens a saved report again. Only what they change is sent, and the sheet keeps what it was. */
async function edit(e) {
  if (draft || busy) return;
  const report = REPORTS[e.report] ? e.report : REPORT_OF[e.kind] || 'note';
  draft = start({ report, edit: e.id, date: e.date, place: e.place, also: e.also || [], items: e.items || [], rooms: e.rooms?.length ? e.rooms : e.room ? [e.room] : [], tap: e.tap || null, photos: e.photos.map(p => ({ ...p, had: true })) });
  Object.assign(draft, { rank: e.rank || draft.rank, auto: [], note: typed(e) });
  draft.was = state();
  history.pushState({ ...view, entry: true }, '');
  note = '';
  await keepDraft();
  await show();
  scrollTo(0, 0);
}
/** What can be changed in a report, as it is now. */
const state = () => { const { room, note } = written(), { place, rank, tap, kind } = draft; return { place, room, note, links: [pickedItems(), draft.also || []], rank, tap: tap || null, kind: kind === 'Note' ? 'Photo' : kind }; };
function changed() {
  const a = draft.was, b = state(), same = k => JSON.stringify(a[k]) === JSON.stringify(b[k]), moved = !same('place') || !same('room');
  return [moved && 'where', !same('links') && 'links', !same('note') && 'note', !same('kind') && 'kind', b.kind === 'Problem' && !(same('rank') && same('kind')) && 'rank',
    (!same('tap') || ((moved || !same('kind')) && PINNED.includes(b.kind))) && 'pin'].filter(Boolean);
}
/** Whether closing this report would lose something. */
const worth = () => draft.edit ? changed().length > 0 || draft.photos.some(p => !p.had) : draft.photos.length > 0 || !['', (draft.given || '').trim()].includes(draft.note.trim()) || !!draft.itemsPicked || !!(draft.tap && !draft.given && REPORTS[draft.report].type);   // a gate that was put on the map counts, words or not
$('note').oninput = e => { draft.note = e.target.value; keepDraft(); if (note.startsWith('Add a')) say(''); };

const pickKind = k => { $('kindBox').open = false; $('findKind').value = ''; broad = null; retype(k); };
/** What can be recorded: a sign for each broad type, as on the map. A tap on one shows its kinds below, so nothing above moves. Typing goes past them. */
let broad = null;                                          // the type that is open: null is the one of this report, '' is none
function types(all) {
  const text = $('findKind').value.trim(), tile = (sign, words, tap, more) => { const b = button('', tap, { ariaLabel: words, ...more }), i = el('i', { innerHTML: sign.sign }); b.style = sign.tint; b.append(i, words); return b; };
  const one = k => tile(FarmMap.signOf(REPORTS[k].kind), REPORTS[k].name, () => pickKind(k), { ariaPressed: String(k === draft.report) });
  if (text && !$('findKind').hidden) {
    const { items } = Items.search(all, text, k => [[REPORTS[k].name, 4], [`${REPORTS[k].type || ''} ${REPORTS[k].also || ''}`, 2]], k => REPORTS[k].name);
    return [items.length ? el('div', { className: 'found' }, ...items.slice(0, 8).map(one)) : el('p', { textContent: 'Nothing found. Try another word, or tap Note.' }), ...(items.length ? [] : [el('div', { className: 'found' }, ...all.filter(k => REPORTS[k].plain).map(one))])];
  }
  const names = [...new Set(all.map(k => REPORTS[k].type).filter(Boolean))], open = broad ?? REPORTS[draft.report].type ?? '';
  return [el('div', { className: 'signs' }, ...names.map(t => tile(FarmMap.signOf(t), t, () => { broad = open === t ? '' : t; showKinds(); }, { ariaExpanded: String(open === t), ariaLabel: t })), ...all.filter(k => !REPORTS[k].type).map(k => { const b = one(k); if (open) b.ariaPressed = 'false'; return b; })),   // one outline at a time
    ...(names.includes(open) ? [el('div', { className: 'signs own', role: 'group', ariaLabel: open }, ...all.filter(k => REPORTS[k].type === open).map(one))] : [])];
}
$('findKind').oninput = () => showKinds();
$('findKind').onkeydown = e => { if (e.key !== 'Enter') return; const found = $('kind').querySelectorAll('.found button'); e.target.blur(); if (e.target.value.trim() && found.length === 1) found[0].click(); };

const plainOf = group => usable(group).find(k => REPORTS[k].plain);
/** What it is, in one line. Opened: the two groups, and the kinds of this one. A kind folds it again. */
function showKinds() {
  const { group, name, plain } = REPORTS[draft.report], unit = k => REPORTS[k].kind === 'Extinguisher', secret = !!REPORTS[draft.report].secret, all = usable(group).filter(k => !draft.edit || (!unit(k) && !!REPORTS[k].secret === secret));
  $('kindBox').hidden = !!draft.edit && unit(draft.report);   // an extinguisher has its own list, so it stays one
  $('kindNow').textContent = !plain ? name : all.length > 1 ? 'pick one' : name;
  $('groups').replaceChildren(...GROUPS.filter(g => !draft.edit || !secret || g === group).map(g => button(g, () => { if (g !== group) retype(plainOf(g)); }, { ariaPressed: String(g === group) })));
  $('findKind').hidden = group !== 'Record' || all.length < 9;
  $('kind').classList.toggle('typed', group === 'Record');
  $('kind').replaceChildren(...(all.length < 2 ? [] : group === 'Record' ? types(all) : all.map(k => button(REPORTS[k].name, () => pickKind(k), { ariaPressed: String(k === draft.report) }))));
  $('secret').hidden = !secret;
  $('note').placeholder = REPORTS[draft.report].hint || 'Write a note';
  $('rankBox').hidden = draft.kind !== 'Problem' || !can.includes('report');
  $('fixed').hidden = draft.kind !== 'Problem' || !can.includes('fixed') || !!draft.edit;
  $('rankNow').textContent = draft.rank;
  $('rankNow').classList.toggle('auto', draft.auto.includes('rank'));
  $('rank').replaceChildren(...RANKS.map(x => button(x, () => { draft.rank = x; mine('rank'); keepDraft(); hold($('rankLabel'), () => { $('rankBox').open = false; showKinds(); }); }, { ariaPressed: String(x === draft.rank) })));
}
function showShots() {
  const asked = steps();
  $('cardName').textContent = draft.edit ? 'Edit report' : REPORTS[draft.report].group;
  const taken = p => !p.blob ? Photos.tile([{ id: p.id || `${draft.edit}-${draft.photos.indexOf(p) + 1}` }], 0)   // it is saved: a tap shows it large
    : el('figure', {}, el('img', { src: URL.createObjectURL(p.blob), alt: asked[p.step] || 'Photo', onclick: e => Photos.show([{ blob: p.blob }], 0, e.target) }), p.had ? '' : p.step !== undefined ? button('Retake', () => shoot(p.step), { className: 'quiet' }) : button('Remove', async () => { draft.photos = draft.photos.filter(x => x !== p); await keepDraft(); showShots(); }, { className: 'quiet' }));
  const boxes = asked.length + draft.photos.filter(p => p.step === undefined).length, row = boxes % 3 === 0;   // a full row above: then a low one below it
  pictures($('shots'), [
    ...asked.map((t, i) => { const p = draft.photos.find(x => x.step === i); return p ? taken(p) : button(t, () => shoot(i), { className: 'box' }); }),   // a box for every photo it asks for
    ...draft.photos.filter(p => p.step === undefined).map(taken),
    button(!boxes ? 'Take a photo' : row ? 'More photos' : '+', () => shoot(asked.length), { id: 'more', className: !boxes ? 'box' : row ? 'row' : '', ariaLabel: !boxes ? 'Take a photo' : 'More photos' })]);
}

$('save').onclick = () => keep(false);
$('fixed').onclick = () => keep(true);                     // the job goes on the list already done, with no pin
async function keep(fixed) {
  if (busy) return;
  const tapped = $(fixed ? 'fixed' : 'save'), says = tapped.textContent;
  if (draft.edit && !worth()) return drop();
  if (!draft.place) { say('Pick a place.'); $('whereFold').open = true; $('whereLabel').scrollIntoView({ block: 'center' }); return; }
  draft.items = pickedItems();
  busy = true;
  tapped.textContent = 'Saving';
  try {
    await waiting(shrinking);
    if (!draft) return;
    if (draft.kind === 'Extinguisher' && !draft.photos.length) return say('Add a photo.');
    if (draft.kind === 'Item' && !draft.note.trim()) return say('Write what it is.');
    const enough = !draft.edit && can.includes('kinds') && REPORTS[draft.report].type && PINNED.includes(draft.kind) && can.includes('spot') && (draft.tap || pinSpot(written().room));   // a gate on the map needs no words
    if (!draft.photos.length && !enough && !(can.includes('report') && draft.note.trim() && worth())) return say(can.includes('report') ? 'Add a photo or a few words.' : 'Add a photo.');
    if (draft.kind === 'Photo' && !draft.photos.length) draft.kind = 'Note';
    const words = written(), here = !draft.edit && freshSpot(), ok = here && here.acc <= GOOD_FIX;
    // Something to fix, an outlet or a shutoff gets a pin even when nobody tapped the map: in its room, or where the phone is.
    const pin = fixed || draft.kind === 'Item' ? null : draft.tap || (PINNED.includes(draft.kind) && can.includes('spot') ? pinSpot(words.room) : null);
    const at = pin || (fixed && draft.tap) || (ok ? here : { lat: null, lng: null });
    const old = draft.edit && { id: draft.edit, fields: changed() };
    if (old) {
      const { place, also, rooms, items, report, kind, rank, note: said } = draft, more = draft.photos.filter(p => !p.had).map(p => ({ ...p, later: true }));
      await Store.change(old.id, was => ({ ...was, place, also, rooms, items, report, kind, rank, said, ...words, ...(old.fields.includes('pin') && { tap: pin, lat: at.lat, lng: at.lng }),
        photos: [...was.photos, ...more], state: 'waiting', edits: [...(was.edits || []), ...(old.fields.length ? [{ id: hex(4), fields: old.fields, at: Date.now() }] : [])] }));
    }
    const e = old ? { id: old.id, place: draft.place } : { ...draft, ...words, said: draft.note, fixed, tap: pin, lat: at.lat, lng: at.lng, state: 'waiting', secret: !!REPORTS[draft.report].secret };
    if (e.kind === 'Extinguisher') localStorage.setItem('lastUnit', JSON.stringify({ place: e.place, at: Date.now() }));
    if (!old) await Store.putEntry(e);
    await Store.del('draft');
    localStorage.setItem('used', JSON.stringify([e.place, ...JSON.parse(localStorage.getItem('used') || '[]').filter(x => x !== e.place)].slice(0, NEAR)));
    draft = null;
    note = '';
    lastSaved = e.id;
    lastEdited = !!old;
    stopSpot();
    leave();
    show();
    scrollTo(0, 0);
    send();
    takeShared();
  } catch { say('The phone could not keep this entry. It may be out of space. Nothing was lost: try Save again.'); }
  finally { busy = false; tapped.textContent = says; }
}
/** Throws the open entry away. Its photos stay on the phone for a while, so one tap brings them back. */
async function drop(then = leave) {
  if (draft && worth()) await Store.set('dropped', { draft: { ...draft, step: null }, at: Date.now() });
  draft = null;
  then();
  await Store.del('draft');
  stopSpot();
  note = '';
  await show();
  await takeShared();
}
$('discard').onclick = () => { if (!busy) drop(); };
/** X on an open report: straight to the map, and the report waits there until they finish it. */
async function putAside() {
  const mine = draft;
  if (!worth()) return drop(toMap);
  draft = null;
  stopSpot();
  note = '';
  toMap();
  await shrinking;                                         // until it is put away, the phone still has it as the open one
  await Store.set('aside', [...(await Store.get('aside') || []), { ...mine, step: null }]);
  if ((await Store.get('draft'))?.id === mine.id) await Store.del('draft');
  await refresh();
  await takeShared();
}
/** A report begun on a version before this one may be of a type that is gone. */
const known = d => REPORTS[d.report] ? d : { ...d, report: 'note', kind: 'Photo', step: null };
async function reopen(old, forget) {
  if (!old || draft) return;
  draft = known({ ...start(), ...old });
  history.pushState({ ...view, entry: true }, '');
  await keepDraft();
  await forget();
  findSpot();
  await show();
  scrollTo(0, 0);
}
$('undo').onclick = async () => reopen((await Store.get('dropped'))?.draft, () => Store.del('dropped'));
$('resume').onclick = async () => { const all = await Store.get('aside') || []; reopen(all.at(-1), () => Store.set('aside', all.slice(0, -1))); };

// ---------- sending ----------
const refresh = () => draft ? null : show();   // never redraw under somebody filling in an entry
async function send() {
  const before = await unfinished();
  const left = await Sender.run(refresh).catch(() => 1);
  if (before && !left) { FarmMap.refresh(); Places.refresh(true); Today.refresh(true); }
  await refresh();
  if (left) (await navigator.serviceWorker?.ready.catch(() => null))?.sync?.register('send').catch(() => {});
}
setInterval(async () => { if (!document.hidden && await unfinished()) send(); }, 20000);
addEventListener('online', send);

// ---------- moving around ----------
// home (the whole farm), map (closer in), list, recent, feedback, or one place (and maybe one of its rooms)
let view = history.state || { name: 'home' };
if (view.name === 'map' || view.name === 'ready') history.replaceState(view = { name: 'home' }, '');   // the map always opens on the whole farm
// Everything but the map is a card on top of it. "over" counts the cards, so X can take them all away in one step.
const NAMES = { today: 'Today', list: 'Places', recent: 'My reports', items: 'Inventory', feedback: 'Feedback', phones: 'Phones' };
function go(to) {
  Photos.forget();
  view = { ...to, over: ['home', 'map'].includes(to.name) ? 0 : (view.over || 0) + 1 };
  history.pushState(view, '');
  note = '';
  said = false;
  $('feedbackBox').open = to.name === 'feedback';
  roomBelow(0);
  show(true);
  scrollTo(0, 0);
  show();
}
addEventListener('popstate', e => {
  if (Photos.back()) return;                                // it only closed a picture
  if (left) { left = false; return; }
  if (draft) {
    if (snapping()) { draft.step = null; show(); }   // from the camera to the form
    else if (!draft.photos.length && !draft.note.trim()) return drop();    // nothing in it yet: back out
    history.pushState({ ...view, entry: true }, '');       // an unfinished report stays until it is saved or discarded
    return;
  }
  view = e.state || { name: 'home' };
  roomBelow(0);
  note = '';
  show(true);
  scrollTo(0, 0);
  show().then(arrive);
});
$('back').onclick = () => history.state ? history.back() : go({ name: 'home' });
/** Back to the map as it was left, however many cards lie on it. */
function toMap(then = null) {
  after = then;
  const n = (history.state?.over || 0) + (history.state?.entry ? 1 : 0);
  if (n) return history.go(-n);
  history.replaceState(view = { name: 'home' }, '');
  show().then(arrive);
}
let after = null;                        // what to do once the map is there
const arrive = () => { const f = after; after = null; f?.(); };
const closeCard = () => { if (!busy) draft ? putAside() : toMap(); };
$('close').onclick = closeCard;
document.querySelector('main').onclick = e => { if (e.target === e.currentTarget && document.body.classList.contains('carded')) closeCard(); };   // the map beside the card

// ---------- the button and the menu ----------
for (const [id, to] of [['goToday', 'today'], ['goList', 'list'], ['goRecent', 'recent'], ['goItems', 'items'], ['goFeedback', 'feedback'], ['goPhones', 'phones']]) $(id).onclick = () => { FarmMap.menu(false); go({ name: to }); };
{
  // The round button slides wherever it is out of the way. Its spot is kept as a part of the screen, so it fits when the phone is turned.
  const take = $('take'), EDGE = 8;
  let SIZE, at, from = null, slid = 0;
  const key = () => fancy() ? 'takeAtFancy' : 'takeAt', clamp = (v, most) => Math.max(EDGE, Math.min(most - SIZE - EDGE, v));
  const put = () => { SIZE = fancy() ? 54 : 48; at = JSON.parse(localStorage.getItem(key()) || 'null') || (fancy() ? [1 - 45 / innerWidth, 1 - 45 / innerHeight] : [.94, .8]); lay(); };
  const lay = () => { take.style.left = clamp(at[0] * innerWidth - SIZE / 2, innerWidth) + 'px'; take.style.top = clamp(at[1] * innerHeight - SIZE / 2, innerHeight) + 'px'; };
  put();
  addEventListener('resize', put);
  take.addEventListener('pointerdown', e => { from = { x: e.clientX, y: e.clientY, at, moves: false }; take.setPointerCapture(e.pointerId); });
  take.addEventListener('pointermove', e => {
    if (!from || !document.body.classList.contains('full')) return;
    const x = e.clientX - from.x, y = e.clientY - from.y;
    if (!from.moves && Math.hypot(x, y) < 10) return;
    from.moves = true;
    const box = [clamp(from.at[0] * innerWidth - SIZE / 2, innerWidth), clamp(from.at[1] * innerHeight - SIZE / 2, innerHeight)];
    at = [(clamp(box[0] + x, innerWidth) + SIZE / 2) / innerWidth, (clamp(box[1] + y, innerHeight) + SIZE / 2) / innerHeight];
    lay();
  });
  for (const kind of ['pointerup', 'pointercancel']) take.addEventListener(kind, () => {
    if (from?.moves) { slid = Date.now(); localStorage.setItem(key(), JSON.stringify(at)); }
    from = null;
  });
  take.onclick = () => { if (Date.now() - slid > 300) ask(take, FarmMap.looking); };
}

// ---------- staying up to date ----------
// A new version shows by itself: on opening or coming back, and else as soon as the front page has been left alone for a moment.
// Never under a finger, an open entry, or a photo on its way.
let newest = null, arrived = false, touched = 0, picking = false;
const resting = () => view.name === 'home' && Date.now() - touched > 3000 && $('views').hidden && !$('pin').childElementCount;
const renew = () => { if (arrived && !picking && !draft && !busy && !document.hidden && (!touched || resting())) { arrived = false; location.reload(); } };
for (const kind of ['pointerdown', 'pointermove', 'keydown']) addEventListener(kind, () => { touched = Date.now(); }, true);
setInterval(renew, 1000);
setInterval(() => { if (!document.hidden) newest?.update().catch(() => {}); }, 120000);
for (const id of ['camera', 'album']) {
  $(id).addEventListener('click', () => { picking = true; touched = Date.now(); });
  for (const kind of ['change', 'cancel']) $(id).addEventListener(kind, () => { picking = false; });
}
if (navigator.serviceWorker?.controller) navigator.serviceWorker.addEventListener('controllerchange', () => { arrived = true; renew(); });
setInterval(() => { if (!document.hidden) begin(); }, 300000);   // left open: the newest jobs every five minutes
// What somebody changes on another phone or computer shows here within seconds. It asks for one small number, and only when that has moved for the rest.
// Often while somebody is using the app, less when it only lies open, never when it is out of sight.
let hearing = 0, used = Date.now();
for (const kind of ['pointerdown', 'pointermove', 'keydown', 'wheel']) addEventListener(kind, () => { if (Date.now() - used > 180000) hear(0); used = Date.now(); }, { capture: true, passive: true });
function hear(wait) {
  clearTimeout(hearing);
  hearing = setTimeout(async () => {
    if (document.hidden) return;                             // coming back starts it again
    let next = Date.now() - used < 180000 ? 3000 : Date.now() - used < 3600000 ? 10000 : 60000;
    if (can.includes('news') && Server.heard) try {
      const { news } = await Server.call('news', {}, 20000);
      if (news !== Server.heard && !picking) { Server.heard = news; await Promise.all([Places.refresh(true), FarmMap.refresh(), Today.refresh(true)]); }
    } catch { next = 30000; }                                // no signal: not so often
    hear(next);
  }, wait);
}
hear(3000);

document.addEventListener('visibilitychange', () => {
  if (!document.hidden) {
    if (!picking) touched = 0;                           // coming back from the phone's own camera is not a fresh start
    newest?.update().catch(() => {});
    renew(); begin(); send(); used = Date.now(); hear(1500);
    if (snapping()) openCamera();
    return;
  }
  closeCamera();
  if (!draft && !document.body.classList.contains('full')) stopSpot();
});
navigator.serviceWorker?.addEventListener('message', refresh);
const unfinished = async () => (await Store.entries()).some(e => e.state === 'waiting') || (await Store.get('gone') || []).length || (await Store.get('said') || []).length || (await Store.get('updates') || []).some(u => !u.why);

// ---------- feedback, about whatever is on the screen ----------
const about = () => view.name === 'place' ? [view.room, placeName(view.place)].filter(Boolean).join(', ') : 'Field Notes';
$('words').value = localStorage.getItem('words') || '';    // half-written words survive a closed page
$('words').oninput = e => { localStorage.setItem('words', e.target.value); $('wordsSay').textContent = ''; };
$('sendWords').onclick = async () => {
  const text = $('words').value.trim();
  if (!text) return $('words').focus();
  await Store.set('said', [...(await Store.get('said') || []), { id: hex(4), date: day(new Date()), about: about(), text }]);
  $('words').value = '';
  localStorage.removeItem('words');
  $('feedbackBox').open = view.name === 'feedback';
  said = true;
  await saying();
  send();
};
let said = false;                        // something was sent since the page opened
async function saying() {
  const waits = (await Store.get('said') || []).length;
  $('wordsSay').textContent = $('feedbackBox').hidden ? '' : waits ? 'Feedback waiting to send. Kept on this phone.' : said ? 'Feedback sent.' : '';
}

// ---------- what the screen shows ----------
const say = t => { note = t; $('status').textContent = t; };

let shown = null;                        // the entry whose folds were set
let have = null;                         // what the phone's storage said last time, so a tap can show its page at once
// ---------- my reports ----------
// Everything this person reported, on whatever phone or computer: what this phone has, and what the log and the job list know.
const SORTS = { date: 'By date', rank: 'By urgency', place: 'By area', last: 'By latest change' };
const BOTH = { both: 'All kinds', problem: 'Problems', record: 'Records' };
const STATUSES = ['Not started', 'In progress', 'Waiting', 'Done'];
let opened = [], tracked = [], doing = null, drawnMine = '';   // the reports that are open, the ones with their history open, and an update being written
let sorting = SORTS[localStorage.getItem('sort')] ? localStorage.getItem('sort') : 'date', only = 'all', older = false, kinds = 'both';
const ONLY = { open: 'Open', done: 'Finished', all: 'All' };
const RECENT = 30;         // days of finished work shown before "Show older"
const local = t => { const d = new Date(t); return `${day(d)} ${two(d.getHours())}:${two(d.getMinutes())}`; };   // written like the sheet does, so the two sort together
const clockOf = w => w.length > 10 ? hour(w.replace(' ', 'T')) : '';
const dayName = d => {
  const t = new Date(d + 'T12:00'), n = Math.round((new Date(day(new Date()) + 'T12:00') - t) / 864e5);
  return n === 0 ? 'Today' : n === 1 ? 'Yesterday' : t.toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric', ...(t.getFullYear() !== new Date().getFullYear() && { year: 'numeric' }) });
};
const whenOf = w => [w.slice(0, 10) === day(new Date()) ? '' : new Date(w.slice(0, 10) + 'T12:00').toLocaleDateString('en-US', { month: 'short', day: 'numeric' }), clockOf(w)].filter(Boolean).join(', ') || 'Today';
/** The words of a report without the kind that was put in front. */
const wordsOf = e => {
  if (e.said !== undefined) return e.said.trim();
  const r = REPORTS[e.report] || {}, t = Places.bare(e.note, e.entry || e.id), lead = r.plain ? '' : leadOf(r, t);
  return lead ? t.slice(lead.length + 2) : t;
};
/** A report in a few words: what they wrote, or else what kind it is. */
const called = e => {
  const { name, plain } = REPORTS[e.report] || {}, t = (e.thing || wordsOf(e)).replace(/\s+/g, ' ') || Places.linksOf(e.entry || e.id).filter(l => l.kind === 'Item').map(l => l.name).join(', ') || (plain || !name ? { Problem: 'Problem', Photo: 'Photo', Note: 'Note' }[e.kind] || e.kind : name);
  return t.length > 60 ? t.slice(0, 58).trim() + '…' : t;
};
/** The short title of a job, "Little bridge: Put railings on" in the Task Tracker: the thing, and what to do with it. Most new jobs have none yet. */
const titleOf = j => {
  const [, thing, todo] = /^(.+?):\s+(.+)$/.exec(j?.title || '') || [];
  return thing ? { thing, todo } : { thing: j?.title || '', todo: '' };
};
/** The line of a job or a report: the thing, small under it what to do, and under that how it stands. */
const lineOf = (e, { thing, todo }, small) => el('summary', {}, el('div', { className: 'what' }, el('b', { textContent: thing || called(e) }), ...(todo ? [el('small', { className: 'todo', textContent: todo })] : []), el('small', { textContent: small })));
const shortOf = called;                 // map.js has a "called" of its own
/** A line of the Farm Log as a report. */
function fromLog(l) {
  const lead = (l.kind === 'Photo' && l.note.match(LEAD) || [''])[0], rest = l.note.slice(lead.length);
  const room = Places.roomsOf(l.place).filter(x => rest.startsWith(x + ': ')).sort((x, y) => y.length - x.length)[0] || '';
  let note = room ? rest.slice(room.length + 2) : rest;
  if (lead === 'Extinguisher: ' && note === placeName(l.place)) note = '';
  const linked = Places.linksOf(l.id), kind = lead ? lead.slice(0, -2) : l.kind, thing = Places.thingOf(l.id), first = Places.history(l.id).find(x => x[2] === 'Reported');
  const report = (kind !== 'Problem' && REPORT_OF[kind]) || (kind !== 'Problem' ? 'note' : Object.keys(REPORTS).find(k => { const r = REPORTS[k]; return r.group === 'Problem' && !r.plain && leadOf(r, note); }) || 'blank');
  return { id: l.id, date: l.date, on: first?.[0] || l.date, at: new Date((first?.[0].replace(' ', 'T')) || l.date + 'T12:00').getTime(), place: l.place, room, rooms: room ? [room] : [], also: linked.filter(x => x.kind === 'Place' && x.id !== l.place).map(x => x.id), items: linked.filter(x => x.kind === 'Item').map(x => x.id), report, kind, note,
    thing: /^FE-/.test(thing?.id) ? thing.id : '', tap: thing && thing.lat !== null ? { lat: thing.lat, lng: thing.lng } : null, photos: [], logged: true, state: 'saved', remote: true };
}
/** All of them. Where the sheet knows better than this phone, because it was changed elsewhere, the sheet counts. */
function mineOf(entries, gone = []) {
  const all = new Map(entries.map(e => [e.id, { ...e, on: local(e.at) }]));
  for (const l of Places.log()) {
    if (l.by || l.kind === 'Work done' || !/^[0-9a-f]{8}$/.test(l.id) || gone.includes(l.id)) continue;
    const e = all.get(l.id), f = fromLog(l);
    if (!e) all.set(l.id, f);
    else if (e.state === 'saved' && !e.edits?.length && Places.since() > (e.touched || e.at)) {
      const as = x => [x.place, x.room || '', (x.note || '').trim(), x.kind === 'Note' ? 'Photo' : x.kind].join('|');
      if (as(e) !== as(f)) Object.assign(e, { place: f.place, room: f.room, rooms: f.rooms, also: f.also, items: f.items, note: f.note, kind: f.kind, report: f.report, said: undefined });
      if (f.tap) e.tap = f.tap;                             // a pin slid on the map is only known to the sheet
    }
  }
  // One that the sheet no longer has was deleted from another phone or by hand: it leaves this list too. Only the list; nothing on the phone is touched.
  const logged = new Set(Places.log().map(l => l.id)), away = e => e.state === 'saved' && !e.remote && !e.edits?.length && logged.size > 0 && !logged.has(e.id) && Places.since() > Math.max(e.touched || 0, e.at || 0);
  return [...all.values()].filter(e => !away(e)).map(e => {
    const job = Places.jobFor(e.id), h = Places.history(e.id);
    return { ...e, status: job?.status || (e.kind === 'Problem' ? e.fixed ? 'Done' : 'Not started' : ''), rank: job?.rank || e.rank, last: [e.on, ...h.map(x => x[0])].sort().at(-1) };
  });
}
/** The kind that was put in front of the words, and the words. */
const split = t => {
  const kind = Object.values(REPORTS).find(r => !r.plain && r.group === 'Problem' && leadOf(r, t));
  return [kind?.name || '', (kind ? t.slice(leadOf(kind, t).length + 2) : t).trim().replace(/\n\s*\n/g, '\n')];
};
/** What happened, in words. */
const SAYS = {
  Reported: (a, b) => b === 'fixed' ? 'Reported, already fixed' : 'Reported',
  Pin: (a, b) => a && b ? 'Pin moved' : b ? 'Pin placed' : 'Pin removed',
  Photo: () => 'Photo added',
  'On the map': (a, b) => ([a, b].find(x => /^FE-/.test(x)) || '').replace(/.$/, '$&: ') + (b ? 'Put back on the map' : 'No longer there, taken off the map'),
  Update: (a, b) => `Note: ${b}`,
  Deleted: () => 'Deleted',
  'Brought back': () => 'Brought back',
  Room: (a, b) => a ? `Room renamed from ${a} to ${b}` : `Room added: ${b}`,
  Status: (a, b) => `Marked ${b.toLowerCase()}`,
  Ticked: (a, b) => b ? `${b}: done` : `${a}: open again`,
  Note: (a, b) => {                                        // only the new words; the old ones stay in the sheet
    const [k, t] = split(a), [kind, text] = split(b);
    return t === text && k !== kind ? `Kind changed to ${kind || 'something else'}` : text ? `Text changed to "${text}"` : 'Text removed';
  },
  Where: (a, b) => `Place changed from ${a} to ${b}`,
  Kind: (a, b) => `Kind changed from ${kindName(a)} to ${kindName(b)}`,
  Name: (a, b) => `Name changed to ${b}`,
  Spot: (a, b) => b ? `Spot changed to ${b.replace(/^\d+\.\s*/, '')}` : 'Spot removed',
  Condition: (a, b) => b ? `Condition changed to ${b.toLowerCase()}` : 'Condition removed',
  'How many': (a, b) => `How many changed to ${b || 'not given'}`,
  'Model and serial': (a, b) => b ? `Model and serial changed to ${b}` : 'Model and serial removed',
  'How urgent': (a, b) => `Urgency changed from ${a} to ${b}`,
};
/** Everything that happened to a report, newest first. It is kept the other way round. */
function stepsOf(e) {
  const h = Places.history(e.id), was = h.length ? h : (e.changes || []).map(c => [local(c.at), '', c.what, c.before, c.after]);
  const steps = [...(e.item || was.some(x => x[2] === 'Reported') ? [] : [[e.on, '', 'Reported', '', e.fixed ? 'fixed' : '']]), ...was];
  const last = steps.filter(x => x[2] === 'Status').at(-1)?.[4] || (steps.some(x => x[2] === 'Reported' && x[4] === 'fixed') ? 'Done' : 'Not started');
  return [...steps.map(([when, who, what, a, b]) => el('li', {}, el('b', { textContent: [whenOf(when), who].filter(Boolean).join(', ') }), (SAYS[what] || (() => what))(a, b))),
    ...(e.edits?.length ? [el('li', { textContent: 'Your last change is not sent yet' })] : []),
    ...(e.status && e.status !== last ? [el('li', { textContent: `Now ${e.status.toLowerCase()}` })] : [])].reverse();   // changed in the Task Tracker itself, which keeps no times
}
/** The line that unfolds into the history. */
function historyOf(e) {
  const d = el('details', { className: 'track', open: tracked.includes(e.id) }, el('summary', { textContent: 'History' }), el('ol', {}, ...stepsOf(e)));
  d.dataset.key = 'track' + e.id;
  d.addEventListener('toggle', () => { if (d.isConnected) tracked = flip(tracked, e.id, d.open); });
  return d;
}
/** Says how a job is coming along: another status, a few words, or both. It waits on the phone until there is signal. */
function updateOf(e) {
  if (!can.includes('history') || !e.status || !e.logged && !e.photos.some(p => p.url)) return [];
  const box = el('div', { className: 'update', hidden: doing?.id !== e.id }), open = el('button', { type: 'button', textContent: 'Change status', hidden: doing?.id === e.id, onclick: () => { doing = { id: e.id, status: e.status, text: '' }; draw(); box.hidden = false; open.hidden = true; } });
  const words = el('textarea', { rows: 2, maxLength: 5000, ariaLabel: 'Note', placeholder: 'What happened, or what it needs', oninput: () => { doing.text = words.value; } });
  const draw = () => {
    words.value = doing.text;
    box.replaceChildren(el('div', { className: 'choices' }, ...STATUSES.map(s => el('button', { type: 'button', textContent: s, ariaPressed: String(doing.status === s), onclick: () => { doing.status = s; draw(); } }))), words,
      el('div', { className: 'acts' }, el('button', { type: 'button', className: 'main', textContent: 'Save', onclick: async () => {
        const u = { edit: hex(4), id: e.id, status: doing.status === e.status ? '' : doing.status, note: doing.text.trim(), at: Date.now() };
        doing = null;
        if (u.status || u.note) {
          await Store.set('updates', [...(await Store.get('updates') || []), u]);
          await Places.apply(u);
          tracked = flip(tracked, e.id, true);
        }
        drawnMine = '';
        await show();
        send();
      } }), el('button', { type: 'button', className: 'quiet', textContent: 'Cancel', onclick: () => { doing = null; box.hidden = true; open.hidden = false; } })));
  };
  if (doing?.id === e.id) draw();
  return [box, open];
}
/** Opens a report for changes. One made on another phone is first brought over to this one, which needs signal. */
async function change(e, by) {
  if (!e.remote) return edit(e);
  by.disabled = true;
  by.textContent = 'Opening';
  try {
    const photos = await waiting(Photos.photosOf(e.id)), { remote, on, last, status, ...own } = e;
    const here = { ...own, photos: photos.map(id => ({ url: '-', id })) };
    await Store.putEntry(here);
    await edit(here);
  } catch (err) { by.disabled = false; by.textContent = err.stop ? err.message : 'No answer. This needs signal.'; }
}
/** Edit on a pin: only on their own reports, because the server keeps the others shut. */
const ownReport = id => can.includes('edit') && Places.log().some(l => l.id === id && !l.by && l.kind !== 'Work done' && /^[0-9a-f]{8}$/.test(l.id));
async function editPin(t, by) {
  const [entries, gone] = await Promise.all([Store.entries(), Store.get('gone')]), e = mineOf(entries, gone).find(e => e.id === t.entry);
  if (e) await change({ ...e, ...(t.lat !== null && !e.edits?.length && { tap: { lat: t.lat, lng: t.lng } }) }, by);   // the map knows best where its pin is
}
$('sortBy').replaceChildren(...Object.keys(SORTS).map(k => el('option', { value: k, textContent: SORTS[k] })));
$('sortBy').value = sorting;
$('sortBy').onchange = e => { sorting = e.target.value; localStorage.setItem('sort', sorting); opened = []; refresh(); };
$('kindBy').replaceChildren(...Object.keys(BOTH).map(k => el('option', { value: k, textContent: BOTH[k] })));
$('kindBy').onchange = e => { kinds = e.target.value; opened = []; refresh(); };
$('onlyBy').replaceChildren(...Object.keys(ONLY).map(k => button(ONLY[k], () => { only = k; older = false; opened = []; refresh(); })));
/** When a report was finished and by whom, or null when nobody wrote that down. */
function endOf(e) {
  if (e.status !== 'Done') return null;
  const job = Places.jobFor(e.id), last = Places.history(e.id).filter(x => x[2] === 'Status' && x[4] === 'Done').at(-1);
  return job?.ended || last && [last[0].slice(0, 10), last[1]] || e.fixed && [e.date, ''] || null;
}
/** Finished work of the whole farm that is not one of these reports, in the same shape. */
function finishedOf(mine) {
  if (!can.includes('finished')) return [];
  const own = new Set(mine.map(e => e.id));
  return Places.finishedJobs().filter(j => !own.has((j.notes.match(/Farm Log ([0-9a-f]{8})\b/) || [])[1])).map(asReport);
}
/** The rows of a list in the order that was picked, with a heading over each group. */
function grouped(list, by, row) {
  const byTime = (a, b) => b.at - a.at, done = e => e.status === 'Done' ? 1 : 0, end = e => e.ended?.[0] || '', on = k => k ? dayName(k) : 'Day not known';
  const step = e => ['In progress', 'Not started', 'Waiting', 'Idea / Someday', 'Done'].indexOf(e.status), urgent = e => (n => n < 0 ? 9 : n)(RANKS.indexOf(e.status && e.rank));
  const [key, title, order] = {
    end: [end, on, (a, b) => end(b).localeCompare(end(a)) || byTime(a, b)],
    date: [e => e.date, on, (a, b) => b.date.localeCompare(a.date) || byTime(a, b)],
    last: [e => e.last.slice(0, 10), on, (a, b) => b.last.localeCompare(a.last) || byTime(a, b)],
    rank: [e => e.status ? e.rank : '', k => k || 'Only for the record', (a, b) => urgent(a) - urgent(b) || (a.job && b.job ? step(a) - step(b) : done(a) - done(b)) || byTime(a, b)],
    place: [e => placeName(e.place), k => k, (a, b) => placeName(a.place).localeCompare(placeName(b.place), undefined, { numeric: true }) || done(a) - done(b) || byTime(a, b)],
    room: [e => e.room, k => k || 'No room given', (a, b) => !a.room - !b.room || a.room.localeCompare(b.room, undefined, { numeric: true }) || done(a) - done(b) || urgent(a) - urgent(b) || byTime(a, b)],
  }[by];
  let head = null;
  return list.sort(order).flatMap(e => {
    const k = key(e), out = k === head ? [] : [el('h2', { textContent: title(k) })];
    head = k;
    return [...out, row(e)];
  });
}
/** A job of the Task Tracker in the shape of a report. */
function asReport(j) {
  const entry = (j.notes.match(/Farm Log ([0-9a-f]{8})\b/) || [])[1], place = Places.placeOf(j, entry), added = new Date(/^\d{4}-\d\d-\d\d$/.test(j.added) ? j.added + 'T12:00' : j.added), date = isNaN(added) ? '' : day(added);
  return { id: 'job ' + j.key, job: j, entry, place: place?.id || j.area, room: j.sub !== 'General' && j.sub !== place?.sub ? j.sub : '', status: j.status, rank: j.rank, kind: 'Problem', note: Places.bare(j.what, entry), report: 'blank', ended: j.ended, photos: [], state: 'saved',
    date, last: [date, ...Places.history(entry).map(x => x[0])].sort().at(-1), at: j.ended || date ? new Date((j.ended ? j.ended[0] : date) + 'T12:00').getTime() : 0 };
}
function showMine(entries, gone, updates) {
  const box = $('recent'), all = mineOf(entries, gone), which = kinds === 'record' ? 'all' : only, others = finishedOf(all);   // a record is never open or finished
  const old = day(new Date(Date.now() - RECENT * 864e5)), ended = which === 'done' ? [...all.map(e => ({ ...e, ended: endOf(e) })).filter(e => e.status === 'Done'), ...others] : [];
  const shown = which === 'done' ? ended.filter(e => older || e.ended && e.ended[0] >= old) : all.filter(e => (kinds === 'both' || (kinds === 'problem') === Boolean(e.status)) && (which === 'all' || e.status && e.status !== 'Done'));
  $('onlyBy').hidden = kinds === 'record';
  $('sorts').hidden = all.length < 2 && !others.length;
  [...$('onlyBy').children].forEach((b, i) => { b.ariaPressed = String(Object.keys(ONLY)[i] === only); });
  if (box.contains(document.activeElement) && document.activeElement.tagName === 'TEXTAREA') return;   // never under somebody who is typing
  const now = JSON.stringify([shown.map(e => [e, e.status && Places.jobFor(e.id)?.title, Places.linksOf(e.id), e.photos.map(p => p.url || 0), Places.history(e.id)]), updates, sorting, which, older, ended.length, bin.map(b => b.id), kinds, opened, doing?.id, can, day(new Date())]);
  if (now === drawnMine && box.childElementCount) return;
  drawnMine = now;
  box.replaceChildren(...grouped(shown, which === 'done' && (sorting === 'date' || sorting === 'last') ? 'end' : sorting, e => e.job ? jobRow(e) : mineRow(e, updates.filter(u => u.id === e.id), which === 'done')), ...(shown.length ? [] : [el('p', { textContent: which === 'open' ? 'Nothing open.' : which === 'done' ? ended.length ? `Nothing finished in the last ${RECENT} days.` : 'Nothing finished yet.' : kinds === 'both' ? 'No reports yet.' : kinds === 'problem' ? 'No problems.' : 'No records.' })]),
    ...(shown.length < ended.length ? [button('Show older', () => { older = true; refresh(); }, { className: 'quiet' })] : []),
    ...(bin.length ? [binOf(bin)] : []));
}
/** One job of the farm: a finished one among the reports, or any one on the page of its place, which tells how that page is sorted and what is open there. */
function jobRow(e, here) {
  const j = e.job, title = titleOf(j), entry = e.entry, by = here ? here.by : sorting, done = e.status === 'Done', where = `${placeName(e.place)}${e.room ? ', ' + e.room : ''}`, fact = (name, text) => text ? [el('dt', { textContent: name }), el('dd', { textContent: text })] : [];
  const notes = j.notes.replace(/(Reported( with a photo| on the farm page)?\.? ?)?\(?Farm Log [0-9a-f]{8}\)?\.?/, '').trim(), [on, who] = e.ended || [], dated = by === 'date' || by === 'last';
  const one = Places.linksOf(entry).filter(l => l.kind === 'Item'), items = one.length === 1 ? one[0].name : '';   // several have their own lines, with a tick
  const small = here ? [!done && Places.doneAt(entry, here.place) && 'done here', !here.room && by !== 'room' && e.room !== 'Exterior' && e.room, !done && by !== 'rank' && e.rank, !(here.only === 'done') && e.status !== 'Not started' && e.status, !done && j.due && 'due ' + j.due, done && !(dated && here.only === 'done') && on && whenOf(on), done && who]
    : [by === 'place' ? e.room : where, !dated && on && whenOf(on), who];
  const d = el('details', { className: 'mine', open: here ? here.open(e.id) : opened.includes(e.id) }, lineOf(e, title, small.filter(Boolean).join(', ')));
  const reported = entry && Places.log().some(l => l.id === entry), past = entry && (here ? reported : Places.history(entry).length) ? e.past ||= { ...e, id: entry, logged: true, on: Places.history(entry)[0]?.[0] || e.date } : null;
  const look = () => {
    if (d.childElementCount > 1) return;
    d.append(el('div', {}, el('dl', {}, ...fact('What', (title.thing || e.note.length > 60) && e.note), ...fact('Item', items), ...fact('Where', where), ...(here ? [...fact('How urgent', e.rank), ...fact('Status', e.status), ...fact('Due', j.due)] : []), ...fact('Finished', [on && dayName(on), who].filter(Boolean).join(', ')), ...fact('Note', notes)),
      ...Places.ticks(entry), ...(entry ? Places.photosOf(entry) : []), ...(past ? [historyOf(past), ...(here ? updateOf(past) : [])] : []),
      el('div', { className: 'acts' }, el('button', { type: 'button', textContent: done ? 'Open again' : Places.ticksOf(entry).length ? 'Mark all done' : 'Mark done', onclick: async () => { drawnMine = ''; const no = await Places.mark(j); if (no && !here) say(no); } }),
        ...(here && ownReport(entry) ? [el('button', { type: 'button', textContent: 'Edit', onclick: ev => editPin({ entry, lat: null }, ev.target) })] : [])),
      ...(here && j.trouble ? [el('p', { role: 'status', textContent: j.trouble })] : [])));
  };
  if (d.open) look();
  d.dataset.id = d.dataset.key = e.id;
  d.addEventListener('toggle', () => { if (!d.isConnected) return; if (d.open) look(); if (here) here.keep(e.id, d.open); else opened = flip(opened, e.id, d.open); });
  return d;
}
/** What is open stays open until it is tapped again: another one shutting by itself would push the page around. */
const flip = (list, id, on) => [...list.filter(x => x !== id), ...(on ? [id] : [])];
function mineRow(e, updates, done) {
  const late = e.edits?.length || updates.some(u => !u.why), where = `${placeName(e.place)}${e.room ? ', ' + e.room : ''}`, time = sorting === 'last' ? e.last : e.on;
  const small = [sorting === 'place' ? e.room : where, done ? sorting === 'date' || sorting === 'last' ? '' : e.ended && whenOf(e.ended[0]) : sorting === 'date' || sorting === 'last' ? clockOf(time) : whenOf(time), done ? e.ended?.[1] : e.status !== 'Not started' && e.status, e.state === 'stuck' ? 'not saved' : late ? 'change not sent yet' : e.state === 'waiting' && 'not sent yet'].filter(Boolean).join(', ');
  const fact = (name, text) => text ? [el('dt', { textContent: name }), el('dd', { textContent: text })] : [];
  const pics = e.photos.map((p, i) => p.blob ? p : { id: p.id || `${e.id}-${i + 1}` });
  const photos = el('div', { className: 'photos' }), look = () => { if (!photos.childElementCount) photos.append(...(pics.length ? Photos.row(pics) : e.remote ? Places.photosOf(e.id) : [])); };   // they come when it is opened
  if (opened.includes(e.id)) look();
  const d = el('details', { className: 'mine', open: opened.includes(e.id) }, lineOf(e, titleOf(e.status && Places.jobFor(e.id)), small),
    el('div', {},
      ...(e.state === 'stuck' ? [el('p', { textContent: `${e.edits?.length ? 'Change not' : 'Not'} saved: ${e.why}` })] : []),
      ...updates.filter(u => u.why).map(u => el('p', { textContent: `Change not saved: ${u.why}${u.note ? ` You wrote: ${u.note}` : ''}` })),
      el('dl', {}, ...fact('What', e.kind === 'Extinguisher' ? `Fire extinguisher ${e.thing || ''}` : REPORTS[e.report]?.plain ? e.kind : REPORTS[e.report]?.name || e.kind), ...fact('Item', Places.ticksOf(e.id).length && e.status ? '' : e.items?.map(Places.itemName).join(', ')), ...fact('Where', where), ...fact('How urgent', e.status && e.rank), ...fact('Status', e.status), ...fact('Note', wordsOf(e))),
      ...(e.status ? Places.ticks(e.id) : []), photos,
      historyOf(e), ...updateOf(e),
      el('div', { className: 'acts' },
        ...(e.state === 'stuck' ? [el('button', { type: 'button', textContent: 'Try again', onclick: async () => { await Store.change(e.id, x => ({ ...x, state: 'waiting' })); send(); } })] : []),
        ...(can.includes('edit') ? [el('button', { type: 'button', textContent: 'Edit', onclick: ev => change(e, ev.target) })] : []),
        el('button', { type: 'button', className: 'quiet', textContent: 'Delete', onclick: ev => remove(e, ev.target) }))));
  d.dataset.id = e.id;
  d.addEventListener('toggle', () => {
    if (!d.isConnected) return;
    if (d.open) look();
    opened = flip(opened, e.id, d.open);
  });
  return d;
}

async function show(now) {
  if (draft || (now && Date.now() - asked > 400)) $('start').hidden = true;   // another page; not when the list only refreshes behind it
  if (!now || !have) {
    const [entries, trouble, link, dropped, aside, removed = [], updates = []] = await Promise.all([Store.entries(), ...['trouble', 'link', 'dropped', 'aside', 'gone', 'updates'].map(k => Store.get(k))]);
    entries.sort((a, b) => b.at - a.at);
    have = { entries, trouble, link, dropped, aside, removed, updates };
  }
  const { entries, trouble, link, dropped, aside, removed, updates } = have;
  const ready = link && places.length;
  const at = name => !draft && ready && view.name === name;
  const front = at('home') || at('map'), full = front && can.includes('map');
  $('home').hidden = !front;
  $('name').hidden = !at('home');
  const carded = draft || ready && !front;
  $('back').textContent = at('map') ? 'Whole farm' : '';   // on the map a word, on a card an arrow
  $('back').ariaLabel = at('map') ? 'Whole farm' : 'Back';
  $('back').hidden = !(at('map') || carded && !draft && view.over > 1);   // on a card opened from another card, one step back
  $('top').hidden = !carded && !full;
  if (carded && !draft) $('cardName').textContent = view.name === 'place' ? view.room || placeName(view.place) : NAMES[view.name];
  $('goToday').hidden = !can.includes('card');
  $('goList').hidden = !can.includes('work');
  $('goRecent').hidden = !entries.length && !Places.log().some(l => !l.by && l.kind !== 'Work done' && /^[0-9a-f]{8}$/.test(l.id)) && !(can.includes('finished') && Places.finishedJobs().length);
  $('goItems').hidden = !can.includes('items');
  $('goFeedback').hidden = !can.includes('feedback');
  $('goPhones').hidden = !can.includes('phones');
  $('mapFold').hidden = !full;
  tabs();
  if (!full) $('views').hidden = !front;                   // with no map, the menu is simply the page
  else if (!document.body.classList.contains('full')) $('views').hidden = true;
  // A discarded report can come back: for a minute with a button on the map, and then for a while longer from the menu.
  const gone = dropped ? Date.now() - dropped.at : Infinity;
  $('undo').hidden = !(front && gone < 600000);
  $('resume').hidden = !(front && aside?.length);
  gone < 60000 ? $('says').append($('undo')) : $('setFold').before($('undo'));
  if (gone < 60000) setTimeout(refresh, 61000 - gone);
  $('draft').hidden = !draft || snapping();
  $('snapBox').hidden = !snapping();
  if (!snapping()) closeCamera();
  if (snapping()) {
    $('status').textContent = note;
    showSnap();
  } else if (draft) {
    showShots(); showPlaces(); showKinds(); showItems();
    if (shown !== draft.id) { shown = draft.id; $('whereFold').open = !draft.place && draft.photos.length > 0; $('kindBox').open = !!draft.choose; $('roomBox').open = $('rankBox').open = $('itemBox').open = false; roomBelow(0); }
    if ($('note').value !== draft.note) $('note').value = draft.note;
    $('status').textContent = note;
  } else {
    const waiting = entries.filter(e => e.state === 'waiting').length;
    const last = entries.find(e => e.id === lastSaved);
    const lines = [];
    if (note) lines.push(note);
    const machine = applePad() ? 'iPad' : kindOfPhone() === 'Computer' ? 'computer' : 'phone', shut = !!link && !link.connected && refused;
    if (!link) lines.push(`This ${machine} is not connected yet. Copy your setup link, then tap the button.`);
    else if (trouble) lines.push(`This ${machine} is no longer connected. Copy your setup link, then tap the button. Your entries are safe on this ${machine}.`);
    else if (!places.length && !shut) lines.push(navigator.onLine ? 'Connecting' : 'Connecting needs signal the first time.');
    if (last?.state === 'saved' && !last.told) { last.told = true; setTimeout(() => { if (lastSaved === last.id) { lastSaved = null; refresh(); } }, 10000); }   // it has been said for long enough
    if (last?.state === 'saved' && (front || at('place'))) lines.push(`${lastEdited ? 'Change saved' : 'Saved'}: ${called(last)}`);
    if (waiting) lines.push(`${waiting > 1 ? waiting + ' reports' : 'Report'} safe on this phone, ${navigator.onLine ? 'sending' : 'sending when there is signal'}`);
    $('status').textContent = lines.join('\n');
    joining = !link || !!trouble || shut;
  }
  $('join').hidden = !joining || !!draft;
  $('mapBox').hidden = !full && !(carded && can.includes('map'));
  $('mapBox').inert = !full;                               // under a card it only lies there
  document.body.classList.toggle('full', full);            // the map fills the screen
  document.body.classList.toggle('carded', carded);
  document.body.classList.toggle('telling', at('feedback'));
  document.body.classList.toggle('snapping', snapping());
  document.body.classList.toggle('front', at('home'));     // and shows the whole farm
  $('listPage').hidden = !at('list');
  $('phonesBox').hidden = !at('phones');
  if (at('phones') && !now) showPhones();
  $('placeBox').hidden = !at('place');
  $('feedbackBox').hidden = !can.includes('feedback') || !(at('feedback') || at('place'));
  if (at('feedback')) $('feedbackBox').open = true;
  $('recentBox').hidden = !(at('recent') || (!ready && !draft && entries.length));
  if (view.name !== 'recent' && drawnMine) { opened = []; tracked = []; doing = null; older = binOpen = false; drawnMine = ''; $('recent').replaceChildren(); }   // next time everything is closed
  if (!$('recentBox').hidden) { await loadBin(at('recent')); showMine(entries, removed, updates); }
  if (full) at('home') ? FarmMap.whole() : FarmMap.show();   // now that everything else has made room for it
  if (at('list')) Places.list(); else $('listBox').replaceChildren();   // next time everything is folded
  if (at('place')) Places.page(view, entries);
  $('todayBox').hidden = !at('today');
  if (at('today')) Today.page(); else if (view.name !== 'today') Today.leave();
  $('itemsBox').hidden = !at('items');
  if (at('items')) Items.page(entries); else if (view.name !== 'items') Items.leave();
  await saying();
}

async function remove(e, button) {
  if (button.textContent !== 'Yes, delete') { button.textContent = 'Yes, delete'; button.classList.add('danger'); return; }
  button.closest('details').hidden = true;
  if (e.id === lastSaved) lastSaved = null;
  opened = flip(opened, e.id, false);
  // First where it can be brought back from, then away. The server is told as soon as there is signal, and keeps it for a while too.
  await Store.set('binned', [{ id: e.id, at: local(Date.now()), where: `${placeName(e.place)}${e.room ? ', ' + e.room : ''}`, what: called(e), entry: await Store.entry(e.id) }, ...(await Store.get('binned') || []).filter(b => b.id !== e.id)]);
  await Store.set('gone', [...(await Store.get('gone') || []).filter(x => x !== e.id), e.id]);
  await Store.delEntry(e.id);
  await show();
  send();
}

// ---------- recently deleted ----------
let bin = [], binOpen = false, binAsked = 0;
/** What can still be brought back: what was deleted on this phone, and what the server keeps. */
async function loadBin(asks) {
  const since = local(Date.now() - 30 * 864e5), own = await Store.get('binned') || [], fresh = own.filter(b => b.at >= since), gone = await Store.get('gone') || [], waits = b => gone.includes(b.id) && b.entry;
  if (fresh.length < own.length) await Store.set('binned', fresh);
  if (asks && can.includes('bin') && Date.now() - binAsked > 20000) {
    binAsked = Date.now();
    Server.call('deleted').then(async ({ deleted }) => { await Store.set('bin', deleted); await loadBin(); if (view.name === 'recent') refresh(); }).catch(() => { binAsked = 0; });
  }
  const theirs = can.includes('bin') ? (await Store.get('bin') || []).filter(b => b.at >= since) : [], all = new Map([...theirs, ...fresh.filter(b => can.includes('bin') || waits(b))].map(b => [b.id, b]));
  bin = [...all.values()].sort((a, b) => b.at.localeCompare(a.at));
}
function binOf(list) {
  const d = el('details', { className: 'bin', open: binOpen }, el('summary', { textContent: 'Recently deleted' }), el('div', {}, el('p', { textContent: 'They stay here for 30 days.' }), ...list.map(b => el('div', { className: 'was' },
    el('div', { className: 'what' }, el('b', { textContent: b.what || 'Report' }), el('small', { textContent: [b.where, 'deleted ' + dayName(b.at.slice(0, 10)).replace(/^(Today|Yesterday)$/, x => x.toLowerCase())].filter(Boolean).join(', ') })),
    el('button', { type: 'button', textContent: 'Bring back', onclick: ev => bringBack(b, ev.target) })))));
  d.addEventListener('toggle', () => { if (d.isConnected) binOpen = d.open; });
  return d;
}
async function bringBack(b, by) {
  by.disabled = true;
  by.textContent = 'Bringing it back';
  // Under the sender's lock, so it can't tell the server to delete it just now.
  const early = await navigator.locks.request('send', async () => {
    const gone = await Store.get('gone') || [];
    if (!gone.includes(b.id) || !b.entry) return false;
    await Store.set('gone', gone.filter(x => x !== b.id));   // the server never heard of it
    return true;
  });
  try {
    let again = early;
    if (!early) try { await waiting(Server.call('restore', { id: b.id })); } catch (err) { if (err.code !== 'gone' || !b.entry?.photos.every(p => p.blob)) throw err; again = true; }   // it had never reached the farm's log: it is still whole on this phone
    if (b.entry) await Store.putEntry(again || b.entry.state === 'saved' ? { ...b.entry, touched: Date.now() } : b.entry);
    await Store.set('binned', (await Store.get('binned') || []).filter(x => x.id !== b.id));
    await Store.set('bin', (await Store.get('bin') || []).filter(x => x.id !== b.id));
    await loadBin();
    say(`Brought back: ${b.what || 'your report'}`);
    if (!early) { FarmMap.refresh(); await Places.refresh(true); }
    drawnMine = '';
    await show();
    send();
  } catch (err) { by.disabled = false; by.textContent = err.stop ? err.message : 'No answer. This needs signal.'; }
}

// ---------- phones that are connected, for the owner only ----------
async function showPhones(now) {
  if (!$('phones').childElementCount) $('phones').textContent = 'Getting the list.';
  try {
    if (!now) Store.get('phones').then(old => { if (old && !$('phones').childElementCount) drawPhones(old); });   // as it was last time, until the answer is there
    const { phones } = await waiting(Server.call('phones'));
    await Store.set('phones', phones);
    drawPhones(phones);
  } catch (err) { if (!$('phones').childElementCount) $('phones').textContent = err.stop ? err.message : 'This needs signal.'; }
}
function drawPhones(phones) {
    $('phones').replaceChildren(...phones.map(x => el('details', {}, el('summary', { textContent: [x.who, x.kind].filter(Boolean).join(', ') + (x.mine ? ' (this one)' : '') }),
      el('p', { textContent: x.at > 1e6 ? `Connected ${day(new Date(x.at))}` : 'Connected' }),
      ...(x.mine ? [] : [el('button', { type: 'button', textContent: 'Cut off this phone', onclick: async e => {
        if (e.target.textContent !== 'Yes, cut it off') { e.target.textContent = 'Yes, cut it off'; e.target.classList.add('danger'); return; }
        try { await Server.call('cut', { id: x.id }); await showPhones(true); } catch (err) { e.target.textContent = err.stop ? err.message : 'No answer. Try again.'; }
      } })]))));
}
const applePad = () => /iPad/.test(navigator.userAgent) || (navigator.maxTouchPoints > 1 && /Mac/.test(navigator.userAgent));   // an iPad calls itself a Mac
const kindOfPhone = () => applePad() ? 'iPad' : /iPhone/.test(navigator.userAgent) ? 'iPhone' : /Android/.test(navigator.userAgent) ? 'Android' : 'Computer';

// ---------- starting ----------
const LINK = /s=([\w-]{20,})(?:&(?:amp;)?i=([0-9a-f]{32}))?(?:&(?:amp;)?k=([0-9a-f]{32}))?/;
let refused = false, joining = false;                       // the last code was refused; the box for a setup link is showing
// Same link again: keep the key, so a reply lost to weak signal can't lock this phone out.
async function useLink([, server, code]) {
  const link = await Store.get('link');
  if (link && link.server === server && !await Store.get('trouble') && (link.connected || !code || link.code === code)) return;
  await Store.set('link', { server, key: link?.server === server ? link.key : hex(16), code, connected: false });
  await Store.del('trouble');
}
// The Home Screen icon of an iPhone or iPad starts with nothing stored, and may have lost the link from its address. So the link can be pasted here.
async function join(text) {
  const m = String(text || '').match(LINK);
  if (!m?.[2]) { $('joinSays').textContent = text ? "That isn't a whole setup link. Copy it again, then try once more." : 'Nothing to paste yet. Copy your setup link first.'; return; }
  $('joinSays').textContent = $('joinText').value = '';
  await beginning;                                         // an older try, still on its way
  refused = false; note = '';
  await useLink(m);
  await show();
  begin();
}
$('joinPaste').onclick = async () => {
  try {
    const got = [];
    for (const item of await navigator.clipboard.read()) for (const type of item.types) if (/^text/.test(type)) got.push(await (await item.getType(type)).text());   // a copied link can be words, an address or both
    join(got.join('\n'));
  } catch { $('joinSays').textContent = "That didn't work here. Use the box above."; $('joinText').focus(); }
};
$('joinText').oninput = e => { if (LINK.exec(e.target.value)?.[2]) join(e.target.value); };
$('joinText').onpaste = e => {
  const text = ['text/plain', 'text/uri-list'].map(t => e.clipboardData?.getData(t)).filter(Boolean).join('\n');
  if (text) { e.preventDefault(); join(text); }
};
$('joinText').onkeydown = e => { if (e.key === 'Enter') join(e.target.value); };
async function connect() {
  const m = location.hash.match(LINK);
  if (m?.[3]) {                                            // brought along from the page's old address, already connected
    if (!await Store.get('link')) await Store.set('link', { server: m[1], key: m[3], connected: true });
    history.replaceState(null, '', location.pathname);
  } else if (m) {
    await useLink(m);
    // On an iPhone the Home Screen icon starts with empty storage, so there the address keeps the link for the icon to use.
    if (!/iPhone/.test(navigator.userAgent) && !applePad()) history.replaceState(null, '', location.pathname);
  }
}
let beginning = null;
const begin = () => beginning ||= (async () => {
  const link = await Store.get('link');
  if (!link) return;
  try {
    const out = await (places.length ? x => x : waiting)(Server.call(link.connected ? 'places' : 'connect', link.connected ? {} : { code: link.code, kind: kindOfPhone() }, 45000));
    if (out.places.length) { places = out.places; await Store.set('places', places); }
    can = out.can || []; await Store.set('can', can);
    if (can.includes('report') && localStorage.getItem('copied') !== day(new Date())) Server.call('backup', {}, 120000).then(() => localStorage.setItem('copied', day(new Date())), () => {});   // the first phone of the day has the sheets copied
    Places.refresh(); Today.refresh();
    if (!link.connected) { await Store.set('link', { ...link, connected: true }); note = ''; }
  } catch (err) {
    if (err.code === 'closed') { refused = true; note = 'This setup link has closed. Ask for a new one.'; }
    else if (err.code === 'key') await Store.set('trouble', 'key');
    else if (!places.length) note = navigator.onLine ? 'No answer yet. Trying again.' : '';
  }
  if (!draft) await show();
})().finally(() => {
  beginning = null;
  if (!places.length) setTimeout(begin, 8000);
});

addEventListener('DOMContentLoaded', async () => {    // once map.js and places.js are here too
  dressed();
  await connect();
  places = await Store.get('places') || [];
  can = await Store.get('can') || [];
  draft = await Store.get('draft') || null;
  if (draft) {                                             // maybe begun on a version before this one
    draft.items ||= []; draft.rooms ||= draft.room ? [draft.room] : [];
    draft = { ...fresh(), report: draft.guided ? 'extinguisher' : { Outlet: 'outlet', Photo: 'note' }[draft.kind] || 'blank', auto: [], ...draft, step: draft.step ?? null };
    draft = known(draft);
  }
  await Places.load();
  await Today.load();
  if (history.state?.photo) { delete view.photo; left = true; history.back(); }   // the page was opened again while a picture filled the screen
  if (navigator.permissions) navigator.permissions.query({ name: 'geolocation' }).then(p => { if (p.state === 'granted') findSpot(); }).catch(() => {});
  await show();
  waits--;                                                 // open
  if (!waits) bar();
  await takeShared();
  navigator.serviceWorker?.register('sw.js', { updateViaCache: 'none' }).then(r => { newest = r; }).catch(() => {});
  navigator.storage?.persist?.().catch(() => {});
  begin();
  send();
});
