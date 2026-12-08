// Everything that keeps the place alive around the page: it drifts off to sleep when nobody is
// there, it follows Lagos day and night, the type sits at its own depth, the pointer can hold a
// gravity well, each project has its own key, and it answers when someone types hello.

import { useEffect } from 'react';
import gsap from 'gsap';
import { director, resting } from './engine/director';
import { sound } from './audio';
import { lagosDaylight } from './ctx';
import { WORKS } from './data';

const IDLE_AFTER = 20000;
// a key per project, in semitones from home's D
const KEYS = [-2, 3, 5, -5, 2, 7];

/** Sleep after a while with nobody there; any touch, key or scroll wakes it. */
function useIdle(entered, menu) {
    useEffect(() => {
        if (!entered) return;
        let last = performance.now();
        let asleep = false;
        let tw;
        const sleep = () => {
            if (asleep || menu || director.override || director.special) return;
            asleep = true;
            director.idleFrom = resting();
            tw?.kill();
            tw = gsap.to(director, { idle: 1, duration: 5, ease: 'power2.inOut' });
            document.documentElement.classList.add('v2-idle');
            sound.setIdle(true);
        };
        const wake = () => {
            last = performance.now();
            if (!asleep) return;
            asleep = false;
            tw?.kill();
            tw = gsap.to(director, { idle: 0, duration: 1.8, ease: 'power3.out', onComplete: () => { director.idleFrom = null; } });
            document.documentElement.classList.remove('v2-idle');
            sound.setIdle(false);
        };
        const id = setInterval(() => { if (!document.hidden && performance.now() - last > IDLE_AFTER) sleep(); }, 1000);
        const evs = ['pointermove', 'pointerdown', 'keydown', 'wheel', 'touchstart', 'scroll'];
        evs.forEach(e => window.addEventListener(e, wake, { passive: true }));
        return () => {
            clearInterval(id);
            evs.forEach(e => window.removeEventListener(e, wake));
            tw?.kill();
            director.idle = 0;
            director.idleFrom = null;
            document.documentElement.classList.remove('v2-idle');
            sound.setIdle(false);
        };
    }, [entered, menu]);
}

/** Hold the mouse or a finger down on empty space: a gravity well. Let go: it throws everything back out. */
function useWell(entered) {
    useEffect(() => {
        if (!entered) return;
        const html = document.documentElement;
        let timer = 0, start = null, on = false, t0 = 0, charge = null, raf = 0;
        const blocked = el => el.closest('a, button, input, textarea, select, label, [data-cursor], .v2-menu, .v2-portal, .v2-head');
        const grow = () => {
            const held = (performance.now() - t0) / 1000;
            charge?.set(Math.min(1, held / 2.5) * 0.55);
            raf = requestAnimationFrame(grow);
        };
        const begin = (x, y, wait) => {
            clearTimeout(timer);
            start = [x, y];
            timer = setTimeout(() => {
                if (!director.engine) return;
                on = true;
                t0 = performance.now();
                window.getSelection()?.removeAllRanges();
                html.classList.add('v2-well');
                director.engine.well = 1;
                charge = sound.charge();
                grow();
            }, wait);
        };
        const down = e => {
            if (e.pointerType !== 'mouse' || e.button !== 0 || !(e.target instanceof Element) || blocked(e.target)) return;
            begin(e.clientX, e.clientY, 220);
        };
        const move = e => {
            if (!start || on || e.pointerType === 'touch') return;
            if (Math.hypot(e.clientX - start[0], e.clientY - start[1]) > 8) { clearTimeout(timer); start = null; }
        };
        const up = () => {
            clearTimeout(timer);
            start = null;
            if (!on) return;
            on = false;
            cancelAnimationFrame(raf);
            const amount = Math.min(1, (performance.now() - t0) / 2000);
            const e = director.engine;
            if (e) { e.well = 0; e.blast = 0.5 + amount * 1.5; e.burst(0.12 * amount); }
            charge?.release(false);
            charge = null;
            sound.blast(amount);
            html.classList.remove('v2-well');
        };
        // a finger that moves early is scrolling; one that stays put opens the well, and from
        // then on the page holds still so the finger can drag it around
        const touchStart = e => {
            if (e.touches.length !== 1) { up(); return; }
            if (!(e.target instanceof Element) || blocked(e.target)) return;
            begin(e.touches[0].clientX, e.touches[0].clientY, 320);
        };
        const touchMove = e => {
            if (on) { if (e.cancelable) e.preventDefault(); return; }
            if (e.touches[0]) move(e.touches[0]);
        };
        // a long press must not pop up the system menu over the well
        const menu = e => { if (e.target instanceof Element && !blocked(e.target) && (start || on)) e.preventDefault(); };
        window.addEventListener('touchstart', touchStart, { passive: true });
        window.addEventListener('touchmove', touchMove, { passive: false });
        window.addEventListener('touchend', up);
        window.addEventListener('touchcancel', up);
        window.addEventListener('contextmenu', menu);
        window.addEventListener('pointerdown', down);
        window.addEventListener('pointermove', move, { passive: true });
        const pointerUp = e => { if (e.pointerType !== 'touch') up(); };
        window.addEventListener('pointerup', pointerUp);
        window.addEventListener('blur', up);
        return () => {
            up();
            window.removeEventListener('touchstart', touchStart);
            window.removeEventListener('touchmove', touchMove);
            window.removeEventListener('touchend', up);
            window.removeEventListener('touchcancel', up);
            window.removeEventListener('contextmenu', menu);
            window.removeEventListener('pointerdown', down);
            window.removeEventListener('pointermove', move);
            window.removeEventListener('pointerup', pointerUp);
            window.removeEventListener('blur', up);
        };
    }, [entered]);
}

/** Type "hello" anywhere: the dust writes it back, and waves. */
function useHello(entered) {
    useEffect(() => {
        if (!entered) return;
        let buf = '';
        let tl;
        const key = e => {
            const t = e.target;
            if (e.metaKey || e.ctrlKey || e.altKey || e.key.length !== 1) return;
            if (t instanceof Element && t.closest('input, textarea, [contenteditable]')) return;
            buf = (buf + e.key.toLowerCase()).slice(-5);
            if (buf !== 'hello' || director.special || !director.engine?.has('hello')) return;
            buf = '';
            const sp = { key: 'hello', place: 'type', mix: 0 };
            director.special = sp;
            const engine = director.engine;
            sound.hello();
            tl = gsap.timeline({ onComplete: () => { director.special = null; } })
                .to(sp, { mix: 1, duration: 1.6, ease: 'power3.inOut' })
                .to(engine, { wave: 1, duration: 0.8, ease: 'power2.out' }, 1.1)
                .to(engine, { wave: 0, duration: 1, ease: 'power2.in' }, 4.2)
                .to(sp, { mix: 0, duration: 1.6, ease: 'power3.inOut' }, 4.6);
        };
        window.addEventListener('keydown', key);
        return () => {
            window.removeEventListener('keydown', key);
            tl?.kill();
            director.special = null;
            if (director.engine) director.engine.wave = 0;
        };
    }, [entered]);
}

/** The type floats at its own depth: it slides against the pointer as the camera leans. */
function useDepth(entered) {
    useEffect(() => {
        if (!entered || !window.matchMedia('(hover: hover) and (pointer: fine)').matches) return;
        let raf, els = [], n = 0, lx = NaN, ly = NaN;
        const loop = () => {
            raf = requestAnimationFrame(loop);
            const e = director.engine;
            if (!e) return;
            const fresh = n++ % 45 === 0;
            if (fresh) els = Array.from(document.querySelectorAll('[data-depth]'));
            const x = e.pointerSmooth.x * e.hover, y = e.pointerSmooth.y * e.hover;
            // a write only when the lean has moved a visible amount: a resting pointer costs nothing
            if (!fresh && Math.abs(x - lx) < 0.004 && Math.abs(y - ly) < 0.004) return;
            lx = x; ly = y;
            for (const el of els) {
                const d = +el.dataset.depth || 6;
                el.style.translate = `${(-x * d).toFixed(1)}px ${(y * d).toFixed(1)}px`;
            }
        };
        loop();
        return () => {
            cancelAnimationFrame(raf);
            document.querySelectorAll('[data-depth]').forEach(el => { el.style.translate = ''; });
        };
    }, [entered]);
}

/**
 * On a phone, tilting it is the pointer: the camera leans and the project worlds turn like a
 * hologram. The rest angle follows however the phone is held, so only the movement counts.
 * iOS asks first, and only from a tap: the first one is usually the portal.
 */
function useTilt() {
    useEffect(() => {
        if (typeof DeviceOrientationEvent === 'undefined' || !window.matchMedia('(hover: none) and (pointer: coarse)').matches) return;
        let base = null;
        const clamp = v => Math.max(-1, Math.min(1, v));
        const read = e => {
            const eng = director.engine;
            if (!eng || eng.touching || e.beta == null || e.gamma == null) return;
            const ang = screen.orientation?.angle ?? 0;
            let gx = e.gamma, gy = e.beta;
            if (ang === 90) { gx = e.beta; gy = -e.gamma; } else if (ang === 270 || ang === -90) { gx = -e.beta; gy = e.gamma; }
            if (!base) base = { x: gx, y: gy };
            base.x += (gx - base.x) * 0.008;
            base.y += (gy - base.y) * 0.008;
            eng.pointer.set(clamp((gx - base.x) / 16), clamp(-(gy - base.y) / 16));
        };
        const listen = () => window.addEventListener('deviceorientation', read);
        const ask = DeviceOrientationEvent.requestPermission;
        if (typeof ask !== 'function') { listen(); return () => window.removeEventListener('deviceorientation', read); }
        const once = () => {
            window.removeEventListener('touchend', once);
            ask.call(DeviceOrientationEvent).then(s => { if (s === 'granted') listen(); }).catch(() => {});
        };
        window.addEventListener('touchend', once);
        return () => {
            window.removeEventListener('touchend', once);
            window.removeEventListener('deviceorientation', read);
        };
    }, []);
}

export function useLife({ entered, menu, pathname }) {
    useIdle(entered, menu);
    useWell(entered);
    useHello(entered);
    useDepth(entered);
    useTilt();

    // Lagos day and night
    useEffect(() => {
        const set = () => { if (director.engine) director.engine.day = lagosDaylight(); };
        set();
        const id = setInterval(set, 60000);
        return () => clearInterval(id);
    }, []);

    // each project plays in its own key
    useEffect(() => {
        const m = pathname.match(/^\/work\/([^/]+)/);
        const i = m ? WORKS.findIndex(w => w.slug === m[1]) : -1;
        sound.setScene(i >= 0 ? KEYS[i % KEYS.length] : 0);
    }, [pathname]);
}
