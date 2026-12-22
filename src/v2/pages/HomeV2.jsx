import { useEffect, useRef, useState } from 'react';
import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import { SplitText } from 'gsap/SplitText';
import { useV2, useJump, calm } from '../ctx';
import { WORKS, SKILLS, STATS, SOCIALS, EMAIL, CV } from '../data';
import { director } from '../engine/director';
import { getLenis } from '../../hooks/useLocomotiveScroll';
import { MailLink, ContactForm, Footer, Clock } from './shared';
import { useReveals } from '../reveals';
import { navLink } from '../seo';
import { sound } from '../audio';

const N = WORKS.length;

export default function HomeV2() {
    const { entered, go } = useV2();
    const jump = useJump();
    const root = useRef(null);
    const [active, setActive] = useState(0);
    const activeRef = useRef(0);

    useReveals(root, entered);

    // hero: the name rises out of the floor, then parts as you leave
    useEffect(() => {
        if (!entered) return;
        const ctx = gsap.context(() => {
            if (!calm()) {
                const name = SplitText.create('.v2-hero-name .ln', { type: 'chars', mask: 'chars', charsClass: 'v2-ch' });
                gsap.from(name.chars, { yPercent: 115, duration: 1.6, ease: 'expo.out', stagger: 0.045, delay: 0.55 });
                gsap.from('.v2-hero [data-in]', { y: 24, opacity: 0, duration: 1.2, ease: 'power3.out', stagger: 0.08, delay: 1.1 });
                gsap.to('.v2-hero-name .l1', { xPercent: -14, ease: 'none', scrollTrigger: { trigger: '.v2-hero', start: 'top top', end: 'bottom top', scrub: true } });
                gsap.to('.v2-hero-name .l2', { xPercent: 14, ease: 'none', scrollTrigger: { trigger: '.v2-hero', start: 'top top', end: 'bottom top', scrub: true } });
            }
            gsap.to('.v2-hero-inner', { opacity: 0, ease: 'none', scrollTrigger: { trigger: '.v2-hero', start: '30% top', end: '90% top', scrub: true } });

            // work: which project the field is holding
            ScrollTrigger.create({
                trigger: '.v2-work-stop:first-child',
                start: 'center center',
                endTrigger: '.v2-work-stop:last-child',
                end: 'center center',
                onUpdate: self => {
                    const i = Math.max(0, Math.min(N - 1, Math.round(self.progress * (N - 1))));
                    if (i !== activeRef.current) { activeRef.current = i; setActive(i); }
                },
            });

            // the marquee runs faster the harder you scroll
            const rows = gsap.utils.toArray('.v2-marquee-row');
            const loops = rows.map((row, i) => gsap.to(row, { xPercent: i % 2 ? 50 : -50, repeat: -1, duration: 38 + i * 6, ease: 'none' }));
            if (rows.length) {
                // only while it is on screen: off it, the rows stop costing a frame
                let shown = false, speed = 1;
                loops.forEach(l => l.pause());
                ScrollTrigger.create({
                    trigger: '.v2-marquee', start: 'top bottom', end: 'bottom top',
                    onToggle: self => { shown = self.isActive; loops.forEach(l => (shown ? l.resume() : l.pause())); },
                });
                const kick = () => {
                    if (!shown) return;
                    const next = 1 + Math.min(8, Math.abs(getLenis()?.velocity || 0) * 0.18);
                    if (Math.abs(next - speed) < 0.01) return;
                    speed = next;
                    loops.forEach(l => l.timeScale(speed));
                };
                gsap.ticker.add(kick);
                return () => gsap.ticker.remove(kick);
            }
        }, root);
        return () => ctx.revert();
    }, [entered]);

    // project titles roll letter by letter when the held project changes
    const firstRun = useRef(true);
    useEffect(() => {
        if (!entered) return;
        const titles = gsap.utils.toArray('.v2-work-title', root.current);
        const splits = titles.map(t => SplitText.create(t.querySelector('a'), { type: 'chars', mask: 'chars', charsClass: 'v2-char' }));
        splits.forEach((s, i) => gsap.set(s.chars, { yPercent: i === activeRef.current ? 0 : 115 }));
        firstRun.current = true;
        return () => splits.forEach(s => s.revert());
    }, [entered]);
    const prevActive = useRef(0);
    useEffect(() => {
        if (!entered) return;
        if (firstRun.current) { firstRun.current = false; prevActive.current = active; return; }
        const from = prevActive.current;
        prevActive.current = active;
        if (from === active) return;
        const dir = active > from ? 1 : -1;
        const out = root.current?.querySelectorAll(`.v2-work-title[data-i="${from}"] .v2-char`);
        const inn = root.current?.querySelectorAll(`.v2-work-title[data-i="${active}"] .v2-char`);
        gsap.killTweensOf([out, inn]);
        gsap.utils.toArray('.v2-work-title', root.current).forEach((t, i) => {
            if (i !== from && i !== active) gsap.set(t.querySelectorAll('.v2-char'), { yPercent: 115 });
        });
        if (calm()) {
            if (out) gsap.set(out, { yPercent: -115 });
            if (inn) gsap.set(inn, { yPercent: 0 });
        } else {
            if (out) gsap.to(out, { yPercent: -115 * dir, duration: 0.55, ease: 'power3.in', stagger: 0.012 });
            if (inn) gsap.fromTo(inn, { yPercent: 115 * dir }, { yPercent: 0, duration: 0.9, ease: 'expo.out', stagger: 0.022, delay: 0.25 });
        }
        director.engine?.burst(0.08);
        sound.ping(active);
    }, [active, entered]);

    const open = i => go(`/work/${WORKS[i].slug}`, { to: { key: WORKS[i].slug, place: 'center' } });

    return (
        <div className="v2-home" ref={root}>
            {/* ---- hero ---- */}
            <section className="v2-hero" data-matter="portrait" data-place="hero">
                <div className="v2-hero-inner">
                    <div className="v2-hero-top" data-depth="7">
                        <p className="v2-hero-kicker" data-in>Software developer<br />Websites, mobile apps<br />&amp; WebGL worlds</p>
                        <p className="v2-hero-intro" data-in>I build things for the web<br />that <em>feel alive.</em></p>
                    </div>
                    <h1 className="v2-hero-name" aria-label="Daniel Utho" data-depth="16">
                        <span className="ln l1" aria-hidden="true">Daniel</span>
                        <span className="ln l2" aria-hidden="true">Utho</span>
                    </h1>
                    <div className="v2-hero-foot">
                        <p data-in className="v2-scroll-cue"><span className="v2-cue-line" />Scroll</p>
                        <a className="v2-btn v2-btn-solid v2-hero-cta" data-in data-magnetic {...navLink('/#contact', () => jump('contact'))}>
                            Hire me <span className="v2-arrow">&rarr;</span>
                        </a>
                        <p data-in className="v2-hero-hint">Move to stir the dust</p>
                    </div>
                </div>
            </section>

            {/* ---- about ---- */}
            <section className="v2-about" id="about" data-matter="orb" data-place="orb">
                <p className="v2-label" data-lines>About</p>
                <p className="v2-manifesto" data-words data-depth="9">
                    I build web and mobile products for a wellness club, a Hausa-first AI assistant, a housing platform and a school tool. Four of them are on the App Store.
                </p>
                <div className="v2-about-cols">
                    <p data-lines>I&rsquo;m a frontend and mobile engineer with 4 years&rsquo; experience in React, React Native and Next.js. I work at Resence, and I co-founded Black Lotus, a product studio in Abuja.</p>
                    <p data-lines>I go further down the stack when the work calls for it: Ark, my own project, runs private Bitcoin payments on Solana&rsquo;s test network. Based in Nigeria, open to remote roles.</p>
                </div>
            </section>

            {/* ---- work ---- */}
            <section className="v2-work-intro" id="work" data-matter="type-work" data-place="type" data-hold="0.36">
                <p className="v2-label" data-lines>Selected work, 2025 to 2026</p>
                {/* the heading is written in the dust itself; this copy is for screen readers */}
                <h2 className="v2-sr">Selected work</h2>
                <p className="v2-work-intro-foot v2-label" data-lines>Nine projects <span className="v2-dim">/ Move through the letters</span></p>
            </section>

            <section className="v2-work" style={{ '--n': N }}>
                <div className="v2-work-sticky">
                    <div className="v2-work-count" aria-hidden="true">
                        <span className="v2-roll" style={{ '--i': active }}>{WORKS.map((w, i) => <span key={w.n} style={{ '--self': i }}>{w.n}</span>)}</span>
                        <span className="v2-of">/ 0{N}</span>
                    </div>
                    <div className="v2-work-titles" data-depth="12">
                        {WORKS.map((w, i) => (
                            <h3 key={w.slug} className={`v2-work-title${i === active ? ' is-on' : ''}`} data-i={i} style={{ '--len': w.title.length }}>
                                <a {...navLink(`/work/${w.slug}`, () => open(i))} data-cursor="Open" tabIndex={i === active ? 0 : -1}>{w.title}</a>
                            </h3>
                        ))}
                    </div>
                    <div className="v2-work-info">
                        {WORKS.map((w, i) => (
                            <div key={w.slug} className={`v2-work-card${i === active ? ' is-on' : ''}`} aria-hidden={i !== active}>
                                <p className="v2-work-meta"><span>{w.role}, {w.year}</span><span className="v2-dim">{w.tags.join(' / ')}</span></p>
                                <p className="v2-work-desc">{w.description}</p>
                                <div className="v2-work-cta">
                                    <a className="v2-btn" data-magnetic {...navLink(`/work/${w.slug}`, () => open(i))} tabIndex={i === active ? 0 : -1}>View case <span className="v2-arrow">&rarr;</span></a>
                                    <a className="v2-link" href={w.link} target="_blank" rel="noopener noreferrer" tabIndex={i === active ? 0 : -1}>{w.host} &#8599;</a>
                                </div>
                            </div>
                        ))}
                    </div>
                    <button className="v2-work-hit" aria-label={`Open ${WORKS[active].title}`} data-cursor="View" onClick={() => open(active)} tabIndex={-1} />
                    <img className="v2-work-fallback" src={WORKS[active].shot} alt={`${WORKS[active].title} website`} />
                    <ol className="v2-work-rail" aria-hidden="true">
                        {WORKS.map((w, i) => <li key={w.slug} className={i === active ? 'is-on' : ''} />)}
                    </ol>
                </div>
                <div className="v2-work-stops" aria-hidden="true">
                    {WORKS.map(w => <div key={w.slug} className="v2-work-stop" data-matter={w.slug} data-place="right" data-hold="0.32" />)}
                </div>
            </section>

            {/* ---- capabilities ---- */}
            <section className="v2-skills" id="skills" data-matter="orbit" data-place="orbit">
                <p className="v2-label" data-lines>Capabilities</p>
                <h2 className="v2-big" data-lines data-depth="10">Tools I <em>think</em> in.</h2>
                <div className="v2-skill-cols">
                    {SKILLS.map(g => (
                        <div key={g.category}>
                            <p className="v2-label">{g.category}</p>
                            <ul>{g.items.map(s => <li key={s} data-lines>{s}</li>)}</ul>
                        </div>
                    ))}
                </div>
                <dl className="v2-stats">
                    {STATS.map(s => (
                        <div key={s.label}><dd data-count={s.value}>{s.value}</dd><dt>{s.label}</dt></div>
                    ))}
                </dl>
            </section>

            <div className="v2-marquee" aria-hidden="true" data-matter="stars" data-place="sky" data-hold="0.25">
                {[0, 1].map(r => (
                    <div key={r} className="v2-marquee-row">
                        {[0, 1].map(k => (
                            <span key={k}>
                                {SKILLS.flatMap(g => g.items).concat(['Interaction', 'Motion', 'Performance']).map((s, i) => (
                                    <b key={s} className={(i + r) % 3 === 0 ? 'it' : ''}>{s}<i>&#10022;</i></b>
                                ))}
                            </span>
                        ))}
                    </div>
                ))}
            </div>

            {/* ---- contact ---- */}
            <section className="v2-contact" id="contact" data-matter="vortex" data-place="vortex">
                <p className="v2-label" data-lines>Contact</p>
                <h2 className="v2-contact-title" data-lines data-depth="12">Let&rsquo;s build <em>something</em> that moves.</h2>
                <p className="v2-contact-sub" data-lines>I&rsquo;m looking for a frontend or mobile role, remote or in Nigeria. It&rsquo;s <Clock /> here.</p>
                <div className="v2-contact-links">
                    <a className="v2-btn v2-btn-solid" data-magnetic href={CV} download>Download CV <span className="v2-arrow">&darr;</span></a>
                    <a className="v2-btn" data-magnetic href={SOCIALS[0].href} target="_blank" rel="noopener noreferrer">LinkedIn <span className="v2-arrow">&#8599;</span></a>
                </div>
                <MailLink />
            </section>
            <div className="v2-contact-more">
                <p className="v2-label">Or write to me here</p>
                <ContactForm />
                <ul className="v2-contact-social">
                    {SOCIALS.map(s => <li key={s.label}><a href={s.href} target="_blank" rel="noopener noreferrer" data-magnetic>{s.label}</a></li>)}
                </ul>
            </div>

            <Footer email={EMAIL} />
        </div>
    );
}
