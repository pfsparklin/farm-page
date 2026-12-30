// Finds a spot for the name of every room on a floor, all at once and none over another. A name that fits goes in its room.
// The others go beside it, on open ground or in a big room, with a thin line to the room they belong to.
// rooms: [{ parts: [corners as [x, y] in pixels], lines: [[words, half width, half height]] }], the shapes a name can take, best first.
// "avoid": boxes, such as pins, that no name may lie under.
// Gives for each: { x, y, text, w, h, to } where "to" is the spot in the room that the line leads to, or null.
const layNames = (() => {
  const inside = (x, y, at) => { let odd = false; for (let i = 0, j = at.length - 1; i < at.length; j = i++) { const [a, b] = at[i], [c, d] = at[j]; if ((b > y) !== (d > y) && x < (c - a) * (y - b) / (d - b) + a) odd = !odd; } return odd; };
  const area = at => Math.abs(at.reduce((n, [x, y], i) => { const [a, b] = at[(i + 1) % at.length]; return n + x * b - a * y; }, 0)) / 2;
  const mid = at => [0, 1].map(i => at.reduce((n, p) => n + p[i], 0) / at.length);
  const meets = (a, b) => Math.abs(a.x - b.x) < a.w + b.w && Math.abs(a.y - b.y) < a.h + b.h;
  /** Whether the line from p to q runs through a box. */
  const through = ([x, y], q, b) => {
    let from = 0, to = 1;
    for (const [s, d, lo, hi] of [[x, q.x - x, b.x - b.w, b.x + b.w], [y, q.y - y, b.y - b.h, b.y + b.h]]) {
      if (Math.abs(d) < 1e-9) { if (s < lo || s > hi) return false; continue; }
      const a = (lo - s) / d, c = (hi - s) / d;
      from = Math.max(from, Math.min(a, c)); to = Math.min(to, Math.max(a, c));
      if (from > to) return false;
    }
    return true;
  };
  const side = (a, b, c) => (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]);
  const cross = (a, b, c, d) => side(a, b, c) * side(a, b, d) < 0 && side(c, d, a) * side(c, d, b) < 0;
  const HIT = 1e4, PIN = 400;                              // under a pin it can't be read: only when there is no other spot at all

  return (rooms, avoid = []) => {
    const all = rooms.map(r => { const big = [...r.parts].sort((a, b) => area(b) - area(a))[0]; return { ...r, big, c: mid(big), size: area(big) }; });
    const ground = all.flatMap(r => r.parts.map(at => { const xs = at.map(p => p[0]), ys = at.map(p => p[1]); return { r, at, m: mid(at), size: area(at), l: Math.min(...xs), r2: Math.max(...xs), t: Math.min(...ys), b: Math.max(...ys) }; }));
    const flat = all.flatMap(r => r.parts.flat()), box = [Math.min(...flat.map(p => p[0])), Math.min(...flat.map(p => p[1])), Math.max(...flat.map(p => p[0])), Math.max(...flat.map(p => p[1]))];
    for (const r of all) {
      r.tries = [];
      const [a, b, , d] = r.big;
      r.lines.forEach(([text, w, h], n) => {              // in the room: the middle first, then other spots in it
        for (const u of [.5, .4, .6, .3, .7, .2, .8, .12, .88]) for (const v of [.5, .4, .6, .3, .7, .2, .8]) {
          const x = a[0] + (b[0] - a[0]) * u + (d[0] - a[0]) * v, y = a[1] + (b[1] - a[1]) * u + (d[1] - a[1]) * v;
          if ([[-1, -1], [1, -1], [1, 1], [-1, 1]].every(([i, j]) => inside(x + i * (w - 1), y + j * (h - 1), r.big))) r.tries.push({ x, y, w, h, text, to: null, cost: n * .5 + (Math.abs(u - .5) + Math.abs(v - .5)) * 6 });
        }
      });
      const roomy = r.tries.length > 0;
      if (!roomy || r.size < 60000) for (const [text, w, h] of r.lines) for (let far = 0; far < 170; far += far < 40 ? 8 : 16) for (let k = 0; k < 24; k += far < 24 ? 2 : 1) {   // beside it
        const s = Math.sin(k * Math.PI / 12), c = Math.cos(k * Math.PI / 12), reach = Math.min(Math.abs(c) < .01 ? 1e9 : w / Math.abs(c), Math.abs(s) < .01 ? 1e9 : h / Math.abs(s)) + 9 + far;
        const t = { x: r.c[0] + c * reach, y: r.c[1] + s * reach, w, h, text, to: r.c, cost: 14 + far * .22 };
        for (const g of ground) {                          // what it would lie on
          if (t.x + w < g.l || t.x - w > g.r2 || t.y + h < g.t || t.y - h > g.b) continue;
          let on = 0;
          for (let i = -1; i < 2; i++) for (let j = -1; j < 2; j++) if (inside(t.x + i * .8 * w, t.y + j * .8 * h, g.at)) on++;
          if (on) t.cost += (g.r === r ? .3 : g.size > w * h * 26 ? .5 : 7) * on;   // the small rooms stay clear, so the names stand around them
          if (g.r !== r && Math.abs(g.m[0] - t.x) < w && Math.abs(g.m[1] - t.y) < h) t.cost += 14;   // right on top of another room
        }
        t.cost += .5 * (Math.max(0, box[0] - 62 - (t.x - w)) + Math.max(0, t.x + w - box[2] - 62));   // near the building, so it is on a phone's screen
        r.tries.push(t);
      }
      for (const t of r.tries) for (const b of avoid) if (t.x + t.w > b.l && t.x - t.w < b.r && t.y + t.h > b.t && t.y - t.h < b.b) t.cost += PIN;
        else if (t.to && through(t.to, t, { x: (b.l + b.r) / 2, y: (b.t + b.b) / 2, w: (b.r - b.l) / 2, h: (b.b - b.t) / 2 })) t.cost += 18;   // nor its line behind one
      r.tries.sort((a, b) => a.cost - b.cost);             // the cheapest first, so looking can stop early
      r.at = r.tries[0];
    }
    const pair = (p, q) => {                               // what two names cost each other
      let n = meets(p, q) ? HIT : 0;
      if (p.to && through(p.to, p, q)) n += HIT / 4;
      if (q.to && through(q.to, q, p)) n += HIT / 4;
      if (p.to && q.to && cross(p.to, [p.x, p.y], q.to, [q.x, q.y])) n += 60;
      return n;
    };
    const price = (r, t, most) => { let n = t.cost; for (const o of all) if (o !== r && o.at) { n += pair(t, o.at); if (n >= most) break; } return n; };
    const improve = () => {
      for (let round = 0, moved = true; moved && round < 8; round++) {
        moved = false;
        for (const r of all) { let now = price(r, r.at); for (const t of r.tries) { if (t.cost >= now - .01) break; const n = price(r, t, now); if (n < now - .01) { now = n; r.at = t; moved = true; } } }
      }
      return all.reduce((n, r) => n + r.at.cost + all.reduce((m, o) => m + (o === r ? 0 : pair(r.at, o.at) / 2), 0), 0);
    };
    let best = null;
    for (const order of [(a, b) => a.size - b.size, (a, b) => b.size - a.size, (a, b) => a.c[0] - b.c[0], (a, b) => a.c[1] - b.c[1]]) {   // one by one from four sides, then each looks for something better
      for (const r of all) r.at = null;
      for (const r of [...all].sort(order)) { r.at = null; let least = Infinity; for (const t of r.tries) { if (t.cost >= least) break; const n = price(r, t, least); if (n < least) { least = n; r.at = t; } } }
      const total = improve();
      if (!best || total < best.total) best = { total, at: all.map(r => r.at) };
      if (best.total < 200) break;
    }
    return Object.assign(best.at.map(({ x, y, w, h, text, to }) => ({ x, y, w, h, text, to })), { clash: best.total >= HIT / 4 });
  };
})();
/** The outside walls of a room of several boxes [left, top, width, height]: every side, without the stretches where two of its own boxes touch. "near": how far apart two sides may lie and still touch.
 *  "doors": [[x, y], [x, y]], the two ends of each opening. The wall it stands in, or the nearest one within "reach", stays open there. */
function wallsOf(boxes, near, doors = [], reach = .35) {
  const sides = boxes.flatMap(([x, y, w, h]) => [[0, x, y, y + h, 1], [0, x + w, y, y + h, -1], [1, y, x, x + w, 1], [1, y + h, x, x + w, -1]]);   // upright or level, where, from, to, which way its room lies
  return sides.flatMap(([level, at, from, to, way]) => {
    let left = [[from, to]];
    for (const [l, a, f, t, v] of sides) if (l === level && v === -way && Math.abs(a - at) < near) left = left.flatMap(([p, q]) => t <= p || f >= q ? [[p, q]] : [[p, f], [t, q]].filter(([p, q]) => q - p > near));
    for (const [[x1, y1], [x2, y2]] of doors) {
      const flat = Math.abs(x2 - x1) > Math.abs(y2 - y1), [p, q] = flat ? [x1, x2] : [y1, y2], f = Math.min(p, q), t = Math.max(p, q);
      if (flat === !!level && Math.abs((flat ? y1 + y2 : x1 + x2) / 2 - at) < reach) left = left.flatMap(([p, q]) => t <= p || f >= q ? [[p, q]] : [[p, f], [t, q]].filter(([p, q]) => q > p));
    }
    return left.map(([p, q]) => level ? [[p, at], [q, at]] : [[at, p], [at, q]]);
  });
}
/** Where a door leaf goes: on the wall that wallsOf opened for it, not a hand's breadth beside it. A door in none of these walls is left out. */
function leavesOf(boxes, doors, reach = .35) {
  return doors.flatMap(([[x1, y1], [x2, y2]]) => {
    const flat = Math.abs(x2 - x1) > Math.abs(y2 - y1), at = flat ? (y1 + y2) / 2 : (x1 + x2) / 2, [p, q] = flat ? [x1, x2] : [y1, y2];
    const wall = boxes.flatMap(([x, y, w, h]) => flat ? [[y, x, x + w], [y + h, x, x + w]] : [[x, y, y + h], [x + w, y, y + h]])
      .filter(([a, f, t]) => Math.abs(a - at) < reach && Math.min(Math.max(p, q), t) - Math.max(Math.min(p, q), f) > .3).sort((a, b) => Math.abs(a[0] - at) - Math.abs(b[0] - at))[0];
    return wall ? [flat ? [[p, wall[0]], [q, wall[0]]] : [[wall[0], p], [wall[0], q]]] : [];
  });
}
/** How a flight of stairs is drawn: a line for every step, both sides, and one arrow the way you walk, through all its flights.
 *  "at": four corners for each flight, both ends of the first step and then both ends of the last one, in the opposite order, so the four go round. */
function flightsOf(at, tread = .29) {
  const mix = (p, q, k) => [p[0] + (q[0] - p[0]) * k, p[1] + (q[1] - p[1]) * k], long = (p, q) => Math.hypot(p[0] - q[0], p[1] - q[1]), steps = [], path = [];
  let wide = 1;
  for (let i = 0; i + 3 < at.length; i += 4) {
    const [a, b, c, d] = at.slice(i, i + 4), from = mix(a, b, .5), to = mix(d, c, .5), n = Math.max(1, Math.round(long(from, to) / tread));
    wide = long(a, b);
    for (let k = 0; k <= n; k++) steps.push([mix(a, d, k / n), mix(b, c, k / n)]);
    steps.push([a, d], [b, c]);
    if (path.length) {                                     // over the landing it goes along, and then turns
      const p = path.at(-1), q = path.at(-2), u = [(p[0] - q[0]) / long(p, q), (p[1] - q[1]) / long(p, q)], far = (from[0] - p[0]) * u[0] + (from[1] - p[1]) * u[1];
      const back = Math.abs((to[0] - from[0]) * u[0] + (to[1] - from[1]) * u[1]) > long(from, to) * .7, on = back ? Math.max(0, far) + wide * .5 : far, turn = [p[0] + u[0] * on, p[1] + u[1] * on];
      path.push(turn);
      if (back) path.push([from[0] + u[0] * (on - far), from[1] + u[1] * (on - far)]);
    }
    path.push(path.length ? from : mix(from, to, Math.min(.12, .3 / long(from, to))), to);
  }
  const arrow = path.slice(1).map((p, i) => [path[i], p]).filter(([p, q]) => long(p, q) > .01), [p, q] = arrow.at(-1) || [[0, 0], [1, 0]], u = [(q[0] - p[0]) / long(p, q), (q[1] - p[1]) / long(p, q)], tip = Math.min(.42, wide * .4);
  for (const s of [1, -1]) arrow.push([[q[0] - u[0] * tip - u[1] * tip * .75 * s, q[1] - u[1] * tip + u[0] * tip * .75 * s], q]);
  return { steps, arrow, mid: path.length ? mix(path[0], path[1], .5) : [0, 0] };
}
if (typeof module !== 'undefined') module.exports = Object.assign(layNames, { wallsOf, leavesOf, flightsOf });
