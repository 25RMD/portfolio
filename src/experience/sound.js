import { CHAPTERS, journeyState, sample } from './journey';

/*
 * Ambience only, all synthesised with Web Audio: no files to download.
 * Each chapter has a bed (a few looping noise/oscillator layers plus
 * occasional events). Beds crossfade with the walk; one-shot sounds
 * (thunder, honk, chimes, footsteps) are fired by the worlds.
 * Recorded beds can replace any synth bed later without touching callers.
 */

let ctx = null;
let master = null;
let duckGain = null;
let noiseBuf = null;
let brownBuf = null;
const beds = {};
const STORAGE = 'soundOn';

const listeners = new Set();
export const sound = {
    enabled: false,
    subscribe(fn) { listeners.add(fn); return () => listeners.delete(fn); },
};
const emit = () => listeners.forEach(f => f(sound.enabled));

const rand = (a, b) => a + Math.random() * (b - a);

function makeNoise(brown = false) {
    const len = ctx.sampleRate * 3;
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const d = buf.getChannelData(0);
    let last = 0;
    for (let i = 0; i < len; i++) {
        const w = Math.random() * 2 - 1;
        if (brown) { last = (last + 0.02 * w) / 1.02; d[i] = last * 3.5; } else d[i] = w;
    }
    return buf;
}

function noise(brown = false) {
    const s = ctx.createBufferSource();
    s.buffer = brown ? brownBuf : noiseBuf;
    s.loop = true;
    s.loopStart = Math.random();
    s.start(0, Math.random() * 2.5);
    return s;
}

function filter(type, frequency, Q = 0.7) {
    const f = ctx.createBiquadFilter();
    f.type = type;
    f.frequency.value = frequency;
    f.Q.value = Q;
    return f;
}

function gain(v = 1) {
    const g = ctx.createGain();
    g.gain.value = v;
    return g;
}

function lfo(freq, depth, target) {
    const o = ctx.createOscillator();
    o.frequency.value = freq;
    const g = gain(depth);
    o.connect(g).connect(target);
    o.start();
    return o;
}

function chain(...nodes) {
    for (let i = 0; i < nodes.length - 1; i++) nodes[i].connect(nodes[i + 1]);
    return nodes[nodes.length - 1];
}

// ---- one-shot building blocks -------------------------------------------

function burst({ dest, type = 'bandpass', freq = 1000, Q = 1, attack = 0.005, decay = 0.2, level = 0.5, when = 0, brown = false, sweepTo }) {
    const t = ctx.currentTime + when;
    const s = ctx.createBufferSource();
    s.buffer = brown ? brownBuf : noiseBuf;
    const f = filter(type, freq, Q);
    if (sweepTo) f.frequency.exponentialRampToValueAtTime(sweepTo, t + attack + decay);
    const g = gain(0);
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(level, t + attack);
    g.gain.exponentialRampToValueAtTime(0.0001, t + attack + decay);
    chain(s, f, g, dest);
    s.start(t, Math.random() * 2);
    s.stop(t + attack + decay + 0.05);
}

function tone({ dest, type = 'sine', freq = 440, to, attack = 0.01, decay = 0.4, level = 0.2, when = 0, detune = 0 }) {
    const t = ctx.currentTime + when;
    const o = ctx.createOscillator();
    o.type = type;
    o.frequency.setValueAtTime(freq, t);
    o.detune.value = detune;
    if (to) o.frequency.exponentialRampToValueAtTime(to, t + attack + decay * 0.8);
    const g = gain(0);
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(level, t + attack);
    g.gain.exponentialRampToValueAtTime(0.0001, t + attack + decay);
    chain(o, g, dest);
    o.start(t);
    o.stop(t + attack + decay + 0.05);
}

function bird(dest, level = 0.05) {
    const n = 2 + Math.floor(Math.random() * 4);
    const base = rand(2400, 4200);
    for (let i = 0; i < n; i++) {
        tone({ dest, freq: base * rand(0.9, 1.15), to: base * rand(1.2, 1.6), attack: 0.01, decay: rand(0.05, 0.12), level, when: i * rand(0.09, 0.16) });
    }
}

function drip(dest, level = 0.12) {
    const f = rand(900, 1600);
    tone({ dest, freq: f, to: f * 1.9, attack: 0.002, decay: 0.12, level });
}

const PENTA = [0, 2, 4, 7, 9];
function chime(dest, level = 0.08, root = 880, when = 0) {
    const step = PENTA[Math.floor(Math.random() * PENTA.length)] + 12 * Math.floor(Math.random() * 2);
    const f = root * Math.pow(2, step / 12);
    tone({ dest, freq: f, attack: 0.004, decay: rand(1.2, 2.4), level, when });
    tone({ dest, freq: f * 2.76, attack: 0.002, decay: 0.5, level: level * 0.25, when });
}

function horn(dest, level = 0.05, when = 0) {
    const f = rand(330, 420);
    const dur = rand(0.25, 0.6);
    [1, 1.26].forEach(m => {
        const t = ctx.currentTime + when;
        const o = ctx.createOscillator();
        o.type = 'square';
        o.frequency.value = f * m;
        const lp = filter('lowpass', 1400);
        const g = gain(0);
        g.gain.setValueAtTime(0, t);
        g.gain.linearRampToValueAtTime(level, t + 0.02);
        g.gain.setValueAtTime(level, t + dur);
        g.gain.linearRampToValueAtTime(0, t + dur + 0.05);
        chain(o, lp, g, dest);
        o.start(t);
        o.stop(t + dur + 0.1);
    });
}

function drum(dest, level = 0.18, when = 0) {
    // a talking drum: a pitched membrane that bends
    const f = rand(110, 170);
    tone({ dest, freq: f * 1.6, to: f, attack: 0.004, decay: 0.35, level, when });
    burst({ dest, type: 'lowpass', freq: 600, attack: 0.002, decay: 0.06, level: level * 0.6, when });
}

function thunder(dest, level = 0.9, when = 0) {
    burst({ dest, type: 'highpass', freq: 1200, attack: 0.002, decay: 0.25, level: level * 0.35, when });
    burst({ dest, type: 'lowpass', freq: 380, sweepTo: 90, attack: 0.05, decay: rand(2.8, 4.5), level, when: when + 0.04, brown: true });
    burst({ dest, type: 'lowpass', freq: 200, attack: 0.3, decay: 3, level: level * 0.6, when: when + rand(0.4, 0.9), brown: true });
}

// ---- beds ------------------------------------------------------------------

/** Each bed: build(out) creates its looping layers; events fire while it is audible. */
const BED_DEFS = {
    studio: {
        build(out) {
            // rain heard through glass: muffled, with a soft room tone
            chain(noise(), filter('bandpass', 1300, 0.4), filter('lowpass', 2600), gain(0.11), out);
            chain(noise(true), filter('lowpass', 160), gain(0.08), out);
        },
        events: [
            { every: [0.05, 0.6], fn: out => burst({ dest: out, type: 'bandpass', freq: rand(2500, 4500), Q: 3, attack: 0.001, decay: 0.03, level: 0.05 }) }, // keys
            { every: [0.4, 1.4], fn: out => drip(out, 0.025) },
        ],
    },
    street: {
        build(out) {
            chain(noise(true), filter('lowpass', 260), gain(0.22), out); // traffic rumble
            const gen = ctx.createOscillator(); gen.type = 'sawtooth'; gen.frequency.value = 50; gen.start();
            const genG = gain(0.03);
            lfo(6.5, 0.012, genG.gain);
            chain(gen, filter('lowpass', 220), genG, out); // generator
            const crick = ctx.createOscillator(); crick.frequency.value = 4600; crick.start();
            const crickG = gain(0);
            const pulse = ctx.createOscillator(); pulse.type = 'square'; pulse.frequency.value = 14; pulse.start();
            const pg = gain(0.006); chain(pulse, pg, crickG.gain);
            chain(crick, crickG, out); // crickets
        },
        events: [
            { every: [2.5, 7], fn: out => horn(out, 0.035) },
            { every: [6, 14], fn: out => bird(out, 0.03) },
        ],
    },
    water: {
        build(out) {
            chain(noise(true), filter('lowpass', 300), gain(0.06), out);
            const o = ctx.createOscillator(); o.frequency.value = 55; o.start();
            const og = gain(0.03); lfo(0.07, 0.015, og.gain); chain(o, og, out); // low drone
        },
        events: [{ every: [0.6, 2.2], fn: out => drip(out, 0.08) }],
    },
    garden: {
        build(out) {
            chain(noise(), filter('bandpass', 2200, 0.6), gain(0.05), out); // fountain
            chain(noise(true), filter('lowpass', 400), gain(0.05), out);
        },
        events: [
            { every: [0.8, 3], fn: out => bird(out, 0.05) },
            { every: [3, 7], fn: out => chime(out, 0.035, 1320) },
        ],
    },
    plains: {
        build(out) {
            const bp = filter('bandpass', 500, 0.8);
            lfo(0.13, 250, bp.frequency);
            chain(noise(), bp, gain(0.12), out);
        },
        events: [
            { every: [0.35, 0.8], fn: out => drum(out, 0.06), gate: 0.5 },
            { every: [4, 9], fn: out => bird(out, 0.03) },
        ],
    },
    room: {
        build(out) { chain(noise(true), filter('lowpass', 500), gain(0.08), out); },
        events: [
            { every: [0.3, 2.5], fn: out => burst({ dest: out, type: 'bandpass', freq: rand(3000, 6000), Q: 2, attack: 0.01, decay: rand(0.08, 0.3), level: 0.02 }) }, // pencil
            { every: [5, 12], fn: out => bird(out, 0.02) },
        ],
    },
    wind: {
        build(out) {
            const bp = filter('bandpass', 700, 1.2);
            lfo(0.21, 400, bp.frequency);
            const g = gain(0.16); lfo(0.17, 0.06, g.gain);
            chain(noise(), bp, g, out);
        },
        events: [],
    },
    storm: {
        build(out) {
            chain(noise(), filter('highpass', 500), filter('lowpass', 7000), gain(0.2), out); // rain
            const bp = filter('bandpass', 380, 1.4);
            lfo(0.19, 220, bp.frequency);
            const g = gain(0.22); lfo(0.11, 0.08, g.gain);
            chain(noise(), bp, g, out); // wind roar
            chain(noise(true), filter('lowpass', 120), gain(0.25), out);
        },
        events: [{ every: [0.08, 0.5], fn: out => burst({ dest: out, type: 'bandpass', freq: rand(1500, 4000), Q: 2, attack: 0.001, decay: 0.02, level: 0.05 }) }],
    },
    sky: {
        build(out) {
            const bp = filter('bandpass', 900, 0.6);
            lfo(0.09, 300, bp.frequency);
            chain(noise(), bp, gain(0.05), out); // open air
        },
        events: [
            { every: [0.7, 2.2], fn: out => bird(out, 0.05) },
            { every: [0.5, 1.6], fn: out => chime(out, 0.03, 1046) },
        ],
    },
    workshop: {
        build(out) { chain(noise(true), filter('lowpass', 420), gain(0.07), out); },
        events: [
            { every: [1, 1], fn: out => burst({ dest: out, type: 'bandpass', freq: 3200, Q: 8, attack: 0.001, decay: 0.03, level: 0.025 }) }, // clock tick
            { every: [6, 12], fn: out => bird(out, 0.025) },
        ],
    },
    rooftop: {
        build(out) {
            const bp = filter('bandpass', 600, 0.7);
            lfo(0.12, 250, bp.frequency);
            chain(noise(), bp, gain(0.07), out);
            chain(noise(true), filter('lowpass', 220), gain(0.14), out); // the city
        },
        events: [{ every: [3, 8], fn: out => horn(out, 0.018) }],
    },
};

const CHAPTER_BED = {
    home: 'studio', about: 'street', 'black-lotus': 'water', 'ee-wellness': 'garden', 'tomsu-foundation': 'plains',
    tracklearn: 'room', platz: 'wind', precog: 'storm', skills: 'workshop', contact: 'rooftop', end: 'rooftop',
};

function buildBeds() {
    for (const [name, def] of Object.entries(BED_DEFS)) {
        const out = gain(0);
        out.connect(duckGain);
        beds[name] = { out, def, built: false, level: 0, timers: def.events.map(() => 0) };
    }
}

function ensureBuilt(b) {
    if (b.built) return;
    b.def.build(b.out);
    b.built = true;
}

const smooth = t => t * t * (3 - 2 * t);

/** Called every frame from the render loop. */
export function updateSound(dt) {
    if (!ctx || !sound.enabled) return;
    const s = sample(journeyState.progress);
    const c = s.chapter;
    const prev = CHAPTERS[Math.max(0, s.index - 1)];
    const enter = s.index === 0 ? 1 : smooth(Math.min(1, s.local / Math.max(0.25, c.walkEnd * 0.7)));
    const want = {};
    const add = (n, w) => { want[n] = (want[n] || 0) + w; };
    let cur = CHAPTER_BED[c.id];
    let prv = CHAPTER_BED[prev.id];
    if (prev.id === 'precog') prv = 'sky';
    const br = journeyState.precog.break;
    if (c.id === 'precog') {
        add('storm', enter * (1 - br));
        add('sky', enter * br);
    } else add(cur, enter);
    add(prv, 1 - enter);

    const now = ctx.currentTime;
    for (const [name, b] of Object.entries(beds)) {
        const w = Math.min(1, want[name] || 0);
        if (w > 0.001) ensureBuilt(b);
        if (!b.built) continue;
        if (Math.abs(w - b.level) > 0.002) {
            b.out.gain.setTargetAtTime(w, now, 0.35);
            b.level = w;
        }
        if (w > 0.15) {
            b.def.events.forEach((ev, i) => {
                b.timers[i] -= dt;
                if (b.timers[i] <= 0) {
                    b.timers[i] = rand(ev.every[0], ev.every[1]);
                    if (!ev.gate || Math.random() < ev.gate) ev.fn(b.out);
                }
            });
        }
    }
}

// ---- public one-shots ----------------------------------------------------

const STEP = {
    home: [900, 0.06], about: [700, 0.07], 'black-lotus': [500, 0.05], 'ee-wellness': [1400, 0.05],
    'tomsu-foundation': [1800, 0.04], tracklearn: [800, 0.06], platz: [400, 0.07], precog: [450, 0.06],
    skills: [800, 0.06], contact: [650, 0.06], end: [650, 0.06],
};

export function play(name, opts = {}) {
    if (!ctx || !sound.enabled) return;
    const out = master;
    switch (name) {
        case 'step': {
            const [f, l] = STEP[opts.chapter] || [700, 0.05];
            const v = (opts.level ?? 1) * l;
            burst({ dest: out, type: 'bandpass', freq: f * rand(0.85, 1.15), Q: 1.2, attack: 0.002, decay: 0.07, level: v });
            tone({ dest: out, freq: 90, to: 50, attack: 0.002, decay: 0.08, level: v * 0.8 });
            break;
        }
        case 'thunder': thunder(duckGain, opts.level ?? 0.8, opts.delay ?? 0); break;
        case 'honk': horn(out, 0.14); horn(out, 0.14, 0.32); break;
        case 'scan': chime(out, opts.scam ? 0.05 : 0.07, opts.scam ? 440 : 880); break;
        case 'crack':
            burst({ dest: out, type: 'highpass', freq: 2500, attack: 0.001, decay: 0.08, level: 0.15 });
            tone({ dest: out, type: 'triangle', freq: 300, to: 90, attack: 0.002, decay: 0.3, level: 0.06 });
            break;
        case 'whoosh': burst({ dest: out, type: 'bandpass', freq: 300, sweepTo: 2400, Q: 1, attack: 0.25, decay: 0.6, level: 0.12 }); break;
        case 'pop': tone({ dest: out, freq: 600, to: 1200, attack: 0.002, decay: 0.12, level: 0.08 }); break;
        // touches: soft, glassy, never louder than the room
        case 'bloom': for (let i = 0; i < 6; i++) chime(out, 0.045, 523.25, i * 0.09); break;
        case 'drop': tone({ dest: out, freq: 900, to: 420, attack: 0.003, decay: 0.35, level: 0.07 }); chime(out, 0.03, 1046.5, 0.08); break;
        case 'click': burst({ dest: out, type: 'highpass', freq: 3000, attack: 0.001, decay: 0.03, level: 0.08 }); break;
        case 'ring': for (let i = 0; i < 4; i++) { tone({ dest: out, freq: 1320, attack: 0.005, decay: 0.09, level: 0.05, when: i * 0.12 }); tone({ dest: out, freq: 1760, attack: 0.005, decay: 0.09, level: 0.04, when: i * 0.12 + 0.05 }); } break;
        case 'paper': burst({ dest: out, type: 'bandpass', freq: 1800, sweepTo: 600, Q: 0.8, attack: 0.05, decay: 0.5, level: 0.06 }); break;
        case 'silence':
            // everything ambient drops out for a breath, then returns
            duckGain.gain.cancelScheduledValues(ctx.currentTime);
            duckGain.gain.setTargetAtTime(0.0001, ctx.currentTime, 0.04);
            duckGain.gain.setTargetAtTime(1, ctx.currentTime + (opts.hold ?? 1), 0.4);
            break;
        case 'swell': {
            // the storm breaks: a shimmer of coin chimes and open air
            burst({ dest: out, type: 'bandpass', freq: 200, sweepTo: 5000, Q: 0.6, attack: 1.2, decay: 2.5, level: 0.18 });
            for (let i = 0; i < 26; i++) chime(out, 0.05, 523.25 * (i % 3 === 0 ? 2 : 1), i * rand(0.05, 0.12));
            [261.63, 329.63, 392, 523.25].forEach((f, i) => tone({ dest: out, freq: f, attack: 1.4, decay: 4.5, level: 0.035, when: 0.1 * i }));
            for (let i = 0; i < 4; i++) setTimeout(() => bird(out, 0.06), 900 + i * 500);
            break;
        }
        default:
    }
}

// ---- switching on and off -------------------------------------------------

async function start() {
    if (!ctx) {
        const AC = window.AudioContext || window.webkitAudioContext;
        if (!AC) return false;
        ctx = new AC();
        master = gain(0);
        const comp = ctx.createDynamicsCompressor();
        comp.threshold.value = -14;
        comp.ratio.value = 4;
        master.connect(comp).connect(ctx.destination);
        duckGain = gain(1);
        duckGain.connect(master);
        noiseBuf = makeNoise(false);
        brownBuf = makeNoise(true);
        buildBeds();
    }
    if (ctx.state !== 'running') await ctx.resume();
    master.gain.setTargetAtTime(0.9, ctx.currentTime, 0.5);
    return true;
}

export async function setSound(on) {
    if (on) {
        const ok = await start();
        sound.enabled = !!ok;
    } else {
        sound.enabled = false;
        if (ctx) {
            master.gain.setTargetAtTime(0, ctx.currentTime, 0.15);
            setTimeout(() => { if (!sound.enabled) ctx.suspend(); }, 600);
        }
    }
    try { sessionStorage.setItem(STORAGE, sound.enabled ? '1' : '0'); } catch { /* private mode */ }
    emit();
}

export function soundWasOn() {
    try { return sessionStorage.getItem(STORAGE) === '1'; } catch { return false; }
}
