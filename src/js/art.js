const PX_PER_UNIT = 1.5;  // texture pixels per world unit
const MAX_W = 320;        // largest artwork, in world units
const MAX_H = 220;
const PAPER = 250;
const INK = [30, 30, 30];

// Yield every N rows to reduce generator and timing overhead.
const YIELD_EVERY_ROWS = 6;

// ---------- helpers ----------

const rand = (a, b) => a + Math.random() * (b - a);
const randInt = (a, b) => Math.floor(rand(a, b + 1));
const pick = (list) => list[Math.floor(Math.random() * list.length)];

function gaussian() {
    const u = 1 - Math.random();
    const v = Math.random();
    return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v);
}

function cosh(x) {
    return 0.5 * (Math.exp(x) + Math.exp(-x));
}

function sinh(x) {
    return 0.5 * (Math.exp(x) - Math.exp(-x));
}

function clampVec(v, limit = 8) {
    if (!Number.isFinite(v.x) || !Number.isFinite(v.y)) {
        return { x: 0, y: 0 };
    }
    const mag = Math.hypot(v.x, v.y);
    if (mag > limit) {
        const s = limit / mag;
        return { x: v.x * s, y: v.y * s };
    }
    return v;
}

// ---------- core variations ----------

function sinusoidal(v, amount) {
    return {
        x: amount * Math.sin(v.x),
        y: amount * Math.sin(v.y),
    };
}

function hyperbolic(v, amount) {
    const r = Math.hypot(v.x, v.y) + 1.0e-10;
    const theta = Math.atan2(v.x, v.y);
    return {
        x: (amount * Math.sin(theta)) / r,
        y: amount * Math.cos(theta) * r,
    };
}

function pdj(v, amount, params) {
    const { a, b, c, d } = params;
    return {
        x: amount * (Math.sin(a * v.y) - Math.cos(b * v.x)),
        y: amount * (Math.sin(c * v.x) - Math.cos(d * v.y)),
    };
}

function julia(v, amount, phase = 0) {
    const r = amount * Math.sqrt(Math.hypot(v.x, v.y));
    const branch = Math.floor(Math.random() * 2) * Math.PI;
    const theta = 0.5 * Math.atan2(v.x, v.y) + phase + branch;
    return {
        x: r * Math.cos(theta),
        y: r * Math.sin(theta),
    };
}

function sech(v, weight) {
    const sx = Math.min(20, Math.max(-20, v.x));
    const sy = Math.min(20, Math.max(-20, v.y));
    let d = Math.cos(2.0 * sy) + cosh(2.0 * sx);
    if (!Number.isFinite(d) || Math.abs(d) < 1.0e-6) {
        d = 1.0e-6;
    }
    const factor = (weight * 2.0) / d;
    return {
        x: factor * Math.cos(sy) * cosh(sx),
        y: -factor * Math.sin(sy) * sinh(sx),
    };
}

// Vector arithmetic helpers for combining variations.
function addV(a, b) {
    return { x: a.x + b.x, y: a.y + b.y };
}

function subV(a, b) {
    return { x: a.x - b.x, y: a.y - b.y };
}

function mulV(a, b) {
    return { x: a.x * b.x, y: a.y * b.y };
}

function divV(a, b) {
    const eps = 1.0e-4;
    const dx = Math.abs(b.x) < eps ? (b.x < 0 ? -eps : eps) : b.x;
    const dy = Math.abs(b.y) < eps ? (b.y < 0 ? -eps : eps) : b.y;
    return { x: a.x / dx, y: a.y / dy };
}

function applyModulo(v, x1, y1, x2, y2) {
    const spanX = x2 - x1;
    const spanY = y2 - y1;
    let mx = ((v.x - x1) % spanX);
    let my = ((v.y - y1) % spanY);
    if (mx < 0) mx += spanX;
    if (my < 0) my += spanY;
    return { x: mx + x1, y: my + y1 };
}

// ---------- random pattern & step builder ----------

const PATTERNS = [
    'julia',
    'sinusoidal',
    'hyperbolic',
    'pdj',
    'sech',
    'hyperbolic+pdj',
    'julia-hyperbolic',
    'sech*pdj',
    'hyperbolic/sech',
    'julia(hyperbolic)',
    'hyperbolic^k',
    'julia-sech-pdj',
    'sinusoidal(julia(sech))',
];

function buildPattern() {
    const kind = pick(PATTERNS);
    const amount = rand(0.65, 1.35);
    const phase = rand(0, Math.PI * 2);
    const pdjParams = {
        a: rand(-1.8, 1.8),
        b: rand(-2.5, 2.5),
        c: rand(-2.5, 2.5),
        d: rand(-2.5, 2.5),
    };
    const powCount = randInt(2, 6);
    const useModulo = Math.random() < 0.25;

    const evalStep = (input, x1, y1, x2, y2) => {
        let v = clampVec(input);

        switch (kind) {
            case 'julia':
                v = julia(v, amount, phase);
                break;

            case 'sinusoidal':
                v = sinusoidal(v, amount);
                break;

            case 'hyperbolic':
                v = hyperbolic(v, amount);
                break;

            case 'pdj':
                v = pdj(v, amount, pdjParams);
                break;

            case 'sech':
                v = sech(v, amount);
                break;

            case 'hyperbolic+pdj':
                v = addV(hyperbolic(v, amount), pdj(v, amount, pdjParams));
                break;

            case 'julia-hyperbolic':
                v = subV(julia(v, amount, phase), hyperbolic(v, amount));
                break;

            case 'sech*pdj':
                v = mulV(sech(v, amount), pdj(v, amount, pdjParams));
                break;

            case 'hyperbolic/sech':
                v = divV(hyperbolic(v, amount), sech(v, amount));
                break;

            case 'julia(hyperbolic)':
                v = julia(hyperbolic(v, amount), amount, phase);
                break;

            case 'hyperbolic^k': {
                const subAmt = rand(0.55, 0.95);
                for (let k = 0; k < powCount; k++) {
                    v = clampVec(hyperbolic(v, subAmt));
                }
                break;
            }

            case 'julia-sech-pdj': {
                const h = hyperbolic(v, 0.5);
                const js = julia(sech(v, 1.0), 0.5, phase);
                const p = pdj(v, 1.0, pdjParams);
                const left = julia(mulV(addV(h, js), p), Math.min(2.2, amount * 1.4), phase);
                const right = pdj(v, 0.6, pdjParams);
                v = subV(left, right);
                break;
            }

            case 'sinusoidal(julia(sech))':
            default: {
                v = julia(sech(v, 1.0), 1.0, phase);
                v = sinusoidal(v, (x2 - x1) * 0.5);
                break;
            }
        }

        v = clampVec(v);
        if (useModulo) {
            v = applyModulo(v, x1, y1, x2, y2);
        }
        return clampVec(v);
    };

    const pdjDesc = `pdj(${pdjParams.a.toFixed(2)}, ${pdjParams.b.toFixed(2)}, ${pdjParams.c.toFixed(2)}, ${pdjParams.d.toFixed(2)})`;
    const modDesc = useModulo ? ' + mod' : '';

    return {
        evalStep,
        label: `${kind}${modDesc} | amt=${amount.toFixed(2)} | ${pdjDesc}`,
    };
}

function makeFoldParams(pw, ph) {
    const extent = rand(2.2, 3.6);
    const x1 = -extent;
    const y1 = -extent;
    const x2 = extent;
    const y2 = extent;

    // Choose n (iterations per point) and scale step to keep runtime balanced.
    const n = pick([1, 2, 3, 4, 8, 16]);
    const baseGrid = rand(180, 260);
    const step = (Math.sqrt(n) * (x2 - x1)) / baseGrid;
    const jitterStd = 0.003 * (extent / 3.0);

    const pattern = buildPattern();

    return {
        w: pw,
        h: ph,
        ink: INK,
        x1,
        y1,
        x2,
        y2,
        step,
        n,
        jitterStd,
        alpha: rand(35, 75),
        weight: rand(0.9, 1.35),
        evalStep: pattern.evalStep,
        source: `n=${n} | ${pattern.label}`,
    };
}

// ---------- generator & artwork ----------

function* drawFolds(pg, p) {
    const {
        w, h, ink, x1, y1, x2, y2,
        step, n, jitterStd, alpha, weight, evalStep
    } = p;

    const pad = Math.min(w, h) * 0.04;
    const mapX = (val) => pad + ((val - x1) / (x2 - x1)) * (w - pad * 2);
    const mapY = (val) => pad + ((val - y1) / (y2 - y1)) * (h - pad * 2);

    pg.stroke(ink[0], ink[1], ink[2], alpha);
    pg.strokeWeight(weight);
    pg.noFill();

    let rowCount = 0;

    for (let y = y1; y <= y2; y += step) {
        for (let x = x1; x <= x2; x += step) {
            let v = { x, y };

            for (let k = 0; k < n; k++) {
                v = evalStep(v, x1, y1, x2, y2);
                if (!Number.isFinite(v.x) || !Number.isFinite(v.y)) {
                    break;
                }

                const xx = mapX(v.x + jitterStd * gaussian());
                const yy = mapY(v.y + jitterStd * gaussian());

                if (Number.isFinite(xx) && Number.isFinite(yy)) {
                    pg.point(xx, yy);
                }
            }
        }

        rowCount++;
        if (rowCount % YIELD_EVERY_ROWS === 0) {
            yield;
        }
    }
}

const queue = [];  // artworks that are still being painted

export class Artwork {
    constructor() {
        const aspect = Math.exp(rand(Math.log(0.6), Math.log(1.8)));
        const scale = rand(0.5, 1);

        let w = MAX_W * scale;
        let h = MAX_H * scale;

        if (w / h > aspect) {
            w = h * aspect;
        } else {
            h = w / aspect;
        }

        this.w = w;
        this.h = h;

        const pw = Math.round(w * PX_PER_UNIT);
        const ph = Math.round(h * PX_PER_UNIT);

        this.params = makeFoldParams(pw, ph);
        this.source = this.params.source;

        this.pg = createGraphics(pw, ph);
        this.pg.pixelDensity(1);
        this.pg.background(PAPER);

        this.image = null;
        this.generator = drawFolds(this.pg, this.params);

        queue.push(this);
    }

    get texture() {
        return this.image ?? this.pg;
    }

    finish() {
        this.image = this.pg.get();
        this.pg.remove();
        this.pg = null;
    }
}

export function updateArt(budgetMs = 6) {
    const start = performance.now();

    while (
        queue.length > 0 &&
        performance.now() - start < budgetMs
    ) {
        const art = queue[0];

        if (art.generator.next().done) {
            art.finish();
            queue.shift();
        }
    }
}
