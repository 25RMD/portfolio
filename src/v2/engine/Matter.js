import * as THREE from 'three';
import {
    EffectComposer, RenderPass, EffectPass, BloomEffect, ChromaticAberrationEffect,
    NoiseEffect, VignetteEffect, BlendFunction,
} from 'postprocessing';
import { matterVertex, matterFragment, quadVertex, trailFragment, simVelFragment, simPosFragment, spaceVertex, spaceFragment } from './shaders';

/*
 * Matter: one field of particles that is never cut, only reshaped. A shape is a pair of data
 * textures (position + size, colour); the field is always somewhere between two of them.
 * Everything else (where the shapes sit, which pair, how far along) is set from outside each frame.
 */

export function gpuTier() {
    const phone = window.matchMedia('(pointer: coarse)').matches && Math.min(screen.width, screen.height) < 820;
    let weak = phone;
    try {
        const gl = document.createElement('canvas').getContext('webgl2');
        const ext = gl && gl.getExtension('WEBGL_debug_renderer_info');
        const name = ext ? gl.getParameter(ext.UNMASKED_RENDERER_WEBGL) : '';
        if (/intel|mali|adreno|powervr|swiftshader|llvmpipe|microsoft basic/i.test(name) && !/arc/i.test(name)) weak = true;
    } catch { /* keep the guess */ }
    return { phone, weak, side: phone ? 192 : weak ? 256 : 320 };
}

const FOV = 35;
const CAM_Z = 12;
const SHAPE_META = {
    portrait: { spin: 0, breath: 0.003, bright: 1 },
    orb: { spin: 0, breath: 0.03, bright: 1 },
    orbit: { spin: 0, breath: 0.008, bright: 1 },
    vortex: { spin: 1.6, breath: 0.01, bright: 1 },
    dust: { spin: 0, breath: 0.16, bright: 1 },
    portal: { spin: 0.5, breath: 0.012, bright: 1 },
    stars: { spin: 0, breath: 0.004, bright: 1 },
    hello: { spin: 0, breath: 0.004, bright: 1 },
};
// how far each placement splits a picture into depth layers (a project's own world)
const DEPTH = { center: 4.2 };

const tmpQ = new THREE.Quaternion();
const tmpE = new THREE.Euler();
const tmpV = new THREE.Vector3();
const tmpS = new THREE.Vector3();

/** Where a shape sits for a given placement, viewport and time. Returns its matrix and size scale. */
function place(out, where, shape, view, t, off) {
    const { w, h } = view;
    const narrow = w / h < 0.95;
    const A = shape.aspect || 1;
    let s = 1, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0, sx, sy, sz;
    switch (where) {
        case 'hero': {
            s = narrow ? Math.min(w * 1.3, h * 0.72 * A) : Math.min(h * 0.97 * A, w * 0.62);
            y = -h / 2 + s / A / 2;
            x = narrow ? 0 : w * 0.02;
            ry = Math.sin(t * 0.25) * 0.04;
            break;
        }
        case 'right': {
            s = narrow ? w * 0.92 : Math.min(w * 0.5, h * 0.74 * A);
            x = narrow ? 0 : w * 0.2;
            y = narrow ? h * 0.18 : h * 0.02;
            ry = narrow ? 0 : -0.12;
            rx = narrow ? 0 : 0.03;
            break;
        }
        case 'center': {
            // a project's world: the picture in layers, tilting with the pointer like a hologram
            s = narrow ? w * 0.94 : Math.min(w * 0.68, h * 0.74 * A);
            y = narrow ? h * 0.1 : -h * 0.04;
            z = -0.6;
            ry = (view.px || 0) * 0.32;
            rx = -(view.py || 0) * 0.2;
            break;
        }
        case 'type': {
            // words made of dust
            s = narrow ? w * 0.94 : Math.min(w * 0.84, h * 0.6 * A);
            y = narrow ? h * 0.04 : 0;
            z = -0.4;
            ry = (view.px || 0) * 0.12;
            rx = -(view.py || 0) * 0.08;
            break;
        }
        case 'sky': {
            sx = w * 0.98; sy = h * 0.98; sz = 2.5;
            s = h * 0.98;
            z = -1.5;
            rz = t * 0.004;
            break;
        }
        case 'peek': {
            // the next project, waiting low on the page
            s = narrow ? w * 0.9 : Math.min(w * 0.46, h * 0.6 * A);
            y = -h * 0.08;
            z = -1.2;
            rx = -0.08;
            break;
        }
        case 'orb': {
            s = narrow ? w * 0.4 : h * 0.33;
            x = narrow ? 0 : w * 0.24;
            y = narrow ? h * 0.22 : 0;
            ry = t * 0.07;
            rx = 0.35;
            break;
        }
        case 'orbit': {
            s = narrow ? w * 0.3 : h * 0.27;
            x = narrow ? 0 : w * 0.23;
            y = narrow ? h * 0.25 : -h * 0.02;
            ry = t * 0.16;
            rx = 0.32 + Math.sin(t * 0.21) * 0.12;
            rz = Math.sin(t * 0.13) * 0.1;
            break;
        }
        case 'vortex': {
            s = narrow ? w * 1.2 : h * 0.86;
            y = narrow ? h * 0.04 : -h * 0.04;
            rx = 1.18;
            rz = 0.16;
            break;
        }
        case 'portal': {
            s = narrow ? w * 0.4 : Math.min(w, h) * 0.33;
            rx = Math.PI / 2;
            break;
        }
        case 'fill':
        default: {
            sx = w * 0.62; sy = h * 0.62; sz = 3.5;
            s = h * 0.62;
            break;
        }
    }
    tmpE.set(rx, ry, rz);
    tmpQ.setFromEuler(tmpE);
    tmpV.set(x + (off ? off[0] : 0), y + (off ? off[1] : 0), z + (off ? off[2] : 0));
    tmpS.set(sx ?? s, sy ?? s, sz ?? s);
    out.compose(tmpV, tmpQ, tmpS);
    return s;
}

export class Matter {
    constructor(canvas, tier) {
        this.tier = tier;
        const N = tier.side * tier.side;
        this.N = N;
        this.canvas = canvas;
        this.shapes = new Map();
        this.time = 0;
        this.target = { a: 'dust', pa: 'fill', b: 'dust', pb: 'fill', mix: 0 };
        this.vel = 0;
        this.scatter = 0;
        this.hover = 0;
        this.pointer = new THREE.Vector2(0, 0);
        this.pointerPrev = new THREE.Vector2(0, 0);
        this.pointerSmooth = new THREE.Vector2(0, 0);
        this.lastMove = -1e9;
        this.touch = false;
        this.onFrame = null;
        this.camZ = CAM_Z;     // the portal flies the camera in; layout always uses CAM_Z
        this.spinBoost = 1;    // spins speed up together without jumping
        this.spinPhase = 0;
        this.flight = 0;       // 0..1 extra lens fringing while flying
        // pushed in from outside every frame
        this.bass = 0;         // the score's low end, 0..1
        this.wind = 0;         // the wind you hear, 0..1
        this.wave = 0;         // the hello wave
        this.light = 0;        // 0..1: the torch rooms
        this.day = 1;          // 1 day, 0 night in Lagos
        this.well = 0;         // 0..1 while the gravity well is held
        this.blast = 0;        // one-frame impulse when it is let go
        this.spark = 0;        // one-frame impulse on every bell
        this.warp = 0;         // forward drift through space during page changes
        this.space = new THREE.Vector3();
        this.camPrev = null;

        const r = new THREE.WebGLRenderer({ canvas, antialias: false, alpha: false, powerPreference: 'high-performance', stencil: false, depth: false });
        r.setClearColor(0x000000, 1);
        // phones get a little density back: their screens are small, so 1.5x costs less than a 1x laptop
        this.dpr = Math.min(window.devicePixelRatio || 1, tier.phone ? 1.5 : tier.weak ? 1 : 1.75);
        r.setPixelRatio(this.dpr);
        this.renderer = r;

        this.scene = new THREE.Scene();
        this.camera = new THREE.PerspectiveCamera(FOV, 1, 0.1, 100);
        this.camera.position.set(0, 0, CAM_Z);

        // the field
        const geo = new THREE.BufferGeometry();
        const ref = new Float32Array(N * 2);
        const rand = new Float32Array(N * 4);
        const side = tier.side;
        for (let i = 0; i < N; i++) {
            ref[i * 2] = ((i % side) + 0.5) / side;
            ref[i * 2 + 1] = (Math.floor(i / side) + 0.5) / side;
            rand[i * 4] = Math.random(); rand[i * 4 + 1] = Math.random();
            rand[i * 4 + 2] = Math.random(); rand[i * 4 + 3] = Math.random();
        }
        geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(N * 3), 3));
        geo.setAttribute('aRef', new THREE.BufferAttribute(ref, 2));
        geo.setAttribute('aRand', new THREE.BufferAttribute(rand, 4));
        geo.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 1e4);

        // momentum needs float render targets; without them the field stays stateless
        this.sim = !!(r.capabilities.isWebGL2 && r.extensions.has('EXT_color_buffer_float'));
        if (new URLSearchParams(location.search).has('nosim')) this.sim = false;

        // trail
        const trailSize = tier.phone ? 128 : 192;
        const rtOpts = { type: THREE.HalfFloatType, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, depthBuffer: false, stencilBuffer: false };
        this.trail = [new THREE.WebGLRenderTarget(trailSize, trailSize, rtOpts), new THREE.WebGLRenderTarget(trailSize, trailSize, rtOpts)];
        this.trailMat = new THREE.ShaderMaterial({
            vertexShader: quadVertex,
            fragmentShader: trailFragment,
            uniforms: {
                uPrev: { value: null },
                uPointer: { value: new THREE.Vector2() },
                uPrevPointer: { value: new THREE.Vector2() },
                uAspect: { value: new THREE.Vector2(1, 1) },
                uDecay: { value: 0.955 },
                uForce: { value: 0 },
                uRadius: { value: 0.11 },
            },
            depthTest: false, depthWrite: false,
        });
        this.trailScene = new THREE.Scene();
        this.trailCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
        const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), this.trailMat);
        quad.frustumCulled = false;
        this.trailScene.add(quad);

        this.blank = this.makeShape({ pos: new Float32Array(N * 4), col: new Uint8Array(N * 4), aspect: 1 });

        this.uniforms = {
            uPosA: { value: this.blank.pos }, uPosB: { value: this.blank.pos },
            uColA: { value: this.blank.col }, uColB: { value: this.blank.col },
            uMatA: { value: new THREE.Matrix4() }, uMatB: { value: new THREE.Matrix4() },
            uShapeA: { value: new THREE.Vector4(1, 0, 0, 1) }, uShapeB: { value: new THREE.Vector4(1, 0, 0, 1) },
            uTrail: { value: this.trail[0].texture },
            uMix: { value: 0 }, uTime: { value: 0 }, uSpin: { value: 0 }, uTurb: { value: 0 }, uProj: { value: 1 },
            uVel: { value: 0 }, uScatter: { value: 0 }, uHover: { value: 0 },
            uPointer: { value: new THREE.Vector2() }, uAspect: { value: new THREE.Vector2(1, 1) },
            uDepth: { value: new THREE.Vector2(1, 1) },
            uBass: { value: 0 }, uWind: { value: 0 }, uWave: { value: 0 }, uLight: { value: 0 }, uDay: { value: 1 },
            uSimPos: { value: null }, uSimVel: { value: null },
        };
        if (this.sim) this.buildSim(rand);
        this.material = new THREE.ShaderMaterial({
            defines: this.sim ? { SIM: '' } : {},
            vertexShader: matterVertex,
            fragmentShader: matterFragment,
            uniforms: this.uniforms,
            transparent: true,
            depthTest: false,
            depthWrite: false,
            blending: THREE.CustomBlending,
            blendSrc: THREE.OneFactor,
            blendDst: THREE.OneMinusSrcAlphaFactor,
        });
        this.points = new THREE.Points(geo, this.material);
        this.points.frustumCulled = false;
        this.scene.add(this.points);

        // the space between the shapes: faint dust that only moves when you travel
        const SC = tier.phone ? 2200 : 4200;
        const stars = new Float32Array(SC * 4);
        for (let i = 0; i < SC * 4; i++) stars[i] = Math.random();
        const sgeo = new THREE.BufferGeometry();
        sgeo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(SC * 3), 3));
        sgeo.setAttribute('aStar', new THREE.BufferAttribute(stars, 4));
        sgeo.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 1e4);
        this.spaceUniforms = {
            uOffset: { value: this.space }, uBox: { value: new THREE.Vector3(46, 30, 72) },
            uProj: this.uniforms.uProj, uTime: this.uniforms.uTime, uDay: this.uniforms.uDay, uAlpha: { value: 1 },
        };
        const spacePts = new THREE.Points(sgeo, new THREE.ShaderMaterial({
            vertexShader: spaceVertex, fragmentShader: spaceFragment, uniforms: this.spaceUniforms,
            transparent: true, depthTest: false, depthWrite: false, blending: THREE.AdditiveBlending,
        }));
        spacePts.frustumCulled = false;
        spacePts.renderOrder = -1;
        this.spacePts = spacePts;
        this.scene.add(spacePts);

        // finish
        const composer = new EffectComposer(r, { frameBufferType: THREE.HalfFloatType });
        composer.addPass(new RenderPass(this.scene, this.camera));
        this.bloom = new BloomEffect({ intensity: 0.85, luminanceThreshold: 0.62, luminanceSmoothing: 0.3, mipmapBlur: true, radius: 0.72 });
        this.chroma = new ChromaticAberrationEffect({ offset: new THREE.Vector2(0.0004, 0.0003), radialModulation: true, modulationOffset: 0.25 });
        const noise = new NoiseEffect({ blendFunction: BlendFunction.OVERLAY, premultiply: false });
        noise.blendMode.opacity.value = 0.11;
        const vignette = new VignetteEffect({ offset: 0.28, darkness: 0.72 });
        composer.addPass(new EffectPass(this.camera, this.bloom, this.chroma, vignette, noise));
        this.composer = composer;

        this.resize = this.resize.bind(this);
        this.tick = this.tick.bind(this);
        this.onMove = this.onMove.bind(this);
        this.onDown = this.onDown.bind(this);
        window.addEventListener('resize', this.resize);
        window.addEventListener('pointermove', this.onMove, { passive: true });
        window.addEventListener('pointerdown', this.onDown, { passive: true });
        this.resize();
        this.last = performance.now();
        this.raf = requestAnimationFrame(this.tick);
    }

    buildSim(rand) {
        const side = this.tier.side;
        const opts = { type: THREE.FloatType, format: THREE.RGBAFormat, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter, depthBuffer: false, stencilBuffer: false, generateMipmaps: false };
        this.posRT = [new THREE.WebGLRenderTarget(side, side, opts), new THREE.WebGLRenderTarget(side, side, opts)];
        this.velRT = [new THREE.WebGLRenderTarget(side, side, opts), new THREE.WebGLRenderTarget(side, side, opts)];
        const randTex = new THREE.DataTexture(rand, side, side, THREE.RGBAFormat, THREE.FloatType);
        randTex.needsUpdate = true;
        this.randTex = randTex;
        const u = this.uniforms;
        const shared = {
            uPosA: u.uPosA, uPosB: u.uPosB, uMatA: u.uMatA, uMatB: u.uMatB, uShapeA: u.uShapeA, uShapeB: u.uShapeB,
            uDepth: u.uDepth, uMix: u.uMix, uTime: u.uTime, uSpin: u.uSpin, uTurb: u.uTurb, uScatter: u.uScatter,
            uBass: u.uBass, uWind: u.uWind, uWave: u.uWave,
            uRand: { value: randTex }, uDt: { value: 0.016 },
        };
        this.velMat = new THREE.ShaderMaterial({
            vertexShader: quadVertex, fragmentShader: simVelFragment,
            uniforms: {
                ...shared,
                uPos: { value: null }, uVel: { value: null }, uTrail: u.uTrail,
                uViewProj: { value: new THREE.Matrix4() }, uPointer: { value: new THREE.Vector2() }, uAspect: u.uAspect,
                uK: { value: 46 }, uDamp: { value: 7.5 }, uWell: { value: 0 }, uBlast: { value: 0 }, uScroll: { value: 0 }, uSpark: { value: 0 },
            },
            depthTest: false, depthWrite: false,
        });
        this.posMat = new THREE.ShaderMaterial({
            vertexShader: quadVertex, fragmentShader: simPosFragment,
            uniforms: { ...shared, uPos: { value: null }, uVel: { value: null }, uSnap: { value: 1 } },
            depthTest: false, depthWrite: false,
        });
        this.simScene = new THREE.Scene();
        this.simQuad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), this.velMat);
        this.simQuad.frustumCulled = false;
        this.simScene.add(this.simQuad);
        this.snapFrames = 2;
    }

    /** Put every particle straight onto its target, with no velocity. */
    snap() { this.snapFrames = 2; }

    stepSim(dt) {
        const r = this.renderer;
        const vm = this.velMat.uniforms, pm = this.posMat.uniforms;
        vm.uDt.value = dt;
        const snapping = this.snapFrames > 0;
        if (!snapping) {
            vm.uPos.value = this.posRT[0].texture;
            vm.uVel.value = this.velRT[0].texture;
            this.simQuad.material = this.velMat;
            r.setRenderTarget(this.velRT[1]);
            r.render(this.simScene, this.trailCam);
            this.velRT.reverse();
        } else {
            // clear velocity
            r.setRenderTarget(this.velRT[0]); r.setClearColor(0x000000, 0); r.clear(); r.setClearColor(0x000000, 1);
        }
        pm.uSnap.value = snapping ? 1 : 0;
        pm.uPos.value = this.posRT[0].texture;
        pm.uVel.value = this.velRT[0].texture;
        this.simQuad.material = this.posMat;
        r.setRenderTarget(this.posRT[1]);
        r.render(this.simScene, this.trailCam);
        r.setRenderTarget(null);
        this.posRT.reverse();
        if (snapping) this.snapFrames--;
        vm.uBlast.value = 0;
        vm.uSpark.value = 0;
        this.uniforms.uSimPos.value = this.posRT[0].texture;
        this.uniforms.uSimVel.value = this.velRT[0].texture;
    }

    makeShape(data, meta = {}) {
        const side = this.tier.side;
        const pos = new THREE.DataTexture(data.pos, side, side, THREE.RGBAFormat, THREE.FloatType);
        pos.needsUpdate = true;
        const col = new THREE.DataTexture(data.col, side, side, THREE.RGBAFormat, THREE.UnsignedByteType);
        col.needsUpdate = true;
        return { pos, col, aspect: data.aspect || 1, spin: meta.spin ?? 0, breath: meta.breath ?? 0, bright: meta.bright ?? 1 };
    }

    addShape(key, data, meta) {
        const base = SHAPE_META[key] || { spin: 0, breath: 0.002, bright: 1 };
        this.shapes.set(key, this.makeShape(data, { ...base, ...(data.bright ? { bright: data.bright } : null), ...meta }));
    }

    has(key) { return this.shapes.has(key); }

    view() {
        const h = 2 * Math.tan((FOV * Math.PI) / 360) * CAM_Z;
        return { w: h * this.camera.aspect, h, px: this.pointerSmooth.x * this.hover, py: this.pointerSmooth.y * this.hover };
    }

    /** Pre-upload every texture and compile the program, so the first change never hitches. */
    warm() {
        for (const s of this.shapes.values()) { this.renderer.initTexture(s.pos); this.renderer.initTexture(s.col); }
        this.renderer.compile(this.scene, this.camera);
    }

    resize() {
        // the canvas is sized to the large viewport, so a phone's toolbar sliding in and out
        // changes nothing here (no reallocation, no jump mid-scroll)
        const c = this.renderer.domElement;
        const w = c.clientWidth || window.innerWidth, h = c.clientHeight || window.innerHeight;
        if (w === this.width && h === this.height) return;
        this.width = w; this.height = h;
        this.renderer.setSize(w, h, false);
        this.composer.setSize(w, h, false);
        this.camera.aspect = w / h;
        this.camera.updateProjectionMatrix();
        // grain follows the narrow side: on a tall phone the shapes are sized to the width, so
        // points sized to the height would be coarse and crowd the type
        this.uniforms.uProj.value = (Math.min(h, w * 1.3) * this.dpr) / (2 * Math.tan((FOV * Math.PI) / 360));
        this.uniforms.uAspect.value.set(w / h, 1);
        this.trailMat.uniforms.uAspect.value.set(w / h, 1);
    }

    onMove(e) {
        const x = (e.clientX / (this.width || window.innerWidth)) * 2 - 1;
        const y = -(e.clientY / (this.height || window.innerHeight)) * 2 + 1;
        this.touch = e.pointerType === 'touch';
        if (this.touch && e.pressure === 0 && e.buttons === 0) return;
        this.pointer.set(x, y);
        this.lastMove = performance.now();
    }

    onDown(e) {
        this.touch = e.pointerType === 'touch';
        const x = (e.clientX / (this.width || window.innerWidth)) * 2 - 1;
        const y = -(e.clientY / (this.height || window.innerHeight)) * 2 + 1;
        this.pointer.set(x, y);
        if (this.touch) this.pointerPrev.set(x, y);
        this.lastMove = performance.now();
    }

    /** A shockwave through the whole field. */
    burst(amount = 1) { this.scatter = Math.max(this.scatter, amount); }

    apply(slot, key, where, view, off) {
        const s = this.shapes.get(key) || this.shapes.get('dust') || this.blank;
        const u = this.uniforms;
        const scale = place(u['uMat' + slot].value, where, s, view, this.time, off);
        u.uDepth.value[slot === 'A' ? 'x' : 'y'] = DEPTH[where] || 1;
        u['uPos' + slot].value = s.pos;
        u['uCol' + slot].value = s.col;
        u['uShape' + slot].value.set(scale, s.spin, s.breath, s.bright);
    }

    tick(now) {
        this.raf = requestAnimationFrame(this.tick);
        const dt = Math.min(0.05, (now - this.last) / 1000);
        this.last = now;
        this.time += dt;
        this.onFrame?.(dt, this);

        const u = this.uniforms;
        const ease = k => Math.min(1, dt * k);

        // pointer: the wake only follows real movement; the lens fades when the pointer rests or leaves
        const moving = now - this.lastMove < 1600;
        this.hover += ((moving && !this.touch ? 1 : 0) - this.hover) * ease(3);
        this.pointerSmooth.lerp(this.pointer, ease(9));

        // the camera leans toward the pointer, so the depth in the dust shows
        const c = this.camera;
        const px = this.pointerSmooth.x * 0.55 + Math.sin(this.time * 0.11) * 0.15;
        const py = this.pointerSmooth.y * 0.3 + Math.cos(this.time * 0.09) * 0.08;
        c.position.x += (px - c.position.x) * ease(2.5);
        c.position.y += (py - c.position.y) * ease(2.5);
        c.position.z = this.camZ;
        c.lookAt(0, 0, this.camZ - CAM_Z);
        c.updateMatrixWorld();

        const view = this.view();
        const T = this.target;
        this.apply('A', T.a, T.pa, view, T.oa);
        this.apply('B', T.b, T.pb, view, T.ob);
        u.uMix.value = T.mix;
        u.uTime.value = this.time;
        this.spinPhase += dt * this.spinBoost;
        u.uSpin.value = this.spinPhase;

        const tm = this.trailMat.uniforms;
        const dist = this.pointer.distanceTo(this.pointerPrev);
        tm.uPrevPointer.value.copy(this.pointerPrev);
        tm.uPointer.value.copy(this.pointer);
        tm.uForce.value = Math.min(0.55, dist * 9);
        tm.uPrev.value = this.trail[0].texture;
        this.renderer.setRenderTarget(this.trail[1]);
        this.renderer.render(this.trailScene, this.trailCam);
        this.renderer.setRenderTarget(null);
        this.trail.reverse();
        u.uTrail.value = this.trail[0].texture;
        this.pointerPrev.copy(this.pointer);
        u.uPointer.value.copy(this.pointerSmooth);
        u.uHover.value = this.hover;

        this.scatter *= Math.exp(-dt * 2.2);
        u.uScatter.value = this.scatter;
        const v = Math.max(-1, Math.min(1, this.vel));
        u.uVel.value += (v - u.uVel.value) * ease(6);
        u.uTurb.value += ((this.turb ?? 0) - u.uTurb.value) * ease(3);
        u.uBass.value += (this.bass - u.uBass.value) * ease(12);
        u.uWind.value += (this.wind - u.uWind.value) * ease(4);
        u.uWave.value += (this.wave - u.uWave.value) * ease(3);
        u.uLight.value += (this.light * this.hover - u.uLight.value) * ease(2.5);
        u.uDay.value += (this.day - u.uDay.value) * ease(1);
        const ab = 0.0004 + Math.abs(u.uVel.value) * 0.004 + this.scatter * 0.003 + this.flight * 0.012;
        this.chroma.offset.set(ab, ab * 0.6);
        this.bloom.intensity = 0.85 + u.uBass.value * 0.4;

        if (this.sim) {
            const vm = this.velMat.uniforms;
            vm.uViewProj.value.multiplyMatrices(c.projectionMatrix, c.matrixWorldInverse);
            vm.uPointer.value.copy(this.pointer);
            vm.uWell.value += (this.well - vm.uWell.value) * ease(this.well > vm.uWell.value ? 3 : 10);
            vm.uScroll.value = u.uVel.value;
            if (this.blast) { vm.uBlast.value = this.blast; this.blast = 0; }
            if (this.spark) { vm.uSpark.value = this.spark; this.spark = 0; }
            this.stepSim(dt);
        }

        // travelling: the far dust slides past by however far the camera went
        const cam = T.cam;
        if (cam) {
            if (this.camPrev && !T.jump) {
                const dx = cam[0] - this.camPrev[0], dy = cam[1] - this.camPrev[1], dz = cam[2] - this.camPrev[2];
                if (Math.abs(dz) < 20) this.space.set(this.space.x + dx, this.space.y + dy, this.space.z + dz);
            }
            this.camPrev = cam.slice();
        }
        this.space.z -= this.warp * dt * 38;
        this.space.z -= dt * 0.25; // never quite still

        this.composer.render(dt);
    }

    destroy() {
        cancelAnimationFrame(this.raf);
        window.removeEventListener('resize', this.resize);
        window.removeEventListener('pointermove', this.onMove);
        window.removeEventListener('pointerdown', this.onDown);
        for (const s of this.shapes.values()) { s.pos.dispose(); s.col.dispose(); }
        this.trail.forEach(t => t.dispose());
        if (this.sim) {
            [...this.posRT, ...this.velRT].forEach(t => t.dispose());
            this.randTex.dispose(); this.velMat.dispose(); this.posMat.dispose();
        }
        this.spacePts.geometry.dispose();
        this.spacePts.material.dispose();
        this.points.geometry.dispose();
        this.material.dispose();
        this.composer.dispose();
        this.renderer.dispose();
    }
}
