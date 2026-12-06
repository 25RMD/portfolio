import PROJECTS from '../data/projects';
import { ORDER_SLUGS, SKILLS, SOCIALS, EMAIL } from '../overlay/content';

const file = p => p.websiteImage.split('/').pop().replace(/\.\w+$/, '');

export const WORKS = ORDER_SLUGS.map((slug, i) => {
    const p = PROJECTS.find(x => x.slug === slug);
    const f = file(p);
    return {
        ...p,
        n: String(i + 1).padStart(2, '0'),
        shot: `/images/v2/${f}.jpg`,
        small: `/images/v2/${f}-s.jpg`,
        phones: p.appImage ? [].concat(p.appImage) : [],
        host: p.link.replace(/^https?:\/\//, '').replace(/\/$/, ''),
    };
});

export const workBySlug = slug => WORKS.find(w => w.slug === slug) || null;

// counted from the work itself, so they can never drift from it
export const STATS = [
    { value: String(WORKS.length), label: 'Products shipped' },
    { value: String(WORKS.filter(w => w.phones.length).length), label: 'Mobile apps' },
    { value: String(new Set(WORKS.flatMap(w => w.tags).filter(t => /ethereum|solana/i.test(t))).size), label: 'Blockchains' },
    { value: '3+', label: 'Years building' },
];

export { SKILLS, SOCIALS, EMAIL };
