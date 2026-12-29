// What the farm owns, from the Inventory sheet: by place, then room and spot, or found by typing.
const Items = (() => {
  const STATES = { all: 'All', repair: 'Needs repair' };
  let only = 'all', open = [], drawn = '';

  /** The name without what stands in brackets behind it. The whole name is inside the row. */
  const short = i => i.name.replace(/\s*\([^()]*\)\s*$/, '') || i.name;
  /** "8. Parking bays" is a number from the plan of the garage. Only the words say something. */
  const spot = i => i.zone.replace(/^\d+\.\s*/, '');
  const key = i => 'item ' + [i.area, i.sub, i.name, i.zone, i.model].join('|');
  const broken = i => /repair|broken/i.test(i.state);
  const placeOf = i => Places.placeOf(i), roomOf = i => i.sub === 'General' || i.sub === placeOf(i)?.sub ? '' : i.sub;
  const where = i => [roomOf(i), placeOf(i)?.name || i.area].filter(Boolean).join(', ');
  const inOrder = (a, b) => a.localeCompare(b, undefined, { numeric: true });

  /** One item. "far" when the list does not say where it is. */
  function row(i, far) {
    const id = key(i), name = short(i), fact = (title, text) => text ? [el('dt', { textContent: title }), el('dd', { textContent: text })] : [];
    const small = [far && where(i), i.state !== 'Good' && i.state].filter(Boolean).join(', '), place = placeOf(i);
    const d = el('details', { className: 'mine' }, el('summary', {}, el('div', { className: 'what' }, el('b', { textContent: name }), ...(small ? [el('small', { textContent: small })] : []))));
    d.append(el('div', {}, el('dl', {}, ...fact('What', name !== i.name && i.name), ...fact('Where', where(i)), ...fact('Spot', spot(i)), ...fact('Condition', i.state), ...fact('How many', i.many !== '1' && i.many), ...fact('Kind', i.type), ...fact('Numbers', i.model), ...fact('Note', i.note)),
      ...(place && can.includes('report') ? [el('div', { className: 'acts' }, button('Report a problem', () => { const words = name + ': '; newReport(plainOf('Problem'), { place: place.id, rooms: Places.roomsOf(place.id).includes(i.sub) ? [i.sub] : [], note: words, given: words }); }))] : [])));
    d.dataset.key = id;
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

  function page() {
    Places.refresh();
    const typed = $('find').value.trim().toLowerCase(), all = Places.items(), now = JSON.stringify([all, typed, only, can, places.length]);
    [...$('stateBy').children].forEach((b, i) => { b.ariaPressed = String(Object.keys(STATES)[i] === only); });
    if (now === drawn) return;                               // nothing moves under a finger
    drawn = now;
    const list = all.filter(i => only === 'all' || broken(i)).filter(fits(typed.split(/\s+/).filter(Boolean)));
    if (!list.length) return $('items').replaceChildren(el('p', { textContent: !all.length ? navigator.onLine ? 'Getting the list.' : 'Getting the list needs signal the first time.' : typed ? 'Nothing found.' : 'Nothing needs repair.' }));
    if (typed || only !== 'all') $('items').replaceChildren(...list.sort((a, b) => inOrder(short(a), short(b))).map(i => row(i, true)));
    else {
      const spots = new Map();
      for (const i of list) { const name = placeOf(i)?.name || i.area || 'No place given'; spots.set(name, [...spots.get(name) || [], i]); }
      $('items').replaceChildren(...[...spots].sort(([a], [b]) => inOrder(a, b)).map(([name, some]) => {
        const d = el('details', {}, el('summary', { textContent: name }), el('div', {}, ...rows(some)));
        d.dataset.key = 'at ' + name;
        return d;
      }));
    }
    $('items').querySelectorAll('details').forEach(d => { d.open = open.includes(d.dataset.key); });
  }
  /** Next time everything is closed again. */
  function leave() {
    if (!drawn) return;
    only = 'all'; open = []; drawn = '';
    $('find').value = '';
    $('items').replaceChildren();
  }
  return { page, rows, leave };
})();
