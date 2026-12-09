import { useCallback, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { AtStop, mat, glow, canvasTexture, Scatter, rng, Bevel, Foliage, mottledTexture, PoolPoint, Touchable } from '../kit';
import { journeyState } from '../journey';
import { play } from '../sound';

/* Chapters 8–10: the rooftop workshop (skills and numbers), the Lagos rooftop
   where the sky is the real sky right now, and the city at night. All anchored
   to the workshop stop; the roof is 8m up. */

function counterTexture(value, label) {
    return canvasTexture(512, 320, (x, w, h) => {
        x.fillStyle = '#0c0c0d';
        x.fillRect(0, 0, w, h);
        x.fillStyle = '#ffffff';
        x.font = '400 150px Geist, Helvetica, Arial, sans-serif';
        x.textBaseline = 'alphabetic';
        x.fillText(value, 36, 190);
        x.fillStyle = 'rgba(255,255,255,0.6)';
        x.font = '400 40px "Geist Mono", Consolas, monospace';
        x.fillText(label, 40, 268);
    });
}

function windowTexture() {
    const r = rng(101);
    const t = canvasTexture(128, 256, (x, w, h) => {
        x.fillStyle = '#000000';
        x.fillRect(0, 0, w, h);
        for (let y = 6; y < h; y += 16) for (let xx = 6; xx < w; xx += 14) {
            if (r() < 0.42) { x.fillStyle = r() < 0.75 ? '#ffcf7a' : '#cfe6ff'; x.fillRect(xx, y, 7, 9); }
        }
    });
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    return t;
}

/** Perforated hardboard with the outlines of the tools that hang on it. */
function pegboardTexture() {
    return canvasTexture(512, 272, (x, w, h) => {
        x.fillStyle = '#b8895a';
        x.fillRect(0, 0, w, h);
        x.fillStyle = 'rgba(60,38,20,0.55)';
        for (let y = 8; y < h; y += 16) for (let xx = 8; xx < w; xx += 16) { x.beginPath(); x.arc(xx, y, 2.2, 0, Math.PI * 2); x.fill(); }
        // painted outlines, so every tool has a home
        x.strokeStyle = 'rgba(30,20,12,0.7)';
        x.lineWidth = 3;
        const shapes = [
            () => { x.strokeRect(40, 40, 18, 120); x.strokeRect(22, 30, 54, 22); },          // hammer
            () => { x.beginPath(); x.arc(140, 50, 20, 0, Math.PI * 2); x.stroke(); x.strokeRect(132, 68, 16, 110); }, // wrench
            () => { x.beginPath(); x.moveTo(210, 40); x.lineTo(300, 40); x.lineTo(300, 120); x.lineTo(210, 70); x.closePath(); x.stroke(); }, // saw
            () => { x.strokeRect(340, 36, 12, 130); x.strokeRect(370, 36, 12, 110); x.strokeRect(400, 36, 12, 90); }, // screwdrivers
            () => { x.beginPath(); x.arc(460, 90, 34, 0, Math.PI * 2); x.stroke(); },        // tape
        ];
        shapes.forEach(f => f());
        x.fillStyle = 'rgba(40,25,15,0.6)';
        x.font = '700 22px Epilogue, Arial, sans-serif';
        x.fillText('IF YOU BORROW IT, BRING IT BACK', 24, h - 26);
    });
}

function corrugatedTexture() {
    const r = rng(5);
    const t = canvasTexture(256, 64, (x, w, h) => {
        for (let xx = 0; xx < w; xx += 16) {
            const g = x.createLinearGradient(xx, 0, xx + 16, 0);
            g.addColorStop(0, '#6f747a'); g.addColorStop(0.5, '#b9bec4'); g.addColorStop(1, '#6f747a');
            x.fillStyle = g;
            x.fillRect(xx, 0, 16, h);
        }
        // rust bleeding from the fixings
        for (let i = 0; i < 20; i++) { x.fillStyle = `rgba(140,70,30,${0.1 + r() * 0.2})`; x.fillRect(r() * w, r() * h, 3 + r() * 10, 2 + r() * 30); }
    });
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.repeat.set(2, 3);
    return t;
}

function clothTexture(seed, a, b) {
    const r = rng(seed);
    return canvasTexture(128, 160, (x, w, h) => {
        x.fillStyle = a;
        x.fillRect(0, 0, w, h);
        x.fillStyle = b;
        for (let y = 10; y < h; y += 26) for (let xx = (y / 26) % 2 * 13; xx < w; xx += 26) {
            x.beginPath(); x.arc(xx, y, 7 + r() * 3, 0, Math.PI * 2); x.fill();
        }
        x.strokeStyle = b;
        x.lineWidth = 3;
        for (let y = 0; y < h; y += 52) { x.beginPath(); x.moveTo(0, y); x.lineTo(w, y + 6); x.stroke(); }
    });
}

function Laundry({ from, to }) {
    const refs = useRef([]);
    const cloths = useMemo(() => [
        clothTexture(1, '#1f5fa8', '#f2c230'), clothTexture(2, '#9c1220', '#f4e7cf'), clothTexture(3, '#2f8f5b', '#141414'), clothTexture(4, '#e8a33a', '#6b1d3a'),
    ], []);
    useFrame(({ clock }) => {
        const t = clock.elapsedTime;
        refs.current.forEach((m, i) => { if (m) m.rotation.x = Math.sin(t * 1.3 + i * 1.7) * 0.12; });
    });
    const a = new THREE.Vector3(...from), b = new THREE.Vector3(...to);
    const len = a.distanceTo(b);
    const yaw = Math.atan2(b.x - a.x, b.z - a.z);
    return (
        <group position={from} rotation={[0, yaw, 0]}>
            {[0, len].map(z => <mesh key={z} material={mat('#55595f', { metalness: 0.6, roughness: 0.4 })} position={[0, -0.95, z]}><cylinderGeometry args={[0.035, 0.035, 1.9, 6]} /></mesh>)}
            <mesh material={mat('#d8d4cc')} position={[0, 0, len / 2]} rotation={[Math.PI / 2, 0, 0]}><cylinderGeometry args={[0.006, 0.006, len, 4]} /></mesh>
            {cloths.map((tex, i) => (
                <group key={i} position={[0, 0, 0.8 + i * (len - 1.2) / cloths.length]}>
                    <mesh ref={el => (refs.current[i] = el)} position={[0, -0.5, 0]} rotation={[0, Math.PI / 2, 0]}>
                        <planeGeometry args={[1.0, 1.0]} />
                        <meshStandardMaterial map={tex} side={THREE.DoubleSide} roughness={0.9} />
                    </mesh>
                </group>
            ))}
        </group>
    );
}

/** The bench lamp on its cord. A click sets it swinging, and the pool of light sweeps the bench. */
function SwingLamp() {
    const pivot = useRef();
    const touch = useRef({ hover: 0, h: 0, kick: 0 });
    const swing = useRef({ at: -100 });
    const onClick = useCallback(() => { swing.current.at = performance.now() / 1000; }, []);
    useFrame(() => {
        if (!pivot.current) return;
        const t = performance.now() / 1000 - swing.current.at;
        const a = t < 8 ? 0.5 * Math.exp(-t * 0.55) * Math.sin(t * 3.4) : 0;
        pivot.current.rotation.z = a + (touch.current.h || 0) * 0.04;
        pivot.current.rotation.x = a * 0.35;
    });
    return (
        <group ref={pivot} position={[0, 2.5, -0.05]}>
            <Touchable state={touch} lift={0} grow={0} sound="click" onClick={onClick} hit={[0.5, 0.7, 0.5]} hitAt={[0, -0.35, 0]}>
                <mesh material={mat('#26282c', { metalness: 0.5, roughness: 0.4 })} position={[0, -0.42, 0]}><coneGeometry args={[0.22, 0.2, 20, 1, true]} /></mesh>
                <mesh material={glow('#ffd59a', 5)} position={[0, -0.5, 0]}><sphereGeometry args={[0.06, 12, 8]} /></mesh>
                <mesh material={mat('#26282c')} position={[0, -0.2, 0]}><cylinderGeometry args={[0.006, 0.006, 0.4, 4]} /></mesh>
                <PoolPoint color="#ffc98a" intensity={7} distance={6} decay={1.5} position={[0, -0.65, -0.05]} />
            </Touchable>
        </group>
    );
}

/** His phone on the table: pick it up and it rings, then opens an email to him. */
function Phone({ position }) {
    const body = useRef();
    const touch = useRef({ hover: 0, h: 0, kick: 0 });
    const onClick = useCallback(() => {
        play('ring');
        setTimeout(() => window.dispatchEvent(new CustomEvent('journey:mail')), 450);
    }, []);
    useFrame(({ clock }) => {
        if (!body.current) return;
        const k = touch.current.kick || 0;
        // buzzing across the table while it rings
        body.current.rotation.y = 0.4 + (k > 0.05 ? Math.sin(clock.elapsedTime * 70) * 0.06 * k : 0);
        const mat = body.current.material;
        if (mat.emissiveIntensity !== undefined) mat.emissiveIntensity = (touch.current.h || 0) * 0.6 + k * 1.5;
    });
    const phoneMat = useMemo(() => new THREE.MeshStandardMaterial({ color: '#141418', roughness: 0.3, emissive: '#cfd8ff', emissiveIntensity: 0 }), []);
    return (
        <Touchable state={touch} position={position} lift={0.04} grow={0.08} sound={null} onClick={onClick} hit={[0.5, 0.3, 0.5]}>
            <mesh ref={body} material={phoneMat} rotation={[0, 0.4, 0]}><Bevel args={[0.08, 0.008, 0.16]} /></mesh>
        </Touchable>
    );
}

function ReactAtom({ position }) {
    const ref = useRef();
    useFrame((_, dt) => { if (ref.current) ref.current.rotation.y += dt * 0.8; });
    const m = glow('#61dafb', 1.6);
    return (
        <group ref={ref} position={position} scale={0.22}>
            <mesh material={m}><sphereGeometry args={[0.35, 14, 10]} /></mesh>
            {[0, 1, 2].map(i => (
                <mesh key={i} material={m} rotation={[Math.PI / 2, (i * Math.PI) / 3, 0]} scale={[1, 0.38, 1]}>
                    <torusGeometry args={[1.1, 0.06, 6, 40]} />
                </mesh>
            ))}
        </group>
    );
}

function Spinner({ position, children, speed = 0.6 }) {
    const ref = useRef();
    useFrame((_, dt) => { if (ref.current) { ref.current.rotation.y += dt * speed; ref.current.rotation.x += dt * speed * 0.4; } });
    return <group ref={ref} position={position}>{children}</group>;
}

function Stopwatch({ position }) {
    const hand = useRef();
    useFrame((_, dt) => { if (hand.current) hand.current.rotation.z -= dt * 2; });
    return (
        <group position={position} rotation={[-0.3, -0.5, 0]}>
            <mesh material={mat('#88ce02')} rotation={[Math.PI / 2, 0, 0]}><cylinderGeometry args={[0.2, 0.2, 0.06, 24]} /></mesh>
            <mesh material={mat('#f2f2ee')} position={[0, 0, 0.032]}><circleGeometry args={[0.17, 24]} /></mesh>
            <group ref={hand} position={[0, 0, 0.04]}>
                <mesh material={mat('#141414')} position={[0, 0.07, 0]}><Bevel args={[0.015, 0.14, 0.01]} /></mesh>
            </group>
            <mesh material={mat('#88ce02')} position={[0, 0.25, 0]}><cylinderGeometry args={[0.04, 0.04, 0.08, 8]} /></mesh>
        </group>
    );
}

function Toolbox({ position, color, rotation = 0 }) {
    return (
        <group position={position} rotation={[0, rotation, 0]}>
            <mesh material={mat(color)} position={[0, 0.16, 0]}><Bevel args={[0.7, 0.32, 0.34]} /></mesh>
            <mesh material={mat('#222')} position={[0, 0.38, 0]}><Bevel args={[0.36, 0.04, 0.05]} /></mesh>
            <mesh material={mat('#222')} position={[0.17, 0.35, 0]}><Bevel args={[0.03, 0.08, 0.05]} /></mesh>
            <mesh material={mat('#222')} position={[-0.17, 0.35, 0]}><Bevel args={[0.03, 0.08, 0.05]} /></mesh>
        </group>
    );
}

function StringLights({ from, to, count = 14 }) {
    const pts = useMemo(() => {
        const a = new THREE.Vector3(...from), b = new THREE.Vector3(...to);
        return Array.from({ length: count }, (_, i) => {
            const t = i / (count - 1);
            const p = a.clone().lerp(b, t);
            p.y -= Math.sin(t * Math.PI) * 0.45;
            return { x: p.x, y: p.y, z: p.z, s: 0.06 };
        });
    }, [from, to, count]);
    const geo = useMemo(() => new THREE.SphereGeometry(1, 8, 6), []);
    return <Scatter geometry={geo} material={glow('#ffcf8a', 3)} items={pts} />;
}

export function Rooftop() {
    const counters = useMemo(() => [
        counterTexture('6+', 'Projects'),
        counterTexture('4+', 'Years experience'),
        counterTexture('2', 'Frameworks mastered'),
        counterTexture('100%', 'Passion'),
    ], []);
    const win = useMemo(() => windowTexture(), []);
    const cityMat = useMemo(() => new THREE.MeshStandardMaterial({ color: '#3a3d4a', emissive: '#ffffff', emissiveMap: win, emissiveIntensity: 1, roughness: 0.9 }), [win]);
    const city = useMemo(() => {
        const r = rng(202);
        const out = [];
        for (let i = 0; i < 230; i++) {
            const a = r() * Math.PI * 2;
            const d = 22 + r() * 70;
            const x = Math.cos(a) * d, z = Math.sin(a) * d + 8;
            if (x > 12 && z > -10 && z < 70) continue; // keep the lagoon open on his left
            const h = 3 + r() * (d < 40 ? 12 : 22);
            out.push({ x, y: h / 2 - 8, z, s: [3 + r() * 4, h, 3 + r() * 4], ry: r() * 0.4 });
        }
        return out;
    }, []);
    const box = useMemo(() => new THREE.BoxGeometry(1, 1, 1), []);
    const bridgeLights = useMemo(() => Array.from({ length: 40 }, (_, i) => ({ x: 22 + i * 1.6, y: -4.8, z: 30 - i * 0.6, s: 0.12 })), []);
    const lightGeo = useMemo(() => new THREE.SphereGeometry(1, 6, 4), []);
    const pegTex = useMemo(() => pegboardTexture(), []);
    const roofTex = useMemo(() => corrugatedTexture(), []);
    const roofFloor = useMemo(() => { const t = mottledTexture({ base: '#8f877b', tones: ['#a39b8e', '#7a7368', '#9a9083', '#6e675d'], seed: 111, blobs: 800, min: 6, max: 60 }); t.repeat.set(5, 9); return t; }, []);
    const rug = useMemo(() => clothTexture(9, '#6b1d3a', '#e8a33a'), []);
    const potClusters = useMemo(() => [{ x: 0, y: 0.75, z: 0, r: 0.45 }, { x: 0.1, y: 1.05, z: 0.05, r: 0.3, n: 0.6 }], []);
    const concrete = mat('#9a948a');
    const chair = mat('#eeeae2', { roughness: 0.35 });
    const wood = mat('#8a6a4a');
    const metal = mat('#55595f');

    useFrame(() => {
        // windows glow at night, sit dark in daylight
        const env = journeyState.env;
        const night = env ? Math.min(1, env.stars * 1.2 + 0.08) : 1;
        cityMat.emissiveIntensity = 0.15 + night * 1.6;
    });

    return (
        // the city stays hidden while Precog is above the clouds; it appears in the gold light on the way down
        <AtStop index={8} when={s => s.index >= 8 || (s.index === 7 && s.local > 0.9)}>
            {/* the building and its roof */}
            <mesh material={concrete} position={[0, -4.1, 9]}><Bevel args={[22, 8, 40]} /></mesh>
            <mesh position={[0, -0.05, 9]}><Bevel args={[22, 0.1, 40]} /><meshStandardMaterial map={roofFloor} roughness={0.9} /></mesh>
            {/* parapet */}
            <mesh material={concrete} position={[11, 0.45, 9]}><Bevel args={[0.3, 0.9, 40]} /></mesh>
            <mesh material={concrete} position={[-11, 0.45, 9]}><Bevel args={[0.3, 0.9, 40]} /></mesh>
            <mesh material={concrete} position={[0, 0.45, 29]}><Bevel args={[22, 0.9, 0.3]} /></mesh>

            {/* workshop: a lean-to shed on the roof — bench, pegboard, work lamp, the tools of the trade.
                Turned to face the skills camera (SHOT.shop), which looks past his left shoulder. */}
            <group position={[3.3, 0, 3.5]} rotation={[0, 0.5, 0]}>
                <mesh material={mat('#4a4642', { roughness: 0.95 })} position={[0, 0.02, 0.1]}><Bevel args={[4.4, 0.04, 2.4]} /></mesh>
                {[[-2.05, -0.95, 2.75], [2.05, -0.95, 2.75], [-2.05, 1.05, 2.25], [2.05, 1.05, 2.25]].map(([x, z, h]) => <mesh key={`${x}${z}`} material={metal} position={[x, h / 2, z]}><Bevel args={[0.09, h, 0.09]} /></mesh>)}
                <mesh position={[0, 2.55, 0.05]} rotation={[-Math.PI / 2 + 0.24, 0, 0]}>
                    <planeGeometry args={[4.6, 2.4]} />
                    <meshStandardMaterial map={roofTex} metalness={0.6} roughness={0.45} side={THREE.DoubleSide} />
                </mesh>
                <mesh material={wood} position={[0, 0.95, 0]}><Bevel args={[3.4, 0.1, 1.1]} /></mesh>
                <mesh material={wood} position={[0, 0.25, 0]}><Bevel args={[3.2, 0.05, 0.95]} /></mesh>
                {[[-1.6, -0.45], [1.6, -0.45], [-1.6, 0.45], [1.6, 0.45]].map(([x, z]) => <mesh key={`${x}${z}`} material={metal} position={[x, 0.45, z]}><Bevel args={[0.08, 0.9, 0.08]} /></mesh>)}
                <mesh position={[0, 1.75, 0.56]} rotation={[0, Math.PI, 0]}>
                    <planeGeometry args={[3.6, 1.9]} />
                    <meshStandardMaterial map={pegTex} roughness={0.85} />
                </mesh>
                <mesh material={mat('#6b4a30')} position={[0, 1.75, 0.6]}><Bevel args={[3.7, 2.0, 0.05]} /></mesh>
                {/* the work lamp, a pool of warm light on the bench. Pull it and it swings */}
                <SwingLamp />
                {/* a shelf of tins and jars at the end */}
                <group position={[2.45, 0, 0.35]}>
                    {[0.4, 1.0, 1.6].map(y => <mesh key={y} material={wood} position={[0, y, 0]}><Bevel args={[0.5, 0.04, 0.7]} /></mesh>)}
                    {[-0.3, 0.3].map(z => <mesh key={z} material={metal} position={[0, 0.95, z]}><Bevel args={[0.04, 1.9, 0.04]} /></mesh>)}
                    {[[0.4, -0.18, '#c8412f'], [0.4, 0.1, '#2f6f8f'], [1.0, -0.15, '#e8c547'], [1.0, 0.18, '#d9d6ce'], [1.6, 0.0, '#4a8a4a']].map(([y, z, c], i) => (
                        <mesh key={i} material={mat(c, { roughness: 0.5, metalness: 0.3 })} position={[0, y + 0.13, z]}><cylinderGeometry args={[0.1, 0.1, 0.22, 14]} /></mesh>
                    ))}
                </group>
                <ReactAtom position={[-1.25, 1.35, -0.1]} />
                <Spinner position={[-0.55, 1.3, 0]}>
                    <mesh><icosahedronGeometry args={[0.22, 1]} /><meshBasicMaterial color="#ffffff" wireframe /></mesh>
                </Spinner>
                <Spinner position={[0.05, 1.28, -0.05]} speed={0.4}>
                    <mesh material={glow('#ffffff', 1.6)}><octahedronGeometry args={[0.2, 0]} /></mesh>
                </Spinner>
                <Stopwatch position={[0.6, 1.25, -0.1]} />
                <mesh material={glow('#38bdf8', 1.2)} position={[1.2, 1.2, 0]}><torusKnotGeometry args={[0.11, 0.035, 60, 8]} /></mesh>
                {/* a phone held in a vice */}
                <group position={[0.4, 1.0, 0.25]}>
                    <mesh material={metal} position={[0, 0.08, 0]}><Bevel args={[0.5, 0.16, 0.28]} /></mesh>
                    <mesh material={mat('#141418')} position={[0, 0.42, 0]}><Bevel args={[0.22, 0.46, 0.03]} /></mesh>
                    <mesh material={glow('#61dafb', 0.8)} position={[0, 0.42, -0.017]}><planeGeometry args={[0.19, 0.4]} /></mesh>
                </group>
                <Toolbox position={[-0.9, 1.0, 0.3]} color="#f05138" />
                <Toolbox position={[-1.5, 0, -0.9]} color="#2aa58f" rotation={0.4} />
                {/* a black A-frame for Expo */}
                <mesh material={mat('#141414')} position={[-0.2, 1.12, 0.3]}><coneGeometry args={[0.12, 0.22, 3]} /></mesh>
            </group>
            {/* the four numbers on the stair-house wall, behind the shed */}
            <group position={[7.6, 0, 9.6]} rotation={[0, -2.64 + Math.PI, 0]}>
                <mesh material={concrete} position={[0, 1.6, -0.3]}><Bevel args={[6.2, 3.2, 0.5]} /></mesh>
                {counters.map((t, i) => (
                    <mesh key={i} position={[-2.25 + i * 1.5, 1.7, 0]}>
                        <planeGeometry args={[1.35, 0.85]} />
                        <meshBasicMaterial map={t} toneMapped={false} />
                    </mesh>
                ))}
            </group>
            {/* water tank on its stand, dish, chairs */}
            <group position={[-6.5, 0, 6]}>
                {[[-0.6, -0.6], [0.6, -0.6], [-0.6, 0.6], [0.6, 0.6]].map(([x, z]) => <mesh key={`${x}${z}`} material={metal} position={[x, 0.8, z]}><Bevel args={[0.08, 1.6, 0.08]} /></mesh>)}
                <mesh material={mat('#17171b')} position={[0, 2.4, 0]}><cylinderGeometry args={[0.95, 0.95, 1.6, 16]} /></mesh>
            </group>
            <group position={[-8, 0, 14]} rotation={[0, 0.8, 0]}>
                <mesh material={mat('#e8e6e0')} position={[0, 1.6, 0]} rotation={[0.6, 0, 0]}><sphereGeometry args={[0.7, 16, 8, 0, Math.PI * 2, 0, 0.9]} /></mesh>
                <mesh material={metal} position={[0, 0.7, 0]}><cylinderGeometry args={[0.05, 0.05, 1.4]} /></mesh>
            </group>
            {/* the contact corner: a rug, a low table with two malts, chairs, a cooler, plants, the washing */}
            <mesh position={[2.2, 0.012, 23.4]} rotation={[-Math.PI / 2, 0, 0.3]}>
                <planeGeometry args={[3.2, 2.2]} />
                <meshStandardMaterial map={rug} roughness={0.95} />
            </mesh>
            <group position={[2.2, 0, 23.4]} rotation={[0, 0.3, 0]}>
                <mesh material={wood} position={[0, 0.42, 0]}><Bevel args={[1.0, 0.05, 0.6]} /></mesh>
                {[[-0.44, -0.24], [0.44, -0.24], [-0.44, 0.24], [0.44, 0.24]].map(([x, z]) => <mesh key={`${x}${z}`} material={wood} position={[x, 0.2, z]}><Bevel args={[0.05, 0.4, 0.05]} /></mesh>)}
                {[[-0.2, 0.05], [0.12, -0.1]].map(([x, z]) => (
                    <group key={x} position={[x, 0.45, z]}>
                        <mesh material={mat('#2a1408', { roughness: 0.15, metalness: 0.1 })} position={[0, 0.11, 0]}><cylinderGeometry args={[0.035, 0.04, 0.22, 14]} /></mesh>
                        <mesh material={mat('#2a1408', { roughness: 0.15 })} position={[0, 0.25, 0]}><cylinderGeometry args={[0.014, 0.03, 0.07, 10]} /></mesh>
                        <mesh material={mat('#c9a35a', { metalness: 0.9, roughness: 0.3 })} position={[0, 0.29, 0]}><cylinderGeometry args={[0.016, 0.016, 0.015, 10]} /></mesh>
                    </group>
                ))}
            </group>
            {/* an upturned crate by the parapet, his phone face-down on it: in reach, clear of the words */}
            <group position={[0.6, 0, 21.0]} rotation={[0, 0.5, 0]}>
                <mesh material={mat('#6b4a30', { roughness: 0.8 })} position={[0, 0.21, 0]}><Bevel args={[0.5, 0.42, 0.38]} /></mesh>
                <mesh material={mat('#4e3420', { roughness: 0.85 })} position={[0, 0.3, 0.192]}><Bevel args={[0.36, 0.06, 0.01]} /></mesh>
                <Phone position={[0, 0.425, 0]} />
            </group>
            <group position={[0.0, 0, 24.6]} rotation={[0, 0.7, 0]}>
                <mesh material={mat('#2f6fb0', { roughness: 0.4 })} position={[0, 0.22, 0]}><Bevel args={[0.6, 0.44, 0.4]} /></mesh>
                <mesh material={mat('#f2f2ee', { roughness: 0.4 })} position={[0, 0.47, 0]}><Bevel args={[0.62, 0.07, 0.42]} /></mesh>
            </group>
            {[-2.6, -0.8, 1.2, 3.4, 5.2].map((x, i) => (
                <group key={x} position={[x, 0, 28.3]} scale={0.9 + (i % 2) * 0.25}>
                    <mesh material={mat('#b4643e', { roughness: 0.85 })} position={[0, 0.25, 0]}><cylinderGeometry args={[0.3, 0.22, 0.5, 16]} /></mesh>
                    <Foliage clusters={potClusters} per={70} len={0.42} wid={0.12} seed={120 + i} />
                </group>
            ))}
            <mesh material={mat('#55595f', { metalness: 0.7, roughness: 0.35 })} position={[0, 1.15, 29]}><Bevel args={[22, 0.05, 0.05]} /></mesh>
            <Laundry from={[-2.8, 1.9, 20.5]} to={[-1.6, 1.9, 27]} />
            {[[1.0, 22.5, 0.9], [3.6, 22.3, -0.5], [2.9, 24.7, Math.PI + 0.2]].map(([x, z, r]) => (
                // the monobloc: every Lagos party, every rooftop
                <group key={z} position={[x, 0, z]} rotation={[0, r, 0]}>
                    <mesh material={chair} position={[0, 0.44, 0]}><Bevel args={[0.48, 0.05, 0.46]} /></mesh>
                    <mesh material={chair} position={[0, 0.74, -0.23]} rotation={[-0.12, 0, 0]}><Bevel args={[0.46, 0.56, 0.04]} /></mesh>
                    {[-1, 1].map(sx => <mesh key={sx} material={chair} position={[sx * 0.25, 0.6, -0.02]}><Bevel args={[0.04, 0.04, 0.44]} /></mesh>)}
                    {[[-1, -1], [1, -1], [-1, 1], [1, 1]].map(([sx, sz]) => (
                        <mesh key={`${sx}${sz}`} material={chair} position={[sx * 0.24, 0.21, sz * 0.22]} rotation={[sz * 0.12, 0, -sx * 0.12]}><Bevel args={[0.05, 0.44, 0.05]} /></mesh>
                    ))}
                </group>
            ))}
            {/* string lights over the contact corner */}
            {[[-4, 14], [4, 14], [4, 27], [-4, 27]].map(([x, z]) => <mesh key={`${x}${z}`} material={metal} position={[x, 1.5, z]}><cylinderGeometry args={[0.04, 0.04, 3]} /></mesh>)}
            <StringLights from={[-4, 3, 14]} to={[4, 3, 27]} />
            <StringLights from={[4, 3, 14]} to={[-4, 3, 27]} />
            <PoolPoint color="#ffbf80" intensity={7} distance={12} position={[2, 2.5, 23]} />

            {/* Lagos below: the city, the lagoon, the long bridge */}
            <Scatter geometry={box} material={cityMat} items={city} />
            <mesh position={[60, -7.8, 30]} rotation={[-Math.PI / 2, 0, 0]}>
                <planeGeometry args={[110, 140]} />
                <meshStandardMaterial color="#1c3446" roughness={0.15} metalness={0.6} />
            </mesh>
            <mesh material={mat('#6b6b70')} position={[52, -5.2, 6]} rotation={[0, 0.36, 0]}><Bevel args={[70, 0.5, 1.6]} /></mesh>
            {Array.from({ length: 14 }, (_, i) => (
                <mesh key={i} material={mat('#5a5a60')} position={[22 + i * 4.6, -6.6, 17 - i * 1.7]}><Bevel args={[0.6, 2.6, 0.6]} /></mesh>
            ))}
            <Scatter geometry={lightGeo} material={glow('#ffd59a', 3)} items={bridgeLights} />
        </AtStop>
    );
}
