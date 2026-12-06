import { useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import { useTexture } from '@react-three/drei';
import * as THREE from 'three';
import { frameBeforeStop, journeyState, sample, getStopU, frameAt, newFrame } from './journey';
import { mat, Bevel } from './kit';

/*
 * A project's real screenshot, standing as a doorway on the path.
 * Daniel walks up to it and it dissolves around him as he steps through.
 */

const vert = /* glsl */ `
varying vec2 vUv;
#include <fog_pars_vertex>
void main() {
  vUv = uv;
  vec4 mvPosition = modelViewMatrix * vec4(position, 1.0);
  gl_Position = projectionMatrix * mvPosition;
  #include <fog_vertex>
}`;

const frag = /* glsl */ `
uniform sampler2D map;
uniform float dissolve;
uniform vec3 edge;
varying vec2 vUv;
#include <fog_pars_fragment>
float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float noise(vec2 p) {
  vec2 i = floor(p), f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y);
}
void main() {
  // dissolve opens from the centre-bottom, where he walks through
  vec2 c = vUv - vec2(0.5, 0.0);
  float d = length(c * vec2(1.0, 0.9)) * 0.9 + noise(vUv * 9.0) * 0.35 + noise(vUv * 31.0) * 0.12;
  float t = dissolve * 1.5;
  if (d < t) discard;
  vec4 col = texture2D(map, vUv);
  float rim = smoothstep(t + 0.06, t, d) * step(0.001, dissolve);
  gl_FragColor = vec4(mix(col.rgb, edge * 3.0, rim), 1.0);
  #include <fog_fragment>
}`;

export default function Portal({ index, image, width = 7.2 }) {
    const tex = useTexture(image);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = 8;
    const aspect = tex.image ? tex.image.width / tex.image.height : 16 / 10;
    const h = Math.min(width / aspect, 5.2);
    const w = h * aspect;
    const f = useMemo(() => frameBeforeStop(index, 9), [index]);
    const yaw = Math.atan2(f.fwd.x, f.fwd.z);
    const group = useRef();
    const char = useMemo(() => newFrame(), []);
    const material = useMemo(() => new THREE.ShaderMaterial({
        uniforms: {
            map: { value: tex },
            dissolve: { value: 0 },
            edge: { value: new THREE.Color('#ffffff') },
            ...THREE.UniformsLib.fog,
        },
        vertexShader: vert,
        fragmentShader: frag,
        fog: true,
        side: THREE.DoubleSide,
        toneMapped: false,
    }), [tex]);

    useFrame(() => {
        const s = sample(journeyState.progress);
        // how far past the doorway is he?
        frameAt(s.u, char);
        const along = char.pos.clone().sub(f.pos).dot(f.fwd);
        // once he is well through, the empty frame would only clutter the set behind him
        if (group.current) group.current.visible = journeyState.showAll || (s.index >= index - 1 && s.index <= index && along < 4);
        const before = s.index < index || (s.index === index && s.u < getStopU(index));
        const t = THREE.MathUtils.clamp((along + 3.2) / 3.4, 0, 1);
        material.uniforms.dissolve.value = before ? t : 1;
    });

    const frameMat = mat('#1b1b1f', { roughness: 0.5, metalness: 0.4 });
    const b = 0.18;
    return (
        <group ref={group} position={f.pos} rotation={[0, yaw, 0]}>
            <mesh material={material} position={[0, h / 2 + 0.02, 0]} rotation={[0, Math.PI, 0]}>
                <planeGeometry args={[w, h]} />
            </mesh>
            {/* the doorway frame stays after the picture has gone */}
            <mesh material={frameMat} position={[0, h + b / 2, 0]}><Bevel args={[w + b * 2, b, b * 1.6]} /></mesh>
            <mesh material={frameMat} position={[w / 2 + b / 2, h / 2, 0]}><Bevel args={[b, h + b, b * 1.6]} /></mesh>
            <mesh material={frameMat} position={[-w / 2 - b / 2, h / 2, 0]}><Bevel args={[b, h + b, b * 1.6]} /></mesh>
        </group>
    );
}
