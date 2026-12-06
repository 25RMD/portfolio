import { useCallback, useMemo, useRef, useState } from 'react';
import { useFrame } from '@react-three/fiber';
import { Html, useTexture } from '@react-three/drei';
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { AtStop, mat, glow, canvasTexture, Scatter, rng, Bevel, mottledTexture, PoolPoint, Touchable, goTo } from '../kit';
import { useHotspot } from '../hotspots';
import { play } from '../sound';

/* Chapter 0: the studio at night.  Chapter 1: the Lagos street outside, before dawn.
   Local axes: +z is the way he walks (toward the hero camera), +x is his left, -x his right. */

// ---- textures ------------------------------------------------------------

function skylineTexture() {
    const r = rng(7);
    return canvasTexture(512, 256, (x, w, h) => {
        const g = x.createLinearGradient(0, 0, 0, h);
        g.addColorStop(0, '#0d1433');
        g.addColorStop(1, '#2a2f5e');
        x.fillStyle = g;
        x.fillRect(0, 0, w, h);
        x.fillStyle = '#ffffff';
        for (let i = 0; i < 40; i++) x.fillRect(r() * w, r() * h * 0.45, 1.5, 1.5);
        let xx = 0;
        while (xx < w) {
            const bw = 30 + r() * 50, bh = 60 + r() * 150;
            x.fillStyle = '#0a0f26';
            x.fillRect(xx, h - bh, bw, bh);
            for (let wy = h - bh + 8; wy < h - 6; wy += 12) {
                for (let wx = xx + 5; wx < xx + bw - 6; wx += 10) {
                    if (r() < 0.35) { x.fillStyle = r() < 0.7 ? '#ffd27a' : '#9fd0ff'; x.fillRect(wx, wy, 5, 6); }
                }
            }
            xx += bw + 4;
        }
    });
}

const CODE = `import { useFrame } from '@react-three/fiber'

export function Walk({ daniel, path }) {
  useFrame(() => {
    const p = journey.progress
    const { pos, fwd } = path.frameAt(p)
    daniel.position.copy(pos)
    daniel.lookAt(pos.add(fwd))
    // stride from distance, never from time
    walk.time = distance / STRIDE
  })
  return <World chapter={next} />
}

// 25RMD — build things that feel alive
`;
const KEYWORDS = new Set(['import', 'from', 'export', 'function', 'const', 'return', 'new']);

/** A monitor that types the code above, line by line, forever. */
function useTypingScreen() {
    const tex = useMemo(() => canvasTexture(512, 320, () => {}), []);
    const st = useRef({ n: 0, acc: 0, hold: 0 });
    useFrame((_, dt) => {
        const s = st.current;
        s.acc += dt;
        if (s.acc < 0.045) return;
        s.acc = 0;
        if (s.n >= CODE.length) { s.hold += 0.045 * 1; if (s.hold > 3) { s.n = 0; s.hold = 0; } return; }
        s.n += 1 + Math.floor(Math.random() * 2);
        const c = tex.image.getContext('2d');
        c.fillStyle = '#0d1117';
        c.fillRect(0, 0, 512, 320);
        c.font = '15px Consolas, "Courier New", monospace';
        const lines = CODE.slice(0, s.n).split('\n');
        const first = Math.max(0, lines.length - 17);
        lines.slice(first).forEach((line, i) => {
            let xx = 14;
            const y = 22 + i * 17.5;
            c.fillStyle = '#4b5563';
            c.fillText(String(first + i + 1).padStart(2, ' '), xx, y);
            xx += 30;
            line.split(/(\s+|[(){}<>.,=/])/).forEach(tok => {
                if (!tok) return;
                c.fillStyle = line.trim().startsWith('//') ? '#8b949e' : KEYWORDS.has(tok) ? '#ff7b72' : /^'.*'?$/.test(tok) ? '#a5d6ff' : /^[A-Z]/.test(tok) ? '#d2a8ff' : '#c9d1d9';
                c.fillText(tok, xx, y);
                xx += c.measureText(tok).width;
            });
            if (i === lines.length - 1 - first && Math.floor(performance.now() / 400) % 2) { c.fillStyle = '#ffffff'; c.fillRect(xx + 1, y - 13, 8, 16); }
        });
        tex.needsUpdate = true;
    });
    return tex;
}

function dashboardTexture() {
    const r = rng(11);
    return canvasTexture(512, 320, (x, w, h) => {
        x.fillStyle = '#0d1117';
        x.fillRect(0, 0, w, h);
        // a frame-time graph and a scene tree: the other half of the work
        x.strokeStyle = '#7ee787';
        x.lineWidth = 2;
        x.beginPath();
        for (let i = 0; i < 60; i++) x.lineTo(20 + i * 7.6, 120 - 40 * r() * (i % 9 === 0 ? 1.4 : 0.4));
        x.stroke();
        x.fillStyle = '#c9d1d9';
        x.font = '15px Consolas, monospace';
        x.fillText('16.6 ms · 60 fps · 142 draw calls', 20, 34);
        ['Scene', '  Studio', '  Street', '  Daniel', '    Armature', '  Portal ×6', '  Precog', '    Lighthouse'].forEach((t, i) => {
            x.fillStyle = i === 3 ? '#ffffff' : '#8b949e';
            x.fillText(t, 20, 170 + i * 18);
        });
    });
}

function rainTexture() {
    const r = rng(17);
    const t = canvasTexture(256, 256, (x, w, h) => {
        x.clearRect(0, 0, w, h);
        for (let i = 0; i < 70; i++) {
            const px = r() * w, py = r() * h, len = 6 + r() * 30;
            x.strokeStyle = `rgba(200,215,255,${0.15 + r() * 0.35})`;
            x.lineWidth = 1 + r();
            x.beginPath(); x.moveTo(px, py); x.lineTo(px + 1, py + len); x.stroke();
            x.fillStyle = 'rgba(220,230,255,0.5)';
            x.beginPath(); x.arc(px + 1, py + len, 1.6, 0, Math.PI * 2); x.fill();
        }
    });
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.repeat.set(2, 1.2);
    return t;
}

/** Ankara-style print for the rug: concentric circles, triangles and dots. */
function ankaraTexture() {
    const t = canvasTexture(512, 512, (x, w, h) => {
        x.fillStyle = '#5a1018';
        x.fillRect(0, 0, w, h);
        const cols = ['#b98a2e', '#1e3a4f', '#d9cdb4', '#1a1414'];
        for (let gy = 0; gy < 4; gy++) for (let gx = 0; gx < 4; gx++) {
            const cx = gx * 128 + 64 + (gy % 2) * 64, cy = gy * 128 + 64;
            [52, 40, 28, 14].forEach((rad, i) => {
                x.fillStyle = cols[(i + gx + gy) % cols.length];
                x.beginPath(); x.arc(cx % w, cy, rad, 0, Math.PI * 2); x.fill();
            });
            x.fillStyle = '#f2c230';
            for (let k = 0; k < 4; k++) {
                const a = k * Math.PI / 2 + Math.PI / 4;
                const tx = cx + Math.cos(a) * 70, ty = cy + Math.sin(a) * 70;
                x.beginPath(); x.moveTo(tx, ty - 10); x.lineTo(tx + 9, ty + 8); x.lineTo(tx - 9, ty + 8); x.closePath(); x.fill();
            }
        }
    });
    return t;
}

function planksTexture() {
    const r = rng(9);
    const t = canvasTexture(512, 512, (x, w, h) => {
        const cols = ['#6b4a35', '#5e4130', '#74513a', '#674733'];
        for (let i = 0; i < 8; i++) {
            let y = 0;
            while (y < h) {
                const len = 120 + r() * 260;
                x.fillStyle = cols[Math.floor(r() * cols.length)];
                x.fillRect(i * 64, y, 63, len);
                x.fillStyle = 'rgba(0,0,0,0.25)';
                x.fillRect(i * 64, y + len - 2, 64, 2);
                for (let g = 0; g < 6; g++) { x.fillStyle = 'rgba(0,0,0,0.06)'; x.fillRect(i * 64 + r() * 60, y, 1, len); }
                y += len;
            }
            x.fillStyle = 'rgba(0,0,0,0.35)';
            x.fillRect(i * 64 + 63, 0, 1, h);
        }
    });
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.repeat.set(3, 3);
    return t;
}

function neonTexture(text) {
    return canvasTexture(512, 160, (x, w, h) => {
        x.clearRect(0, 0, w, h);
        x.font = '500 104px Geist, Helvetica, Arial, sans-serif';
        x.textAlign = 'center';
        x.textBaseline = 'middle';
        x.shadowColor = '#b9c6ff';
        x.shadowBlur = 24;
        x.fillStyle = '#f4f6ff';
        x.fillText(text, w / 2, h / 2 + 6);
        x.shadowBlur = 0;
        x.fillText(text, w / 2, h / 2 + 6);
    });
}

function danfoSideTexture() {
    return canvasTexture(256, 96, (x, w, h) => {
        x.clearRect(0, 0, w, h);
        x.fillStyle = '#f2c230';
        x.fillRect(10, 30, 236, 46);
        x.fillStyle = '#1d2a33';
        for (let i = 0; i < 6; i++) x.fillRect(22 + i * 36, 36, 28, 18);
        x.fillStyle = '#141414';
        x.fillRect(10, 58, 236, 5);
        x.beginPath(); x.arc(60, 78, 12, 0, Math.PI * 2); x.arc(200, 78, 12, 0, Math.PI * 2); x.fill();
        x.fillStyle = '#fff4c8';
        x.fillRect(240, 62, 6, 6);
    });
}

function softDot() {
    return canvasTexture(64, 64, (x) => {
        const g = x.createRadialGradient(32, 32, 0, 32, 32, 32);
        g.addColorStop(0, 'rgba(255,255,255,0.8)');
        g.addColorStop(1, 'rgba(255,255,255,0)');
        x.fillStyle = g;
        x.fillRect(0, 0, 64, 64);
    });
}

// ---- studio props ----------------------------------------------------------

export const POSTERS = ['blacklotus', 'eewellness', 'tomsu', 'tracklearn', 'platz', 'precog'].map(n => `/images/projects/${n}.jpg`);
const POSTER_SLUGS = ['black-lotus', 'ee-wellness', 'tomsu-foundation', 'tracklearn', 'platz', 'precog'];

function Posters() {
    const maps = useTexture(POSTERS);
    maps.forEach(t => { t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; });
    const frame = mat('#141414', { roughness: 0.5 });
    // four on the back wall left of the window, two on the right-hand wall
    const spots = [
        { p: [-3.55, 2.75, -4.08], r: 0 }, { p: [-2.45, 2.75, -4.08], r: 0 },
        { p: [-3.55, 1.45, -4.08], r: 0 }, { p: [-2.45, 1.45, -4.08], r: 0 },
        { p: [4.38, 2.5, -2.4], r: -Math.PI / 2 }, { p: [4.38, 2.5, -1.2], r: -Math.PI / 2 },
    ];
    const w = 0.82, h = 1.02;
    // each poster is a door: click it and he walks you to that project
    return spots.map((s, i) => (
        <Touchable key={i} position={s.p} rotation={[0, s.r, (i % 3 - 1) * 0.012]} lift={0} grow={0.05} onClick={() => goTo(POSTER_SLUGS[i])}>
            <mesh material={frame}><Bevel args={[w + 0.08, h + 0.08, 0.04]} /></mesh>
            <mesh position={[0, 0, 0.022]}>
                <planeGeometry args={[w, h]} />
                <meshStandardMaterial map={maps[i]} roughness={0.6} />
            </mesh>
        </Touchable>
    ));
}

function DeskLamp({ lightRef, onToggle }) {
    const metal = mat('#1d1d22', { metalness: 0.6, roughness: 0.35 });
    return (
        <Touchable position={[-1.05, 0.8, 0.12]} lift={0.02} onClick={onToggle} hit={[0.7, 0.8, 0.4]} hitAt={[0.25, 0.4, 0]}>
            <mesh material={metal} position={[0, 0.02, 0]}><cylinderGeometry args={[0.12, 0.14, 0.04, 20]} /></mesh>
            <mesh material={metal} position={[0.08, 0.26, 0]} rotation={[0, 0, -0.35]}><Bevel args={[0.025, 0.5, 0.025]} /></mesh>
            <mesh material={metal} position={[0.27, 0.55, 0]} rotation={[0, 0, 1.1]}><Bevel args={[0.025, 0.44, 0.025]} /></mesh>
            <group position={[0.46, 0.5, 0]} rotation={[0, 0, -0.5]}>
                <mesh material={mat('#26262b', { roughness: 0.35, metalness: 0.6, side: THREE.DoubleSide })}><cylinderGeometry args={[0.035, 0.12, 0.18, 24, 1, true]} /></mesh>
                <mesh material={glow('#ffcf8a', 4)} position={[0, -0.04, 0]}><sphereGeometry args={[0.05, 12, 8]} /></mesh>
            </group>
            <PoolPoint ref={lightRef} color="#ffb867" intensity={7} distance={7} decay={1.6} position={[0.5, 0.35, 0.15]} />
        </Touchable>
    );
}

function Mug() {
    const steam = useRef();
    const dot = useMemo(() => softDot(), []);
    useFrame(({ clock }) => {
        if (!steam.current) return;
        steam.current.children.forEach((sp, i) => {
            const k = (clock.elapsedTime * 0.35 + i / 6) % 1;
            sp.position.set(Math.sin(k * 6 + i) * 0.03, 0.14 + k * 0.45, 0);
            sp.material.opacity = 0.22 * Math.sin(k * Math.PI);
            sp.scale.setScalar(0.06 + k * 0.12);
        });
    });
    return (
        <group position={[0.85, 0.8, 0.22]}>
            <mesh material={mat('#f5f1ea', { roughness: 0.4 })} position={[0, 0.06, 0]}><cylinderGeometry args={[0.05, 0.045, 0.12, 16]} /></mesh>
            <mesh material={mat('#f5f1ea', { roughness: 0.4 })} position={[0.055, 0.06, 0]}><torusGeometry args={[0.03, 0.008, 6, 12]} /></mesh>
            <group ref={steam}>
                {Array.from({ length: 6 }, (_, i) => (
                    <sprite key={i}><spriteMaterial map={dot} transparent depthWrite={false} opacity={0} /></sprite>
                ))}
            </group>
        </group>
    );
}

function Keyboard() {
    const keys = useMemo(() => {
        const out = [];
        for (let row = 0; row < 4; row++) for (let col = 0; col < 14; col++) {
            out.push({ x: -0.32 + col * 0.049, y: 0.018, z: -0.07 + row * 0.047, s: [0.04, 0.014, 0.038] });
        }
        return out;
    }, []);
    const box = useMemo(() => new THREE.BoxGeometry(1, 1, 1), []);
    return (
        <group position={[0, 0.8, 0.22]}>
            <mesh material={mat('#1c1c20', { roughness: 0.5 })}><Bevel args={[0.72, 0.02, 0.22]} /></mesh>
            <Scatter geometry={box} material={mat('#2c2c33', { roughness: 0.6 })} items={keys} />
        </group>
    );
}

function FairyLights() {
    const bulbs = useMemo(() => Array.from({ length: 19 }, (_, i) => {
        const t = i / 18;
        return { x: -1.5 + t * 3.5, y: 3.12 - Math.sin(t * Math.PI) * 0.22 - (i % 2) * 0.03, z: -4.05 };
    }), []);
    const geo = useMemo(() => new THREE.SphereGeometry(0.035, 8, 6), []);
    return <Scatter geometry={geo} material={glow('#ffc76b', 5)} items={bulbs} />;
}

/** A danfo crossing the street below the window. */
function WindowTraffic() {
    const ref = useRef();
    const tex = useMemo(() => danfoSideTexture(), []);
    useFrame(({ clock }) => {
        if (!ref.current) return;
        const k = (clock.elapsedTime * 0.11) % 1;
        ref.current.position.x = -3 + k * 6.5;
    });
    return (
        <mesh ref={ref} position={[0, 1.2, -4.235]}>
            <planeGeometry args={[0.7, 0.26]} />
            <meshBasicMaterial map={tex} transparent toneMapped={false} />
        </mesh>
    );
}

export function Studio() {
    const code = useTypingScreen();
    const dash = useMemo(() => dashboardTexture(), []);
    const sky = useMemo(() => skylineTexture(), []);
    const rain = useMemo(() => rainTexture(), []);
    const rug = useMemo(() => ankaraTexture(), []);
    const planks = useMemo(() => planksTexture(), []);
    const neon = useMemo(() => neonTexture('25RMD'), []);
    const wall = mat('#2b2a33');
    const wood = mat('#6b4a35');
    const dark = mat('#17171b', { roughness: 0.6 });
    const books = useMemo(() => {
        const r = rng(5);
        const out = [];
        const cols = ['#9c1220', '#f2c230', '#2f6f8f', '#e6e1d6', '#3f7d4a', '#d0694a'];
        for (let shelf = 0; shelf < 3; shelf++) {
            let z = -3.6;
            while (z < -1.2) {
                const t = 0.08 + r() * 0.08, hh = 0.28 + r() * 0.12;
                out.push({ x: -4.15, y: 0.9 + shelf * 0.62 + hh / 2, z: z + t / 2, s: [0.26, hh, t], color: cols[Math.floor(r() * cols.length)], rx: r() < 0.1 ? 0.15 : 0 });
                z += t + 0.01;
            }
        }
        return out;
    }, []);
    const bookGeo = useMemo(() => new THREE.BoxGeometry(1, 1, 1), []);
    const bookMat = useMemo(() => new THREE.MeshStandardMaterial({ roughness: 0.8 }), []);
    const lamp = useRef();
    const lampWant = useRef(true);
    const lampOn = useRef(1);
    const toggleLamp = useCallback(() => { lampWant.current = !lampWant.current; }, []);
    const neonMat = useRef();
    useFrame(({ clock }, dt) => {
        const t = clock.elapsedTime;
        lampOn.current += ((lampWant.current ? 1 : 0.04) - lampOn.current) * 0.18;
        if (lamp.current) lamp.current.intensity = (7 + Math.sin(t * 3.1) * 0.15) * lampOn.current;
        rain.offset.y += dt * 0.12;
        // the neon buzzes and, once in a while, stutters
        if (neonMat.current) neonMat.current.opacity = Math.sin(t * 0.7) > 0.985 && Math.sin(t * 40) > 0 ? 0.35 : 1;
    });

    return (
        <AtStop index={0} visibleRange={1}>
            {/* floor and rug */}
            <mesh position={[0, -0.1, -1]}>
                <Bevel args={[9, 0.2, 8]} />
                <meshStandardMaterial map={planks} roughness={0.75} />
            </mesh>
            <mesh position={[0, 0.012, -0.6]} rotation={[-Math.PI / 2, 0, 0]}>
                <circleGeometry args={[1.6, 48]} />
                <meshStandardMaterial map={rug} roughness={0.95} />
            </mesh>
            {/* back wall with a window onto the city */}
            <mesh material={wall} position={[-2.75, 2, -4.2]}><Bevel args={[3.5, 4, 0.2]} /></mesh>
            <mesh material={wall} position={[3.25, 2, -4.2]}><Bevel args={[2.5, 4, 0.2]} /></mesh>
            <mesh material={wall} position={[0.25, 3.5, -4.2]}><Bevel args={[3.5, 1, 0.2]} /></mesh>
            <mesh material={wall} position={[0.25, 0.5, -4.2]}><Bevel args={[3.5, 1, 0.2]} /></mesh>
            <mesh position={[0.25, 2, -4.25]}>
                <planeGeometry args={[3.5, 2]} />
                <meshBasicMaterial map={sky} toneMapped={false} />
            </mesh>
            <WindowTraffic />
            <mesh position={[0.25, 2, -4.215]}>
                <planeGeometry args={[3.5, 2]} />
                <meshBasicMaterial map={rain} transparent depthWrite={false} toneMapped={false} />
            </mesh>
            {/* window frame, sill and mullion */}
            <mesh material={dark} position={[0.25, 2, -4.12]}><Bevel args={[0.06, 2, 0.06]} /></mesh>
            <mesh material={dark} position={[0.25, 2.0, -4.12]}><Bevel args={[3.5, 0.05, 0.05]} /></mesh>
            <mesh material={wood} position={[0.25, 0.98, -4.02]}><Bevel args={[3.7, 0.06, 0.28]} /></mesh>
            <FairyLights />
            {/* side walls */}
            <mesh material={wall} position={[4.5, 2, -1.6]}><Bevel args={[0.2, 4, 5.4]} /></mesh>
            <mesh material={wall} position={[-4.5, 2, -1.6]}><Bevel args={[0.2, 4, 5.4]} /></mesh>
            {/* the six projects, framed */}
            <Posters />
            {/* neon wordmark above the desk */}
            <mesh position={[2.7, 2.75, -4.08]}>
                <planeGeometry args={[1.7, 0.53]} />
                <meshBasicMaterial ref={neonMat} map={neon} transparent color={new THREE.Color(2.2, 2.2, 2.2)} toneMapped={false} depthWrite={false} />
            </mesh>
            <PoolPoint color="#c9d2ff" intensity={2.5} distance={4} position={[2.7, 2.6, -3.6]} />
            {/* desk: two monitors (one typing his code), keyboard, mug, lamp, chair */}
            <group position={[2.6, 0, -3.3]}>
                <mesh material={wood} position={[0, 0.76, 0]}><Bevel args={[2.6, 0.08, 0.95]} /></mesh>
                {[-1.2, 1.2].map(x => <mesh key={x} material={dark} position={[x, 0.38, 0]}><Bevel args={[0.06, 0.76, 0.85]} /></mesh>)}
                {[[-0.55, code, 0.18], [0.6, dash, -0.18]].map(([x, t, ry]) => (
                    <group key={x} position={[x, 1.25, -0.15]} rotation={[0, ry, 0]}>
                        <mesh material={dark}><Bevel args={[1.05, 0.66, 0.05]} /></mesh>
                        <mesh position={[0, 0, 0.03]}><planeGeometry args={[0.98, 0.6]} /><meshBasicMaterial map={t} toneMapped={false} /></mesh>
                        <mesh material={dark} position={[0, -0.42, -0.02]}><Bevel args={[0.06, 0.24, 0.06]} /></mesh>
                        <mesh material={dark} position={[0, -0.53, 0]}><Bevel args={[0.3, 0.02, 0.2]} /></mesh>
                    </group>
                ))}
                <PoolPoint color="#7aa2ff" intensity={1.6} distance={2.5} position={[0, 1.2, 0.4]} />
                <Keyboard />
                <Mug />
                <DeskLamp lightRef={lamp} onToggle={toggleLamp} />
                {/* headphones resting on the desk */}
                <mesh material={dark} position={[-0.75, 0.84, 0.25]} rotation={[Math.PI / 2, 0, 0.4]}><torusGeometry args={[0.1, 0.015, 6, 20, Math.PI]} /></mesh>
                <group position={[0, 0, 0.9]} rotation={[0, 0.35, 0]}>
                    <mesh material={dark} position={[0, 0.48, 0]}><Bevel args={[0.55, 0.08, 0.55]} /></mesh>
                    <mesh material={dark} position={[0, 0.85, 0.26]}><Bevel args={[0.55, 0.7, 0.06]} /></mesh>
                    <mesh material={dark} position={[0, 0.24, 0]}><cylinderGeometry args={[0.04, 0.04, 0.48]} /></mesh>
                    {/* the jacket he grabs on the way out */}
                    <mesh material={mat('#74787d')} position={[0, 0.95, 0.31]}><Bevel args={[0.5, 0.55, 0.04]} /></mesh>
                </group>
            </group>
            {/* shelf of books on his right */}
            <mesh material={wood} position={[-4.2, 1.5, -2.4]}><Bevel args={[0.35, 3, 2.6]} /></mesh>
            <Scatter geometry={bookGeo} material={bookMat} items={books} />
            {/* plant */}
            <group position={[-3.4, 0, -3.5]}>
                <mesh material={mat('#c8643f')} position={[0, 0.25, 0]}><cylinderGeometry args={[0.28, 0.22, 0.5, 14]} /></mesh>
                {[0, 1, 2, 3, 4, 5, 6, 7].map(i => (
                    <mesh key={i} material={mat(i % 2 ? '#3f7d4a' : '#4f9a5a')} position={[Math.cos(i) * 0.15, 0.95 + (i % 3) * 0.1, Math.sin(i) * 0.15]} rotation={[Math.cos(i * 2) * 0.55, i, Math.sin(i * 2) * 0.55]}>
                        <coneGeometry args={[0.13, 1.0 + (i % 3) * 0.2, 5]} />
                    </mesh>
                ))}
            </group>
            <PoolPoint color="#8ea2ff" intensity={4} distance={9} position={[0.3, 2, -3.4]} />
        </AtStop>
    );
}

// ---- the street -------------------------------------------------------------

const CALLS = ['Obalende! CMS! Enter with your change!', 'Oshodi! Oshodi! One chance!', 'Yaba! Ojuelegba! Shift, shift!', 'Lekki! Ajah! Wole, wole!'];

function Figure({ position, rotation = 0, color = '#2f6f8f', lean = 0, scale = 1 }) {
    return (
        <group position={position} rotation={[0, rotation, lean]} scale={scale}>
            <mesh material={mat(color)} position={[0, 0.95, 0]}><capsuleGeometry args={[0.2, 0.55, 4, 8]} /></mesh>
            <mesh material={mat('#4a2c1c')} position={[0, 1.55, 0]}><sphereGeometry args={[0.15, 12, 10]} /></mesh>
            <mesh material={mat('#222')} position={[0, 0.35, 0]}><Bevel args={[0.3, 0.6, 0.2]} /></mesh>
        </group>
    );
}

function Danfo({ position, rotation = 0, moving = false, slogan = "GOD'S TIME IS THE BEST", conductor = false }) {
    const ref = useRef();
    const body = useRef();
    const [say, setSay] = useState(null);
    const sayTimer = useRef(0);
    const yellow = mat('#f2c230');
    const black = mat('#141414');
    const chrome = mat('#b9bcc2', { metalness: 0.8, roughness: 0.25 });
    const glass = mat('#1d2a33', { roughness: 0.15, metalness: 0.4 });
    const sloganTex = useMemo(() => canvasTexture(512, 64, (x, w, h) => {
        x.clearRect(0, 0, w, h);
        x.fillStyle = '#141414';
        x.font = 'italic 900 40px Epilogue, "Arial Black", sans-serif';
        x.textAlign = 'center';
        x.textBaseline = 'middle';
        x.fillText(slogan, w / 2, h / 2 + 2, w * 0.95);
    }), [slogan]);
    const beamMat = useMemo(() => new THREE.MeshBasicMaterial({ color: '#fff1c4', transparent: true, opacity: 0.03, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, toneMapped: false }), []);
    const handlers = useMemo(() => ({
        onEnter: () => { setSay(CALLS[Math.floor(Math.random() * CALLS.length)]); sayTimer.current = 2.6; },
        onClick: () => { play('honk'); setSay(CALLS[Math.floor(Math.random() * CALLS.length)]); sayTimer.current = 2.6; },
    }), []);
    useHotspot(body, handlers);
    useFrame((_, dt) => {
        if (sayTimer.current > 0) { sayTimer.current -= dt; if (sayTimer.current <= 0) setSay(null); }
        if (!moving || !ref.current) return;
        ref.current.position.z += dt * 2.4;
        if (ref.current.position.z > 16) ref.current.position.z = -20;
    });
    return (
        <group ref={ref} position={position} rotation={[0, rotation, 0]}>
            <group ref={body}>
                {/* body, window band, nose */}
                <mesh material={yellow} position={[0, 1.15, 0]}><Bevel args={[1.9, 1.5, 4.4]} /></mesh>
                <mesh material={yellow} position={[0, 0.65, 2.05]}><Bevel args={[1.9, 0.55, 0.5]} /></mesh>
                <mesh material={glass} position={[0, 1.5, 0]}><Bevel args={[1.94, 0.5, 3.6]} /></mesh>
                <mesh material={glass} position={[0, 1.4, 2.21]} rotation={[-0.15, 0, 0]}><Bevel args={[1.7, 0.6, 0.02]} /></mesh>
                {/* the black stripes every danfo wears */}
                {[0.25, 0.95].map(y => <mesh key={y} material={black} position={[0, y, 0]}><Bevel args={[1.96, 0.08, 4.42]} /></mesh>)}
                {/* open sliding door on the kerb side */}
                <mesh material={mat('#0b0b0d')} position={[-0.96, 1.05, 0.9]}><Bevel args={[0.02, 1.15, 0.8]} /></mesh>
                {/* bumpers, grille, lights */}
                <mesh material={chrome} position={[0, 0.32, 2.32]}><Bevel args={[1.95, 0.12, 0.1]} /></mesh>
                <mesh material={chrome} position={[0, 0.32, -2.24]}><Bevel args={[1.95, 0.12, 0.1]} /></mesh>
                <mesh material={black} position={[0, 0.65, 2.31]}><Bevel args={[0.8, 0.22, 0.02]} /></mesh>
                {[-0.65, 0.65].map(x => <mesh key={x} material={glow('#fff4c8', 3)} position={[x, 0.7, 2.31]}><Bevel args={[0.3, 0.16, 0.02]} /></mesh>)}
                {[-0.75, 0.75].map(x => <mesh key={x} material={glow('#ff3b2f', 2)} position={[x, 0.7, -2.21]}><Bevel args={[0.2, 0.2, 0.02]} /></mesh>)}
                {[-1.02, 1.02].map(x => <mesh key={x} material={black} position={[x, 1.45, 2.0]}><Bevel args={[0.1, 0.18, 0.04]} /></mesh>)}
                {/* the slogan across the back */}
                <mesh position={[0, 1.15, -2.215]} rotation={[0, Math.PI, 0]}>
                    <planeGeometry args={[1.8, 0.24]} />
                    <meshBasicMaterial map={sloganTex} transparent />
                </mesh>
                {/* roof rack with luggage */}
                <mesh material={black} position={[0, 1.95, 0]}><Bevel args={[1.7, 0.04, 3.4]} /></mesh>
                {[-0.82, 0.82].map(x => <mesh key={x} material={black} position={[x, 2.05, 0]}><Bevel args={[0.04, 0.2, 3.4]} /></mesh>)}
                <mesh material={mat('#2f6f8f')} position={[-0.3, 2.15, 0.6]} rotation={[0, 0.2, 0]}><Bevel args={[0.7, 0.36, 0.5]} /></mesh>
                <mesh material={mat('#d0694a')} position={[0.35, 2.1, -0.5]}><cylinderGeometry args={[0.22, 0.22, 0.8, 10]} /></mesh>
                <mesh material={mat('#e6e1d6')} position={[0.1, 2.12, -1.2]} rotation={[0, -0.3, 0]}><Bevel args={[0.6, 0.3, 0.45]} /></mesh>
                {/* wheels with hubs */}
                {[[-0.9, 1.4], [0.9, 1.4], [-0.9, -1.4], [0.9, -1.4]].map(([x, z]) => (
                    <group key={`${x}${z}`} position={[x, 0.36, z]} rotation={[0, 0, Math.PI / 2]}>
                        <mesh material={black}><cylinderGeometry args={[0.36, 0.36, 0.25, 16]} /></mesh>
                        <mesh material={chrome} position={[0, x > 0 ? 0.13 : -0.13, 0]}><cylinderGeometry args={[0.16, 0.16, 0.02, 12]} /></mesh>
                    </group>
                ))}
                {conductor && <Figure position={[-1.0, 0.1, 0.95]} rotation={-0.4} lean={0.25} color="#e6e1d6" scale={0.95} />}
            </group>
            {/* headlight beams through the dawn haze */}
            {[-0.65, 0.65].map(x => (
                <mesh key={x} material={beamMat} position={[x, 0.65, 2.31 + 3]} rotation={[-Math.PI / 2 - 0.06, 0, 0]}>
                    <coneGeometry args={[0.9, 6, 16, 1, true]} />
                </mesh>
            ))}
            {say && (
                <Html position={[-1.2, 2.7, 0.9]} center zIndexRange={[5, 0]}>
                    <p className="bubble">{say}</p>
                </Html>
            )}
        </group>
    );
}

// Every shop on the street is one of his tools.
const SIGNS = [
    ['React & Sons Ent.', '#1f5fa8', '#ffffff'],
    ['Three.js Motors', '#9c1220', '#ffe9a8'],
    ['WebGL Vulcanizer', '#f2c230', '#141414'],
    ['GSAP Timing Ltd', '#2f8f5b', '#ffffff'],
    ['Tailwind Tailors', '#e6e1d6', '#9c1220'],
    ['Expo Provisions', '#141414', '#f2c230'],
    ['Swift Express', '#d0694a', '#ffffff'],
    ['Kotlin Kitchen', '#2f6f8f', '#ffffff'],
];

function paintedSign(text, bg, fg) {
    return canvasTexture(512, 128, (x, w, h) => {
        x.fillStyle = bg;
        x.fillRect(0, 0, w, h);
        x.strokeStyle = fg;
        x.lineWidth = 5;
        x.strokeRect(10, 10, w - 20, h - 20);
        x.fillStyle = fg;
        x.font = '900 54px Epilogue, "Arial Black", sans-serif';
        x.textAlign = 'center';
        x.textBaseline = 'middle';
        x.fillText(text, w / 2, h / 2 - 6, w * 0.86);
        x.font = '500 18px Epilogue, Arial, sans-serif';
        x.fillText('Est. 2022 · Lagos · No credit today', w / 2, h - 26);
        // weathering
        const r = rng(text.length);
        for (let i = 0; i < 60; i++) { x.fillStyle = `rgba(0,0,0,${r() * 0.12})`; x.fillRect(r() * w, r() * h, 2 + r() * 10, 1 + r() * 3); }
    });
}

function Okada({ position, rotation = 0, color = '#9c1220' }) {
    return (
        <group position={position} rotation={[0, rotation, 0]}>
            {[-0.55, 0.55].map(z => <mesh key={z} material={mat('#141414')} position={[0, 0.3, z]} rotation={[0, Math.PI / 2, 0]}><torusGeometry args={[0.28, 0.07, 8, 18]} /></mesh>)}
            <mesh material={mat(color)} position={[0, 0.6, 0]}><Bevel args={[0.25, 0.25, 1.0]} /></mesh>
            <mesh material={mat('#141414')} position={[0, 0.78, -0.1]}><Bevel args={[0.3, 0.1, 0.6]} /></mesh>
            <mesh material={mat('#9a9da3', { metalness: 0.7, roughness: 0.3 })} position={[0, 0.95, 0.5]} rotation={[0, 0, Math.PI / 2]}><cylinderGeometry args={[0.02, 0.02, 0.6]} /></mesh>
        </group>
    );
}

// ---- street facades: painted per building, so no two read alike --------------

const PX = 48; // canvas pixels per metre

/** One building's street face: shopfront, louvred windows, bars, stains. Returns colour and glow maps. */
function facadeTextures(b, seed) {
    const r = rng(seed);
    const W = Math.round(b.w * PX), H = Math.round(b.h * PX);
    const lit = [];
    const map = canvasTexture(W, H, (x) => {
        x.fillStyle = b.color;
        x.fillRect(0, 0, W, H);
        // weathered render: soft blotches and a dirt band at the foot
        for (let i = 0; i < 60; i++) {
            const cx = r() * W, cy = r() * H, rad = 10 + r() * 60;
            const g = x.createRadialGradient(cx, cy, 0, cx, cy, rad);
            g.addColorStop(0, r() < 0.5 ? 'rgba(0,0,0,0.08)' : 'rgba(255,255,255,0.06)');
            g.addColorStop(1, 'rgba(0,0,0,0)');
            x.fillStyle = g;
            x.fillRect(cx - rad, cy - rad, rad * 2, rad * 2);
        }
        const foot = x.createLinearGradient(0, H - 0.9 * PX, 0, H);
        foot.addColorStop(0, 'rgba(40,25,15,0)');
        foot.addColorStop(1, 'rgba(40,25,15,0.45)');
        x.fillStyle = foot;
        x.fillRect(0, H - 0.9 * PX, W, 0.9 * PX);

        // ground floor: a shop behind a rolling shutter, half up, or wide open and lit
        const sx = 0.35 * PX, sw = W - 0.7 * PX, sy = H - 2.7 * PX, sh = 2.5 * PX;
        const open = r() < 0.45;
        if (open) {
            const g = x.createLinearGradient(0, sy, 0, sy + sh);
            g.addColorStop(0, '#ffc77a');
            g.addColorStop(1, '#8a4a22');
            x.fillStyle = g;
            x.fillRect(sx, sy, sw, sh);
            // shelves and goods in silhouette
            x.fillStyle = 'rgba(40,20,10,0.55)';
            for (let s = 0; s < 3; s++) x.fillRect(sx + 6, sy + sh * (0.25 + s * 0.25), sw - 12, 4);
            for (let k = 0; k < 24; k++) x.fillRect(sx + 8 + r() * (sw - 20), sy + sh * (0.12 + Math.floor(r() * 3) * 0.25), 6 + r() * 10, 8 + r() * 12);
            lit.push([sx, sy, sw, sh, 1]);
        } else {
            const up = 0.25 + r() * 0.35;
            const gy = sy + sh * up;
            for (let y = gy; y < sy + sh; y += 5) { x.fillStyle = (y / 5) % 2 < 1 ? '#7d8087' : '#5f6268'; x.fillRect(sx, y, sw, 5); }
            x.fillStyle = 'rgba(0,0,0,0.25)';
            x.fillRect(sx, gy, sw, 3);
            // the gap under the shutter shows a glow
            const g = x.createLinearGradient(0, sy, 0, gy);
            g.addColorStop(0, '#1b1410');
            g.addColorStop(1, '#ffb066');
            x.fillStyle = g;
            x.fillRect(sx, sy, sw, gy - sy);
            lit.push([sx, sy + (gy - sy) * 0.4, sw, (gy - sy) * 0.6, 0.6]);
            // graffiti-ish stencil on the shutter
            x.fillStyle = 'rgba(20,20,20,0.35)';
            x.font = '900 22px Epilogue, Arial Black, sans-serif';
            x.fillText(r() < 0.5 ? 'POST NO BILL' : 'THIS HOUSE IS NOT FOR SALE', sx + 10, sy + sh - 14, sw - 20);
        }
        x.strokeStyle = 'rgba(30,20,15,0.6)';
        x.lineWidth = 4;
        x.strokeRect(sx, sy, sw, sh);

        // upper floors: louvre windows, some lit behind curtains, some barred
        for (let f = 1; f < b.floors; f++) {
            const fy = H - (f * 3 + 0.2) * PX; // floor line
            x.fillStyle = 'rgba(0,0,0,0.22)';
            x.fillRect(0, fy, W, 5);
            const n = Math.max(1, Math.floor((b.w - 0.6) / 1.6));
            const gap = (W - n * 1.0 * PX) / (n + 1);
            for (let k = 0; k < n; k++) {
                const wx = gap + k * (1.0 * PX + gap), wy = fy - 2.5 * PX, ww = 1.0 * PX, wh = 1.35 * PX;
                const on = r() < 0.38;
                // rain stain down from the sill
                const st = x.createLinearGradient(0, wy + wh, 0, wy + wh + 1.4 * PX);
                st.addColorStop(0, 'rgba(30,20,10,0.28)');
                st.addColorStop(1, 'rgba(30,20,10,0)');
                x.fillStyle = st;
                x.fillRect(wx + 4, wy + wh, ww - 8, 1.4 * PX);
                x.fillStyle = '#2b2622';
                x.fillRect(wx - 4, wy - 4, ww + 8, wh + 8);
                if (on) {
                    const g = x.createLinearGradient(0, wy, 0, wy + wh);
                    g.addColorStop(0, '#ffd59a');
                    g.addColorStop(1, '#c2682e');
                    x.fillStyle = g;
                    x.fillRect(wx, wy, ww, wh);
                    // a curtain drawn to one side
                    x.fillStyle = r() < 0.5 ? 'rgba(150,30,40,0.7)' : 'rgba(40,90,120,0.7)';
                    x.fillRect(r() < 0.5 ? wx : wx + ww * 0.55, wy, ww * 0.45, wh);
                    lit.push([wx, wy, ww, wh, 1]);
                } else {
                    const g = x.createLinearGradient(wx, wy, wx + ww, wy + wh);
                    g.addColorStop(0, '#3a4654');
                    g.addColorStop(1, '#161b22');
                    x.fillStyle = g;
                    x.fillRect(wx, wy, ww, wh);
                }
                // louvre blades
                x.fillStyle = on ? 'rgba(120,60,20,0.35)' : 'rgba(200,220,235,0.18)';
                for (let y = wy + 6; y < wy + wh; y += 9) x.fillRect(wx, y, ww, 2);
                // burglar bars
                if (r() < 0.6) {
                    x.strokeStyle = '#1c1c1c';
                    x.lineWidth = 2;
                    for (let bx = wx + 8; bx < wx + ww; bx += 10) { x.beginPath(); x.moveTo(bx, wy); x.lineTo(bx, wy + wh); x.stroke(); }
                    x.beginPath(); x.arc(wx + ww / 2, wy + 14, ww * 0.35, Math.PI, 0); x.stroke();
                }
                x.fillStyle = 'rgba(230,220,200,0.5)';
                x.fillRect(wx - 6, wy + wh + 4, ww + 12, 4);
                if (r() < 0.4) b.acs.push({ f, u: (wx + ww + 16) / W });
            }
        }
        // parapet
        x.fillStyle = 'rgba(0,0,0,0.25)';
        x.fillRect(0, 0, W, 0.35 * PX);
    });
    const emissive = canvasTexture(W, H, (x) => {
        x.fillStyle = '#000';
        x.fillRect(0, 0, W, H);
        lit.forEach(([lx, ly, lw, lh, k]) => {
            const g = x.createLinearGradient(0, ly, 0, ly + lh);
            g.addColorStop(0, `rgba(255,205,140,${k})`);
            g.addColorStop(1, `rgba(200,110,50,${k * 0.8})`);
            x.fillStyle = g;
            x.fillRect(lx, ly, lw, lh);
        });
    });
    return { map, emissive };
}

/** Buildings along both kerbs. Each box wears its own facade on the street side only. */
function Facades({ blocks }) {
    const mats = useMemo(() => blocks.map((b, i) => {
        const { map, emissive } = facadeTextures(b, 100 + i);
        const face = new THREE.MeshStandardMaterial({ map, emissiveMap: emissive, emissive: '#ffffff', emissiveIntensity: 1.2, roughness: 0.92 });
        const plain = mat(b.color, { roughness: 0.95 });
        // box faces: +x, -x, +y, -y, +z, -z; the street is toward x = 0
        const arr = [plain, plain, mat('#3b3530', { roughness: 0.95 }), plain, plain, plain];
        arr[b.side > 0 ? 1 : 0] = face;
        return arr;
    }), [blocks]);
    const box = useMemo(() => new THREE.BoxGeometry(1, 1, 1), []);
    const acs = useMemo(() => blocks.flatMap(b => b.acs.map(a => ({
        x: b.side * (6.2 + 0.25), y: a.f * 3 + 1.55, z: b.z - b.w / 2 + a.u * b.w, s: [0.5, 0.48, 0.72],
    }))), [blocks]);
    const tanks = useMemo(() => blocks.filter((_, i) => i % 3 !== 1).map((b, i) => ({ x: b.x + b.side * (i % 2 ? 0.8 : -0.6), y: b.h + 0.75, z: b.z + (i % 2 ? 0.6 : -0.7), s: [0.62, 1.1, 0.62] })), [blocks]);
    const tankGeo = useMemo(() => new THREE.CylinderGeometry(1, 0.92, 1, 20), []);
    const acGeo = useMemo(() => new RoundedBoxGeometry(1, 1, 1, 2, 0.06), []);
    return (
        <>
            {blocks.map((b, i) => (
                <mesh key={i} geometry={box} material={mats[i]} position={[b.x, b.h / 2, b.z]} scale={b.s} />
            ))}
            {/* parapet caps */}
            <Scatter geometry={box} material={mat('#6f625a', { roughness: 0.9 })} items={blocks.map(b => ({ x: b.x, y: b.h + 0.08, z: b.z, s: [b.s[0] + 0.25, 0.16, b.s[2] + 0.12] }))} />
            {/* air-conditioners hung on the walls, and the black water tank on every other roof */}
            <Scatter geometry={acGeo} material={mat('#d9d6ce', { roughness: 0.6 })} items={acs} />
            <Scatter geometry={tankGeo} material={mat('#17171a', { roughness: 0.45 })} items={tanks} />
        </>
    );
}

function asphaltTexture() {
    const t = mottledTexture({
        base: '#2c2c31', tones: ['#38383e', '#232328', '#3e3b38', '#1d1d21'], seed: 34, blobs: 700, min: 4, max: 50,
        draw: (x, w, h, r) => {
            // patched potholes and cracks
            for (let i = 0; i < 6; i++) { x.fillStyle = 'rgba(15,15,18,0.55)'; x.fillRect(r() * w, r() * h, 20 + r() * 60, 14 + r() * 40); }
            x.strokeStyle = 'rgba(10,10,12,0.6)';
            x.lineWidth = 1.5;
            for (let i = 0; i < 18; i++) {
                let px = r() * w, py = r() * h;
                x.beginPath(); x.moveTo(px, py);
                for (let k = 0; k < 6; k++) { px += (r() - 0.5) * 40; py += (r() - 0.5) * 40; x.lineTo(px, py); }
                x.stroke();
            }
        },
    });
    t.repeat.set(1, 5);
    return t;
}

export function Street() {
    const blocks = useMemo(() => {
        const r = rng(21);
        const out = [];
        // the colours paint goes after twenty Lagos rainy seasons
        const FACADES = ['#a8966f', '#9a6c52', '#6f8479', '#ab9f8a', '#8c4f3a', '#617286', '#a4874c', '#7c766e'];
        [-1, 1].forEach(side => {
            let z = -19;
            while (z < 16) {
                const w = 3.4 + r() * 2.4, floors = 1 + Math.floor(r() * 3), d = 4 + r() * 2;
                const h = floors * 3 + 0.5;
                out.push({ x: side * (6.2 + d / 2), y: h / 2, z: z + w / 2, s: [d, h, w], color: FACADES[Math.floor(r() * FACADES.length)], side, h, w, floors, acs: [] });
                z += w + 0.25;
            }
        });
        return out;
    }, []);
    const signTex = useMemo(() => SIGNS.map(([t, bg, fg]) => paintedSign(t, bg, fg)), []);
    const lights = useMemo(() => {
        const out = [];
        for (let z = -16; z < 16; z += 8) [-1, 1].forEach(side => out.push({ x: side * 4.3, z: z + (side > 0 ? 4 : 0), side }));
        return out;
    }, []);
    // power lines sag between the poles on each side
    const wires = useMemo(() => {
        const out = [];
        [-1, 1].forEach(side => {
            const poles = lights.filter(l => l.side === side).sort((a, b) => a.z - b.z);
            for (let i = 0; i < poles.length - 1; i++) {
                const a = new THREE.Vector3(poles[i].x, 5.5, poles[i].z), b = new THREE.Vector3(poles[i + 1].x, 5.5, poles[i + 1].z);
                const mid = a.clone().lerp(b, 0.5); mid.y -= 0.7;
                out.push(new THREE.TubeGeometry(new THREE.QuadraticBezierCurve3(a, mid, b), 16, 0.015, 4));
            }
        });
        return out;
    }, [lights]);
    const bulb = useRef();
    const bulbLight = useRef();
    useFrame(({ clock }) => {
        // the generator bulb flickers with the engine
        const f = 0.75 + 0.25 * Math.sin(clock.elapsedTime * 47) * Math.sin(clock.elapsedTime * 3.3);
        if (bulbLight.current) bulbLight.current.intensity = 3 * f;
        if (bulb.current) bulb.current.scale.setScalar(0.9 + 0.1 * f);
    });
    const pole = mat('#3a3a40');
    const asphaltMap = useMemo(() => asphaltTexture(), []);
    const asphalt = useMemo(() => new THREE.MeshStandardMaterial({ map: asphaltMap, roughness: 0.82 }), [asphaltMap]);
    const kerb = mat('#8d8a84');
    const puddle = mat('#0e1220', { roughness: 0.04, metalness: 0.9, flatShading: false });

    return (
        <AtStop index={1} visibleRange={1}>
            <mesh material={asphalt} position={[0, -0.05, -2]}><Bevel args={[8.4, 0.1, 40]} /></mesh>
            {[-1, 1].map(s => <mesh key={s} material={kerb} position={[s * 5.45, 0.06, -2]}><Bevel args={[1.5, 0.12, 40]} /></mesh>)}
            {/* the open gutter between road and kerb, slabbed over here and there */}
            {[-1, 1].map(s => <mesh key={`g${s}`} material={mat('#121214', { roughness: 0.3, metalness: 0.4 })} position={[s * 4.48, -0.02, -2]}><Bevel args={[0.44, 0.06, 40]} /></mesh>)}
            {[-1, 1].flatMap(s => [-15, -9, -2.5, 5, 12].map(z => <mesh key={`s${s}${z}`} material={mat('#8a867e', { roughness: 0.9 })} position={[s * 4.48, 0.03, z + s]}><Bevel args={[0.6, 0.06, 1.1]} /></mesh>))}
            {Array.from({ length: 10 }, (_, i) => <mesh key={i} material={mat('#e8e2cf')} position={[0, 0.005, -19 + i * 4]}><Bevel args={[0.12, 0.01, 1.6]} /></mesh>)}
            {/* puddles from the night's rain */}
            {[[-1.8, -6, 1.4], [2.2, 3, 1.0], [-0.6, 10, 1.7], [1.4, -14, 1.2]].map(([x, z, s], i) => (
                <mesh key={i} material={puddle} position={[x, 0.008, z]} rotation={[-Math.PI / 2, 0, i]} scale={[s, s * 0.6, 1]}><circleGeometry args={[1, 24]} /></mesh>
            ))}
            <Facades blocks={blocks} />
            {/* hand-painted shop signs */}
            {blocks.slice(0, 16).map((b, i) => i % 2 === 0 && (
                <mesh key={i} position={[b.side * 6.12, 3.15, b.z]} rotation={[0, b.side > 0 ? -Math.PI / 2 : Math.PI / 2, (i % 4 - 1.5) * 0.01]}>
                    <planeGeometry args={[Math.min(3, b.w - 0.4), 0.75]} />
                    <meshStandardMaterial map={signTex[(i / 2) % signTex.length]} emissiveMap={signTex[(i / 2) % signTex.length]} emissive="#ffffff" emissiveIntensity={0.4} />
                </mesh>
            ))}
            {/* street lights and their sagging power lines */}
            {lights.map((l, i) => (
                <group key={i} position={[l.x, 0, l.z]}>
                    <mesh material={pole} position={[0, 2.8, 0]}><cylinderGeometry args={[0.06, 0.08, 5.6]} /></mesh>
                    <mesh material={pole} position={[-Math.sign(l.x) * 0.6, 4.95, 0]}><Bevel args={[1.2, 0.08, 0.08]} /></mesh>
                    <mesh material={glow('#ffd59a', 4)} position={[-Math.sign(l.x) * 1.1, 4.85, 0]}><Bevel args={[0.4, 0.1, 0.25]} /></mesh>
                    <mesh material={pole} position={[0, 5.5, 0]}><Bevel args={[0.5, 0.06, 0.06]} /></mesh>
                </group>
            ))}
            {wires.map((g, i) => <mesh key={i} geometry={g} material={mat('#141414')} />)}
            <PoolPoint color="#ffc27a" intensity={10} distance={14} position={[3, 4.5, -8]} />
            <PoolPoint color="#ffc27a" intensity={10} distance={14} position={[-3, 4.5, 4]} />
            <Danfo position={[3.0, 0, -4]} moving slogan="NO KING AS GOD" />
            <Danfo position={[-3.5, 0, 8]} rotation={Math.PI} conductor />
            {/* generator outside a shop, with its bulb on a wire */}
            <group position={[-5.1, 0.12, 1.5]}>
                <mesh material={mat('#c8412f')} position={[0, 0.35, 0]}><Bevel args={[0.9, 0.7, 0.6]} /></mesh>
                <mesh material={mat('#222')} position={[0, 0.35, 0.31]}><Bevel args={[0.6, 0.4, 0.02]} /></mesh>
                <mesh material={mat('#222')} position={[0.3, 0.8, 0]}><cylinderGeometry args={[0.04, 0.04, 0.25]} /></mesh>
                <mesh ref={bulb} material={glow('#ffe2a8', 4)} position={[0.4, 2.9, 0.4]}><sphereGeometry args={[0.07, 10, 8]} /></mesh>
                <PoolPoint ref={bulbLight} color="#ffd08a" intensity={3} distance={5} position={[0.4, 2.8, 0.5]} />
            </group>
            {/* a vendor's stall under an umbrella, and the vendor */}
            <group position={[-4.6, 0.12, -3.2]}>
                <mesh material={mat('#6b4a35')} position={[0, 0.45, 0]}><Bevel args={[1.1, 0.06, 0.7]} /></mesh>
                {[[-0.5, -0.3], [0.5, -0.3], [-0.5, 0.3], [0.5, 0.3]].map(([x, z]) => <mesh key={`${x}${z}`} material={mat('#3a2a20')} position={[x, 0.22, z]}><Bevel args={[0.05, 0.45, 0.05]} /></mesh>)}
                {[0, 1, 2, 3, 4].map(i => <mesh key={i} material={mat(i % 2 ? '#f2c230' : '#d0694a')} position={[-0.4 + i * 0.2, 0.55, 0]}><sphereGeometry args={[0.08, 8, 6]} /></mesh>)}
                <mesh material={pole} position={[0.2, 1.1, 0]}><cylinderGeometry args={[0.02, 0.02, 2.2]} /></mesh>
                <mesh material={mat('#1f6f78')} position={[0.2, 2.15, 0]}><coneGeometry args={[1.0, 0.4, 10, 1, true]} /></mesh>
                <Figure position={[-0.2, 0, -0.75]} color="#9c1220" scale={0.9} />
            </group>
            <Okada position={[4.6, 0.12, 6]} rotation={0.3} />
            <Okada position={[4.9, 0.12, 7.6]} rotation={0.1} color="#1f5fa8" />
            <Okada position={[-4.7, 0.12, 11]} rotation={-0.4} color="#141414" />
        </AtStop>
    );
}
