import { useEffect, useMemo, useRef } from 'react';
import { useFrame, createPortal } from '@react-three/fiber';
import { useGLTF } from '@react-three/drei';
import * as THREE from 'three';
import { journeyState, sample, frameAt, newFrame } from './journey';
import { useHotspot } from './hotspots';
import { play } from './sound';

/*
 * Daniel, stylised from his portrait: deep brown skin, short black hair,
 * black sunglasses, grey suit, white shirt, navy tie.
 * Base mesh: three.js example "Xbot" (Mixamo rig, idle/walk/run clips).
 * Colours are baked per vertex from bone weights; gestures are layered on
 * procedurally by aiming arm bones after the mixer has run.
 */

const MODEL = '/models/Xbot.glb';

const C = {
    skin: new THREE.Color('#5b3622'),
    hair: new THREE.Color('#141110'),
    jacket: new THREE.Color('#74787d'),
    trousers: new THREE.Color('#62666b'),
    shoes: new THREE.Color('#161616'),
    shirt: new THREE.Color('#f2f2ee'),
    tie: new THREE.Color('#23304f'),
};

function regionColor(bone) {
    if (/Hand|Neck|Head|Eye/.test(bone)) return C.skin;
    if (/Foot|Toe/.test(bone)) return C.shoes;
    if (/UpLeg|Leg/.test(bone)) return C.trousers;
    return C.jacket;
}

function bakeColours(mesh) {
    const g = mesh.geometry;
    const pos = g.attributes.position;
    const si = g.attributes.skinIndex;
    const sw = g.attributes.skinWeight;
    const names = mesh.skeleton.bones.map(b => b.name.replace('mixamorig', ''));
    // front of the torso by height band, for the shirt and tie
    const front = new Map();
    for (let i = 0; i < pos.count; i++) {
        const x = pos.getX(i), y = pos.getY(i), z = pos.getZ(i);
        if (Math.abs(x) > 0.12 || y < 1.2 || y > 1.56) continue;
        const k = Math.floor(y / 0.02);
        front.set(k, Math.max(front.get(k) ?? -1, z));
    }
    const colors = new Float32Array(pos.count * 3);
    const c = new THREE.Color();
    for (let i = 0; i < pos.count; i++) {
        c.setRGB(0, 0, 0);
        for (let k = 0; k < 4; k++) {
            const w = sw.getComponent(i, k);
            if (w <= 0) continue;
            const rc = regionColor(names[si.getComponent(i, k)] || '');
            c.r += rc.r * w; c.g += rc.g * w; c.b += rc.b * w;
        }
        const x = pos.getX(i), y = pos.getY(i), z = pos.getZ(i);
        // hair: crown and back of the head
        if (y > 1.735 || (y > 1.655 && z < -0.03 && Math.abs(x) < 0.095)) c.copy(C.hair);
        // shirt V and tie on the chest
        if (y > 1.3 && y < 1.545) {
            const f = front.get(Math.floor(y / 0.02));
            if (f !== undefined && z > f - 0.04 && z > 0) {
                const w = 0.012 + (y - 1.3) * 0.26;
                if (Math.abs(x) < 0.017 && y < 1.5) c.copy(C.tie);
                else if (Math.abs(x) < w) c.copy(C.shirt);
            }
        }
        colors.set([c.r, c.g, c.b], i * 3);
    }
    g.setAttribute('color', new THREE.BufferAttribute(colors, 3));
}

function Sunglasses() {
    const lens = useMemo(() => {
        const s = new THREE.Shape();
        const w = 0.034, h = 0.022, r = 0.01;
        s.moveTo(-w + r, -h);
        s.lineTo(w - r, -h); s.quadraticCurveTo(w, -h, w, -h + r);
        s.lineTo(w, h - r); s.quadraticCurveTo(w, h, w - r, h);
        s.lineTo(-w + r, h); s.quadraticCurveTo(-w, h, -w, h - r);
        s.lineTo(-w, -h + r); s.quadraticCurveTo(-w, -h, -w + r, -h);
        return new THREE.ExtrudeGeometry(s, { depth: 0.008, bevelEnabled: true, bevelSize: 0.004, bevelThickness: 0.004, bevelSegments: 2 });
    }, []);
    const mat = useMemo(() => new THREE.MeshStandardMaterial({ color: '#050505', roughness: 0.15, metalness: 0.6 }), []);
    return (
        <group>
            <mesh geometry={lens} material={mat} position={[0.039, 0, 0]} rotation={[0, 0.12, 0]} />
            <mesh geometry={lens} material={mat} position={[-0.039, 0, 0]} rotation={[0, -0.12, 0]} />
            <mesh material={mat} position={[0, 0.008, 0.004]}>
                <boxGeometry args={[0.02, 0.008, 0.008]} />
            </mesh>
            <mesh material={mat} position={[0.078, 0.008, -0.05]}>
                <boxGeometry args={[0.006, 0.008, 0.1]} />
            </mesh>
            <mesh material={mat} position={[-0.078, 0.008, -0.05]}>
                <boxGeometry args={[0.006, 0.008, 0.1]} />
            </mesh>
        </group>
    );
}

// ---- bone aiming helpers -------------------------------------------------
const _a = new THREE.Vector3();
const _b = new THREE.Vector3();
const _q = new THREE.Quaternion();
const _q2 = new THREE.Quaternion();
const _qp = new THREE.Quaternion();
const _target = new THREE.Vector3();

/** Rotate `bone` so the direction bone→child points along `dirWorld`, blended by w. */
function aim(bone, child, dirWorld, w) {
    if (!bone || !child || w <= 0.001) return;
    bone.getWorldPosition(_a);
    child.getWorldPosition(_b);
    _b.sub(_a).normalize();
    _q.setFromUnitVectors(_b, _target.copy(dirWorld).normalize());
    bone.getWorldQuaternion(_q2);
    const desired = _q.multiply(_q2); // world
    _q2.slerp(desired, w);
    bone.parent.getWorldQuaternion(_qp).invert();
    bone.quaternion.copy(_qp.multiply(_q2));
    bone.updateMatrixWorld(true);
}

/** Additive head turn in character space. */
const _e = new THREE.Euler();
const _qc = new THREE.Quaternion();
const _qci = new THREE.Quaternion();
function turnHead(bone, charQuat, yaw, pitch) {
    if (!bone) return;
    _e.set(pitch, yaw, 0, 'YXZ');
    _q.setFromEuler(_e);
    _qc.copy(charQuat);
    _qci.copy(charQuat).invert();
    const delta = _qc.multiply(_q).multiply(_qci); // world-space delta
    bone.getWorldQuaternion(_q2);
    _q2.premultiply(delta);
    bone.parent.getWorldQuaternion(_qp).invert();
    bone.quaternion.copy(_qp.multiply(_q2));
    bone.updateMatrixWorld(true);
}

// Gesture targets in character space (+z forward, +y up, -x is his right).
const V = (x, y, z) => new THREE.Vector3(x, y, z).normalize();
const REACTIONS = ['shrug', 'fingerGun', 'thumbsUp', 'salute', 'laugh'];
const REACT_FOR = 1.9;
function gestureDirs(name, t) {
    const s = Math.sin(t);
    switch (name) {
        case 'wave':
            return { rUp: V(-0.8, 0.5, 0.2), rFore: V(-0.25 + 0.45 * Math.sin(t * 9), 1, 0.15) };
        case 'beckon':
            return { rUp: V(-0.35, -0.3, 0.9), rFore: V(-0.1, 0.35 + 0.65 * (0.5 + 0.5 * Math.sin(t * 6)), 1 - 0.8 * (0.5 + 0.5 * Math.sin(t * 6))) };
        case 'point':
            return { rUp: V(-0.25, 0.12, 1), rFore: V(-0.15, 0.16, 1) };
        case 'stretch':
            return { rUp: V(-0.3, 1, 0.05 + 0.05 * s), rFore: V(-0.05, 1, 0), lUp: V(0.3, 1, 0.05 + 0.05 * s), lFore: V(0.05, 1, 0) };
        case 'cheer':
            return { rUp: V(-0.6, 0.85 + 0.15 * Math.sin(t * 5), 0.1), rFore: V(-0.25, 1, 0.08), lUp: V(0.6, 0.85 + 0.15 * Math.sin(t * 5 + 1), 0.1), lFore: V(0.25, 1, 0.08) };
        case 'raiseHand':
            return { rUp: V(-0.15, 1, 0.12), rFore: V(-0.02 + 0.12 * Math.sin(t * 4), 1, 0.05) };
        // click reactions
        case 'shrug':
            return { rUp: V(-0.55, -0.55, 0.35), rFore: V(-0.7, 0.35, 0.6), lUp: V(0.55, -0.55, 0.35), lFore: V(0.7, 0.35, 0.6) };
        case 'fingerGun': {
            const kick = Math.max(0, Math.sin(t * 7)) * 0.35;
            return { rUp: V(-0.2, 0.15, 1), rFore: V(-0.1, 0.18 + kick, 1) };
        }
        case 'thumbsUp':
            return { rUp: V(-0.35, -0.6, 0.6), rFore: V(-0.15, 1, 0.45) };
        case 'salute':
            return { rUp: V(-0.95, 0.25, 0.3), rFore: V(0.75, 0.55, 0.35) };
        case 'laugh':
            return { rUp: V(-0.25, -0.9, 0.35), rFore: V(0.55, 0.1, 0.8), lUp: V(0.25, -0.9, 0.35), lFore: V(-0.55, 0.1, 0.8) };
        default:
            return {};
    }
}

export default function Character() {
    const group = useRef();
    const { scene, animations } = useGLTF(MODEL);

    const rig = useMemo(() => {
        const bones = {};
        const material = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.62, metalness: 0.05 });
        scene.traverse(o => {
            if (o.isBone) bones[o.name.replace('mixamorig', '')] = o;
            if (o.isSkinnedMesh) {
                if (!o.geometry.attributes.color) bakeColours(o);
                o.material = material;
                o.frustumCulled = false;
            }
        });
        const mixer = new THREE.AnimationMixer(scene);
        const clip = n => animations.find(a => a.name === n);
        const idle = mixer.clipAction(clip('idle'));
        const walk = mixer.clipAction(clip('walk'));
        const run = mixer.clipAction(clip('run'));
        walk.timeScale = 0;
        run.timeScale = 0;
        return { bones, mixer, idle, walk, run };
    }, [scene, animations]);

    // sunglasses ride on the head bone (which lives in centimetre space)
    const glassesAnchor = useMemo(() => {
        const g = new THREE.Group();
        const { Head, LeftEye, RightEye } = rig.bones;
        if (Head && LeftEye && RightEye) {
            g.position.copy(LeftEye.position).add(RightEye.position).multiplyScalar(0.5);
            g.position.z += 1.6;
            g.position.y += 0.3;
            g.scale.setScalar(100);
            Head.add(g);
        }
        return g;
    }, [rig]);

    const state = useRef({
        lastPos: new THREE.Vector3(),
        speed: 0,
        phaseWalk: 0,
        phaseRun: 0,
        yaw: 0,
        gestureW: 0,
        t: 0,
        first: true,
        headYaw: 0,
        headPitch: 0,
        hover: false,
        react: null,
        reactAt: 0,
        lastReact: -1,
        step: 0,
    });
    const hit = useRef();
    const handlers = useMemo(() => ({
        onEnter: () => { state.current.hover = true; },
        onLeave: () => { state.current.hover = false; },
        onClick: () => {
            const st = state.current;
            let i = Math.floor(Math.random() * REACTIONS.length);
            if (i === st.lastReact) i = (i + 1) % REACTIONS.length;
            st.lastReact = i;
            st.react = REACTIONS[i];
            st.reactAt = st.t;
            play('pop');
        },
    }), []);
    useHotspot(hit, handlers);
    const frame = useMemo(() => newFrame(), []);
    const shadow = useRef();

    useEffect(() => {
        [rig.idle, rig.walk, rig.run].forEach(a => { a.reset().play(); a.setEffectiveWeight(0); });
        rig.idle.setEffectiveWeight(1);
        return () => rig.mixer.stopAllAction();
    }, [rig]);

    useFrame(({ camera }, dt) => {
        dt = Math.min(dt, 1 / 20);
        const st = state.current;
        st.t += dt;
        const s = sample(journeyState.progress);
        frameAt(s.u, frame);
        const g = group.current;
        if (!g) return;

        // position and distance-driven gait
        g.position.copy(frame.pos);
        if (st.first) { st.lastPos.copy(frame.pos); st.first = false; }
        const moved = _a.copy(frame.pos).sub(st.lastPos);
        const signed = moved.dot(frame.fwd);
        const dist = moved.length() * Math.sign(signed || 1);
        st.lastPos.copy(frame.pos);
        const inst = Math.abs(dist) / Math.max(dt, 1e-4);
        st.speed += (inst - st.speed) * (1 - Math.exp(-dt * 8));

        st.phaseWalk += dist / 1.45;
        st.phaseRun += dist / 2.7;
        const wWalk = THREE.MathUtils.smoothstep(st.speed, 0.08, 0.7);
        const wRun = THREE.MathUtils.smoothstep(st.speed, 3.2, 6);
        rig.walk.time = (((st.phaseWalk % 1) + 1) % 1) * rig.walk.getClip().duration;
        rig.run.time = (((st.phaseRun % 1) + 1) % 1) * rig.run.getClip().duration;
        rig.walk.setEffectiveWeight(wWalk * (1 - wRun));
        rig.run.setEffectiveWeight(wRun);
        rig.idle.setEffectiveWeight(1 - wWalk);
        rig.mixer.update(dt);

        // footsteps, two per stride, on whatever ground this chapter has
        const stepPhase = wRun > 0.5 ? st.phaseRun : st.phaseWalk;
        const stepIdx = Math.floor(stepPhase * 2);
        if (stepIdx !== st.step) {
            if (wWalk > 0.3) play('step', { chapter: s.chapter.id, level: wWalk });
            st.step = stepIdx;
        }

        // facing: along the path while walking, toward the camera while dwelling
        const pathYaw = Math.atan2(frame.fwd.x, frame.fwd.z);
        const toCam = Math.atan2(camera.position.x - frame.pos.x, camera.position.z - frame.pos.z);
        const facing = s.index === 0 ? 1 : s.dwell * 0.55 * (1 - wWalk);
        let dy = toCam - pathYaw;
        dy = Math.atan2(Math.sin(dy), Math.cos(dy));
        const targetYaw = pathYaw + dy * facing;
        let d = targetYaw - st.yaw;
        d = Math.atan2(Math.sin(d), Math.cos(d));
        st.yaw += d * (1 - Math.exp(-dt * 6));
        g.rotation.set(0, st.yaw, 0);
        g.updateMatrixWorld(true);

        // gestures
        const chapter = s.chapter;
        let gesture = chapter.gesture;
        let want = s.dwell * (1 - wWalk);
        if (s.index === 0) {
            // hero: wave hello, then beckon toward the scroll if nobody moves
            const idleFor = (performance.now() - (journeyState.lastScroll || 0)) / 1000;
            if (s.local > 0.15) gesture = 'beckon';
            else if (st.t < 3.4 || st.hover) { gesture = 'wave'; want = 1; }
            else if (idleFor > 4) { gesture = 'beckon'; want = (idleFor - 4) % 5.5 < 2.6 ? 1 : 0; }
            else want = 0;
        } else if (st.hover && wWalk < 0.3) {
            gesture = 'wave';
            want = 1;
        }
        if (chapter.id === 'precog') {
            // he watches the storm, and throws his arms up when it breaks
            gesture = 'cheer';
            want = journeyState.precog.break * (1 - wWalk);
        }
        let laughing = false;
        if (st.react && st.t - st.reactAt < REACT_FOR && wWalk < 0.5) {
            gesture = st.react;
            want = 1;
            laughing = st.react === 'laugh';
        } else if (st.react && st.t - st.reactAt >= REACT_FOR) st.react = null;
        if (journeyState.reducedMotion && gesture !== 'point') want *= 0.0;
        st.gestureW += (want - st.gestureW) * (1 - Math.exp(-dt * 5));
        const dirs = gestureDirs(gesture, st.t);
        const b = rig.bones;
        const toWorld = v => v.clone().applyQuaternion(g.quaternion);
        if (dirs.rUp) aim(b.RightArm, b.RightForeArm, toWorld(dirs.rUp), st.gestureW);
        if (dirs.rFore) aim(b.RightForeArm, b.RightHand, toWorld(dirs.rFore), st.gestureW);
        if (dirs.lUp) aim(b.LeftArm, b.LeftForeArm, toWorld(dirs.lUp), st.gestureW);
        if (dirs.lFore) aim(b.LeftForeArm, b.LeftHand, toWorld(dirs.lFore), st.gestureW);

        // head: follow the pointer in the hero, otherwise glance at the camera
        let yawT = 0, pitchT = 0;
        if (s.index === 0) {
            yawT = journeyState.pointer.x * 0.55;
            pitchT = -journeyState.pointer.y * 0.3;
        } else {
            const local = _b.copy(camera.position).sub(frame.pos);
            local.applyQuaternion(_q.copy(g.quaternion).invert());
            yawT = THREE.MathUtils.clamp(Math.atan2(local.x, local.z), -0.8, 0.8) * s.dwell * 0.8;
            pitchT = -0.1 * s.dwell;
            if (gesture === 'lookDown') pitchT = 0.45 * s.dwell;
            if (gesture === 'cheer') pitchT = -0.35 * Math.max(st.gestureW, chapter.id === 'precog' ? 0.6 * s.dwell : 0);
            if (gesture === 'raiseHand') pitchT = -0.15;
        }
        if (laughing) { pitchT = -0.3 + Math.sin(st.t * 16) * 0.08; g.position.y += Math.abs(Math.sin(st.t * 16)) * 0.03; }
        st.headYaw += (yawT - st.headYaw) * (1 - Math.exp(-dt * 4));
        st.headPitch += (pitchT - st.headPitch) * (1 - Math.exp(-dt * 4));
        turnHead(b.Neck, g.quaternion, st.headYaw * 0.4, st.headPitch * 0.4);
        turnHead(b.Head, g.quaternion, st.headYaw * 0.6, st.headPitch * 0.6);

        if (shadow.current) {
            shadow.current.position.set(frame.pos.x, frame.pos.y + 0.01, frame.pos.z);
        }
    });

    const shadowTex = useMemo(() => {
        const c = document.createElement('canvas');
        c.width = c.height = 64;
        const x = c.getContext('2d');
        const grd = x.createRadialGradient(32, 32, 2, 32, 32, 32);
        grd.addColorStop(0, 'rgba(0,0,0,0.55)');
        grd.addColorStop(1, 'rgba(0,0,0,0)');
        x.fillStyle = grd;
        x.fillRect(0, 0, 64, 64);
        return new THREE.CanvasTexture(c);
    }, []);

    return (
        <>
            <group ref={group}>
                <primitive object={scene} />
                {/* invisible capsule for hover and click */}
                <mesh ref={hit} position={[0, 0.95, 0]}>
                    <capsuleGeometry args={[0.32, 1.2, 4, 8]} />
                    <meshBasicMaterial visible={false} />
                </mesh>
            </group>
            {createPortal(<Sunglasses />, glassesAnchor)}
            <mesh ref={shadow} rotation={[-Math.PI / 2, 0, 0]} renderOrder={1}>
                <planeGeometry args={[1.4, 1.4]} />
                <meshBasicMaterial map={shadowTex} transparent depthWrite={false} />
            </mesh>
        </>
    );
}

useGLTF.preload(MODEL);
