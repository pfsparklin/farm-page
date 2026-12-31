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
        open = [...open, 'at ' + (placeOf(to)?.name || to.area), roomKey(to)];   // the list opens where it went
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

  /** An open problem of an item: a tap opens it on the page of its place. */
  const problem = j => {
    const e = asReport(j), { thing, todo } = titleOf(j), others = Places.ticksOf(e.entry).map(l => l.name + (l.done ? ' (done)' : ''));
    return el('button', { type: 'button', className: 'pick', onclick: () => Places.openJob(j, e.place, e.room) }, el('i', { className: 'sg bang', textContent: '!' }), el('span', {}, thing || shortOf(e), ...(todo ? [el('small', { textContent: todo })] : []), ...(others.length ? [el('small', { textContent: others.join(', ') })] : [])));
  };
  /** The manuals of an item: the saved copy opens in Google Drive, where it can be searched and kept on the phone. The maker's page is there when it is all we have, or as a second way. */
  const manuals = i => (i.books || []).map(([name, saved, web]) => {
    const link = (href, textContent, className) => el('a', { className, href, target: '_blank', rel: 'noopener', textContent });
    return el('div', { className: 'manual' }, link(saved || web, saved ? name : `${name} (web)`, 'open'), ...(saved && web ? [Object.assign(link(web, 'Web', 'open web'), { ariaLabel: `${name} on the web` })] : []));
  });
  /** One item. "far" when the list does not say where it is. */
  function row(i, far) {
    const name = short(i), fact = (title, text) => text ? [el('dt', { textContent: title }), el('dd', { textContent: text })] : [], place = placeOf(i), turned = refused(id => id === i.id);
    const troubles = Places.troubles(i.id), story = Places.storyOf(i.id), small = [far && where(i), i.state !== 'Good' && i.state, troubles.length && 'problem open', late(i) ? 'change not sent yet' : turned.length && 'change not saved'].filter(Boolean).join(', ');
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
    if (place && can.includes('report')) acts.append(button('Report a problem', () => { const words = name + ': '; newReport(plainOf('Problem'), { place: place.id, rooms: Places.roomsOf(place.id).includes(i.sub) ? [i.sub] : [], ...(i.id && can.includes('links') ? { items: [i.id] } : { note: words, given: words }) }); }));
    draw();
    d.append(el('div', {}, ...turned, ...(troubles.length ? [el('div', { className: 'wants' }, ...troubles.map(problem))] : []), ...manuals(i), el('dl', {}, ...fact('What', name !== i.name && i.name), ...fact('Where', where(i)), ...fact('Spot', spot(i)), ...fact('Condition', i.state), ...fact('How many', i.many !== '1' && i.many), ...fact('Kind', i.type), ...fact('Numbers', i.model), ...fact('Note', i.note)),
      ...(reported ? [photos] : []), ...(story.length ? [Object.assign(el('details', { className: 'track' }, el('summary', { textContent: 'Reports' }), el('div', {}, ...story.map(Places.logLine))))] : []), ...(past.length ? [historyOf({ id: i.id, item: true })] : []), box, acts));
    d.querySelectorAll('.track').forEach(t => { t.dataset.key ||= 'story ' + i.id; });
    d.addEventListener('toggle', () => { if (d.open && reported && !photos.childElementCount) photos.append(...Places.photosOf(i.id)); });
    d.dataset.key = key(i);
    return d;
  }

  /** The items of one room, with a heading over each spot. */
  function shelf(list) {
    let last = '';
    return [...list].sort((a, b) => !a.zone - !b.zone || inOrder(a.zone, b.zone) || inOrder(short(a), short(b))).flatMap(i => {
      const h = spot(i) || (last && 'No spot given'), out = h === last ? [] : [el('h2', { textContent: h })];
      last = h;
      return [...out, row(i)];
    });
  }
  const roomKey = i => `room ${placeOf(i)?.name || i.area}|${roomOf(i)}`;
  /** The items of one place: a closed line for each room that has some, then what has no room. On the page of a room they lie open. */
  function rows(list, room) {
    if (room) return shelf(list);
    const names = [...new Set(list.map(roomOf))].filter(Boolean).sort(inOrder), loose = list.filter(i => !roomOf(i));
    return [...names.map(name => {
      const some = list.filter(i => roomOf(i) === name), d = el('details', { className: 'room' }, el('summary', { textContent: name }), el('div', {}, ...shelf(some)));
      d.dataset.key = roomKey(some[0]);
      return d;
    }), ...(names.length && loose.length ? [el('h2', { textContent: 'No room given' })] : []), ...shelf(loose)];
  }

  // ---------- finding ----------
  // Forgiving, because nobody types a name the way the sheet has it: spaces and dashes don't count ("fs90r" is "FS 90 R"), a typo is fine, and some things have other names.
  const ALSO = [[/\b(weed|string) ?(eat|whack|wack)\w*/g, 'trimmer'], [/\blawn ?mower/g, 'mower'], [/\bjerry ?can/g, 'gas can'], [/\b(quad|four ?wheeler|4 ?wheeler)s?\b/g, 'atv'], [/\broto ?tiller/g, 'tiller'], [/\bpower ?washer/g, 'pressure washer'], [/\bbbq\b|\bbarbecue/g, 'grill']];
  const SMALL = ['a', 'an', 'the', 'of', 'for', 'and', 'with', 'in', 'my'];
  const plain = t => t.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f'’]/g, ''), tight = t => t.replace(/[^a-z0-9]/g, '');
  /** How many letters are wrong, up to 3. The word in the sheet may go on: they may still be typing. */
  function wrong(a, b) {
    let was = null, row = Array.from({ length: b.length + 1 }, (_, j) => j);
    for (let i = 1; i <= a.length; i++) {
      const next = [i];
      for (let j = 1; j <= b.length; j++) {
        next[j] = Math.min(row[j] + 1, next[j - 1] + 1, row[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
        if (was && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) next[j] = Math.min(next[j], was[j - 2] + 1);   // two letters swapped
      }
      was = row; row = next;
    }
    return Math.min(3, ...row.slice(Math.max(1, a.length - 1)));
  }
  /** What there is to look through: the name counts most, then where it is and its numbers, then the note. */
  const wordsOf = i => [[i.name, 4], [`${i.model} ${i.type} ${where(i)} ${spot(i)} ${i.state}`, 2], [i.note, 1]];
  const bookOf = lines => lines.map(([t, worth]) => { const text = plain(t); return { text, words: text.split(/[^a-z0-9]+/).filter(Boolean), tight: tight(text), worth }; });
  /** How well one word fits one item: at the start of a word, inside one, or with the spaces left out. 0: not at all. */
  function hit(word, book) {
    const w = tight(word), parts = w.match(/[a-z]+|\d+/g) || [];
    return Math.max(0, ...book.map(({ text, words, tight, worth }) => worth * (words.some(x => x.startsWith(w)) ? 1 : text.includes(word) ? .8 : (w.length > 3 || /\d/.test(w) && w.length > 2) && tight.includes(w) ? .9 : parts.length > 1 && parts.every(p => words.includes(p)) ? .7 : 0)));
  }
  const near = (word, book) => { const most = word.length > 6 ? 2 : 1; return word.length < 4 || /\d/.test(word) ? 0 : Math.max(0, ...book.map(({ words, worth }) => worth * .5 * Number(words.some(x => x[0] === word[0] && wrong(word, x) <= most || x.length > 3 && wrong(word, x) <= 1)))); };
  /** The items for what was typed, best first. The report looks through its kinds with it too. When nothing has all the words, those with the most of them. */
  function search(list, typed, lines = wordsOf, name = short) {
    let text = plain(typed);
    for (const [from, to] of ALSO) text = text.replace(from, to);
    const said = text.split(/[\s,/]+/).filter(tight), few = said.filter(w => !SMALL.includes(w)), words = few.length ? few : said;
    const books = list.map(i => bookOf(lines(i))), scores = words.map(w => { const all = books.map(b => hit(w, b)); return all.some(Boolean) ? all : books.map(b => near(w, b)); });   // a typo only when the word is nowhere as they typed it
    const found = list.map((i, n) => ({ i, has: scores.filter(s => s[n]).length, points: scores.reduce((sum, s) => sum + s[n], 0) })).filter(f => f.has);
    const most = Math.max(0, ...found.map(f => f.has));
    return { all: most === words.length, items: found.filter(f => f.has === most).sort((a, b) => b.points - a.points || inOrder(name(a.i), name(b.i))).map(f => f.i) };
  }

  $('stateBy').append(...Object.keys(STATES).map(k => button(STATES[k], () => hold($('stateBy').parentElement, () => { only = k; page(); }))));
  $('find').oninput = () => page();
  $('find').onkeydown = e => { if (e.key === 'Enter') e.target.blur(); };   // puts the keyboard away
  $('items').addEventListener('toggle', e => { const k = e.target.dataset.key; if (k && e.target.isConnected) open = flip(open, k, e.target.open); }, true);

  let last = [];                                           // the reports this phone has
  function page(entries = last) {
    last = entries;
    Places.refresh();
    const typed = tight(plain($('find').value)) && $('find').value.trim().toLowerCase(), all = Places.items(), waits = entries.filter(e => e.kind === 'Item' && !e.logged && e.state !== 'saved'), now = JSON.stringify([all, typed, only, can, places.length, waits.map(e => e.id), have?.updates, all.map(i => [Places.history(i.id).length, Places.troubles(i.id).map(j => [j.key, j.title, j.status, Places.ticksOf(Places.entryOf(j))]), Places.storyOf(i.id).length])]);
    [...$('stateBy').children].forEach((b, i) => { b.ariaPressed = String(Object.keys(STATES)[i] === only); });
    if (now === drawn || $('items').contains(document.activeElement) && ['TEXTAREA', 'INPUT', 'SELECT'].includes(document.activeElement.tagName)) return;   // nothing moves under a finger
    drawn = now;
    const some = all.filter(i => only === 'all' || broken(i) || Places.troubles(i.id).length), got = typed ? search(some, typed) : null, list = got ? got.items : some;
    const top = [...refused(id => !all.some(i => i.id === id)), ...waits.map(e => el('p', { textContent: `${e.note.split('\n')[0]} (not sent yet, kept on this phone)` }))], end = all.length ? adder() : [];
    if (!list.length) return $('items').replaceChildren(...top, el('p', { textContent: !all.length ? navigator.onLine ? 'Getting the list.' : 'Getting the list needs signal the first time.' : typed ? 'Nothing found.' : 'Nothing needs repair.' }), ...end);
    if (typed || only !== 'all') $('items').replaceChildren(...top, ...(got && !got.all ? [el('p', { textContent: 'Nothing has all of that. Closest:' })] : []), ...(got ? list : list.sort((a, b) => inOrder(short(a), short(b)))).map(i => row(i, true)), ...end);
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
  return { page, search, rows, news, adder, leave, short, where };
})();
