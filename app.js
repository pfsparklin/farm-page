const $ = id => document.getElementById(id);
const RANKS = ['High', 'Medium', 'Low'];
// Every type of report: what the log calls it, how urgent it starts, and the photos it asks for. To add one, add a line.
// The round button asks for the group only. The plain one is what a group means until they tap a kind, so nobody has to.
// Finished work is no report: marking the job done takes the pin off the map and writes the log line.
// "needs" is what the server must know for it.
const GROUPS = ['Problem', 'Record'];
const REPORTS = {
  animal: { group: 'Problem', name: 'Animal', kind: 'Problem', rank: 'High', steps: ['The animal', 'Close up'] },
  broken: { group: 'Problem', name: 'Broken', kind: 'Problem', steps: ['The whole thing', 'Close up'] },
  electrical: { group: 'Problem', name: 'Electrical', kind: 'Problem', rank: 'High', steps: ['Where it is', 'Close up'] },
  fence: { group: 'Problem', name: 'Fence or gate', kind: 'Problem', steps: ['The whole stretch', 'Close up'] },
  landscaping: { group: 'Problem', name: 'Landscaping', kind: 'Problem', rank: 'Low', steps: ['The whole bed or lawn', 'Close up'] },
  road: { group: 'Problem', name: 'Road or gravel', kind: 'Problem', steps: ['The stretch of road', 'Close up'] },
  low: { group: 'Problem', name: 'Running low', kind: 'Problem', rank: 'Low', steps: ['What is left'] },
  tree: { group: 'Problem', name: 'Tree or branch', kind: 'Problem', steps: ['The whole tree', 'What it blocks'] },
  water: { group: 'Problem', name: 'Water or leak', kind: 'Problem', rank: 'High', steps: ['Where the water is', 'Where it comes in', 'The same spot outside'] },
  blank: { group: 'Problem', name: 'Something else', plain: true, kind: 'Problem', steps: [] },
  extinguisher: { group: 'Record', name: 'Fire extinguisher', kind: 'Extinguisher', needs: 'extinguisher', steps: ['Place in room', 'Close up of tank', 'Close up of label'] },
  outlet: { group: 'Record', name: 'Outlet or switch', kind: 'Outlet', needs: 'spot', steps: ['The wall it is on', 'Close up'] },
  note: { group: 'Record', name: 'Just a note', plain: true, kind: 'Photo', steps: [] },
};
const usable = group => Object.keys(REPORTS).filter(k => REPORTS[k].group === group && (!REPORTS[k].needs || can.includes(REPORTS[k].needs)));
const NEAR = 6;            // place buttons shown; the rest are in the list
const MAX_SIDE = 2560;     // pixels on the photo's long side: labels stay readable, and it sends on weak signal
const GOOD_FIX = 100;      // metres; a rougher location than this is not written down

let places = [], can = [], draft = null, spot = null, watching = null, lastSaved = null, busy = false, note = '';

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

// ---------- location ----------
function findSpot() {
  if (watching !== null || !navigator.geolocation) return;
  watching = navigator.geolocation.watchPosition(p => {
    spot = { lat: p.coords.latitude, lng: p.coords.longitude, acc: p.coords.accuracy, at: Date.now() };
    if (draft && !draft.place && !$('draft').hidden) { fillPlace(); showPlaces(); }
  }, () => {}, { enableHighAccuracy: true, maximumAge: 15000 });
}
function stopSpot() {
  if (watching !== null) navigator.geolocation.clearWatch(watching);
  watching = null;
}
const freshSpot = () => spot && Date.now() - spot.at < 120000 ? spot : null;

// ---------- taking a photo ----------
async function shrink(file) {
  try {
    const img = await createImageBitmap(file, { imageOrientation: 'from-image' });
    const k = Math.min(1, MAX_SIDE / Math.max(img.width, img.height));
    const c = el('canvas', { width: Math.round(img.width * k), height: Math.round(img.height * k) });
    c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
    img.close();
    const blob = await new Promise(ok => c.toBlob(ok, 'image/jpeg', .85));
    if (blob) return blob;
  } catch {}
  if (file.type === 'image/jpeg') return file;
  throw new Error('That file is not a photo this page can read.');
}

// "auto" lists what was filled in for them: it shows in green until they change it. "step" is the photo it asks for now,
// past the last one it takes any photo, and null is the form.
const fresh = (more = {}) => {
  const now = new Date(), { kind, rank = 'Medium' } = REPORTS[more.report || 'blank'];
  return { id: hex(4), at: now.getTime(), date: day(now), report: 'blank', place: null, also: [], rooms: [], kind, rank, note: '', photos: [], step: null, seen: 0,
    auto: ['kind', 'rank', ...(more.place ? ['place'] : []), ...(more.rooms?.length ? ['room'] : [])], ...more };
};
const start = more => { reopened = ''; placing = false; typing = false; $('other').value = ''; return fresh(more); };
const steps = () => REPORTS[draft.report].steps;
/** Another type for the report that is open: it fills in what it knows, but never over their own pick. */
function retype(report) {
  Object.assign(draft, { report, kind: REPORTS[report].kind });
  if (draft.auto.includes('rank')) draft.rank = REPORTS[report].rank || 'Medium';
  for (const p of draft.photos) delete p.step;
  draft.seen = 0;
  mine('kind');
  keepDraft();
  showKinds(); showShots(); showPlaces();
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
addEventListener('keydown', e => { if (e.key === 'Escape') $('start').hidden = true; });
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
    try { photo.blob = await shrink(file); if (draft === mine) await keepDraft(); }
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
  const field = here.acc <= 25 && !['Extinguisher', 'Outlet'].includes(draft.kind) && FarmMap.under(here);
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
  pictures($('taken'), draft.photos.slice(-4).map(p => el('img', { alt: '', src: URL.createObjectURL(p.blob) })));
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
let reopened = '', typing = false;       // the list that Change or Add another opened again; "Something else" is open
const mine = what => { draft.auto = draft.auto.filter(x => x !== what); };   // changed by hand: no longer filled in for them
const button = (text, onclick, more = {}) => el('button', { type: 'button', textContent: text, onclick, ...more });

/** All of them, the picked ones first. A tap picks one and folds the list; Add another keeps both. On one that was filled in for them, the first tap says yes. */
function choices(name, all, picked, set) {
  const fold = $(name).closest('details'), adding = reopened === name, filled = draft.auto.includes(name === 'where' ? 'place' : 'room');
  const put = list => { mine(name === 'where' ? 'place' : 'room'); reopened = ''; typing = false; set(list); keepDraft(); showPlaces(); const rooms = name === 'where' && !draft.rooms.length && Places.roomsOf(list[0]).length > 0; fold.open = !list.length || rooms; if (rooms) $('roomLabel').scrollIntoView({ block: 'center', behavior: 'smooth' }); if (note === 'Pick a place.') say(''); };
  $(name).replaceChildren(
    ...[...picked, ...all.filter(x => !picked.includes(x))].map(x => button(name === 'where' ? placeName(x) : x,
      () => put(filled && picked.includes(x) ? picked : picked.includes(x) ? picked.filter(y => y !== x) : adding ? [...picked, x] : [x]), { ariaPressed: String(picked.includes(x)) })),
    ...(picked.length && !adding ? [button('Add another', () => { reopened = name; showPlaces(); }, { className: 'quiet' })] : []));
  $(name + 'Now').textContent = picked.map(x => name === 'where' ? placeName(x) : x).join(', ') || (name === 'where' ? 'Pick a place' : 'pick a room');
  $(name + 'Now').classList.toggle('auto', picked.length > 0 && draft.auto.includes('place') && (name === 'where' || draft.auto.includes('room')));
  return { open: true, put };
}

// Tapping the spot on the map fills in the place and the room too.
let placing = false, left = false;        // left: the step back of the map is taken
$('tapSpot').onclick = async () => {
  placing = true;
  history.pushState(view, '');                           // so the phone's back button returns to the entry
  await show();
  scrollTo(0, 0);
  FarmMap.aim(draft, draft.place && pinSpot(draft.rooms[0]), !draft.auto.includes('place'), async got => {
    placing = false;
    if (!left) { left = true; history.back(); }
    if (got) {
      mine('place');
      if (got.place && got.place !== draft.place) { draft.place = got.place; draft.also = []; draft.rooms = []; }
      if (got.room && !draft.rooms.includes(got.room)) draft.rooms = [got.room];
      draft.tap = got.at;
      reopened = '';
      await keepDraft();
    }
    await show();
    $('tapSpot').scrollIntoView({ block: 'center' });
  });
};
/** Where the pin of this report is: where they put it, or else in its room, by the phone, or on the place itself. */
const pinSpot = room => { const here = freshSpot(); return draft.tap || FarmMap.spotFor(draft.place, room, here && here.acc <= GOOD_FIX ? here : null); };
const pickedPlaces = () => draft.place ? [draft.place, ...(draft.also || [])] : [];
function showPlaces() {
  const here = freshSpot();
  const used = JSON.parse(localStorage.getItem('used') || '[]');
  const order = here
    ? places.filter(p => p.lat !== null && p.type !== 'Area').map(p => [metres(here, p), p]).sort((a, b) => a[0] - b[0]).map(x => x[1])
    : [...used.map(id => places.find(p => p.id === id)).filter(Boolean), ...places.filter(p => !used.includes(p.id))];
  const unit = draft.kind === 'Extinguisher', top = order.filter(p => !unit || !here || p.type === 'Building').slice(0, unit ? 4 : NEAR).map(p => p.id);
  const where = choices('where', top, pickedPlaces(), ([first = null, ...rest]) => {
    if (first !== draft.place) { draft.rooms = []; draft.tap = null; }
    draft.place = first;
    draft.also = rest;
  });
  $('allPlaces').hidden = !where.open;
  $('tapSpot').hidden = !can.includes('spot');
  const picture = draft.place && can.includes('spot') && FarmMap.picture(pinSpot(draft.rooms[0]), draft.place, draft.rooms[0]);
  $('tapSpot').replaceChildren(...(picture ? [picture, el('span', { textContent: 'Move the pin' })] : ['Tap the spot on the map']));
  $('tapSpot').classList.toggle('mini', !!picture);
  $('allPlaces').replaceChildren(el('option', { value: '', textContent: 'All places' }),
    ...[...places].sort((a, b) => a.name.localeCompare(b.name, undefined, { numeric: true })).filter(p => !pickedPlaces().includes(p.id)).map(p => el('option', { value: p.id, textContent: p.name })));
  $('allPlaces').onchange = e => { if (e.target.value) where.put([...(reopened === 'where' ? pickedPlaces() : []), e.target.value]); };

  const all = Places.roomsOf(draft.place).sort((a, b) => a.localeCompare(b));
  $('roomBox').hidden = $('roomNow').hidden = !all.length;
  const rooms = choices('room', all, draft.rooms, list => { if (list[0] !== draft.rooms[0]) draft.tap = null; draft.rooms = list; });
  if (rooms.open) $('room').append(button('Something else', () => { typing = true; showPlaces(); $('other').focus(); }, { hidden: typing }));
  $('otherBox').hidden = !rooms.open || !typing;
  $('useOther').onclick = () => {
    const text = $('other').value.trim();
    if (!text) return $('other').focus();
    $('other').value = '';
    rooms.put([...new Set([...draft.rooms, text])]);
  };
}
$('other').onkeydown = e => { if (e.key === 'Enter') { e.preventDefault(); $('useOther').click(); } };

/** One entry has one place and one listed room. Anything more, or typed by hand, is written in its note. */
function written() {
  const known = Places.roomsOf(draft.place), typed = $('other').value.trim();
  const rooms = typed && !$('otherBox').hidden ? [...draft.rooms, typed] : draft.rooms;
  const [first = '', ...more] = [...rooms].sort((a, b) => known.includes(b) - known.includes(a));
  const room = known.includes(first) ? first : '', also = [...more, ...(draft.also || []).map(placeName)];
  const { name, kind, plain } = REPORTS[draft.report], type = kind === 'Problem' && !plain ? name : '';   // the job says what type it is
  const text = [type, first && !room ? first : '', draft.note.trim()].filter(Boolean).join(': ');
  return { room, note: [text.replace(/([^.!?:])$/, also.length ? '$1.' : '$1'), also.length ? 'Also: ' + also.join(', ') : ''].filter(Boolean).join(' ') };
}
$('note').oninput = e => { draft.note = e.target.value; keepDraft(); if (note.startsWith('Add a')) say(''); };

const plainOf = group => usable(group).find(k => REPORTS[k].plain);
/** What it is, in one line. Opened: the two groups, and the kinds of this one. A kind folds it again. */
function showKinds() {
  const { group, name, plain } = REPORTS[draft.report], all = usable(group);
  $('kindNow').textContent = !plain ? name : all.length > 1 ? 'pick one' : name;
  $('groups').replaceChildren(...GROUPS.map(g => button(g, () => { if (g !== group) retype(plainOf(g)); }, { ariaPressed: String(g === group) })));
  $('kind').replaceChildren(...(all.length > 1 ? all : []).map(k => button(REPORTS[k].name, () => { $('kindBox').open = false; retype(k); }, { ariaPressed: String(k === draft.report) })));
  $('rankBox').hidden = draft.kind !== 'Problem' || !can.includes('report');
  $('fixed').hidden = draft.kind !== 'Problem' || !can.includes('fixed');
  $('rankNow').textContent = draft.rank;
  $('rankNow').classList.toggle('auto', draft.auto.includes('rank'));
  $('rank').replaceChildren(...RANKS.map(x => button(x, () => { draft.rank = x; mine('rank'); keepDraft(); $('rankBox').open = false; showKinds(); }, { ariaPressed: String(x === draft.rank) })));
}
function showShots() {
  const asked = steps();
  $('cardName').textContent = REPORTS[draft.report].group;
  const taken = p => el('figure', {}, el('img', { src: URL.createObjectURL(p.blob), alt: asked[p.step] || 'Photo' }),
    p.step !== undefined ? button('Retake', () => shoot(p.step), { className: 'quiet' }) : button('Remove', async () => { draft.photos = draft.photos.filter(x => x !== p); await keepDraft(); showShots(); }, { className: 'quiet' }));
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
  if (!draft.place) { say('Pick a place.'); $('whereFold').open = true; $('whereLabel').scrollIntoView({ block: 'center' }); return; }
  busy = true;
  tapped.textContent = 'Saving';
  try {
    await shrinking;
    if (!draft) return;
    if (draft.kind === 'Extinguisher' && !draft.photos.length) return say('Add a photo.');
    if (!draft.photos.length && !(can.includes('report') && draft.note.trim())) return say(can.includes('report') ? 'Add a photo or a few words.' : 'Add a photo.');
    if (draft.kind === 'Photo' && !draft.photos.length) draft.kind = 'Note';
    const words = written(), here = freshSpot(), ok = here && here.acc <= GOOD_FIX;
    // Something to fix, or an outlet, gets a pin even when nobody tapped the map: in its room, or where the phone is.
    const pin = fixed ? null : draft.tap || (['Problem', 'Outlet'].includes(draft.kind) && can.includes('spot') ? pinSpot(words.room) : null);
    const at = pin || (fixed && draft.tap) || (ok ? here : { lat: null, lng: null });
    const e = { ...draft, ...words, fixed, tap: pin, lat: at.lat, lng: at.lng, state: 'waiting' };
    if (e.kind === 'Extinguisher') localStorage.setItem('lastUnit', JSON.stringify({ place: e.place, at: Date.now() }));
    await Store.putEntry(e);
    await Store.del('draft');
    localStorage.setItem('used', JSON.stringify([e.place, ...JSON.parse(localStorage.getItem('used') || '[]').filter(x => x !== e.place)].slice(0, NEAR)));
    draft = null;
    note = '';
    lastSaved = e.id;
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
  if (draft?.photos.length || draft?.note.trim()) await Store.set('dropped', { draft: { ...draft, step: null }, at: Date.now() });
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
  if (!mine.photos.length && !mine.note.trim()) return drop(toMap);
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
  if (before && !left) { FarmMap.refresh(); Places.refresh(true); }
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
const NAMES = { list: 'Places', recent: 'My reports', feedback: 'Feedback', phones: 'Phones' };
function go(to) {
  view = { ...to, over: ['home', 'map'].includes(to.name) ? 0 : (view.over || 0) + 1 };
  history.pushState(view, '');
  note = '';
  said = false;
  $('feedbackBox').open = to.name === 'feedback';
  show(true);
  scrollTo(0, 0);
  show();
}
addEventListener('popstate', e => {
  if (left) { left = false; return; }
  if (placing) { left = true; FarmMap.cancel(); left = false; return; }
  if (draft) {
    if (snapping()) { draft.step = null; show(); }   // from the camera to the form
    else if (!draft.photos.length && !draft.note.trim()) return drop();    // nothing in it yet: back out
    history.pushState({ ...view, entry: true }, '');       // an unfinished report stays until it is saved or discarded
    return;
  }
  view = e.state || { name: 'home' };
  note = '';
  show(true);
  scrollTo(0, 0);
  show();
});
$('back').onclick = () => history.state ? history.back() : go({ name: 'home' });
/** Back to the map as it was left, however many cards lie on it. */
function toMap() {
  const n = (history.state?.over || 0) + (history.state?.entry ? 1 : 0);
  if (n) return history.go(-n);
  history.replaceState(view = { name: 'home' }, '');
  show();
}
const closeCard = () => { if (!busy) draft ? putAside() : toMap(); };
$('close').onclick = closeCard;
document.querySelector('main').onclick = e => { if (e.target === e.currentTarget && document.body.classList.contains('carded')) closeCard(); };   // the map beside the card

// ---------- the button and the menu ----------
for (const [id, to] of [['goList', 'list'], ['goRecent', 'recent'], ['goFeedback', 'feedback'], ['goPhones', 'phones']]) $(id).onclick = () => { FarmMap.menu(false); go({ name: to }); };
{
  // The round button slides wherever it is out of the way. Its spot is kept as a part of the screen, so it fits when the phone is turned.
  const take = $('take'), SIZE = 48, EDGE = 8, clamp = (v, most) => Math.max(EDGE, Math.min(most - SIZE - EDGE, v));
  let at = JSON.parse(localStorage.getItem('takeAt') || 'null') || [.94, .8], from = null, slid = 0;
  const put = () => { take.style.left = clamp(at[0] * innerWidth - SIZE / 2, innerWidth) + 'px'; take.style.top = clamp(at[1] * innerHeight - SIZE / 2, innerHeight) + 'px'; };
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
    put();
  });
  for (const kind of ['pointerup', 'pointercancel']) take.addEventListener(kind, () => {
    if (from?.moves) { slid = Date.now(); localStorage.setItem('takeAt', JSON.stringify(at)); }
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

document.addEventListener('visibilitychange', () => {
  if (!document.hidden) {
    if (!picking) touched = 0;                           // coming back from the phone's own camera is not a fresh start
    newest?.update().catch(() => {});
    renew(); begin(); send();
    if (snapping()) openCamera();
    return;
  }
  closeCamera();
  if (!draft && !document.body.classList.contains('full')) stopSpot();
});
navigator.serviceWorker?.addEventListener('message', refresh);
const unfinished = async () => (await Store.entries()).some(e => e.state === 'waiting') || (await Store.get('gone') || []).length || (await Store.get('said') || []).length;

// ---------- feedback, about whatever is on the screen ----------
const about = () => view.name === 'place' ? [view.room, placeName(view.place)].filter(Boolean).join(', ') : 'Fieldbook';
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
async function show(now) {
  if (draft || (now && Date.now() - asked > 400)) $('start').hidden = true;   // another page; not when the list only refreshes behind it
  if (!now || !have) {
    const [entries, trouble, link, dropped, aside] = await Promise.all([Store.entries(), Store.get('trouble'), Store.get('link'), Store.get('dropped'), Store.get('aside')]);
    entries.sort((a, b) => b.at - a.at);
    have = { entries, trouble, link, dropped, aside };
  }
  const { entries, trouble, link, dropped, aside } = have;
  const ready = link && places.length;
  const at = name => !draft && ready && view.name === name;
  const front = at('home') || at('map'), full = front && can.includes('map') || placing;
  $('home').hidden = !front;
  $('name').hidden = !at('home');
  const carded = draft ? !placing : ready && !front;
  $('back').hidden = !(at('map') || carded && !draft && view.over > 1);   // on a card opened from another card, one step back
  $('top').hidden = !carded && !full;
  if (carded && !draft) $('cardName').textContent = view.name === 'place' ? view.room || placeName(view.place) : NAMES[view.name];
  $('goList').hidden = !can.includes('work');
  $('goRecent').hidden = !entries.length;
  $('goFeedback').hidden = !can.includes('feedback');
  $('goPhones').hidden = !can.includes('phones');
  $('mapFold').hidden = !full;
  if (!full) $('views').hidden = !front;                   // with no map, the menu is simply the page
  else if (!document.body.classList.contains('full')) $('views').hidden = true;
  // A discarded report can come back: for a minute with a button on the map, and then for a while longer from the menu.
  const gone = dropped ? Date.now() - dropped.at : Infinity;
  $('undo').hidden = !(front && gone < 600000);
  $('resume').hidden = !(front && aside?.length);
  gone < 60000 ? $('says').append($('undo')) : $('setFold').before($('undo'));
  if (gone < 60000) setTimeout(refresh, 61000 - gone);
  $('draft').hidden = !draft || snapping() || placing;
  $('snapBox').hidden = !snapping();
  if (!snapping()) closeCamera();
  if (snapping()) {
    $('status').textContent = note;
    showSnap();
  } else if (draft) {
    showShots(); showPlaces(); showKinds();
    if (shown !== draft.id) { shown = draft.id; $('whereFold').open = !draft.place && draft.photos.length > 0; $('kindBox').open = $('rankBox').open = false; }
    if ($('note').value !== draft.note) $('note').value = draft.note;
    $('status').textContent = note;
  } else {
    const waiting = entries.filter(e => e.state === 'waiting').length;
    const last = entries.find(e => e.id === lastSaved);
    const lines = [];
    if (note) lines.push(note);
    if (!link) lines.push('This phone is not connected. Open your setup link.');
    else if (trouble) lines.push('This phone is no longer connected. Open your setup link again. Your entries are safe on this phone.');
    else if (!places.length) lines.push(navigator.onLine ? 'Connecting' : 'Connecting needs signal the first time.');
    if (last?.state === 'saved' && !last.told) { last.told = true; setTimeout(() => { if (lastSaved === last.id) { lastSaved = null; refresh(); } }, 10000); }   // it has been said for long enough
    if (last?.state === 'saved' && (front || at('place'))) lines.push(`${last.fixed ? 'Saved as done' : 'Saved'}. ${last.thing ? last.thing + ', ' : ''}${placeName(last.place)}${last.room ? ', ' + last.room : ''}`);
    if (waiting) lines.push(`${waiting > 1 ? waiting + ' reports' : 'Report'} safe on this phone, ${navigator.onLine ? 'sending' : 'sending when there is signal'}`);
    $('status').textContent = lines.join('\n');
  }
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
  if (full && !placing) at('home') ? FarmMap.whole() : FarmMap.show();   // now that everything else has made room for it
  if (at('list')) Places.list();
  if (at('place')) Places.page(view, entries);
  await saying();
  const open = new Set([...document.querySelectorAll('#recent details[open]')].map(d => d.dataset.id));
  $('recent').replaceChildren(...entries.slice(0, 20).map(e => {
    const state = { waiting: 'Waiting to send', saved: 'Saved', stuck: `Not saved: ${e.why}` }[e.state];
    const d = el('details', { open: open.has(e.id) }, el('summary', { textContent: `${placeName(e.place)}${e.room ? ', ' + e.room : ''}, ${e.date === day(new Date()) ? hour(e.at) : e.date}${e.state === 'saved' ? '' : ' (not sent yet)'}` }),
      el('div', {}, el('p', { textContent: `${e.kind}${e.thing ? ' ' + e.thing : ''}. ${state}` }), ...(e.note ? [el('p', { textContent: e.note })] : []),
        ...e.photos.filter(p => p.url).map((p, i, all) => el('a', { className: 'open', href: p.url, target: '_blank', rel: 'noopener', textContent: all.length > 1 ? `Open photo ${i + 1}` : 'Open photo' })),
        ...(e.state === 'stuck' ? [el('button', { type: 'button', textContent: 'Try again', onclick: async () => { await Store.putEntry({ ...e, state: 'waiting' }); send(); } })] : []),
        el('button', { type: 'button', className: 'quiet', textContent: 'Delete', onclick: ev => remove(e, ev.target) })));
    d.dataset.id = e.id;
    d.ontoggle = () => { if (d.open) document.querySelectorAll('#recent details[open]').forEach(o => { if (o !== d) o.open = false; }); };
    return d;
  }));
}

async function remove(e, button) {
  if (button.textContent !== 'Delete for good') { button.textContent = 'Delete for good'; return; }
  button.closest('details').hidden = true;
  if (e.id === lastSaved) lastSaved = null;
  await Store.set('gone', [...(await Store.get('gone') || []), e.id]);  // the server is told as soon as there is signal
  await Store.delEntry(e.id);
  await show();
  send();
}

// ---------- phones that are connected, for the owner only ----------
async function showPhones() {
  if (!$('phones').childElementCount) $('phones').textContent = 'Getting the list.';
  try {
    const { phones } = await Server.call('phones');
    $('phones').replaceChildren(...phones.map(x => el('details', {}, el('summary', { textContent: [x.who, x.kind].filter(Boolean).join(', ') + (x.mine ? ' (this one)' : '') }),
      el('p', { textContent: x.at > 1e6 ? `Connected ${day(new Date(x.at))}` : 'Connected' }),
      ...(x.mine ? [] : [el('button', { type: 'button', textContent: 'Cut off this phone', onclick: async e => {
        if (e.target.textContent !== 'Yes, cut it off') { e.target.textContent = 'Yes, cut it off'; return; }
        try { await Server.call('cut', { id: x.id }); await showPhones(); } catch (err) { e.target.textContent = err.stop ? err.message : 'No answer. Try again.'; }
      } })]))));
  } catch (err) { $('phones').textContent = err.stop ? err.message : 'This needs signal.'; }
}
const kindOfPhone = () => /iPhone|iPad/.test(navigator.userAgent) ? 'iPhone' : /Android/.test(navigator.userAgent) ? 'Android' : 'Computer';

// ---------- starting ----------
async function connect() {
  const m = location.hash.match(/s=([\w-]{20,})(?:&i=([0-9a-f]{32}))?(?:&k=([0-9a-f]{32}))?/);
  if (m?.[3]) {                                            // brought along from the page's old address, already connected
    if (!await Store.get('link')) await Store.set('link', { server: m[1], key: m[3], connected: true });
    history.replaceState(null, '', location.pathname);
  } else if (m) {
    const link = await Store.get('link');
    // Same link again: keep the key, so a reply lost to weak signal can't lock this phone out.
    if (!link || link.server !== m[1] || await Store.get('trouble')) {
      await Store.set('link', { server: m[1], key: link?.server === m[1] ? link.key : hex(16), code: m[2], connected: false });
      await Store.del('trouble');
    }
    // On an iPhone the Home Screen icon starts with empty storage, so there the address keeps the link for the icon to use.
    if (/iPhone|iPad/.test(navigator.userAgent) || (navigator.maxTouchPoints > 1 && /Mac/.test(navigator.userAgent))) document.querySelector('link[rel=manifest]').remove();
    else history.replaceState(null, '', location.pathname);
  }
}
let beginning = null;
const begin = () => beginning ||= (async () => {
  const link = await Store.get('link');
  if (!link) return;
  try {
    const out = await Server.call(link.connected ? 'places' : 'connect', link.connected ? {} : { code: link.code, kind: kindOfPhone() }, 45000);
    if (out.places.length) { places = out.places; await Store.set('places', places); }
    can = out.can || []; await Store.set('can', can);
    if (can.includes('report') && localStorage.getItem('copied') !== day(new Date())) Server.call('backup', {}, 120000).then(() => localStorage.setItem('copied', day(new Date())), () => {});   // the first phone of the day has the sheets copied
    Places.refresh();
    if (!link.connected) { await Store.set('link', { ...link, connected: true }); note = ''; }
  } catch (err) {
    if (err.code === 'closed') note = 'This setup link has closed. Ask for a new one.';
    else if (err.code === 'key') await Store.set('trouble', 'key');
    else if (!places.length) note = navigator.onLine ? 'No answer yet. Trying again.' : '';
  }
  if (!draft) await show();
})().finally(() => {
  beginning = null;
  if (!places.length) setTimeout(begin, 8000);
});

addEventListener('DOMContentLoaded', async () => {    // once map.js and places.js are here too
  await connect();
  places = await Store.get('places') || [];
  can = await Store.get('can') || [];
  draft = await Store.get('draft') || null;
  if (draft) {                                             // maybe begun on a version before this one
    draft.rooms ||= draft.room ? [draft.room] : [];
    draft = { ...fresh(), report: draft.guided ? 'extinguisher' : { Outlet: 'outlet', Photo: 'note' }[draft.kind] || 'blank', auto: [], ...draft, step: draft.step ?? null };
    draft = known(draft);
  }
  await Places.load();
  if (navigator.permissions) navigator.permissions.query({ name: 'geolocation' }).then(p => { if (p.state === 'granted') findSpot(); }).catch(() => {});
  await show();
  await takeShared();
  navigator.serviceWorker?.register('sw.js', { updateViaCache: 'none' }).then(r => { newest = r; }).catch(() => {});
  navigator.storage?.persist?.().catch(() => {});
  begin();
  send();
});
