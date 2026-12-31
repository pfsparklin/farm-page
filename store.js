// Shared by the page and the background sender (sw.js).
// Everything waiting to be saved lives in this phone's own storage until the server says it has it.
const Store = (() => {
  let opening;
  const open = () => opening ||= new Promise((ok, no) => {
    const r = indexedDB.open('farm-page', 1);
    r.onupgradeneeded = () => {
      r.result.createObjectStore('kv');                        // settings, places, the draft
      r.result.createObjectStore('entries', { keyPath: 'id' }); // waiting and recently saved
    };
    r.onsuccess = () => ok(r.result);
    r.onerror = () => { opening = null; no(r.error); };
  });
  const run = async (store, mode, fn, durability = 'strict') => {
    const db = await open();
    return new Promise((ok, no) => {
      const t = db.transaction(store, mode, { durability });
      const q = fn(t.objectStore(store));
      t.oncomplete = () => ok(q && q.result);
      t.onabort = t.onerror = () => no(t.error || new Error('Storage failed'));
    });
  };
  return {
    get: k => run('kv', 'readonly', s => s.get(k)),
    // What only this phone has is written all the way down before going on. The rest can be fetched again.
    set: (k, v) => run('kv', 'readwrite', s => s.put(v, k), ['draft', 'aside', 'said', 'updates', 'gone', 'link', 'binned'].includes(k) ? 'strict' : 'relaxed'),
    /** Changes one value in a single step: a list that two of them add to and take from loses nothing. */
    alter: (k, fn) => run('kv', 'readwrite', s => { const q = s.get(k); q.onsuccess = () => s.put(fn(q.result), k); }),
    keys: from => run('kv', 'readonly', s => s.getAllKeys(IDBKeyRange.bound(from, from + '\uffff'))),
    del: k => run('kv', 'readwrite', s => s.delete(k)),
    entries: () => run('entries', 'readonly', s => s.getAll()),
    entry: id => run('entries', 'readonly', s => s.get(id)),
    putEntry: e => run('entries', 'readwrite', s => s.put(e)),
    /** Changes one entry in a single step, so the page and the sender never undo each other. Null when it is gone. */
    change: async (id, fn) => {
      const db = await open();
      return new Promise((ok, no) => {
        const t = db.transaction('entries', 'readwrite', { durability: 'strict' }), s = t.objectStore('entries'), q = s.get(id);
        let out = null;
        q.onsuccess = () => { if (q.result) s.put(out = fn(q.result)); };
        t.oncomplete = () => ok(out);
        t.onabort = t.onerror = () => no(t.error || new Error('Storage failed'));
      });
    },
    delEntry: id => run('entries', 'readwrite', s => s.delete(id)),
  };
})();

// Small copies of photos, kept on the phone so they show at once and without signal. The newest 200 or so stay.
const Pics = {
  get: async id => (await Store.get('pic:' + id))?.blob,
  async keep(id, blob) {
    await Store.set('pic:' + id, { blob, at: Date.now() });
    const all = await Store.keys('pic:');
    if (all.length < 240) return;
    const list = await Promise.all(all.map(async k => [k, (await Store.get(k))?.at || 0]));
    for (const [k] of list.sort((a, b) => a[1] - b[1]).slice(0, all.length - 200)) await Store.del(k);
  },
};

const Server = {
  heard: '',                   // the newest news this page has shown, see "news" in app.js
  async call(action, data = {}, wait = 90000) {
    const link = await Store.get('link');
    if (!link) throw Object.assign(new Error('Not connected'), { stop: true, code: 'link' });
    const stop = new AbortController();
    const timer = setTimeout(() => stop.abort(), wait);
    try {
      // A plain text body keeps this a "simple" request, which is the only kind Apps Script answers.
      const res = await fetch(`https://script.google.com/macros/s/${link.server}/exec`, {
        method: 'POST', body: JSON.stringify({ ...data, action, key: link.key }),
        credentials: 'omit', signal: stop.signal,
      });
      const out = JSON.parse(await res.text());
      if (!out.ok) throw Object.assign(new Error(out.message), { stop: out.stop, code: out.code });
      if (action === 'work' && !Server.heard || out.before && out.before === Server.heard) Server.heard = out.news;   // a change made here is no news
      return out;
    } finally { clearTimeout(timer); }
  },
};

const toBase64 = async blob => {
  const b = new Uint8Array(await blob.arrayBuffer());
  let s = '';
  for (let i = 0; i < b.length; i += 32768) s += String.fromCharCode.apply(null, b.subarray(i, i + 32768));
  return btoa(s);
};

const fromBase64 = text => {
  const s = atob(text), b = new Uint8Array(s.length);
  for (let i = 0; i < s.length; i++) b[i] = s.charCodeAt(i);
  return new Blob([b], { type: 'image/jpeg' });
};

const body = e => ({ id: e.id, place: e.place, room: e.room || '', kind: e.kind, rank: e.rank, note: e.note, date: e.date, lat: e.lat, lng: e.lng, tapped: !!e.tap, fixed: !!e.fixed, at: e.at, items: e.items, also: e.also });

const Sender = {
  // Sends everything that is waiting, oldest first. Returns how many entries still wait.
  // The lock keeps the page and the background sender from working at the same time.
  run: (changed = () => {}) => navigator.locks.request('send', async () => {
    const list = (await Store.entries()).filter(e => e.state === 'waiting').sort((a, b) => a.at - b.at);
    let left = list.length;
    for (const { id } of list) {
      try {
        for (;;) {
          const e = await Store.entry(id);              // fresh each time: it may have been deleted
          if (!e || e.state !== 'waiting') break;
          const i = e.photos.findIndex(p => !p.url);
          const [fix] = e.edits || [];
          if (fix && (e.logged || e.photos.some(p => p.url))) {   // the sheet has it already: tell it what changed
            const out = await Server.call('edit', { ...body(e), edit: fix.id, fields: fix.fields, changedAt: fix.at, photos: e.photos.length });
            await Store.change(id, now => ({ ...now, edits: now.edits.filter(x => x.id !== fix.id), changes: [...(now.changes || []), ...out.changes.map(c => ({ ...c, at: Date.now() }))] }));
            continue;
          }
          if (i < 0 && !e.photos.length && !e.logged) {    // only words
            const out = await Server.call('save', body(e));
            if (!await Store.change(id, now => ({ ...now, logged: true, thing: out.thing }))) { await Store.set('gone', [...(await Store.get('gone') || []), id]); break; }
            continue;
          }
          if (i < 0) {
            // The server has it, so free the space. Not when it was changed again just now.
            const now = await Store.change(id, now => now.edits?.length || now.photos.some(p => !p.url) || !(now.photos.length || now.logged) ? now : { ...now, state: 'saved', why: '', touched: Date.now(), photos: now.photos.map(p => ({ url: p.url })) });
            if (now && now.state !== 'saved') continue;
            changed();
            break;
          }
          const p = e.photos[i];
          const out = await Server.call('save', { ...body(e),
            photo: { n: i + 1, taken: p.taken, later: !!p.later, data: await toBase64(p.blob), ...(p.small && { small: await toBase64(p.small) }) },
          });
          if (p.small && !e.secret) await Pics.keep(`${id}-${i + 1}`, p.small).catch(() => {});
          if (!await Store.change(id, now => { now.photos[i].url = out.url; if (out.thing) now.thing = out.thing; return now; })) {   // deleted while it was on its way
            await Store.set('gone', [...(await Store.get('gone') || []), id]);
            break;
          }
        }
        left--;
      } catch (err) {
        if (!err.stop) return left;                      // no signal, or Google is busy: try again later
        if (err.code === 'key' || err.code === 'link') { await Store.set('trouble', err.code); changed(); return left; }
        await Store.change(id, e => ({ ...e, state: 'stuck', why: err.message }));   // this one entry has a problem: keep it, go on
        changed();
        left--;
      }
    }
    for (const f of await Store.get('said') || []) {        // feedback
      try { await Server.call('feedback', f); } catch (err) { if (!err.stop || err.code === 'unknown' || err.code === 'key') return left + 1; }
      await Store.set('said', (await Store.get('said')).filter(x => x.id !== f.id));
      changed();
    }
    for (const u of await Store.get('updates') || []) {      // how a job is coming along, or an item that moved
      if (u.why) continue;                                   // refused before: it is kept on the report, with the reason
      let why = '';
      try { await Server.call(u.action || 'update', u); } catch (err) { if (!err.stop || err.code === 'unknown' || err.code === 'key') return left + 1; why = err.message; }
      await Store.alter('updates', (now = []) => why ? now.map(x => x.edit === u.edit ? { ...x, why } : x) : now.filter(x => x.edit !== u.edit));
      changed();
    }
    for (const id of await Store.get('gone') || []) {
      try { await Server.call('remove', { id }); } catch (err) { if (!err.stop) return left + 1; }
      await Store.set('gone', (await Store.get('gone')).filter(x => x !== id));
    }
    return left;
  }),
};
