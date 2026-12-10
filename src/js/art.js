const PX_PER_UNIT = 1.5;  // texture pixels per world unit
const MAX_W = 320;        // largest artwork, in world units
const MAX_H = 220;
const PAPER = 250;
const INK = [30, 30, 30];

// Probability of using a classic pattern ("cheat") with random variation.
const CHEAT_CHANCE = 0.25;

// Yield every N rows to reduce generator and timing overhead.
const YIELD_EVERY_ROWS = 8;

// ---------- helpers ----------

const rand = (a, b) => a + Math.random() * (b - a);
const randInt = (a, b) => Math.floor(rand(a, b + 1));
const pick = (list) => list[Math.floor(Math.random() * list.length)];

// Box-Muller transform: normally distributed random number.
function gaussian() {
    const u = 1 - Math.random();
    const v = Math.random();
    return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v);
}

// Number to source text. Negative numbers get parentheses.
function num(v) {
    return v < 0 ? `(${v.toFixed(2)})` : v.toFixed(2);
}

// ---------- random expression ----------

// All expressions are designed to produce values in [-1, 1].
const OPS = [
    'sin',
    'cos',
    'atan2',
    'pow',
    'add',
    'sub',
    'mul',
    'abs',
    'min',
    'max',
    'tanh',
    'sin-product',
];

// Saturation function:
// Maps any real number into (-1, 1).
function randomLeaf() {
    switch (pick(['x', 'y', 'r', 'const'])) {
        case 'x':
            return 'x';

        case 'y':
            return 'y';

        case 'r':
            return 'hypot(x, y) / 1.41421356';

        default:
            return num(rand(-1, 1));
    }
}

// Returns source text of a random expression of x and y.
// "depth" is the maximum nesting level.
// When "canStop" is false, the result is never a bare leaf.
function randomExpr(depth, canStop = true) {
    if (depth === 0 || (canStop && Math.random() < 0.2)) {
        return randomLeaf();
    }

    const sub = () => randomExpr(depth - 1);

    const scale = () =>
        Math.random() < 0.5
            ? `${num(rand(0.5, 3))} * `
            : '';

    switch (pick(OPS)) {
        case 'sin':
            return `sin(${scale()}${sub()})`;

        case 'cos':
            return `cos(${scale()}${sub()})`;

        case 'atan2':
            return `(atan2(${sub()}, ${sub()}) / PI)`;

        case 'pow':
            return `pow(abs(${sub()}), ${num(rand(0.3, 2.5))})`;

        case 'add':
            return `sat(${sub()} + ${sub()})`;

        case 'sub':
            return `sat(${sub()} - ${sub()})`;

        case 'mul':
            return `(${sub()} * ${sub()})`;

        case 'abs':
            return `abs(${sub()})`;

        case 'min':
            return `min(${sub()}, ${sub()})`;

        case 'max':
            return `max(${sub()}, ${sub()})`;

        case 'tanh':
            return `tanh(${scale()}${sub()})`;

        case 'sin-product':
            return `(sin(${sub()}) * sin(${sub()}))`;

        default:
            return randomLeaf();
    }
}

// Compile source text into an executable function.
function compile(fxCode, fyCode) {
    return new Function(
        'x', 'y',
        `
        const {
            sin, cos, atan2, pow, abs,
            hypot, min, max, tanh, PI
        } = Math;

        const sat = (v) => v / (1 + Math.abs(v));

        return [${fxCode}, ${fyCode}];
        `
    );
}

// Classic Julia-like variation with controlled randomness.
function makeJuliaCheat() {
    const amount = num(rand(0.7, 1.35));
    const sx = num(rand(0.7, 1.5));
    const sy = num(rand(0.7, 1.5));
    const ox = num(rand(-0.35, 0.35));
    const oy = num(rand(-0.35, 0.35));
    const phase = num(rand(0, Math.PI * 2));
    const branch = pick([0, 1]);

    const ux = `(${sx} * x + ${ox})`;
    const uy = `(${sy} * y + ${oy})`;
    const rExpr = `(${amount} * sqrt(hypot(${ux}, ${uy})))`;
    const thetaExpr = `(0.5 * atan2(${ux}, ${uy}) + ${phase} + ${branch} * PI)`;

    const fxCode = `sat(${rExpr} * cos(${thetaExpr}))`;
    const fyCode = `sat(${rExpr} * sin(${thetaExpr}))`;

    return {
        source: `[cheat: julia]\nx' = ${fxCode}\ny' = ${fyCode}`,
        fn: compile(fxCode, fyCode),
    };
}

// ---------- quality check ----------

const PROBE_N = 32;
const OCC_N = 20;
const MIN_OCCUPANCY = 0.20;

// Input and output range.
const RANGE = 1;

// Try the function on a coarse grid.
// Returns fixed bounds if the picture has sufficient distribution.
function probe(fn) {
    const occupied = new Set();
    const total = PROBE_N * PROBE_N;
    let valid = 0;

    for (let i = 0; i < PROBE_N; i++) {
        for (let j = 0; j < PROBE_N; j++) {
            const x = -RANGE + (2 * RANGE * i) / (PROBE_N - 1);
            const y = -RANGE + (2 * RANGE * j) / (PROBE_N - 1);

            const [vx, vy] = fn(x, y);

            if (!Number.isFinite(vx) || !Number.isFinite(vy)) {
                continue;
            }

            valid++;

            // Map output coordinates into occupancy grid.
            const cx = Math.min(
                OCC_N - 1,
                Math.max(0, Math.floor(((vx + RANGE) / (2 * RANGE)) * OCC_N))
            );

            const cy = Math.min(
                OCC_N - 1,
                Math.max(0, Math.floor(((vy + RANGE) / (2 * RANGE)) * OCC_N))
            );

            occupied.add(cy * OCC_N + cx);
        }
    }

    // Reject functions that produce too many invalid values.
    if (valid < total * 0.99) return null;

    // Reject functions with insufficient spatial distribution.
    if (occupied.size < OCC_N * OCC_N * MIN_OCCUPANCY) {
        return null;
    }

    return {
        minX: -RANGE,
        maxX: RANGE,
        minY: -RANGE,
        maxY: RANGE,
    };
}

// ---------- point cloud ----------

function cloudParams(w, h) {
    for (let attempt = 0; attempt < 150; attempt++) {
        let source;
        let fn;

        if (Math.random() < CHEAT_CHANCE) {
            const cheat = makeJuliaCheat();
            source = cheat.source;
            fn = cheat.fn;
        } else {
            const depth = randInt(2, 3);
            const fxCode = randomExpr(depth, false);
            const fyCode = randomExpr(depth, false);
            source = `x' = ${fxCode}\ny' = ${fyCode}`;
            fn = compile(fxCode, fyCode);
        }

        const bounds = probe(fn);
        if (bounds === null) continue;

        return {
            source,
            fn,
            range: RANGE,
            bounds,
            rows: randInt(160, 240),
            jitter: rand(0.0005, 0.003),
            alpha: rand(70, 105),
            weight: rand(1.2, 1.6),
        };
    }

    // Fallback: a simple, bounded function.
    const fxCode = 'sat(sin(2.00 * y) + x)';
    const fyCode = 'sat(cos(2.00 * x) + y)';

    return {
        source: `x' = ${fxCode}\ny' = ${fyCode}`,
        fn: compile(fxCode, fyCode),
        range: RANGE,
        bounds: {
            minX: -RANGE,
            maxX: RANGE,
            minY: -RANGE,
            maxY: RANGE,
        },
        rows: 200,
        jitter: 0.002,
        alpha: 85,
        weight: 1.3,
    };
}

// A generator function: it yields after every few rows
// so that the work can be spread over multiple frames.
function* drawCloud(pg, p) {
    const {
        w, h, ink, fn, range, bounds,
        rows, jitter, alpha, weight
    } = p;

    const aspect = w / h;
    const cols = Math.round(rows * aspect);

    // Fit the output bounds to the canvas.
    // Uniform scale preserves the shape of the artwork.
    const spanX = bounds.maxX - bounds.minX;
    const spanY = bounds.maxY - bounds.minY;

    const scale = 0.84 * Math.min(w / spanX, h / spanY);

    const centerX = (bounds.minX + bounds.maxX) / 2;
    const centerY = (bounds.minY + bounds.maxY) / 2;

    const mapX = (v) => w / 2 + (v - centerX) * scale;
    const mapY = (v) => h / 2 + (v - centerY) * scale;

    const jit = Math.max(spanX, spanY) * jitter;

    pg.stroke(ink[0], ink[1], ink[2], alpha);
    pg.strokeWeight(weight);

    for (let j = 0; j < rows; j++) {
        const y = -range + (2 * range * j) / (rows - 1);

        for (let i = 0; i < cols; i++) {
            const x = -range + (2 * range * i) / (cols - 1);

            const [vx, vy] = fn(x, y);

            if (!Number.isFinite(vx) || !Number.isFinite(vy)) {
                continue;
            }

            pg.point(
                mapX(vx + jit * gaussian()),
                mapY(vy + jit * gaussian())
            );
        }

        if ((j + 1) % YIELD_EVERY_ROWS === 0) {
            yield;
        }
    }
}

// ---------- artwork ----------

const queue = [];  // artworks that are still being painted

export class Artwork {
    constructor() {
        // Size and aspect ratio (log scale).
        // Tall and wide artworks are equally likely.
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

        this.params = {
            w: pw,
            h: ph,
            ink: INK,
            ...cloudParams(pw, ph),
        };

        this.source = this.params.source;

        this.pg = createGraphics(pw, ph);
        this.pg.pixelDensity(1);
        this.pg.background(PAPER);

        this.image = null;
        this.generator = drawCloud(this.pg, this.params);

        queue.push(this);
    }

    // While painting: the graphics.
    // After completion: a plain image.
    get texture() {
        return this.image ?? this.pg;
    }

    finish() {
        this.image = this.pg.get();
        this.pg.remove();
        this.pg = null;
    }
}

// Paint for at most budgetMs milliseconds per frame.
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
