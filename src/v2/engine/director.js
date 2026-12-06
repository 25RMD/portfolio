import { getLenis } from '../../hooks/useLocomotiveScroll';

// Decides what the matter should be, every frame, from the page itself: any element with
// data-matter="shape" data-place="where" is a stop. Between two stops the field morphs; around a
// stop it holds still long enough to be looked at.
//
// The stops are also places in one long space. Each sits further along a gently winding path, so
// moving from one to the next is a flight: the next shape waits up ahead, the last one falls behind,
// and the far dust streams past.

export const director = {
    engine: null,
    stage: 'portal',   // 'portal' before entering, then 'live'
    gather: 0,         // 0..1 dust drawing into the portal while it loads
    intro: 0,          // 0..1 while the field first assembles
    override: null,    // { a, pa, b, pb, mix } during page transitions
    idle: 0,           // 0..1 drifting into the night sky when nobody is there
    idleFrom: null,    // what it was resting on when it drifted off
    special: null,     // { key, place, mix } a shape summoned over everything (hello)
    listeners: new Set(),
};

const smooth = (a, b, x) => {
    const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
    return t * t * (3 - 2 * t);
};

const STEP = 20;
/** Where stop i sits in the space. */
export function anchor(i) {
    return [Math.sin(i * 1.9) * 4.2, Math.cos(i * 1.3) * 1.8, -STEP * i];
}

const still = { oa: null, ob: null };

// Where each stop sits in the document is measured only when the layout can have moved (a resize,
// new elements, every so often), never in the middle of a frame: a rect read each frame forces the
// browser to lay the page out again right after the scroll has been written.
const cache = { els: null, n: 0, first: null, last: null, centers: [], height: 0, at: 0, dirty: true };
if (typeof window !== 'undefined') {
    const dirty = () => { cache.dirty = true; };
    window.addEventListener('resize', dirty);
    window.addEventListener('load', dirty);
    document.fonts?.addEventListener?.('loadingdone', dirty);
    if (typeof ResizeObserver !== 'undefined') {
        const ro = new ResizeObserver(dirty);
        const watch = () => { if (document.body) ro.observe(document.body); else requestAnimationFrame(watch); };
        watch();
    }
}

function measure(els, y) {
    cache.centers = Array.from(els, el => {
        const r = el.getBoundingClientRect();
        return { key: el.dataset.matter, place: el.dataset.place || 'fill', hold: parseFloat(el.dataset.hold || '0.3'), c: r.top + y + r.height / 2 };
    });
    cache.height = document.documentElement.scrollHeight;
    cache.n = els.length; cache.first = els[0]; cache.last = els[els.length - 1];
    cache.at = performance.now();
    cache.dirty = false;
}

/** The current scroll position, as Lenis last wrote it: no need to ask the browser. */
const scrollPos = () => { const v = getLenis()?.animatedScroll; return Number.isFinite(v) ? v : window.scrollY; };

export function mapScroll() {
    const els = document.querySelectorAll('[data-matter]');
    if (!els.length) return { a: 'dust', pa: 'fill', b: 'dust', pb: 'fill', mix: 0, ia: 0, ib: 0 };
    const y = scrollPos();
    const vh = window.innerHeight;
    if (cache.dirty || els.length !== cache.n || els[0] !== cache.first || els[els.length - 1] !== cache.last || performance.now() - cache.at > 1500) measure(els, y);
    const max = Math.max(0, cache.height - vh);
    const stops = [];
    for (const m of cache.centers) {
        const at = Math.min(max, Math.max(0, m.c - vh / 2));
        const prev = stops[stops.length - 1];
        const s = { key: m.key, place: m.place, at, hold: m.hold };
        if (prev && at - prev.at < 2) stops[stops.length - 1] = s; // clamped onto the same spot: the later one wins
        else stops.push(s);
    }
    const k = stops.findIndex(s => s.at > y + 0.5);
    if (k === -1) { const i = stops.length - 1, s = stops[i]; return { a: s.key, pa: s.place, b: s.key, pb: s.place, mix: 1, ia: i, ib: i }; }
    if (k === 0) { const s = stops[0]; return { a: s.key, pa: s.place, b: s.key, pb: s.place, mix: 0, ia: 0, ib: 0 }; }
    const A = stops[k - 1], B = stops[k];
    const t = (y - A.at) / (B.at - A.at);
    const h = Math.min(A.hold, B.hold);
    return { a: A.key, pa: A.place, b: B.key, pb: B.place, mix: smooth(h, 1 - h, t), ia: k - 1, ib: k };
}

/** Turn stop indices into offsets from the camera, which always rides between the two. */
function travel(m) {
    const A = anchor(m.ia), B = anchor(m.ib);
    const cam = [A[0] + (B[0] - A[0]) * m.mix, A[1] + (B[1] - A[1]) * m.mix, A[2] + (B[2] - A[2]) * m.mix];
    m.oa = [A[0] - cam[0], A[1] - cam[1], A[2] - cam[2]];
    m.ob = [B[0] - cam[0], B[1] - cam[1], B[2] - cam[2]];
    m.cam = cam;
    return m;
}

const rest = m => (m.mix < 0.5 ? { key: m.a, place: m.pa } : { key: m.b, place: m.pb });

let lastPath = '';
export function decide() {
    // a new page starts its own path: don't let the far dust jump
    const path = location.pathname;
    const jump = path !== lastPath;
    lastPath = path;
    if (director.override) return { ...director.override, ...still, jump: true };
    if (director.stage === 'portal') return { a: 'dust', pa: 'fill', b: 'portal', pb: 'portal', mix: director.gather, ...still };
    const m = travel(mapScroll());
    m.jump = jump;
    if (director.special && director.special.mix > 0) {
        const r = rest(m);
        return { a: r.key, pa: r.place, b: director.special.key, pb: director.special.place, mix: director.special.mix, ...still, cam: m.cam, jump };
    }
    if (director.idle > 0) {
        const f = director.idleFrom || rest(m);
        return { a: f.key, pa: f.place, b: 'stars', pb: 'sky', mix: director.idle, ...still, cam: m.cam, jump };
    }
    if (director.intro < 1) {
        const r = rest(m);
        return { a: 'dust', pa: 'fill', b: r.key, pb: r.place, mix: director.intro, ...still, cam: m.cam, jump };
    }
    return m;
}

/** Where the field is resting right now (the nearer end of the current morph). */
export function resting() {
    return rest(mapScroll());
}
