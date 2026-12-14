import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { Routes, Route, Navigate, useLocation, useNavigate } from 'react-router-dom';
import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import { SplitText } from 'gsap/SplitText';
import { Matter, gpuTier } from './engine/Matter';
import { director, decide, resting } from './engine/director';
import { imageShape, orbShape, orbitShape, vortexShape, portalShape, dustShape, textShape, starsShape, loadImage } from './engine/shapes';
import { useLife } from './life';
import { navLink } from './seo';
import { sound } from './audio';
import { getLenis } from '../hooks/useLocomotiveScroll';
import { WORKS, SOCIALS, EMAIL } from './data';
import { V2Ctx, useV2, useJump } from './ctx';
import { Clock } from './pages/shared';
import HomeV2 from './pages/HomeV2';
import CaseV2 from './pages/CaseV2';
import './v2.css';

gsap.registerPlugin(ScrollTrigger, SplitText);

 // Search engines and audit tools can't hold a button: they get the page straight away, same content.
const IS_BOT = typeof navigator !== 'undefined' && /bot|crawl|spider|slurp|lighthouse|headless|prerender/i.test(navigator.userAgent);
const START = IS_BOT ? { stage: 'live', intro: 1 } : { stage: 'portal', intro: 0 };
Object.assign(director, START);

const SERIF = 'https://fonts.googleapis.com/css2?family=Instrument+Serif:ital@0;1&display=swap';

// ---- boot: the engine, every shape, the fonts ---------------------------------

function useBoot(canvasRef, webgl) {
    const [progress, setProgress] = useState(0);
    const [loaded, setLoaded] = useState(false);
    useEffect(() => {
        let dead = false;
        let done = 0;
        const jobs = [];
        const tick = () => { done++; if (!dead) setProgress(done / jobs.length); };
        const fonts = [
            document.fonts.load('italic 400 1em "Instrument Serif"'),
            document.fonts.load('500 1em "Geist"'),
            document.fonts.load('400 1em "Geist Mono"'),
        ];
        let engine = null;
        if (webgl && canvasRef.current) {
            try {
                engine = new Matter(canvasRef.current, gpuTier());
            } catch (e) {
                console.warn('v2: no WebGL field', e);
            }
        }
        if (engine) {
            director.engine = engine;
            if (import.meta.env.DEV) { window.__matter = engine; window.__director = director; window.__sound = sound; }
            const N = engine.N;
            engine.addShape('dust', dustShape(N));
            engine.addShape('portal', portalShape(N));
            engine.onFrame = () => {
                const t = decide();
                engine.target = t;
                const l = getLenis();
                engine.vel = l ? l.velocity / 70 : 0;
                const storm = t.a !== t.b || t.pa !== t.pb ? Math.sin(Math.PI * t.mix) : 0;
                sound.drive(engine.vel, Math.min(1, storm + engine.scatter * 0.6));
                // the field hears the score and feels the wind
                engine.bass = sound.level();
                engine.wind = sound.windLevel;
                // the about room is dark: only the cursor lights it
                engine.light = (t.a === 'orb' ? 1 - t.mix : 0) + (t.b === 'orb' ? t.mix : 0);
            };
            sound.onBell = a => { engine.spark = Math.max(engine.spark, a); };
            jobs.push(
                loadImage('/images/color.jpg').then(img => {
                    engine.addShape('portrait', imageShape(img, N, { key: true, threshold: 0.8, desat: 0.85, lift: 0.1, gain: 1.1, edge: 0.3, relief: 0.35, seed: 21 }));
                }),
                ...WORKS.map(w => loadImage(w.small).then(img => {
                    engine.addShape(w.slug, imageShape(img, N, { relief: 0.12, gain: 1.04, seed: w.slug.length * 13 }));
                    // the sharp screenshot it resolves into, fetched after the field is up
                    setTimeout(() => engine.addPicture(w.slug, w.shot), 2500);
                })),
                new Promise(res => setTimeout(() => {
                    engine.addShape('orb', orbShape(N));
                    engine.addShape('orbit', orbitShape(N));
                    engine.addShape('vortex', vortexShape(N));
                    engine.addShape('stars', starsShape(N));
                    res();
                }, 30)),
                // words made of dust, once the faces they are written in have arrived
                Promise.all(fonts).catch(() => {}).then(() => {
                    engine.addShape('type-work', textShape([{ text: 'Selected', font: '500 {s} Geist, sans-serif' }, { text: 'work', font: 'italic 400 {s} "Instrument Serif", serif' }], N, { seed: 33, gap: 0.86 }));
                    engine.addShape('hello', textShape([{ text: 'hello', font: 'italic 400 {s} "Instrument Serif", serif' }], N, { seed: 37 }));
                }),
            );
        }
        jobs.push(Promise.all(fonts).catch(() => {}));
        jobs.forEach(j => j.then(tick, tick));
        Promise.allSettled(jobs).then(() => {
            if (dead) return;
            engine?.warm();
            setLoaded(true);
        });
        return () => {
            dead = true;
            if (engine) { engine.destroy(); if (director.engine === engine) director.engine = null; }
            sound.onBell = null;
            director.gather = 0;
            Object.assign(director, START);
        };
    }, [canvasRef, webgl]);
    return { progress, loaded };
}

// ---- the portal: the way in ------------------------------------------------------

const HOLD = 1.35; // seconds of holding to open it

function Portal({ progress, loaded, onDone, onGone }) {
    const root = useRef(null);
    const num = useRef(null);
    const ring = useRef(null);
    const flash = useRef(null);
    const shown = useRef({ v: 0 });
    const [ready, setReady] = useState(false);
    const [going, setGoing] = useState(false);
    const hold = useRef({ p: 0, down: false, raf: 0, last: 0, charge: null, done: false });

    // the dust draws together into the ring as things load
    useEffect(() => {
        const s = shown.current;
        const tw = gsap.to(s, {
            v: progress * 100,
            duration: loaded ? 0.8 : 1.4,
            ease: 'power2.out',
            onUpdate: () => {
                if (num.current) num.current.textContent = String(Math.round(s.v)).padStart(3, '0');
                director.gather = Math.max(director.gather, (s.v / 100) * 0.92);
            },
            onComplete: () => {
                if (!loaded) return;
                gsap.to(director, { gather: 1, duration: 1.2, ease: 'power2.out' });
                setReady(true);
            },
        });
        return () => tw.kill();
    }, [progress, loaded]);

    const enter = useCallback(() => {
        const h = hold.current;
        if (h.done) return;
        h.done = true;
        cancelAnimationFrame(h.raf);
        h.charge?.release(true);
        if (!h.charge) sound.boom();
        setGoing(true);
        const engine = director.engine;
        const tl = gsap.timeline({ onComplete: onGone });
        tl.to('.v2-portal-ui', { opacity: 0, duration: 0.5, ease: 'power2.in' }, 0);
        if (engine) {
            // fall through the ring and down the tunnel
            tl.to(engine, { camZ: -4.5, duration: 1.35, ease: 'power3.in' }, 0)
                .to(engine, { spinBoost: 16, flight: 1, turb: 0.35, duration: 1.35, ease: 'power2.in' }, 0);
        }
        tl.to(flash.current, { opacity: 1, duration: 0.4, ease: 'power2.in' }, 0.98)
            .add(() => {
                // out the other side: in a cloud of dust that gathers into a face
                director.stage = 'live';
                director.intro = 0;
                if (engine) { engine.camZ = 3.5; engine.spinBoost = 1; engine.turb = 0; }
            }, 1.38)
            .to(flash.current, { opacity: 0, duration: 1.6, ease: 'power2.out' }, 1.45)
            .to(director, { intro: 1, duration: 3, ease: 'power3.inOut' }, 1.4);
        if (engine) tl.to(engine, { camZ: 12, duration: 3.2, ease: 'expo.out' }, 1.4).to(engine, { flight: 0, duration: 1.6, ease: 'power2.out' }, 1.4);
        // the page arrives while the face is still forming
        tl.call(onDone, null, 1.7);
    }, [onDone, onGone]);

    const press = useCallback(() => {
        const h = hold.current;
        if (!ready || h.done || h.down) return;
        sound.setMuted(false);
        h.down = true;
        if (!h.charge) h.charge = sound.charge();
        // charge while held, drain when let go
        const loop = now => {
            const dt = Math.min(0.05, (now - h.last) / 1000);
            h.last = now;
            h.p = Math.max(0, Math.min(1, h.p + (h.down ? dt / HOLD : -dt / 0.45)));
            const p = h.p;
            if (ring.current) ring.current.style.strokeDashoffset = String(1 - p);
            root.current?.style.setProperty('--hold', p);
            const e = director.engine;
            if (e) {
                e.spinBoost = 1 + p * p * 7;
                e.turb = p * 0.18;
                e.camZ = 12 - p * p * 2.2;
            }
            h.charge?.set(p);
            if (p >= 1) {
                // iOS only lets sound start when a finger lifts: keep the ring full and go on release,
                // so the drop lands with the transition instead of arriving late (or after a second tap)
                h.full = h.full || now;
                if (h.down && sound.locked() && now - h.full < 4000) { h.raf = requestAnimationFrame(loop); return; }
                enter();
                return;
            }
            h.full = 0;
            if (p > 0 || h.down) h.raf = requestAnimationFrame(loop);
            else { h.charge?.release(false); h.charge = null; }
        };
        cancelAnimationFrame(h.raf);
        h.last = performance.now();
        h.raf = requestAnimationFrame(loop);
    }, [ready, enter]);

    const lift = useCallback(() => {
        const h = hold.current;
        if (!h.down) return;
        h.down = false;
        sound.resume();
        if (h.p >= 1 && !h.done) enter();
    }, [enter]);

    useEffect(() => {
        const h = hold.current;
        const key = e => {
            if ((e.key === 'Enter' || e.key === ' ') && !e.repeat && document.activeElement?.classList.contains('v2-portal-btn')) { e.preventDefault(); press(); }
        };
        const keyUp = e => { if (e.key === 'Enter' || e.key === ' ') lift(); };
        window.addEventListener('keydown', key);
        window.addEventListener('keyup', keyUp);
        window.addEventListener('pointerup', lift);
        window.addEventListener('pointercancel', lift);
        window.addEventListener('blur', lift);
        return () => {
            cancelAnimationFrame(h.raf);
            window.removeEventListener('keydown', key);
            window.removeEventListener('keyup', keyUp);
            window.removeEventListener('pointerup', lift);
            window.removeEventListener('pointercancel', lift);
            window.removeEventListener('blur', lift);
        };
    }, [press, lift]);

    return (
        <div className={`v2-portal${ready ? ' is-ready' : ''}${going ? ' is-going' : ''}`} ref={root}>
            <div className="v2-portal-ui">
                <div className="v2-portal-meta" aria-hidden="true">
                    <p>Daniel Utho</p>
                    <p>Portfolio</p>
                    <p>Nigeria</p>
                </div>
                <div className="v2-portal-core">
                    <p className="v2-portal-count" aria-hidden="true"><span ref={num}>000</span></p>
                    <button
                        type="button"
                        className="v2-portal-btn"
                        disabled={!ready}
                        onPointerDown={e => { e.preventDefault(); press(); }}
                        onContextMenu={e => e.preventDefault()}
                        aria-label="Hold to enter, with sound"
                    >
                        <svg viewBox="0 0 100 100" aria-hidden="true">
                            <circle cx="50" cy="50" r="48" pathLength="1" className="v2-portal-track" />
                            <circle cx="50" cy="50" r="48" pathLength="1" className="v2-portal-fill" ref={ring} />
                        </svg>
                        <span>Hold</span>
                    </button>
                </div>
                <div className="v2-portal-foot">
                    <p className="v2-portal-status">
                        <span className="v2-portal-st-a">Opening the portal</span>
                        <span className="v2-portal-st-b">Hold to enter</span>
                    </p>
                </div>
            </div>
            <div className="v2-portal-flash" ref={flash} aria-hidden="true" />
        </div>
    );
}

// ---- sound toggle ----------------------------------------------------------------

function SoundToggle() {
    const [muted, setMuted] = useState(sound.muted);
    useEffect(() => sound.subscribe(setMuted), []);
    return (
        <button type="button" className={`v2-sound${muted ? '' : ' is-on'}`} data-magnetic onClick={() => sound.toggle()} aria-pressed={!muted} aria-label={muted ? 'Turn sound on' : 'Turn sound off'}>
            <span className="v2-sound-bars" aria-hidden="true"><i /><i /><i /><i /></span>
            <span className="v2-sound-word">Sound</span>
        </button>
    );
}

// ---- cursor ------------------------------------------------------------------

function Cursor() {
    const ring = useRef(null);
    const dot = useRef(null);
    const label = useRef(null);
    useEffect(() => {
        if (!window.matchMedia('(hover: hover) and (pointer: fine)').matches) return;
        const html = document.documentElement;
        html.classList.add('v2-cursor-on');
        let x = innerWidth / 2, y = innerHeight / 2, rx = x, ry = y, raf;
        let mag = null, magTo = null, magRect = null;
        let hotEl = null;
        const move = e => {
            x = e.clientX; y = e.clientY;
            const el = e.target instanceof Element ? e.target : null;
            const hot = el?.closest('[data-cursor]');
            const link = el?.closest('a, button, input, textarea, [role="button"]');
            const text = hot?.dataset.cursor || '';
            if (label.current && label.current.textContent !== text) label.current.textContent = text;
            ring.current?.classList.toggle('is-label', !!text);
            ring.current?.classList.toggle('is-link', !text && !!link);
            const target = hot || link;
            if (target !== hotEl) { hotEl = target; if (target && !target.disabled) sound.tick(); }
            const m = el?.closest('[data-magnetic]');
            if (m !== mag) {
                if (mag) gsap.to(mag, { x: 0, y: 0, duration: 0.6, ease: 'elastic.out(1, 0.4)', overwrite: true });
                mag = m;
                magRect = null;
                // followed with two reusable tweens instead of a new tween on every move
                magTo = mag ? { x: gsap.quickTo(mag, 'x', { duration: 0.4, ease: 'power3.out' }), y: gsap.quickTo(mag, 'y', { duration: 0.4, ease: 'power3.out' }) } : null;
            }
            if (mag && !magRect) {
                // measured once on the way in (minus where it has already been pulled), and again after a scroll
                const r = mag.getBoundingClientRect();
                const gx = +gsap.getProperty(mag, 'x') || 0, gy = +gsap.getProperty(mag, 'y') || 0;
                magRect = { cx: r.left - gx + r.width / 2, cy: r.top - gy + r.height / 2 };
            }
            if (mag && magTo) {
                magTo.x((x - magRect.cx) * 0.3);
                magTo.y((y - magRect.cy) * 0.35);
            }
        };
        const down = () => ring.current?.classList.add('is-down');
        const up = () => ring.current?.classList.remove('is-down');
        const leave = () => html.classList.add('v2-cursor-out');
        const enter = () => html.classList.remove('v2-cursor-out');
        let px = NaN, py = NaN;
        const loop = () => {
            raf = requestAnimationFrame(loop);
            // resting: nothing to write
            if (Math.abs(x - rx) < 0.05 && Math.abs(y - ry) < 0.05 && x === px && y === py) return;
            rx += (x - rx) * 0.16; ry += (y - ry) * 0.16;
            if (ring.current) ring.current.style.transform = `translate3d(${rx.toFixed(1)}px, ${ry.toFixed(1)}px, 0)`;
            if (dot.current && (x !== px || y !== py)) dot.current.style.transform = `translate3d(${x}px, ${y}px, 0)`;
            px = x; py = y;
        };
        loop();
        const scrolled = () => { magRect = null; };
        window.addEventListener('pointermove', move, { passive: true });
        window.addEventListener('scroll', scrolled, { passive: true });
        window.addEventListener('pointerdown', down);
        window.addEventListener('pointerup', up);
        document.addEventListener('mouseleave', leave);
        document.addEventListener('mouseenter', enter);
        return () => {
            cancelAnimationFrame(raf);
            html.classList.remove('v2-cursor-on', 'v2-cursor-out');
            window.removeEventListener('pointermove', move);
            window.removeEventListener('scroll', scrolled);
            window.removeEventListener('pointerdown', down);
            window.removeEventListener('pointerup', up);
            document.removeEventListener('mouseleave', leave);
            document.removeEventListener('mouseenter', enter);
        };
    }, []);
    return (
        <>
            <div className="v2-cursor-ring" ref={ring} aria-hidden="true"><span ref={label} /></div>
            <div className="v2-cursor-dot" ref={dot} aria-hidden="true" />
        </>
    );
}

// ---- header + menu -------------------------------------------------------------

function Header({ menu, setMenu }) {
    const { go, onHome } = useV2();
    const jump = useJump();
    return (
        <header className="v2-head">
            <a href="/" className="v2-logo" data-magnetic onClick={e => { e.preventDefault(); if (onHome) getLenis()?.scrollTo(0, { duration: 1.6 }); else go('/', { to: { key: 'portrait', place: 'hero' } }); }}>
                Daniel Utho<sup>®</sup>
            </a>
            <p className="v2-head-mid">Nigeria <span className="v2-sep" /> <Clock /></p>
            <div className="v2-head-end">
                <a className="v2-hire" data-magnetic {...navLink('/#contact', () => { setMenu(false); jump('contact'); })}>Hire me</a>
                <SoundToggle />
                <button className="v2-menu-btn" data-magnetic onClick={() => setMenu(m => !m)} aria-expanded={menu} aria-controls="v2-menu">
                    <span className="v2-menu-word"><span>Menu</span><span>Close</span></span>
                    <span className="v2-burger"><i /><i /></span>
                </button>
            </div>
        </header>
    );
}

function Menu({ open, close }) {
    const { go } = useV2();
    const glide = useJump();
    const jump = id => { close(); glide(id); };
    return (
        <nav id="v2-menu" className={`v2-menu${open ? ' is-open' : ''}`} aria-hidden={!open}>
            <div className="v2-menu-inner">
                <ol className="v2-menu-main">
                    {[['Index', 'top'], ['Work', 'work'], ['About', 'about'], ['Capabilities', 'skills'], ['Contact', 'contact']].map(([l, id], i) => (
                        <li key={id} style={{ '--i': i }}>
                            <button onClick={() => jump(id)} tabIndex={open ? 0 : -1}><span className="v2-menu-l">{l}</span></button>
                        </li>
                    ))}
                </ol>
                <div className="v2-menu-side">
                    <p className="v2-label">Selected work</p>
                    <ul className="v2-menu-works">
                        {WORKS.map(w => (
                            <li key={w.slug}>
                                <a tabIndex={open ? 0 : -1} {...navLink(`/work/${w.slug}`, () => { close(); go(`/work/${w.slug}`, { to: { key: w.slug, place: 'center' } }); })}>
                                    {w.title}<span>{w.year}</span>
                                </a>
                            </li>
                        ))}
                    </ul>
                    <p className="v2-label">Elsewhere</p>
                    <ul className="v2-menu-social">
                        {SOCIALS.map(s => <li key={s.label}><a href={s.href} target="_blank" rel="noopener noreferrer" tabIndex={open ? 0 : -1}>{s.label}</a></li>)}
                        <li><a href={`mailto:${EMAIL}`} tabIndex={open ? 0 : -1}>Email</a></li>
                    </ul>
                </div>
            </div>
        </nav>
    );
}

// ---- the shell -----------------------------------------------------------------

export default function V2({ webgl = true }) {
    const canvasRef = useRef(null);
    const navigate = useNavigate();
    const location = useLocation();
    const { progress, loaded } = useBoot(canvasRef, webgl);
    const [entered, setEntered] = useState(IS_BOT);
    const [portal, setPortal] = useState(!IS_BOT);
    const [menu, setMenu] = useState(false);
    const busy = useRef(false);
    const onHome = location.pathname === '/';
    useLife({ entered, menu, pathname: location.pathname });

    // before the first paint: every size and spacing on the page hangs off this class,
    // and without it the splash text piles up in the top-left corner for a moment
    useLayoutEffect(() => {
        document.body.classList.add('v2-body');
        if (!document.querySelector(`link[href="${SERIF}"]`)) {
            const l = document.createElement('link');
            l.rel = 'stylesheet';
            l.href = SERIF;
            document.head.appendChild(l);
        }
        const meta = document.querySelector('meta[name="theme-color"]');
        meta?.setAttribute('content', '#000000');
        return () => document.body.classList.remove('v2-body');
    }, []);

    // keep ScrollTrigger in step with Lenis
    useEffect(() => {
        let raf, lenis;
        const hook = () => {
            lenis = getLenis();
            if (!lenis) { raf = requestAnimationFrame(hook); return; }
            lenis.on('scroll', ScrollTrigger.update);
            if (import.meta.env.DEV) window.__lenis = lenis;
        };
        hook();
        return () => { cancelAnimationFrame(raf); lenis?.off('scroll', ScrollTrigger.update); };
    }, []);

    // every press makes a small sound; the score stops when v2 is left
    useEffect(() => {
        const down = e => {
            const el = e.target instanceof Element ? e.target.closest('a, button, [role="button"]') : null;
            if (el && !el.disabled && !el.closest('.v2-portal')) sound.click();
        };
        window.addEventListener('pointerdown', down);
        // build the audio graph while the splash loads (suspended until the first press), unless they chose silence
        const idle = window.requestIdleCallback || (f => setTimeout(f, 200));
        const cancelIdle = window.cancelIdleCallback || clearTimeout;
        const warm = idle(() => { if (!sound.muted) sound.prepare(); }, { timeout: 1200 });
        return () => { cancelIdle(warm); window.removeEventListener('pointerdown', down); sound.stop(); };
    }, []);

    // hold the page still while the portal is up
    useEffect(() => {
        const l = getLenis();
        if (!entered) { l?.stop(); document.documentElement.classList.add('v2-locked'); }
        else { l?.start(); document.documentElement.classList.remove('v2-locked'); }
    }, [entered]);

    const menuSeen = useRef(false);
    useEffect(() => {
        if (menuSeen.current) sound.swish(menu);
        menuSeen.current = true;
        document.documentElement.classList.toggle('v2-menu-open', menu);
        const l = getLenis();
        if (menu) l?.stop(); else if (entered) l?.start();
    }, [menu, entered]);

    const onDone = useCallback(() => { setEntered(true); ScrollTrigger.refresh(); }, []);
    const onGone = useCallback(() => setPortal(false), []);

    /** Leave this page through the matter: the field carries the picture across, the page swaps underneath. */
    const go = useCallback((to, { to: shape, hash } = {}) => {
        if (busy.current) return;
        busy.current = true;
        const main = document.querySelector('.v2-main');
        main?.classList.add('is-leaving');
        const from = resting();
        const engine = director.engine;
        const ov = { a: from.key, pa: from.place, b: shape?.key ?? from.key, pb: shape?.place ?? from.place, mix: 0 };
        if (engine) {
            director.override = ov;
            engine.burst(0.45);
        }
        sound.whoosh(1.5);
        if (engine) gsap.to(engine, { warp: 1, duration: 0.75, ease: 'sine.inOut', yoyo: true, repeat: 1 });
        gsap.to(ov, {
            mix: 1, duration: 1.5, ease: 'power3.inOut',
            onComplete: () => {
                director.override = null;
                busy.current = false;
                if (hash) {
                    const el = /^[#.[]/.test(hash) ? document.querySelector(hash) : document.getElementById(hash);
                    if (el) getLenis()?.scrollTo(el, { duration: 2.4, easing: t => 1 - Math.pow(1 - t, 4) });
                }
            },
        });
        gsap.delayedCall(0.6, () => {
            navigate(to);
            const l = getLenis();
            l?.scrollTo(0, { immediate: true, force: true });
            window.scrollTo(0, 0);
            requestAnimationFrame(() => {
                main?.classList.remove('is-leaving');
                ScrollTrigger.refresh();
            });
        });
    }, [navigate]);

    const ctx = useMemo(() => ({ entered, go, onHome, webgl }), [entered, go, onHome, webgl]);

    return (
        <V2Ctx.Provider value={ctx}>
            <div className={`v2${webgl ? '' : ' v2-nogl'}${entered ? '' : ' is-portal'}`}>
                <canvas ref={canvasRef} className="v2-canvas" aria-hidden="true" />
                <Header menu={menu} setMenu={setMenu} />
                <Menu open={menu} close={() => setMenu(false)} />
                <main className="v2-main" id="top">
                    <Routes>
                        <Route index element={<HomeV2 />} />
                        <Route path="work/:slug" element={<CaseV2 />} />
                        <Route path="*" element={<Navigate replace to="/" />} />
                    </Routes>
                </main>
                <p className="v2-idle-note" aria-hidden="true">Still here? Move to wake the dust</p>
                {portal && <Portal progress={progress} loaded={loaded} onDone={onDone} onGone={onGone} />}
                <Cursor />
            </div>
        </V2Ctx.Provider>
    );
}
