import PROJECTS from '../data/projects';
import { ORDER_SLUGS, SKILLS, STATS, SOCIALS, EMAIL } from '../overlay/content';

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

export { SKILLS, STATS, SOCIALS, EMAIL };
