// The owner's own daily card: what to do today, the plan for the next workday, and what got done before. Only the owner's phones get it.
// The lines are kept in the private sheet (tab "Card"). Whatever changes here shows at once and waits on the phone until there is signal.
const Today = (() => {
  let card = { rows: [], off: [] }, got = 0, asking = null, again = false, made = 0, drawn = '';
  let open = [], folds = [], gone = null, drag = null, slid = 0, typed = {}, editing = '';   // what is unfolded; the line that just went away; the one under the finger; half-written new lines; the line whose words are being changed

  // ---------- days ----------
  const DAY = 864e5, noon = d => new Date(d + 'T12:00');
  const step = (d, by) => { do d = day(new Date(noon(d).getTime() + by * DAY)); while (!works(d)); return d; };
  const works = d => ![0, 6].includes(noon(d).getDay()) && !card.off.includes(d);
  /** The day the card is for: today, or on a day off the next workday. And the workdays around it. */
  const days = () => { const now = day(new Date()), on = works(now) ? now : step(now, 1); return { now, on, next: step(on, 1), last: step(now, -1) }; };
  const long = d => noon(d).toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric' });
  const near = (d, now) => ({ 0: 'Today', 1: 'Tomorrow', [-1]: 'Yesterday' })[Math.round((noon(d) - noon(now)) / DAY)];
  const nameOf = (d, now) => near(d, now) || noon(d).toLocaleDateString('en-US', { weekday: 'long' });

  // ---------- what the phone knows, and what the server knows ----------
  const load = async () => { card = await Store.get('card') || card; };
  const applied = (rows, { id, set, at }) => {
    const change = r => ({ ...r, ...set, ...('done' in set && r.job && !(set.step ?? r.step) && { closed: !!set.done }) });
    return rows.some(r => r.id === id) ? rows.map(r => r.id === id ? change(r) : r) : set.what ? [...rows, change({ id, day: '', at, what: '', job: '', step: false, done: '', off: '', by: '' })] : rows;
  };
  const waiting_ = async () => (await Store.get('updates') || []).filter(u => u.action === 'card' && !u.why);
  function refresh(now) {
    if (now && asking) { again = true; return asking; }
    if (!can.includes('card') || (!now && Date.now() - got < 30000)) return asking;
    return asking ||= (async () => {
      const before = await waiting_(), from = made, { rows, off } = await Server.call('today');
      if (from !== made) return void (again = true);         // changed meanwhile: this may be older
      card = { rows: [...before, ...await waiting_()].reduce(applied, rows), off };
      got = Date.now();
      await Store.set('card', card);
      if (!draft && view.name === 'today') page();
    })().catch(() => {}).finally(() => { asking = null; if (again) { again = false; refresh(true); } });
  }
  /** One change to one line. "quiet": it already looks so on the screen. */
  async function change(id, set, quiet, more) {
    made++;
    const u = { action: 'card', edit: hex(4), id, at: Date.now(), set, ...more };
    card = { ...card, rows: applied(card.rows, u) };
    if (!quiet) page(true); else drawn = '';
    await Promise.all([Store.alter('updates', (now = []) => [...now, u]), Store.set('card', card)]);
    send();
  }
  /** A job about several things remembers which were still open, so a second tap opens only those again. */
  const were = {};
  function check(r, j, whole) {
    const entry = whole && j && Places.entryOf(j);
    if (!r.done && entry) were[r.id] = Places.linksOf(entry).filter(l => !l.done).map(l => l.key);
    change(r.id, { done: r.done ? '' : stamp() }, false, r.done && were[r.id]?.length ? { things: were[r.id] } : {});
  }
  const stamp = () => local(Date.now());

  // ---------- the lists ----------
  const inOrder = (a, b) => a.at - b.at;
  const live = () => card.rows.filter(r => !r.off && !r.note);
  /** Whatever was planned for a day before and isn't done yet is simply there today. */
  const lists = ({ now, on, last }) => ({
    today: live().filter(r => r.day <= on && (!r.done || r.done.slice(0, 10) === now)).sort(inOrder),
    next: live().filter(r => r.day > on && (!r.done || r.done.slice(0, 10) === now)).sort(inOrder),
    past: live().filter(r => r.done && r.done.slice(0, 10) >= last && r.done.slice(0, 10) < now).sort((a, b) => a.done < b.done ? -1 : 1),
  });
  const endOf = (d, list) => Math.max(Math.round(Date.parse(d + 'T00:00:00Z') / DAY) * 100, ...list.map(r => r.at)) + 1;
  const jobOf = r => r.job && Places.jobs().find(j => j.key === r.job);
  const whereOf = j => { const p = Places.placeOf(j); return [p?.name || j.area, j.sub !== 'General' && j.sub !== p?.sub && j.sub].filter(Boolean).join(', '); };

  // ---------- one line ----------
  const GRIP = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 9h14M5 15h14"/></svg>';
  function row(r, to) {
    const j = jobOf(r), whole = r.job && !r.step, { thing, todo } = titleOf({ title: r.what }), small = r.done && whole && r.closed ? 'Job closed' : todo, up = open.includes(r.id);
    const tick = button('', () => check(r, j, whole), { className: 'tick', ariaPressed: String(!!r.done), ariaLabel: 'Done: ' + r.what });
    const what = button('', () => { if (Date.now() - slid < 300) return; open = flip(open, r.id, !up); page(true); }, { className: 'what', ariaExpanded: String(up), ariaLabel: r.what });
    what.append(el('b', { textContent: thing }), ...(small ? [el('small', { textContent: small })] : []));
    const grip = button('', () => {}, { className: 'grip', ariaLabel: 'Move up or down: ' + r.what });
    grip.innerHTML = GRIP;
    grip.onkeydown = e => { const by = { ArrowUp: -1, ArrowDown: 1 }[e.key]; if (by) { e.preventDefault(); shift(box, by); } };
    tick.dataset.k = 'tick ' + r.id; what.dataset.k = 'what ' + r.id; grip.dataset.k = 'grip ' + r.id;
    const box = el('div', { className: 'duty' + (r.done ? ' done' : '') }, el('div', { className: 'strip' }, tick, editing === r.id ? wordsOf(r) : what, grip));
    box.dataset.id = r.id;
    if (up) box.append(more(r, j, whole, to));
    return box;
  }
  /** The words themselves turn into a box. Leaving it saves them. */
  function wordsOf(r) {
    const field = el('textarea', { rows: 1, maxLength: 300, value: r.what, ariaLabel: 'What to do', enterKeyHint: 'done' });
    field.onblur = () => {
      const t = field.value.trim();
      editing = '';
      if (t && t !== r.what) { r.what = t; change(r.id, { what: t }, true); }
      setTimeout(() => page(true), 250);                   // not at once: the tap that left the box may be on a button here
    };
    field.onkeydown = e => { if (e.key === 'Enter') { e.preventDefault(); field.blur(); } };
    field.dataset.k = 'field ' + r.id;
    return field;
  }
  /** What unfolds under a line: what a tick does, where it can go. */
  function more(r, j, whole, to) {
    return el('div', { className: 'more' },
      ...(j ? [el('small', { textContent: whereOf(j) })] : []),
      ...(j && !r.done ? [el('small', { textContent: 'When checked off' }), el('div', { className: 'onlyBy', role: 'group', ariaLabel: 'What a check mark does' },
        button('Closes the job', () => whole || change(r.id, { step: false }), { ariaPressed: String(!!whole) }),
        button('Only a step', () => { if (whole) change(r.id, { step: true }); }, { ariaPressed: String(!whole) }))] : []),
      el('div', { className: 'acts wrap' },
        ...(r.done ? [] : [button(to.says, () => away(r, { day: to.day, at: endOf(to.day, to.list) }, to.said))]),
        ...(j ? [button('Open the job', () => { const p = Places.placeOf(j); if (p) Places.openJob(j, p.id, j.sub); })] : []),
        button('Edit', () => { editing = r.id; page(true); const f = root.querySelector('.strip textarea'); f.focus(); f.setSelectionRange(f.value.length, f.value.length); }),
        button('Remove', () => away(r, { off: stamp() }, 'Removed'), { className: 'quiet' })));
  }
  /** It leaves this list. Its place says where it went and brings it back, for ten seconds. */
  function away(r, set, said) {
    const back = 'off' in set ? { off: '' } : { day: r.day, at: r.at };
    clearTimeout(gone?.timer);
    gone = { r, said, back, timer: setTimeout(() => { gone = null; if (view.name === 'today') page(true); }, 10000) };
    open = flip(open, r.id, false);
    change(r.id, set);
  }
  const wentAway = () => {
    const g = gone, line = el('div', { className: 'duty went' }, el('span', { textContent: g.said + ': ' + g.r.what }), button('Undo', () => { clearTimeout(g.timer); gone = null; change(g.r.id, g.back); }));
    line.setAttribute('role', 'status');
    return line;
  };

  // ---------- moving a line: hold and drag, or the arrow keys on its handle ----------
  /** The line goes between the two it now lies between. Only this one gets a new number, and the day of the list it is in. */
  function settle(box) {
    const id = box.dataset.id, near = s => { let b = box[s]; while (b && !b.dataset.id) b = b[s]; return b && card.rows.find(r => r.id === b.dataset.id); };
    const up = near('previousElementSibling'), down = near('nextElementSibling'), me = card.rows.find(r => r.id === id);
    if (!me || (!up && !down) || (!up || up.at < me.at) && (!down || me.at < down.at)) return;
    change(id, { at: up && down ? (up.at + down.at) / 2 : up ? up.at + 1 : down.at - 1 });
  }
  function shift(box, by) {
    const other = by < 0 ? box.previousElementSibling : box.nextElementSibling;
    if (!other?.dataset.id) return;
    by < 0 ? other.before(box) : other.after(box);
    settle(box);
    root.querySelector(`[data-k="grip ${box.dataset.id}"]`)?.focus();
  }
  const root = $('todayBox');
  let held = 0;
  root.addEventListener('pointerdown', e => {
    const bar = e.target.closest('.duty > .strip'), box = bar?.parentElement;
    if (!box?.dataset.id || drag || e.button) return;
    const grip = !!e.target.closest('.grip');
    if (e.target.closest('.tick')) return;
    const start = { box, id: e.pointerId, y: e.clientY, last: e.clientY };
    clearTimeout(held);
    if (grip) lift(start); else { held = setTimeout(() => lift(start), 350); drag = null; root.dataset.y = e.clientY; }
  });
  function lift(s) {
    drag = { ...s, top: s.box.getBoundingClientRect().top + scrollY };
    s.box.classList.add('held');
  }
  addEventListener('pointermove', e => {
    if (!drag) { if (held && Math.abs(e.clientY - root.dataset.y) > 8) { clearTimeout(held); held = 0; } return; }
    if (e.pointerId !== drag.id) return;
    drag.last = e.clientY;
    follow();
  });
  /** The line stays under the finger, and the others make room. Near the edge of the screen the page moves along. */
  function follow() {
    const { box, y, last } = drag;
    const edge = last < 70 ? -8 : last > innerHeight - 50 ? 8 : 0;
    if (edge) { scrollBy(0, edge); cancelAnimationFrame(drag.frame); drag.frame = requestAnimationFrame(() => drag && follow()); }
    box.style.transform = '';
    const want = drag.top - (drag.from ??= scrollY) + last - y;
    for (;;) {
      const here = box.getBoundingClientRect(), up = box.previousElementSibling, down = box.nextElementSibling;
      if (up?.dataset.id && want < up.getBoundingClientRect().top + up.offsetHeight / 2 && want < here.top) { up.before(box); continue; }
      if (down?.dataset.id && want + here.height > down.getBoundingClientRect().top + down.offsetHeight / 2 && want > here.top) { down.after(box); continue; }
      box.style.transform = `translateY(${want - here.top}px)`;
      break;
    }
  }
  function drop(e) {
    clearTimeout(held); held = 0;
    if (!drag || e.pointerId !== drag.id) return;
    const { box, y, last } = drag;
    cancelAnimationFrame(drag.frame);
    drag = null;
    box.style.transform = '';
    box.classList.remove('held');
    if (Math.abs(last - y) > 3 || e.type === 'pointercancel') slid = Date.now();
    settle(box);
    page();
  }
  addEventListener('pointerup', drop);
  addEventListener('pointercancel', drop);
  root.addEventListener('touchmove', e => { if (drag) e.preventDefault(); }, { passive: false });   // the page itself lies still meanwhile
  root.addEventListener('contextmenu', e => { if (drag || held) e.preventDefault(); });

  // ---------- adding a line ----------
  /** Words of their own, or an open job from the Task Tracker that has those words. */
  function adder(key, d, list) {
    const field = el('input', { maxLength: 300, placeholder: 'Add a job', ariaLabel: 'Add a job', autocomplete: 'off', enterKeyHint: 'done', value: typed[key] || '' }), found = el('div', { className: 'found' });
    const put = (what, more = {}) => { typed[key] = ''; change(hex(4), { day: d, at: endOf(d, list), what, by: 'Peter', ...more }).then(() => root.querySelector(`[data-k="add ${key}"]`)?.focus({ preventScroll: true })); };
    const go = () => { const t = field.value.trim(); if (t) put(t); else field.focus(); };
    const look = () => {
      const t = field.value.trim(), on = live().filter(r => !r.done).map(r => r.job);
      const jobs = t.length < 3 ? [] : Items.search(Places.jobs().filter(j => j.status !== 'Done' && !on.includes(j.key)), t, j => [[j.title || j.what, 4], [j.what, 3], [whereOf(j), 2]], j => j.title || j.what);
      found.replaceChildren(...(jobs.all ? jobs.items.slice(0, 3) : []).map(j => {
        const b = button('', () => put(j.title || j.what, { job: j.key, step: false }));
        b.append(el('b', { textContent: j.title || j.what }), el('small', { textContent: 'From the task list, ' + whereOf(j) }));
        return b;
      }));
    };
    field.oninput = () => { typed[key] = field.value; look(); };
    field.onkeydown = e => { if (e.key === 'Enter') { e.preventDefault(); go(); } };
    field.dataset.k = 'add ' + key;
    look();
    return el('div', { className: 'adder' }, el('div', { className: 'strip' }, field, button('Add', go)), found);
  }

  // ---------- the page ----------
  const fold = (key, title, ...kids) => {
    const d = el('details', { open: folds.includes(key) }, el('summary', { textContent: title }), el('div', {}, ...kids));
    d.addEventListener('toggle', () => { if (d.isConnected) folds = flip(folds, key, d.open); });
    return d;
  };
  const line = t => el('p', { textContent: t });
  const weather = d => card.rows.filter(r => r.note && r.day === d).slice(-1).map(r => line(r.what));
  function page(now) {
    if (view.name !== 'today') return;
    refresh();
    const d = days(), { today, next, past } = lists(d), busy = document.activeElement;
    const key = JSON.stringify([d, today, next, past, card.rows.filter(r => r.note), open, gone?.r.id, have?.updates?.filter(u => u.action === 'card' && u.why), Places.jobs().length, [...today, ...next].map(r => jobOf(r)?.sub)]);
    if (drag || editing && root.contains(busy) && busy.dataset.k === 'field ' + editing || !now && (key === drawn && root.childElementCount || root.contains(busy) && busy.matches('input, textarea'))) return;   // nothing moves under a finger or while somebody types
    drawn = key;
    const focus = root.contains(busy) && busy.dataset.k, goes = (day, list) => { const to = nameOf(day, d.now).replace('To', 'to'); return { says: `Move to ${to}`, said: `Moved to ${to}`, day, list }; };
    const later = goes(d.next, next), sooner = goes(d.on, today);
    const rowsOf = (list, to, mine) => {
      const out = list.map(r => row(r, to));
      if (gone && mine(gone.r)) { const i = list.findIndex(r => r.at > gone.r.at); out.splice(i < 0 ? out.length : i, 0, wentAway()); }
      return el('div', { className: 'lines' }, ...out);
    };
    root.replaceChildren(
      ...refused(),
      el('h2', { textContent: d.on === d.now ? long(d.on) : `Next workday: ${long(d.on)}` }), ...weather(d.on),
      ...(today.length || gone?.r.day <= d.on ? [] : [line(got || navigator.onLine === false || card.rows.length ? 'Nothing planned.' : 'Getting the card.')]),
      rowsOf(today, later, r => r.day <= d.on), adder('today', d.on, today),
      fold('next', nameOf(d.next, d.now), ...weather(d.next), rowsOf(next, sooner, r => r.day > d.on), adder('next', d.next, next)),
      fold('past', nameOf(d.last, d.now), ...(past.length ? [el('ul', { className: 'did' }, ...past.map(r => el('li', { textContent: r.what })))] : [line('Nothing was checked off.')])),
      el('p', { className: 'secret', textContent: 'Only you can see this page.' }));
    if (focus) root.querySelector(`[data-k="${focus}"]`)?.focus({ preventScroll: true });
  }
  /** What the server turned down, until it has been read. */
  const refused = () => (have?.updates || []).filter(u => u.action === 'card' && u.why).slice(0, 1).map(u => el('div', { className: 'refused' }, line(`Change not saved. ${u.why}`),
    button('OK', async () => { await Store.alter('updates', (now = []) => now.filter(x => !(x.action === 'card' && x.why))); drawn = ''; show(); refresh(true); }, { className: 'quiet' })));
  /** Next time it opens with today on top and the rest folded. */
  function leave() {
    if (!drawn) return;
    open = []; folds = []; drawn = editing = '';
    clearTimeout(gone?.timer); gone = null;
    root.replaceChildren();
  }
  setInterval(() => { if (!document.hidden && !draft && view.name === 'today') page(); }, 30000);   // past midnight it is another day
  return { load, refresh, page, leave };
})();
