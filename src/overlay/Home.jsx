import { useEffect, useLayoutEffect, useRef, useState, lazy, Suspense } from 'react';
import { useNavigate } from 'react-router-dom';
import { useProgress } from '@react-three/drei';
import { CHAPTERS, journeyState, lagosNow } from '../experience/journey';
import { ORDER_SLUGS, SKILLS, STATS, SOCIALS, EMAIL } from './content';
import PROJECTS from '../data/projects';
import { getLenis } from '../hooks/useLocomotiveScroll';
import { sound, setSound, soundWasOn } from '../experience/sound';

// wait for the type, so every word the scene paints onto a texture is set in it
const Experience = lazy(() => (document.fonts?.ready ?? Promise.resolve()).then(() => import('../experience/Experience')));
const bySlug = Object.fromEntries(PROJECTS.map(p => [p.slug, p]));
const weightOf = id => CHAPTERS.find(c => c.id === id).weight;

// what each set lets you touch: one quiet line, in the set's own words
const HINTS = {
    home: 'Click a poster to walk to it',
    about: 'Tap the danfo',
    'black-lotus': 'Touch the lotus',
    'ee-wellness': 'Tap the flowers on the pool',
    'tomsu-foundation': 'Hover a pin, click Lagos',
    tracklearn: 'Throw the paper plane',
    platz: 'Lift a deed',
    precog: 'Aim the lighthouse with your cursor',
    skills: 'Pull the lamp chain',
    contact: 'Pick up the phone',
};

function scrollToId(id, duration = 2.4) {
    const el = document.getElementById(id);
    if (!el) return;
    const lenis = getLenis();
    if (lenis) lenis.scrollTo(el, { duration });
    else el.scrollIntoView({ behavior: 'smooth' });
}

/** Staggered entrance for the parts of a panel, once, as it enters. */
function useReveal() {
    const ref = useRef(null);
    useEffect(() => {
        const el = ref.current;
        if (!el) return;
        const io = new IntersectionObserver(([e]) => {
            if (e.isIntersecting) { el.classList.add('is-in'); io.disconnect(); }
        }, { threshold: 0.25 });
        io.observe(el);
        return () => io.disconnect();
    }, []);
    return ref;
}

function Chapter({ id, children, className = '', labelledBy }) {
    return (
        <section id={id} className={`chapter ${className}`} style={{ height: `${weightOf(id) * 100}svh` }} aria-labelledby={labelledBy}>
            <div className="chapter-stage">{children}</div>
        </section>
    );
}

function Panel({ children, className = '' }) {
    const ref = useReveal();
    return <div ref={ref} className={`panel ${className}`}>{children}</div>;
}

function Socials({ className = '' }) {
    return (
        <ul className={`socials ${className}`}>
            {SOCIALS.map(s => (
                <li key={s.href}><a href={s.href} target="_blank" rel="noopener noreferrer">{s.label}</a></li>
            ))}
        </ul>
    );
}

// ---- loader: the real loading progress -------------------------------------

function Loader({ onDone }) {
    const { progress, active } = useProgress();
    const [shown, setShown] = useState(0);
    const [gone, setGone] = useState(false);
    const started = useRef(0);
    // the shaders compile behind the count, so the walk never stalls on a set's first appearance
    const [warm, setWarm] = useState(false);
    useEffect(() => {
        if (warm) return;
        const t = setInterval(() => { if (journeyState.warmed) setWarm(true); }, 100);
        return () => clearInterval(t);
    }, [warm]);
    useEffect(() => {
        if (!started.current) started.current = performance.now();
        let raf;
        const tick = () => {
            setShown(v => {
                const target = Math.max(progress, Math.min(90, (performance.now() - started.current) / 40));
                return v + (target - v) * 0.12;
            });
            raf = requestAnimationFrame(tick);
        };
        raf = requestAnimationFrame(tick);
        return () => cancelAnimationFrame(raf);
    }, [progress]);
    useEffect(() => {
        if (!active && progress >= 100 && warm && !gone) {
            const t = setTimeout(() => { setGone(true); onDone(); }, 700);
            return () => clearTimeout(t);
        }
    }, [active, progress, warm, gone, onDone]);
    // never hold the page longer than 12s
    useEffect(() => {
        const t = setTimeout(() => { setGone(true); onDone(); }, 12000);
        return () => clearTimeout(t);
    }, [onDone]);
    const n = Math.min(100, Math.round(gone ? 100 : shown));
    return (
        <div className={`loader ${gone ? 'is-gone' : ''}`} role="status" aria-live="polite">
            <div className="loader-row">
                <span>Daniel Utho</span>
                <span className="loader-count">{String(n).padStart(3, '0')}</span>
            </div>
            <div className="loader-line"><i style={{ transform: `scaleX(${n / 100})` }} /></div>
        </div>
    );
}

// ---- sound: ambience, off until asked for ----------------------------------

function SoundToggle() {
    const [on, setOn] = useState(sound.enabled);
    useEffect(() => sound.subscribe(setOn), []);
    useEffect(() => {
        // remember the choice for the visit; browsers need a gesture to start audio
        if (!soundWasOn()) return;
        const resume = () => { setSound(true); window.removeEventListener('pointerdown', resume); window.removeEventListener('keydown', resume); };
        window.addEventListener('pointerdown', resume);
        window.addEventListener('keydown', resume);
        return () => { window.removeEventListener('pointerdown', resume); window.removeEventListener('keydown', resume); };
    }, []);
    useEffect(() => {
        const onKey = e => {
            if (e.key !== 'm' && e.key !== 'M') return;
            if (e.target instanceof Element && e.target.closest('input, textarea')) return;
            setSound(!sound.enabled);
        };
        window.addEventListener('keydown', onKey);
        return () => window.removeEventListener('keydown', onKey);
    }, []);
    return (
        <button className="sound-toggle" aria-pressed={on} onClick={() => setSound(!on)}>
            <span className={`sound-bars ${on ? 'is-on' : ''}`} aria-hidden="true"><i /><i /><i /></span>
            {on ? 'Sound on' : 'Sound off'}
        </button>
    );
}

/** True once nobody has scrolled for a few seconds at the top of the page. */
function useIdlePrompt(delay = 4000) {
    const [idle, setIdle] = useState(false);
    useEffect(() => {
        let t;
        const arm = () => {
            setIdle(false);
            clearTimeout(t);
            if (window.scrollY < window.innerHeight * 0.3) t = setTimeout(() => setIdle(true), delay);
        };
        arm();
        window.addEventListener('scroll', arm, { passive: true });
        return () => { clearTimeout(t); window.removeEventListener('scroll', arm); };
    }, [delay]);
    return idle;
}

// ---- the live Lagos line ----------------------------------------------------

function LagosNow() {
    const [now, setNow] = useState(lagosNow());
    useEffect(() => {
        const t = setInterval(() => { const n = lagosNow(); journeyState.lagos = n; setNow(n); }, 30000);
        return () => clearInterval(t);
    }, []);
    return (
        <p className="live-line">
            It&rsquo;s <time>{now.label}</time> in Lagos. {now.atDesk ? 'I’m at my desk and usually reply the same day.' : 'I’m offline, and I’ll reply in the morning.'}
        </p>
    );
}

// ---- contact form (opens the visitor's mail app) -----------------------------

function ContactForm() {
    const [data, setData] = useState({ name: '', email: '', message: '' });
    const [sent, setSent] = useState(false);
    const submit = e => {
        e.preventDefault();
        const subject = `Project inquiry from ${data.name}`;
        const body = `Name: ${data.name}\nEmail: ${data.email}\n\n${data.message}`;
        window.location.href = `mailto:${EMAIL}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;
        setSent(true);
        setTimeout(() => setSent(false), 2500);
    };
    const on = e => setData(d => ({ ...d, [e.target.name]: e.target.value }));
    return (
        <form className="form" onSubmit={submit}>
            <label>Your name<input name="name" required value={data.name} onChange={on} autoComplete="name" /></label>
            <label>Your email<input name="email" type="email" required value={data.email} onChange={on} autoComplete="email" /></label>
            <label>What are we building?<textarea name="message" required rows={3} value={data.message} onChange={on} /></label>
            <button type="submit" className="btn">{sent ? 'Opening your mail app' : 'Send inquiry'}</button>
        </form>
    );
}

// ---- the page ----------------------------------------------------------------

export default function Home({ webgl }) {
    const navigate = useNavigate();
    const journeyRef = useRef(null);
    const [ready, setReady] = useState(!webgl);
    const [menu, setMenu] = useState(false);
    const idle = useIdlePrompt();
    const canHover = typeof window !== 'undefined' && window.matchMedia('(hover: hover)').matches;

    // scroll → journey progress
    useEffect(() => {
        const update = () => {
            const el = journeyRef.current;
            if (!el) return;
            const max = el.offsetHeight - window.innerHeight;
            journeyState.target = Math.min(1, Math.max(0, window.scrollY / Math.max(1, max)));
            journeyState.lastScroll = performance.now();
        };
        update();
        journeyState.lastScroll = 0;
        window.addEventListener('scroll', update, { passive: true });
        window.addEventListener('resize', update);
        return () => { window.removeEventListener('scroll', update); window.removeEventListener('resize', update); };
    }, []);

    // restore the scroll position after closing a project page
    useLayoutEffect(() => {
        const saved = sessionStorage.getItem('homeScrollY');
        if (saved === null) return;
        sessionStorage.removeItem('homeScrollY');
        const y = parseInt(saved, 10);
        window.scrollTo(0, y);
        journeyState.target = journeyState.progress = y / Math.max(1, journeyRef.current.offsetHeight - window.innerHeight);
        requestAnimationFrame(() => getLenis()?.scrollTo(y, { immediate: true, force: true }));
    }, []);

    useEffect(() => {
        const lenis = getLenis();
        if (!lenis) return;
        if (ready) lenis.start(); else lenis.stop();
    }, [ready]);


    const openCase = slug => {
        sessionStorage.setItem('homeScrollY', String(Math.round(window.scrollY)));
        navigate(`/projects/${slug}`);
    };
    const openCaseRef = useRef(openCase);
    useEffect(() => { openCaseRef.current = openCase; });
    const go = id => { setMenu(false); scrollToId(id); };

    // the scene asks for these: a screen opens its case study, a poster walks you to its project
    useEffect(() => {
        const onOpen = e => openCaseRef.current(e.detail);
        const onGoto = e => scrollToId(e.detail, 3);
        const onMail = () => { window.location.href = `mailto:${EMAIL}`; };
        window.addEventListener('journey:open', onOpen);
        window.addEventListener('journey:goto', onGoto);
        window.addEventListener('journey:mail', onMail);
        return () => {
            window.removeEventListener('journey:open', onOpen);
            window.removeEventListener('journey:goto', onGoto);
            window.removeEventListener('journey:mail', onMail);
        };
    }, []);

    return (
        <>
            {webgl && (
                <div className="canvas-wrap">
                    <Suspense fallback={null}><Experience /></Suspense>
                </div>
            )}
            {webgl && <div className="scrim" aria-hidden="true" />}
            {webgl && <Loader onDone={() => setReady(true)} />}

            <header className="bar">
                <nav aria-label="Main">
                    <button className="bar-menu" aria-expanded={menu} onClick={() => setMenu(m => !m)}>{menu ? 'Close' : 'Menu'}</button>
                    <ul className={`bar-links ${menu ? 'is-open' : ''}`}>
                        <li><a href="#about" onClick={e => { e.preventDefault(); go('about'); }}>About</a></li>
                        <li><a href="#works" onClick={e => { e.preventDefault(); go('works'); }}>Works</a></li>
                        <li><a href="#contact" onClick={e => { e.preventDefault(); go('contact'); }}>Contact</a></li>
                        <li><SoundToggle /></li>
                        <li><a className="btn btn-small" href={`mailto:${EMAIL}`}>Hire me</a></li>
                    </ul>
                </nav>
            </header>

            <main ref={journeyRef} className="journey">
                <Chapter id="home" className="hero" labelledBy="hero-title">
                    <h1 id="hero-title" className="hero-name">
                        <span className="hero-line" aria-hidden="true">
                            Daniel Utho
                            <span className="hero-tag">25RMD · Lagos</span>
                        </span>
                        <span className="sr-only">Daniel Utho, software developer</span>
                    </h1>
                    <Panel className="panel-hero">
                        <p className="lead">Software developer. I build websites, mobile apps and WebGL worlds that feel alive.</p>
                        <div className="actions">
                            <button className="btn" onClick={() => scrollToId('about', 3)}>Walk with me</button>
                            <a className="text-link" href="#works" onClick={e => { e.preventDefault(); go('works'); }}>Skip to the work</a>
                        </div>
                        <Socials />
                        <p className="hint">{HINTS.home}</p>
                    </Panel>
                    <p className={`scroll-hint ${idle && ready ? 'is-shown' : ''}`} aria-hidden="true">
                        <span className="steps"><i /><i /></span>
                        Scroll to walk with me
                    </p>
                </Chapter>

                <Chapter id="about" labelledBy="about-title">
                    <Panel>
                        <h2 id="about-title">What I do</h2>
                        <p className="hint">{HINTS.about}</p>
                        <p className="lead">I specialize in building immersive digital experiences that bridge the gap between design and technology. With a deep focus on WebGL, interaction design, and performance, I create websites and mobile apps that feel alive.</p>
                        <p>My approach combines technical precision with artistic sensibility. Whether it&rsquo;s a high-performance marketing site or a complex mobile application, I ensure every interaction is meaningful and every pixel is polished.</p>
                    </Panel>
                </Chapter>

                <div id="works">
                    {ORDER_SLUGS.map(slug => {
                        const p = bySlug[slug];
                        return (
                            <Chapter key={slug} id={slug} labelledBy={`${slug}-title`} className="project">
                                <Panel>
                                    <h2 id={`${slug}-title`}>{p.title}</h2>
                                    <p className="meta">{p.role}, {p.year} <span className="dot">·</span> {p.tags.join(' · ')}</p>
                                    <p>{p.description}</p>
                                    <p className="hint">{slug === 'precog' && !canHover ? 'Watch the lighthouse break the storm' : HINTS[slug]}</p>
                                    <div className="actions">
                                        <a className="btn" href={p.link} target="_blank" rel="noopener noreferrer">Visit site</a>
                                        <button className="text-link" onClick={() => openCase(slug)}>Open case</button>
                                    </div>
                                </Panel>
                            </Chapter>
                        );
                    })}
                </div>

                <Chapter id="skills" labelledBy="skills-title">
                    <Panel className="panel-wide">
                        <h2 id="skills-title">What I work with</h2>
                        <p className="hint">{HINTS.skills}</p>
                        <div className="skills">
                            {SKILLS.map(g => (
                                <div key={g.category}>
                                    <h3>{g.category}</h3>
                                    <ul>{g.items.map(i => <li key={i}>{i}</li>)}</ul>
                                </div>
                            ))}
                        </div>
                        <dl className="stats">
                            {STATS.map(s => (
                                <div key={s.label}><dt>{s.label}</dt><dd>{s.value}</dd></div>
                            ))}
                        </dl>
                    </Panel>
                </Chapter>

                <Chapter id="contact" labelledBy="contact-title">
                    <Panel className="panel-card">
                        <h2 id="contact-title">Let&rsquo;s build something</h2>
                        <p className="hint">{HINTS.contact}</p>
                        <p>Have a project in mind? I&rsquo;m currently available for freelance work and collaborations.</p>
                        <LagosNow />
                        <a className="email" href={`mailto:${EMAIL}`}>{EMAIL}</a>
                        <ContactForm />
                    </Panel>
                </Chapter>

                <Chapter id="end" className="end" labelledBy="end-title">
                    <footer className="footer">
                        <div className="footer-top">
                            <div>
                                <h2 id="end-title">Got a project?</h2>
                                <a className="btn" href={`mailto:${EMAIL}`}>Email me</a>
                            </div>
                            <Socials className="socials-stack" />
                        </div>
                        <div className="footer-legal">
                            <p>&copy; {new Date().getFullYear()} Daniel Utho</p>
                            <button className="text-link" onClick={() => { const l = getLenis(); if (l) l.scrollTo(0, { duration: 6 }); else window.scrollTo({ top: 0, behavior: 'smooth' }); }}>Walk back to the start</button>
                        </div>
                        <p className="wordmark" aria-hidden="true">25RMD</p>
                    </footer>
                </Chapter>
            </main>
        </>
    );
}
