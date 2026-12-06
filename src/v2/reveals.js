import { useEffect } from 'react';
import gsap from 'gsap';
import { SplitText } from 'gsap/SplitText';
import { calm } from './ctx';

/** Scroll-driven reveals for everything marked in the page: lines, words, numbers, pictures, the wordmark. */
export function useReveals(root, entered) {
    useEffect(() => {
        if (!entered || !root.current || calm()) return;
        const el = root.current;
        const ctx = gsap.context(() => {
            el.querySelectorAll('[data-lines]').forEach(node => {
                SplitText.create(node, {
                    type: 'lines', mask: 'lines', linesClass: 'v2-ln', autoSplit: true,
                    onSplit: self => gsap.from(self.lines, {
                        yPercent: 110, duration: 1.25, ease: 'expo.out', stagger: 0.08,
                        scrollTrigger: { trigger: node, start: 'top 90%', once: true },
                    }),
                });
            });
            el.querySelectorAll('[data-words]').forEach(node => {
                const s = SplitText.create(node, { type: 'words' });
                gsap.fromTo(s.words, { opacity: 0.1 }, {
                    opacity: 1, stagger: 0.12, ease: 'none',
                    scrollTrigger: { trigger: node, start: 'top 82%', end: 'bottom 52%', scrub: true },
                });
            });
            el.querySelectorAll('[data-count]').forEach(node => {
                const raw = node.dataset.count;
                const m = raw.match(/^(\d+)(.*)$/);
                if (!m) return;
                const o = { v: 0 };
                gsap.to(o, {
                    v: +m[1], duration: 2, ease: 'power3.out',
                    scrollTrigger: { trigger: node, start: 'top 90%', once: true },
                    onUpdate: () => { node.textContent = Math.round(o.v) + m[2]; },
                });
            });
            el.querySelectorAll('[data-clip]').forEach(node => {
                const img = node.querySelector('img');
                gsap.fromTo(node, { clipPath: 'inset(18% 12% 18% 12%)' }, {
                    clipPath: 'inset(0% 0% 0% 0%)', ease: 'none',
                    scrollTrigger: { trigger: node, start: 'top 95%', end: 'top 30%', scrub: true },
                });
                if (img) gsap.fromTo(img, { scale: 1.25, yPercent: -6 }, {
                    scale: 1, yPercent: 6, ease: 'none',
                    scrollTrigger: { trigger: node, start: 'top bottom', end: 'bottom top', scrub: true },
                });
            });
            // with a mouse the wordmark rises with the scroll, done at the very end of the page; on a
            // phone the toolbar moves "the very end" so it may never be reached: there it rises on arrival
            const scrubbed = window.matchMedia('(hover: hover) and (pointer: fine)').matches;
            el.querySelectorAll('[data-wordmark]').forEach(node => {
                const s = SplitText.create(node, { type: 'chars', mask: 'chars', charsClass: 'v2-ch' });
                if (scrubbed) {
                    gsap.from(s.chars, {
                        yPercent: 100, ease: 'none', stagger: 0.06,
                        scrollTrigger: { trigger: node, start: 'top bottom', end: 'max', scrub: true },
                    });
                } else {
                    gsap.from(s.chars, {
                        yPercent: 100, duration: 1.4, ease: 'expo.out', stagger: 0.05,
                        scrollTrigger: { trigger: node, start: 'top 96%', once: true },
                    });
                }
            });
        }, el);
        return () => ctx.revert();
    }, [root, entered]);
}

