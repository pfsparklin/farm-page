// The list of places, and one page that looks the same for every place and every room:
// Report, rooms, open jobs, finished jobs, the log, plans.
const Places = (() => {
  const SHOWN = 3;             // open jobs shown before "Show all"
  const GROUPS = [['Buildings', ['Building']], ['Whole areas', ['Area']], ['Paddocks and fields', ['Paddock', 'Field', 'Garden', 'Arena']], ['Roads, water and the rest', null]];
  let work = { jobs: [], log: [], rooms: [], plans: {}, things: [] }, got = 0, asking = null, drawn = '';

  const load = async () => { work = await Store.get('work') || work; };
  /** Gets the newest jobs and log. What the phone already has stays on screen meanwhile. */
  function refresh(now) {
    if (!can.includes('work') || (!now && Date.now() - got < 30000)) return asking;
    const from = Date.now();
    return asking ||= Server.call('work').then(async out => {
      delete out.ok;
      if (marking) return;                                  // it may not know yet what was just marked
      work = { ...out, since: from };
      got = Date.now();
      await Store.set('work', work);
      if (!draft) await show();
      Photos.getReady([...work.log.filter(l => !l.by).slice(-25).map(l => l.id).reverse(), ...work.jobs.filter(isOpen).map(j => (j.notes.match(/Farm Log ([0-9a-f]{8})\b/) || [])[1]).filter(Boolean), ...work.things.map(t => t.entry).filter(Boolean)]).catch(() => {});
    }).catch(() => {}).finally(() => { asking = null; });
  }

  const place = id => places.find(p => p.id === id);
  const roomsOf = id => [...new Set(work.rooms.filter(r => r.place === id).map(r => r.name))];
  /** The place that stands for its whole area, such as a building. It shows the jobs of all its rooms. */
  const whole = p => places.find(q => q.area === p.area && q.sub === 'General' && !['Water', 'Utility'].includes(q.type)) === p;
  const jobsAt = (p, room) => work.jobs.filter(j => j.area === p.area && (room ? j.sub === room : whole(p) || (p.sub !== 'General' && j.sub === p.sub)));
  const rank = j => (j.status === 'Idea / Someday' ? 10 : 0) + (j.status === 'In progress' ? 0 : 1) + ({ High: 0, Medium: 2, Low: 4 }[j.rank] ?? 2);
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
  /** The breaker panels of a place, from the log, so one without a pin is there too. */
  const panelsAt = (id, room) => work.log.filter(l => l.place === id && l.note.startsWith('Breaker panel: ')).map(l => {
    const rest = l.note.slice(15), sub = roomsOf(id).find(r => rest.startsWith(r + ': ')) || '';
    return { entry: l.id, sub, spot: sub ? rest.slice(sub.length + 2) : rest };
  }).filter(t => !room || t.sub === room);

  const history = entry => work.history?.[entry] || [];
  /** Shows an update at once. The sheet's own copy follows when it has arrived there. */
  async function apply({ id, status, note, at }) {
    const j = jobFor(id), h = (work.history ||= {})[id] ||= [], when = local(at);
    if (note) h.push([when, '', 'Update', '', note]);
    if (status && j) { h.push([when, '', 'Status', j.status, status]); j.status = status; }
    drawn = '';
    await Store.set('work', work);
  }
  const jobFor = entry => work.jobs.findLast(j => j.notes.includes('Farm Log ' + entry));
  /** The open job of a report, for its pin on the map. */
  const jobOf = entry => work.jobs.find(j => isOpen(j) && j.notes.includes('Farm Log ' + entry));
  let marking = 0;
  /** Shows it done at once and tells the server meanwhile. Without an answer it goes back, and says so. */
  async function mark(j) {
    const was = j.status, done = isOpen(j), find = () => work.jobs.find(x => x.key === j.key) || j;
    const put = (status, trouble = '') => { Object.assign(find(), { status, trouble }); drawn = ''; return show(); };
    marking++;
    put(done ? 'Done' : 'In progress');
    try { await put((await Server.call('done', { job: j.key, done })).status); }
    catch (err) { await put(was, err.stop ? err.message : 'Not saved. This needs signal.'); }
    marking--;
    got = 0;                                               // its history has a new line
    await Store.set('work', { ...work, jobs: work.jobs.map(({ trouble, ...x }) => x) });
    return find().trouble;
  }

  /** What happened to a reported job, and a way to say how it is coming along. */
  function tracks(entry, j) {
    const l = /^[0-9a-f]{8}$/.test(entry || '') && work.log.find(l => l.id === entry);
    if (!l) return [];
    const e = { ...fromLog(l), status: j.status, rank: j.rank };
    return [historyOf(e), ...updateOf(e)];
  }
  function job(j, room) {
    const entry = (j.notes.match(/Farm Log ([\w-]+\d|[0-9a-f]{8})\b/) || [])[1];
    return fold('job' + j.key, (room || j.sub === 'General' || !j.sub ? '' : j.sub + ': ') + j.what,
      ...line([j.status, isOpen(j) && j.rank ? j.rank : '', j.due ? 'due ' + j.due : ''].filter(Boolean).join(', ')), ...line(j.notes),
      ...(entry ? photosButton(entry) : []), ...tracks(entry, j),
      el('button', { type: 'button', textContent: isOpen(j) ? 'Mark done' : 'Open again', onclick: () => mark(j) }), ...(j.trouble ? [el('p', { role: 'status', textContent: j.trouble })] : []));
  }

  // ---------- the drawing of the rooms ----------
  const svg = (tag, at = {}, ...kids) => { const e = document.createElementNS('http://www.w3.org/2000/svg', tag); for (const k in at) e.setAttribute(k, at[k]); e.append(...kids); return e; };
  function plan(id, floor, only) {
    const parts = work.rooms.filter(r => r.place === id && r.floor === floor && r.box);
    if (!parts.length) return [];
    const x1 = Math.min(...parts.map(r => r.box[0])), y1 = Math.min(...parts.map(r => r.box[1])), x2 = Math.max(...parts.map(r => r.box[0] + r.box[2])), y2 = Math.max(...parts.map(r => r.box[1] + r.box[3]));
    const p = place(id);
    const wide = Math.max(x2 - x1, 60);
    return [svg('svg', { class: 'plan', viewBox: `${x1 - 1} ${y1 - 1} ${wide + 2} ${y2 - y1 + 2}`, 'aria-label': `${placeName(id)}, ${floor}` },
      ...[...new Set(parts.map(r => r.name))].map(name => {
        const mine = parts.filter(r => r.name === name);
        const [x, y, w, h] = mine.map(r => r.box).sort((a, b) => b[2] * b[3] - a[2] * a[3])[0];   // the name goes in the biggest part
        const turn = h > w * 1.6, along = turn ? h : w, across = turn ? w : h;
        const one = name.length * .58, words = name.split(' '), long = Math.max(...words.map(t => t.length)) * .58;
        const flat = Math.min(3.4, along * .92 / one, across * .8), stacked = Math.min(3.4, along * .92 / long, across * .85 / words.length / 1.15);
        const lines = stacked > flat ? words : [name], size = Math.max(flat, stacked), cx = x + w / 2, cy = y + h / 2;
        const g = svg('g', { role: 'button', tabindex: 0, 'aria-label': name, class: jobsAt(p, name).some(isOpen) ? 'busy' : '' },
          ...mine.map(r => svg('rect', { x: r.box[0], y: r.box[1], width: r.box[2], height: r.box[3] })),
          svg('text', { 'font-size': size, transform: turn ? `rotate(-90 ${cx} ${cy})` : '' }, ...lines.map((t, i) => { const s = svg('tspan', { x: cx, y: cy + (i - (lines.length - 1) / 2) * size * 1.15 }); s.textContent = t; return s; })));
        g.onclick = () => go({ name: 'place', place: id, room: name });
        g.onkeydown = e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); g.onclick(); } };
        return g;
      }))];
  }

  // ---------- adding and renaming rooms, for the people the server names for it ----------
  const half = {};                                         // a name that is being typed stays when the page is drawn again
  function naming(key, title, value, floors, does) {
    const says = el('p', { role: 'status' }), at = half[key] ||= { name: value, floor: floors[0] || '' };
    const input = el('input', { value: at.name, maxLength: 40, ariaLabel: 'Name of the room', autocomplete: 'off', oninput: () => { at.name = input.value; says.textContent = ''; } });
    const pick = floors.length > 1 ? [el('select', { ariaLabel: 'Floor', onchange: e => { at.floor = e.target.value; } }, ...floors.map(f => el('option', { value: f, textContent: f, selected: f === at.floor })))] : [];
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
  const addRoom = p => can.includes('rooms') && p.type !== 'Area' ? [naming('add ' + p.id, p.type === 'Building' ? 'Add a room' : 'Add a part', '', [...new Set(work.rooms.filter(r => r.place === p.id && r.box).map(r => r.floor))], { action: 'addRoom', about: { place: p.id } })] : [];
  const renameRoom = (p, room) => can.includes('rooms') && !/^(Exterior|Front Yard|Back Yard)$/.test(room) && roomsOf(p.id).includes(room) ? [naming('name ' + p.id + room, 'Rename', room, [], { action: 'renameRoom', about: { place: p.id, room },
    then: name => { if (view.name === 'place' && view.place === p.id && view.room === room) { view.room = name; window.history.replaceState(view, ''); } } })] : [];

  function page({ place: id, room }, entries) {
    refresh();
    const p = place(id), box = $('placeBox');
    if (!p) { box.replaceChildren(el('p', { textContent: 'That place is no longer in the list.' })); return; }
    const local = entries.filter(e => e.place === id && (!room || e.room === room) && e.state !== 'saved');
    // Leave the page alone when nothing changed, so nothing moves under a finger.
    const now = JSON.stringify([id, room, work, local.map(e => [e.id, e.state])]);
    if (now === drawn && box.childElementCount || box.contains(document.activeElement) && ['TEXTAREA', 'INPUT', 'SELECT'].includes(document.activeElement.tagName)) return;
    const same = box.dataset.at === id + '/' + (room || ''), were = same ? new Set([...box.querySelectorAll('details[open]')].map(d => d.dataset.key)) : new Set();
    drawn = now;
    box.dataset.at = id + '/' + (room || '');

    const jobs = jobsAt(p, room).sort((a, b) => rank(a) - rank(b)), open = jobs.filter(isOpen), done = jobs.filter(j => !isOpen(j));
    const names = room ? [] : roomsOf(id), floors = room ? [] : [...new Set(work.rooms.filter(r => r.place === id && r.box).map(r => r.floor))];
    const also = l => (l.note.match(/Also: (.+)$/) || ['', ''])[1].split(', ');   // an entry can name more rooms or places
    const log = work.log.filter(l => room ? l.place === id && (l.note.replace(LEAD, '').startsWith(room + ': ') || also(l).includes(room)) : l.place === id || also(l).includes(p.name)).slice(-30).reverse();
    const units = work.things.filter(t => t.type === 'Extinguisher' && t.area === p.area && (room ? t.sub === room : whole(p)));
    const late = t => t.service && new Date(t.service) < new Date();
    box.replaceChildren(
      ...(floors.length ? plan(id, floors[0]) : []),
      ...(room ? line(p.name) : []),
      el('button', { className: 'main', type: 'button', textContent: 'New report', onclick: e => ask(e.currentTarget, () => ({ place: id, rooms: room ? [room] : [] })) }),
      ...local.map(e => el('p', { textContent: `${e.kind}${e.note ? ': ' + e.note : ''} (not sent yet, kept on this phone)` })),
      ...(open.length ? [] : line('Nothing open here')),
      ...open.slice(0, SHOWN).map(j => { const d = job(j, room); d.className = 'todo'; return d; }),
      ...(open.length > SHOWN ? [fold('more', 'Show all open', ...open.slice(SHOWN).map(j => job(j, room)))] : []),
      ...(names.length ? [fold('rooms', p.type === 'Building' ? 'Rooms' : 'Parts', el('div', { className: 'words' }, ...names.map(n => el('button', { type: 'button', textContent: n, onclick: () => go({ name: 'place', place: id, room: n }) }))), ...floors.slice(1).flatMap(f => [el('h2', { textContent: f }), ...plan(id, f)]), ...addRoom(p))] : room ? [] : addRoom(p)),
      ...(done.length ? [fold('done', 'Finished', ...done.map(j => job(j, room)))] : []),
      ...(units.length ? [fold('units', 'Extinguishers', ...units.map(t => fold(t.id, `${t.id}, ${t.spot || t.sub || t.area}${late(t) ? ' (service overdue)' : ''}`,
        ...line([t.size, t.gauge, t.status].filter(Boolean).join(', ')), ...line(t.service && 'Next service: ' + t.service), ...line(t.notes), ...(t.entry ? photosButton(t.entry) : []))))] : []),
      ...['First aid kit', 'Defibrillator'].flatMap(k => work.things.filter(t => t.type === k && t.place === id && (!room || t.sub === room)).map(t => fold(t.entry, [k, t.sub !== 'General' && !room && t.sub].filter(Boolean).join(', '), ...line(t.spot), ...photosButton(t.entry)))),
      ...panelsAt(id, room).map(t => fold('panel' + t.entry, 'Breakers' + (t.spot ? ': ' + t.spot : panelsAt(id, room).length > 1 && t.sub ? ': ' + t.sub : ''), ...line(room ? '' : t.sub), ...(breakers(t.entry).length ? breakers(t.entry) : line('The list is not filled in yet.')), ...photosButton(t.entry))),
      ...(log.length ? [fold('log', 'Log', ...log.map(l => fold(l.id, `${l.date}, ${l.by ? l.by + ', ' : ''}${l.kind}${l.note ? ': ' + (l.note.length > 90 ? l.note.slice(0, 88) + '…' : l.note) : ''}`, ...line(l.note.length > 90 ? l.note : ''), ...photosButton(l.id))))] : []),
      ...(!room && work.plans[id] ? [el('a', { className: 'open', href: work.plans[id], target: '_blank', rel: 'noopener', textContent: 'Plans' })] : []),
      ...(room ? renameRoom(p, room) : []));
    box.querySelectorAll('details').forEach(d => { if (were.has(d.dataset.key)) d.open = true; });
  }

  /** The place a job of the Task Tracker belongs to. */
  const placeOf = j => places.find(p => p.area === j.area && p.sub === j.sub) || places.find(p => p.area === j.area && p.sub === 'General') || places.find(p => p.area === j.area);
  const finished = entry => work.jobs.some(j => j.status === 'Done' && j.notes.includes('Farm Log ' + entry));
  return { load, refresh, list, page, roomsOf, finished, finishedJobs: () => work.jobs.filter(j => j.status === 'Done'), placeOf, jobOf, jobFor, mark, apply, history, breakers, photosOf, log: () => work.log, since: () => work.since || 0, pics, secret,  thingOf: entry => work.things.find(t => t.entry === entry), rooms: () => work.rooms };
})();
