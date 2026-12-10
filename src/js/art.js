const PX_PER_UNIT = 3.0;  // texture pixels per world unit
const MAX_W = 320;        // largest artwork, in world units
const MAX_H = 220;
const PAPER = 250;
const INK = [30, 30, 30];

// Yield every N rows to balance responsiveness and generator overhead.
const YIELD_EVERY_ROWS = 4;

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
    const eps = 1.0e-3;
    const dx = Math.abs(b.x) < eps ? (b.x < 0 ? -eps : eps) : b.x;
    const dy = Math.abs(b.y) < eps ? (b.y < 0 ? -eps : eps) : b.y;
    return { x: a.x / dx, y: a.y / dy };
}

function applyModulo(v, x1, y1, x2, y2) {
    const spanX = x2 - x1;
    const spanY = y2 - y1;
    let mx = (v.x - x1) % spanX;
    let my = (v.y - y1) % spanY;
    if (mx < 0) mx += spanX;
    if (my < 0) my += spanY;
    return { x: mx + x1, y: my + y1 };
}

// ---------- random variation & expression builder ----------

const BASE_VARIATIONS = [
    'julia',
    'sinusoidal',
    'hyperbolic',
    'pdj',
    'sech',
];

function createAtomicVariation(forcedKind = null, amountScale = 1.0) {
    const kind = forcedKind ?? pick(BASE_VARIATIONS);
    const amount = rand(0.6, 1.35) * amountScale;
    const phase = rand(0, Math.PI * 2);
    const pdjParams = {
        a: rand(-1.8, 1.8),
        b: rand(-2.5, 2.5),
        c: rand(-2.5, 2.5),
        d: rand(-2.5, 2.5),
    };

    switch (kind) {
        case 'julia':
            return {
                name: 'julia',
                cost: 1.2,
                fn: (v) => julia(v, amount, phase),
            };

        case 'sinusoidal':
            return {
                name: 'sinusoidal',
                cost: 1.0,
                fn: (v) => sinusoidal(v, amount),
            };

        case 'hyperbolic':
            return {
                name: 'hyperbolic',
                cost: 1.2,
                fn: (v) => hyperbolic(v, amount),
            };

        case 'pdj':
            return {
                name: 'pdj',
                cost: 1.1,
                fn: (v) => pdj(v, amount, pdjParams),
            };

        case 'sech':
        default:
            return {
                name: 'sech',
                cost: 1.5,
                fn: (v) => sech(v, amount),
            };
    }
}

function applyBinaryOp(op, a, b) {
    switch (op) {
        case '+':
            return addV(a, b);
        case '-':
            return subV(a, b);
        case '*':
            return mulV(a, b);
        case '/':
        default:
            return divV(a, b);
    }
}

function buildVariationNode(depth) {
    if (depth <= 0) {
        return createAtomicVariation();
    }

    const mode = pick(['single', 'binary', 'binary', 'compose', 'power']);

    if (mode === 'single') {
        return createAtomicVariation();
    }

    if (mode === 'binary') {
        const left = buildVariationNode(depth - 1);
        const right = buildVariationNode(depth - 1);
        const op = pick(['+', '-', '*', '/']);
        return {
            name: `(${left.name} ${op} ${right.name})`,
            cost: left.cost + right.cost,
            fn: (v) => clampVec(applyBinaryOp(op, left.fn(v), right.fn(v))),
        };
    }

    if (mode === 'compose') {
        const outer = createAtomicVariation();
        const inner = buildVariationNode(depth - 1);
        return {
            name: `${outer.name}(${inner.name})`,
            cost: outer.cost + inner.cost,
            fn: (v) => clampVec(outer.fn(clampVec(inner.fn(v)))),
        };
    }

    const base = createAtomicVariation(null, 0.8);
    const k = randInt(2, 5);
    return {
        name: `${base.name}^${k}`,
        cost: base.cost * k,
        fn: (v) => {
            let cur = v;
            for (let i = 0; i < k; i++) {
                cur = clampVec(base.fn(cur));
            }
            return cur;
        },
    };
}

function buildPattern() {
    const depth = pick([1, 1, 2]);
    const expr = buildVariationNode(depth);
    const useModulo = Math.random() < 0.25;

    const evalStep = (input, x1, y1, x2, y2) => {
        let v = clampVec(input);
        v = clampVec(expr.fn(v));

        if (useModulo) {
            v = applyModulo(v, x1, y1, x2, y2);
        }
        return clampVec(v);
    };

    const modDesc = useModulo ? ' + mod' : '';

    return {
        evalStep,
        cost: Math.max(1, expr.cost),
        label: `${expr.name}${modDesc}`,
    };
}

// Compute step multiplier so heavier expressions and busy queues
// still finish quickly with a coarser, bolder plot.
function computeLoadScale(patternCost, n, queueLen) {
    const workFactor = (patternCost * n) / 10;
    const queueFactor = Math.max(0, queueLen - 3) * 0.22;
    const rawScale = 1 + Math.max(0, workFactor - 1) * 0.65 + queueFactor;
    return Math.min(3.5, Math.max(1.0, rawScale));
}

function makeFoldParams(pw, ph, queueLen = 0) {
    const extent = rand(2.2, 3.6);
    const x1 = -extent;
    const y1 = -extent;
    const x2 = extent;
    const y2 = extent;

    const n = pick([1, 2, 3, 4, 8, 16]);
    const pattern = buildPattern();
    const loadScale = computeLoadScale(pattern.cost, n, queueLen);

    const baseGrid = rand(180, 260);
    const baseStep = (Math.sqrt(n) * (x2 - x1)) / baseGrid;
    const step = baseStep * loadScale;
    const jitterStd = 0.003 * (extent / 3.0);

    const baseAlpha = rand(40, 75);
    const baseWeight = rand(0.95, 1.35);
    const alpha = Math.min(140, baseAlpha * Math.sqrt(loadScale));
    const weight = Math.min(2.2, baseWeight * Math.pow(loadScale, 0.35));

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
        alpha,
        weight,
        evalStep: pattern.evalStep,
        source: `n=${n} (x${loadScale.toFixed(1)}) | ${pattern.label}`,
    };
}

// ---------- generator & artwork ----------

function* drawFolds(pg, p) {
    const {
        w, h, ink, x1, y1, x2, y2,
        step, n, jitterStd, alpha, weight, evalStep
    } = p;

    const pad = Math.min(w, h) * 0.04;
    const spanX = x2 - x1;
    const spanY = y2 - y1;
    const drawW = w - pad * 2;
    const drawH = h - pad * 2;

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

                const jx = jitterStd > 0 ? jitterStd * gaussian() : 0;
                const jy = jitterStd > 0 ? jitterStd * gaussian() : 0;
                const xx = pad + ((v.x + jx - x1) / spanX) * drawW;
                const yy = pad + ((v.y + jy - y1) / spanY) * drawH;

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

        this.params = makeFoldParams(pw, ph, queue.length);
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

export function updateArt(budgetMs = 8) {
    const start = performance.now();

    while (queue.length > 0) {
        const art = queue[0];
        const res = art.generator.next();

        if (res.done) {
            art.finish();
            queue.shift();
        }

        if (performance.now() - start >= budgetMs) {
            break;
        }
    }
}
