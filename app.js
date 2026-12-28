const $ = id => document.getElementById(id);
const KINDS = ['Photo', 'Problem', 'Work done', 'Extinguisher'];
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
    if (draft && !draft.place && !$('draft').hidden) showPlaces();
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

$('take').onclick = $('more').onclick = () => $('camera').click();
$('camera').onchange = async () => {
  const file = $('camera').files[0];
  $('camera').value = '';
  if (!file) return;
  const now = new Date();
  try {
    const blob = await shrink(file);
    draft ||= { id: hex(4), at: now.getTime(), date: day(now), place: null, kind: 'Photo', note: '', photos: [] };
    draft.photos.push({ blob, taken: `${day(now)} ${clock(now)}` });
    await keepDraft();            // on the phone before anything else can go wrong
    note = '';
    findSpot();
    show();
  } catch (err) { say(err.message); }
};
const keepDraft = () => Store.set('draft', draft);

// ---------- filling it in ----------
function showPlaces() {
  const here = freshSpot();
  const used = JSON.parse(localStorage.getItem('used') || '[]');
  const order = here
    ? places.filter(p => p.lat !== null).map(p => [metres(here, p), p]).sort((a, b) => a[0] - b[0]).map(x => x[1])
    : [...used.map(id => places.find(p => p.id === id)).filter(Boolean), ...places.filter(p => !used.includes(p.id))];
  const top = order.slice(0, NEAR);
  const chosen = places.find(p => p.id === draft.place);
  if (chosen && !top.includes(chosen)) top.unshift(chosen);
  $('where').replaceChildren(...top.map(p => el('button', { type: 'button', textContent: p.name, ariaPressed: String(p.id === draft.place), onclick: () => pick(p.id) })));
  $('allPlaces').replaceChildren(el('option', { value: '', textContent: 'All places' }),
    ...[...places].sort((a, b) => a.name.localeCompare(b.name, undefined, { numeric: true })).map(p => el('option', { value: p.id, textContent: p.name })));
}
function pick(id) {
  draft.place = id;
  keepDraft();
  showPlaces();
  if ($('status').textContent === 'Pick a place.') say('');
}
$('allPlaces').onchange = e => { if (e.target.value) pick(e.target.value); };
$('note').oninput = e => { draft.note = e.target.value; keepDraft(); };

function showKinds() {
  $('noteLabel').textContent = draft.kind === 'Extinguisher' ? 'Exact spot' : 'Notes';
  $('kind').replaceChildren(...KINDS.filter(k => k !== 'Extinguisher' || can.includes('extinguisher')).map(k => el('button', { type: 'button', textContent: k, ariaPressed: String(k === draft.kind),
    onclick: () => { draft.kind = k; keepDraft(); showKinds(); } })));
}
function showShots() {
  document.querySelectorAll('#shots img').forEach(i => URL.revokeObjectURL(i.src));
  $('shots').replaceChildren(...draft.photos.map((p, i) => el('figure', {},
    el('img', { src: URL.createObjectURL(p.blob), alt: `Photo ${i + 1}` }),
    ...(draft.photos.length > 1 ? [el('button', { className: 'quiet', type: 'button', textContent: 'Remove', onclick: async () => { draft.photos.splice(i, 1); await keepDraft(); showShots(); } })] : []))));
}

$('save').onclick = async () => {
  if (busy) return;
  if (!draft.place) { say('Pick a place.'); $('whereLabel').scrollIntoView({ block: 'center' }); return; }
  busy = true;
  try {
    const here = freshSpot(), ok = here && here.acc <= GOOD_FIX;
    const e = { ...draft, note: draft.note.trim(), lat: ok ? here.lat : null, lng: ok ? here.lng : null, state: 'waiting' };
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
  finally { busy = false; }
};
$('discard').onclick = async () => {
  if ($('discard').textContent !== 'Discard for good') { $('discard').textContent = 'Discard for good'; return; }
  draft = null;
  await Store.del('draft');
  stopSpot();
  note = '';
  show();
};

// ---------- sending ----------
const refresh = () => draft ? null : show();   // never redraw under somebody filling in an entry
async function send() {
  const before = await unfinished();
  const left = await Sender.run(refresh).catch(() => 1);
  if (before && !left) FarmMap.refresh();
  await refresh();
  if (left) (await navigator.serviceWorker?.ready.catch(() => null))?.sync?.register('send').catch(() => {});
}
setInterval(async () => { if (!document.hidden && await unfinished()) send(); }, 20000);
addEventListener('online', send);
document.addEventListener('visibilitychange', () => { if (!document.hidden) { begin(); send(); } else if (!draft && !$('mapBox').open) stopSpot(); });
navigator.serviceWorker?.addEventListener('message', refresh);
const unfinished = async () => (await Store.entries()).some(e => e.state === 'waiting') || (await Store.get('gone') || []).length;

// ---------- what the screen shows ----------
const say = t => { note = t; $('status').textContent = t; };

async function show() {
  const [entries, trouble, link] = await Promise.all([Store.entries(), Store.get('trouble'), Store.get('link')]);
  entries.sort((a, b) => b.at - a.at);
  const ready = link && places.length;
  $('home').hidden = !!draft || !ready;
  $('draft').hidden = !draft;
  if (draft) {
    showShots(); showPlaces(); showKinds();
    if ($('note').value !== draft.note) $('note').value = draft.note;
    $('discard').textContent = 'Discard';
    $('status').textContent = note;
  } else {
    const waiting = entries.filter(e => e.state === 'waiting').length;
    const last = entries.find(e => e.id === lastSaved);
    const lines = [];
    if (note) lines.push(note);
    if (!link) lines.push('This phone is not connected. Open your setup link.');
    else if (trouble) lines.push('This phone is no longer connected. Open your setup link again. Your entries are safe on this phone.');
    else if (!places.length) lines.push(navigator.onLine ? 'Connecting' : 'Connecting needs signal the first time.');
    if (last?.state === 'saved') lines.push(`Saved. ${last.thing ? last.thing + ', ' : ''}${placeName(last.place)}, ${hour(last.at)}`);
    if (waiting) lines.push(`${waiting} waiting to send. Kept on this phone.`);
    $('status').textContent = lines.join('\n');
  }
  $('mapBox').hidden = !!draft || !ready || !can.includes('map');
  $('recentBox').hidden = !!draft || !entries.length;
  const open = new Set([...document.querySelectorAll('#recent details[open]')].map(d => d.dataset.id));
  $('recent').replaceChildren(...entries.slice(0, 20).map(e => {
    const state = { waiting: 'Waiting to send', saved: 'Saved', stuck: `Not saved: ${e.why}` }[e.state];
    const d = el('details', { open: open.has(e.id) }, el('summary', { textContent: `${placeName(e.place)}, ${e.date === day(new Date()) ? hour(e.at) : e.date}${e.state === 'saved' ? '' : ' (not sent yet)'}` }),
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
  if (e.id === lastSaved) lastSaved = null;
  await Store.set('gone', [...(await Store.get('gone') || []), e.id]);  // the server is told as soon as there is signal
  await Store.delEntry(e.id);
  await show();
  send();
}

// ---------- starting ----------
async function connect() {
  const m = location.hash.match(/s=([\w-]{20,})/);
  if (m) {
    const link = await Store.get('link');
    // Same link again: keep the key, so a reply lost to weak signal can't lock this phone out.
    if (!link || link.server !== m[1] || await Store.get('trouble')) {
      await Store.set('link', { server: m[1], key: link?.server === m[1] ? link.key : hex(16), connected: false });
      await Store.del('trouble');
    }
    history.replaceState(null, '', location.pathname);
  }
}
let beginning = null;
const begin = () => beginning ||= (async () => {
  const link = await Store.get('link');
  if (!link) return;
  try {
    const out = await Server.call(link.connected ? 'places' : 'connect', {}, 45000);
    if (out.places.length) { places = out.places; await Store.set('places', places); }
    can = out.can || []; await Store.set('can', can);
    if (draft) showKinds();   // a photo taken before the answer came still gets every button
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

(async () => {
  await connect();
  places = await Store.get('places') || [];
  can = await Store.get('can') || [];
  draft = await Store.get('draft') || null;
  if (navigator.permissions) navigator.permissions.query({ name: 'geolocation' }).then(p => { if (p.state === 'granted') findSpot(); }).catch(() => {});
  await show();
  navigator.serviceWorker?.register('sw.js', { updateViaCache: 'none' }).catch(() => {});
  navigator.storage?.persist?.().catch(() => {});
  begin();
  send();
})();
