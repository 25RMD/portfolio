import * as THREE from 'three';

/*
 * The journey: one path through ten worlds. Scroll drives `progress` 0→1.
 * Each chapter owns a slice of the scroll (its `weight`, in viewport heights,
 * which is also the height of its DOM section) and a stop on the path.
 * Inside its slice the character walks from the previous stop to this one
 * (until `walkEnd`), then dwells there and performs the chapter's gesture.
 */

// Environment presets: background/fog, hemisphere light, sun.
export const ENV = {
    // Ethereal: every set dissolves into luminous haze rather than into black. Nights are deep
    // blue-violet mist, days are pale and airy; `sky` is the zenith, `fog` the glowing horizon.
    night:     { sky: '#0e1226', fog: '#1d2444', hemiSky: '#8a96d6', hemiGround: '#2a2434', hemi: 1.2, sun: '#d2dbff', sunI: 1.5, stars: 1, near: 8, far: 30 },
    predawn:   { sky: '#1e2648', fog: '#46507c', hemiSky: '#a6b0e6', hemiGround: '#3a3240', hemi: 1.2, sun: '#ffd6bf', sunI: 1.5, stars: 0.6, near: 9, far: 36 },
    lotus:     { sky: '#080b18', fog: '#202a4e', hemiSky: '#7a86c4', hemiGround: '#181a26', hemi: 1.0, sun: '#e0e6ff', sunI: 1.5, stars: 1, near: 8, far: 32 },
    dawn:      { sky: '#b9a7a6', fog: '#e6d6ca', hemiSky: '#fff0e4', hemiGround: '#5e4840', hemi: 0.95, sun: '#ffd8b4', sunI: 2.0, stars: 0, near: 15, far: 52 },
    day:       { sky: '#94b2c8', fog: '#dde6ea', hemiSky: '#f4f8ff', hemiGround: '#6e604c', hemi: 1.0, sun: '#fff4e0', sunI: 2.2, stars: 0, near: 16, far: 58 },
    midday:    { sky: '#9db8cc', fog: '#e2e9ee', hemiSky: '#ffffff', hemiGround: '#6e6458', hemi: 1.0, sun: '#ffffff', sunI: 2.0, stars: 0, near: 16, far: 58 },
    afternoon: { sky: '#b8a888', fog: '#e8dcc4', hemiSky: '#fff4dc', hemiGround: '#62503a', hemi: 0.95, sun: '#ffe2b0', sunI: 2.2, stars: 0, near: 15, far: 56 },
    storm:     { sky: '#2c3044', fog: '#5a6078', hemiSky: '#a6aecb', hemiGround: '#22242e', hemi: 0.8, sun: '#d2d8f2', sunI: 1.0, stars: 0, near: 7, far: 30 },
    gold:      { sky: '#d4b880', fog: '#f4e2bc', hemiSky: '#fff6dc', hemiGround: '#7a5c38', hemi: 1.1, sun: '#fff2cc', sunI: 2.4, stars: 0, near: 14, far: 56 },
    dusk:      { sky: '#6e6a8e', fog: '#cdbcc6', hemiSky: '#e8dcf0', hemiGround: '#3a3040', hemi: 0.95, sun: '#ffcfae', sunI: 1.8, stars: 0.15, near: 13, far: 48 },
    city:      { sky: '#0a0d1e', fog: '#1e2648', hemiSky: '#8088c0', hemiGround: '#241e2c', hemi: 1.1, sun: '#c4ceff', sunI: 1.3, stars: 1, near: 9, far: 55 },
};

/** The real sky over Lagos right now: the live thing. */
export function lagosNow() {
    const now = new Date();
    const fmt = new Intl.DateTimeFormat('en-GB', { timeZone: 'Africa/Lagos', hour: '2-digit', minute: '2-digit', hour12: false });
    const [h, m] = fmt.format(now).split(':').map(Number);
    const hour = h + m / 60;
    let env = 'night';
    if (hour >= 5.5 && hour < 7.5) env = 'dawn';
    else if (hour >= 7.5 && hour < 10.5) env = 'day';
    else if (hour >= 10.5 && hour < 15.5) env = 'midday';
    else if (hour >= 15.5 && hour < 17.5) env = 'afternoon';
    else if (hour >= 17.5 && hour < 19.2) env = 'dusk';
    const atDesk = hour >= 9 && hour < 22;
    return { hour, label: fmt.format(now), env, atDesk };
}

// Camera shots in the path frame: cam = [side, up, back], look = [side, up, ahead].
// Side is the character's right as he walks; back is behind him.
const SHOT = {
    hero:     { cam: [0.0, 1.45, -4.3], look: [0, 1.15, 0] },
    follow:   { cam: [2.2, 2.0, 5.2], look: [0, 1.3, 4] },
    side:     { cam: [4.6, 1.8, 1.4], look: [-0.6, 1.4, 2.4] },
    front3q:  { cam: [2.4, 1.6, -4.2], look: [-0.8, 1.35, 0.6] },
    low:      { cam: [3.2, 0.9, -3.6], look: [-0.4, 1.7, 1.5] },
    wide:     { cam: [4.6, 3.0, 5.0], look: [-1.2, 1.0, 2.6] },
    map:      { cam: [1.75, 4.8, 5.6], look: [-2.9, 0.9, 0.5] },
    plot:     { cam: [3.0, 3.4, 5.0], look: [-3.4, -0.6, 3.0] },
    shop:     { cam: [1.5, 2.2, 4.4], look: [-3.2, 1.2, 3.3] },
    sky:      { cam: [5.0, 0.6, -5.0], look: [-1.0, 3.0, 2.0] },
    storm:    { cam: [2.4, 2.0, -5.6], look: [-1.6, 2.3, -3.0] },
    roof:     { cam: [-3.2, 1.7, -3.6], look: [1.0, 1.0, 1.0] },
    away:     { cam: [-10, 9, -16], look: [2, 0, 4] },
};

export const CHAPTERS = [
    { id: 'home',      weight: 1.4, stop: [0, 0, 0],       walkEnd: 0,    env: 'night',   envDwell: 'night',   walk: SHOT.hero,   dwell: SHOT.hero,    gesture: 'wave' },
    { id: 'about',     weight: 1.8, stop: [1.5, 0, -24],   walkEnd: 0.8,  env: 'predawn', envDwell: 'predawn', walk: SHOT.follow, dwell: SHOT.front3q, gesture: 'beckon' },
    { id: 'black-lotus',       weight: 1.9, stop: [0, 0, -58],    walkEnd: 0.55, env: 'lotus',     envDwell: 'lotus',     walk: SHOT.follow, dwell: SHOT.side,    gesture: 'point' },
    { id: 'ee-wellness',       weight: 1.9, stop: [-3, 0, -94],   walkEnd: 0.55, env: 'dawn',      envDwell: 'dawn',      walk: SHOT.follow, dwell: SHOT.front3q, gesture: 'stretch' },
    { id: 'tomsu-foundation',  weight: 1.9, stop: [0, 0, -130],   walkEnd: 0.55, env: 'day',       envDwell: 'day',       walk: SHOT.follow, dwell: SHOT.map,     gesture: 'lookDown' },
    { id: 'tracklearn',        weight: 1.9, stop: [3, 0, -165],   walkEnd: 0.55, env: 'midday',    envDwell: 'midday',    walk: SHOT.follow, dwell: SHOT.front3q, gesture: 'raiseHand' },
    { id: 'platz',             weight: 1.9, stop: [0, 7, -202],   walkEnd: 0.6,  env: 'afternoon', envDwell: 'afternoon', walk: SHOT.follow, dwell: SHOT.plot,    gesture: 'point' },
    { id: 'precog',            weight: 2.6, stop: [0, 14, -238],  walkEnd: 0.5,  env: 'storm',     envDwell: 'gold',      walk: SHOT.follow, dwell: SHOT.storm,   gesture: 'cheer' },
    { id: 'skills',    weight: 2.0, stop: [0, 8, -272],    walkEnd: 0.5,  env: 'dusk',    envDwell: 'dusk',    walk: SHOT.follow, dwell: SHOT.shop,    gesture: 'point' },
    { id: 'contact',   weight: 1.8, stop: [-2, 8, -292],   walkEnd: 0.45, env: 'live',    envDwell: 'live',    walk: SHOT.follow, dwell: SHOT.roof,    gesture: 'wave' },
    { id: 'end',       weight: 1.0, stop: [-2, 8, -292],   walkEnd: 0,    env: 'city',    envDwell: 'city',    walk: SHOT.roof,   dwell: SHOT.away,    gesture: 'wave' },
];

export const PROJECT_CHAPTER_START = 2; // chapters 2..7 are the six projects

const TOTAL_WEIGHT = CHAPTERS.reduce((a, c) => a + c.weight, 0);
export const TOTAL_VH = TOTAL_WEIGHT * 100;

// Scroll boundaries: chapter i spans [start, end] of progress.
let acc = 0;
for (const c of CHAPTERS) {
    c.start = acc / TOTAL_WEIGHT;
    acc += c.weight;
    c.end = acc / TOTAL_WEIGHT;
}

// The path: a smooth curve through every stop, with a few bends between.
const controlPoints = [];
CHAPTERS.forEach((c, i) => {
    if (i > 0 && c.stop.join() === CHAPTERS[i - 1].stop.join()) return;
    if (i > 0) {
        const p = CHAPTERS[i - 1].stop;
        const mid = [(p[0] + c.stop[0]) / 2 + (i % 2 ? 2.2 : -2.2), (p[1] + c.stop[1]) / 2, (p[2] + c.stop[2]) / 2];
        controlPoints.push({ v: mid, stop: -1 });
    }
    controlPoints.push({ v: c.stop, stop: i });
});
// lead-in and tail so the tangent is defined at the ends
const head = [0, 0, 2];
const tail = [-6, 8, -300];
const pts = [head, ...controlPoints.map(p => p.v), tail].map(v => new THREE.Vector3(...v));
export const PATH = new THREE.CatmullRomCurve3(pts, false, 'centripetal', 0.5);

// u (curve parameter) for every chapter stop
const N = pts.length - 1;
const stopU = [];
{
    let k = 1; // index in pts (0 is head)
    controlPoints.forEach(p => {
        if (p.stop >= 0) stopU[p.stop] = k / N;
        k++;
    });
    CHAPTERS.forEach((c, i) => { if (stopU[i] === undefined) stopU[i] = stopU[i - 1]; });
}

const smooth = t => t * t * (3 - 2 * t);
const clamp01 = t => Math.min(1, Math.max(0, t));

/** Where we are on the journey for a given scroll progress. */
export function sample(progress) {
    const p = clamp01(progress);
    let i = CHAPTERS.findIndex(c => p >= c.start && p < c.end);
    if (i < 0) i = CHAPTERS.length - 1;
    const c = CHAPTERS[i];
    const local = clamp01((p - c.start) / (c.end - c.start));
    const fromU = i === 0 ? stopU[0] : stopU[i - 1];
    const toU = stopU[i];
    const walkT = c.walkEnd > 0 ? clamp01(local / c.walkEnd) : 1;
    const u = fromU + (toU - fromU) * smooth(walkT);
    // dwell weight: 0 while walking, eases to 1 after arriving
    const dwell = c.walkEnd > 0 ? smooth(clamp01((local - c.walkEnd * 0.85) / 0.18)) : 1;
    return { index: i, chapter: c, local, u, walkT, dwell };
}

export function chapterById(id) {
    return CHAPTERS.find(c => c.id === id);
}

/** Path frame at u: position, forward tangent, side (right), up. */
const _up = new THREE.Vector3(0, 1, 0);
export function frameAt(u, out) {
    PATH.getPoint(u, out.pos);
    const fwd = PATH.getTangent(u, out.fwd);
    fwd.y = 0;
    fwd.normalize();
    out.side.crossVectors(fwd, _up).normalize();
    return out;
}

export function newFrame() {
    return { pos: new THREE.Vector3(), fwd: new THREE.Vector3(), side: new THREE.Vector3() };
}

/** World-space helpers to place props relative to a chapter stop. */
export function placeAtStop(index, side = 0, up = 0, ahead = 0) {
    const f = frameAt(stopU[index], newFrame());
    return f.pos.clone()
        .addScaledVector(f.side, side)
        .addScaledVector(_up, up)
        .addScaledVector(f.fwd, ahead);
}

export function stopFrame(index) {
    return frameAt(stopU[index], newFrame());
}

/** Frame a given distance before a chapter's stop (for portals). */
export function frameBeforeStop(index, distance) {
    const lengths = PATH.getLengths(400);
    const u = stopU[index];
    const sAtStop = lengths[Math.round(u * 400)];
    const s = Math.max(0, sAtStop - distance);
    const uu = PATH.getUtoTmapping(0, s);
    return frameAt(uu, newFrame());
}

export function getStopU(index) {
    return stopU[index];
}

// Shared mutable state read inside the render loop (no React re-renders).
export const journeyState = {
    progress: 0,          // smoothed
    target: 0,            // raw scroll progress
    pointer: new THREE.Vector2(),
    lagos: lagosNow(),
    reducedMotion: typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches,
    isPhone: typeof window !== 'undefined' && window.matchMedia('(max-width: 767px)').matches,
    dive: 0,
    pointerFree: true,    // pointer is over the 3D, not over a panel or link
    pointerSeen: 0,       // last pointer move (ms)
    lastScroll: 0,        // last scroll (ms), for the hero's idle beckon
    hot: null,            // hotspot under the pointer
    flash: 0,             // lightning, 0..1; worlds can set it
    precog: { scans: 0, break: 0, breakAt: -1, broken: false },
};
