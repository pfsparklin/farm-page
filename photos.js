// Photos inside the app: a picture shows at once, a tap makes it fill the screen, and the full one is only fetched when somebody zooms in.
// "id" is the photo's number, "<report>-<n>". Small copies stay on the phone, except of what only Peter and Tyler may see.
const Photos = (() => {
  const SMALL = 1200;                                      // pixels on the long side: sharp on a phone's whole screen
  const have = new Map(), full = new Map(), asking = new Map(), lists = new Map(), open = new Set();   // small ones, full ones, what is on its way, the photos of each report, and which reports show theirs
  const link = blob => URL.createObjectURL(blob);
  const own = new WeakMap(), urlOf = blob => own.get(blob) || (own.set(blob, link(blob)), own.get(blob));   // photos this phone still has itself
  const why = err => err.stop ? err.message : 'No answer. Photos need signal.';

  /** A smaller copy of a picture. */
  async function smaller(blob) {
    const img = await createImageBitmap(blob, { imageOrientation: 'from-image' });
    try { return await copyOf(img, SMALL, .8); } finally { img.close(); }
  }
  let sending = Promise.resolve();
  function hold(id, blob, secret) {
    const url = link(blob);
    have.set(id, url);
    if (!secret && can.includes('small')) Pics.keep(id, blob).catch(() => {});   // only a farm that says what is private
    if (have.size > 150) for (const [k, u] of have) if (![...document.images].some(i => i.src === u)) { have.delete(k); URL.revokeObjectURL(u); if (have.size <= 100) break; }
    return url;
  }
  /** What the server sent for a photo. When there was no small copy yet, this phone makes it and sends it back for the next time. */
  async function take(id, out, early = () => {}) {
    if (out.size === 'small') return hold(id, fromBase64(out.data), out.secret);
    if (out.size === 'stamp') { early(link(fromBase64(out.data))); out = await Server.call('photo', { id }); }
    const big = fromBase64(out.data), small = await smaller(big).catch(() => null);
    keepFull(id, big);
    if (small && can.includes('small')) sending = sending.then(async () => Server.call('small', { id, data: await toBase64(small) })).catch(() => {});
    return hold(id, small || big, out.secret);
  }
  function keepFull(id, blob) {
    full.set(id, link(blob));
    if (full.size > 6 && !viewer) { const [k, u] = full.entries().next().value; full.delete(k); URL.revokeObjectURL(u); }
    return full.get(id);
  }
  /** The small copy: from this page, from the phone, or else from the farm's photos. "early" gets a rough one first. */
  function small(id, early) {
    if (have.has(id)) return have.get(id);
    if (!asking.has(id)) asking.set(id, (async () => {
      const kept = await Pics.get(id).catch(() => null);
      if (kept) { have.set(id, link(kept)); return have.get(id); }
      return take(id, await Server.call('photo', { id, size: 'small' }, 45000), early);
    })().finally(() => asking.delete(id)));
    return asking.get(id);
  }
  async function original(id) {
    if (full.has(id)) return full.get(id);
    return keepFull(id, fromBase64((await Server.call('photo', { id })).data));
  }

  /** Which photos a report has. The phone mostly knows; else the server is asked, and sends the first one along. */
  const knows = entry => Places.pics(entry) || lists.get(entry);
  async function photosOf(entry) {
    if (knows(entry)) return knows(entry);
    const out = await Server.call('photos', { entry, first: 'small' }, 45000), [id] = out.photos;
    lists.set(entry, out.photos);
    if (id && out.first && !have.has(id) && !asking.has(id)) asking.set(id, take(id, out.first).finally(() => asking.delete(id)));
    return out.photos;
  }
  let ahead = 0;
  /** Gets the photos ready that somebody is most likely to look at: open problems, what has a pin, and their own newest reports. Quietly, a few at a time. */
  async function getReady(entries) {
    if (!can.includes('small') || document.hidden || navigator.connection?.saveData || Date.now() - ahead < 600000) return;
    ahead = Date.now();
    const kept = new Set((await Store.keys('pic:')).map(k => k.slice(4)));
    const ids = [...new Set(entries.filter(e => !Places.secret(e)).flatMap(e => Places.pics(e) || []))].filter(id => !kept.has(id)).slice(0, 150);
    for (let n = 0; n < ids.length && !document.hidden; n += 12) {
      try { for (const { id, data } of (await Server.call('photos', { ids: ids.slice(n, n + 12) }, 45000)).list) await Pics.keep(id, fromBase64(data)); } catch { return; }
      await new Promise(ok => setTimeout(ok, 1500));       // nothing the person does has to wait for this
    }
  }

  /** One picture to tap. It has its size before the picture is there, so nothing jumps. */
  function tile(list, i) {
    const p = list[i], b = el('button', { type: 'button', className: 'shot', ariaLabel: `Photo ${i + 1}, open it`, onclick: () => { if (b.dataset.no) return fill(); show(list, i, b); } });
    const put = (url, rough) => { b.classList.remove('wait'); b.classList.toggle('rough', !!rough); const img = b.querySelector('img'); if (img) img.src = url; else b.replaceChildren(el('img', { src: url, alt: '' })); };
    const fill = async () => {
      delete b.dataset.no;
      if (p.blob) return put(urlOf(p.blob));
      const got = small(p.id, url => put(url, true));
      if (typeof got === 'string') return put(got);
      if (!b.querySelector('img')) { b.classList.add('wait'); b.replaceChildren(); }
      try { put(await got); } catch (err) {
        b.classList.remove('wait');
        if (!b.querySelector('img')) { b.replaceChildren(el('span', { textContent: err.stop ? err.message : 'No answer. Tap to try again.' })); b.dataset.no = 1; }
      }
    };
    fill();
    return b;
  }
  const tiles = list => list.map((p, i) => tile(list, i));
  /** Pictures of which the phone already knows the numbers, or that it still has itself. */
  const row = list => list.length ? [el('div', { className: 'strip' }, ...tiles(list))] : [];
  /** All pictures of a report. The first place is there at once, with a soft glow until the picture comes. */
  function strip(entry, none = 'No photos.') {
    const box = el('div', { className: 'strip' }), put = ids => box.replaceChildren(...(ids.length ? tiles(ids.map(id => ({ id }))) : none ? [el('p', { textContent: none })] : []));
    if (knows(entry)) { put(knows(entry)); return box; }
    box.append(el('span', { className: 'shot wait', role: 'status', ariaLabel: 'Getting the photos' }));
    photosOf(entry).then(put, err => box.replaceChildren(el('p', { textContent: why(err) })));
    return box;
  }
  /** "Show photos" on a page. A report that shows its photos keeps them when the page is drawn again. */
  function button(entry) {
    if (open.has(entry)) return [strip(entry)];
    return [el('button', { type: 'button', textContent: 'Show photos', onclick: e => { open.add(entry); e.target.replaceWith(strip(entry)); } })];
  }

  // ---------- one picture on the whole screen ----------
  let viewer = null, leaving = 0;
  function show(list, i, from) {
    if (viewer) return;
    const stage = el('div', { className: 'stage' }), says = el('p', { role: 'status' }), shut = el('button', { type: 'button', className: 'x', ariaLabel: 'Close the photo', onclick: () => close() });
    const step = (by, name) => el('button', { type: 'button', className: name, ariaLabel: by < 0 ? 'Photo before' : 'Next photo', onclick: () => turn(by) });
    const box = el('div', { id: 'viewer', role: 'dialog', ariaModal: 'true', ariaLabel: 'Photo' }, stage, says, ...(list.length > 1 ? [step(-1, 'before'), step(1, 'next')] : []), shut);
    let k = 1, x = 0, y = 0, slides = [], drag = null, fingers = new Map(), tapped = 0, moving = false;
    const sheet = n => {                                     // one picture, as large as fits
      const p = list[n], img = el('img', { alt: `Photo ${n + 1}`, draggable: false }), s = el('div', { className: 'slide' }, img);
      s.img = img;
      if (!p) return s;
      const mini = p.blob ? urlOf(p.blob) : small(p.id, url => { img.src ||= url; });
      s.sharp = !!p.blob || full.has(p.id);
      if (s.sharp) img.src = p.blob ? mini : full.get(p.id);
      else if (typeof mini === 'string') img.src = mini;
      else { s.classList.add('wait'); mini.then(url => { if (!s.sharp) img.src = url; s.classList.remove('wait'); }, err => { s.classList.remove('wait'); if (s === slides[1]) says.textContent = why(err); }); }
      return s;
    };
    const lay = () => { slides = [i - 1, i, i + 1].map(sheet); slides.forEach((s, n) => { s.style.transform = `translateX(${(n - 1) * 104}%)`; }); stage.replaceChildren(...slides); stage.style.transform = ''; k = 1; x = y = 0; says.textContent = ''; box.classList.toggle('first', !i); box.classList.toggle('last', i === list.length - 1); };
    const fits = () => { const { naturalWidth: w, naturalHeight: h } = slides[1].img, f = w ? Math.min(innerWidth / w, innerHeight / h) : 1; return [w * f, h * f]; };
    const place = soft => {
      const [w, h] = fits(), mx = Math.max(0, (w * k - innerWidth) / 2), my = Math.max(0, (h * k - innerHeight) / 2);
      x = Math.max(-mx, Math.min(mx, x)); y = Math.max(-my, Math.min(my, y));
      const { style } = slides[1].img;
      style.transition = soft ? 'transform .2s' : '';
      style.transform = `translate(${x}px, ${y}px) scale(${k})`;
      box.classList.toggle('closer', k > 1.01);
      if (k > 1.15) sharpen();
    };
    /** Zooms, while the spot under the fingers stays where it is. */
    const zoom = (to, cx, cy, soft) => { to = Math.max(1, Math.min(7, to)); const dx = cx - innerWidth / 2, dy = cy - innerHeight / 2, f = to / k; x = dx - (dx - x) * f; y = dy - (dy - y) * f; k = to; place(soft); };
    async function sharpen() {
      const s = slides[1], p = list[i];
      if (s.sharp || !p.id) return;
      s.sharp = true;
      says.textContent = 'Getting the full picture';
      try {
        const url = await original(p.id), test = el('img', { src: url });
        await test.decode();
        s.img.src = url;
        if (s === slides[1]) says.textContent = '';
      } catch { s.sharp = false; if (s === slides[1]) says.textContent = 'The full picture needs signal.'; }
    }
    function turn(by) {
      if (moving) return;
      const to = i + by, ok = to >= 0 && to < list.length;
      moving = true;
      stage.style.transition = 'transform .2s ease-out';
      stage.style.transform = ok ? `translateX(${-by * 104}%)` : '';
      setTimeout(() => { moving = false; stage.style.transition = ''; if (!viewer || !ok) return; i = to; lay(); }, 210);
    }
    const mid = () => { const [a, b] = [...fingers.values()]; return { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2, d: Math.hypot(a.x - b.x, a.y - b.y) || 1 }; };
    box.addEventListener('pointerdown', e => {             // a swipe may also begin on an arrow
      if (e.button > 0 || moving) return;
      if (!e.target.closest('button')) stage.setPointerCapture(e.pointerId);
      fingers.set(e.pointerId, { x: e.clientX, y: e.clientY });
      drag = fingers.size === 2 ? { ...mid(), k } : fingers.size === 1 ? { sx: e.clientX, sy: e.clientY, x: e.clientX, y: e.clientY, by: 0, down: 0 } : null;
    });
    box.addEventListener('pointermove', e => {
      if (!fingers.has(e.pointerId) || !drag) return;
      fingers.set(e.pointerId, { x: e.clientX, y: e.clientY });
      if (fingers.size === 2) { const m = mid(); stage.style.transform = ''; x += m.x - drag.x; y += m.y - drag.y; zoom(k * m.d / drag.d, m.x, m.y); Object.assign(drag, m); return; }
      if (drag.d) return;                                  // one finger of a pinch is still down
      if (k > 1.01) { x += e.clientX - drag.x; y += e.clientY - drag.y; place(); } else {
        const a = e.clientX - drag.sx, b = e.clientY - drag.sy;
        drag.way ||= Math.hypot(a, b) < 8 ? '' : Math.abs(a) > Math.abs(b) ? 'side' : 'down';
        if (drag.way === 'side') { drag.by = a; stage.style.transform = `translateX(${a * (i + (a < 0 ? 1 : -1) in list ? 1 : .25)}px)`; }
        if (drag.way === 'down') { drag.down = b; stage.style.transform = `translateY(${b}px)`; }
      }
      drag.x = e.clientX; drag.y = e.clientY;
      if (!drag.moved && Math.hypot(e.clientX - drag.sx, e.clientY - drag.sy) > 8) { drag.moved = true; stage.setPointerCapture(e.pointerId); }
    });
    const up = e => {
      if (!fingers.delete(e.pointerId) || !drag) return;
      if (drag.d) { if (!fingers.size) { drag = null; if (k < 1.05) { k = 1; place(true); } } return; }
      const d = drag;
      drag = null;
      if (e.type === 'pointerup' && !d.moved) {
        if (e.target.closest('button')) return;
        if (Date.now() - tapped < 320) { tapped = 0; zoom(k > 1.01 ? 1 : 2.5, e.clientX, e.clientY, true); } else tapped = Date.now();
        return;
      }
      if (Math.abs(d.down) > 110) return close();
      if (Math.abs(d.by) > Math.min(70, innerWidth / 5)) return turn(d.by < 0 ? 1 : -1);
      if (d.by || d.down) turn(0 * (moving = false) || (i ? -i - 1 : -1));   // nowhere to go: slides back
    };
    for (const kind of ['pointerup', 'pointercancel']) box.addEventListener(kind, up);
    stage.addEventListener('wheel', e => { e.preventDefault(); zoom(k * 2 ** (-e.deltaY / 300), e.clientX, e.clientY); }, { passive: false });
    const keys = e => {
      if (e.key === 'Escape') { e.stopPropagation(); close(); }
      else if (e.key === 'ArrowLeft') turn(-1);
      else if (e.key === 'ArrowRight') turn(1);
      else if (e.key === '+' || e.key === '=') zoom(k * 1.5, innerWidth / 2, innerHeight / 2, true);
      else if (e.key === '-') zoom(k / 1.5, innerWidth / 2, innerHeight / 2, true);
    };
    const size = () => place();
    addEventListener('keydown', keys, true);
    addEventListener('resize', size);
    viewer = { drop() { viewer = null; box.remove(); removeEventListener('keydown', keys, true); removeEventListener('resize', size); from?.isConnected && from.focus({ preventScroll: true }); } };
    lay();
    document.body.append(box);
    shut.focus({ preventScroll: true });
    history.pushState({ ...history.state, photo: true }, '');   // the phone's back button closes the picture, not the page under it
  }
  function close() {
    if (!viewer) return;
    viewer.drop();
    if (history.state?.photo) { leaving++; history.back(); }
  }
  /** The phone went back one step. True when that step was a picture. */
  function back() {
    if (leaving) { leaving--; return true; }
    if (!viewer) return false;
    viewer.drop();
    return true;
  }

  /** Makes the small copies of all older photos, one after the other. Run once, on a computer. */
  async function fillAll(tell = console.log) {
    const { missing } = await Server.call('small');
    let done = 0;
    for (const id of missing) {
      try { const s = await smaller(fromBase64((await Server.call('photo', { id })).data)); await Server.call('small', { id, data: await toBase64(s) }); done++; } catch (err) { tell(id, err.message); }
      tell(`${done} of ${missing.length}`);
    }
    return done;
  }
  return { getReady, photosOf, smaller, button, strip, tile, row, show, back, fillAll, forget: () => open.clear(), viewing: () => !!viewer };
})();
