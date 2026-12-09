// What search engines and link previews see for each page: title, description, canonical address,
// Open Graph / Twitter cards and structured data. index.html carries the home page's values for
// crawlers that never run JavaScript; this keeps them right as the visitor moves between pages.

import { useEffect } from 'react';

export const SITE = 'https://danielutho.vercel.app';

export const HOME = {
    title: 'Daniel Utho — Software developer in Nigeria · Web, mobile & WebGL',
    description: 'Daniel Utho is a Nigeria-based software developer building immersive websites, mobile apps and WebGL experiences. Nine shipped projects, from agencies to Web3.',
    path: '/',
    image: '/og.jpg',
};

const abs = p => (/^https?:/.test(p) ? p : SITE + p);

function meta(attr, key, value) {
    let el = document.head.querySelector(`meta[${attr}="${key}"]`);
    if (!el) { el = document.createElement('meta'); el.setAttribute(attr, key); document.head.appendChild(el); }
    el.setAttribute('content', value);
}

function link(rel, href) {
    let el = document.head.querySelector(`link[rel="${rel}"]`);
    if (!el) { el = document.createElement('link'); el.rel = rel; document.head.appendChild(el); }
    el.href = href;
}

function ld(data) {
    let el = document.getElementById('ld-page');
    if (!data) { el?.remove(); return; }
    if (!el) { el = document.createElement('script'); el.type = 'application/ld+json'; el.id = 'ld-page'; document.head.appendChild(el); }
    el.textContent = JSON.stringify(data);
}

export function setHead({ title, description, path, image, type = 'website', noindex = false, data = null }) {
    const url = abs(path);
    document.title = title;
    meta('name', 'description', description);
    meta('name', 'robots', noindex ? 'noindex, follow' : 'index, follow, max-image-preview:large');
    link('canonical', url);
    meta('property', 'og:type', type);
    meta('property', 'og:url', url);
    meta('property', 'og:title', title);
    meta('property', 'og:description', description);
    meta('property', 'og:image', abs(image));
    meta('name', 'twitter:title', title);
    meta('name', 'twitter:description', description);
    meta('name', 'twitter:image', abs(image));
    ld(data);
}

/** Set this page's head while it is mounted; the home page's values come back when it leaves. */
export function useHead(head) {
    const key = JSON.stringify(head);
    useEffect(() => {
        setHead(JSON.parse(key));
        return () => setHead(HOME);
    }, [key]);
}

/** Up to ~155 characters, cut at a word. */
export function clip(text, n = 155) {
    const t = text.replace(/\s+/g, ' ').trim();
    if (t.length <= n) return t;
    return t.slice(0, t.lastIndexOf(' ', n - 1)).replace(/[,;:]$/, '') + '…';
}

/** Props for a real link (crawlable, opens in a new tab with a modifier) that the site handles itself. */
export function navLink(href, run) {
    return {
        href,
        onClick: e => {
            if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
            e.preventDefault();
            run();
        },
    };
}
