import { useEffect, useMemo, useRef } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import * as THREE from 'three';
import { CHAPTERS, journeyState, sample, frameAt, newFrame } from './journey';

const UP = new THREE.Vector3(0, 1, 0);
const smooth = t => t * t * (3 - 2 * t);

// Precog's crane: when the storm breaks the camera rises from his feet into the gold.
const CRANE = { cam: [4.0, 6.5, -10.5], look: [-6, 3.5, -10] };

function lerpShot(a, b, t, out) {
    for (let i = 0; i < 3; i++) {
        out.cam[i] = a.cam[i] + (b.cam[i] - a.cam[i]) * t;
        out.look[i] = a.look[i] + (b.look[i] - a.look[i]) * t;
    }
    return out;
}

export default function CameraRig() {
    const { camera, size } = useThree();
    const frame = useMemo(() => newFrame(), []);
    const shot = useMemo(() => ({ cam: [0, 0, 0], look: [0, 0, 0] }), []);
    const shotA = useMemo(() => ({ cam: [0, 0, 0], look: [0, 0, 0] }), []);
    const pos = useRef(new THREE.Vector3());
    const look = useRef(new THREE.Vector3());
    const curLook = useRef(new THREE.Vector3());
    const ready = useRef(false);

    // Desktop: shift the frame so Daniel sits right of centre and the text panel has the left.
    useEffect(() => {
        const phone = size.width < 768;
        journeyState.isPhone = phone;
        const shiftX = phone ? 0 : -size.width * 0.12;
        const shiftY = phone ? size.height * 0.16 : 0;
        camera.setViewOffset(size.width, size.height, shiftX, shiftY, size.width, size.height);
        camera.fov = phone ? 52 : 40;
        camera.updateProjectionMatrix();
    }, [camera, size]);

    useFrame((_, dt) => {
        dt = Math.min(dt, 1 / 20);
        const s = sample(journeyState.progress);
        const c = s.chapter;
        frameAt(s.u, frame);

        // blend from the previous chapter's dwell shot into this chapter's walk shot, then into its dwell shot
        const prev = CHAPTERS[Math.max(0, s.index - 1)];
        const enter = s.index === 0 ? 1 : smooth(Math.min(1, s.local / Math.max(0.2, c.walkEnd * 0.5)));
        lerpShot(prev.dwell, c.walk, enter, shotA);
        lerpShot(shotA, c.dwell, s.dwell, shot);
        if (c.id === 'precog') {
            const k = smooth(Math.min(1, journeyState.precog.break * 1.1));
            if (k > 0) lerpShot(shot, CRANE, k * s.dwell, shot);
        }

        const [cs, cu, cb] = shot.cam;
        const [ls, lu, la] = shot.look;
        pos.current.copy(frame.pos)
            .addScaledVector(frame.side, cs)
            .addScaledVector(UP, cu)
            .addScaledVector(frame.fwd, -cb);
        look.current.copy(frame.pos)
            .addScaledVector(frame.side, ls)
            .addScaledVector(UP, lu)
            .addScaledVector(frame.fwd, la);

        // a little parallax from the pointer
        if (!journeyState.reducedMotion) {
            pos.current.addScaledVector(frame.side, journeyState.pointer.x * 0.25);
            pos.current.y += journeyState.pointer.y * 0.15;
        }

        if (!ready.current) {
            camera.position.copy(pos.current);
            curLook.current.copy(look.current);
            ready.current = true;
        }
        const k = journeyState.reducedMotion ? 1 : 1 - Math.exp(-dt * 3.2);
        camera.position.lerp(pos.current, k);
        curLook.current.lerp(look.current, k);
        camera.lookAt(curLook.current);
    });

    return null;
}
