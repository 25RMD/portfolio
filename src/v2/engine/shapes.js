// Every shape the matter can take: N particles, each with a position (xyz + size) and a colour.
// Positions are in the shape's own units; the engine places and scales them for the viewport.

function rng(seed = 1) {
    let a = seed >>> 0;
    return () => {
        a = (a + 0x6d2b79f5) >>> 0;
        let t = a;
        t = Math.imul(t ^ (t >>> 15), t | 1);
        t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
        return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
}

function gauss(r) {
    let u = 0, v = 0;
    while (u === 0) u = r();
    while (v === 0) v = r();
    return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v);
}

function alloc(N) {
    return { pos: new Float32Array(N * 4), col: new Uint8Array(N * 4) };
}

const lum = (r, g, b) => (0.2126 * r + 0.7152 * g + 0.0722 * b) / 255;

/**
 * A picture rebuilt from dots. With `key`, near-white pixels are dropped (the portrait's studio
 * background) and the dots crowd onto what is left.
 */
export function imageShape(img, N, opts = {}) {
    const { key = false, relief = 0.05, desat = 0, lift = 0, gain = 1, edge = 0, seed = 7, threshold = 0.9 } = opts;
    const r = rng(seed);
    const A = img.width / img.height;
    const cols = Math.round(Math.sqrt(N * A * (key ? 2.6 : 1.02)));
    const rows = Math.max(1, Math.round(cols / A));
    const cv = document.createElement('canvas');
    cv.width = cols; cv.height = rows;
    const ctx = cv.getContext('2d', { willReadFrequently: true });
    ctx.drawImage(img, 0, 0, cols, rows);
    const px = ctx.getImageData(0, 0, cols, rows).data;
    const L = new Float32Array(cols * rows);
    let mean = 0;
    for (let i = 0; i < cols * rows; i++) { L[i] = lum(px[i * 4], px[i * 4 + 1], px[i * 4 + 2]); mean += L[i]; }
    mean /= cols * rows;

    let cand = [];
    let x0 = 0, x1 = cols, y0 = 0, y1 = rows;
    if (key) {
        x0 = cols; x1 = 0; y0 = rows; y1 = 0;
        for (let y = 0; y < rows; y++) for (let x = 0; x < cols; x++) {
            if (L[y * cols + x] < threshold) {
                cand.push(y * cols + x);
                if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y;
            }
        }
        x1 += 1; y1 += 1;
    } else {
        cand = new Array(cols * rows);
        for (let i = 0; i < cand.length; i++) cand[i] = i;
    }
    const bw = x1 - x0, bh = y1 - y0;
    const aspect = bw / bh;
    const { pos, col } = alloc(N);
    const spacing = (1 / bw) * Math.sqrt(cand.length / N);
    const size = spacing * (key ? 2.1 : 1.9);
    const C = cand.length;
    for (let i = 0; i < N; i++) {
        const ci = cand[Math.min(C - 1, Math.floor(((i + r() * 0.999) * C) / N))];
        const x = ci % cols, y = (ci / cols) | 0;
        const jx = key ? r() : 0.5 + (r() - 0.5) * 0.25;
        const jy = key ? r() : 0.5 + (r() - 0.5) * 0.25;
        const l = L[ci];
        pos[i * 4] = (x - x0 + jx) / bw - 0.5;
        pos[i * 4 + 1] = (0.5 - (y - y0 + jy) / bh) / aspect;
        pos[i * 4 + 2] = (l - 0.5) * relief + (r() - 0.5) * 0.004;
        pos[i * 4 + 3] = size * (0.8 + r() * 0.4);

        let R = px[ci * 4] / 255, G = px[ci * 4 + 1] / 255, B = px[ci * 4 + 2] / 255;
        if (desat) { R += (l - R) * desat; G += (l - G) * desat; B += (l - B) * desat; }
        if (edge) {
            const xr = Math.min(cols - 1, x + 1), yd = Math.min(rows - 1, y + 1);
            const g = Math.min(1, (Math.abs(L[y * cols + xr] - l) + Math.abs(L[yd * cols + x] - l)) * 2.4);
            R += g * edge; G += g * edge; B += g * edge;
        }
        const f = v => Math.max(0, Math.min(255, Math.round((lift + (1 - lift) * v) * gain * 255)));
        col[i * 4] = f(R); col[i * 4 + 1] = f(G); col[i * 4 + 2] = f(B); col[i * 4 + 3] = 255;
    }
    // pale pages glow too hard under bloom: hold them back a little
    const bright = key ? 1 : Math.max(0.74, Math.min(1.04, 1.04 - (mean - 0.42) * 0.75));
    return { pos, col, aspect, bright };
}

/** A breathing sphere of dust with a few bright grains. */
export function orbShape(N, seed = 3) {
    const r = rng(seed);
    const { pos, col } = alloc(N);
    const ga = Math.PI * (3 - Math.sqrt(5));
    for (let i = 0; i < N; i++) {
        const y = 1 - ((i + 0.5) / N) * 2;
        const rad = Math.sqrt(1 - y * y);
        const th = ga * i;
        const shell = 1 + (r() < 0.12 ? r() * 0.25 : gauss(r) * 0.012);
        pos[i * 4] = Math.cos(th) * rad * shell;
        pos[i * 4 + 1] = y * shell;
        pos[i * 4 + 2] = Math.sin(th) * rad * shell;
        pos[i * 4 + 3] = 0.011 + r() * 0.008;
        // faint latitude bands make the turn readable
        const band = 0.5 + 0.5 * Math.sin(y * 22 + Math.sin(th * 0.0005) * 2);
        const v = 0.28 + 0.4 * band * band + (r() < 0.02 ? 0.6 : 0);
        const c = Math.round(Math.min(1, v) * 255);
        col[i * 4] = c; col[i * 4 + 1] = c; col[i * 4 + 2] = Math.min(255, c + 6); col[i * 4 + 3] = 255;
    }
    return { pos, col, aspect: 1 };
}

/** Rings at different tilts round a small bright core: a gyroscope of skills. */
export function orbitShape(N, seed = 11) {
    const r = rng(seed);
    const { pos, col } = alloc(N);
    const rings = [
        { R: 0.62, tx: 1.25, tz: 0.2, w: 0.012 },
        { R: 0.86, tx: -0.55, tz: 0.6, w: 0.01 },
        { R: 1.08, tx: 0.2, tz: -0.9, w: 0.016 },
        { R: 1.3, tx: 1.45, tz: 1.1, w: 0.008 },
        { R: 1.55, tx: -1.1, tz: -0.3, w: 0.02 },
        { R: 1.78, tx: 0.5, tz: 1.6, w: 0.006 },
    ];
    for (let i = 0; i < N; i++) {
        const pick = r();
        let x, y, z, v;
        if (pick < 0.16) {
            const u = r() * 2 - 1, th = r() * Math.PI * 2, rr = 0.18 * Math.cbrt(r());
            const s = Math.sqrt(1 - u * u);
            x = Math.cos(th) * s * rr; y = u * rr; z = Math.sin(th) * s * rr;
            v = 0.75 + r() * 0.25;
        } else {
            const ring = rings[Math.floor(r() * rings.length)];
            const th = r() * Math.PI * 2;
            const rr = ring.R + gauss(r) * ring.w;
            let px = Math.cos(th) * rr, py = gauss(r) * ring.w * 0.6, pz = Math.sin(th) * rr;
            // tilt round x then z
            const cx = Math.cos(ring.tx), sx = Math.sin(ring.tx);
            [py, pz] = [py * cx - pz * sx, py * sx + pz * cx];
            const cz = Math.cos(ring.tz), sz = Math.sin(ring.tz);
            [px, py] = [px * cz - py * sz, px * sz + py * cz];
            x = px; y = py; z = pz;
            // a bright bead runs round each ring
            const bead = Math.pow(0.5 + 0.5 * Math.cos(th * 3), 24);
            v = 0.32 + 0.35 * r() * r() + bead * 0.6;
        }
        pos[i * 4] = x; pos[i * 4 + 1] = y; pos[i * 4 + 2] = z;
        pos[i * 4 + 3] = 0.01 + r() * 0.007;
        const c = Math.round(Math.min(1, v) * 255);
        col[i * 4] = c; col[i * 4 + 1] = c; col[i * 4 + 2] = c; col[i * 4 + 3] = 255;
    }
    return { pos, col, aspect: 1 };
}

/** A two-armed spiral disc, hot at the centre, that the engine spins faster near the middle. */
export function vortexShape(N, seed = 5) {
    const r = rng(seed);
    const { pos, col } = alloc(N);
    for (let i = 0; i < N; i++) {
        // a dark core, a thin hot ring at its lip, then a two-armed disc falling into it
        const onRing = r() < 0.14;
        const rr = onRing ? 0.42 + Math.abs(gauss(r)) * 0.035 : 0.46 + Math.pow(r(), 1.35) * 2.1;
        const arm = r() < 0.5 ? 0 : Math.PI;
        const spread = 0.3 + rr * 0.1;
        const th = onRing ? r() * Math.PI * 2 : arm + Math.log(rr) * 2.6 + gauss(r) * spread * (r() < 0.35 ? 2.6 : 1);
        const thick = onRing ? gauss(r) * 0.01 : (0.012 + 0.03 / (rr + 0.2)) * gauss(r);
        pos[i * 4] = Math.cos(th) * rr;
        pos[i * 4 + 1] = thick;
        pos[i * 4 + 2] = Math.sin(th) * rr;
        pos[i * 4 + 3] = onRing ? 0.012 + r() * 0.006 : 0.009 + r() * 0.009;
        const heat = Math.exp(-(rr - 0.46) * 1.6);
        const v = onRing ? 0.7 + r() * 0.3 : 0.1 + heat * 0.42 + (r() < 0.012 ? 0.45 : 0);
        const c = Math.round(Math.min(1, v) * 255);
        col[i * 4] = c; col[i * 4 + 1] = c; col[i * 4 + 2] = c; col[i * 4 + 3] = 255;
    }
    return { pos, col, aspect: 1 };
}

/**
 * The way in: a bright ring, a faint halo, and a tunnel of rings that narrows and dims as it falls
 * away behind it, to a small light at the far end. Built in the xz plane, the tunnel along -y; the
 * engine stands it up to face the camera.
 */
export function portalShape(N, seed = 17) {
    const r = rng(seed);
    const { pos, col } = alloc(N);
    const DEPTH = 6;
    const BANDS = 22;
    for (let i = 0; i < N; i++) {
        const pick = r();
        let rr, th, d = 0, v, size;
        if (pick < 0.34) {
            // the lip
            rr = 1 + gauss(r) * 0.018;
            th = r() * Math.PI * 2;
            d = gauss(r) * 0.02;
            v = 0.72 + r() * 0.28;
            size = 0.012 + r() * 0.007;
        } else if (pick < 0.47) {
            // the glow round it
            rr = 1 + gauss(r) * 0.16;
            th = r() * Math.PI * 2;
            d = gauss(r) * 0.08;
            v = 0.12 + r() * 0.2;
            size = 0.008 + r() * 0.008;
        } else if (pick < 0.975) {
            // the tunnel: rings that tighten and twist as they recede
            const band = Math.floor(Math.pow(r(), 0.8) * BANDS);
            d = ((band + 0.5 + gauss(r) * 0.08) / BANDS) * DEPTH;
            rr = Math.exp(-d * 0.3) * (0.96 + gauss(r) * 0.012);
            th = r() * Math.PI * 2 + d * 0.5;
            v = 0.08 + 0.55 * Math.exp(-d * 0.38) + (r() < 0.015 ? 0.4 : 0);
            size = 0.008 + r() * 0.007;
        } else {
            // the light at the end
            rr = Math.abs(gauss(r)) * 0.07;
            th = r() * Math.PI * 2;
            d = DEPTH + 0.2 + gauss(r) * 0.1;
            v = 0.3 + r() * 0.35;
            size = 0.007 + r() * 0.006;
        }
        pos[i * 4] = Math.cos(th) * rr;
        pos[i * 4 + 1] = -d;
        pos[i * 4 + 2] = Math.sin(th) * rr;
        pos[i * 4 + 3] = size;
        const c = Math.round(Math.min(1, v) * 255);
        col[i * 4] = c; col[i * 4 + 1] = c; col[i * 4 + 2] = c; col[i * 4 + 3] = 255;
    }
    return { pos, col, aspect: 1 };
}

/**
 * Words made of dust. `lines` is [{ text, font }] with canvas font strings; lines are centred and
 * stacked. Dots crowd onto the letters, a few stray round them.
 */
export function textShape(lines, N, { seed = 31, gap = 0.92, depth = 0.05 } = {}) {
    const r = rng(seed);
    const W = 1600;
    const cv = document.createElement('canvas');
    const ctx = cv.getContext('2d', { willReadFrequently: true });
    // measure every line at a test size, then fit the widest to the canvas
    ctx.font = lines[0].font.replace('{s}', '100px');
    const ms = lines.map(l => { ctx.font = l.font.replace('{s}', '100px'); return ctx.measureText(l.text).width; });
    const size = Math.floor(100 * (W * 0.94) / Math.max(...ms));
    const H = Math.ceil(size * (lines.length * gap + 0.4));
    cv.width = W; cv.height = H;
    ctx.fillStyle = '#fff';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'alphabetic';
    lines.forEach((l, i) => {
        ctx.font = l.font.replace('{s}', size + 'px');
        ctx.fillText(l.text, W / 2, size * (0.82 + i * gap));
    });
    // sample on a coarser grid so the candidates stay a manageable number
    const step = Math.max(1, Math.round(Math.sqrt((W * H) / (N * 3))));
    const data = ctx.getImageData(0, 0, W, H).data;
    const cand = [];
    let x0 = W, x1 = 0, y0 = H, y1 = 0;
    for (let y = 0; y < H; y += step) for (let x = 0; x < W; x += step) {
        if (data[(y * W + x) * 4 + 3] > 120) {
            cand.push(x, y);
            if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y;
        }
    }
    const bw = x1 - x0 + step, bh = y1 - y0 + step;
    const aspect = bw / bh;
    const C = cand.length / 2;
    const { pos, col } = alloc(N);
    const sz = (step / bw) * Math.sqrt(C / N) * 2.3;
    for (let i = 0; i < N; i++) {
        let x, y, v;
        if (r() < 0.06) {
            // strays: a faint haze round the letters
            x = (r() - 0.5) * 1.15;
            y = (r() - 0.5) * 1.3 / aspect;
            v = 0.06 + r() * 0.14;
        } else {
            const ci = Math.min(C - 1, Math.floor(((i + r() * 0.999) * C) / N));
            x = (cand[ci * 2] - x0 + r() * step) / bw - 0.5;
            y = (0.5 - (cand[ci * 2 + 1] - y0 + r() * step) / bh) / aspect;
            v = 0.62 + r() * 0.38;
        }
        pos[i * 4] = x;
        pos[i * 4 + 1] = y;
        pos[i * 4 + 2] = (r() - 0.5) * depth;
        pos[i * 4 + 3] = sz * (0.75 + r() * 0.5);
        const c = Math.round(v * 255);
        col[i * 4] = c; col[i * 4 + 1] = c; col[i * 4 + 2] = c; col[i * 4 + 3] = 255;
    }
    return { pos, col, aspect };
}

/** A night sky: faint stars everywhere, a few bright ones, and dotted lines joining them up. */
export function starsShape(N, seed = 41) {
    const r = rng(seed);
    const { pos, col } = alloc(N);
    const B = 26;
    const bright = Array.from({ length: B }, () => [r() * 1.8 - 0.9, r() * 1.7 - 0.85]);
    // join each bright star to its nearest neighbour, and some to their second nearest
    const edges = [];
    bright.forEach((p, i) => {
        const d = bright.map((q, j) => [j, Math.hypot(p[0] - q[0], p[1] - q[1])]).filter(e => e[0] !== i).sort((a, b) => a[1] - b[1]);
        edges.push([i, d[0][0]]);
        if (r() < 0.45) edges.push([i, d[1][0]]);
    });
    for (let i = 0; i < N; i++) {
        const pick = r();
        let x, y, z, v, size;
        if (pick < 0.78) {
            x = r() * 2 - 1; y = r() * 2 - 1; z = r() * 2 - 1;
            v = 0.04 + Math.pow(r(), 7) * 0.7;
            size = 0.003 + r() * 0.004;
        } else if (pick < 0.805) {
            const b = bright[Math.floor(r() * B)];
            const rr = Math.abs(gauss(r)) * 0.0035;
            const th = r() * Math.PI * 2;
            x = b[0] + Math.cos(th) * rr; y = b[1] + Math.sin(th) * rr; z = 0;
            v = 0.75 + r() * 0.25;
            size = 0.005 + r() * 0.004;
        } else {
            const [i0, i1] = edges[Math.floor(r() * edges.length)];
            const a = bright[i0], b = bright[i1];
            const t = Math.floor(r() * 40) / 40;
            x = a[0] + (b[0] - a[0]) * t; y = a[1] + (b[1] - a[1]) * t; z = 0;
            v = 0.16 + r() * 0.1;
            size = 0.0025 + r() * 0.002;
        }
        pos[i * 4] = x; pos[i * 4 + 1] = y; pos[i * 4 + 2] = z; pos[i * 4 + 3] = size;
        const c = Math.round(Math.min(1, v) * 255);
        col[i * 4] = c; col[i * 4 + 1] = c; col[i * 4 + 2] = Math.min(255, c + 8); col[i * 4 + 3] = 255;
    }
    return { pos, col, aspect: 1 };
}

/** Loose dust filling a box: the in-between state and the reading backdrop. */
export function dustShape(N, seed = 9) {
    const r = rng(seed);
    const { pos, col } = alloc(N);
    for (let i = 0; i < N; i++) {
        pos[i * 4] = r() * 2 - 1;
        pos[i * 4 + 1] = r() * 2 - 1;
        pos[i * 4 + 2] = r() * 2 - 1;
        pos[i * 4 + 3] = 0.006 + r() * r() * 0.012;
        const v = 0.1 + Math.pow(r(), 4) * 0.55;
        const c = Math.round(v * 255);
        col[i * 4] = c; col[i * 4 + 1] = c; col[i * 4 + 2] = c; col[i * 4 + 3] = 255;
    }
    return { pos, col, aspect: 1 };
}

export function loadImage(src) {
    return new Promise((res, rej) => {
        const img = new Image();
        img.decoding = 'async';
        img.onload = () => res(img);
        img.onerror = rej;
        img.src = src;
    });
}
