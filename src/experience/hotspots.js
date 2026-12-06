import { useEffect, useMemo } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import * as THREE from 'three';
import { journeyState } from './journey';

/*
 * The HTML layer sits above the canvas, so R3F pointer events never arrive.
 * Instead, hotspots register an object here; every frame we raycast the
 * pointer against the visible ones, and a window click (that did not land on
 * a link, button or panel) goes to the one under the pointer.
 */

const spots = new Map(); // object -> handlers

export function useHotspot(ref, handlers) {
    useEffect(() => {
        const o = ref.current;
        if (!o) return;
        spots.set(o, handlers);
        return () => spots.delete(o);
    }, [ref, handlers]);
}

function isVisible(o) {
    for (let p = o; p; p = p.parent) if (!p.visible) return false;
    return true;
}

const UI = 'a, button, input, textarea, select, label, .panel, .bar, .loader';

export function HotspotDriver() {
    const { camera } = useThree();
    const ray = useMemo(() => new THREE.Raycaster(), []);
    const pick = useMemo(() => () => {
        let hit = null, best = Infinity;
        ray.setFromCamera(journeyState.pointer, camera);
        for (const [o] of spots) {
            if (!isVisible(o)) continue;
            // a hit box stands in for detailed things: one box test instead of every petal
            const proxy = o.userData.hitProxy;
            const r = proxy ? ray.intersectObject(proxy, false) : ray.intersectObject(o, true);
            if (r.length && r[0].distance < best) { best = r[0].distance; hit = o; }
        }
        return hit;
    }, [ray, camera]);

    useEffect(() => {
        const onMove = e => { journeyState.pointerFree = !(e.target instanceof Element && e.target.closest(UI)); journeyState.pointerSeen = performance.now(); };
        const onClick = e => {
            if (e.target instanceof Element && e.target.closest(UI)) return;
            // a tap never moved the pointer first, so aim at where the click landed
            journeyState.pointer.set((e.clientX / window.innerWidth) * 2 - 1, -(e.clientY / window.innerHeight) * 2 + 1);
            const target = pick();
            const h = target && spots.get(target);
            if (h?.onClick) h.onClick(e);
        };
        window.addEventListener('pointermove', onMove, { passive: true });
        window.addEventListener('click', onClick);
        return () => { window.removeEventListener('pointermove', onMove); window.removeEventListener('click', onClick); };
    }, [pick]);

    useFrame(() => {
        const hit = journeyState.pointerFree && spots.size ? pick() : null;
        if (hit !== journeyState.hot) {
            const old = journeyState.hot && spots.get(journeyState.hot);
            old?.onLeave?.();
            journeyState.hot = hit;
            const h = hit && spots.get(hit);
            h?.onEnter?.();
            document.body.style.cursor = h?.onClick ? 'pointer' : '';
        }
    });
    return null;
}
