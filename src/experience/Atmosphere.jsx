import { useMemo, useRef } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import * as THREE from 'three';
import { CHAPTERS, ENV, journeyState, sample, frameAt, newFrame, stopFrame } from './journey';
import { play } from './sound';
import { softSprite } from './kit';

const smooth = t => t * t * (3 - 2 * t);
const keys = ['sky', 'fog', 'hemiSky', 'hemiGround', 'sun'];
const nums = ['hemi', 'sunI', 'stars', 'near', 'far'];

function resolve(name) {
    if (name === 'live') {
        const e = journeyState.lagos.env;
        return ENV[e === 'night' ? 'city' : e];
    }
    return ENV[name];
}

function mix(a, b, t, out) {
    for (const k of keys) out[k].copy(a._c[k]).lerp(b._c[k], t);
    for (const k of nums) out[k] = a[k] + (b[k] - a[k]) * t;
    return out;
}

// pre-parse colours
for (const e of Object.values(ENV)) {
    e._c = {};
    for (const k of keys) e._c[k] = new THREE.Color(e[k]);
}

function makeOut() {
    const o = { _c: {} };
    for (const k of keys) { o[k] = new THREE.Color(); o._c[k] = o[k]; }
    for (const k of nums) o[k] = 0;
    o.far = 50;
    return o;
}

/** Sky colour, fog, light and stars, blended along the journey. */
export default function Atmosphere() {
    const { scene } = useThree();
    const hemi = useRef();
    const sun = useRef();
    const stars = useRef();
    const setLight = useRef();
    const stops = useMemo(() => CHAPTERS.map((_, i) => stopFrame(i)), []);
    const setPos = useMemo(() => new THREE.Vector3(), []);
    const outA = useMemo(() => makeOut(), []);
    const outB = useMemo(() => makeOut(), []);
    const out = useMemo(() => makeOut(), []);
    const frame = useMemo(() => newFrame(), []);
    const dome = useRef();
    const rim = useRef();
    const drift = useRef();
    const white = useMemo(() => new THREE.Color('#ffffff'), []);
    const rimUp = useMemo(() => new THREE.Vector3(0, 5, 0), []);
    const domeMat = useMemo(() => new THREE.ShaderMaterial({
        uniforms: {
            top: { value: new THREE.Color() }, horizon: { value: new THREE.Color() },
            glow: { value: new THREE.Color() }, sunDir: { value: new THREE.Vector3(0, 0.2, -1) }, glowK: { value: 0.3 },
        },
        vertexShader: 'varying vec3 vDir; void main() { vDir = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
        fragmentShader: `
            uniform vec3 top; uniform vec3 horizon; uniform vec3 glow; uniform vec3 sunDir; uniform float glowK;
            varying vec3 vDir;
            void main() {
                vec3 d = normalize(vDir);
                float h = clamp(d.y, -0.2, 1.0);
                vec3 col = mix(horizon, top, smoothstep(0.0, 0.65, h));
                col = mix(col, horizon * 0.9, smoothstep(0.0, -0.2, h));
                float s = max(dot(d, normalize(sunDir)), 0.0);
                col += glow * glowK * (pow(s, 6.0) * 0.35 + pow(s, 48.0) * 0.5) * smoothstep(-0.1, 0.25, h + 0.1);
                gl_FragColor = vec4(col, 1.0);
            }`,
        side: THREE.BackSide, depthWrite: false, fog: false,
    }), []);
    const domeGeo = useMemo(() => new THREE.SphereGeometry(200, 32, 16), []);
    // drifting light: specks that rise slowly through every set, around the camera
    const DRIFT = 260;
    const driftGeo = useMemo(() => {
        const g = new THREE.BufferGeometry();
        const p = new Float32Array(DRIFT * 3);
        let seed = 777;
        const rand = () => ((seed = (seed * 1664525 + 1013904223) >>> 0) / 4294967296);
        for (let i = 0; i < DRIFT; i++) p.set([(rand() - 0.5) * 22, (rand() - 0.5) * 12, (rand() - 0.5) * 22], i * 3);
        g.setAttribute('position', new THREE.BufferAttribute(p, 3));
        return g;
    }, []);
    const driftSpeed = useMemo(() => Float32Array.from({ length: DRIFT }, (_, i) => 0.08 + ((i * 37) % 17) / 17 * 0.22), []);

    useMemo(() => {
        scene.background = new THREE.Color('#0b1022');
        scene.fog = new THREE.Fog('#0b1022', 10, 46);
    }, [scene]);

    const starGeo = useMemo(() => {
        const g = new THREE.BufferGeometry();
        const n = 1400;
        const p = new Float32Array(n * 3);
        let seed = 12345;
        const rand = () => ((seed = (seed * 1664525 + 1013904223) >>> 0) / 4294967296);
        for (let i = 0; i < n; i++) {
            const u = rand() * 2 - 1;
            const th = rand() * Math.PI * 2;
            const r = 90;
            const y = Math.abs(u) * 0.9 + 0.1;
            const rr = Math.sqrt(1 - y * y);
            p.set([Math.cos(th) * rr * r, y * r, Math.sin(th) * rr * r], i * 3);
        }
        g.setAttribute('position', new THREE.BufferAttribute(p, 3));
        return g;
    }, []);

    useFrame(({ camera, clock }, dt) => {
        const s = sample(journeyState.progress);
        const c = s.chapter;
        const prev = CHAPTERS[Math.max(0, s.index - 1)];
        const enter = s.index === 0 ? 1 : smooth(Math.min(1, s.local / Math.max(0.25, c.walkEnd * 0.7)));
        mix(resolve(prev.envDwell), resolve(c.env), enter, outA);
        // Precog's sky follows the storm breaking, not the scroll
        const dwellW = c.id === 'precog' ? journeyState.precog.break : s.dwell;
        mix(outA, resolve(c.envDwell), dwellW, outB);
        // ease the actual values for softness
        const k = 1 - Math.exp(-Math.min(dt, 0.05) * 4);
        mix(out, outB, k, out);

        // lightning in the Precog storm, before the light breaks
        const stormy = (c.id === 'precog' && journeyState.precog.break < 0.05) || (c.id === 'platz' && s.local > 0.7);
        if (stormy && !journeyState.reducedMotion && Math.random() < (c.id === 'precog' ? 0.006 : 0.002)) {
            journeyState.flash = 1;
            play('thunder', { delay: 0.3 + Math.random() * 1.4, level: c.id === 'precog' ? 0.8 : 0.4 });
        }
        journeyState.flash *= Math.exp(-dt * 9);
        const f = journeyState.reducedMotion ? 0 : journeyState.flash;

        frameAt(s.u, frame);
        // the sky: a dome that glows at the horizon (the fog's colour) and deepens overhead, so every
        // set dissolves into light instead of ending at a wall
        scene.background.copy(out.fog);
        if (dome.current) {
            const u = dome.current.material.uniforms;
            u.top.value.copy(out.sky).lerp(white, f * 0.5);
            u.horizon.value.copy(out.fog).lerp(white, f * 0.4);
            u.glow.value.copy(out.sun);
            // a bright day glows behind the set; a night only hints at it
            const skyLum = 0.2126 * out.sky.r + 0.7152 * out.sky.g + 0.0722 * out.sky.b;
            u.glowK.value = 0.08 + Math.min(1, skyLum * 1.6);
            dome.current.position.copy(camera.position);
            u.sunDir.value.copy(camera.position).sub(frame.pos).setY(0).normalize().negate().setY(0.18).normalize();
        }
        scene.fog.color.copy(out.fog).lerp(new THREE.Color('#e8ecff'), f * 0.4);
        scene.fog.near = out.near;
        scene.fog.far = out.far;
        if (hemi.current) {
            hemi.current.color.copy(out.hemiSky);
            hemi.current.groundColor.copy(out.hemiGround);
            // the environment map now carries part of the fill, so the flat hemisphere light steps back
            // fill follows the sky: night rooms keep their darkness, daylight worlds open up
            const skyLum = 0.2126 * out.sky.r + 0.7152 * out.sky.g + 0.0722 * out.sky.b;
            hemi.current.intensity = out.hemi * (0.35 + skyLum * 0.6) + f * 2;
            scene.environmentIntensity = 0.06 + skyLum * 0.9 + f * 0.5;
        }
        if (sun.current) {
            sun.current.color.copy(out.sun);
            sun.current.intensity = out.sunI;
            // key light from the camera's side, so his face is always lit
            const toCam = camera.position.clone().sub(frame.pos).setY(0).normalize();
            sun.current.position.copy(frame.pos).addScaledVector(toCam, 6).addScaledVector(frame.side, 3).add(new THREE.Vector3(0, 8, 0));
            sun.current.target.position.copy(frame.pos);
            sun.current.target.updateMatrixWorld();
        }
        // a back light from beyond the set: the soft halo that lifts him and every silhouette off the haze
        if (rim.current) {
            const away = frame.pos.clone().sub(camera.position).setY(0).normalize();
            rim.current.position.copy(frame.pos).addScaledVector(away, 8).add(rimUp);
            rim.current.target.position.copy(frame.pos);
            rim.current.target.updateMatrixWorld();
            rim.current.color.copy(out.sun).lerp(white, 0.35);
            rim.current.intensity = 1.1 + out.sunI * 0.55;
        }
        if (drift.current) {
            drift.current.position.copy(camera.position);
            const a = drift.current.geometry.attributes.position;
            for (let i = 0; i < a.count; i++) {
                let y = a.getY(i) + dt * driftSpeed[i];
                if (y > 6) y -= 12;
                a.setY(i, y);
            }
            a.needsUpdate = true;
            drift.current.material.color.copy(out.sun).lerp(white, 0.5);
        }
        // the set light: a soft pool from above on whichever set we are at, the diorama's key
        if (setLight.current) {
            const st = stops[s.index];
            const skyL = 0.2126 * out.sky.r + 0.7152 * out.sky.g + 0.0722 * out.sky.b;
            setPos.copy(st.pos).addScaledVector(st.fwd, 2.5).addScaledVector(st.side, 1.5);
            setPos.y += 11;
            setLight.current.position.lerp(setPos, s.index === 0 ? 1 : 1 - Math.exp(-dt * 2));
            setLight.current.target.position.lerp(st.pos, s.index === 0 ? 1 : 1 - Math.exp(-dt * 2));
            setLight.current.target.updateMatrixWorld();
            setLight.current.color.copy(out.sun).lerp(new THREE.Color('#ffffff'), 0.3);
            setLight.current.intensity = (s.index === 0 ? 0 : 26) * (1.15 - Math.min(1, skyL * 1.4));
        }
        if (stars.current) {
            stars.current.position.copy(camera.position);
            stars.current.material.opacity = out.stars * (0.75 + 0.25 * Math.sin(clock.elapsedTime * 0.7));
            stars.current.visible = out.stars > 0.02;
        }
        journeyState.env = out;

        // tell the HTML layer how bright the world is, so text stays readable without cards
        const lum = 0.2126 * out.sky.r + 0.7152 * out.sky.g + 0.0722 * out.sky.b + f * 0.3;
        const scrim = Math.min(0.88, 0.45 + lum * 0.75);
        if (Math.abs(scrim - (journeyState.scrim ?? 0)) > 0.01) {
            journeyState.scrim = scrim;
            document.documentElement.style.setProperty('--scrim', scrim.toFixed(2));
        }
    });

    return (
        <>
            <hemisphereLight ref={hemi} />
            <directionalLight
                ref={sun}
                castShadow
                shadow-mapSize={[2048, 2048]}
                shadow-camera-left={-9}
                shadow-camera-right={9}
                shadow-camera-top={9}
                shadow-camera-bottom={-9}
                shadow-camera-near={0.5}
                shadow-camera-far={40}
                shadow-bias={-0.0004}
                shadow-normalBias={0.03}
                shadow-radius={4}
            />
            <spotLight ref={setLight} angle={0.62} penumbra={1} distance={34} decay={1.2} intensity={0} />
            <directionalLight ref={rim} intensity={0} />
            <mesh ref={dome} geometry={domeGeo} material={domeMat} renderOrder={-1} frustumCulled={false} />
            <points ref={drift} geometry={driftGeo} frustumCulled={false}>
                <pointsMaterial map={softSprite()} size={0.09} sizeAttenuation transparent opacity={0.55} depthWrite={false} blending={THREE.AdditiveBlending} toneMapped={false} />
            </points>
            <points ref={stars} geometry={starGeo} frustumCulled={false}>
                <pointsMaterial color="#ffffff" size={0.35} sizeAttenuation transparent depthWrite={false} fog={false} />
            </points>
        </>
    );
}
