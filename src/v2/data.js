import PROJECTS from '../data/projects';
import { ORDER_SLUGS, SKILLS, SOCIALS, EMAIL, CV } from '../overlay/content';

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
    { value: String(WORKS.length), label: 'Projects' },
    { value: String(WORKS.filter(w => w.stores?.ios).length), label: 'On the App Store' },
    { value: String(WORKS.filter(w => w.stores?.android).length), label: 'On Google Play' },
    { value: '4', label: 'Years building' },
];

export { SKILLS, SOCIALS, EMAIL, CV };
