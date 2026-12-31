// The list of places, and one page that looks the same for every place and every room:
// Report, rooms, open jobs, finished jobs, the log, plans.
const Places = (() => {
  const SHOWN = 6;             // open jobs shown before "Show all"
  const GROUPS = [['Buildings', ['Building']], ['Whole areas', ['Area']], ['Paddocks and fields', ['Paddock', 'Field', 'Garden', 'Arena']], ['Roads, water and the rest', null]];
  let work = { jobs: [], log: [], rooms: [], plans: {}, things: [] }, got = 0, asking = null, again = false, drawn = '';

  const load = async () => { work = await Store.get('work') || work; };
  /** Gets the newest jobs and log. What the phone already has stays on screen meanwhile. */
  function refresh(now) {
    if (now && asking) { again = true; return asking; }     // what is on its way may be older than what they just did
    if (!can.includes('work') || (!now && Date.now() - got < 30000)) return asking;
    const from = Date.now();
    return asking ||= Server.call('work').then(async out => {
      delete out.ok;
      if (marking) return;                                  // it may not know yet what was just marked
      for (const u of await Store.get('updates') || []) if (u.action === 'item' && !u.why) out.items = moved(out.items, u);
      work = { ...out, since: from };
      got = Date.now();
      await Store.set('work', work);
      if (!draft) await show();
      Photos.getReady([...work.log.filter(l => !l.by).slice(-25).map(l => l.id).reverse(), ...work.jobs.filter(isOpen).map(j => (j.notes.match(/Farm Log ([0-9a-f]{8})\b/) || [])[1]).filter(Boolean), ...work.things.map(t => t.entry).filter(Boolean)]).catch(() => {});
    }).catch(() => {}).finally(() => { asking = null; if (again) { again = false; refresh(true); } });
  }

  const place = id => places.find(p => p.id === id);
  const roomsOf = id => [...new Set(work.rooms.filter(r => r.place === id).map(r => r.name))];
  /** The place that stands for its whole area, such as a building. It shows the jobs of all its rooms. */
  const whole = p => places.find(q => q.area === p.area && q.sub === 'General' && !['Water', 'Utility'].includes(q.type)) === p;
  const inside = (p, room) => x => x.area === p.area && (room ? x.sub === room : whole(p) || (p.sub !== 'General' && x.sub === p.sub));
  /** A job is also at the other places and rooms its report names. */
  const jobsAt = (p, room) => { const here = inside(p, room); return work.jobs.filter(j => here(j) || (room ? j.area === p.area && (j.what.match(/Also: ([^:]*)$/) || ['', ''])[1].split(', ').includes(room) : linksOf(entryOf(j)).some(l => l.kind === 'Place' && l.id === p.id))); };
  const isOpen = j => j.status !== 'Done';

  function list() {
    refresh();
    const left = new Set(places), were = new Set([...$('listBox').querySelectorAll('details[open]')].map(d => d.dataset.key));   // drawn again behind them: what they opened stays open
    $('listBox').replaceChildren(...GROUPS.flatMap(([title, types]) => {
      const some = [...left].filter(p => !types || types.includes(p.type)).sort((a, b) => a.name.localeCompare(b.name, undefined, { numeric: true }));
      some.forEach(p => left.delete(p));
      return some.length ? [(kids => title === 'Buildings' ? kids : fold('g' + title, title, kids))(el('div', { className: 'words' }, ...some.map(p => el('button', { type: 'button', textContent: p.name, onclick: () => visit(p) }))))] : [];
    }));
    $('listBox').querySelectorAll('details').forEach(d => { d.open = were.has(d.dataset.key); });
  }

  /** Goes to a place on the map. One that is no spot, such as all paddocks, opens its page. */
  const visit = p => p.type === 'Area' || p.lat === null || !can.includes('map') ? go({ name: 'place', place: p.id }) : toMap(async () => { if (!await FarmMap.visit(p.id)) go({ name: 'place', place: p.id }); });

  // ---------- one report about several things ----------
  const NONE = [], itemOf = id => (work.items || []).find(i => i.id === id);
  const itemName = id => itemOf(id) ? Items.short(itemOf(id)) : Object.values(work.links || {}).flat().find(l => l[0] === 'Item' && l[1] === id)?.[2] || 'Item';
  /** What a report is about besides its first place. When it is about several places, that one is there too. */
  const linksOf = entry => { const all = entry && work.links?.[entry]; return all ? all.map(([kind, id, name, done, by]) => ({ kind, id, key: kind + ' ' + id, name: kind === 'Item' ? itemOf(id) ? itemName(id) : name : places.find(p => p.id === id)?.name || name, done, by })) : NONE; };
  /** The ones to tick: only when there are several. A job closed or opened again in the Task Tracker itself counts for all of them. */
  function ticksOf(entry) {
    const all = linksOf(entry), job = all.length > 1 && jobFor(entry);
    if (!job) return NONE;
    if (!isOpen(job)) return all.map(l => ({ ...l, done: l.done || job.ended?.[0] || 'x' }));
    return all.every(l => l.done) ? all.map(l => ({ ...l, done: '', by: '' })) : all;
  }
  const doneAt = (entry, id) => ticksOf(entry).some(l => l.kind === 'Place' && l.id === id && l.done);
  /** The places of a report where it is not done yet. */
  const placesLeft = entry => ticksOf(entry).filter(l => l.kind === 'Place' && !l.done).map(l => l.id);
  const wordsIn = (text, entry) => { const all = linksOf(entry); return all.length ? bareOf(text, all.some(l => l.kind === 'Item'), all.filter(l => l.kind === 'Place').map(l => l.name)) : String(text || '').trim(); };
  const setTicks = (entry, change) => { const all = work.links?.[entry]; if (all) work.links[entry] = all.map(l => { const now = !!change(l[0] + ' ' + l[1], l[3]); return now === !!l[3] ? l : [l[0], l[1], l[2], now ? day(new Date()) : '', '']; }); };
  /** Ticks one of them at once and tells the server meanwhile. The last one closes the job: that is "Mark all done". */
  async function tick(entry, key, done) {
    const job = jobFor(entry), now = ticksOf(entry);
    if (!job || !now.length) return '';
    if (done && now.every(l => l.done || l.key === key)) return mark(job);
    const old = work.links[entry], was = job.status, ended = job.ended, find = () => jobFor(entry) || job;
    marking++;
    setTicks(entry, k => k === key ? done : !!now.find(l => l.key === k)?.done);
    Object.assign(job, { trouble: '', status: isOpen(job) ? done && was === 'Not started' ? 'In progress' : was : 'In progress', ended: null });
    drawn = '';
    await show();
    let no = '';
    try { const out = await Server.call('tick', { id: entry, thing: key, done }); work.links[entry] = out.links; find().status = out.status; }
    catch (err) { no = err.stop ? err.message : 'Not saved. This needs signal.'; work.links[entry] = old; Object.assign(find(), { status: was, ended, trouble: no }); }
    marking--;
    got = 0;
    drawn = '';
    await Store.set('work', { ...work, jobs: work.jobs.map(({ trouble, ...x }) => x) });
    await show();
    return no;
  }
  /** Their lines: a tap says it is done there, another tap takes that back. "after" is for the card on the map, which draws itself again. */
  function ticks(entry, tap = (key, done) => tick(entry, key, done)) {
    const all = ticksOf(entry);
    return all.length ? [el('div', { className: 'ticks', role: 'group', ariaLabel: 'Done for' }, ...all.map(l => el('button', { type: 'button', ariaPressed: String(!!l.done), onclick: () => tap(l.key, !l.done) }, el('i', { ariaHidden: 'true' }), el('span', {}, l.name, ...(/^\d/.test(l.done) ? [el('small', { textContent: ['Done ' + whenOf(l.done).replace('Today', 'today'), l.by].filter(Boolean).join(', ') })] : [])))))] : [];
  }
  /** The open problems of an item, and everything else that was written about it, newest first. */
  const troubles = id => id && work.links ? work.jobs.filter(j => { if (!isOpen(j) || /^Idea/.test(j.status)) return false; const e = entryOf(j), all = linksOf(e), l = all.find(l => l.key === 'Item ' + id); return l && (all.length < 2 || !ticksOf(e).find(x => x.key === l.key).done); }) : NONE;
  const storyOf = id => { const now = troubles(id).map(entryOf); return id && work.links ? work.log.filter(l => !now.includes(l.id) && linksOf(l.id).some(x => x.key === 'Item ' + id)).slice(-30).reverse() : NONE; };
  const logLine = l => fold(l.id, `${l.date}, ${l.by ? l.by + ', ' : ''}${l.kind}${l.note ? ': ' + (l.note.length > 90 ? l.note.slice(0, 88) + '…' : l.note) : ''}`, ...line(l.note.length > 90 ? l.note : ''), ...photosButton(l.id));

  const fold = (key, title, ...kids) => { const d = el('details', {}, el('summary', { textContent: title }), el('div', {}, ...kids)); d.dataset.key = key; return d; };
  const line = t => t ? [el('p', { textContent: t })] : [];

  /** The numbers of a report's photos, as far as the phone knows them. */
  const pics = entry => work.pics?.all[entry];
  const secret = entry => !!work.pics?.secret.includes(entry);
  /** Nothing to show for a report that is known to have none. */
  const bare = entry => !!work.pics && !pics(entry) && work.log.some(l => l.id === entry && !l.pic);
  const photosButton = entry => bare(entry) ? [] : Photos.button(entry);
  const photosOf = entry => bare(entry) ? [] : [Photos.strip(entry, '')];

  /** The breakers of a panel, in the order the sheet has them. */
  function breakers(entry) {
    const all = work.breakers?.[entry] || [];
    if (!all.length) return [];
    const tested = all.filter(b => b[3]).length;
    return [el('ul', { className: 'breakers' }, ...all.map(([n, what, amps, when]) => el('li', {}, el('b', { textContent: n }), el('span', { textContent: what || 'Not labeled' }), el('small', { textContent: [amps && amps + ' A', when && 'tested ' + when].filter(Boolean).join(', ') })))),
      ...line(tested === all.length ? '' : tested ? 'Without a test date, it is only what the label says.' : 'This is what the labels say. Not tested yet.')];
  }
  /** What was taken off the map because it isn't there any more. Its photos stay, and it can go back. */
  function goneAt(p, room) {
    const some = (work.gone || []).filter(t => t.place ? t.place === p.id && (!room || t.sub === room) : inside(p, room)(t));
    return some.length ? [fold('gone', 'No longer here', ...some.map(t => {
      const says = el('p', { role: 'status' }), back = el('button', { type: 'button', textContent: 'Put it back on the map', onclick: async () => {
        back.disabled = true;
        says.textContent = '';
        try { await waiting(Server.call('gone', { id: t.id, back: true })); got = 0; await refresh(true); FarmMap.refresh(); }
        catch (err) { says.textContent = err.stop ? err.message : 'Not saved. This needs signal.'; back.disabled = false; }
      } });
      return fold('gone' + t.id, [/^FE-/.test(t.id) ? t.id : kindName(t.type), !room && t.sub !== 'General' && t.sub, t.on && 'since ' + whenOf(t.on).replace('Today', 'today')].filter(Boolean).join(', '), ...line(t.spot), ...(t.entry ? photosButton(t.entry) : []), back, says);
    }))] : [];
  }
  /** The breaker panels of a place, from the log, so one without a pin is there too. */
  const panelsAt = (id, room) => work.log.filter(l => l.place === id && l.note.startsWith('Breaker panel: ') && !(work.gone || []).some(t => t.entry === l.id)).map(l => {
    const rest = l.note.slice(15), sub = roomsOf(id).find(r => rest.startsWith(r + ': ')) || '';
    return { entry: l.id, sub, spot: sub ? rest.slice(sub.length + 2) : rest };
  }).filter(t => !room || t.sub === room);

  const history = entry => work.history?.[entry] || [];
  /** Shows an update at once. The sheet's own copy follows when it has arrived there. */
  async function apply({ id, status, note, at }) {
    const j = jobFor(id), h = (work.history ||= {})[id] ||= [], when = local(at);
    if (note) h.push([when, '', 'Update', '', note]);
    if (status && j) { h.push([when, '', 'Status', j.status, status]); if (status === 'Done' || j.status === 'Done') setTicks(id, () => status === 'Done'); j.status = status; j.ended = status === 'Done' ? j.ended || [when.slice(0, 10), ''] : null; }
    drawn = '';
    await Store.set('work', work);
  }
  /** An item that was moved or changed on this phone shows so at once, also before the sheet has it. */
  const moved = (items, u) => (items || []).map(i => i.id === u.id ? { ...i, ...u.now } : i);
  async function applyItem(u) {
    work.items = moved(work.items, u);
    drawn = '';
    await Store.set('work', work);
  }
  /** The spots of a room that has them, such as the shelves of the garage. */
  const zones = (area, sub) => (work.zones || []).filter(z => z[0] === area && z[1] === sub).map(z => z[2]);
  const jobFor = entry => work.jobs.findLast(j => j.notes.includes('Farm Log ' + entry));
  /** The open job of a report, for its pin on the map. */
  const jobOf = entry => work.jobs.find(j => isOpen(j) && j.notes.includes('Farm Log ' + entry));
  /** What asks for somebody soon: open jobs with high priority, and every open problem that was reported in the app. An idea never does. */
  const pressing = () => work.jobs.filter(j => isOpen(j) && !/^Idea/.test(j.status) && (j.rank === 'High' || entryOf(j)));
  const entryOf = j => (j.notes.match(/Farm Log ([0-9a-f]{8})\b/) || [])[1];
  let aim = '';
  /** Opens the page of its place with this one job unfolded. */
  const openJob = (j, place, room) => { aim = j.key; go({ name: 'place', place, ...(roomsOf(place).includes(room) && { room }) }); };
  let marking = 0;
  /** Shows it done at once and tells the server meanwhile. Without an answer it goes back, and says so. */
  async function mark(j, only) {
    const entry = entryOf(j), old = work.links?.[entry], was = j.status, ended = j.ended, done = isOpen(j), find = () => work.jobs.find(x => x.key === j.key) || j;
    const put = (status, trouble = '') => { Object.assign(find(), { status, trouble, ended: status === 'Done' ? ended || [day(new Date()), ''] : null }); drawn = ''; return show(); };
    marking++;
    setTicks(entry, (k, now) => done || !(!only || only.includes(k)) && now);
    put(done ? 'Done' : 'In progress');
    try { await put((await Server.call('done', { job: j.key, done, ...(only && { things: only }) })).status); }
    catch (err) { if (old) work.links[entry] = old; await put(was, err.stop ? err.message : 'Not saved. This needs signal.'); }
    marking--;
    got = 0;                                               // its history has a new line
    await Store.set('work', { ...work, jobs: work.jobs.map(({ trouble, ...x }) => x) });
    return find().trouble;
  }

  // ---------- the jobs of a place, sorted and shown like My reports ----------
  const WAYS = { rank: 'By urgency', date: 'By date', room: 'By room', last: 'By latest change' };
  const how = { by: WAYS[localStorage.getItem('sortPlace')] ? localStorage.getItem('sortPlace') : 'rank' };   // urgency first: most jobs came on the same day
  let bar = null, seen = null;
  /** The jobs start with the open ones, all closed, on each new page. */
  const fresh = () => Object.assign(how, { only: 'open', older: false, whole: false, up: [] });
  function choose(change) {
    document.activeElement?.blur?.();
    hold(bar, () => { Object.assign(how, change); drawn = ''; page(...seen); });
  }
  function sorts(room) {
    bar ||= el('div', { className: 'sorts' }, el('select', { ariaLabel: 'Sort', onchange: e => { localStorage.setItem('sortPlace', e.target.value); choose({ by: e.target.value, up: [] }); } }, ...Object.keys(WAYS).map(k => el('option', { value: k, textContent: WAYS[k] }))),
      el('div', { className: 'onlyBy', role: 'group', ariaLabel: 'Open or finished' }, ...Object.keys(ONLY).map(k => button(ONLY[k], () => choose({ only: k, older: false, whole: false, up: [] })))));
    const [pick, only] = bar.children, by = room && how.by === 'room' ? 'rank' : how.by;
    pick.querySelector('[value=room]').hidden = pick.querySelector('[value=room]').disabled = !!room;
    pick.value = by;
    [...only.children].forEach((b, i) => { b.ariaPressed = String(Object.keys(ONLY)[i] === how.only); });
    return by;
  }
  function jobList(jobs, room) {
    if (!jobs.length) return line('Nothing open here.');
    const by = sorts(room), old = day(new Date(Date.now() - RECENT * 864e5)), some = jobs.filter(j => how.only === 'all' || isOpen(j) === (how.only === 'open'));
    const list = some.filter(j => how.only !== 'done' || how.older || j.ended && j.ended[0] >= old).map(asReport), here = { by, place: seen[0].place, room, only: how.only, open: id => how.up.includes(id), keep: (id, on) => { how.up = flip(how.up, id, on); } };
    const rows = grouped(list, how.only === 'done' && (by === 'date' || by === 'last') ? 'end' : by, e => jobRow(e, here)), cut = how.only === 'open' && !how.whole && list.length > SHOWN + 2;
    if (cut) { let n = 0; rows.splice(rows.findIndex(r => r.tagName === 'DETAILS' && ++n > SHOWN)); if (rows.at(-1).tagName === 'H2') rows.pop(); }
    return [el('div', { className: 'jobs' }, bar, ...rows,
      ...(list.length ? [] : line(how.only === 'open' ? 'Nothing open here.' : some.length ? `Nothing finished in the last ${RECENT} days.` : 'Nothing finished yet.')),
      ...(cut ? [button('Show all open', () => choose({ whole: true }), { className: 'quiet' })] : how.only === 'done' && list.length < some.length ? [button('Show older', () => choose({ older: true }), { className: 'quiet' })] : []))];
  }

  // ---------- the drawing of the rooms ----------
  const svg = (tag, at = {}, ...kids) => { const e = document.createElementNS('http://www.w3.org/2000/svg', tag); for (const k in at) e.setAttribute(k, at[k]); e.append(...kids); return e; };
  function plan(id, floor, only) {
    const drawn = work.rooms.filter(r => r.place === id && r.box), ground = drawn.find(r => r.floor !== 'Outside')?.floor;
    const parts = drawn.filter(r => r.floor === floor || r.floor === 'Outside' && floor === ground);   // a courtyard is drawn with the ground floor
    if (!parts.length) return [];
    const x1 = Math.min(...parts.map(r => r.box[0])), y1 = Math.min(...parts.map(r => r.box[1])), x2 = Math.max(...parts.map(r => r.box[0] + r.box[2])), y2 = Math.max(...parts.map(r => r.box[1] + r.box[3]));
    const p = place(id);
    const wide = Math.max(x2 - x1, 60);
    return [svg('svg', { class: 'plan', viewBox: `${x1 - 1} ${y1 - 1} ${wide + 2} ${y2 - y1 + 2}`, 'aria-label': `${placeName(id)}, ${floor}` },
      ...[...new Set(parts.map(r => r.name))].map(name => {
        const mine = parts.filter(r => r.name === name);
        const [x, y, w, h] = mine.map(r => r.box).sort((a, b) => b[2] * b[3] - a[2] * a[3])[0];   // the name goes in the biggest part
        const turn = h > w * 1.6, along = turn ? h : w, across = turn ? w : h;
        const says = / Closet$/.test(name) && w * h < 60 ? 'Closet' : name, one = says.length * .58, words = says.split(' '), long = Math.max(...words.map(t => t.length)) * .58;
        const flat = Math.min(3.4, along * .92 / one, across * .8), stacked = Math.min(3.4, along * .92 / long, across * .85 / words.length / 1.15);
        const lines = stacked > flat ? words : [says], size = Math.max(flat, stacked), cx = x + w / 2, cy = y + h / 2;
        const big = mine.filter(r => r.real), { gaps, doors, walls } = big.length && can.includes('map') ? FarmMap.doorsOf(id, floor) : { gaps: [], doors: [], walls: [] }, stairs = big.length && can.includes('map') ? FarmMap.stairsOf(id, floor) : [];
        // This drawing has its own scale, so a door is put into the measures of the part it stands at.
        const put = ends => { const far = ([a, b, c, d]) => Math.max(...ends.map(([x, y]) => Math.max(a - x, x - a - c, b - y, y - b - d))), { real: q, box: b } = [...big].sort((r, s) => far(r.real) - far(s.real))[0]; return ends.map(([x, y]) => [b[0] + (x - q[0]) * b[2] / q[2], b[1] + (y - q[1]) * b[3] / q[3]]); };
        const isMine = ends => big.some(({ real: [x, y, w, h] }) => ends.every(([a, b]) => a > x - .35 && a < x + w + .35 && b > y - .35 && b < y + h + .35)), pen = lines => lines.map(([a, b]) => `M${a}L${b}`).join('');
        const g = svg('g', { role: 'button', tabindex: 0, 'aria-label': name, class: [jobsAt(p, name).some(isOpen) && 'busy', mine[0].floor === 'Outside' && 'yard'].filter(Boolean).join(' ') },
          ...mine.map(r => svg('rect', { x: r.box[0], y: r.box[1], width: r.box[2], height: r.box[3] })),
          svg('path', { d: pen([...wallsOf(mine.map(r => r.box), .3, gaps.map(put), 1.6), ...walls.filter(isMine).map(put)]) }),
          svg('path', { class: 'door', d: pen(leavesOf(mine.map(r => r.box), doors.filter(isMine).map(put), 1.6)) }),
          ...stairs.flatMap(s => ['steps', 'arrow'].map(k => svg('path', { class: k === 'arrow' ? 'steps way' : 'steps', d: pen(s[k].filter(isMine).map(put)) }))),
          svg('text', { 'font-size': size, transform: turn ? `rotate(-90 ${cx} ${cy})` : '' }, ...lines.map((t, i) => { const s = svg('tspan', { x: cx, y: cy + (i - (lines.length - 1) / 2) * size * 1.15 }); s.textContent = t; return s; })));
        g.onclick = () => go({ name: 'place', place: id, room: name });
        g.onkeydown = e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); g.onclick(); } };
        return g;
      }))];
  }

  // ---------- Map views on the drawing ----------
  // A row of signs under the drawing: a tap shows or hides Safety, Water and so on, on every floor. A tap on a sign in the drawing says what it is, and that line opens it on the map.
  let views = { place: '', on: [], said: '' };
  const spotsOf = id => can.includes('map') ? FarmMap.spotsIn(id) : [];
  /** Puts the signs on one drawing. Signs that would lie on each other become one with a number. */
  function dress(drawing, id, floor, first, all, say) {
    drawing.querySelector('.spots')?.remove();
    const parts = work.rooms.filter(r => r.place === id && r.box && r.real && (r.floor === floor || r.floor === 'Outside' && first)), [x1, y1, w, h] = drawing.getAttribute('viewBox').split(' ').map(Number);
    const px = w / Math.max(200, Math.min(innerWidth, 544) - 32), size = 26 * px, far = ([x, y], [a, b, c, d]) => Math.hypot(Math.max(0, a - x, x - a - c), Math.max(0, b - y, y - b - d));
    const groups = [];
    for (const t of all.filter(t => views.on.includes(t.group) && (t.floor ? t.floor === floor || t.floor === 'Outside' && first : first))) {
      if (!parts.length) break;
      const { real: q, box: b } = [...parts].sort((r, s) => far(t.at, r.real) - far(t.at, s.real))[0], fit = (v, low, high) => Math.max(low, Math.min(high, v));
      const at = [fit(b[0] + (t.at[0] - q[0]) * b[2] / q[2], x1 + size * .4, x1 + w - size * .4), fit(b[1] + (t.at[1] - q[1]) * b[3] / q[3], y1 + size * .4, y1 + h - size * .4)];
      const near = groups.find(g => Math.hypot(g.at[0] - at[0], g.at[1] - at[1]) < size * .85);
      if (near) near.list.push(t); else groups.push({ at, list: [t] });
    }
    drawing.append(svg('g', { class: 'spots' }, ...groups.map(({ at: [x, y], list }) => {
      const t = list[0], many = list.length > 1, look = many ? FarmMap.signOf(list.every(o => o.sign === t.sign) && t.kind || t.group) : t, key = list.map(o => o.id).join(' '), r = size / 2;
      const g = svg('g', { role: 'button', tabindex: 0, 'aria-label': list.map(o => o.name).join('; '), class: `spot${list.every(o => o.guess) ? ' guess' : ''}${views.said === key ? ' said' : ''}`, style: look.tint });
      g.innerHTML = `<circle class="reach" cx="${x}" cy="${y}" r="${20 * px}"/><circle cx="${x}" cy="${y}" r="${r}"/>${look.sign.replace('<svg', `<svg x="${x - size * .31}" y="${y - size * .31}" width="${size * .62}" height="${size * .62}"`)}` + (many ? `<circle class="many" cx="${x + r * .85}" cy="${y - r * .85}" r="${8 * px}"/><text x="${x + r * .85}" y="${y - r * .85}" font-size="${11 * px}">${list.length}</text>` : '');
      g.onclick = () => say(key);
      g.onkeydown = e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); say(key); } };
      return g;
    })));
  }
  /** The row of signs, and what was tapped. "drawings" are the floors: [drawing, floor]. */
  function viewRow(id, drawings) {
    const all = spotsOf(id), groups = can.includes('map') ? FarmMap.groups.filter(g => all.some(t => t.group === g)) : [];
    if (views.place !== id) views = { place: id, on: [], said: '' };
    views.on = views.on.filter(g => groups.includes(g));
    if (!groups.length) return [];
    const says = el('div', { className: 'told', ariaLive: 'polite' }), row = el('div', { className: 'viewRow', role: 'group', ariaLabel: 'Map views' }), top = drawings[0][1];
    const say = key => { views.said = views.said === key ? '' : key; paint(); };
    const paint = () => {
      drawings.forEach(([drawing, floor], i) => dress(drawing, id, floor, !i, all, say));
      for (const b of row.children) b.ariaPressed = String(views.on.includes(b.dataset.key));
      const told = views.said.split(' ').map(x => all.find(t => t.id === x)).filter(t => t && views.on.includes(t.group)), more = [...new Set(all.filter(t => views.on.includes(t.group) && t.floor && t.floor !== top && t.floor !== 'Outside').map(t => t.floor))];
      says.replaceChildren(...told.map(t => el('button', { type: 'button', className: 'go1', onclick: () => toMap(() => FarmMap.open(t.id)) }, el('span', { textContent: t.name }))),
        ...(told.length || !more.length ? [] : [el('button', { type: 'button', className: 'go1', onclick: () => { const d = $('placeBox').querySelector('details[data-key=rooms]'); if (d) { d.open = true; d.scrollIntoView({ block: 'start', behavior: 'smooth' }); } } }, el('span', { textContent: 'More on: ' + topDown(more).join(', ') }))]));
    };
    row.append(...groups.map(g => {
      const { tint, sign } = FarmMap.signOf(g), i = el('i'), b = el('button', { type: 'button', onclick: () => { views.on = flip(views.on, g, !views.on.includes(g)); views.said = ''; paint(); } }, i, el('span', { textContent: g }));
      i.innerHTML = sign;
      b.style = tint;
      b.dataset.key = g;
      return b;
    }));
    paint();
    return [row, says];
  }

  // ---------- adding and renaming rooms, for the people the server names for it ----------
  const half = {};                                         // a name that is being typed stays when the page is drawn again
  function naming(key, title, value, floors, does) {
    const says = el('p', { role: 'status' }), at = half[key] ||= { name: value, floor: floors[0] || '' };
    const input = el('input', { value: at.name, maxLength: 40, ariaLabel: 'Name of the room', autocomplete: 'off', oninput: () => { at.name = input.value; says.textContent = ''; } });
    const pick = floors.length > 1 ? [el('select', { ariaLabel: 'Floor', onchange: e => { at.floor = e.target.value; } }, ...topDown(floors).map(f => el('option', { value: f, textContent: f, selected: f === at.floor })))] : [];
    const save = el('button', { type: 'button', textContent: 'Save', onclick: async () => {
      const name = input.value.replace(/\s+/g, ' ').trim();
      if (!name) return input.focus();
      if (name === value) { delete half[key]; drawn = ''; return show(); }
      save.disabled = true;
      save.textContent = 'Saving';
      try {
        const { rooms } = await waiting(Server.call(does.action, { ...does.about, name, floor: at.floor, edit: at.edit ||= hex(4) }));   // the same number when it is tried again
        delete half[key];
        work = { ...work, rooms };
        await Store.set('work', work);
        drawn = '';
        input.blur();
        does.then?.(name);
        await show();
        got = 0; refresh(true);
      } catch (err) { says.textContent = err.stop ? err.message : 'No answer. This needs signal.'; if (err.stop) delete at.edit; save.disabled = false; save.textContent = 'Save'; }
    } });
    input.onkeydown = e => { if (e.key === 'Enter') { e.preventDefault(); save.click(); } };
    return fold(key, title, input, ...pick, save, says);
  }
  const addRoom = p => can.includes('rooms') && p.type !== 'Area' ? [naming('add ' + p.id, p.type === 'Building' ? 'Add a room' : 'Add a part', '', [...new Set(work.rooms.filter(r => r.place === p.id && r.box && r.floor !== 'Outside').map(r => r.floor))], { action: 'addRoom', about: { place: p.id } })] : [];
  const renameRoom = (p, room) => can.includes('rooms') && !/^(Exterior|Front Yard|Back Yard)$/.test(room) && roomsOf(p.id).includes(room) ? [naming('name ' + p.id + room, 'Rename', room, [], { action: 'renameRoom', about: { place: p.id, room },
    then: name => { if (view.name === 'place' && view.place === p.id && view.room === room) { view.room = name; window.history.replaceState(view, ''); } } })] : [];

  /** The plans of a place: one is a button with its name, more fold under "Plans". They open in Google Drive, their only home. */
  function papersOf(id) {
    const all = (work.papers || {})[id] || (work.plans[id] ? [['Plans', work.plans[id]]] : []);   // a phone that has not loaded since the update has the old list
    const links = all.map(([name, href]) => el('a', { className: 'open', href, target: '_blank', rel: 'noopener', textContent: name }));
    return links.length > 1 ? [fold('papers', 'Plans', ...links)] : links;
  }

  function page({ place: id, room }, entries) {
    refresh();
    const p = place(id), box = $('placeBox');
    if (!p) { box.replaceChildren(el('p', { textContent: 'That place is no longer in the list.' })); return; }
    const local = entries.filter(e => e.place === id && (!room || e.room === room) && e.state !== 'saved');
    // Leave the page alone when nothing changed, so nothing moves under a finger.
    const now = JSON.stringify([id, room, work, room ? 0 : spotsOf(id), local.map(e => [e.id, e.state])]);
    if (!aim && now === drawn && box.childElementCount || box.contains(document.activeElement) && ['TEXTAREA', 'INPUT', 'SELECT'].includes(document.activeElement.tagName)) return;
    const same = box.dataset.at === id + '/' + (room || ''), were = same ? new Set([...box.querySelectorAll('details[open]')].map(d => d.dataset.key)) : new Set();
    drawn = now;
    box.dataset.at = id + '/' + (room || '');
    seen = [{ place: id, room }, entries];
    if (!same || aim) fresh();
    const goal = aim && 'job ' + aim;
    if (goal) { aim = ''; how.up = [goal]; how.whole = true; }

        const names = room ? [] : roomsOf(id), floors = room ? [] : [...new Set(work.rooms.filter(r => r.place === id && r.box && r.floor !== 'Outside').map(r => r.floor))];
    const also = l => (l.note.match(/Also: (.+)$/) || ['', ''])[1].split(', ');   // an entry can name more rooms or places
    const log = work.log.filter(l => room ? l.place === id && ((l.kind === 'Photo' ? l.note.replace(LEAD, '') : l.note).startsWith(room + ': ') || also(l).includes(room)) : l.place === id || also(l).includes(p.name) || linksOf(l.id).some(x => x.kind === 'Place' && x.id === id)).slice(-30).reverse();
    const units = work.things.filter(t => t.type === 'Extinguisher' && t.area === p.area && (room ? t.sub === room : whole(p)));
    const owned = (work.items || []).filter(inside(p, room));
    const drawings = floors.map(f => [plan(id, f), f]).filter(([d]) => d.length).map(([[d], f]) => [d, f]), others = drawings.slice(1);
    const late = t => t.service && new Date(t.service) < new Date();
    box.replaceChildren(
      ...(drawings.length ? [drawings[0][0], ...viewRow(id, drawings)] : []),
      ...(room ? line(p.name) : []),
      el('button', { className: 'main', type: 'button', textContent: 'New report', onclick: e => ask(e.currentTarget, () => ({ place: id, rooms: room ? [room] : [] })) }),
      ...local.map(e => el('p', { textContent: `${e.kind}${e.note ? ': ' + e.note : ''} (not sent yet, kept on this phone)` })),
      ...jobList(jobsAt(p, room), room),
      ...(names.length ? [fold('rooms', p.type === 'Building' ? 'Rooms' : 'Parts', el('div', { className: 'words' }, ...names.map(n => el('button', { type: 'button', textContent: n, onclick: () => go({ name: 'place', place: id, room: n }) }))), ...topDown(others.map(([, f]) => f)).flatMap(f => [el('h2', { textContent: f }), others.find(o => o[1] === f)[0]]), ...addRoom(p))] : room ? [] : addRoom(p)),
      ...(units.length ? [fold('units', 'Extinguishers', ...units.map(t => fold(t.id, `${t.id}, ${t.spot || t.sub || t.area}${late(t) ? ' (service overdue)' : ''}`,
        ...line([t.size, t.gauge, t.status].filter(Boolean).join(', ')), ...line(t.service && 'Next service: ' + t.service), ...line(t.notes), ...(t.entry ? photosButton(t.entry) : []))))] : []),
      ...(owned.length || Items.news().length ? [fold('items', 'Inventory', ...Items.news(), ...Items.rows(owned, room), ...Items.adder({ place: id, rooms: room ? [room] : [] }))] : []),
      ...['First aid kit', 'Defibrillator'].flatMap(k => work.things.filter(t => t.type === k && t.place === id && (!room || t.sub === room)).map(t => fold(t.entry, [kindName(k), t.sub !== 'General' && !room && t.sub].filter(Boolean).join(', '), ...line(t.spot), ...photosButton(t.entry)))),
      ...panelsAt(id, room).map(t => fold('panel' + t.entry, 'Breakers' + (t.spot ? ': ' + t.spot : panelsAt(id, room).length > 1 && t.sub ? ': ' + t.sub : ''), ...line(room ? '' : t.sub), ...(breakers(t.entry).length ? breakers(t.entry) : line('The list is not filled in yet.')), ...photosButton(t.entry))),
      ...(log.length ? [fold('log', 'Log', ...log.map(logLine))] : []),
      ...goneAt(p, room),
      ...papersOf(room ? '' : id),
      ...(room ? renameRoom(p, room) : []));
    box.querySelectorAll('details').forEach(d => { if (were.has(d.dataset.key)) d.open = true; });
    if (goal) [...box.querySelectorAll('.jobs details')].find(d => d.dataset.key === goal)?.scrollIntoView({ block: 'center' });
  }

  /** The place a job of the Task Tracker belongs to. */
  const aside = p => p.sub === 'Exterior' && ['Water', 'Utility'].includes(p.type);   // a well or a tank beside a building: not everything outside there is about that
  const written = (j, entry) => { const l = entry && work.log.find(l => l.id === entry), p = l && place(l.place); return p && p.area === j.area && (p.sub === j.sub || p.sub === 'General') ? p : null; };
  const placeOf = (j, entry) => written(j, entry) || places.find(p => p.area === j.area && p.sub === j.sub && !aside(p)) || places.find(p => p.area === j.area && p.sub === 'General') || places.find(p => p.area === j.area);
  const finished = entry => work.jobs.some(j => j.status === 'Done' && j.notes.includes('Farm Log ' + entry));
  /** The map has newer things: the page they are looking at gets them too. */
  const again_ = () => { if (view.name === 'place' && seen) page(...seen); };
  return { load, refresh, list, page, again: again_, roomsOf, finished, finishedJobs: () => work.jobs.filter(j => j.status === 'Done'), jobs: () => work.jobs, placeOf, jobOf, jobFor, pressing, entryOf, openJob, mark, tick, ticks, ticksOf, linksOf, doneAt, placesLeft, bare: wordsIn, itemName, troubles, storyOf, logLine, apply, applyItem, zones, history, breakers, photosOf, log: () => work.log, since: () => work.since || 0, pics, secret,  thingOf: entry => [...work.things, ...work.gone || []].find(t => t.entry === entry), rooms: () => work.rooms, items: () => work.items || [] };
})();
