import { memo, Suspense, useCallback, useEffect, useRef, useState } from 'react';
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import { PerformanceMonitor, Environment, Lightformer, useProgress, useTexture } from '@react-three/drei';
import { EffectComposer, Bloom, N8AO, HueSaturation, BrightnessContrast, ToneMapping, Vignette, Noise, SMAA } from '@react-three/postprocessing';
import { ToneMappingMode, BlendFunction } from 'postprocessing';
import * as THREE from 'three';
import PROJECTS from '../data/projects';
import { journeyState, PROJECT_CHAPTER_START, CHAPTERS } from './journey';
import Character from './Character';
import CameraRig from './CameraRig';
import Atmosphere from './Atmosphere';
import Portal from './Portal';
import { HotspotDriver } from './hotspots';
import { updateSound } from './sound';
import { LightPool } from './kit';
import { Studio, Street, POSTERS } from './worlds/HomeWorlds';
import { BlackLotus, EEWellness, Tomsu, Tracklearn } from './worlds/ProjectWorldsA';
import { Platz, Precog, SkySteps } from './worlds/ProjectWorldsB';
import { Rooftop } from './worlds/RooftopWorlds';

const bySlug = Object.fromEntries(PROJECTS.map(p => [p.slug, p]));
const ORDER = ['black-lotus', 'ee-wellness', 'tomsu-foundation', 'tracklearn', 'platz', 'precog'];

// Fetch every picture the sets use at once. Left to the sets, each one would wait for the one before it.
useTexture.preload([
    ...PROJECTS.flatMap(p => [p.websiteImage, p.appImage].flat()).filter(Boolean),
    ...POSTERS,
]);

/**
 * Every opaque mesh receives shadows and the solid ones cast them. Big instanced swarms (grass
 * blades, leaves) stay out of the shadow passes: each shadow map redraws every caster, and a
 * thousand blades add nothing a viewer can see in a shadow.
 */
const _scale = new THREE.Vector3();
function flagShadows(scene) {
    scene.traverse(o => {
        if (!o.isMesh || o.userData.shadowSet) return;
        o.userData.shadowSet = true;
        const m = Array.isArray(o.material) ? o.material[0] : o.material;
        const lit = m && (m.isMeshStandardMaterial || m.isMeshPhysicalMaterial || m.isMeshLambertMaterial);
        if (!lit || m.transparent || !m.visible) return;
        o.receiveShadow = true;
        // small props (books, bottles, pins) throw shadows nobody sees; the AO covers their contact
        if (!o.geometry.boundingSphere) o.geometry.computeBoundingSphere();
        const size = o.geometry.boundingSphere.radius * o.getWorldScale(_scale).x;
        o.castShadow = !(o.isInstancedMesh && o.count > 300) && (o.isInstancedMesh || size > 0.22);
    });
}

/** A slow sweep (every two seconds) catches anything mounted later. */
function ShadowFlags() {
    const { scene } = useThree();
    const n = useRef(0);
    useFrame(() => {
        if (n.current++ % 120 === 0) flagShadows(scene);
    });
    return null;
}

/**
 * Compiles every material's shader while the loader is up, so no set stalls the scroll the first
 * time it comes into view. The light pool keeps the light count fixed, so these are the shaders
 * used all the way down. Rendering goes through the post-processing buffer, so compile for a
 * half-float target to match.
 */
function Warmup({ onDone }) {
    const { gl, scene, camera } = useThree();
    // read the loader's state outside React: subscribing would re-render this mid-way through
    // another set's render whenever a texture resolves
    const [loaded, setLoaded] = useState(false);
    useEffect(() => {
        if (loaded) return;
        const t = setInterval(() => {
            const { active, progress, total } = useProgress.getState();
            if (!active && (progress === 100 || total === 0)) setLoaded(true);
        }, 100);
        return () => clearInterval(t);
    }, [loaded]);
    useEffect(() => {
        if (!loaded) return;
        let alive = true;
        let raf = requestAnimationFrame(() => {
            raf = requestAnimationFrame(async () => {
                flagShadows(scene);
                const rt = new THREE.WebGLRenderTarget(2, 2, { type: THREE.HalfFloatType });
                const prev = gl.getRenderTarget();
                gl.setRenderTarget(rt);
                const job = gl.compileAsync(scene, camera);
                gl.setRenderTarget(prev);
                try { await job; } catch { /* a failed warm-up costs only the first-view hitch */ }
                rt.dispose();
                // Then one real frame with every set shown and nothing culled: the shadow passes and
                // per-object variants only get built when something actually draws them.
                const culled = [];
                scene.traverse(o => { if (o.frustumCulled) { culled.push(o); o.frustumCulled = false; } });
                journeyState.showAll = true;
                await new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r)));
                journeyState.showAll = false;
                culled.forEach(o => { o.frustumCulled = true; });
                if (alive) { journeyState.warmed = true; onDone(); }
            });
        });
        return () => { alive = false; cancelAnimationFrame(raf); };
    }, [loaded, gl, scene, camera, onDone]);
    return null;
}

/** Soft studio light for reflections only: every metal, glass and gloss surface has something to mirror. */
function Reflections() {
    return (
        <Environment resolution={128} frames={1}>
            <Lightformer intensity={2.2} position={[0, 6, 0]} rotation-x={Math.PI / 2} scale={[12, 12, 1]} color="#fff4e6" />
            <Lightformer intensity={1.4} position={[-6, 1.5, 0]} rotation-y={Math.PI / 2} scale={[10, 2, 1]} color="#ffd2b0" />
            <Lightformer intensity={1.0} position={[6, 1.5, 0]} rotation-y={-Math.PI / 2} scale={[10, 2, 1]} color="#b8c8ff" />
            <Lightformer intensity={0.6} position={[0, 1, -6]} scale={[10, 3, 1]} color="#ffffff" />
        </Environment>
    );
}

/** Eases the rendered progress toward the scroll position. */
function ProgressDriver() {
    useFrame((_, dt) => {
        const k = journeyState.reducedMotion ? 1 : 1 - Math.exp(-Math.min(dt, 0.05) * 11);
        journeyState.progress += (journeyState.target - journeyState.progress) * k;
        updateSound(Math.min(dt, 0.1));
    });
    return null;
}


/** Integrated laptop graphics and phone GPUs: the same scene, a lighter frame. */
function weakGpu() {
    if (journeyState.isPhone) return true;
    try {
        const gl = document.createElement('canvas').getContext('webgl2');
        const ext = gl && gl.getExtension('WEBGL_debug_renderer_info');
        const name = ext ? gl.getParameter(ext.UNMASKED_RENDERER_WEBGL) : '';
        gl?.getExtension('WEBGL_lose_context')?.loseContext();
        return /intel|mali|adreno|powervr|swiftshader|llvmpipe|microsoft basic/i.test(name) && !/arc/i.test(name);
    } catch {
        return false;
    }
}

function Experience() {
    // never past 1.5: the post chain and soft shadows cost per pixel, and 2x is four times the pixels of 1x.
    // Integrated and mobile GPUs start at 1x without the AO pass; the monitor can still step up.
    const [weak] = useState(weakGpu);
    const [cap] = useState(() => Math.min(window.devicePixelRatio || 1, weak ? 1 : 1.5));
    const [dpr, setDpr] = useState(() => Math.min(cap, 1.25));
    const [ao, setAo] = useState(!weak);
    const [warm, setWarm] = useState(false);
    const onWarm = useCallback(() => setWarm(true), []);

    useEffect(() => {
        const onMove = e => {
            journeyState.pointer.set((e.clientX / window.innerWidth) * 2 - 1, -(e.clientY / window.innerHeight) * 2 + 1);
        };
        window.addEventListener('pointermove', onMove, { passive: true });
        return () => window.removeEventListener('pointermove', onMove);
    }, []);

    return (
        <Canvas
            className="journey-canvas"
            dpr={[1, dpr]}
            camera={{ fov: 40, near: 0.1, far: 260, position: [0, 1.5, -5] }}
            shadows="soft"
            gl={{ antialias: false, powerPreference: 'high-performance', stencil: false }}
            onCreated={(state) => {
                const { gl } = state;
                if (import.meta.env.DEV) { window.__r3f = state; window.__journey = journeyState; window.__chapters = CHAPTERS; }
                // AgX: filmic highlights that roll off instead of clipping to flat colour.
                // With post-processing on, the ToneMapping effect does this instead.
                gl.toneMapping = THREE.AgXToneMapping;
                gl.toneMappingExposure = 1.1;
            }}
            aria-hidden="true"
        >
            {warm && <PerformanceMonitor
                onDecline={() => { if (dpr > 1) setDpr(1); else setAo(false); }}
                onIncline={() => setDpr(cap)}
                flipflops={4}
                onFallback={() => { setDpr(1); setAo(false); }}
            />}
            <ProgressDriver />
            <ShadowFlags />
            <LightPool />
            <Reflections />
            <HotspotDriver />
            <Atmosphere />
            <CameraRig />
            {/* each set loads on its own: one still fetching never makes the finished ones rebuild */}
            {[
                <Character key="c" />,
                <Studio key="s" />,
                <Street key="st" />,
                <BlackLotus key="bl" />,
                <EEWellness key="ee" appImages={bySlug['ee-wellness'].appImage} />,
                <Tomsu key="t" />,
                <Tracklearn key="tl" boardImage={bySlug.tracklearn.websiteImage} tabletImage={bySlug.tracklearn.appImage} />,
                <Platz key="p" />,
                <Precog key="pc" />,
                <SkySteps key="sk" />,
                <Rooftop key="r" />,
                ...ORDER.map((slug, i) => (
                    <Portal key={slug} index={PROJECT_CHAPTER_START + i} image={bySlug[slug].websiteImage} />
                )),
            ].map(el => <Suspense key={el.key} fallback={null}>{el}</Suspense>)}
            <Warmup onDone={onWarm} />
            <EffectComposer ref={c => { if (import.meta.env.DEV) window.__composer = c; }} multisampling={0} frameBufferType={THREE.HalfFloatType}>
                {/* contact shadows in every crease: the single biggest step away from "primitive" */}
                {ao && <N8AO halfRes quality="low" aoRadius={1.1} distanceFalloff={0.8} intensity={2.4} color="#0a0812" />}
                <Bloom mipmapBlur intensity={0.8} luminanceThreshold={0.9} luminanceSmoothing={0.35} radius={0.82} />
                {/* the grade: muted and soft, highlights blooming into the haze, filmic roll-off */}
                <HueSaturation saturation={-0.2} />
                <BrightnessContrast brightness={0} contrast={0.05} />
                <ToneMapping mode={ToneMappingMode.AGX} />
                <Vignette offset={0.32} darkness={0.4} />
                <Noise premultiply blendFunction={BlendFunction.SOFT_LIGHT} opacity={0.22} />
                <SMAA />
            </EffectComposer>
        </Canvas>
    );
}

// The overlay re-renders often (the name swap every four seconds, the menu, the idle prompt).
// The scene takes no props, so none of that should rebuild a single set.
export default memo(Experience);
