import { useLayoutEffect, useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { AtStop, mat, glow, rng, localOf, pathSamples, InChapters, Scatter, canvasTexture, Bevel, mottledTexture, PoolPoint, Touchable } from '../kit';
import { play } from '../sound';
import { getStopU, journeyState, sample, stopFrame } from '../journey';

/* Chapters 6–7: Platz (land cut into tokens) and Precog (the coin storm),
   plus the floating parcels he climbs on between the ground and the sky. */

const smooth = t => { t = Math.min(1, Math.max(0, t)); return t * t * (3 - 2 * t); };

/** Parcels under his feet wherever the path leaves the ground (chapters 5–8). */
export function SkySteps() {
    const items = useMemo(() => {
        const pts = pathSamples(getStopU(5) + 0.002, getStopU(8) - 0.01, 1.25);
        return pts.filter(({ p }) => p.y > 0.25).map(({ p, yaw }, i) => ({ x: p.x, y: p.y - 0.6, z: p.z, ry: yaw + (i % 3) * 0.05, s: [1.7, 1.2, 1.15] }));
    }, []);
    // slabs of dark slate hung in the air: the path, plainly not one of the plots
    const geo = useMemo(() => new RoundedBoxGeometry(1, 1, 1, 3, 0.06), []);
    const slabs = useMemo(() => items.map(it => ({ ...it, y: it.y + 0.47, s: [1.45, 0.24, 1.0] })), [items]);
    const edges = useMemo(() => items.map(it => ({ ...it, y: it.y + 0.33, s: [1.5, 0.035, 1.05] })), [items]); // a brass keel under each
    return (
        // from Platz on: in Tracklearn's set they would sit in front of the lens
        <InChapters from={6} to={8}>
            <Scatter geometry={geo} material={mat('#2c2c31', { roughness: 0.55, metalness: 0.2 })} items={slabs} />
            <Scatter geometry={geo} material={mat('#b08a4a', { roughness: 0.35, metalness: 0.85 })} items={edges} />
        </InChapters>
    );
}

// ---- Platz: the land lifts itself into parcels, and the best plots become tokens ----

/** Soil in section: turf, dark topsoil, Lagos-red laterite, then rock, for the sides of a lifted plot. */
function strataTexture() {
    const r = rng(12);
    return canvasTexture(128, 256, (x, w, h) => {
        const bands = [[0, 0.07, '#4f7a34'], [0.07, 0.3, '#3b2a1f'], [0.3, 0.66, '#9a4f2c'], [0.66, 1, '#6b625a']];
        bands.forEach(([a, b, c]) => { x.fillStyle = c; x.fillRect(0, a * h, w, (b - a) * h + 1); });
        // ragged boundaries and grit
        for (let i = 0; i < 900; i++) {
            const y = r() * h, xx = r() * w;
            x.fillStyle = r() < 0.5 ? 'rgba(0,0,0,0.18)' : 'rgba(255,230,200,0.12)';
            x.fillRect(xx, y, 1 + r() * 3, 1 + r() * 2);
        }
        for (const edge of [0.07, 0.3, 0.66]) for (let xx = 0; xx < w; xx += 3) {
            x.fillStyle = 'rgba(0,0,0,0.25)';
            x.fillRect(xx, edge * h + Math.sin(xx * 0.3) * 2 + r() * 3 - 1, 3, 2);
        }
    });
}

/** The field below, already scored into 2m plots. */
function surveyTexture() {
    const t = mottledTexture({
        base: '#5f8a3c', tones: ['#6f9a46', '#4f7a32', '#7ba552', '#557f36'], seed: 13, size: 256, blobs: 300, min: 4, max: 30,
        draw: (x, w, h) => {
            x.strokeStyle = 'rgba(40,28,16,0.75)';
            x.lineWidth = 3;
            for (let i = 0; i <= 4; i++) {
                x.beginPath(); x.moveTo(i * w / 4, 0); x.lineTo(i * w / 4, h); x.stroke();
                x.beginPath(); x.moveTo(0, i * h / 4); x.lineTo(w, i * h / 4); x.stroke();
            }
        },
    });
    t.repeat.set(10, 10); // 256px = 4 plots = 8m, over 80m
    return t;
}

/** A deed token: a gold hexagon struck with a house and the ticker. */
function deedTexture() {
    return canvasTexture(256, 256, (x, w, h) => {
        const g = x.createRadialGradient(100, 90, 10, 128, 128, 150);
        g.addColorStop(0, '#f8e3a2');
        g.addColorStop(0.6, '#d9a84c');
        g.addColorStop(1, '#a8752a');
        x.fillStyle = g;
        x.fillRect(0, 0, w, h);
        const house = () => {
            x.beginPath();
            x.moveTo(128, 52); x.lineTo(186, 100); x.lineTo(172, 100); x.lineTo(172, 150); x.lineTo(84, 150); x.lineTo(84, 100); x.lineTo(70, 100);
            x.closePath();
            x.moveTo(116, 150); x.lineTo(116, 120); x.lineTo(140, 120); x.lineTo(140, 150); x.closePath();
            x.fill('evenodd');
        };
        x.save(); x.translate(3, 3); x.fillStyle = 'rgba(80,45,0,0.5)'; house(); x.restore();
        x.save(); x.translate(-2, -2); x.fillStyle = 'rgba(255,245,210,0.8)'; house(); x.restore();
        x.fillStyle = '#d9a640'; house();
        x.font = '500 34px Geist, Helvetica, Arial, sans-serif';
        x.textAlign = 'center';
        x.fillStyle = 'rgba(80,45,0,0.6)'; x.fillText('PLZ', 130, 202);
        x.fillStyle = '#f2d58c'; x.fillText('PLZ', 128, 200);
    });
}

const FOCUS = [5.5, 3.5]; // the plot the field rises toward: to his left and a little ahead

export function Platz() {
    const slabs = useRef();
    const turf = useRef();
    const tokens = useRef();
    const threads = useRef();
    const sf = useMemo(() => stopFrame(6), []);
    const base = sf.pos;
    const parcels = useMemo(() => {
        const r = rng(66);
        const out = [];
        const steps = pathSamples(getStopU(5), getStopU(7), 1).map(s => s.p);
        const yaw = Math.atan2(sf.fwd.x, sf.fwd.z);
        for (let gx = -6; gx <= 9; gx++) for (let gz = -8; gz <= 7; gz++) {
            const x = gx * 2, z = gz * 2;
            if (x < 0 && z < 4) continue; // keep the camera's side clear
            if (Math.hypot(x, z) < 2.8) continue; // and a little air round him
            const wx = base.x + x * Math.cos(yaw) + z * Math.sin(yaw);
            const wz = base.z - x * Math.sin(yaw) + z * Math.cos(yaw);
            if (steps.some(p => Math.hypot(p.x - wx, p.z - wz) < 2.2)) continue;
            const d = Math.hypot(x - FOCUS[0], z - FOCUS[1]);
            // a low dome under his feet: he looks out over it, only the tokens rise past him
            const top = -7 + 4.4 * Math.exp(-Math.pow(d / 8, 2)) + (r() - 0.5) * 0.9;
            out.push({ x, z, top, d, delay: Math.min(1, d / 16) + r() * 0.15, spin: r() * 6, thick: 0.9 + r() * 0.5 });
        }
        // the highest few become tokens, and lift clear of the rest
        [...out].sort((a, b) => b.top - a.top).slice(0, 6).forEach((p, i) => { p.token = i; p.top += 3.2 + (i % 3) * 0.6; });
        return out;
    }, [base, sf]);
    const tokenList = useMemo(() => parcels.filter(p => p.token !== undefined), [parcels]);
    // each deed can be lifted: hover raises it a little, a click flips it high and lets it settle
    const deedTouch = useMemo(() => tokenList.map(() => ({ current: { hover: 0, h: 0, kick: 0 } })), [tokenList]);
    const deedHits = useRef([]);

    const slabGeo = useMemo(() => {
        const g = new RoundedBoxGeometry(1, 1, 1, 3, 0.08);
        g.translate(0, -0.5, 0); // hang from the top
        const p = g.attributes.position, r = rng(8);
        for (let i = 0; i < p.count; i++) if (p.getY(i) < -0.7) p.setY(i, p.getY(i) - r() * 0.35);
        g.computeVertexNormals();
        return g;
    }, []);
    const turfGeo = useMemo(() => new RoundedBoxGeometry(1, 1, 1, 2, 0.04), []);
    const grass = useMemo(() => { const t = mottledTexture({ base: '#5c8a3a', tones: ['#6f9d48', '#4a7430', '#83ad58', '#3f6628'], seed: 14, size: 128, blobs: 400, min: 2, max: 10, alpha: [0.2, 0.45] }); return t; }, []);
    const strata = useMemo(() => strataTexture(), []);
    const slabMat = useMemo(() => new THREE.MeshStandardMaterial({ map: strata, roughness: 0.95 }), [strata]);
    const turfMat = useMemo(() => new THREE.MeshStandardMaterial({ map: grass, roughness: 0.9 }), [grass]);
    const deed = useMemo(() => deedTexture(), []);
    const tokenGeo = useMemo(() => new THREE.CylinderGeometry(0.5, 0.5, 0.1, 6, 1), []);
    const tokenMats = useMemo(() => {
        const side = new THREE.MeshStandardMaterial({ color: '#e2b04e', metalness: 0.92, roughness: 0.28 });
        const face = new THREE.MeshStandardMaterial({ map: deed, metalness: 0.85, roughness: 0.32, emissive: '#5a3a08', emissiveIntensity: 0.25 });
        return [side, face, face];
    }, [deed]);
    const threadGeo = useMemo(() => {
        const g = new THREE.BufferGeometry();
        g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(tokenList.length * 6), 3));
        return g;
    }, [tokenList]);
    const survey = useMemo(() => surveyTexture(), []);
    const m4 = useMemo(() => new THREE.Matrix4(), []);
    const q = useMemo(() => new THREE.Quaternion(), []);
    const e = useMemo(() => new THREE.Euler(), []);
    const v = useMemo(() => new THREE.Vector3(), []);
    const sc = useMemo(() => new THREE.Vector3(), []);

    useLayoutEffect(() => {
        const r = rng(7);
        const greens = ['#5f8f3e', '#6f9a46', '#4f7f36', '#7aa64e'];
        parcels.forEach((_, i) => turf.current.setColorAt(i, new THREE.Color(greens[Math.floor(r() * greens.length)])));
        turf.current.instanceColor.needsUpdate = true;
    }, [parcels]);

    useFrame(({ clock }) => {
        if (!slabs.current?.parent?.visible) return;
        const l = localOf(6);
        const prevL = localOf(5);
        const t = clock.elapsedTime;
        const lift = smooth((l - 0.02) / 0.6) * 0.88 + smooth(prevL - 0.5) * 0.12;
        const yOf = p => {
            const k = smooth((lift - p.delay * 0.45) / 0.55);
            return { y: -7 + (p.top + 7) * k + Math.sin(t * 0.7 + p.spin) * 0.06 * k, k };
        };
        parcels.forEach((p, i) => {
            const { y } = yOf(p);
            q.identity();
            v.set(p.x, y, p.z); sc.set(1.86, p.thick, 1.86);
            m4.compose(v, q, sc); slabs.current.setMatrixAt(i, m4);
            v.set(p.x, y + 0.02, p.z); sc.set(1.88, 0.08, 1.88);
            m4.compose(v, q, sc); turf.current.setMatrixAt(i, m4);
            p.y = y;
        });
        slabs.current.instanceMatrix.needsUpdate = true;
        turf.current.instanceMatrix.needsUpdate = true;
        const th = threads.current.geometry.attributes.position;
        tokenList.forEach((p, i) => {
            const { k } = yOf(p);
            const st = deedTouch[i].current, kick = st.kick || 0, hov = st.h || 0;
            const ty = p.y + 1.5 + Math.sin(t * 1.2 + p.spin) * 0.12 + hov * 0.3 + Math.sin(Math.min(1, kick) * Math.PI) * 1.4;
            e.set(Math.PI / 2 + (1 - kick) * (kick > 0.01 ? Math.PI * 2 : 0), 0, t * 0.9 + p.spin, 'XYZ'); q.setFromEuler(e);
            v.set(p.x, ty, p.z); sc.setScalar(Math.max(0.001, k) * (1 + hov * 0.18));
            const hb = deedHits.current[i];
            if (hb) hb.position.set(p.x, ty, p.z);
            m4.compose(v, q, sc); tokens.current.setMatrixAt(i, m4);
            th.setXYZ(i * 2, p.x, p.y + 0.08, p.z);
            th.setXYZ(i * 2 + 1, p.x, p.y + 0.08 + (ty - 0.5 - p.y - 0.08) * k, p.z);
        });
        tokens.current.instanceMatrix.needsUpdate = true;
        th.needsUpdate = true;
    });

    return (
        <AtStop index={6}>
            {/* the field below, already scored into plots */}
            <mesh position={[0, -7.6, 0]} rotation={[-Math.PI / 2, 0, 0]}>
                <planeGeometry args={[80, 80]} />
                <meshStandardMaterial map={survey} roughness={0.95} />
            </mesh>
            <instancedMesh ref={slabs} args={[slabGeo, slabMat, parcels.length]} />
            <instancedMesh ref={turf} args={[turfGeo, turfMat, parcels.length]} />
            <instancedMesh ref={tokens} args={[tokenGeo, tokenMats, Math.max(1, tokenList.length)]} />
            {tokenList.map((_, i) => (
                <group key={i} ref={el => { deedHits.current[i] = el; }}>
                    <Touchable state={deedTouch[i]} lift={0} grow={0} sound="bloom" hit={[1.3, 0.7, 1.3]} />
                </group>
            ))}
            <lineSegments ref={threads} geometry={threadGeo}>
                <lineBasicMaterial color="#ffd27a" transparent opacity={0.7} toneMapped={false} />
            </lineSegments>
            {/* a surveyor's flag on his own plot */}
            <group position={[1.4, 0, 1.0]}>
                <mesh material={mat('#f2f2ee')} position={[0, 0.9, 0]}><cylinderGeometry args={[0.025, 0.025, 1.8]} /></mesh>
                <mesh material={mat('#111113')} position={[0.28, 1.6, 0]}><Bevel args={[0.55, 0.36, 0.02]} /></mesh>
            </group>
            <PoolPoint color="#ffd27a" intensity={5} distance={10} decay={1.6} position={[FOCUS[0], 3.2, FOCUS[1]]} />
            <mesh position={[-40, 18, 70]}>
                <circleGeometry args={[6, 40]} />
                <meshBasicMaterial color="#ffe3a8" fog={false} toneMapped={false} />
            </mesh>
        </AtStop>
    );
}

// ---- Precog: the peak. A storm of memecoins, a lighthouse you aim, and the break.

// Struck-metal faces: a ticker and a mark per coin, no emoji.
const COIN_FACES = [['$MEME', 'ring'], ['$PUMP', 'tri'], ['$MOON', 'moon'], ['$RUG', 'diamond'], ['$APE', 'star'], ['$FROG', 'bolt']];
const SCANS_TO_BREAK = 30; // scans the visitor aims; the automatic sweep only lights coins up
const CENTRE = new THREE.Vector3(5, 2.5, -4);    // middle of the coin storm (local; +x is his left, -z behind him)
const LAMP = new THREE.Vector3(14, 4.2, -13);    // the lighthouse lamp, behind him on his left
const SUN = new THREE.Vector3(45, 28, -95);
const BEAM_TAN = 0.16;                            // beam half-angle, as a tangent

function drawMark(x, kind, cx, cy, r) {
    x.beginPath();
    if (kind === 'ring') { x.arc(cx, cy, r, 0, Math.PI * 2); x.moveTo(cx + r * 0.45, cy); x.arc(cx, cy, r * 0.45, 0, Math.PI * 2, true); }
    if (kind === 'tri') { x.moveTo(cx, cy - r); x.lineTo(cx + r, cy + r * 0.8); x.lineTo(cx - r, cy + r * 0.8); }
    if (kind === 'moon') { x.arc(cx, cy, r, 0.6, Math.PI * 2 - 0.6); x.arc(cx + r * 0.55, cy, r * 0.75, Math.PI * 2 - 0.9, 0.9, true); }
    if (kind === 'diamond') { x.moveTo(cx, cy - r); x.lineTo(cx + r * 0.75, cy); x.lineTo(cx, cy + r); x.lineTo(cx - r * 0.75, cy); }
    if (kind === 'star') { for (let k = 0; k < 10; k++) { const a = -Math.PI / 2 + k * Math.PI / 5, rr = k % 2 ? r * 0.45 : r; x.lineTo(cx + Math.cos(a) * rr, cy + Math.sin(a) * rr); } }
    if (kind === 'bolt') { x.moveTo(cx + r * 0.2, cy - r); x.lineTo(cx - r * 0.6, cy + r * 0.1); x.lineTo(cx, cy + r * 0.1); x.lineTo(cx - r * 0.2, cy + r); x.lineTo(cx + r * 0.6, cy - r * 0.1); x.lineTo(cx, cy - r * 0.1); }
    x.closePath();
}

/** Embossed relief, faked with light from top-left: shadow, highlight, then the face itself. */
function emboss(x, draw, depth = 2) {
    x.save(); x.translate(depth, depth); x.fillStyle = 'rgba(70,40,0,0.55)'; draw(); x.restore();
    x.save(); x.translate(-depth * 0.7, -depth * 0.7); x.fillStyle = 'rgba(255,244,205,0.85)'; draw(); x.restore();
    x.fillStyle = '#d9a640'; draw();
}

function coinFaceTexture() {
    const S = 256;
    return canvasTexture(S * 6, S, (x) => {
        COIN_FACES.forEach(([tick, mark], i) => {
            const cx = i * S + S / 2, cy = S / 2;
            const g = x.createRadialGradient(cx - 40, cy - 50, 10, cx, cy, S / 2);
            g.addColorStop(0, '#f6dc94');
            g.addColorStop(0.6, '#d8a548');
            g.addColorStop(1, '#a8752a');
            x.fillStyle = g;
            x.fillRect(i * S, 0, S, S);
            // raised rim and a beaded inner ring
            x.lineWidth = 10;
            x.strokeStyle = 'rgba(255,240,200,0.7)'; x.beginPath(); x.arc(cx - 1.5, cy - 1.5, 112, 0, Math.PI * 2); x.stroke();
            x.strokeStyle = 'rgba(90,55,10,0.55)'; x.beginPath(); x.arc(cx + 2, cy + 2, 112, 0, Math.PI * 2); x.stroke();
            for (let k = 0; k < 48; k++) {
                const a = k / 48 * Math.PI * 2;
                emboss(x, () => { x.beginPath(); x.arc(cx + Math.cos(a) * 96, cy + Math.sin(a) * 96, 2.6, 0, Math.PI * 2); x.fill(); }, 1);
            }
            emboss(x, () => { drawMark(x, mark, cx, cy - 26, 30); x.fill('evenodd'); }, 2.5);
            x.font = '900 40px Epilogue, "Arial Black", sans-serif';
            x.textAlign = 'center';
            x.textBaseline = 'middle';
            emboss(x, () => x.fillText(tick, cx, cy + 40), 2);
        });
    });
}

/** Fine reeding around the edge, used as a bump map on the coin's side. */
function reedTexture() {
    const t = canvasTexture(256, 8, (x, w, h) => {
        for (let i = 0; i < w; i += 4) { x.fillStyle = '#ffffff'; x.fillRect(i, 0, 2, h); x.fillStyle = '#000000'; x.fillRect(i + 2, 0, 2, h); }
    });
    t.wrapS = THREE.RepeatWrapping;
    t.repeat.set(4, 1);
    t.colorSpace = THREE.NoColorSpace;
    return t;
}

/** Gold coin material with a per-instance glow and face (atlas column). */
function coinMaterial(map, bump) {
    // real metal: colour lives in the reflections, so the environment map does the work
    const m = new THREE.MeshStandardMaterial({ color: '#ffffff', map: map || null, metalness: 0.92, roughness: map ? 0.34 : 0.26 });
    if (!map) { m.color.set('#e2b04e'); m.bumpMap = bump; m.bumpScale = 1.5; }
    m.onBeforeCompile = sh => {
        sh.vertexShader = sh.vertexShader
            .replace('#include <common>', '#include <common>\nattribute float aGlow;\nattribute float aFace;\nvarying float vGlow;\nvarying float vFace;')
            .replace('#include <begin_vertex>', '#include <begin_vertex>\nvGlow = aGlow;\nvFace = aFace;');
        sh.fragmentShader = sh.fragmentShader
            .replace('#include <common>', '#include <common>\nvarying float vGlow;\nvarying float vFace;')
            .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance += diffuseColor.rgb * vGlow * 1.6;');
        if (map) {
            sh.fragmentShader = sh.fragmentShader.replace('#include <map_fragment>',
                'vec4 sampledDiffuseColor = texture2D( map, vec2( ( vMapUv.x + floor( vFace + 0.5 ) ) / 6.0, vMapUv.y ) );\ndiffuseColor *= sampledDiffuseColor;');
        }
    };
    m.customProgramCacheKey = () => `coin-${map ? 1 : 0}`;
    return m;
}

function gradientAlpha() {
    return canvasTexture(4, 256, (x, w, h) => {
        const g = x.createLinearGradient(0, h, 0, 0);
        g.addColorStop(0, 'rgba(0,0,0,1)');
        g.addColorStop(0.35, 'rgba(255,255,255,1)');
        g.addColorStop(1, 'rgba(0,0,0,1)');
        x.fillStyle = g;
        x.fillRect(0, 0, w, h);
    });
}

function Lighthouse({ beamRef, beamMat, lensMat }) {
    const white = mat('#f2efe8');
    const red = mat('#b3141f');
    const dark = mat('#26262b', { metalness: 0.4, roughness: 0.5 });
    const brass = mat('#c8a050', { metalness: 0.85, roughness: 0.3, flatShading: false });
    const rock = mat('#6e6a66');
    const glass = useMemo(() => new THREE.MeshStandardMaterial({ color: '#cfe6ff', transparent: true, opacity: 0.25, roughness: 0.05, metalness: 0.2, depthWrite: false }), []);
    const bands = 6;
    const h = 1.6;
    return (
        <group position={[LAMP.x, LAMP.y - 11.2, LAMP.z]}>
            {/* the cloud island and its rocks */}
            <mesh material={mat('#f4f1ea', { roughness: 1 })} scale={[5, 1.5, 5]}><icosahedronGeometry args={[1, 2]} /></mesh>
            {[[-1.6, 0.9, 1.2, 1.1], [1.4, 0.8, -1.1, 1.3], [0.6, 0.9, 1.7, 0.8], [-1.2, 0.8, -1.4, 0.9]].map(([x, y, z, s], i) => (
                <mesh key={i} material={rock} position={[x, y, z]} scale={[s, s * 0.7, s]} rotation={[i, i * 2, 0]}><dodecahedronGeometry args={[1, 0]} /></mesh>
            ))}
            {/* striped, tapering tower */}
            {Array.from({ length: bands }, (_, i) => {
                const r0 = 1.25 - i * 0.09, r1 = 1.25 - (i + 1) * 0.09;
                return (
                    <mesh key={i} material={i % 2 ? red : white} position={[0, 1.2 + i * h + h / 2, 0]}>
                        <cylinderGeometry args={[r1, r0, h, 24]} />
                    </mesh>
                );
            })}
            {/* door and windows */}
            <mesh material={dark} position={[0, 2.0, 1.2]}><Bevel args={[0.5, 1.0, 0.1]} /></mesh>
            {[4.2, 6.6, 9.0].map((y, i) => (
                <mesh key={y} material={glow('#ffd88a', 1.2)} position={[Math.sin(i * 2) * (1.05 - i * 0.12), y, Math.cos(i * 2) * (1.05 - i * 0.12)]} rotation={[0, i * 2, 0]}>
                    <Bevel args={[0.22, 0.4, 0.06]} />
                </mesh>
            ))}
            {/* gallery with railing */}
            <mesh material={dark} position={[0, 10.85, 0]}><cylinderGeometry args={[1.15, 0.95, 0.22, 24]} /></mesh>
            <mesh material={dark} position={[0, 11.45, 0]} rotation={[Math.PI / 2, 0, 0]}><torusGeometry args={[1.1, 0.025, 6, 32]} /></mesh>
            {Array.from({ length: 16 }, (_, i) => (
                <mesh key={i} material={dark} position={[Math.cos(i / 16 * Math.PI * 2) * 1.1, 11.18, Math.sin(i / 16 * Math.PI * 2) * 1.1]}>
                    <cylinderGeometry args={[0.018, 0.018, 0.55, 4]} />
                </mesh>
            ))}
            {/* lantern room: glass, mullions, the lens */}
            <mesh material={glass} position={[0, 11.5, 0]}><cylinderGeometry args={[0.7, 0.7, 1.1, 16, 1, true]} /></mesh>
            {Array.from({ length: 8 }, (_, i) => (
                <mesh key={i} material={brass} position={[Math.cos(i / 8 * Math.PI * 2) * 0.7, 11.5, Math.sin(i / 8 * Math.PI * 2) * 0.7]}>
                    <Bevel args={[0.04, 1.1, 0.04]} />
                </mesh>
            ))}
            <mesh material={lensMat} position={[0, 11.5, 0]}><cylinderGeometry args={[0.32, 0.32, 0.7, 12]} /></mesh>
            {/* dome, vent ball and spire */}
            <mesh material={red} position={[0, 12.05, 0]}><sphereGeometry args={[0.78, 20, 10, 0, Math.PI * 2, 0, Math.PI / 2]} /></mesh>
            <mesh material={brass} position={[0, 12.9, 0]}><sphereGeometry args={[0.14, 12, 8]} /></mesh>
            <mesh material={brass} position={[0, 13.25, 0]}><coneGeometry args={[0.04, 0.6, 6]} /></mesh>
            {/* the beam, apex at the lamp; the parent group is aimed every frame */}
            <group ref={beamRef} position={[0, 11.5, 0]}>
                <mesh position={[0, 0, 16]} rotation={[-Math.PI / 2, 0, 0]} material={beamMat}>
                    <coneGeometry args={[32 * BEAM_TAN, 32, 28, 1, true]} />
                </mesh>
            </group>
        </group>
    );
}

export function Precog() {
    const root = useRef();
    const coins = useRef();
    const deck = useRef();
    const rain = useRef();
    const bolt = useRef();
    const beam = useRef();
    const rays = useRef();

    const N = 320;
    const data = useMemo(() => {
        const r = rng(77);
        return Array.from({ length: N }, () => ({
            rad: 3 + r() * 11, a: r() * Math.PI * 2, y: -2 + r() * 10, sp: 0.15 + r() * 0.45, tilt: r() * 6,
            scam: r() < 0.3, face: Math.floor(r() * 6), scanned: false, at: 0, glow: 0,
        }));
    }, []);

    const { geo, mats } = useMemo(() => {
        const g = new THREE.CylinderGeometry(0.34, 0.34, 0.06, 40);
        g.setAttribute('aGlow', new THREE.InstancedBufferAttribute(new Float32Array(N), 1));
        g.setAttribute('aFace', new THREE.InstancedBufferAttribute(new Float32Array(data.map(d => d.face)), 1));
        const face = coinFaceTexture();
        const edge = coinMaterial(null, reedTexture());
        const cap = coinMaterial(face);
        return { geo: g, mats: [edge, cap, cap] };
    }, [data]);

    const deckData = useMemo(() => {
        const r = rng(91);
        const out = [];
        for (let c = 0; c < 46; c++) {
            const a = r() * Math.PI * 2, d = 6 + r() * 42;
            const cx = Math.cos(a) * d + 4, cz = Math.sin(a) * d - 8, cy = 13 + r() * 5;
            for (let k = 0; k < 4; k++) out.push({ x: cx + (r() - 0.5) * 7, y: cy + r() * 2, z: cz + (r() - 0.5) * 7, s: 2.5 + r() * 3, a, d });
        }
        return out;
    }, []);
    const deckGeo = useMemo(() => new THREE.IcosahedronGeometry(1, 1), []);
    const deckMat = useMemo(() => new THREE.MeshStandardMaterial({ color: '#3b3f52', roughness: 1, transparent: true }), []);

    const below = useMemo(() => {
        const r = rng(88);
        const out = [];
        for (let c = 0; c < 30; c++) {
            const cx = (r() - 0.5) * 70, cz = (r() - 0.5) * 70 + 10, cy = -6 - r() * 4;
            if (Math.abs(cx) < 3 && Math.abs(cz) < 3) continue;
            for (let k = 0; k < 5; k++) out.push({ x: cx + (r() - 0.5) * 6, y: cy + r() * 1.5, z: cz + (r() - 0.5) * 6, s: 1.5 + r() * 2.5 });
        }
        return out;
    }, []);

    const RAIN = 1400;
    const rainGeo = useMemo(() => {
        const g = new THREE.BufferGeometry();
        const p = new Float32Array(RAIN * 6);
        const r = rng(5);
        for (let i = 0; i < RAIN; i++) {
            const x = (r() - 0.5) * 40, y = r() * 24 - 6, z = (r() - 0.5) * 40 + 6;
            p.set([x, y, z, x + 0.12, y - 0.9, z], i * 6);
        }
        g.setAttribute('position', new THREE.BufferAttribute(p, 3));
        return g;
    }, []);
    const rainMat = useMemo(() => new THREE.LineBasicMaterial({ color: '#c9d3ee', transparent: true, opacity: 0.45, depthWrite: false }), []);

    const boltMat = useMemo(() => new THREE.LineBasicMaterial({ color: new THREE.Color(5, 5, 6), toneMapped: false, transparent: true }), []);
    const boltGeo = useMemo(() => new THREE.BufferGeometry(), []);

    const beamMat = useMemo(() => new THREE.MeshBasicMaterial({ color: '#fff1b8', transparent: true, opacity: 0.16, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, toneMapped: false }), []);
    const lensMat = useMemo(() => new THREE.MeshStandardMaterial({ color: '#fff3c4', emissive: '#ffd979', emissiveIntensity: 3, toneMapped: false }), []);

    const rayAlpha = useMemo(() => gradientAlpha(), []);
    const rayMat = useMemo(() => new THREE.MeshBasicMaterial({ color: '#ffdf9a', alphaMap: rayAlpha, transparent: true, opacity: 0, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, fog: false, toneMapped: false }), [rayAlpha]);
    const rayList = useMemo(() => {
        const r = rng(3);
        return Array.from({ length: 7 }, () => ({ target: new THREE.Vector3((r() - 0.5) * 30, -4 + r() * 6, (r() - 0.5) * 20 + 2), w: 3 + r() * 6 }));
    }, []);

    const tmp = useMemo(() => ({
        m4: new THREE.Matrix4(), q: new THREE.Quaternion(), e: new THREE.Euler(), v: new THREE.Vector3(), sc: new THREE.Vector3(),
        inv: new THREE.Matrix4(), ray: new THREE.Ray(), aim: new THREE.Vector3(), dir: new THREE.Vector3(0, 0, 1), want: new THREE.Vector3(),
        col: new THREE.Color(), dull: new THREE.Color('#c9b88a'), red: new THREE.Color('#ff4a4a'), white: new THREE.Color('#ffffff'),
        camL: new THREE.Vector3(), tv: new THREE.Vector3(), dwellFor: 0, lastCount: 0, prevFlash: 0, cursor: false, boltLife: 0,
    }), []);

    const startBreak = (t) => {
        const pc = journeyState.precog;
        pc.broken = true;
        pc.breakAt = t;
        journeyState.flash = 1;
        play('thunder', { level: 1 });
        setTimeout(() => play('silence', { hold: 1.0 }), 150);
        setTimeout(() => play('swell'), 1150);
    };

    useFrame(({ clock, camera }, rawDt) => {
        const dt = Math.min(rawDt, 0.05);
        const t = clock.elapsedTime;
        const s = sample(journeyState.progress);
        const pc = journeyState.precog;
        const here = s.index === 7;

        // walking back before Platz resets the storm for the next visit
        if (s.index <= 5 && (pc.broken || pc.scans)) {
            pc.broken = false; pc.scans = 0; pc.break = 0; pc.breakAt = -1;
            data.forEach(d => { d.scanned = false; d.glow = 0; });
        }
        if (s.index > 7 && !pc.broken) { pc.broken = true; pc.breakAt = t - 10; }

        // the break's timeline: crack, a second of silence, then the light pours in
        if (pc.broken) {
            const since = t - pc.breakAt;
            const k = journeyState.reducedMotion ? 1 : Math.min(1, Math.max(0, (since - 1.15) / 2.6));
            pc.break = k * k * (3 - 2 * k);
        }
        const br = pc.break;

        // trigger: enough scans, or the visitor lingers, or scrolls on
        tmp.dwellFor = here && s.dwell > 0.9 ? tmp.dwellFor + dt : 0;
        if (here && !pc.broken && s.dwell > 0.3 && (pc.scans >= SCANS_TO_BREAK || tmp.dwellFor > 12 || s.local > 0.86)) startBreak(t);

        if (!root.current) return;
        root.current.updateWorldMatrix(true, false);
        tmp.inv.copy(root.current.matrixWorld).invert();

        // ---- aim the beam -------------------------------------------------
        const interactive = here && !pc.broken && s.dwell > 0.3;
        const idle = performance.now() - (journeyState.pointerSeen || 0) > 2500;
        const aiming = interactive && !idle && !journeyState.isPhone;
        if (aiming) {
            tmp.ray.origin.copy(camera.position);
            tmp.ray.direction.set(journeyState.pointer.x, journeyState.pointer.y, 0.5).unproject(camera).sub(camera.position).normalize();
            tmp.ray.applyMatrix4(tmp.inv);
            tmp.camL.copy(camera.position).applyMatrix4(tmp.inv);
            tmp.ray.at(tmp.camL.distanceTo(CENTRE), tmp.aim);
        } else {
            tmp.aim.set(CENTRE.x + Math.cos(t * 0.7) * 9, CENTRE.y + Math.sin(t * 1.1) * 3, CENTRE.z + Math.sin(t * 0.7) * 9);
        }
        tmp.want.copy(tmp.aim).sub(LAMP).normalize();
        tmp.dir.lerp(tmp.want, 1 - Math.exp(-dt * 10)).normalize();
        if (beam.current) {
            beam.current.getWorldPosition(tmp.tv);
            tmp.v.copy(tmp.dir).transformDirection(root.current.matrixWorld);
            beam.current.lookAt(tmp.tv.add(tmp.v));
        }
        beamMat.opacity = 0.16 * (1 - br * 0.6);
        lensMat.emissiveIntensity = 3 + br * 3;

        const wantCursor = interactive && journeyState.pointerFree && !journeyState.hot;
        if (wantCursor !== tmp.cursor) { document.body.style.cursor = wantCursor ? 'crosshair' : ''; tmp.cursor = wantCursor; }

        // ---- coins -----------------------------------------------------------
        const glowAttr = geo.attributes.aGlow;
        const swirl = br > 0 ? Math.min(1, br * 1.3) : 0;
        const sw = swirl * swirl * (3 - 2 * swirl);
        data.forEach((c, i) => {
            const a = c.a + t * c.sp * (0.5 + (1 - br) * 1.4);
            let x = CENTRE.x + Math.cos(a) * c.rad;
            let y = CENTRE.y + c.y + Math.sin(t + c.tilt) * 0.3;
            let z = CENTRE.z + Math.sin(a) * c.rad;

            // scanning: is the coin inside the beam's cone?
            // on desktop only aimed scans light coins; phones (no cursor) get the automatic sweep
            if (interactive && !c.scanned && (aiming || journeyState.isPhone)) {
                tmp.v.set(x, y, z).sub(LAMP);
                const along = tmp.v.dot(tmp.dir);
                if (along > 0) {
                    const perp = tmp.v.addScaledVector(tmp.dir, -along).length();
                    if (perp < along * BEAM_TAN) {
                        c.scanned = true; c.at = t;
                        // count at most one scan per 0.1s, so the break takes a few seconds of real aiming
                        if (aiming && t - tmp.lastCount > 0.1) { pc.scans++; tmp.lastCount = t; }
                        play('scan', { scam: c.scam });
                        if (c.scam) setTimeout(() => play('crack'), 120);
                    }
                }
            }

            let scale = 1;
            let spin = 1;
            if (c.scam && (c.scanned || pc.broken)) {
                const since = c.scanned ? t - c.at : (t - pc.breakAt) * 1.5;
                y -= since * since * 3;
                spin = 6;
                scale = Math.max(0.001, 1 - since * 0.35);
                c.glow = Math.max(0, 1 - since * 2.5);
            } else if (!c.scam) {
                const target = c.scanned || pc.broken ? 0.9 + 0.1 * Math.sin(t * 4 + i) : 0;
                c.glow += (target - c.glow) * (1 - Math.exp(-dt * 6));
                if (sw > 0) {
                    // the golden spiral rising around him
                    const sa = i * 2.39996 + t * 0.9;
                    const sr = 1.3 + (i % 9) * 0.28;
                    const sy = ((i * 0.37 + t * 1.4) % 22) - 2;
                    x += (Math.cos(sa) * sr - x) * sw;
                    y += (sy - y) * sw;
                    z += (1 + Math.sin(sa) * sr - z) * sw;
                }
            }
            tmp.v.set(x, y, z);
            tmp.e.set(t * spin + c.tilt, a, c.tilt);
            tmp.q.setFromEuler(tmp.e);
            tmp.sc.setScalar(scale);
            tmp.m4.compose(tmp.v, tmp.q, tmp.sc);
            coins.current.setMatrixAt(i, tmp.m4);
            glowAttr.array[i] = c.glow;
            if (c.scam && c.scanned) tmp.col.copy(tmp.red);
            else tmp.col.copy(tmp.dull).lerp(tmp.white, Math.max(c.glow, br));
            coins.current.setColorAt(i, tmp.col);
        });
        coins.current.instanceMatrix.needsUpdate = true;
        coins.current.instanceColor.needsUpdate = true;
        glowAttr.needsUpdate = true;

        // ---- the storm deck parts and lifts away ------------------------------
        deckMat.opacity = 1 - br;
        deck.current.visible = br < 0.99;
        deckData.forEach((d, i) => {
            const push = br * (30 + d.d * 0.6);
            tmp.v.set(d.x + Math.cos(d.a) * push, d.y + br * 10 + Math.sin(t * 0.3 + i) * 0.3, d.z + Math.sin(d.a) * push);
            tmp.q.identity();
            tmp.sc.setScalar(d.s * (1 - br * 0.4));
            tmp.m4.compose(tmp.v, tmp.q, tmp.sc);
            deck.current.setMatrixAt(i, tmp.m4);
        });
        deck.current.instanceMatrix.needsUpdate = true;

        // ---- rain ---------------------------------------------------------------
        const rainOn = journeyState.reducedMotion ? 0 : (1 - br) * (here ? 1 : s.index === 6 ? Math.max(0, (s.local - 0.6) / 0.4) : 0);
        rainMat.opacity = 0.45 * rainOn;
        rain.current.visible = rainOn > 0.01;
        if (rain.current.visible) {
            const p = rainGeo.attributes.position.array;
            for (let i = 0; i < RAIN; i++) {
                const o = i * 6;
                let y = p[o + 1] - dt * 26;
                if (y < -8) y += 26;
                p[o + 1] = y; p[o + 4] = y - 0.9;
            }
            rainGeo.attributes.position.needsUpdate = true;
        }

        // ---- lightning bolts on each new flash --------------------------------
        const f = journeyState.flash;
        if (f > 0.9 && tmp.prevFlash <= 0.9 && (here || s.index === 6) && br < 0.5) {
            const pts = [];
            let bx = 4 + (Math.random() - 0.5) * 40, by = 16, bz = -12 - Math.random() * 25;
            while (by > -6) {
                pts.push(bx, by, bz);
                bx += (Math.random() - 0.5) * 2.2; by -= 0.8 + Math.random() * 1.6; bz += (Math.random() - 0.5) * 1.2;
                pts.push(bx, by, bz);
            }
            boltGeo.setAttribute('position', new THREE.Float32BufferAttribute(pts, 3));
            tmp.boltLife = 0.22;
        }
        tmp.prevFlash = f;
        tmp.boltLife -= dt;
        bolt.current.visible = tmp.boltLife > 0;
        boltMat.opacity = Math.max(0, tmp.boltLife / 0.22);

        // ---- god rays -----------------------------------------------------------
        rayMat.opacity = 0.22 * br;
        rays.current.visible = br > 0.01;
        if (rays.current.visible) {
            rays.current.children.forEach((g, i) => {
                g.lookAt(tmp.tv.copy(rayList[i].target).applyMatrix4(root.current.matrixWorld));
                g.children[0].scale.x = g.children[0].scale.z = 1 + Math.sin(t * 0.5 + i) * 0.08;
            });
        }
    });

    const rayLen = (target) => SUN.distanceTo(target);

    return (
        <AtStop index={7} visibleRange={1}>
            <group ref={root}>
                {/* the parcel he stands on: soil strata and grass, the top of the Platz climb */}
                <mesh material={mat('#6d4630')} position={[0, -1.3, 1]}><Bevel args={[4.5, 1.6, 4.5]} /></mesh>
                <mesh material={mat('#8a5a3a')} position={[0, -0.35, 1]}><Bevel args={[4.52, 0.6, 4.52]} /></mesh>
                <mesh material={mat('#6fa04a')} position={[0, 0.0, 1]}><Bevel args={[4.56, 0.08, 4.56]} /></mesh>
                <Scatter geometry={deckGeo} material={mat('#f4f1ea', { roughness: 1 })} items={below} />
                <instancedMesh ref={deck} args={[deckGeo, deckMat, deckData.length]} />
                <instancedMesh ref={coins} args={[geo, mats, N]} />
                <lineSegments ref={rain} geometry={rainGeo} material={rainMat} frustumCulled={false} />
                <lineSegments ref={bolt} geometry={boltGeo} material={boltMat} frustumCulled={false} />
                <Lighthouse beamRef={beam} beamMat={beamMat} lensMat={lensMat} />
                <group ref={rays}>
                    {rayList.map((r, i) => {
                        const L = rayLen(r.target);
                        return (
                            <group key={i} position={SUN}>
                                <mesh position={[0, 0, L / 2]} rotation={[Math.PI / 2, 0, 0]} material={rayMat}>
                                    <cylinderGeometry args={[r.w, 1.2, L, 20, 1, true]} />
                                </mesh>
                            </group>
                        );
                    })}
                </group>
                <mesh position={SUN}>
                    <circleGeometry args={[7, 40]} />
                    <meshBasicMaterial color="#fff2c4" fog={false} toneMapped={false} />
                </mesh>
            </group>
        </AtStop>
    );
}
