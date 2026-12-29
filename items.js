// What the farm owns, from the Inventory sheet: by place, then room and spot, or found by typing.
const Items = (() => {
  const STATES = { all: 'All', repair: 'Needs repair' };
  const CONDITIONS = ['Good', 'Needs repair', 'Replace', 'Discard'];   // as in the sheet
  let only = 'all', open = [], drawn = '', went = null, doing = null;     // doing: the item that is being moved or edited, with what they filled in

  /** The name without what stands in brackets behind it. The whole name is inside the row. */
  const short = i => i.name.replace(/\s*\([^()]*\)\s*$/, '') || i.name;
  /** "8. Parking bays" is a number from the plan of the garage. Only the words say something. */
  const spot = i => i.zone.replace(/^\d+\.\s*/, '');
  const key = i => 'item ' + (i.id || [i.area, i.sub, i.name, i.zone, i.model].join('|'));
  const broken = i => /repair|broken/i.test(i.state);
  const placeOf = i => Places.placeOf(i), roomOf = i => i.sub === 'General' || i.sub === placeOf(i)?.sub ? '' : i.sub;
  const where = i => [roomOf(i), placeOf(i)?.name || i.area].filter(Boolean).join(', ');
  const inOrder = (a, b) => a.localeCompare(b, undefined, { numeric: true });

  // ---------- moving an item and changing what is written about it ----------
  const named = (text, field) => el('label', {}, text, field);
  const select = (list, now, onchange) => el('select', { onchange: e => onchange(e.target.value) }, ...list.map(([value, text]) => el('option', { value, textContent: text, selected: value === now })));
  const FIELDS = { move: ['where', 'zone'], edit: ['name', 'state', 'many', 'model', 'note'] };
  const begin = (i, how) => { const now = { id: i.id, how, place: placeOf(i)?.id || '', room: Places.roomsOf(placeOf(i)?.id).includes(i.sub) ? i.sub : '', name: i.name, zone: i.zone, state: i.state, many: i.many, model: i.model, note: i.note }; return { ...now, was: now }; };
  function form(i, close) {
    const box = el('div', { className: 'update' }), p = () => places.find(p => p.id === doing.place), sub = () => doing.room || p()?.sub || '';
    const says = el('p', { role: 'status' }), typed = (field, k, more) => Object.assign(field, { value: doing[k], oninput: () => { doing[k] = field.value; says.textContent = ''; }, ...more });
    const draw = () => {
      const rooms = Places.roomsOf(doing.place), zones = p() ? [...new Set([...Places.zones(p().area, sub()), ...(doing.zone ? [doing.zone] : [])])] : [];
      box.replaceChildren(...(doing.how === 'move' ? [
        named('Place', select([...(p() ? [] : [['', 'Pick a place']]), ...[...places].sort((a, b) => inOrder(a.name, b.name)).map(p => [p.id, p.name])], doing.place, v => { Object.assign(doing, { place: v, room: '', zone: '' }); draw(); })),
        ...(rooms.length ? [named('Room', select([['', 'No room'], ...rooms.map(r => [r, r])], doing.room, v => { Object.assign(doing, { room: v, zone: '' }); draw(); }))] : []),
        ...(zones.length ? [named('Spot', select([['', 'No spot'], ...zones.map(z => [z, spot({ zone: z })])], doing.zone, v => { doing.zone = v; }))] : []),
      ] : [
        named('Name', typed(el('input', { maxLength: 200, autocomplete: 'off' }), 'name')),
        el('div', { className: 'choices', role: 'group', ariaLabel: 'Condition' }, ...CONDITIONS.map(c => button(c, () => { doing.state = c; draw(); }, { ariaPressed: String(doing.state === c) }))),
        named('How many', typed(el('input', { maxLength: 40, autocomplete: 'off' }), 'many')),
        named('Model and serial', typed(el('input', { maxLength: 500, autocomplete: 'off' }), 'model')),
        named('Note', typed(el('textarea', { rows: 3, maxLength: 5000 }), 'note')),
      ]), says, el('div', { className: 'acts' }, button('Save', () => save(i, says), { className: 'main' }), button('Cancel', () => { doing = null; close(); }, { className: 'quiet' })));
    };
    draw();
    return box;
  }
  const late = i => !!i.id && (have?.updates || []).some(u => u.action === 'item' && !u.why && u.id === i.id);
  /** Shows at once, and waits on the phone until there is signal. */
  async function save(i, says) {
    if (!doing) return;
    const { was, how, id, ...now } = doing, p = places.find(p => p.id === now.place), same = k => k === 'where' ? now.place === was.place && now.room === was.room : now[k].trim() === was[k].trim();
    if (!p && how === 'move') { says.textContent = 'Pick a place.'; return; }
    if (!now.name.trim()) { says.textContent = 'It needs a name.'; return; }
    const fields = FIELDS[how].filter(k => !same(k)), sheet = Object.fromEntries(fields.filter(k => k !== 'where').map(k => [k, now[k].trim()]));
    let moved = '';
    doing = null;
    if (fields.length) {
      const u = { action: 'item', edit: hex(4), id, at: Date.now(), fields, place: now.place, room: now.room, ...sheet, called: short(i), now: { ...sheet, ...(fields.includes('where') && { area: p.area, sub: now.room || p.sub }) } };
      await Store.set('updates', [...(await Store.get('updates') || []), u]);
      await Places.applyItem(u);
      if (fields.includes('where')) {
        const to = { ...i, area: p.area, sub: now.room || p.sub };
        went = { at: view.place, says: `${short(i)} is now in ${where(to)}.` };
        open = [...open, 'at ' + (placeOf(to)?.name || to.area)];   // the list opens where it went
        moved = view.name === 'items' && key(i);
      }
    }
    document.activeElement?.blur?.();
    drawn = '';
    await show();
    if (moved) [...$('items').querySelectorAll('.mine')].find(d => d.dataset.key === moved)?.scrollIntoView({ block: 'nearest' });
    send();
  }
  /** What the server turned down. It says why until they have seen it. */
  const refused = which => (have?.updates || []).filter(u => u.action === 'item' && u.why && which(u.id)).map(u => el('div', { className: 'refused' }, el('p', { textContent: `${u.called}: change not saved. ${u.why}` }),
    button('OK', async () => { await Store.set('updates', (await Store.get('updates') || []).filter(x => x.edit !== u.edit)); drawn = ''; show(); }, { className: 'quiet' })));
  /** A new item is a report, so its photos and a weak signal are taken care of. */
  /** On the page of a place, what just went elsewhere is gone from the list. */
  const news = () => went?.at && went.at === view.place ? [el('p', { textContent: went.says })] : [];
  const adder = at => can.includes('stock') ? [button('Add an item', () => newReport('item', at))] : [];

  /** One item. "far" when the list does not say where it is. */
  function row(i, far) {
    const name = short(i), fact = (title, text) => text ? [el('dt', { textContent: title }), el('dd', { textContent: text })] : [], place = placeOf(i), turned = refused(id => id === i.id);
    const small = [far && where(i), i.state !== 'Good' && i.state, late(i) ? 'change not sent yet' : turned.length && 'change not saved'].filter(Boolean).join(', ');
    const d = el('details', { className: 'mine' }, el('summary', {}, el('div', { className: 'what' }, el('b', { textContent: name }), ...(small ? [el('small', { textContent: small })] : []))));
    const past = i.id ? Places.history(i.id) : [], reported = Places.log().some(l => l.id === i.id), photos = el('div', { className: 'photos' });   // an item added in the app has the photos of its report
    const acts = el('div', { className: 'acts wrap' }), box = el('div'), start = how => { doing = begin(i, how); draw(); };
    const draw = () => {
      const on = !!i.id && doing?.id === i.id;
      acts.hidden = on;
      box.hidden = !on;
      box.replaceChildren(...(on ? [form(i, draw)] : []));
    };
    if (i.id && can.includes('stock')) acts.append(button('Move', () => start('move')), button('Edit', () => start('edit')));
    if (place && can.includes('report')) acts.append(button('Report a problem', () => { const words = name + ': '; newReport(plainOf('Problem'), { place: place.id, rooms: Places.roomsOf(place.id).includes(i.sub) ? [i.sub] : [], note: words, given: words }); }));
    draw();
    d.append(el('div', {}, ...turned, el('dl', {}, ...fact('What', name !== i.name && i.name), ...fact('Where', where(i)), ...fact('Spot', spot(i)), ...fact('Condition', i.state), ...fact('How many', i.many !== '1' && i.many), ...fact('Kind', i.type), ...fact('Numbers', i.model), ...fact('Note', i.note)),
      ...(reported ? [photos] : []), ...(past.length ? [historyOf({ id: i.id, item: true })] : []), box, acts));
    d.addEventListener('toggle', () => { if (d.open && reported && !photos.childElementCount) photos.append(...Places.photosOf(i.id)); });
    d.dataset.key = key(i);
    return d;
  }

  /** The items of one place or room, with a heading over each room and spot. */
  function rows(list, room) {
    const head = i => [!room && roomOf(i), spot(i)].filter(Boolean).join(': ');
    let last = '';
    return [...list].sort((a, b) => inOrder(roomOf(a), roomOf(b)) || !a.zone - !b.zone || inOrder(a.zone, b.zone) || inOrder(short(a), short(b))).flatMap(i => {
      const h = head(i) || (last && 'No spot given'), out = h === last ? [] : [el('h2', { textContent: h })];
      last = h;
      return [...out, row(i)];
    });
  }

  /** Every word they typed has to be somewhere in what is known about it. */
  const fits = words => i => { const all = [...Object.values(i), placeOf(i)?.name].join(' ').toLowerCase(); return words.every(w => all.includes(w)); };

  $('stateBy').append(...Object.keys(STATES).map(k => button(STATES[k], () => hold($('stateBy').parentElement, () => { only = k; page(); }))));
  $('find').oninput = () => page();
  $('find').onkeydown = e => { if (e.key === 'Enter') e.target.blur(); };   // puts the keyboard away
  $('items').addEventListener('toggle', e => { const k = e.target.dataset.key; if (k && e.target.isConnected) open = flip(open, k, e.target.open); }, true);

  let last = [];                                           // the reports this phone has
  function page(entries = last) {
    last = entries;
    Places.refresh();
    const typed = $('find').value.trim().toLowerCase(), all = Places.items(), waits = entries.filter(e => e.kind === 'Item' && !e.logged && e.state !== 'saved'), now = JSON.stringify([all, typed, only, can, places.length, waits.map(e => e.id), have?.updates, all.map(i => Places.history(i.id).length)]);
    [...$('stateBy').children].forEach((b, i) => { b.ariaPressed = String(Object.keys(STATES)[i] === only); });
    if (now === drawn || $('items').contains(document.activeElement) && ['TEXTAREA', 'INPUT', 'SELECT'].includes(document.activeElement.tagName)) return;   // nothing moves under a finger
    drawn = now;
    const list = all.filter(i => only === 'all' || broken(i)).filter(fits(typed.split(/\s+/).filter(Boolean)));
    const top = [...refused(id => !all.some(i => i.id === id)), ...waits.map(e => el('p', { textContent: `${e.note.split('\n')[0]} (not sent yet, kept on this phone)` }))], end = all.length ? adder() : [];
    if (!list.length) return $('items').replaceChildren(...top, el('p', { textContent: !all.length ? navigator.onLine ? 'Getting the list.' : 'Getting the list needs signal the first time.' : typed ? 'Nothing found.' : 'Nothing needs repair.' }), ...end);
    if (typed || only !== 'all') $('items').replaceChildren(...top, ...list.sort((a, b) => inOrder(short(a), short(b))).map(i => row(i, true)), ...end);
    else {
      const spots = new Map();
      for (const i of list) { const name = placeOf(i)?.name || i.area || 'No place given'; spots.set(name, [...spots.get(name) || [], i]); }
      $('items').replaceChildren(...top, ...[...spots].sort(([a], [b]) => inOrder(a, b)).map(([name, some]) => {
        const d = el('details', {}, el('summary', { textContent: name }), el('div', {}, ...rows(some)));
        d.dataset.key = 'at ' + name;
        return d;
      }), ...end);
    }
    $('items').querySelectorAll('details').forEach(d => { d.open = open.includes(d.dataset.key); });
  }
  /** Next time everything is closed again. */
  function leave() {
    if (view.name !== 'place') doing = went = null;
    if (!drawn) return;
    only = 'all'; open = []; drawn = '';
    $('find').value = '';
    $('items').replaceChildren();
  }
  return { page, rows, news, adder, leave };
})();
