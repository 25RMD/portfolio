import { createContext, useContext } from 'react';

export const V2Ctx = createContext(null);
export const useV2 = () => useContext(V2Ctx);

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
