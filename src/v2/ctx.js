import { createContext, useContext } from 'react';
import { getLenis } from '../hooks/useLocomotiveScroll';

export const V2Ctx = createContext(null);
export const useV2 = () => useContext(V2Ctx);

/** Asked for less motion: pages arrive finished, nothing travels, the field barely drifts. */
export const calm = () => typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

export function lagosTime() {
    return new Intl.DateTimeFormat('en-GB', { timeZone: 'Africa/Lagos', hour: '2-digit', minute: '2-digit' }).format(new Date());
}

/** 1 in the Lagos day, 0 at night, easing through dawn (5:30 to 7:00) and dusk (18:15 to 19:45). */
export function lagosDaylight(date = new Date()) {
    const parts = new Intl.DateTimeFormat('en-GB', { timeZone: 'Africa/Lagos', hour: 'numeric', minute: 'numeric', hourCycle: 'h23' }).formatToParts(date);
    const h = +parts.find(p => p.type === 'hour').value + +parts.find(p => p.type === 'minute').value / 60;
    const ramp = (a, b, x) => Math.min(1, Math.max(0, (x - a) / (b - a)));
    return ramp(5.5, 7, h) * (1 - ramp(18.25, 19.75, h));
}

/** Go to a section of the home page: a glide when already there, a flight from anywhere else. */
export function useJump() {
    const { go, onHome } = useV2();
    return id => {
        if (onHome) {
            const el = document.getElementById(id);
            if (el) getLenis()?.scrollTo(el, { duration: 2.2, easing: t => 1 - Math.pow(1 - t, 4) });
        } else go('/', { to: { key: 'portrait', place: 'hero' }, hash: id });
    };
}
