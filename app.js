const $ = id => document.getElementById(id);
const KINDS = ['Photo', 'Problem', 'Work done', 'Outlet'];   // Outlet needs the server that knows spots
const STEPS = ['Place in room', 'Close up of tank', 'Close up of label'];   // the photos of an extinguisher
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
    if (draft && !draft.place && !$('draft').hidden) { if (draft.guided) draft.place = guessPlace(); showPlaces(); }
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

const fresh = (more = {}) => { const now = new Date(); return { id: hex(4), at: now.getTime(), date: day(now), place: null, also: [], rooms: [], kind: 'Photo', note: '', photos: [], ...more }; };
const start = more => { reopened = ''; placing = false; typing = false; $('other').value = ''; return fresh(more); };
async function addPhoto(file) {
  const now = new Date();
  const photo = { blob: file, taken: `${day(now)} ${clock(now)}` };     // shown and kept as it is; made smaller meanwhile
  draft ||= start(aim ? { ...aim, kind: 'Problem' } : {});
  aim = null;
  if (snapping()) {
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
      if (!mine.guided && !mine.photos.length) await drop(); else { if (photo.step !== undefined) mine.step = photo.step; await keepDraft(); await show(); }
      say(err.message);
    }
  });
}
let shrinking = Promise.resolve();       // Save waits for this
let aim = null;                         // the place a report was started from
$('take').onclick = () => { aim = null; $('camera').click(); };
const more = el('button', { id: 'more', type: 'button', textContent: '+', ariaLabel: 'Add photo', onclick: () => $('take').click() });
$('camera').onchange = async () => {
  const file = $('camera').files[0];
  $('camera').value = '';
  if (file) await addPhoto(file).catch(err => say(err.message));
};

// ---------- an extinguisher: three photos in a row, with the camera inside the page ----------
let film = null, filming = null;       // the camera while it is on; the promise while it starts
const snapping = () => !!draft?.guided && draft.step !== null;

$('unit').onclick = async () => {
  draft = start({ kind: 'Extinguisher', guided: true, step: 0, seen: 0 });
  findSpot();
  await show();
};
function nextStep() {                  // after a retake, go straight back to the three photos
  draft.seen = Math.max(draft.seen, draft.step + 1);
  draft.step = draft.seen < STEPS.length ? draft.seen : null;
  if (draft.step === null && !draft.place) draft.place = guessPlace();
  scrollTo(0, 0);
}
/** The building we are in, or null when two are about equally close. Going round one building, it stays with that one. */
function guessPlace() {
  const here = freshSpot();
  if (!here || here.acc > GOOD_FIX) return null;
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
$('skip').onclick = async () => {
  nextStep();
  if (draft.step === null && !draft.photos.length) return drop();
  await keepDraft();
  await show();
};
$('cancel').onclick = async () => {      // stops a retake; before that, it throws the photos away
  if (draft.seen >= STEPS.length) { draft.step = null; return show(); }
  if (!busy) drop();
};
async function showSnap() {
  $('snapTitle').textContent = STEPS[draft.step];
  $('snapCount').textContent = `Photo ${draft.step + 1} of ${STEPS.length}`;
  $('skip').hidden = !!draft.photos.find(p => p.step === draft.step);
  await openCamera();
  $('film').play().catch(() => {});
}
const keepDraft = () => Store.set('draft', draft);

// ---------- filling it in ----------
// Places and rooms work the same: tap one and the others go away. Change brings them back, Add another keeps both.
let reopened = '', typing = false;       // the list that Change or Add another opened again; "Something else" is open
const button = (text, onclick, more = {}) => el('button', { type: 'button', textContent: text, onclick, ...more });

/** All of them, the picked ones first. A tap picks one and folds the list; Add another keeps both. */
function choices(name, all, picked, set) {
  const fold = $(name).closest('details'), adding = reopened === name;
  const put = list => { reopened = ''; typing = false; set(list); keepDraft(); showPlaces(); fold.open = !list.length; if (note === 'Pick a place.') say(''); };
  $(name).replaceChildren(
    ...[...picked, ...all.filter(x => !picked.includes(x))].map(x => button(name === 'where' ? placeName(x) : x,
      () => put(picked.includes(x) ? picked.filter(y => y !== x) : adding ? [...picked, x] : [x]), { ariaPressed: String(picked.includes(x)) })),
    ...(picked.length && !adding ? [button('Add another', () => { reopened = name; showPlaces(); }, { className: 'quiet' })] : []));
  $(name + 'Now').textContent = picked.map(x => name === 'where' ? placeName(x) : x).join(', ') || (name === 'where' ? 'Pick a place' : 'Pick a room');
  return { open: true, put };
}

// Tapping the spot on the map fills in the place and the room too.
let placing = false, left = false;        // left: the step back of the map is taken
$('tapSpot').onclick = async () => {
  placing = true;
  history.pushState(view, '');                           // so the phone's back button returns to the entry
  await show();
  scrollTo(0, 0);
  FarmMap.aim(draft, async got => {
    placing = false;
    if (!left) { left = true; history.back(); }
    if (got) {
      if (got.place && got.place !== draft.place) { draft.place = got.place; draft.also = []; draft.rooms = []; }
      if (got.room && !draft.rooms.includes(got.room)) draft.rooms = [got.room];
      draft.tap = got.at;
      reopened = '';
      await keepDraft();
    }
    await show();
    $('whereLabel').scrollIntoView({ block: 'start' });
  });
};
const pickedPlaces = () => draft.place ? [draft.place, ...(draft.also || [])] : [];
function showPlaces() {
  const here = freshSpot();
  const used = JSON.parse(localStorage.getItem('used') || '[]');
  const order = here
    ? places.filter(p => p.lat !== null && p.type !== 'Area').map(p => [metres(here, p), p]).sort((a, b) => a[0] - b[0]).map(x => x[1])
    : [...used.map(id => places.find(p => p.id === id)).filter(Boolean), ...places.filter(p => !used.includes(p.id))];
  const top = order.filter(p => !draft.guided || !here || p.type === 'Building').slice(0, draft.guided ? 4 : NEAR).map(p => p.id);
  const where = choices('where', top, pickedPlaces(), ([first = null, ...rest]) => {
    if (first !== draft.place) { draft.rooms = []; draft.tap = null; }
    draft.place = first;
    draft.also = rest;
  });
  $('allPlaces').hidden = !where.open;
  $('tapSpot').hidden = !can.includes('spot');
  $('tapSpot').textContent = draft.tap ? '✓ Spot is on the map' : 'Tap the spot on the map';
  $('allPlaces').replaceChildren(el('option', { value: '', textContent: 'All places' }),
    ...[...places].sort((a, b) => a.name.localeCompare(b.name, undefined, { numeric: true })).filter(p => !pickedPlaces().includes(p.id)).map(p => el('option', { value: p.id, textContent: p.name })));
  $('allPlaces').onchange = e => { if (e.target.value) where.put([...pickedPlaces(), e.target.value]); };

  const all = Places.roomsOf(draft.place).sort((a, b) => a.localeCompare(b));
  $('roomBox').hidden = !all.length;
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
  const text = (first && !room ? first + ': ' : '') + draft.note.trim();
  return { room, note: [text.replace(/([^.!?:])$/, also.length ? '$1.' : '$1'), also.length ? 'Also: ' + also.join(', ') : ''].filter(Boolean).join(' ') };
}
$('note').oninput = e => { draft.note = e.target.value; keepDraft(); };

function showKinds() {
  $('kindBox').hidden = !!draft.guided;
  $('kind').replaceChildren(...KINDS.filter(k => k !== 'Outlet' || can.includes('spot')).map(k => el('button', { type: 'button', textContent: k, ariaPressed: String(k === draft.kind),
    onclick: () => { draft.kind = k; keepDraft(); showKinds(); $('kindBox').open = false; } })));
  $('kindNow').textContent = draft.kind;
}
function showShots() {
  $('shots').className = draft.guided ? 'three' : '';
  document.querySelectorAll('#shots img').forEach(i => URL.revokeObjectURL(i.src));
  $('shots').replaceChildren(...draft.photos.map((p, i) => el('figure', {},
    el('img', { src: URL.createObjectURL(p.blob), alt: STEPS[p.step] || `Photo ${i + 1}` }),
    ...(p.step !== undefined ? [el('button', { className: 'quiet', type: 'button', textContent: 'Retake', onclick: () => { draft.step = p.step; show(); } })] : draft.photos.length > 1 ? [el('button', { className: 'quiet', type: 'button', textContent: 'Remove', onclick: async () => { draft.photos.splice(i, 1); await keepDraft(); showShots(); } })] : []))), more);
}

$('save').onclick = async () => {
  if (busy) return;
  if (!draft.place) { say('Pick a place.'); $('whereFold').open = true; $('whereLabel').scrollIntoView({ block: 'center' }); return; }
  busy = true;
  $('save').textContent = 'Saving';
  try {
    await shrinking;
    if (!draft?.photos.length) return;
    const here = freshSpot(), ok = here && here.acc <= GOOD_FIX;
    const e = { ...draft, ...written(), lat: draft.tap ? draft.tap.lat : ok ? here.lat : null, lng: draft.tap ? draft.tap.lng : ok ? here.lng : null, state: 'waiting' };
    if (e.guided) localStorage.setItem('lastUnit', JSON.stringify({ place: e.place, at: Date.now() }));
    await Store.putEntry(e);
    await Store.del('draft');
    localStorage.setItem('used', JSON.stringify([e.place, ...JSON.parse(localStorage.getItem('used') || '[]').filter(x => x !== e.place)].slice(0, NEAR)));
    draft = null;
    lastSaved = e.id;
    stopSpot();
    show();
    scrollTo(0, 0);
    send();
  } catch { say('The phone could not keep this entry. It may be out of space. Nothing was lost: try Save again.'); }
  finally { busy = false; $('save').textContent = 'Save'; }
};
/** Throws the open entry away. Its photos stay on the phone for a while, so one tap brings them back. */
async function drop() {
  if (draft?.photos.length) await Store.set('dropped', { draft, at: Date.now() });
  draft = null;
  await Store.del('draft');
  stopSpot();
  note = '';
  await show();
}
$('discard').onclick = () => { if (!busy) drop(); };
$('undo').onclick = async () => {
  const old = await Store.get('dropped');
  if (!old || draft) return;
  draft = old.draft;
  await keepDraft();
  await Store.del('dropped');
  findSpot();
  await show();
};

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
let view = history.state || { name: 'home' };            // home, map, list, or one place (and maybe one of its rooms)
function go(to) {
  view = to;
  history.pushState(to, '');
  note = '';
  said = false;
  $('feedbackBox').open = false;
  show(true);
  scrollTo(0, 0);
  show();
}
addEventListener('popstate', e => {
  if (left) { left = false; return; }
  if (placing) { left = true; FarmMap.cancel(); left = false; return; }
  if (draft) { history.pushState(view, ''); return; }    // an unfinished entry stays until it is saved or discarded
  view = e.state || { name: 'home' };
  note = '';
  show(true);
  scrollTo(0, 0);
  show();
});
$('back').onclick = () => history.state ? history.back() : go({ name: 'home' });
$('goMap').onclick = () => go({ name: 'map' });
$('placesFold').ontoggle = () => { if ($('placesFold').open) Places.list(); };

// ---------- staying up to date ----------
// A new version shows by itself: on opening or coming back, and else as soon as the front page has been left alone for a moment.
// Never under a finger, an open entry, or a photo on its way.
let newest = null, arrived = false, touched = 0, picking = false;
const resting = () => view.name === 'home' && Date.now() - touched > 3000 && !document.querySelector('main details[open]');
const renew = () => { if (arrived && !picking && !draft && !busy && !document.hidden && (!touched || resting())) { arrived = false; location.reload(); } };
for (const kind of ['pointerdown', 'pointermove', 'keydown']) addEventListener(kind, () => { touched = Date.now(); }, true);
setInterval(renew, 1000);
setInterval(() => { if (!document.hidden) newest?.update().catch(() => {}); }, 120000);
$('camera').addEventListener('click', () => { picking = true; touched = Date.now(); });
for (const kind of ['change', 'cancel']) $('camera').addEventListener(kind, () => { picking = false; });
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
  if (!draft && view.name !== 'map') stopSpot();
});
navigator.serviceWorker?.addEventListener('message', refresh);
const unfinished = async () => (await Store.entries()).some(e => e.state === 'waiting') || (await Store.get('gone') || []).length || (await Store.get('said') || []).length;

// ---------- feedback, about whatever is on the screen ----------
const about = () => view.name === 'place' ? [view.room, placeName(view.place)].filter(Boolean).join(', ') : 'Front';
$('words').value = localStorage.getItem('words') || '';    // half-written words survive a closed page
$('words').oninput = e => { localStorage.setItem('words', e.target.value); $('wordsSay').textContent = ''; };
$('sendWords').onclick = async () => {
  const text = $('words').value.trim();
  if (!text) return $('words').focus();
  await Store.set('said', [...(await Store.get('said') || []), { id: hex(4), date: day(new Date()), about: about(), text }]);
  $('words').value = '';
  localStorage.removeItem('words');
  $('feedbackBox').open = false;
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
  if (!now || !have) {
    const [entries, trouble, link, dropped] = await Promise.all([Store.entries(), Store.get('trouble'), Store.get('link'), Store.get('dropped')]);
    entries.sort((a, b) => b.at - a.at);
    have = { entries, trouble, link, dropped };
  }
  const { entries, trouble, link, dropped } = have;
  const ready = link && places.length;
  const at = name => !draft && ready && view.name === name;
  $('home').hidden = !at('home');
  $('placesFold').hidden = !can.includes('work');
  $('back').hidden = !!draft || !ready || view.name === 'home';
  $('version').hidden = !at('home');
  $('unit').hidden = !can.includes('extinguisher');
  $('undo').hidden = !(at('home') && dropped && Date.now() - dropped.at < 600000);
  $('draft').hidden = !draft || snapping() || placing;
  $('snapBox').hidden = !snapping();
  if (!snapping()) closeCamera();
  if (snapping()) {
    $('status').textContent = note;
    showSnap();
  } else if (draft) {
    showShots(); showPlaces(); showKinds();
    if (shown !== draft.id) { shown = draft.id; $('whereFold').open = !draft.place; $('roomBox').open = $('kindBox').open = false; }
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
    if (last?.state === 'saved' && !at('map')) lines.push(`Saved. ${last.thing ? last.thing + ', ' : ''}${placeName(last.place)}${last.room ? ', ' + last.room : ''}, ${hour(last.at)}`);
    if (waiting) lines.push(`${waiting} waiting to send. Kept on this phone.`);
    $('status').textContent = lines.join('\n');
  }
  const full = at('map') || placing, front = !full && at('home') && can.includes('map');
  $('mapBox').hidden = !full && !front;
  document.body.classList.toggle('full', full);            // the map fills the screen
  document.body.classList.toggle('front', front);          // the same map, on top of the front page
  $('placeBox').hidden = !at('place');
  $('feedbackBox').hidden = !can.includes('feedback') || !(at('home') || at('place'));
  $('recentBox').hidden = !at('home') && ready || !!draft || !entries.length;
  if (at('map')) FarmMap.show();                           // now that everything else has made room for it
  else if (front) FarmMap.front();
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

// ---------- starting ----------
async function connect() {
  const m = location.hash.match(/s=([\w-]{20,})(?:&i=([0-9a-f]{32}))?/);
  if (m) {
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
    const out = await Server.call(link.connected ? 'places' : 'connect', link.connected ? {} : { code: link.code }, 45000);
    if (out.places.length) { places = out.places; await Store.set('places', places); }
    can = out.can || []; await Store.set('can', can);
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
  if (draft) draft.rooms ||= draft.room ? [draft.room] : [];   // begun on the version before this one
  await Places.load();
  if (navigator.permissions) navigator.permissions.query({ name: 'geolocation' }).then(p => { if (p.state === 'granted') findSpot(); }).catch(() => {});
  await show();
  navigator.serviceWorker?.register('sw.js', { updateViaCache: 'none' }).then(r => { newest = r; }).catch(() => {});
  navigator.storage?.persist?.().catch(() => {});
  begin();
  send();
});
