// Everything you hear is synthesised here, live: no files to download.
// A slow ambient score (pads, a sub drone, scattered bells), a wind that follows the matter,
// and the interface sounds. Nothing plays until the visitor chooses to enter with sound.

const midi = n => 440 * Math.pow(2, (n - 69) / 12);

// Dmaj9, Bm11, Gmaj7(#11), Asus: open, warm, never resolving hard
const CHORDS = [
    [50, 57, 61, 64, 69],
    [47, 54, 57, 62, 66],
    [43, 50, 54, 57, 61],
    [45, 52, 57, 59, 64],
];
// D major pentatonic, high: the bells
const BELLS = [74, 76, 78, 81, 83, 86, 88, 90];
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
    }

    // sounds may be scheduled while the context is still waking (touch devices wake it on release)
    get on() { return !!this.ctx && !this.muted; }
    subscribe(fn) { this.listeners.add(fn); return () => this.listeners.delete(fn); }
    emit() { this.listeners.forEach(f => f(this.muted)); }

    /** Builds the graph. Has to run inside a click, tap or key press. */
    start() {
        if (this.ctx) { if (!this.muted) this.resume(); return; }
        const AC = window.AudioContext || window.webkitAudioContext;
        if (!AC) return;
        const ctx = new AC();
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
        this.verb.buffer = impulse(ctx, 5, 2.6);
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
        this.unlock = () => { if (this.ctx && !this.muted && !document.hidden) this.resume(); };
        ['pointerup', 'touchend', 'keydown', 'click'].forEach(e => document.addEventListener(e, this.unlock, true));
        this.applyMute(true);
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

    setMuted(m) {
        this.muted = m;
        try { localStorage.setItem('v2-sound', m ? 'off' : 'on'); } catch { /* private mode */ }
        if (!m && !this.ctx) this.start();
        else this.applyMute();
        this.emit();
    }

    toggle() { this.setMuted(!this.muted); }

    // ---- the score ----------------------------------------------------------------

    schedule() {
        const ctx = this.ctx;
        if (!ctx || ctx.state !== 'running') return;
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

    /** A small FM bell: bright strike, long glassy tail. */
    bell(f, t, vol, dest) {
        const ctx = this.ctx;
        const car = ctx.createOscillator();
        car.frequency.value = f;
        const mod = ctx.createOscillator();
        mod.frequency.value = f * 3.5;
        const depth = ctx.createGain();
        depth.gain.setValueAtTime(f * 1.2, t);
        depth.gain.exponentialRampToValueAtTime(1, t + 1.6);
        mod.connect(depth);
        depth.connect(car.frequency);
        const g = ctx.createGain();
        g.gain.setValueAtTime(0, t);
        g.gain.linearRampToValueAtTime(vol, t + 0.006);
        g.gain.exponentialRampToValueAtTime(0.0001, t + 3.2);
        let out = g;
        if (ctx.createStereoPanner) {
            const p = ctx.createStereoPanner();
            p.pan.value = Math.random() * 1.2 - 0.6;
            g.connect(p);
            out = p;
        }
        car.connect(g);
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

    tone(t, { type = 'sine', from, to, dur, vol, attack = 0.004, dest }) {
        const ctx = this.ctx;
        const o = ctx.createOscillator();
        o.type = type;
        o.frequency.setValueAtTime(from, t);
        if (to) o.frequency.exponentialRampToValueAtTime(to, t + dur);
        const g = ctx.createGain();
        g.gain.setValueAtTime(0.0001, t);
        g.gain.exponentialRampToValueAtTime(vol, t + attack);
        g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
        o.connect(g); g.connect(dest || this.sfx);
        o.start(t); o.stop(t + dur + 0.05);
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

    /** Pointer finds something it can press. */
    tick() {
        if (!this.on) return;
        const now = performance.now();
        if (now - this.lastTick < 45) return;
        this.lastTick = now;
        const f = 2300 + Math.random() * 500;
        this.tone(this.ctx.currentTime, { from: f, to: f * 0.7, dur: 0.06, vol: 0.03, attack: 0.002 });
    }

    click() {
        if (!this.on) return;
        const t = this.ctx.currentTime;
        this.tone(t, { from: 190, to: 52, dur: 0.2, vol: 0.2 });
        this.noiseBurst(t, 0.03, { type: 'highpass', from: 3500, to: 5000, vol: 0.05, peak: 0.1 });
    }

    /** The field carrying a picture from one page to the next. */
    whoosh(dur = 1.5) {
        if (!this.on) return;
        const t = this.ctx.currentTime;
        this.noiseBurst(t, dur, { from: 220, to: 2600, q: 1.3, vol: 0.3, peak: 0.55 });
        this.tone(t, { from: 48, to: 96, dur, vol: 0.12, attack: dur * 0.5 });
        this.activity += 1;
    }

    swish(open) {
        if (!this.on) return;
        const t = this.ctx.currentTime;
        this.noiseBurst(t, 0.5, { from: open ? 700 : 5200, to: open ? 5200 : 700, q: 0.8, vol: 0.11, peak: 0.4 });
    }

    /** A different note for every project. */
    ping(i) {
        if (!this.on) return;
        this.bell(midi(BELLS[i % BELLS.length] + this.transpose), this.ctx.currentTime, 0.08);
        this.flash(this.ctx.currentTime, 0.5);
        this.activity += 0.6;
    }

    chime() {
        if (!this.on) return;
        const t = this.ctx.currentTime;
        this.bell(midi(86), t, 0.07);
        this.bell(midi(90), t + 0.12, 0.06);
    }

    /** The portal charging while the visitor holds. Returns { set(p), release(entered) }. */
    charge() {
        if (!this.on) return { set() {}, release() {} };
        const ctx = this.ctx;
        const t = ctx.currentTime;
        const g = ctx.createGain();
        g.gain.value = 0;
        const lp = ctx.createBiquadFilter();
        lp.type = 'lowpass'; lp.frequency.value = 180; lp.Q.value = 6;
        const oscs = [55, 55.6, 110.3].map((f, i) => {
            const o = ctx.createOscillator();
            o.type = i === 2 ? 'triangle' : 'sawtooth';
            o.frequency.value = f;
            o.connect(lp);
            o.start(t);
            return o;
        });
        lp.connect(g); g.connect(this.sfx);
        const air = ctx.createBufferSource();
        air.buffer = this.noise; air.loop = true;
        const bp = ctx.createBiquadFilter();
        bp.type = 'bandpass'; bp.frequency.value = 500; bp.Q.value = 1.4;
        const ag = ctx.createGain();
        ag.gain.value = 0;
        air.connect(bp); bp.connect(ag); ag.connect(this.sfx);
        air.start(t);
        let done = false;
        return {
            set: p => {
                if (done) return;
                const n = ctx.currentTime;
                oscs.forEach((o, i) => o.frequency.setTargetAtTime([55, 55.6, 110.3][i] * (1 + p * 2.2), n, 0.05));
                lp.frequency.setTargetAtTime(180 + p * 2600, n, 0.05);
                g.gain.setTargetAtTime(0.015 + p * 0.14, n, 0.05);
                bp.frequency.setTargetAtTime(500 + p * 3200, n, 0.05);
                ag.gain.setTargetAtTime(p * 0.1, n, 0.05);
            },
            release: entered => {
                if (done) return;
                done = true;
                const n = ctx.currentTime;
                const fade = entered ? 0.12 : 0.5;
                g.gain.setTargetAtTime(0, n, fade / 3);
                ag.gain.setTargetAtTime(0, n, fade / 3);
                oscs.forEach(o => o.stop(n + fade * 2));
                air.stop(n + fade * 2);
                if (entered) this.boom();
            },
        };
    }

    /** Through the portal: a deep drop, a rush of air, a spray of bells. */
    boom() {
        if (!this.on) return;
        const t = this.ctx.currentTime;
        this.tone(t, { from: 92, to: 26, dur: 2.2, vol: 0.55, attack: 0.01 });
        this.noiseBurst(t, 2, { type: 'lowpass', from: 2400, to: 160, q: 0.5, vol: 0.32, peak: 0.04 });
        [86, 90, 93, 98].forEach((n, i) => this.bell(midi(n), t + 0.08 + i * 0.07, 0.05));
        this.activity += 2;
    }

    /** Says hello back: a rising run of bells. */
    hello() {
        if (!this.on) return;
        const t = this.ctx.currentTime;
        [74, 78, 81, 86, 90].forEach((n, i) => this.bell(midi(n + this.transpose), t + i * 0.09, 0.06));
        this.flash(t, 0.8);
    }

    /** Let go of the gravity well: everything thrown back out. */
    blast(amount) {
        if (!this.on) return;
        const t = this.ctx.currentTime;
        this.tone(t, { from: 120, to: 34, dur: 1.2, vol: 0.18 + amount * 0.25, attack: 0.008 });
        this.noiseBurst(t, 1.1, { type: 'lowpass', from: 3200, to: 200, q: 0.6, vol: 0.12 + amount * 0.18, peak: 0.03 });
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
        if (this.unlock) ['pointerup', 'touchend', 'keydown', 'click'].forEach(e => document.removeEventListener(e, this.unlock, true));
        this.ctx?.close().catch(() => {});
        this.ctx = null;
    }
}

export const sound = new Sound();
