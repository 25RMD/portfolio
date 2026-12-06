// Everything you hear is synthesised here, live: no files to download.
// A slow ambient score (pads, a sub drone, scattered soft bells), a wind that follows the matter,
// and the interface sounds, all of them low: thuds, pulses and sub drops. Nothing plays until the visitor chooses to enter with sound.

const midi = n => 440 * Math.pow(2, (n - 69) / 12);

// Dmaj9, Bm11, Gmaj7(#11), Asus: open, warm, never resolving hard
const CHORDS = [
    [50, 57, 61, 64, 69],
    [47, 54, 57, 62, 66],
    [43, 50, 54, 57, 61],
    [45, 52, 57, 59, 64],
];
// D major pentatonic, mid: the score's soft bells, warm rather than glassy
const BELLS = [62, 64, 66, 69, 71, 74, 76, 78];
// D major pentatonic, low: each project's pulse
const LOWS = [38, 40, 42, 45, 47, 50];
const CHORD_EVERY = 9;
const CHORD_LENGTH = 11;

function impulse(ctx, seconds, decay) {
    const len = Math.floor(ctx.sampleRate * seconds);
    const buf = ctx.createBuffer(2, len, ctx.sampleRate);
    for (let c = 0; c < 2; c++) {
        const d = buf.getChannelData(c);
        for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, decay);
    }
    return buf;
}

function noiseBuffer(ctx, seconds) {
    const len = Math.floor(ctx.sampleRate * seconds);
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const d = buf.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
    return buf;
}

class Sound {
    constructor() {
        this.ctx = null;
        let pref = null;
        try { pref = localStorage.getItem('v2-sound'); } catch { /* private mode */ }
        this.muted = pref === 'off';
        this.listeners = new Set();
        this.lastTick = 0;
        this.lastDrive = 0;
        this.activity = 0;
        this.transpose = 0;
        this.idle = false;
        this.onBell = null;     // the field throws sparks when a bell rings
        this.windLevel = 0;
        this.bins = null;
        this.started = false;
    }

    // sounds may be scheduled while the context is still waking (touch devices wake it on release)
    get on() { return !!this.ctx && !this.muted; }
    subscribe(fn) { this.listeners.add(fn); return () => this.listeners.delete(fn); }
    emit() { this.listeners.forEach(f => f(this.muted)); }

    /**
     * Builds the whole graph ahead of time, while the splash is loading, so the first press only has
     * to wake it. A context made without a gesture sits suspended and costs nothing until then.
     */
    prepare() {
        if (this.ctx) return;
        const AC = window.AudioContext || window.webkitAudioContext;
        if (!AC) return;
        // iOS: play through the silent switch, like a music app does
        try { if (navigator.audioSession) navigator.audioSession.type = 'playback'; } catch { /* older browsers */ }
        // every sound here lives below a few kilohertz, so a lower rate loses nothing you can hear
        // and halves the work the audio thread takes from the frames on a weak laptop
        let ctx;
        try { ctx = new AC({ sampleRate: 24000, latencyHint: 'balanced' }); } catch { ctx = new AC(); }
        this.ctx = ctx;

        const comp = ctx.createDynamicsCompressor();
        comp.threshold.value = -16; comp.knee.value = 12; comp.ratio.value = 3;
        comp.attack.value = 0.01; comp.release.value = 0.3;
        this.master = ctx.createGain();
        this.master.gain.value = 0;
        this.master.connect(comp);
        comp.connect(ctx.destination);
        // the field listens to the score
        this.analyser = ctx.createAnalyser();
        this.analyser.fftSize = 256;
        this.analyser.smoothingTimeConstant = 0.6;
        this.bins = new Uint8Array(this.analyser.frequencyBinCount);
        comp.connect(this.analyser);

        this.verb = ctx.createConvolver();
        this.verb.buffer = impulse(ctx, 3.4, 2.1);
        const wet = ctx.createGain();
        wet.gain.value = 0.55;
        this.verb.connect(wet);
        wet.connect(this.master);

        this.music = ctx.createGain();
        this.music.gain.value = 0;
        this.music.connect(this.master);
        const musicSend = ctx.createGain();
        musicSend.gain.value = 0.7;
        this.music.connect(musicSend);
        musicSend.connect(this.verb);

        this.sfx = ctx.createGain();
        this.sfx.gain.value = 0.9;
        // interface sounds come from wherever the pointer is
        let sfxOut = this.sfx;
        if (ctx.createStereoPanner) {
            this.sfxPan = ctx.createStereoPanner();
            this.sfx.connect(this.sfxPan);
            sfxOut = this.sfxPan;
        }
        sfxOut.connect(this.master);
        const sfxSend = ctx.createGain();
        sfxSend.gain.value = 0.35;
        this.sfx.connect(sfxSend);
        sfxSend.connect(this.verb);

        this.noise = noiseBuffer(ctx, 2);

        // pads breathe through a slowly moving low-pass
        this.padFilter = ctx.createBiquadFilter();
        this.padFilter.type = 'lowpass';
        this.padFilter.frequency.value = 650;
        this.padFilter.Q.value = 0.6;
        this.padFilter.connect(this.music);
        const lfo = ctx.createOscillator();
        lfo.frequency.value = 0.05;
        const lfoAmt = ctx.createGain();
        lfoAmt.gain.value = 220;
        lfo.connect(lfoAmt);
        lfoAmt.connect(this.padFilter.frequency);
        lfo.start();

        // the wind: the sound of the particles moving
        const wind = ctx.createBufferSource();
        wind.buffer = this.noise;
        wind.loop = true;
        this.windFilter = ctx.createBiquadFilter();
        this.windFilter.type = 'bandpass';
        this.windFilter.frequency.value = 380;
        this.windFilter.Q.value = 0.9;
        this.windGain = ctx.createGain();
        this.windGain.gain.value = 0;
        wind.connect(this.windFilter);
        this.windFilter.connect(this.windGain);
        if (ctx.createStereoPanner) {
            this.windPan = ctx.createStereoPanner();
            this.windGain.connect(this.windPan);
            this.windPan.connect(this.master);
        } else this.windGain.connect(this.master);
        this.windGain.connect(this.verb);
        wind.start();

        this.chord = 0;
        this.nextChord = ctx.currentTime + 0.1;
        this.nextBell = ctx.currentTime + 2.5;
        this.timer = setInterval(() => this.schedule(), 250);
        this.onVis = () => {
            if (!this.ctx) return;
            if (document.hidden) this.ctx.suspend().catch(() => {});
            else if (!this.muted) this.resume();
        };
        document.addEventListener('visibilitychange', this.onVis);
        // a context made on a touch press only starts on the release
        this.unlock = () => {
            if (!this.ctx || this.muted || document.hidden) return;
            this.resume();
            // iOS only counts a sound that actually starts inside the gesture: a silent blip does
            try {
                const b = this.ctx.createBufferSource();
                b.buffer = this.ctx.createBuffer(1, 1, this.ctx.sampleRate);
                b.connect(this.ctx.destination);
                b.start(0);
            } catch { /* nothing to unlock */ }
        };
        // pointerdown first: the earliest gesture the browser will accept to wake the device
        ['pointerdown', 'pointerup', 'touchend', 'keydown', 'click'].forEach(e => document.addEventListener(e, this.unlock, true));
    }

    /** Has to run inside a click, tap or key press: wakes the graph and fades the sound in. */
    start() {
        this.prepare();
        if (!this.ctx) return;
        if (!this.started) { this.started = true; this.applyMute(true); }
        else if (!this.muted) this.resume();
    }

    applyMute(first = false) {
        const ctx = this.ctx;
        if (!ctx) return;
        const t = ctx.currentTime;
        const g = this.master.gain;
        g.cancelScheduledValues(t);
        g.setValueAtTime(g.value, t);
        clearTimeout(this.suspendTimer);
        if (this.muted) {
            g.linearRampToValueAtTime(0, t + 0.4);
            this.suspendTimer = setTimeout(() => { if (this.muted) ctx.suspend().catch(() => {}); }, 600);
        } else {
            this.resume();
            g.linearRampToValueAtTime(0.9, t + (first ? 0.05 : 0.6));
            this.music.gain.setTargetAtTime(this.idle ? 0.24 : 0.5, t, first ? 2.5 : 0.8);
        }
    }

    resume() {
        if (this.ctx && this.ctx.state !== 'running') this.ctx.resume().catch(() => {});
    }

    /** True while sound is wanted but the browser has not yet allowed it (iOS wants a finger lifted). */
    locked() {
        return !!this.ctx && !this.muted && this.ctx.state !== 'running';
    }

    setMuted(m) {
        this.muted = m;
        try { localStorage.setItem('v2-sound', m ? 'off' : 'on'); } catch { /* private mode */ }
        if (!m) this.start();
        else this.applyMute();
        this.emit();
    }

    toggle() { this.setMuted(!this.muted); }

    // ---- the score ----------------------------------------------------------------

    schedule() {
        const ctx = this.ctx;
        // the score only starts with the first press: until then the graph just waits, silent and idle
        if (!ctx || !this.started || ctx.state !== 'running') return;
        const now = ctx.currentTime;
        if (this.nextChord < now) this.nextChord = now + 0.05;
        if (this.nextBell < now) this.nextBell = now + 0.3;
        if (this.nextChord < now + 0.5) {
            this.playChord(CHORDS[this.chord % CHORDS.length], this.nextChord);
            this.chord++;
            this.nextChord += CHORD_EVERY;
        }
        if (this.nextBell < now + 0.5) {
            const n = BELLS[Math.floor(Math.random() * BELLS.length)] + this.transpose;
            const vol = (0.035 + Math.min(0.05, this.activity * 0.02)) * (this.idle ? 0.6 : 1);
            this.bell(midi(n), this.nextBell, vol, this.music);
            this.flash(this.nextBell, vol * 6);
            this.nextBell += (this.idle ? 6 + Math.random() * 6 : 2.4 + Math.random() * 3.6) / (1 + this.activity);
        }
        this.activity *= 0.92;
    }

    playChord(raw, t) {
        const ctx = this.ctx;
        const notes = raw.map(n => n + this.transpose);
        const end = t + CHORD_LENGTH;
        for (const n of notes) {
            const g = ctx.createGain();
            g.gain.setValueAtTime(0, t);
            g.gain.linearRampToValueAtTime(0.04, t + 3.5);
            g.gain.setValueAtTime(0.04, end - 4.5);
            g.gain.linearRampToValueAtTime(0, end);
            g.connect(this.padFilter);
            for (const d of [-7, 6]) {
                const o = ctx.createOscillator();
                o.type = 'sawtooth';
                o.frequency.value = midi(n);
                o.detune.value = d + (Math.random() - 0.5) * 4;
                o.connect(g);
                o.start(t);
                o.stop(end + 0.1);
            }
        }
        const sub = ctx.createOscillator();
        sub.type = 'sine';
        sub.frequency.value = midi(notes[0] - 12);
        const sg = ctx.createGain();
        sg.gain.setValueAtTime(0, t);
        sg.gain.linearRampToValueAtTime(0.1, t + 4);
        sg.gain.linearRampToValueAtTime(0, end);
        sub.connect(sg);
        sg.connect(this.music);
        sub.start(t);
        sub.stop(end + 0.1);
    }

    /** A soft FM bell: a rounded strike through a low-pass, long warm tail. */
    bell(f, t, vol, dest) {
        const ctx = this.ctx;
        const car = ctx.createOscillator();
        car.frequency.value = f;
        const mod = ctx.createOscillator();
        mod.frequency.value = f * 2;
        const depth = ctx.createGain();
        depth.gain.setValueAtTime(f * 0.5, t);
        depth.gain.exponentialRampToValueAtTime(1, t + 1.2);
        mod.connect(depth);
        depth.connect(car.frequency);
        const lp = ctx.createBiquadFilter();
        lp.type = 'lowpass'; lp.frequency.value = 1400; lp.Q.value = 0.5;
        const g = ctx.createGain();
        g.gain.setValueAtTime(0, t);
        g.gain.linearRampToValueAtTime(vol, t + 0.02);
        g.gain.exponentialRampToValueAtTime(0.0001, t + 3.2);
        car.connect(lp);
        lp.connect(g);
        let out = g;
        if (ctx.createStereoPanner) {
            const p = ctx.createStereoPanner();
            p.pan.value = Math.random() * 1.2 - 0.6;
            g.connect(p);
            out = p;
        }
        out.connect(dest || this.sfx);
        car.start(t); mod.start(t);
        car.stop(t + 3.4); mod.stop(t + 3.4);
    }

    noiseBurst(t, dur, { type = 'bandpass', from = 400, to = 2000, q = 1, vol = 0.2, peak = 0.5, dest } = {}) {
        const ctx = this.ctx;
        const src = ctx.createBufferSource();
        src.buffer = this.noise;
        const f = ctx.createBiquadFilter();
        f.type = type;
        f.Q.value = q;
        f.frequency.setValueAtTime(from, t);
        f.frequency.exponentialRampToValueAtTime(to, t + dur);
        const g = ctx.createGain();
        g.gain.setValueAtTime(0.0001, t);
        g.gain.exponentialRampToValueAtTime(vol, t + dur * peak);
        g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
        src.connect(f); f.connect(g); g.connect(dest || this.sfx);
        src.start(t, Math.random() * 1.5);
        src.stop(t + dur + 0.05);
    }

    /**
     * A bass voice: a sine for the weight, and a triangle an octave up under a low-pass so the
     * note still reads on laptop and phone speakers that cannot play the fundamental.
     */
    bass(t, { from, to, dur, vol, attack = 0.006, cut = 240, dest }) {
        const ctx = this.ctx;
        const g = ctx.createGain();
        g.gain.setValueAtTime(0.0001, t);
        g.gain.exponentialRampToValueAtTime(vol, t + attack);
        g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
        const lp = ctx.createBiquadFilter();
        lp.type = 'lowpass'; lp.Q.value = 0.7;
        lp.frequency.setValueAtTime(cut, t);
        lp.frequency.exponentialRampToValueAtTime(Math.max(60, cut * 0.4), t + dur);
        const sub = ctx.createOscillator();
        sub.type = 'sine';
        const body = ctx.createOscillator();
        body.type = 'triangle';
        const bodyGain = ctx.createGain();
        bodyGain.gain.value = 0.35;
        sub.frequency.setValueAtTime(from, t);
        body.frequency.setValueAtTime(from * 2, t);
        if (to) {
            sub.frequency.exponentialRampToValueAtTime(to, t + dur);
            body.frequency.exponentialRampToValueAtTime(to * 2, t + dur);
        }
        sub.connect(g);
        body.connect(bodyGain); bodyGain.connect(lp); lp.connect(g);
        g.connect(dest || this.sfx);
        sub.start(t); body.start(t);
        sub.stop(t + dur + 0.05); body.stop(t + dur + 0.05);
    }

    /** A low pulse: a short pitch drop that settles onto the note, like a felt mallet on a drum. */
    pulse(f, t, vol, dur = 1.6, dest) {
        this.bass(t, { from: f * 1.9, to: f, dur: 0.09, vol: vol * 0.8, attack: 0.003, cut: 420, dest });
        this.bass(t + 0.02, { from: f, to: f * 0.97, dur, vol, attack: 0.02, cut: 300, dest });
    }

    /** Tell the field about a bell at audio time t (it throws sparks). */
    flash(t, amount) {
        if (!this.onBell || !this.ctx) return;
        const ms = Math.max(0, (t - this.ctx.currentTime) * 1000);
        setTimeout(() => this.onBell?.(Math.min(1, amount)), ms);
    }

    /** 0..1: how hard the low end is pushing right now. */
    level() {
        if (!this.on || !this.analyser || this.ctx.state !== 'running') return 0;
        this.analyser.getByteFrequencyData(this.bins);
        let sum = 0;
        for (let i = 1; i < 6; i++) sum += this.bins[i];
        const v = sum / (5 * 255);
        // the score is always there: what moves the field is a swell above its recent average
        this.avg = this.avg == null ? v : this.avg * 0.994 + v * 0.006;
        return Math.max(0, Math.min(1, 0.12 + (v - 0.55) * 0.7 + (v - this.avg) * 6));
    }

    /** Interface sounds follow the pointer across the stereo field. */
    pan(x) {
        if (this.sfxPan) this.sfxPan.pan.setTargetAtTime(Math.max(-1, Math.min(1, x)) * 0.55, this.ctx.currentTime, 0.05);
    }

    /** Each project has its own key; home is in D. */
    setScene(semis) {
        this.transpose = semis;
    }

    /** Nobody's here: the score thins out to a few slow bells. */
    setIdle(on) {
        this.idle = on;
        if (!this.ctx) return;
        const t = this.ctx.currentTime;
        this.music.gain.setTargetAtTime(this.muted ? 0 : on ? 0.24 : 0.5, t, 2);
        this.padFilter.Q.setTargetAtTime(on ? 0.3 : 0.6, t, 2);
    }

    // ---- the interface ----------------------------------------------------------------

    /** Pointer finds something it can press: a muted knock, felt more than heard. */
    tick() {
        if (!this.on) return;
        const now = performance.now();
        if (now - this.lastTick < 45) return;
        this.lastTick = now;
        const f = 92 + Math.random() * 14;
        this.bass(this.ctx.currentTime, { from: f * 1.6, to: f, dur: 0.09, vol: 0.07, attack: 0.002, cut: 380 });
    }

    /** A press: a low thud with a soft felt edge, no click on top. */
    click() {
        if (!this.on) return;
        const t = this.ctx.currentTime;
        this.bass(t, { from: 120, to: 38, dur: 0.32, vol: 0.34, attack: 0.003, cut: 320 });
        this.noiseBurst(t, 0.06, { type: 'lowpass', from: 900, to: 240, q: 0.5, vol: 0.06, peak: 0.08 });
    }

    /** The field carrying a picture from one page to the next: a low rush and a rising swell. */
    whoosh(dur = 1.5) {
        if (!this.on) return;
        const t = this.ctx.currentTime;
        this.noiseBurst(t, dur, { type: 'lowpass', from: 180, to: 1100, q: 0.9, vol: 0.28, peak: 0.55 });
        this.bass(t, { from: 34, to: 62, dur, vol: 0.22, attack: dur * 0.5, cut: 200 });
        this.activity += 1;
    }

    swish(open) {
        if (!this.on) return;
        const t = this.ctx.currentTime;
        this.noiseBurst(t, 0.5, { type: 'lowpass', from: open ? 260 : 1500, to: open ? 1500 : 260, q: 0.8, vol: 0.14, peak: 0.4 });
        this.bass(t, { from: open ? 46 : 70, to: open ? 70 : 46, dur: 0.5, vol: 0.1, attack: 0.15, cut: 220 });
    }

    /** A different low note for every project. */
    ping(i) {
        if (!this.on) return;
        this.pulse(midi(LOWS[i % LOWS.length] + this.transpose), this.ctx.currentTime, 0.3);
        this.flash(this.ctx.currentTime, 0.5);
        this.activity += 0.6;
    }

    /** Copied: two low pulses, a fifth apart. */
    chime() {
        if (!this.on) return;
        const t = this.ctx.currentTime;
        this.pulse(midi(38), t, 0.26, 1.1);
        this.pulse(midi(45), t + 0.14, 0.22, 1.3);
    }

    /** The portal charging while the visitor holds. Returns { set(p), release(entered) }. */
    charge() {
        if (!this.on) return { set() {}, release() {} };
        const ctx = this.ctx;
        const t = ctx.currentTime;
        const g = ctx.createGain();
        g.gain.value = 0;
        const lp = ctx.createBiquadFilter();
        lp.type = 'lowpass'; lp.frequency.value = 140; lp.Q.value = 4;
        const BASE = [41.2, 41.6, 82.6];
        const oscs = BASE.map((f, i) => {
            const o = ctx.createOscillator();
            o.type = i === 2 ? 'triangle' : 'sawtooth';
            o.frequency.value = f;
            o.connect(lp);
            o.start(t);
            return o;
        });
        lp.connect(g); g.connect(this.sfx);
        // the weight underneath: a sine an octave down
        const sub = ctx.createOscillator();
        sub.type = 'sine'; sub.frequency.value = 20.6;
        const sg = ctx.createGain();
        sg.gain.value = 0;
        sub.connect(sg); sg.connect(this.sfx);
        sub.start(t);
        const air = ctx.createBufferSource();
        air.buffer = this.noise; air.loop = true;
        const bp = ctx.createBiquadFilter();
        bp.type = 'lowpass'; bp.frequency.value = 160; bp.Q.value = 0.8;
        const ag = ctx.createGain();
        ag.gain.value = 0;
        air.connect(bp); bp.connect(ag); ag.connect(this.sfx);
        air.start(t);
        let done = false;
        return {
            set: p => {
                if (done) return;
                const n = ctx.currentTime;
                const rise = 1 + p * 1.1;
                oscs.forEach((o, i) => o.frequency.setTargetAtTime(BASE[i] * rise, n, 0.05));
                sub.frequency.setTargetAtTime(20.6 * rise * 2, n, 0.05);
                lp.frequency.setTargetAtTime(140 + p * 560, n, 0.05);
                g.gain.setTargetAtTime(0.03 + p * 0.2, n, 0.05);
                sg.gain.setTargetAtTime(p * 0.32, n, 0.05);
                bp.frequency.setTargetAtTime(160 + p * 640, n, 0.05);
                ag.gain.setTargetAtTime(p * 0.14, n, 0.05);
            },
            release: entered => {
                if (done) return;
                done = true;
                const n = ctx.currentTime;
                const fade = entered ? 0.12 : 0.5;
                g.gain.setTargetAtTime(0, n, fade / 3);
                sg.gain.setTargetAtTime(0, n, fade / 3);
                ag.gain.setTargetAtTime(0, n, fade / 3);
                oscs.forEach(o => o.stop(n + fade * 2));
                sub.stop(n + fade * 2);
                air.stop(n + fade * 2);
                if (entered) this.boom();
            },
        };
    }

    /** Through the portal: a sub drop you feel in the chest, a low rumble, a far second hit. */
    boom() {
        if (!this.on) return;
        const t = this.ctx.currentTime;
        // the punch: a fast drop that gives the hit its edge
        this.bass(t, { from: 150, to: 44, dur: 0.42, vol: 0.5, attack: 0.003, cut: 520 });
        // the weight: a long sub sliding to the floor
        this.bass(t + 0.01, { from: 62, to: 22, dur: 3, vol: 0.75, attack: 0.02, cut: 200 });
        // the rumble: low-passed air closing down
        this.noiseBurst(t, 2.6, { type: 'lowpass', from: 700, to: 50, q: 0.7, vol: 0.34, peak: 0.03 });
        // the room answering, further off
        this.bass(t + 0.42, { from: 70, to: 30, dur: 1.6, vol: 0.26, attack: 0.01, cut: 180 });
        this.flash(t, 1);
        this.flash(t + 0.42, 0.5);
        this.activity += 2;
    }

    /** Says hello back: a rising run of low pulses. */
    hello() {
        if (!this.on) return;
        const t = this.ctx.currentTime;
        [38, 42, 45, 50, 54].forEach((n, i) => this.pulse(midi(n + this.transpose), t + i * 0.11, 0.22, 1.2));
        this.flash(t, 0.8);
    }

    /** Let go of the gravity well: everything thrown back out. */
    blast(amount) {
        if (!this.on) return;
        const t = this.ctx.currentTime;
        this.bass(t, { from: 110, to: 28, dur: 1.4, vol: 0.24 + amount * 0.34, attack: 0.006, cut: 360 });
        this.noiseBurst(t, 1.2, { type: 'lowpass', from: 900, to: 70, q: 0.6, vol: 0.12 + amount * 0.18, peak: 0.03 });
        this.activity += amount;
    }

    /** Called every frame with how hard the page is moving and how stormy the field is. */
    drive(vel, storm) {
        if (!this.ctx || this.muted) { this.windLevel = Math.min(1, Math.abs(vel) * 0.6 + storm * 0.5); return; }
        const now = performance.now();
        if (now - this.lastDrive < 90) return;
        this.lastDrive = now;
        const t = this.ctx.currentTime;
        const a = Math.min(1, Math.abs(vel));
        this.windLevel = Math.min(1, a * 0.6 + storm * 0.5);
        this.windPan?.pan.setTargetAtTime(Math.max(-0.5, Math.min(0.5, vel * 0.8)), t, 0.3);
        this.windGain.gain.setTargetAtTime(0.012 + storm * 0.2 + a * 0.1, t, 0.15);
        this.windFilter.frequency.setTargetAtTime(300 + storm * 1600 + a * 1400, t, 0.2);
        this.padFilter.frequency.setTargetAtTime(600 + storm * 700 + a * 500, t, 0.4);
        this.activity = Math.min(3, this.activity + a * 0.04);
    }

    stop() {
        clearInterval(this.timer);
        clearTimeout(this.suspendTimer);
        if (this.onVis) document.removeEventListener('visibilitychange', this.onVis);
        if (this.unlock) ['pointerdown', 'pointerup', 'touchend', 'keydown', 'click'].forEach(e => document.removeEventListener(e, this.unlock, true));
        this.ctx?.close().catch(() => {});
        this.ctx = null;
        this.started = false;
    }
}

export const sound = new Sound();
