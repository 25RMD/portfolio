import { useCallback, useLayoutEffect, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import { useTexture } from '@react-three/drei';
import * as THREE from 'three';
import { play } from '../sound';
import {
    AtStop, mat, glow, Scatter, rng, localOf, pathSamples, InChapters, Bevel, canvasTexture,
    valueNoise, noiseNormalMap, mottledTexture, softSprite, Foliage, bladeGeometry, PoolPoint, PoolSpot, Touchable, openCase,
} from '../kit';
import { getStopU, journeyState, sample } from '../journey';

/* Chapters 2–5: Black Lotus, EE Wellness, Tomsu Foundation, Tracklearn.
   Local axes: +z ahead, +x his left (the side the dwell camera looks toward).

   Each one is a diorama: a tight set built where the dwell camera actually looks,
   lit like a stage, and left to fall away into fog and dark everywhere else.
   EE Wellness and Tracklearn share a camera that looks back past him toward +x/−z,
   so their sets sit in a frame turned to face it (see SET_A / SET_B below). */

const smooth = t => { t = Math.min(1, Math.max(0, t)); return t * t * (3 - 2 * t); };

function StonePath({ index, color = '#3a3a40', size = 0.9, spacing = 1.05, y = 0.04 }) {
    const items = useMemo(() => {
        const u0 = (getStopU(index - 1) + getStopU(index)) / 2;
        const u1 = getStopU(index) + 0.004;
        const r = rng(index * 13);
        return pathSamples(u0, u1, spacing).map(({ p, yaw }) => ({
            x: p.x + (r() - 0.5) * 0.2, y: p.y + y, z: p.z, ry: yaw + r(), s: [size * (0.9 + r() * 0.3), 0.12, size * (0.8 + r() * 0.3)],
        }));
    }, [index, size, spacing, y]);
    const geo = useMemo(() => {
        const g = new THREE.DodecahedronGeometry(0.55, 1);
        const p = g.attributes.position, r = rng(5);
        for (let i = 0; i < p.count; i++) {
            const y = p.getY(i);
            p.setY(i, y > 0 ? 0.5 : -0.5); // flat top and bottom, rounded worn edges
            p.setX(i, p.getX(i) * (0.92 + r() * 0.16));
        }
        g.computeVertexNormals();
        return g;
    }, []);
    return <InChapters from={index - 1} to={index}><Scatter geometry={geo} material={mat(color, { roughness: 0.92 })} items={items} /></InChapters>;
}

/** Drifting motes: fireflies, pollen, chalk dust. Soft round sprites, not squares. */
function Motes({ count = 80, box = [8, 3, 8], center = [0, 1.5, 0], color = '#ffd98f', size = 0.08, opacity = 1, speed = 0.15, seed = 9, additive = true }) {
    const ref = useRef();
    const { geo, base } = useMemo(() => {
        const g = new THREE.BufferGeometry();
        const r = rng(seed);
        const p = new Float32Array(count * 3);
        for (let i = 0; i < count; i++) p.set([center[0] + (r() - 0.5) * box[0], center[1] + (r() - 0.5) * box[1], center[2] + (r() - 0.5) * box[2]], i * 3);
        g.setAttribute('position', new THREE.BufferAttribute(p, 3));
        return { geo: g, base: p.slice() };
    }, [count, box, center, seed]);
    useFrame(({ clock }) => {
        if (!ref.current?.parent?.visible) return;
        const t = clock.elapsedTime * speed;
        const a = geo.attributes.position;
        for (let i = 0; i < count; i++) {
            a.array[i * 3] = base[i * 3] + Math.sin(t * 1.3 + i * 1.7) * 0.35;
            a.array[i * 3 + 1] = base[i * 3 + 1] + Math.sin(t * 0.9 + i * 0.7) * 0.25;
            a.array[i * 3 + 2] = base[i * 3 + 2] + Math.cos(t * 1.1 + i * 2.3) * 0.35;
        }
        a.needsUpdate = true;
    });
    return (
        <points ref={ref} geometry={geo}>
            <pointsMaterial map={softSprite()} color={color} size={size} transparent opacity={opacity} depthWrite={false}
                blending={additive ? THREE.AdditiveBlending : THREE.NormalBlending} toneMapped={false} />
        </points>
    );
}

/** Low banks of mist: big soft sprites sitting on the ground or the water. */
function Mist({ items, color = '#8fa0bf', opacity = 0.1 }) {
    const refs = useRef([]);
    const m = useMemo(() => new THREE.SpriteMaterial({ map: softSprite(), color, transparent: true, opacity, depthWrite: false, fog: true }), [color, opacity]);
    useFrame(({ clock }) => {
        const t = clock.elapsedTime;
        refs.current.forEach((s, i) => { if (s) s.position.x = items[i][0] + Math.sin(t * 0.05 + i) * 1.2; });
    });
    return items.map(([x, y, z, w, h], i) => (
        <sprite key={i} ref={el => (refs.current[i] = el)} material={m} position={[x, y, z]} scale={[w, h, 1]} />
    ));
}

// ---- Black Lotus: an obsidian lotus opening on a black pond -----------------

/* A real petal: tapered, cupped across its width, the tip lifting outwards,
   lacquer-black with a gilt edge that the core light catches. */
function petalGeometry() {
    const g = new THREE.PlaneGeometry(1, 1, 8, 16);
    const p = g.attributes.position;
    const col = new Float32Array(p.count * 3);
    const black = new THREE.Color('#060608'), gold = new THREE.Color('#c2913e');
    const c = new THREE.Color();
    for (let i = 0; i < p.count; i++) {
        const u = p.getX(i) + 0.5, v = p.getY(i) + 0.5;
        const width = Math.pow(Math.sin(Math.PI * (0.12 + v * 0.88)), 0.75) * (0.55 + v * 0.45);
        const across = (u - 0.5) * 2;
        const cup = (1 - across * across) * 0.16 * Math.sin(Math.PI * Math.min(1, v * 1.1));
        p.setXYZ(i, across * 0.5 * width, v, cup + v * v * 0.12);
        const edge = Math.max(Math.abs(across) * (0.3 + v * 0.7), Math.pow(v, 4));
        c.copy(black).lerp(gold, smooth((edge - 0.72) / 0.28));
        col.set([c.r, c.g, c.b], i * 3);
    }
    g.setAttribute('color', new THREE.BufferAttribute(col, 3));
    g.computeVertexNormals();
    return g;
}

const LOTUS_RINGS = [
    { n: 7, scale: [0.95, 1.35, 1], closed: 0.08, opened: 0.42, twist: 0.0 },
    { n: 9, scale: [1.15, 1.75, 1], closed: 0.2, opened: 0.95, twist: 0.35 },
    { n: 11, scale: [1.3, 1.9, 1.1], closed: 0.34, opened: 1.32, twist: 0.12 },
];

function Lotus({ open }) {
    const petal = useMemo(() => petalGeometry(), []);
    const petalMat = useMemo(() => new THREE.MeshPhysicalMaterial({
        vertexColors: true, roughness: 0.32, metalness: 0.55, clearcoat: 1, clearcoatRoughness: 0.12, side: THREE.DoubleSide,
    }), []);
    const tilts = useRef([]);
    useFrame(({ clock }) => {
        const o = open.current;
        let k = 0;
        LOTUS_RINGS.forEach((ring, ri) => {
            for (let i = 0; i < ring.n; i++, k++) {
                const g = tilts.current[k];
                if (g) g.rotation.x = ring.closed + (ring.opened - ring.closed) * o + Math.sin(clock.elapsedTime * 0.7 + k) * 0.015 * (ri + 1);
            }
        });
    });
    // a ring of gold stamens round the pod, each a hair-thin stem with a lit bead
    const filaments = useMemo(() => Array.from({ length: 26 }, (_, i) => {
        const a = (i / 26) * Math.PI * 2, h = 0.26 + (i % 3) * 0.04;
        return { x: Math.cos(a) * 0.25, y: 0.2, z: Math.sin(a) * 0.25, s: [1, h / 0.3, 1], h };
    }), []);
    const tips = useMemo(() => filaments.map(f => ({ x: f.x, y: 0.2 + f.h, z: f.z, s: 0.026 })), [filaments]);
    const seeds = useMemo(() => Array.from({ length: 9 }, (_, i) => {
        const a = (i / 8) * Math.PI * 2, d = i === 8 ? 0 : 0.1;
        return { x: Math.cos(a) * d, y: 0.455, z: Math.sin(a) * d, s: 0.035 };
    }), []);
    const fil = useMemo(() => new THREE.CylinderGeometry(0.005, 0.005, 0.3, 4).translate(0, 0.15, 0), []);
    const ball = useMemo(() => new THREE.SphereGeometry(1, 10, 8), []);
    let k = 0;
    return (
        <group>
            {LOTUS_RINGS.map((ring, ri) => Array.from({ length: ring.n }, (_, i) => {
                const idx = k++;
                return (
                    <group key={`${ri}-${i}`} rotation={[0, (i / ring.n) * Math.PI * 2 + ring.twist, 0]}>
                        <group position={[0, 0.1, 0.3 + ri * 0.09]} ref={el => (tilts.current[idx] = el)}>
                            <mesh geometry={petal} material={petalMat} scale={ring.scale} />
                        </group>
                    </group>
                );
            }))}
            {/* the seed pod and its ring of gold filaments */}
            <mesh material={mat('#a77a33', { metalness: 0.9, roughness: 0.3 })} position={[0, 0.32, 0]}><cylinderGeometry args={[0.2, 0.13, 0.26, 28]} /></mesh>
            <Scatter geometry={ball} material={glow('#ffd27a', 4)} items={seeds} />
            <Scatter geometry={fil} material={mat('#d6a64a', { metalness: 0.8, roughness: 0.35 })} items={filaments} />
            <Scatter geometry={ball} material={glow('#ffcf7a', 3)} items={tips} />
        </group>
    );
}

function FloatingCandles({ count = 11, seed = 21, center = [0, 0, 0], r0 = 2.6, r1 = 7 }) {
    const refs = useRef([]);
    const items = useMemo(() => {
        const r = rng(seed);
        return Array.from({ length: count }, (_, i) => {
            const a = (i / count) * Math.PI * 2 + r() * 0.5, d = r0 + r() * (r1 - r0);
            return { x: center[0] + Math.cos(a) * d, z: center[2] + Math.sin(a) * d, ph: r() * 6, s: 0.8 + r() * 0.4 };
        });
    }, [count, seed, center, r0, r1]);
    useFrame(({ clock }) => {
        const t = clock.elapsedTime;
        refs.current.forEach((g, i) => {
            if (!g) return;
            const it = items[i];
            g.position.y = 0.02 + Math.sin(t * 0.8 + it.ph) * 0.02;
            g.rotation.z = Math.sin(t * 0.6 + it.ph) * 0.04;
            g.children[2].scale.y = 1 + Math.sin(t * 9 + it.ph * 3) * 0.12;
        });
    });
    return items.map((it, i) => (
        <group key={i} ref={el => (refs.current[i] = el)} position={[it.x, 0.02, it.z]} scale={it.s}>
            <mesh material={mat('#1c2a20', { roughness: 0.6 })} rotation={[-Math.PI / 2, 0, it.ph]}><circleGeometry args={[0.22, 9, 0.3, Math.PI * 1.85]} /></mesh>
            <mesh material={mat('#efe6d2', { roughness: 0.5 })} position={[0, 0.07, 0]}><cylinderGeometry args={[0.055, 0.06, 0.14, 12]} /></mesh>
            <mesh material={glow('#ffbe6a', 6)} position={[0, 0.19, 0]} scale={[1, 1, 1]}><sphereGeometry args={[0.025, 8, 6]} /></mesh>
        </group>
    ));
}

export function BlackLotus() {
    const open = useRef(0);
    const bloom = useRef(0);
    const core = useRef();
    const touch = useRef({ hover: 0, h: 0, kick: 0 });
    const burst = useRef();
    useFrame(({ clock }) => {
        const l = localOf(2);
        open.current += (smooth((l - 0.25) / 0.45) - open.current) * 0.08;
        // a touch: the petals breathe wider and the heart of it flares, then settle
        const k = touch.current.kick || 0, h = touch.current.h || 0;
        bloom.current = open.current + k * 0.45 + h * 0.08;
        if (core.current) core.current.intensity = 5 + open.current * 16 + Math.sin(clock.elapsedTime * 2) * 0.6 + k * 40 + h * 6;
        if (burst.current) {
            burst.current.scale.setScalar(0.2 + (1 - k) * 4.5);
            burst.current.material.opacity = k > 0.02 ? k * 0.5 : 0;
        }
    });
    const ripples = useMemo(() => {
        const t = noiseNormalMap({ size: 256, octaves: [[8, 1], [21, 0.4]], strength: 8, seed: 31 });
        t.repeat.set(26, 26);
        return t;
    }, []);
    useFrame((_, dt) => { ripples.offset.x += dt * 0.004; ripples.offset.y += dt * 0.0025; });
    const pads = useMemo(() => {
        const r = rng(4);
        return Array.from({ length: 34 }, () => {
            const a = r() * Math.PI * 2, d = 2.2 + r() * 11;
            return { x: Math.cos(a) * d + 3.4, y: 0.015, z: Math.sin(a) * d + 5, ry: r() * 6, s: [0.45 + r() * 0.6, 1, 0.45 + r() * 0.6], color: r() < 0.5 ? '#16301f' : '#1d3b27' };
        }).filter(p => Math.abs(p.x) > 1.4 && !(p.x < 1.5 && p.z < 1));
    }, []);
    const padGeo = useMemo(() => new THREE.CylinderGeometry(1, 1, 0.025, 20, 1, false, 0.25, Math.PI * 1.88), []);
    const padMat = useMemo(() => new THREE.MeshStandardMaterial({ roughness: 0.45, metalness: 0.05 }), []);
    const buds = useMemo(() => pads.filter((_, i) => i % 5 === 0).map(p => ({ x: p.x + 0.2, y: 0.12, z: p.z - 0.1, s: [0.09, 0.2, 0.09] })), [pads]);
    const reeds = useMemo(() => {
        const r = rng(77);
        const out = [];
        const clump = (cx, cz, n, h) => {
            for (let i = 0; i < n; i++) {
                const x = cx + (r() - 0.5) * 1.6, z = cz + (r() - 0.5) * 1.6;
                out.push({ x, y: 0, z, rx: (r() - 0.5) * 0.35, rz: (r() - 0.5) * 0.35, ry: r() * 3, s: [1, h * (0.6 + r() * 0.6), 1], color: r() < 0.6 ? '#1a241a' : '#2a3320' });
            }
        };
        clump(9, 13, 40, 2.2); clump(13, 9, 36, 2.6); clump(6, 16, 30, 1.8); clump(-2.6, 4.5, 26, 1.6); clump(-3.2, 7.5, 22, 2.0); clump(15, 3, 30, 2.4);
        return out;
    }, []);
    const budGeo = useMemo(() => new THREE.SphereGeometry(1, 8, 6), []);
    const reedGeo = useMemo(() => new THREE.ConeGeometry(0.018, 1, 3).translate(0, 0.5, 0), []);
    const reedMat = useMemo(() => new THREE.MeshStandardMaterial({ roughness: 0.8 }), []);
    return (
        <>
            <StonePath index={2} color="#1d1d22" />
            <AtStop index={2}>
                {/* the pond: black glass with a slow ripple, so the lights break into glints */}
                <mesh position={[0, -0.02, 0]} rotation={[-Math.PI / 2, 0, 0]}>
                    <circleGeometry args={[34, 64]} />
                    <meshStandardMaterial color="#020306" roughness={0.16} metalness={0.7} normalMap={ripples} normalScale={[0.22, 0.22]} />
                </mesh>
                <Scatter geometry={padGeo} material={padMat} items={pads} />
                <Scatter geometry={budGeo} material={mat('#e9c9cf', { roughness: 0.5 })} items={buds} />
                <Scatter geometry={reedGeo} material={reedMat} items={reeds} />
                <group position={[3.4, 0, 5]} scale={1.3}>
                    <Touchable state={touch} lift={0.03} grow={0.02} sound="bloom" hit={[2.4, 1.2, 2.4]} hitAt={[0, 0.5, 0]}>
                        <Lotus open={bloom} />
                    </Touchable>
                    {/* the ring of light a touch sends across the water */}
                    <mesh ref={burst} position={[0, 0.05, 0]} rotation={[-Math.PI / 2, 0, 0]}>
                        <ringGeometry args={[0.92, 1, 64]} />
                        <meshBasicMaterial color="#ffd9a0" transparent opacity={0} depthWrite={false} blending={THREE.AdditiveBlending} toneMapped={false} />
                    </mesh>
                    <PoolPoint ref={core} color="#ffbf73" intensity={8} distance={14} decay={1.6} position={[0, 1.1, 0]} />
                    {/* a lacquered dais under the water line */}
                    <mesh material={mat('#0b0b0e', { metalness: 0.7, roughness: 0.25 })} position={[0, 0.03, 0]}><cylinderGeometry args={[1.5, 1.7, 0.08, 40]} /></mesh>
                    <mesh material={mat('#a77a33', { metalness: 0.9, roughness: 0.3 })} position={[0, 0.075, 0]} rotation={[-Math.PI / 2, 0, 0]}><ringGeometry args={[1.42, 1.5, 48]} /></mesh>
                </group>
                <FloatingCandles center={[3.4, 0, 5]} />
                <PoolPoint color="#ffb060" intensity={3} distance={9} decay={1.8} position={[6.5, 0.6, 9]} />
                <Motes count={90} box={[18, 3.2, 18]} center={[5, 1.6, 8]} size={0.09} speed={0.12} />
                <Mist items={[[2, 0.35, 10, 14, 1.4], [10, 0.4, 12, 16, 1.6], [12, 0.3, 4, 12, 1.2], [-2, 0.3, 9, 10, 1.1], [6, 0.5, 18, 20, 2]]} />
                {/* the moon, and its long broken reflection */}
                <mesh position={[30, 22, 60]}>
                    <circleGeometry args={[4, 40]} />
                    <meshBasicMaterial color="#f4f1e6" fog={false} toneMapped={false} />
                </mesh>
            </AtStop>
        </>
    );
}

// ---- EE Wellness: a walled garden at dawn, a moon gate onto the sunrise ------

// The shared dwell camera (front3q) looks from (−2.4, 1.6, 4.2) toward (0.8, 1.35, 0.6):
// SET_A puts a frame 14m down that line, its +z facing the camera and +x running to screen right.
const SET_A = { pos: [6.9, 0, -6.26], ry: -0.726 };

function paverTexture() {
    return mottledTexture({
        base: '#d4bd99', tones: ['#e6d3b3', '#b89c76', '#cdb08a', '#f0e2c8'], seed: 41, blobs: 500, min: 4, max: 30,
        draw: (x, w, h, r) => {
            // sandstone slabs in a running bond, grout lines and the odd chipped corner
            const rows = 6, rh = h / rows;
            x.strokeStyle = 'rgba(92,72,48,0.55)';
            x.lineWidth = 3;
            for (let j = 0; j < rows; j++) {
                const cols = 3, cw = w / cols, off = (j % 2) * cw * 0.5;
                for (let i = -1; i <= cols; i++) {
                    const x0 = i * cw + off;
                    x.fillStyle = `rgba(${r() < 0.5 ? '255,240,215' : '120,90,60'},${0.04 + r() * 0.06})`;
                    x.fillRect(x0 + 2, j * rh + 2, cw - 4, rh - 4);
                    x.strokeRect(x0, j * rh, cw, rh);
                }
            }
        },
    });
}

function plasterTexture(base, tones, seed) {
    return mottledTexture({ base, tones, seed, blobs: 900, min: 8, max: 70, alpha: [0.05, 0.14] });
}

/** A wall with a round moon gate and two arched niches cut through it. Front face at z = 0. */
function useGateWall({ width, left, height, gate, niches, depth = 0.45 }) {
    return useMemo(() => {
        const s = new THREE.Shape();
        s.moveTo(left, 0);
        s.lineTo(left + width, 0);
        s.lineTo(left + width, height);
        s.lineTo(left, height);
        s.lineTo(left, 0);
        const g = new THREE.Path();
        g.absarc(gate.x, gate.y, gate.r, 0, Math.PI * 2, true);
        s.holes.push(g);
        niches.forEach(n => {
            const h = new THREE.Path();
            const hw = n.w / 2;
            h.moveTo(n.x - hw, n.y0);
            h.lineTo(n.x - hw, n.y1);
            h.absarc(n.x, n.y1, hw, Math.PI, 0, true);
            h.lineTo(n.x + hw, n.y0);
            h.lineTo(n.x - hw, n.y0);
            s.holes.push(h);
        });
        const geo = new THREE.ExtrudeGeometry(s, { depth, bevelEnabled: true, bevelSize: 0.03, bevelThickness: 0.03, bevelSegments: 2, curveSegments: 40 });
        geo.translate(0, 0, -depth);
        return geo;
    }, [width, left, height, gate, niches, depth]);
}

/* A palm that looks grown: a tapered, ringed trunk on a lazy curve and a crown of
   fronds, each a midrib of drooping leaflets. */
function frondGeometry(len = 2.8, n = 26) {
    const pos = [];
    const pt = t => new THREE.Vector3(0, Math.sin(t * Math.PI * 0.8) * len * 0.26 - t * t * len * 0.3, t * len);
    for (let i = 0; i < n; i++) {
        const t = (i + 0.5) / n;
        const p = pt(t);
        const L = 0.8 * Math.sin(Math.PI * Math.min(1, 0.1 + t)) * (1 - t * 0.35) + 0.1;
        for (const side of [-1, 1]) {
            const tip = p.clone().add(new THREE.Vector3(side * L, -L * 0.55, L * 0.3));
            const w = 0.05;
            pos.push(p.x, p.y + w, p.z - w, p.x, p.y - w * 0.4, p.z + w, tip.x, tip.y, tip.z);
        }
    }
    // the midrib
    for (let i = 0; i < 12; i++) {
        const a = pt(i / 12), b = pt((i + 1) / 12);
        pos.push(a.x - 0.03, a.y, a.z, a.x + 0.03, a.y, a.z, b.x, b.y, b.z);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.computeVertexNormals();
    return g;
}

function trunkRings() {
    const t = canvasTexture(64, 256, (x, w, h) => {
        x.fillStyle = '#7d6550';
        x.fillRect(0, 0, w, h);
        for (let y = 0; y < h; y += 9) {
            x.fillStyle = 'rgba(40,28,18,0.55)';
            x.fillRect(0, y, w, 2);
            x.fillStyle = 'rgba(190,165,130,0.25)';
            x.fillRect(0, y + 3, w, 3);
        }
    });
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.repeat.set(2, 3);
    return t;
}

export function Palm({ position, lean = [0.6, 0.2], height = 5.5, rot = 0, fronds = 13, seed = 1, scale = 1 }) {
    const { trunk, crown, top } = useMemo(() => {
        const curve = new THREE.CatmullRomCurve3([
            new THREE.Vector3(0, 0, 0),
            new THREE.Vector3(lean[0] * 0.3, height * 0.35, lean[1] * 0.3),
            new THREE.Vector3(lean[0] * 0.75, height * 0.7, lean[1] * 0.75),
            new THREE.Vector3(lean[0], height, lean[1]),
        ]);
        const g = new THREE.TubeGeometry(curve, 24, 0.17, 10, false);
        // taper it, and swell the foot
        const p = g.attributes.position;
        const c = new THREE.Vector3();
        for (let i = 0; i < p.count; i++) {
            const ring = Math.floor(i / 11), t = ring / 24;
            curve.getPoint(t, c);
            const k = (1 - t * 0.38) * (1 + Math.pow(1 - t, 8) * 0.6);
            p.setXYZ(i, c.x + (p.getX(i) - c.x) * k, c.y + (p.getY(i) - c.y) * k, c.z + (p.getZ(i) - c.z) * k);
        }
        g.computeVertexNormals();
        const r = rng(seed);
        const items = Array.from({ length: fronds }, (_, i) => ({
            x: 0, y: 0, z: 0, ry: (i / fronds) * Math.PI * 2 + r() * 0.3, rx: -0.25 + r() * 0.5 - (i % 3 === 0 ? 0.5 : 0), order: 'YXZ', s: 0.8 + r() * 0.35,
        }));
        return { trunk: g, crown: items, top: curve.getPoint(1) };
    }, [lean, height, fronds, seed]);
    const frond = useMemo(() => frondGeometry(), []);
    const rings = useMemo(() => trunkRings(), []);
    const frondMat = useMemo(() => new THREE.MeshStandardMaterial({ color: '#3b6b37', roughness: 0.6, side: THREE.DoubleSide }), []);
    return (
        <group position={position} rotation={[0, rot, 0]} scale={scale}>
            <mesh geometry={trunk}><meshStandardMaterial map={rings} roughness={0.9} /></mesh>
            <group position={top}>
                <Scatter geometry={frond} material={frondMat} items={crown} />
                {[0, 1, 2, 3].map(i => (
                    <mesh key={i} material={mat('#5a4628', { roughness: 0.5 })} position={[Math.cos(i * 1.7) * 0.2, -0.25, Math.sin(i * 1.7) * 0.2]}><sphereGeometry args={[0.13, 10, 8]} /></mesh>
                ))}
            </group>
        </group>
    );
}

function TerracottaPot({ position, scale = 1, seed = 3 }) {
    const geo = useMemo(() => {
        const pts = [[0, 0], [0.26, 0], [0.3, 0.05], [0.36, 0.45], [0.42, 0.52], [0.43, 0.6], [0.38, 0.6], [0.36, 0.55], [0, 0.55]].map(([x, y]) => new THREE.Vector2(x, y));
        return new THREE.LatheGeometry(pts, 28);
    }, []);
    const clusters = useMemo(() => [{ x: 0, y: 0.75, z: 0, r: 0.45 }, { x: 0.15, y: 1.05, z: 0.05, r: 0.35, n: 0.6 }], []);
    return (
        <group position={position} scale={scale}>
            <mesh geometry={geo} material={mat('#b4643e', { roughness: 0.85 })} />
            <Foliage clusters={clusters} per={90} len={0.5} wid={0.12} seed={seed} colors={['#2e5c34', '#3f7a43', '#4f9150']} />
        </group>
    );
}

function PhoneNiche({ x, image, y0 = 0.4 }) {
    const tex = useTexture(image);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = 8;
    const h = 2.35, w = h * (9 / 19.5);
    return (
        <group position={[x, y0, 0]}>
            {/* the recess behind the opening, a warmer plaster that catches the uplight */}
            <mesh material={mat('#a5603f', { roughness: 0.95 })} position={[0, 1.6, -0.62]}><Bevel args={[1.9, 3.6, 0.1]} /></mesh>
            {/* the phone: a slim black slab on a little brass stand. Tap it to open the case study */}
            <Touchable position={[0, 0.2, -0.3]} lift={0.05} grow={0.02} sound="click" onClick={() => openCase('ee-wellness')} hit={[w + 0.3, h + 0.3, 0.3]} hitAt={[0, h / 2 + 0.1, 0]}>
                <mesh material={mat('#111114', { roughness: 0.25, metalness: 0.4 })} position={[0, h / 2 + 0.1, 0]}><Bevel args={[w + 0.1, h + 0.1, 0.07]} /></mesh>
                <mesh position={[0, h / 2 + 0.1, 0.037]}>
                    <planeGeometry args={[w, h]} />
                    <meshBasicMaterial map={tex} toneMapped={false} />
                </mesh>
                <mesh material={mat('#b08a4a', { metalness: 0.9, roughness: 0.3 })} position={[0, 0.03, 0.05]}><Bevel args={[0.6, 0.06, 0.3]} /></mesh>
            </Touchable>
            {/* uplight strip in the sill */}
            <mesh material={glow('#ffcf96', 2.4)} position={[0, 0.03, -0.12]}><Bevel args={[1.3, 0.03, 0.06]} /></mesh>
            <PoolPoint color="#ffc88a" intensity={2.2} distance={3.2} decay={1.6} position={[0, 0.5, 0.1]} />
        </group>
    );
}

/** One water flower: tap it and it spins, bobs and sends a ring across the pool. */
function Flower({ x, z, s = 1 }) {
    const spin = useRef();
    const ring = useRef();
    const touch = useRef({ hover: 0, h: 0, kick: 0 });
    const ph = useMemo(() => x * 3.1 + z, [x, z]);
    const petals = useMemo(() => Array.from({ length: 5 }, (_, i) => {
        const a = (i / 5) * Math.PI * 2;
        return { x: Math.cos(a) * 0.07 * s, y: 0, z: Math.sin(a) * 0.07 * s, ry: -a, s: [0.09 * s, 0.015, 0.05 * s] };
    }), [s]);
    const ringMat = useMemo(() => new THREE.MeshBasicMaterial({ color: '#fff4e2', transparent: true, opacity: 0, depthWrite: false, toneMapped: false }), []);
    useFrame(({ clock }, dt) => {
        const k = touch.current.kick || 0;
        if (spin.current) {
            spin.current.rotation.y += Math.min(dt, 0.05) * (0.15 + k * 9);
            spin.current.position.y = Math.sin(clock.elapsedTime * 0.9 + ph) * 0.008 + k * 0.05;
        }
        if (ring.current) {
            ring.current.scale.setScalar(0.15 + (1 - k) * 1.4);
            ringMat.opacity = k > 0.02 ? k * 0.55 : 0;
        }
    });
    return (
        <Touchable state={touch} position={[x, 0.1, z]} lift={0.02} grow={0.15} sound="drop" hit={[0.42, 0.25, 0.42]}>
            <group ref={spin}>
                <Scatter geometry={flowerGeo} material={mat('#fff7ea', { roughness: 0.5 })} items={petals} />
                <mesh geometry={flowerGeo} material={mat('#f5c64a', { roughness: 0.5 })} position={[0, 0.005, 0]} scale={0.025} />
            </group>
            <mesh ref={ring} material={ringMat} position={[0, -0.015, 0]} rotation={[-Math.PI / 2, 0, 0]}><ringGeometry args={[0.92, 1, 48]} /></mesh>
        </Touchable>
    );
}
const flowerGeo = new THREE.SphereGeometry(1, 10, 6);

function FloatingFlowers({ items }) {
    return items.map(([x, z, s = 1], i) => <Flower key={i} x={x} z={z} s={s} />);
}

export function EEWellness({ appImages }) {
    const [a, b] = appImages;
    const pavers = useMemo(() => { const t = paverTexture(); t.repeat.set(5, 5); return t; }, []);
    const plaster = useMemo(() => { const t = plasterTexture('#a9603d', ['#c98258', '#8e4a2e', '#d39a70', '#7d4128'], 51); t.repeat.set(0.22, 0.22); return t; }, []);
    const plasterN = useMemo(() => { const t = noiseNormalMap({ size: 256, octaves: [[9, 1], [27, 0.4]], strength: 5, seed: 52 }); t.repeat.set(0.3, 0.3); return t; }, []);
    const water = useMemo(() => { const t = noiseNormalMap({ size: 256, octaves: [[7, 1], [19, 0.4]], strength: 9, seed: 53 }); t.repeat.set(1.5, 4); return t; }, []);
    useFrame((_, dt) => { water.offset.y += dt * 0.01; });
    const gate = useMemo(() => ({ x: -1.2, y: 2.15, r: 1.85 }), []);
    const niches = useMemo(() => [{ x: 2.6, y0: 0.4, y1: 3.0, w: 1.7 }, { x: 5.0, y0: 0.4, y1: 3.0, w: 1.7 }], []);
    const wall = useGateWall({ width: 14.7, left: -7.2, height: 4.6, gate, niches });
    const poolLen = 5, poolW = 2.4, poolZ = 1.2; // its near end stops short of the path
    const beds = useMemo(() => {
        const r = rng(61);
        const out = [];
        const bed = (x0, x1, z0, z1, n, rad) => { for (let i = 0; i < n; i++) out.push({ x: x0 + r() * (x1 - x0), y: rad * 0.5, z: z0 + r() * (z1 - z0), r: rad * (0.7 + r() * 0.6) }); };
        bed(-7, -3.6, 0.35, 0.9, 9, 0.7);
        bed(6.3, 7.4, 0.35, 0.9, 3, 0.7);
        bed(3.4, 4.2, 0.4, 0.8, 2, 0.5);
        // low planting along the pool's far sides
        bed(-4.2, -2.9, 2, 4.2, 3, 0.45);
        bed(0.5, 1.6, 2, 6.2, 5, 0.45);
        return out;
    }, []);
    const flowers = useMemo(() => [[-1.6, 2.6], [-0.6, 3.9, 1.2], [-1.9, 5.2], [-0.9, 1.8, 0.9], [-0.4, 5.8]], []);
    // where the sunrise has to sit to be seen through the gate from the dwell camera (wall-frame (0, 1.6, 14))
    const sunPos = useMemo(() => {
        const cam = new THREE.Vector3(0, 1.6, 14);
        const through = new THREE.Vector3(gate.x, gate.y, 0).sub(cam).normalize();
        return cam.addScaledVector(through, 90).toArray();
    }, [gate]);
    // a low sun behind the wall, aimed through the gate: the ring throws a disc of light round his feet
    const gateSun = useMemo(() => ({ at: [gate.x - 1.0, 3.4, -13], to: [gate.x + 0.2, 0.6, 9.3] }), [gate]); // through the ring and onto him: a rim of sunrise
    const sunLight = useRef();
    const sunTarget = useRef();
    useLayoutEffect(() => { if (sunLight.current && sunTarget.current) sunLight.current.target = sunTarget.current; }, []);
    const sunColor = useMemo(() => new THREE.Color('#ffd9a0').multiplyScalar(1.6), []);
    return (
        <>
            <StonePath index={3} color="#c9b59a" size={1.0} />
            <AtStop index={3}>
                <group position={SET_A.pos} rotation={[0, SET_A.ry, 0]}>
                    {/* sandstone court */}
                    <mesh position={[0, 0, 7]} rotation={[-Math.PI / 2, 0, 0]}>
                        <planeGeometry args={[30, 24]} />
                        <meshStandardMaterial map={pavers} roughness={0.85} />
                    </mesh>
                    {/* the wall: limewash over render, a moon gate, two lit niches */}
                    <mesh geometry={wall}>
                        <meshStandardMaterial map={plaster} normalMap={plasterN} normalScale={[0.6, 0.6]} roughness={0.95} />
                    </mesh>
                    <mesh material={mat('#e2cfb2', { roughness: 0.8 })} position={[0.15, 4.66, -0.22]}><Bevel args={[15.1, 0.14, 0.7]} /></mesh>
                    <mesh material={mat('#d8c3a2', { roughness: 0.85 })} position={[0.15, 0.09, 0.12]}><Bevel args={[14.9, 0.18, 0.3]} /></mesh>
                    {/* the gate's stone ring */}
                    <mesh material={mat('#e6d6bc', { roughness: 0.8 })} position={[gate.x, gate.y, 0.02]}><torusGeometry args={[gate.r + 0.06, 0.09, 12, 64]} /></mesh>
                    <mesh material={mat('#d8c3a2', { roughness: 0.85 })} position={[gate.x, 0.15, -0.22]}><Bevel args={[1.6, 0.3, 0.8]} /></mesh>
                    <PhoneNiche x={niches[0].x} image={a} />
                    <PhoneNiche x={niches[1].x} image={b} />

                    {/* beyond the gate: the sunrise, and the light it throws through */}
                    <mesh position={sunPos}>
                        <circleGeometry args={[5, 48]} />
                        <meshBasicMaterial color={sunColor} fog={false} toneMapped={false} />
                    </mesh>
                    <object3D ref={sunTarget} position={gateSun.to} />
                    <PoolSpot ref={sunLight} position={gateSun.at} color="#ffc98a" intensity={70} distance={30} decay={1}
                        angle={0.13} penumbra={0.3} />

                    {/* the reflecting pool on the gate's axis */}
                    <group position={[gate.x, 0, poolZ + poolLen / 2]}>
                        <mesh material={mat('#e6d8c0', { roughness: 0.75 })} position={[-poolW / 2 - 0.17, 0.09, 0]}><Bevel args={[0.34, 0.18, poolLen + 0.68]} /></mesh>
                        <mesh material={mat('#e6d8c0', { roughness: 0.75 })} position={[poolW / 2 + 0.17, 0.09, 0]}><Bevel args={[0.34, 0.18, poolLen + 0.68]} /></mesh>
                        <mesh material={mat('#e6d8c0', { roughness: 0.75 })} position={[0, 0.09, -poolLen / 2 - 0.17]}><Bevel args={[poolW, 0.18, 0.34]} /></mesh>
                        <mesh material={mat('#e6d8c0', { roughness: 0.75 })} position={[0, 0.09, poolLen / 2 + 0.17]}><Bevel args={[poolW, 0.18, 0.34]} /></mesh>
                        <mesh position={[0, 0.08, 0]} rotation={[-Math.PI / 2, 0, 0]}>
                            <planeGeometry args={[poolW, poolLen]} />
                            <meshStandardMaterial color="#1f5552" roughness={0.04} metalness={0.6} normalMap={water} normalScale={[0.2, 0.2]} />
                        </mesh>
                    </group>
                    <group position={[0, 0, 0]}>
                        <FloatingFlowers items={flowers} />
                    </group>

                    {/* planting */}
                    <Foliage clusters={beds} per={60} len={0.42} wid={0.12} seed={62} />
                    <TerracottaPot position={[gate.x - 2.4, 0, 0.9]} scale={1.3} seed={63} />
                    <TerracottaPot position={[gate.x + 2.25, 0, 0.9]} scale={1.1} seed={64} />
                    <TerracottaPot position={[6.6, 0, 1.6]} scale={1.5} seed={65} />
                    <Palm position={[-4.8, 0, -3]} height={7.2} lean={[0.8, -0.3]} seed={66} />
                    <Palm position={[3.6, 0, -2.6]} height={6.2} lean={[-0.5, 0.2]} rot={1.2} seed={67} />
                    <Palm position={[2.6, 0, 7.4]} height={6.4} lean={[0.9, 0.5]} rot={2.3} seed={68} />

                    <Motes count={70} box={[10, 3, 8]} center={[gate.x, 1.6, 4]} color="#ffe2b8" size={0.05} opacity={0.8} speed={0.08} seed={69} />
                    <Mist items={[[gate.x, 0.4, 4, 5, 1], [gate.x + 2, 0.35, 2, 6, 0.9]]} color="#fff0dc" opacity={0.12} />
                </group>
            </AtStop>
        </>
    );
}

// ---- Tomsu Foundation: a carved relief of West Africa on a table in the savannah ----

// Simplified outline (longitude, latitude), coast and a northern edge at the Sahel.
const WEST_AFRICA = [[-17.4, 14.7], [-16.5, 17], [-6, 17.5], [4, 17], [13, 15], [14.5, 13], [14, 10], [12.5, 8], [9.8, 6.5], [8.6, 4.6], [6, 4.3], [4.5, 6], [3.4, 6.4], [2.4, 6.4], [1.2, 6.1], [-0.2, 5.6], [-2, 4.8], [-4, 5.3], [-7.5, 4.4], [-10.8, 6.3], [-13.2, 8.5], [-13.7, 9.5], [-15, 11], [-16.7, 12.5]];
const CAPITALS = [[-17.4, 14.7], [-16.6, 13.5], [-15.6, 11.9], [-13.7, 9.5], [-13.2, 8.5], [-10.8, 6.3], [-4.0, 5.3], [-0.2, 5.6], [1.2, 6.1], [2.6, 6.5], [7.5, 9.1], [2.1, 13.5], [-1.5, 12.4], [-8.0, 12.6]];
const LAGOS = [3.4, 6.5];

const LON0 = -18.5, LON1 = 15.5, LAT0 = 3, LAT1 = 18.5, SCALE = 0.52;
const toMap = (lon, lat) => [(lon - (LON0 + LON1) / 2) * SCALE, (lat - (LAT0 + LAT1) / 2) * SCALE];
const MAP_W = (LON1 - LON0) * SCALE, MAP_D = (LAT1 - LAT0) * SCALE;

// The coastline, filled once into a mask at 0.05° a pixel. A polygon test for every sample (nine per
// vertex of the relief) was most of this set's load time.
let landMask;
function landAt(lon, lat) {
    if (!landMask) {
        const W = 680, H = 310;
        const c = document.createElement('canvas');
        c.width = W;
        c.height = H;
        const x = c.getContext('2d', { willReadFrequently: true });
        x.fillStyle = '#fff';
        x.beginPath();
        WEST_AFRICA.forEach(([lo, la], i) => {
            const px = (lo - LON0) / (LON1 - LON0) * W, py = (la - LAT0) / (LAT1 - LAT0) * H;
            if (i) x.lineTo(px, py); else x.moveTo(px, py);
        });
        x.closePath();
        x.fill();
        const d = x.getImageData(0, 0, W, H).data;
        const m = new Uint8Array(W * H);
        for (let i = 0; i < m.length; i++) m[i] = d[i * 4] > 127 ? 1 : 0;
        landMask = { W, H, m };
    }
    const { W, H, m } = landMask;
    const px = Math.floor((lon - LON0) / (LON1 - LON0) * W), py = Math.floor((lat - LAT0) / (LAT1 - LAT0) * H);
    return px < 0 || py < 0 || px >= W || py >= H ? 0 : m[py * W + px];
}
const reliefNoise = [valueNoise(9, 3), valueNoise(23, 5)];
/** Carved height at a longitude/latitude, and how far inland it is (0 at the coast). */
function reliefAt(lon, lat) {
    let ring = 0;
    for (let k = 0; k < 8; k++) ring += landAt(lon + Math.cos(k * 0.785) * 0.7, lat + Math.sin(k * 0.785) * 0.7);
    ring /= 8;
    const land = landAt(lon, lat);
    const u = (lon - LON0) / (LON1 - LON0), v = (lat - LAT0) / (LAT1 - LAT0);
    const hills = Math.pow(reliefNoise[0](u, v), 2) * 0.55 + reliefNoise[1](u, v) * 0.08;
    const plateau = Math.max(0, Math.sin(lon * 0.45 + 1) * Math.cos((lat - 9) * 0.35)) * 0.18; // Jos, Fouta Djallon
    const h = land ? 0.06 + ring * (0.08 + hills + plateau) : -0.04 - (1 - ring) * 0.08;
    return { h, ring, land, hills };
}

// The Niger, and the Benue joining it at Lokoja: carved in as channels of blue.
const RIVERS = [
    [[-10.5, 9.1], [-9.2, 11.2], [-8.0, 12.6], [-6.2, 13.6], [-4.2, 14.5], [-3.0, 16.4], [-0.6, 16.3], [1.0, 14.9], [2.1, 13.5], [3.6, 11.7], [4.8, 9.6], [6.0, 8.6], [6.7, 7.8], [6.5, 6.0], [6.0, 4.9]],
    [[6.7, 7.8], [7.8, 7.9], [8.5, 7.7], [9.8, 8.4], [11.2, 9.0], [12.5, 9.2]],
];

function useReliefGeometry() {
    return useMemo(() => {
        const g = new THREE.PlaneGeometry(MAP_W, MAP_D, 200, 92);
        g.rotateX(-Math.PI / 2);
        const pos = g.attributes.position;
        const col = new Float32Array(pos.count * 3);
        const c = new THREE.Color();
        const forest = new THREE.Color('#1d4626'), savanna = new THREE.Color('#5f6b2c'), sahel = new THREE.Color('#b8874a'), sand = new THREE.Color('#d6b77d');
        const shelf = new THREE.Color('#1c6a88'), deep = new THREE.Color('#0a2638');
        const ridge = new THREE.Color('#e9d6a8');
        for (let i = 0; i < pos.count; i++) {
            const x = pos.getX(i), z = pos.getZ(i);
            const lon = x / SCALE + (LON0 + LON1) / 2;
            const lat = -z / SCALE + (LAT0 + LAT1) / 2;
            const { h, ring, land, hills } = reliefAt(lon, lat);
            if (land) {
                // rainforest on the coast, savanna, then the Sahel; high ground paler
                c.copy(forest).lerp(savanna, smooth((lat - 6.2) / 3.5)).lerp(sahel, smooth((lat - 9.5) / 5));
                c.lerp(ridge, smooth((hills - 0.18) / 0.3) * 0.6);
                c.lerp(sand, (1 - ring) * 0.45);
            } else {
                c.copy(shelf).lerp(deep, 1 - ring);
            }
            pos.setY(i, h);
            col.set([c.r, c.g, c.b], i * 3);
        }
        g.computeVertexNormals();
        // bake a little hillshade into the colours so the relief reads from far away
        const nrm = g.attributes.normal;
        const L = new THREE.Vector3(-0.5, 0.8, -0.35).normalize();
        for (let i = 0; i < pos.count; i++) {
            const d = nrm.getX(i) * L.x + nrm.getY(i) * L.y + nrm.getZ(i) * L.z;
            const k = 0.5 + Math.max(0, d) * 0.75;
            col[i * 3] *= k; col[i * 3 + 1] *= k; col[i * 3 + 2] *= k;
        }
        g.setAttribute('color', new THREE.BufferAttribute(col, 3));
        return g;
    }, []);
}

function Rivers() {
    const tubes = useMemo(() => RIVERS.map(r => {
        const pts = [];
        for (let i = 0; i < r.length - 1; i++) {
            for (let k = 0; k < 6; k++) {
                const t = k / 6;
                const lon = r[i][0] + (r[i + 1][0] - r[i][0]) * t, lat = r[i][1] + (r[i + 1][1] - r[i][1]) * t;
                const [x, z] = toMap(lon, lat);
                pts.push(new THREE.Vector3(x, reliefAt(lon, lat).h + 0.015, -z));
            }
        }
        const [x, z] = toMap(...r[r.length - 1]);
        pts.push(new THREE.Vector3(x, 0, -z));
        return new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), pts.length * 3, 0.05, 5, false);
    }), []);
    return tubes.map((g, i) => <mesh key={i} geometry={g} material={mat('#3f8fb8', { roughness: 0.2, metalness: 0.3 })} />);
}

// clicking Lagos replays the threads: the clock time of the last click
const reach = { at: -100 };

function Pin({ lon, lat, i, lagos = false }) {
    const ref = useRef();
    const head = useRef();
    const touch = useRef({ hover: 0, h: 0, kick: 0 });
    const [x, z] = toMap(lon, lat);
    useFrame(() => {
        const l = localOf(4);
        const t = smooth((l - 0.2 - i * 0.025) / 0.25);
        if (ref.current) ref.current.scale.set(1, Math.max(0.001, t), 1);
        if (head.current) head.current.scale.setScalar(1 + (touch.current.h || 0) * 0.6 + (touch.current.kick || 0) * 0.5);
    });
    const h = lagos ? 1.9 : 1.2;
    const onClick = useMemo(() => (lagos ? () => { reach.at = performance.now() / 1000; } : null), [lagos]);
    return (
        <group position={[x, 0.18, -z]} ref={ref}>
            <Touchable state={touch} lift={0.5} grow={0} sound={lagos ? 'bloom' : 'pop'} onClick={onClick} hit={[0.7, h + 0.6, 0.7]} hitAt={[0, h / 2 + 0.2, 0]}>
                <mesh material={mat('#c9a35a', { metalness: 0.9, roughness: 0.3 })} position={[0, h / 2, 0]}><cylinderGeometry args={[0.04, 0.04, h, 6]} /></mesh>
                <mesh ref={head} material={glow(lagos ? '#ffffff' : '#ffd08a', lagos ? 4 : 2.2)} position={[0, h + 0.06, 0]}><sphereGeometry args={[lagos ? 0.26 : 0.16, 14, 10]} /></mesh>
            </Touchable>
        </group>
    );
}

/** Threads of light from Lagos out to the places the foundation reaches. */
function Reach() {
    const mats = useRef([]);
    const arcs = useMemo(() => {
        const [lx, lz] = toMap(...LAGOS);
        const from = new THREE.Vector3(lx, 2.14, -lz);
        return CAPITALS.filter(c => c[0] !== LAGOS[0]).map(([lon, lat]) => {
            const [x, z] = toMap(lon, lat);
            const to = new THREE.Vector3(x, 1.44, -z);
            const mid = from.clone().lerp(to, 0.5);
            mid.y += 0.5 + from.distanceTo(to) * 0.18;
            const curve = new THREE.QuadraticBezierCurve3(from, mid, to);
            return new THREE.TubeGeometry(curve, 32, 0.045, 5, false);
        });
    }, []);
    useFrame(({ clock }) => {
        const l = localOf(4);
        const since = performance.now() / 1000 - reach.at;
        arcs.forEach((g, i) => {
            // scrolling draws them once; a click on Lagos draws them out again, one after another
            const t = since < 3 ? smooth((since - i * 0.06) / 0.9) : smooth((l - 0.45 - i * 0.02) / 0.3);
            g.setDrawRange(0, Math.floor(g.index.count * t / 3) * 3);
            const m = mats.current[i];
            if (m) m.emissiveIntensity = 1.6 + Math.sin(clock.elapsedTime * 2 + i) * 0.4 + (since < 3 ? Math.max(0, 1 - since / 3) * 2.5 : 0);
        });
    });
    return arcs.map((g, i) => (
        <mesh key={i} geometry={g}>
            <meshStandardMaterial ref={el => (mats.current[i] = el)} color="#ffd08a" emissive="#ffb85a" emissiveIntensity={1.8} toneMapped={false} />
        </mesh>
    ));
}

function Acacia({ position, s = 1, seed = 1, rot = 0 }) {
    const { branches, canopy } = useMemo(() => {
        const r = rng(seed);
        const br = [];
        const cn = [];
        for (let i = 0; i < 4; i++) {
            const a = (i / 4) * Math.PI * 2 + r();
            const out = 1.1 + r() * 0.9;
            const top = new THREE.Vector3(Math.cos(a) * out, 3.0 + r() * 0.5, Math.sin(a) * out);
            const curve = new THREE.QuadraticBezierCurve3(new THREE.Vector3(0, 1.6, 0), new THREE.Vector3(Math.cos(a) * out * 0.3, 2.4, Math.sin(a) * out * 0.3), top);
            br.push(new THREE.TubeGeometry(curve, 8, 0.07 - i * 0.005, 6, false));
            for (let k = 0; k < 7; k++) {
                const w = 0.45 + r() * 0.45;
                cn.push({ x: top.x + (r() - 0.5) * 1.6, y: top.y + 0.1 + r() * 0.3, z: top.z + (r() - 0.5) * 1.6, s: [w, w * (0.42 + r() * 0.2), w * (0.8 + r() * 0.4)], ry: r() * 3 });
            }
        }
        return { branches: br, canopy: cn };
    }, [seed]);
    const blob = useMemo(() => new THREE.IcosahedronGeometry(1, 2), []);
    const bark = mat('#4a3628', { roughness: 0.95 });
    return (
        <group position={position} scale={s} rotation={[0, rot, 0]}>
            <mesh material={bark} position={[0, 0.85, 0]} rotation={[0, 0, 0.06]}><cylinderGeometry args={[0.1, 0.16, 1.8, 8]} /></mesh>
            {branches.map((g, i) => <mesh key={i} geometry={g} material={bark} />)}
            <Scatter geometry={blob} material={mat('#56692f', { roughness: 0.85 })} items={canopy} />
            <Scatter geometry={blob} material={mat('#6a7c39', { roughness: 0.85 })} items={canopy.map(c => ({ ...c, y: c.y + c.s[1] * 0.45, s: [c.s[0] * 0.7, c.s[1] * 0.7, c.s[2] * 0.7] }))} />
        </group>
    );
}

// Tomsu's dwell camera (SHOT.map) sits high at (−1.75, 4.8, −5.2) and looks down at (3.4, 0.9, 0.2).
// The map stands broadside to it, north away from the lens, tilted up like a drafting table,
// and far enough left that his walk out along +z clears it.
const TABLE = { pos: [3.4, 0, 0.2], ry: -2.38, scale: 0.24 };

function brassPlaque() {
    return canvasTexture(1024, 128, (x, w, h) => {
        const g = x.createLinearGradient(0, 0, 0, h);
        g.addColorStop(0, '#d9b26a');
        g.addColorStop(1, '#8e6a2e');
        x.fillStyle = g;
        x.fillRect(0, 0, w, h);
        x.font = '500 52px Geist, Helvetica, Arial, sans-serif';
        x.textAlign = 'center';
        x.textBaseline = 'middle';
        x.fillStyle = 'rgba(255,240,200,0.5)';
        x.fillText('TOMSU FOUNDATION · WEST AFRICA', w / 2 + 1, h / 2 + 3);
        x.fillStyle = '#3a2810';
        x.fillText('TOMSU FOUNDATION · WEST AFRICA', w / 2, h / 2 + 2);
    });
}

export function Tomsu() {
    const relief = useReliefGeometry();
    const earth = useMemo(() => {
        const t = mottledTexture({ base: '#9a6640', tones: ['#b5814f', '#80502f', '#c49563', '#6e4428'], seed: 71, blobs: 900, min: 4, max: 40 });
        t.repeat.set(8, 8);
        return t;
    }, []);
    const earthN = useMemo(() => { const t = noiseNormalMap({ size: 256, octaves: [[11, 1], [37, 0.5]], strength: 6, seed: 72 }); t.repeat.set(8, 8); return t; }, []);
    const grass = useMemo(() => {
        const r = rng(44);
        const out = [];
        const cols = ['#b59a55', '#c8ad62', '#9c8445', '#d4bd7a', '#8a7a3e'];
        // tuft by tuft, so it grows in clumps rather than a carpet
        for (let t = 0; t < 420; t++) {
            const cx = -10 + r() * 26, cz = -8 + r() * 28;
            if (Math.abs(cx) < 1.2) continue;
            const tx = cx - TABLE.pos[0], tz = cz - TABLE.pos[2];
            if (tx * tx + tz * tz < 9) continue;
            const n = 10 + Math.floor(r() * 14), hh = 0.35 + r() * 0.55;
            for (let i = 0; i < n; i++) {
                out.push({ x: cx + (r() - 0.5) * 0.5, y: 0, z: cz + (r() - 0.5) * 0.5, ry: r() * Math.PI * 2, rx: (r() - 0.5) * 0.4, s: [1, hh * (0.6 + r() * 0.7), 1], color: cols[Math.floor(r() * cols.length)] });
            }
        }
        return out;
    }, []);
    const blade = useMemo(() => bladeGeometry(0.065), []);
    const grassMat = useMemo(() => new THREE.MeshStandardMaterial({ side: THREE.DoubleSide, roughness: 0.8 }), []);
    const rocks = useMemo(() => {
        const r = rng(46);
        return Array.from({ length: 14 }, () => ({ x: -8 + r() * 22, y: 0.05, z: -4 + r() * 22, s: [0.2 + r() * 0.4, 0.12 + r() * 0.2, 0.2 + r() * 0.35], ry: r() * 3 })).filter(p => Math.abs(p.x) > 1.4);
    }, []);
    const rock = useMemo(() => new THREE.DodecahedronGeometry(1, 0), []);
    const plaque = useMemo(() => brassPlaque(), []);
    const wood = mat('#4a2e1c', { roughness: 0.55, metalness: 0.05 });
    const tw = MAP_W + 0.9, td = MAP_D + 0.9;
    return (
        <AtStop index={4}>
            <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0, 4]}>
                <planeGeometry args={[70, 70]} />
                <meshStandardMaterial map={earth} normalMap={earthN} normalScale={[0.8, 0.8]} roughness={0.95} />
            </mesh>
            <Scatter geometry={blade} material={grassMat} items={grass} />
            <Scatter geometry={rock} material={mat('#8a7360', { roughness: 0.9 })} items={rocks} />

            {/* the table, and the carved relief set into it */}
            <group position={TABLE.pos} rotation={[0, TABLE.ry, 0]}>
                <group scale={TABLE.scale}>
                    {/* a heavy plinth, and the tray tilted up toward the lens */}
                    <mesh material={wood} position={[0, 1.7, 0]}><Bevel args={[tw - 0.6, 3.4, td - 1.6]} /></mesh>
                    <mesh material={mat('#2a1a10', { roughness: 0.6 })} position={[0, 0.12, 0]}><Bevel args={[tw - 0.2, 0.24, td - 1.2]} /></mesh>
                    <group position={[0, 3.75, 0]} rotation={[0.32, 0, 0]}>
                    <mesh material={wood} position={[0, -0.15, 0]}><Bevel args={[tw, 0.35, td]} /></mesh>
                    <group position={[0, 0.06, 0]}>
                        <mesh geometry={relief}><meshStandardMaterial vertexColors roughness={0.75} /></mesh>
                        {/* the sea, glossy over the carved shelf */}
                        <mesh position={[0, -0.01, 0]} rotation={[-Math.PI / 2, 0, 0]}>
                            <planeGeometry args={[MAP_W, MAP_D]} />
                            <meshStandardMaterial color="#0d3a55" roughness={0.1} metalness={0.4} transparent opacity={0.5} />
                        </mesh>
                        <Rivers />
                        {CAPITALS.map(([lon, lat], i) => <Pin key={i} lon={lon} lat={lat} i={i} />)}
                        <Pin lon={LAGOS[0]} lat={LAGOS[1]} i={0} lagos />
                        <Reach />
                    </group>
                    {/* the brass plaque on the near edge */}
                    <mesh position={[0, -0.15, td / 2 + 0.01]}>
                        <planeGeometry args={[7, 0.26]} />
                        <meshStandardMaterial map={plaque} metalness={0.85} roughness={0.35} />
                    </mesh>
                    </group>
                </group>
            </group>

            <Acacia position={[11, 0, 13]} s={1.5} seed={3} />
            <Acacia position={[-3.5, 0, 15]} s={1.25} seed={5} rot={1} />
            <Acacia position={[-6.5, 0, 2.5]} s={1.35} seed={7} rot={2} />
            <Acacia position={[16, 0, 2]} s={1.1} seed={9} />
            {/* a termite mound, Lagos-red earth */}
            <mesh material={mat('#a0623a', { roughness: 0.95 })} position={[7.5, 0, 9.5]} scale={[0.7, 1.9, 0.6]}><coneGeometry args={[1, 1, 9]} /></mesh>
            <mesh material={mat('#a0623a', { roughness: 0.95 })} position={[8.1, 0, 9.8]} scale={[0.35, 1.1, 0.35]}><coneGeometry args={[1, 1, 7]} /></mesh>
            {/* low hills in the haze */}
            {[[18, 30, 12], [-6, 34, 16], [30, 18, 10]].map(([x, z, r], i) => (
                <mesh key={i} material={mat('#8f8a6a', { roughness: 1 })} position={[x, -r * 0.8, z]} scale={[1.6, 1, 1]}><sphereGeometry args={[r, 24, 12]} /></mesh>
            ))}
            <Motes count={50} box={[14, 3, 14]} center={[4, 1.5, 6]} color="#fff3d0" size={0.035} opacity={0.6} speed={0.06} seed={47} />
            <mesh position={[-30, 30, 60]}>
                <circleGeometry args={[5, 40]} />
                <meshBasicMaterial color="#fff8e6" fog={false} toneMapped={false} />
            </mesh>
        </AtStop>
    );
}

// ---- Tracklearn: a cut-away classroom, the chalkboard is the dashboard ---------

// The same camera as EE Wellness. The room's corner sits 12.5m down its line of sight,
// turned 45° so both walls open toward the lens: +x runs along the board wall (screen
// right), +z along the window wall (screen left, toward his path).
const SET_B = { pos: [5.9, 0, -5.1], ry: -1.511 };
const ROOM = { lx: 10, lz: 4.6, h: 3.6 };

function concreteTexture() {
    const t = mottledTexture({ base: '#9d968b', tones: ['#b3ada2', '#857e73', '#a9a196', '#79746b'], seed: 81, blobs: 900, min: 6, max: 60 });
    t.repeat.set(2.5, 1.2);
    return t;
}

function chartTexture(kind) {
    return canvasTexture(256, 340, (x, w, h) => {
        x.fillStyle = '#f3ecd9';
        x.fillRect(0, 0, w, h);
        x.textAlign = 'center';
        x.textBaseline = 'middle';
        if (kind === 'abc') {
            const L = 'ABCDEFGHIJKLMNOPQRST';
            const cols = ['#c0392b', '#2471a3', '#1e8449', '#b7950b'];
            for (let i = 0; i < 20; i++) {
                x.fillStyle = cols[i % 4];
                x.font = '900 44px Epilogue, Arial Black, sans-serif';
                x.fillText(L[i], 40 + (i % 4) * 58, 46 + Math.floor(i / 4) * 62);
            }
        } else {
            x.fillStyle = '#1c2b3a';
            x.font = '800 28px Epilogue, Arial, sans-serif';
            x.fillText('TIMES TABLE', w / 2, 30);
            x.font = '500 20px Epilogue, Arial, sans-serif';
            for (let i = 1; i <= 12; i++) x.fillText(`${kind} × ${i} = ${kind * i}`, w / 2, 50 + i * 23);
        }
    });
}

/** Wall with windows cut out, built from blocks so the sun really comes through. */
function WindowWall({ len, h, windows, sill, head, material, thick = 0.22 }) {
    const parts = [];
    parts.push([len / 2, sill / 2, len, sill]);
    parts.push([len / 2, (head + h) / 2, len, h - head]);
    let z = 0;
    windows.forEach(([z0, z1]) => { if (z0 > z) parts.push([(z + z0) / 2, (sill + head) / 2, z0 - z, head - sill]); z = z1; });
    if (z < len) parts.push([(z + len) / 2, (sill + head) / 2, len - z, head - sill]);
    const frame = mat('#3c4a3f', { roughness: 0.5, metalness: 0.3 });
    return (
        <group>
            {parts.map(([c, y, w, hh], i) => <mesh key={i} material={material} position={[0, y, c]}><Bevel args={[thick, hh, w]} /></mesh>)}
            {windows.map(([z0, z1], i) => {
                const zc = (z0 + z1) / 2, wy = (sill + head) / 2, ww = z1 - z0, wh = head - sill;
                return (
                    <group key={i} position={[0, wy, zc]}>
                        {/* louvred steel frame: three bars across, one down the middle */}
                        <mesh material={frame} position={[0, 0, 0]}><Bevel args={[0.06, wh, 0.05]} /></mesh>
                        {[-0.25, 0, 0.25].map(k => <mesh key={k} material={frame} position={[0, k * wh, 0]}><Bevel args={[0.06, 0.04, ww]} /></mesh>)}
                        <mesh material={frame} position={[0, wh / 2, 0]}><Bevel args={[0.08, 0.06, ww + 0.06]} /></mesh>
                        <mesh material={frame} position={[0, -wh / 2, 0]}><Bevel args={[0.08, 0.06, ww + 0.06]} /></mesh>
                        <mesh material={mat('#d8d0bd', { roughness: 0.8 })} position={[0.16, -wh / 2 - 0.04, 0]}><Bevel args={[0.22, 0.05, ww + 0.2]} /></mesh>
                    </group>
                );
            })}
        </group>
    );
}

/** A dusty shaft of sun from a window across the floor: additive, fading as it goes. */
function shaftGeometry(z0, z1, y0, y1, dir, len) {
    const g = new THREE.BufferGeometry();
    const a = [[0, y0, z0], [0, y0, z1], [0, y1, z1], [0, y1, z0]];
    const b = a.map(([x, y, z]) => [x + dir.x * len, y + dir.y * len, z + dir.z * len]);
    const pos = [...a, ...b].flat();
    const col = [...a.map(() => [1, 1, 1]), ...b.map(() => [0, 0, 0])].flat();
    const quads = [[0, 1, 5, 4], [1, 2, 6, 5], [2, 3, 7, 6], [3, 0, 4, 7]];
    const idx = quads.flatMap(([p, q, r, s]) => [p, q, r, p, r, s]);
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
    g.setIndex(idx);
    return g;
}

function SchoolDesk({ position, rotation = 0, books = 0, seed = 1 }) {
    const pile = useMemo(() => {
        const r = rng(seed);
        return Array.from({ length: books }, (_, i) => ({ c: Math.floor(r() * 4), x: -0.25 + i * 0.3 + r() * 0.05, z: (r() - 0.5) * 0.15, ry: (r() - 0.5) * 0.6 }));
    }, [books, seed]);
    const top = mat('#a77b4f', { roughness: 0.6 });
    const steel = mat('#2e3440', { roughness: 0.45, metalness: 0.6 });
    const seat = mat('#8e1b22', { roughness: 0.5 });
    const bookCols = ['#2e6fb0', '#d24a3a', '#e8c547', '#3f9a5a'];
    return (
        <group position={position} rotation={[0, rotation, 0]}>
            <mesh material={top} position={[0, 0.74, 0]}><Bevel args={[1.15, 0.05, 0.6]} /></mesh>
            <mesh material={steel} position={[0, 0.62, 0.02]}><Bevel args={[1.05, 0.16, 0.5]} /></mesh>
            {[[-0.52, -0.25], [0.52, -0.25], [-0.52, 0.25], [0.52, 0.25]].map(([x, z]) => <mesh key={`${x}${z}`} material={steel} position={[x, 0.36, z]}><cylinderGeometry args={[0.018, 0.018, 0.72, 6]} /></mesh>)}
            {/* the chair, tucked behind */}
            <group position={[0, 0, -0.62]}>
                <mesh material={seat} position={[0, 0.44, 0]}><Bevel args={[0.44, 0.04, 0.4]} /></mesh>
                <mesh material={seat} position={[0, 0.74, -0.2]} rotation={[-0.08, 0, 0]}><Bevel args={[0.42, 0.3, 0.035]} /></mesh>
                {[[-0.19, -0.17], [0.19, -0.17], [-0.19, 0.17], [0.19, 0.17]].map(([x, z]) => <mesh key={`${x}${z}`} material={steel} position={[x, 0.22, z]}><cylinderGeometry args={[0.014, 0.014, 0.44, 6]} /></mesh>)}
                <mesh material={steel} position={[-0.19, 0.6, -0.19]}><cylinderGeometry args={[0.014, 0.014, 0.34, 6]} /></mesh>
                <mesh material={steel} position={[0.19, 0.6, -0.19]}><cylinderGeometry args={[0.014, 0.014, 0.34, 6]} /></mesh>
            </group>
            {pile.map((b, i) => (
                <mesh key={i} material={mat(bookCols[b.c], { roughness: 0.7 })} position={[b.x, 0.775, b.z]} rotation={[0, b.ry, 0]}>
                    <Bevel args={[0.22, 0.02, 0.3]} />
                </mesh>
            ))}
        </group>
    );
}

function CeilingFan({ position }) {
    const ref = useRef();
    const touch = useRef({ hover: 0, h: 0, kick: 0 });
    // a click whips it up to full speed; it winds back down over a few seconds
    useFrame((_, dt) => { if (ref.current) ref.current.rotation.y += Math.min(dt, 0.05) * (3.2 + (touch.current.kick || 0) * 14); });
    const m = mat('#e8e4da', { roughness: 0.5 });
    return (
        <Touchable state={touch} position={position} lift={0} grow={0} sound="whoosh" hit={[1.9, 0.4, 1.9]}>
            <mesh material={m} position={[0, 0.35, 0]}><cylinderGeometry args={[0.02, 0.02, 0.7, 6]} /></mesh>
            <mesh material={m}><cylinderGeometry args={[0.12, 0.09, 0.14, 16]} /></mesh>
            <group ref={ref}>
                {[0, 1, 2].map(i => <mesh key={i} material={m} rotation={[0, (i * Math.PI * 2) / 3, 0]} position={[Math.cos((i * Math.PI * 2) / 3) * 0.55, -0.02, -Math.sin((i * Math.PI * 2) / 3) * 0.55]}><Bevel args={[0.85, 0.012, 0.14]} /></mesh>)}
            </group>
        </Touchable>
    );
}

/** Green, white, green, stirring in the breeze. */
function Flag({ position }) {
    const geo = useMemo(() => new THREE.PlaneGeometry(1.5, 0.75, 16, 4).translate(0.75, 0, 0), []);
    const base = useMemo(() => geo.attributes.position.array.slice(), [geo]);
    const tex = useMemo(() => canvasTexture(96, 48, (x, w, h) => {
        x.fillStyle = '#008751'; x.fillRect(0, 0, w, h);
        x.fillStyle = '#ffffff'; x.fillRect(w / 3, 0, w / 3, h);
    }), []);
    useFrame(({ clock }) => {
        const a = geo.attributes.position;
        const t = clock.elapsedTime;
        for (let i = 0; i < a.count; i++) {
            const x = base[i * 3];
            a.array[i * 3 + 2] = Math.sin(x * 3 - t * 4) * 0.12 * (x / 1.5);
        }
        a.needsUpdate = true;
        geo.computeVertexNormals();
    });
    return <mesh geometry={geo} position={position}><meshStandardMaterial map={tex} side={THREE.DoubleSide} roughness={0.8} /></mesh>;
}

function PaperPlane() {
    const ref = useRef();
    const thrown = useRef(-100);
    const from = useMemo(() => new THREE.Vector3(), []);
    const p = useMemo(() => new THREE.Vector3(), []);
    const onClick = useCallback(() => {
        thrown.current = performance.now() / 1000;
        if (ref.current) from.copy(ref.current.position);
        play('paper');
    }, [from]);
    useFrame(({ clock }) => {
        const t = clock.elapsedTime * 0.5;
        if (!ref.current) return;
        const since = performance.now() / 1000 - thrown.current;
        if (since < 3.6) {
            // thrown: one long glide round the room, banking, then home to his hand
            const u = since / 3.6;
            const a = u * Math.PI * 2;
            p.set(4 + Math.cos(a + Math.PI) * 3.2, 2.3 + Math.sin(u * Math.PI) * 0.9, -1 + Math.sin(a + Math.PI) * 3);
            const ease = Math.min(1, u / 0.12) * Math.min(1, (1 - u) / 0.12);
            ref.current.position.lerpVectors(from, p, ease);
            ref.current.rotation.set(0, -a + Math.PI / 2, -0.5 * Math.sin(a) - 0.2);
            return;
        }
        const s = sample(journeyState.progress);
        if (s.index === 5 && s.dwell > 0.6) {
            // lands near his raised hand
            ref.current.position.lerp(new THREE.Vector3(-0.4, 2.3, 0.4), 0.04);
            ref.current.rotation.set(0, -1.2, 0.1);
            return;
        }
        ref.current.position.set(4 + Math.cos(t) * 3, 2.4 + Math.sin(t * 2) * 0.3, -1 + Math.sin(t) * 3);
        ref.current.rotation.set(0, -t + Math.PI, Math.sin(t * 2) * 0.3);
    });
    return (
        <group ref={ref}>
            <Touchable lift={0.06} grow={0.2} sound={null} onClick={onClick} hit={[0.9, 0.6, 0.9]}>
                <mesh material={mat('#ffffff')} rotation={[Math.PI / 2, 0, 0]} scale={[0.5, 0.9, 0.08]}><coneGeometry args={[0.5, 1, 3]} /></mesh>
            </Touchable>
        </group>
    );
}

export function Tracklearn({ boardImage, tabletImage }) {
    const board = useTexture(boardImage);
    const tablet = useTexture(tabletImage);
    board.colorSpace = tablet.colorSpace = THREE.SRGBColorSpace;
    board.anisotropy = 8;
    const ba = board.image ? board.image.width / board.image.height : 16 / 10;
    const boardW = 4.6, boardH = Math.min(2.0, boardW / ba);
    const floor = useMemo(() => concreteTexture(), []);
    const yard = useMemo(() => { const t = mottledTexture({ base: '#a86a44', tones: ['#c0825a', '#8e5536', '#b97a50', '#7a4a30'], seed: 84, blobs: 800, min: 6, max: 50 }); t.repeat.set(10, 10); return t; }, []);
    const mango = useMemo(() => [{ x: 0, y: 3.6, z: 0, r: 1.8 }, { x: 1.2, y: 3.2, z: 0.6, r: 1.3 }, { x: -1.1, y: 3.3, z: -0.4, r: 1.4 }, { x: 0.2, y: 4.4, z: -0.3, r: 1.3 }], []);
    const wallTex = useMemo(() => { const t = plasterTexture('#e6dfcf', ['#f2ecdf', '#d4cbb8', '#ece4d2'], 82); t.repeat.set(0.3, 0.3); return t; }, []);
    const dadoTex = useMemo(() => { const t = plasterTexture('#2f5d52', ['#3a6b5f', '#264d44', '#356457'], 83); t.repeat.set(0.3, 0.3); return t; }, []);
    const wallMat = useMemo(() => new THREE.MeshStandardMaterial({ map: wallTex, roughness: 0.92 }), [wallTex]);
    const dadoMat = useMemo(() => new THREE.MeshStandardMaterial({ map: dadoTex, roughness: 0.75 }), [dadoTex]);
    const abc = useMemo(() => chartTexture('abc'), []);
    const times = useMemo(() => chartTexture(7), []);
    const windows = useMemo(() => [[0.6, 2.0], [2.6, 4.0]], []);
    const sill = 1.0, head = 2.7;
    // the sun comes in low through the window wall and lays bright shapes across the desks
    const sunDir = useMemo(() => new THREE.Vector3(0.78, -0.55, 0.3).normalize(), []);
    const shafts = useMemo(() => windows.map(([z0, z1]) => shaftGeometry(z0 + 0.05, z1 - 0.05, sill + 0.05, head - 0.05, sunDir, 3.6)), [windows, sunDir]);
    const spot = useRef();
    const target = useRef();
    const sunAt = useMemo(() => new THREE.Vector3(2.4, 0, 2.6).addScaledVector(sunDir, -9).toArray(), [sunDir]);
    useLayoutEffect(() => { if (spot.current && target.current) spot.current.target = target.current; }, []);
    const desks = useMemo(() => {
        const out = [];
        for (let row = 0; row < 3; row++) for (let col = 0; col < 4; col++) out.push({ x: 2.35 + col * 1.7, z: 1.4 + row * 1.12, row, col });
        return out;
    }, []);
    return (
        <AtStop index={5} when={s => s.index === 5 || (s.index === 4 && s.local > 0.93) || (s.index === 6 && s.local < 0.3)}>
            {/* the school yard: packed red earth fading into the haze, a mango tree, the flag */}
            <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, -0.02, 0]}>
                <circleGeometry args={[40, 48]} />
                <meshStandardMaterial map={yard} roughness={1} />
            </mesh>
            <group position={[4.7, 0, -8.0]}>
                <mesh material={mat('#4a3628', { roughness: 0.95 })} position={[0, 1.3, 0]}><cylinderGeometry args={[0.18, 0.28, 2.6, 10]} /></mesh>
                <Foliage clusters={mango} per={110} len={0.5} wid={0.16} seed={93} colors={['#1f4a26', '#2b5e30', '#173d1f', '#356b37']} droop={0.6} />
            </group>
            <group position={[9.1, 0, -2.3]}>
                <mesh material={mat('#c9c9c4', { metalness: 0.7, roughness: 0.35 })} position={[0, 3.5, 0]}><cylinderGeometry args={[0.04, 0.05, 7, 8]} /></mesh>
                <Flag position={[0, 6.4, 0]} />
                <mesh material={mat('#d8d0bd')} position={[0, 0.15, 0]}><Bevel args={[0.9, 0.3, 0.9]} /></mesh>
            </group>
            <group position={SET_B.pos} rotation={[0, SET_B.ry, 0]}>
                {/* floor slab, cut away so its edge shows */}
                <mesh position={[ROOM.lx / 2, -0.08, ROOM.lz / 2 + 0.3]}>
                    <Bevel args={[ROOM.lx, 0.2, ROOM.lz + 0.6]} />
                    <meshStandardMaterial map={floor} roughness={0.6} />
                </mesh>
                {/* the board wall, two-tone: green dado, cream above */}
                <mesh material={dadoMat} position={[ROOM.lx / 2, 0.55, -0.11]}><Bevel args={[ROOM.lx, 1.1, 0.22]} /></mesh>
                <mesh material={wallMat} position={[ROOM.lx / 2, 1.1 + (ROOM.h - 1.1) / 2, -0.11]}><Bevel args={[ROOM.lx, ROOM.h - 1.1, 0.22]} /></mesh>
                <mesh material={mat('#d9cfb8')} position={[ROOM.lx / 2, 1.1, 0.01]}><Bevel args={[ROOM.lx, 0.06, 0.05]} /></mesh>
                {/* the window wall, same paint */}
                <group position={[-0.11, 0, 0]}>
                    <WindowWall len={ROOM.lz} h={ROOM.h} windows={windows} sill={sill} head={head} material={wallMat} />
                    <mesh material={dadoMat} position={[0.115, sill / 2, ROOM.lz / 2]}><Bevel args={[0.01, sill, ROOM.lz]} /></mesh>
                </group>

                {/* the chalkboard: Tracklearn's dashboard, in a timber frame with a chalk ledge */}
                <Touchable position={[3.3, 1.95, 0.02]} lift={0} grow={0.015} sound="click" onClick={() => openCase('tracklearn')}>
                    <mesh material={mat('#5b3b22', { roughness: 0.55 })}><Bevel args={[boardW + 0.3, boardH + 0.3, 0.06]} /></mesh>
                    <mesh position={[0, 0, 0.035]}>
                        <planeGeometry args={[boardW, boardH]} />
                        <meshBasicMaterial map={board} toneMapped={false} />
                    </mesh>
                    <mesh material={mat('#5b3b22', { roughness: 0.55 })} position={[0, -boardH / 2 - 0.18, 0.08]}><Bevel args={[boardW + 0.3, 0.05, 0.14]} /></mesh>
                    {[[-1.2, '#f4f1e8'], [-1.05, '#f4d35e'], [0.9, '#f4f1e8']].map(([x, c]) => <mesh key={x} material={mat(c)} position={[x, -boardH / 2 - 0.14, 0.1]} rotation={[0, 0, Math.PI / 2]}><cylinderGeometry args={[0.012, 0.012, 0.09, 6]} /></mesh>)}
                </Touchable>
                {/* charts, a clock, a cupboard */}
                <mesh position={[6.6, 2.15, 0.02]}><planeGeometry args={[0.75, 1.0]} /><meshStandardMaterial map={abc} roughness={0.9} /></mesh>
                <mesh position={[7.5, 2.15, 0.02]}><planeGeometry args={[0.75, 1.0]} /><meshStandardMaterial map={times} roughness={0.9} /></mesh>
                <group position={[6.0, 3.05, 0.03]}>
                    <mesh material={mat('#f6f4ee')} rotation={[Math.PI / 2, 0, 0]}><cylinderGeometry args={[0.24, 0.24, 0.04, 28]} /></mesh>
                    <mesh material={mat('#1a1a1a')} position={[0, 0.06, 0.025]}><Bevel args={[0.02, 0.14, 0.01]} /></mesh>
                    <mesh material={mat('#1a1a1a')} position={[0.05, 0, 0.025]} rotation={[0, 0, -1.2]}><Bevel args={[0.015, 0.1, 0.01]} /></mesh>
                </group>
                <group position={[9.1, 0, 0.35]}>
                    <mesh material={mat('#6b4a30', { roughness: 0.6 })} position={[0, 0.9, 0]}><Bevel args={[1.3, 1.8, 0.5]} /></mesh>
                    <mesh material={mat('#c9a96a', { metalness: 0.8, roughness: 0.3 })} position={[0.06, 1.0, 0.26]}><Bevel args={[0.03, 0.12, 0.02]} /></mesh>
                </group>
                {/* the teacher's table: register, globe, the Tracklearn tablet propped for the class */}
                <group position={[1.0, 0, 0.7]}>
                    <mesh material={mat('#7a5232', { roughness: 0.55 })} position={[0, 0.78, 0]}><Bevel args={[1.5, 0.06, 0.75]} /></mesh>
                    <mesh material={mat('#6b4528', { roughness: 0.6 })} position={[0, 0.4, -0.3]}><Bevel args={[1.4, 0.75, 0.04]} /></mesh>
                    {[[-0.7, 0.33], [0.7, 0.33]].map(([x, z]) => <mesh key={x} material={mat('#6b4528')} position={[x, 0.38, z]}><Bevel args={[0.06, 0.76, 0.06]} /></mesh>)}
                    <Touchable position={[0.35, 0.81, 0.05]} rotation={[-0.3, 0.55, 0]} lift={0.06} sound="click" onClick={() => openCase('tracklearn')} hit={[0.5, 0.75, 0.2]} hitAt={[0, 0.3, 0]}>
                        <mesh material={mat('#1a1a1e', { roughness: 0.3 })} position={[0, 0.3, 0]}><Bevel args={[0.36, 0.6, 0.025]} /></mesh>
                        <mesh position={[0, 0.3, 0.014]}><planeGeometry args={[0.32, 0.55]} /><meshBasicMaterial map={tablet} toneMapped={false} /></mesh>
                    </Touchable>
                    <mesh material={mat('#2f6f8f', { roughness: 0.4 })} position={[-0.45, 1.06, 0]}><sphereGeometry args={[0.16, 24, 16]} /></mesh>
                    <mesh material={mat('#b08a4a', { metalness: 0.9, roughness: 0.3 })} position={[-0.45, 0.88, 0]}><cylinderGeometry args={[0.03, 0.07, 0.12, 12]} /></mesh>
                    <mesh material={mat('#1f3d6b', { roughness: 0.7 })} position={[-0.05, 0.82, 0.1]} rotation={[0, 0.3, 0]}><Bevel args={[0.3, 0.04, 0.22]} /></mesh>
                </group>
                {desks.map((d, i) => <SchoolDesk key={i} position={[d.x, 0, d.z]} rotation={Math.PI} books={(i * 7) % 3 + 1} seed={i + 90} />)}

                {/* the ceiling: a cut-away slab, so the room has a lid and its own light */}
                <mesh material={mat('#e9e5da', { roughness: 0.9 })} position={[ROOM.lx / 2, ROOM.h + 0.08, ROOM.lz / 2 - 0.2]}><Bevel args={[ROOM.lx + 0.2, 0.16, ROOM.lz + 0.2]} /></mesh>
                <mesh material={mat('#c9c2b2', { roughness: 0.9 })} position={[ROOM.lx / 2, ROOM.h - 0.12, ROOM.lz - 0.35]}><Bevel args={[ROOM.lx, 0.3, 0.2]} /></mesh>
                {/* overhead: two fluorescent tubes and a fan */}
                {[[3, 1.6], [6.6, 2.8]].map(([x, z]) => (
                    <group key={x} position={[x, ROOM.h - 0.12, z]}>
                        <mesh material={mat('#dcdcd6')}><Bevel args={[1.3, 0.05, 0.12]} /></mesh>
                        <mesh material={glow('#eef6ff', 2.2)} position={[0, -0.04, 0]} rotation={[0, 0, Math.PI / 2]}><cylinderGeometry args={[0.022, 0.022, 1.2, 8]} /></mesh>
                    </group>
                ))}
                <CeilingFan position={[4.8, ROOM.h - 0.75, 2.3]} />

                {/* the sun through the windows: a hard-edged spot for the frame shadows, and the dusty shafts */}
                <object3D ref={target} position={[2.4, 0, 2.6]} />
                <PoolSpot ref={spot} position={sunAt} color="#ffe2b4" intensity={46} distance={22} decay={1}
                    angle={0.42} penumbra={0.35} />
                {shafts.map((g, i) => (
                    <mesh key={i} geometry={g}>
                        <meshBasicMaterial vertexColors color="#ffdcae" transparent opacity={0.11} blending={THREE.AdditiveBlending} depthWrite={false} side={THREE.DoubleSide} toneMapped={false} />
                    </mesh>
                ))}
                <Motes count={60} box={[3.4, 1.8, 3.4]} center={[1.9, 1.2, 2.3]} color="#fff0d6" size={0.03} opacity={0.9} speed={0.05} seed={91} />
                <PoolPoint color="#f4f6ff" intensity={7} distance={10} decay={1.4} position={[4.5, 3.1, 2.4]} />
            </group>
            <PaperPlane />
        </AtStop>
    );
}
