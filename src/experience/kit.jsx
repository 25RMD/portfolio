import { forwardRef, useEffect, useLayoutEffect, useMemo, useRef } from 'react';
import { useFrame, extend } from '@react-three/fiber';
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';

extend({ RoundedBoxGeometry });
import { stopFrame, journeyState, sample, PATH } from './journey';
import { useHotspot } from './hotspots';
import { play } from './sound';

/* Small shared kit for the worlds: smooth materials, bevelled boxes, canvas textures,
   a group anchored to a chapter stop, and instanced scatter. */

const matCache = new Map();
export function mat(color, opts = {}) {
    const key = color + JSON.stringify(opts);
    if (!matCache.has(key)) {
        matCache.set(key, new THREE.MeshStandardMaterial({ color, roughness: 0.72, metalness: 0, ...opts }));
    }
    return matCache.get(key);
}

export function glow(color, intensity = 2.5) {
    return mat(color, { emissive: color, emissiveIntensity: intensity, toneMapped: false });
}

/** A canvas texture with text or a drawing callback. */
export function canvasTexture(w, h, draw) {
    const c = document.createElement('canvas');
    c.width = w;
    c.height = h;
    const ctx = c.getContext('2d');
    draw(ctx, w, h);
    const t = new THREE.CanvasTexture(c);
    t.colorSpace = THREE.SRGBColorSpace;
    t.anisotropy = 4;
    return t;
}

export function signTexture(text, bg, fg, w = 512, h = 128) {
    return canvasTexture(w, h, (x) => {
        x.fillStyle = bg;
        x.fillRect(0, 0, w, h);
        x.fillStyle = fg;
        x.font = `900 ${Math.round(h * 0.5)}px Epilogue, Arial Black, sans-serif`;
        x.textAlign = 'center';
        x.textBaseline = 'middle';
        x.fillText(text, w / 2, h / 2 + 4, w * 0.9);
    });
}

/** Group placed at a chapter stop, rotated so local +z is the path's forward and -x his right. */
export function AtStop({ index, children, visibleRange = 1, when }) {
    const ref = useRef();
    const f = useMemo(() => stopFrame(index), [index]);
    useFrame(() => {
        if (!ref.current) return;
        const s = sample(journeyState.progress);
        if (journeyState.showAll) ref.current.visible = true;
        else if (when) ref.current.visible = when(s);
        else if (visibleRange === 1) {
            // only this chapter, plus the hand-over: the end of the walk in, the start of the walk out
            ref.current.visible = s.index === index || (s.index === index - 1 && s.local > 0.6) || (s.index === index + 1 && s.local < 0.35);
        } else ref.current.visible = Math.abs(s.index - index) <= visibleRange;
    });
    return (
        <group ref={ref} position={f.pos} rotation={[0, Math.atan2(f.fwd.x, f.fwd.z), 0]}>
            {children}
        </group>
    );
}

/** Instanced copies of one geometry/material at given transforms. */
export function Scatter({ geometry, material, items, castShadow = false }) {
    const ref = useRef();
    useLayoutEffect(() => {
        const m = new THREE.Matrix4();
        const q = new THREE.Quaternion();
        const e = new THREE.Euler();
        items.forEach((it, i) => {
            e.set(it.rx || 0, it.ry || 0, it.rz || 0, it.order || 'XYZ');
            q.setFromEuler(e);
            const s = it.s ?? 1;
            m.compose(new THREE.Vector3(it.x, it.y, it.z), q, Array.isArray(s) ? new THREE.Vector3(...s) : new THREE.Vector3(s, s, s));
            ref.current.setMatrixAt(i, m);
            if (it.color) ref.current.setColorAt(i, new THREE.Color(it.color));
        });
        ref.current.instanceMatrix.needsUpdate = true;
        if (ref.current.instanceColor) ref.current.instanceColor.needsUpdate = true;
    }, [items]);
    return <instancedMesh ref={ref} args={[geometry, material, items.length]} castShadow={castShadow} />;
}

/** Seeded random so the worlds are the same on every visit. */
export function rng(seed = 1) {
    let s = seed >>> 0;
    return () => {
        s = (s * 1664525 + 1013904223) >>> 0;
        return s / 4294967296;
    };
}

/** The current chapter's local progress if it is `index`, else 0 or 1. */
export function localOf(index) {
    const s = sample(journeyState.progress);
    if (s.index < index) return 0;
    if (s.index > index) return 1;
    return s.local;
}

/** World-space points along the path between two curve parameters. */
export function pathSamples(u0, u1, spacing = 1) {
    const L = PATH.getLength() * Math.abs(u1 - u0);
    const n = Math.max(1, Math.ceil(L / spacing));
    const out = [];
    for (let i = 0; i <= n; i++) {
        const u = u0 + (u1 - u0) * (i / n);
        const p = PATH.getPoint(u);
        const t = PATH.getTangent(u);
        out.push({ p, yaw: Math.atan2(t.x, t.z), u });
    }
    return out;
}

/** Shows its children only while the journey is within chapters [from, to]. */
export function InChapters({ from, to, children }) {
    const ref = useRef();
    useFrame(() => {
        if (!ref.current) return;
        const i = sample(journeyState.progress).index;
        ref.current.visible = journeyState.showAll || (i >= from && i <= to);
    });
    return <group ref={ref}>{children}</group>;
}

/**
 * A box with softly rounded edges. Real objects never have razor 90° edges;
 * the bevel catches a highlight and is most of what separates "made" from "primitive".
 */
export function Bevel({ args = [1, 1, 1] }) {
    const [w = 1, h = 1, d = 1] = args;
    const r = Math.min(0.06, Math.min(w, h, d) * 0.22);
    return <roundedBoxGeometry args={[w, h, d, 3, r]} />;
}

// ---- surfaces and planting, shared by the sets -------------------------------

/** Smooth tiling value noise on a g×g lattice: f(u, v) in [0, 1], period 1 in u and v. */
export function valueNoise(g = 8, seed = 1) {
    const r = rng(seed);
    const lat = Array.from({ length: g * g }, () => r());
    const at = (i, j) => lat[(((j % g) + g) % g) * g + (((i % g) + g) % g)];
    return (u, v) => {
        const fx = u * g, fy = v * g;
        const ix = Math.floor(fx), iy = Math.floor(fy);
        let tx = fx - ix, ty = fy - iy;
        tx = tx * tx * (3 - 2 * tx);
        ty = ty * ty * (3 - 2 * ty);
        const a = at(ix, iy), b = at(ix + 1, iy), c = at(ix, iy + 1), d = at(ix + 1, iy + 1);
        return a + (b - a) * tx + (c - a) * ty + (a - b - c + d) * tx * ty;
    };
}

/** A tiling normal map from layered noise: ripples on water, trowel marks on plaster. */
export function noiseNormalMap({ size = 256, octaves = [[5, 1], [13, 0.45], [31, 0.2]], strength = 18, seed = 1 } = {}) {
    const ns = octaves.map(([g], i) => valueNoise(g, seed + i * 7));
    const h = new Float32Array(size * size);
    for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
        let v = 0;
        for (let i = 0; i < octaves.length; i++) v += ns[i](x / size, y / size) * octaves[i][1];
        h[y * size + x] = v;
    }
    const H = (x, y) => h[((y + size) % size) * size + ((x + size) % size)];
    const c = document.createElement('canvas');
    c.width = c.height = size;
    const ctx = c.getContext('2d');
    const img = ctx.createImageData(size, size);
    for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
        const dx = (H(x + 1, y) - H(x - 1, y)) * strength;
        const dy = (H(x, y + 1) - H(x, y - 1)) * strength;
        const l = Math.hypot(dx, dy, 1);
        const k = (y * size + x) * 4;
        img.data[k] = (-dx / l * 0.5 + 0.5) * 255;
        img.data[k + 1] = (dy / l * 0.5 + 0.5) * 255;
        img.data[k + 2] = (1 / l * 0.5 + 0.5) * 255;
        img.data[k + 3] = 255;
    }
    ctx.putImageData(img, 0, 0);
    const t = new THREE.CanvasTexture(c);
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.colorSpace = THREE.NoColorSpace;
    return t;
}

/** A tiling colour map of soft blotches over a base: plaster, laterite, concrete, stone. */
export function mottledTexture({ base, tones, seed = 1, size = 512, blobs = 700, min = 6, max = 46, alpha = [0.06, 0.16], draw } = {}) {
    const r = rng(seed);
    const t = canvasTexture(size, size, (x, w, h) => {
        x.fillStyle = base;
        x.fillRect(0, 0, w, h);
        for (let i = 0; i < blobs; i++) {
            const cx = r() * w, cy = r() * h, rad = min + r() * (max - min);
            const col = tones[Math.floor(r() * tones.length)];
            x.globalAlpha = alpha[0] + r() * (alpha[1] - alpha[0]);
            // wrap the blob so the texture tiles without seams
            for (const ox of [-w, 0, w]) for (const oy of [-h, 0, h]) {
                const px = cx + ox, py = cy + oy;
                if (px + rad < 0 || px - rad > w || py + rad < 0 || py - rad > h) continue;
                const g = x.createRadialGradient(px, py, 0, px, py, rad);
                g.addColorStop(0, col);
                g.addColorStop(1, 'rgba(0,0,0,0)');
                x.fillStyle = g;
                x.fillRect(px - rad, py - rad, rad * 2, rad * 2);
            }
        }
        x.globalAlpha = 1;
        if (draw) draw(x, w, h, r);
    });
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    return t;
}

let spriteTex;
/** A soft round falloff for glows, motes and mist. */
export function softSprite() {
    if (!spriteTex) {
        spriteTex = canvasTexture(64, 64, (x) => {
            const g = x.createRadialGradient(32, 32, 0, 32, 32, 32);
            g.addColorStop(0, 'rgba(255,255,255,1)');
            g.addColorStop(0.35, 'rgba(255,255,255,0.45)');
            g.addColorStop(1, 'rgba(255,255,255,0)');
            x.fillStyle = g;
            x.fillRect(0, 0, 64, 64);
        });
    }
    return spriteTex;
}

/** A lance-shaped leaf, folded a little along its midrib; base at the origin, tip at +y. */
export function leafGeometry(len = 0.45, wid = 0.13) {
    const s = new THREE.Shape();
    s.moveTo(0, 0);
    s.quadraticCurveTo(wid, len * 0.4, 0, len);
    s.quadraticCurveTo(-wid, len * 0.4, 0, 0);
    const g = new THREE.ShapeGeometry(s, 5);
    const p = g.attributes.position;
    for (let i = 0; i < p.count; i++) {
        const y = p.getY(i) / len;
        p.setZ(i, Math.abs(p.getX(i)) * 0.7 - y * y * 0.12);
    }
    g.computeVertexNormals();
    return g;
}

const leafMats = new Map();
/**
 * Dense foliage: leaf cards on the outside of each cluster, pointing outwards with a droop.
 * clusters: [{ x, y, z, r }]; colours are picked per leaf.
 */
export function Foliage({ clusters, per = 70, colors = ['#2f5e38', '#3d7444', '#4c8a4e', '#27502f'], len = 0.45, wid = 0.13, seed = 1, droop = 0.35 }) {
    const geo = useMemo(() => leafGeometry(len, wid), [len, wid]);
    const material = useMemo(() => {
        if (!leafMats.has('leaf')) leafMats.set('leaf', new THREE.MeshStandardMaterial({ side: THREE.DoubleSide, roughness: 0.55 }));
        return leafMats.get('leaf');
    }, []);
    const items = useMemo(() => {
        const r = rng(seed);
        const out = [];
        const up = new THREE.Vector3(0, 1, 0);
        const q = new THREE.Quaternion(), roll = new THREE.Quaternion();
        const e = new THREE.Euler();
        const dir = new THREE.Vector3();
        clusters.forEach(c => {
            const n = Math.round(per * (c.n ?? 1));
            for (let i = 0; i < n; i++) {
                // mostly upward and outward, never straight down
                const a = r() * Math.PI * 2, el = Math.acos(1 - r() * 1.6);
                dir.set(Math.sin(el) * Math.cos(a), Math.cos(el), Math.sin(el) * Math.sin(a));
                const base = dir.clone().multiplyScalar(c.r * (0.25 + r() * 0.5));
                dir.y -= droop * r();
                dir.normalize();
                q.setFromUnitVectors(up, dir);
                roll.setFromAxisAngle(dir, r() * Math.PI * 2);
                q.premultiply(roll);
                e.setFromQuaternion(q);
                const s = (c.s ?? 1) * (0.7 + r() * 0.6);
                out.push({ x: c.x + base.x, y: c.y + base.y, z: c.z + base.z, rx: e.x, ry: e.y, rz: e.z, s, color: colors[Math.floor(r() * colors.length)] });
            }
        });
        return out;
    }, [clusters, per, colors, seed, droop]);
    return <Scatter geometry={geo} material={material} items={items} />;
}

/** One grass blade, tapered and bent, base at the origin. */
export function bladeGeometry(w = 0.05) {
    const g = new THREE.PlaneGeometry(w, 1, 1, 4);
    g.translate(0, 0.5, 0);
    const p = g.attributes.position;
    for (let i = 0; i < p.count; i++) {
        const y = p.getY(i);
        p.setX(i, p.getX(i) * (1 - y * 0.92));
        p.setZ(i, y * y * 0.3);
    }
    g.computeVertexNormals();
    return g;
}

// ---- light pool -------------------------------------------------------------
// three.js builds every material's shader for the exact number of lights in view. Lights inside
// sets that hide and show would change that number at each handover, and every material would
// recompile mid-scroll: the hitch, and the blank frame. Sets declare their lights as markers
// instead; a fixed pool of real lights at the root takes the strongest markers in view each frame,
// so the count never changes and the shaders compiled at load are the ones used all the way down.

const lightRegistry = { points: new Set(), spots: new Set() };
const POOL_POINTS = 4;

function shownInScene(o) {
    for (let p = o; p; p = p.parent) if (!p.visible) return false;
    return true;
}

function useMarker(kind, props) {
    const obj = useMemo(() => {
        const o = new THREE.Object3D();
        o.color = new THREE.Color();
        o.wp = new THREE.Vector3();
        if (kind === 'spots') { o.target = new THREE.Object3D(); o.tp = new THREE.Vector3(); }
        return o;
    }, [kind]);
    const { color = '#ffffff', intensity = 1, distance = 0, decay = 2, angle = Math.PI / 3, penumbra = 0 } = props;
    useLayoutEffect(() => {
        obj.color.set(color);
        Object.assign(obj, { intensity, distance, decay, angle, penumbra });
    }, [obj, color, intensity, distance, decay, angle, penumbra]);
    useEffect(() => {
        lightRegistry[kind].add(obj);
        return () => lightRegistry[kind].delete(obj);
    }, [kind, obj]);
    return obj;
}

/** A point light that borrows a slot from the root pool while its set is in view. Same props as <pointLight>. */
export const PoolPoint = forwardRef(function PoolPoint({ position, ...props }, ref) {
    const obj = useMarker('points', props);
    return <primitive object={obj} position={position} ref={ref} />;
});

/** A shadow-casting spot light, borrowed from the pool's single shadow spot. Assign `.target` as with a real spot. */
export const PoolSpot = forwardRef(function PoolSpot({ position, ...props }, ref) {
    const obj = useMarker('spots', props);
    return <primitive object={obj} position={position} ref={ref} />;
});

/** The real lights. Mount once at the scene root. */
export function LightPool() {
    const points = useRef([]);
    const spot = useRef();
    const target = useMemo(() => new THREE.Object3D(), []);
    const pick = useMemo(() => [], []);
    useLayoutEffect(() => { if (spot.current) spot.current.target = target; }, [target]);
    useFrame(({ camera }) => {
        pick.length = 0;
        for (const m of lightRegistry.points) {
            if (m.intensity <= 0 || !shownInScene(m)) continue;
            m.getWorldPosition(m.wp);
            const reach = (m.distance || 20) + 12;
            m.score = m.intensity * Math.max(0, 1 - m.wp.distanceTo(camera.position) / reach);
            if (m.score > 0) pick.push(m);
        }
        pick.sort((a, b) => b.score - a.score);
        points.current.forEach((l, i) => {
            const m = pick[i];
            if (!l) return;
            if (!m) { l.intensity = 0; return; }
            l.position.copy(m.wp);
            l.color.copy(m.color);
            l.intensity = m.intensity;
            l.distance = m.distance;
            l.decay = m.decay;
        });
        const s = spot.current;
        if (!s) return;
        let best = null;
        for (const m of lightRegistry.spots) {
            if (m.intensity > 0 && shownInScene(m) && (!best || m.intensity > best.intensity)) best = m;
        }
        // no shadow spot in view: keep the light (so the shader stays the same) but stop drawing its shadow map
        s.shadow.autoUpdate = !!best;
        if (!best) { s.intensity = 0; return; }
        best.getWorldPosition(s.position);
        best.target.getWorldPosition(target.position);
        target.updateMatrixWorld();
        s.color.copy(best.color);
        Object.assign(s, { intensity: best.intensity, distance: best.distance, decay: best.decay, angle: best.angle, penumbra: best.penumbra });
    });
    return (
        <>
            {Array.from({ length: POOL_POINTS }, (_, i) => (
                <pointLight key={i} ref={el => { points.current[i] = el; }} intensity={0} />
            ))}
            <spotLight ref={spot} intensity={0} castShadow shadow-mapSize={[1024, 1024]} shadow-bias={-0.0004} shadow-normalBias={0.02} />
            <primitive object={target} />
        </>
    );
}

// ---- touchable things ---------------------------------------------------------
// Every set has something to reach for. Hover lifts it a breath and the cursor turns; a click
// plays a soft sound, kicks an impulse the set can animate with, and runs onClick. Small things
// get an invisible hit box (`hit`: [w, h, d]) so they are easy to catch.

/** Opens a project's case study from inside the world. */
export const openCase = slug => window.dispatchEvent(new CustomEvent('journey:open', { detail: slug }));
/** Walks to a chapter. */
export const goTo = id => window.dispatchEvent(new CustomEvent('journey:goto', { detail: id }));

const hitMat = new THREE.MeshBasicMaterial({ visible: false });

export function Touchable({ children, onClick, onHover, state, lift = 0.05, grow = 0.03, sound = 'pop', hit, hitAt = [0, 0, 0], ...props }) {
    const outer = useRef();
    const inner = useRef();
    const own = useRef({ hover: 0, h: 0, kick: 0 });
    const st = state || own;
    const handlers = useMemo(() => ({
        onEnter: () => { st.current.hover = 1; onHover?.(true); },
        onLeave: () => { st.current.hover = 0; onHover?.(false); },
        onClick: e => { st.current.kick = 1; if (sound) play(sound); onClick?.(e); },
    }), [st, onClick, onHover, sound]);
    useHotspot(outer, handlers);
    useFrame((_, dt) => {
        const s = st.current;
        s.h += ((s.hover || 0) - (s.h || 0)) * (1 - Math.exp(-Math.min(dt, 0.05) * 10));
        s.kick = (s.kick || 0) * Math.exp(-Math.min(dt, 0.05) * 3.5);
        if (!inner.current) return;
        inner.current.position.y = s.h * lift + Math.sin(Math.min(1, s.kick) * Math.PI) * lift * 1.5;
        inner.current.scale.setScalar(1 + s.h * grow);
    });
    return (
        <group ref={outer} {...props}>
            <group ref={inner}>{children}</group>
            {hit && <mesh ref={el => { if (outer.current) outer.current.userData.hitProxy = el; }} material={hitMat} position={hitAt}><boxGeometry args={hit} /></mesh>}
        </group>
    );
}
