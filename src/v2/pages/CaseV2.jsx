import { useEffect, useRef } from 'react';
import { useParams } from 'react-router-dom';
import gsap from 'gsap';
import { SplitText } from 'gsap/SplitText';
import { useV2, calm } from '../ctx';
import { WORKS, workBySlug } from '../data';
import { Footer } from './shared';
import { useReveals } from '../reveals';
import { useHead, clip, navLink, SITE } from '../seo';

/** A fresh page per project, so every reveal runs again. */
export default function CaseRoute() {
    const { slug } = useParams();
    return <CaseV2 key={slug} slug={slug} />;
}

function CaseV2({ slug }) {
    const { entered, go } = useV2();
    const root = useRef(null);
    const w = workBySlug(slug) || WORKS[0];
    const idx = WORKS.indexOf(w);
    const next = WORKS[(idx + 1) % WORKS.length];

    useReveals(root, entered);

    const known = workBySlug(slug);
    useHead({
        title: `${w.title} — ${w.role}, ${w.year} · Daniel Utho`,
        description: clip(w.description),
        path: `/work/${w.slug}`,
        image: w.shot,
        type: 'article',
        noindex: !known,
        data: {
            '@context': 'https://schema.org',
            '@type': 'CreativeWork',
            name: w.title,
            description: clip(w.description, 300),
            url: `${SITE}/work/${w.slug}`,
            image: SITE + w.shot,
            dateCreated: w.year,
            keywords: w.tags.join(', '),
            sameAs: w.link,
            creator: { '@type': 'Person', name: 'Daniel Utho', url: SITE },
        },
    });

    useEffect(() => {
        if (!entered || calm()) return;
        const ctx = gsap.context(() => {
            const t = SplitText.create('.v2-case-title', { type: 'chars', mask: 'chars', charsClass: 'v2-ch' });
            gsap.from(t.chars, { yPercent: 115, duration: 1.5, ease: 'expo.out', stagger: 0.035, delay: 0.35 });
            gsap.from('.v2-case-hero [data-in]', { y: 20, opacity: 0, duration: 1.1, ease: 'power3.out', stagger: 0.07, delay: 0.7 });
            gsap.to('.v2-case-hero-inner', { yPercent: -18, opacity: 0, ease: 'none', scrollTrigger: { trigger: '.v2-case-hero', start: 'top top', end: 'bottom top', scrub: true } });
            gsap.from('.v2-next-title .ln', { yPercent: 100, ease: 'none', scrollTrigger: { trigger: '.v2-case-next', start: 'top bottom', end: 'center center', scrub: true } });
        }, root);
        return () => ctx.revert();
    }, [entered, w]);

    const openNext = () => go(`/work/${next.slug}`, { to: { key: next.slug, place: 'center' } });

    return (
        <article className="v2-case" ref={root}>
            <section className="v2-case-hero" data-matter={w.slug} data-place="center" data-hold="0.2">
                <div className="v2-case-hero-inner">
                    <a className="v2-back v2-link" data-in {...navLink('/', () => go('/', { to: { key: 'portrait', place: 'hero' }, hash: `.v2-work-stop[data-matter="${w.slug}"]` }))}>&larr; All work</a>
                    <p className="v2-case-n" data-in>{w.n} / 0{WORKS.length}</p>
                    <h1 data-depth="14" className="v2-case-title" style={{ '--len': w.title.length }}>{w.title}</h1>
                    <dl className="v2-case-meta">
                        <div data-in><dt>Role</dt><dd>{w.role}</dd></div>
                        <div data-in><dt>Year</dt><dd>{w.year}</dd></div>
                        <div data-in><dt>Scope</dt><dd>{w.tags.join(', ')}</dd></div>
                        <div data-in><dt>Live</dt><dd><a href={w.link} target="_blank" rel="noopener noreferrer" className="v2-link">{w.host} &#8599;</a></dd></div>
                    </dl>
                </div>
            </section>

            <section className="v2-case-body" data-matter="dust" data-place="fill">
                <p className="v2-label" data-lines>(Overview)</p>
                <p className="v2-case-lead" data-words>{w.description}</p>
                <a className="v2-btn" href={w.link} target="_blank" rel="noopener noreferrer" data-magnetic>Visit {w.host} <span className="v2-arrow">&#8599;</span></a>
                <div className="v2-case-study">
                    <div><h2 className="v2-label">The problem</h2><p>{w.problem}</p></div>
                    <div><h2 className="v2-label">What I built</h2><ul>{w.built.map(b => <li key={b}>{b}</li>)}</ul></div>
                    <div><h2 className="v2-label">Where it stands</h2><p>{w.result}</p></div>
                </div>
                {w.stores && (
                    <div className="v2-case-stores">
                        {w.stores.ios && <a className="v2-btn" href={w.stores.ios} target="_blank" rel="noopener noreferrer" data-magnetic>App Store <span className="v2-arrow">&#8599;</span></a>}
                        {w.stores.android && <a className="v2-btn" href={w.stores.android} target="_blank" rel="noopener noreferrer" data-magnetic>Google Play <span className="v2-arrow">&#8599;</span></a>}
                    </div>
                )}
            </section>

            <section className="v2-case-shots">
                <figure className="v2-shot" data-clip data-cursor="Visit">
                    <a href={w.link} target="_blank" rel="noopener noreferrer" aria-label={`Visit ${w.title}`}>
                        <img src={w.shot} alt={`${w.title} website, home page`} loading="lazy" />
                    </a>
                </figure>
                <figcaption className="v2-shot-cap"><span>Website</span><span>{w.host}</span></figcaption>
                {w.phones.length > 0 && (
                    <>
                        <div className={`v2-phones n${w.phones.length}`}>
                            {w.phones.map((src, i) => (
                                <figure key={src} className="v2-phone" data-clip style={{ '--d': i }}>
                                    <img src={src} alt={`${w.title} mobile app, screen ${i + 1}`} loading="lazy" />
                                </figure>
                            ))}
                        </div>
                        <figcaption className="v2-shot-cap"><span>Mobile app</span><span>{w.stores?.android ? 'iOS & Android' : 'iOS'}</span></figcaption>
                    </>
                )}
            </section>

            <section className="v2-case-next" data-matter={next.slug} data-place="peek">
                <p className="v2-label">Next project</p>
                <a className="v2-next-title" {...navLink(`/work/${next.slug}`, openNext)} data-cursor="Next" style={{ '--len': next.title.length }}>
                    <span className="ln">{next.title}</span>
                </a>
                <p className="v2-dim">{next.tags.join(' / ')}</p>
            </section>
            <Footer />
        </article>
    );
}
