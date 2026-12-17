import { ART_CONFIG } from './config.js';

const {
    PX_PER_UNIT,
    MAX_WIDTH: MAX_W,
    MAX_HEIGHT: MAX_H,
    PAPER,
    INK,
    PANEL_COLOR,
    TITLE_FONT,
    CODE_FONT,
    YIELD_EVERY_ROWS,
    HQ_LONG_SIDE,
    HQ_DENSITY,
} = ART_CONFIG;

// 生成負荷を分散するため、一定行数ごとにフレームへ制御を返す

// ---------- helpers ----------

const rand = (a, b) => a + Math.random() * (b - a);
const randInt = (a, b) => Math.floor(rand(a, b + 1));
const pick = (list) => list[Math.floor(Math.random() * list.length)];

function gaussian() {
    const u = 1 - Math.random();
    const v = Math.random();
    return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v);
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
    let d = Math.cos(2.0 * sy) + Math.cosh(2.0 * sx);
    if (!Number.isFinite(d) || Math.abs(d) < 1.0e-6) {
        d = 1.0e-6;
    }
    const factor = (weight * 2.0) / d;
    return {
        x: factor * Math.cos(sy) * Math.cosh(sx),
        y: -factor * Math.sin(sy) * Math.sinh(sx),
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
                spec: { type: 'atomic', kind, amount, phase },
            };

        case 'sinusoidal':
            return {
                name: 'sinusoidal',
                cost: 1.0,
                fn: (v) => sinusoidal(v, amount),
                spec: { type: 'atomic', kind, amount },
            };

        case 'hyperbolic':
            return {
                name: 'hyperbolic',
                cost: 1.2,
                fn: (v) => hyperbolic(v, amount),
                spec: { type: 'atomic', kind, amount },
            };

        case 'pdj':
            return {
                name: 'pdj',
                cost: 1.1,
                fn: (v) => pdj(v, amount, pdjParams),
                spec: { type: 'atomic', kind, amount, params: pdjParams },
            };

        case 'sech':
        default:
            return {
                name: 'sech',
                cost: 1.5,
                fn: (v) => sech(v, amount),
                spec: { type: 'atomic', kind: 'sech', amount },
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
            spec: { type: 'binary', op, left: left.spec, right: right.spec },
        };
    }

    if (mode === 'compose') {
        const outer = createAtomicVariation();
        const inner = buildVariationNode(depth - 1);
        return {
            name: `${outer.name}(${inner.name})`,
            cost: outer.cost + inner.cost,
            fn: (v) => clampVec(outer.fn(clampVec(inner.fn(v)))),
            spec: { type: 'compose', outer: outer.spec, inner: inner.spec },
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
        spec: { type: 'power', base: base.spec, count: k },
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
        spec: expr.spec,
        useModulo,
    };
}

// Compute step multiplier so heavier expressions and busy queues
// still finish quickly with a coarser, bolder plot.
function computeLoadScale(patternCost, n, queueLen) {
    const workFactor = (patternCost * n) / 10;
    const queueFactor = Math.max(0, queueLen - 3) * 0.16;
    const rawScale = 1 + Math.max(0, workFactor - 1) * 0.45 + queueFactor;
    return Math.min(2.5, Math.max(1.0, rawScale));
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

    const baseGrid = rand(260, 360);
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
        config: {
            w: pw, h: ph, x1, y1, x2, y2, step, n, jitterStd,
            alpha, weight, ink: INK, pattern: pattern.spec,
            useModulo: pattern.useModulo,
        },
        source: `n=${n} (x${loadScale.toFixed(1)}) | ${pattern.label}`,
    };
}

// ---------- title ----------
//
// 作品タイトルの形式:
//     コンポジション No.<生成順の番号> ― <数式を翻訳した言葉>[ - リフレイン]
//
// (1) 関数 → 言葉
//     sinusoidal   → 建造物
//     hyperbolic   → 瞳
//     pdj          → 風
//     julia        → 月
//     sech         → 驚き
//
// (2) 組み合わせ方 → 言葉のつなぎ方
//     compose  A(B)  → "BごしのA"  (内側の B ごしに、外側の A を見る)
//     binary   A+B   → "AとB"
//     binary   A-B   → "BなきA"
//     binary   A*B   → "AとBの交錯"
//     binary   A/B   → "Bに溶けゆくA"
//     power    A^k   → "A - 反復"
//     atomic   A     → "A"
//
// (3) 補足ルール
//     - compose / binary の2つの言葉が同じ場合は "Aの固執"
//     - 入れ子が深い場合、内側の式は先頭の言葉だけを使う
//     - modulo を使う絵は末尾に " - リフレイン"
//

const TITLE_WORDS = {
    sinusoidal: '建造物',
    hyperbolic: '瞳',
    pdj: '風',
    julia: '月',
    sech: '驚き',
};

const TITLE_OPERATORS = {
    '+': (a, b) => `${a}と${b}`,
    '-': (a, b) => `${b}なき${a}`,
    '*': (a, b) => `${a}と${b}の交錯`,
    '/': (a, b) => `${b}に溶けゆく${a}`,
};

let artworkCount = 0;  // 生成した順の作品番号

// 式の先頭にある関数の言葉を返す
function leadWord(spec) {
    switch (spec.type) {
        case 'binary':
            return leadWord(spec.left);
        case 'compose':
            return leadWord(spec.outer);
        case 'power':
            return leadWord(spec.base);
        default:
            return TITLE_WORDS[spec.kind];
    }
}

function translateSpec(spec) {
    const join = (a, b, format) => (a === b ? `${a}の固執` : format(a, b));

    switch (spec.type) {
        case 'binary':
            return join(leadWord(spec.left), leadWord(spec.right), TITLE_OPERATORS[spec.op]);
        case 'compose':
            return join(leadWord(spec.outer), leadWord(spec.inner), (a, b) => `${b}ごしの${a}`);
        case 'power':
            return `${leadWord(spec.base)} - 反復`;
        default:
            return TITLE_WORDS[spec.kind];
    }
}

function makeTitle(number, config) {
    const suffix = config.useModulo ? ' - リフレイン' : '';
    return `コンポジション No.${number} ― ${translateSpec(config.pattern)}${suffix}`;
}

// ---------- pseudocode for explanation panel ----------

const PSEUDO_FUNCS = {
    sinusoidal: [
        'sinusoidal(v):',
        '  (a*sin(x), a*sin(y))',
    ],
    hyperbolic: [
        'hyperbolic(v):',
        '  r = hypot(x, y)',
        '  t = atan2(x, y)',
        '  (a*sin(t)/r, a*cos(t)*r)',
    ],
    pdj: [
        'pdj(v):',
        '  (a*(sin(p1*y) - cos(p2*x)),',
        '   a*(sin(p3*x) - cos(p4*y)))',
    ],
    julia: [
        'julia(v):',
        '  r = a*sqrt(hypot(x, y))',
        '  t = atan2(x, y)/2 + phase',
        '      + pi*rand(0, 1)',
        '  (r*cos(t), r*sin(t))',
    ],
    sech: [
        'sech(v):',
        '  d = cos(2*y) + cosh(2*x)',
        '  f = 2*a / d',
        '  (f*cos(y)*cosh(x),',
        '   -f*sin(y)*sinh(x))',
    ],
};

function collectUsedKinds(spec, used = new Set()) {
    switch (spec.type) {
        case 'binary':
            collectUsedKinds(spec.left, used);
            collectUsedKinds(spec.right, used);
            break;
        case 'compose':
            collectUsedKinds(spec.outer, used);
            collectUsedKinds(spec.inner, used);
            break;
        case 'power':
            collectUsedKinds(spec.base, used);
            break;
        default:
            used.add(spec.kind);
            break;
    }
    return used;
}

function formatExpr(spec, inMulDiv = false) {
    switch (spec.type) {
        case 'binary': {
            const needParen = inMulDiv && (spec.op === '+' || spec.op === '-');
            const isMulDiv = spec.op === '*' || spec.op === '/';
            const left = formatExpr(spec.left, isMulDiv);
            const right = formatExpr(spec.right, isMulDiv);
            const expr = `${left} ${spec.op} ${right}`;
            return needParen ? `(${expr})` : expr;
        }
        case 'compose':
            return `${formatExpr(spec.outer)}(${formatExpr(spec.inner)})`;
        case 'power':
            return `${formatExpr(spec.base)}^${spec.count}`;
        default:
            return spec.kind;
    }
}

function makePseudoCode(config) {
    const lines = [
        `for i in 1..${config.n}:`,
        `  v = ${formatExpr(config.pattern)}`,
    ];

    if (config.useModulo) {
        lines.push('  v = modulo(v)');
    }

    lines.push('  plot(v)');
    lines.push('');

    const used = collectUsedKinds(config.pattern);

    for (const kind of used) {
        if (PSEUDO_FUNCS[kind]) {
            lines.push(...PSEUDO_FUNCS[kind]);
        }
    }

    if (config.useModulo) {
        lines.push('modulo(v):');
        lines.push('  wrap v into [x1..x2, y1..y2]');
    }

    return lines;
}

// ---------- standalone HTML source ----------

function makeStandaloneHTML(config, title) {
    const serialized = JSON.stringify(config, null, 4)
        .replace(/\n/g, '\n            ');

    const html = `<!DOCTYPE html>
        <html lang="en">

        <head>
            <meta charset="UTF-8">
            <meta name="viewport" content="width=device-width, initial-scale=1.0">
            <title>Generative Art</title>
            <script src="https://cdn.jsdelivr.net/npm/p5@2.4.0/lib/p5.min.js"></script>
        </head>

        <body style="
            background-color: #3E4147;
            color: #fff;
            width: 100vw;
            height: 100vh;
            display: flex;
            flex-direction: column;
            align-items: center;
            justify-content: center;
            font-family: monospace;
            font-weight: 300;
        ">

        <script>
        (() => {
            const CONFIG = ${serialized};
            const LONG_SIDE = ${HQ_LONG_SIDE};
            const DENSITY = ${HQ_DENSITY};

            function setup() {
                const scaleUp = LONG_SIDE / Math.max(CONFIG.w, CONFIG.h);
                const cnv = createCanvas(
                    Math.round(CONFIG.w * scaleUp),
                    Math.round(CONFIG.h * scaleUp)
                );
                pixelDensity(1);
                cnv.elt.style.width =
                    'min(90vw, ' + (80 * width / height) + 'vh)';
                cnv.elt.style.height = 'auto';
                background(255);
                noLoop();
            }

            function draw() {
                const {
                    x1, y1, x2, y2,
                    n, jitterStd, ink, alpha, weight
                } = CONFIG;
                const step = CONFIG.step / DENSITY;
                const pad = Math.min(width, height) * 0.04;
                const scaleX = (width - pad * 2) / (x2 - x1);
                const scaleY = (height - pad * 2) / (y2 - y1);
                const dot = 0.886 * weight * (width / CONFIG.w) / DENSITY;
                drawingContext.fillStyle =
                    'rgba(' + ink.join(',') + ',' + (alpha / 255) + ')';
                for (let y = y1; y <= y2; y += step) {
                    for (let x = x1; x <= x2; x += step) {
                        let v = { x, y };
                        for (let k = 0; k < n; k++) {
                            v = evalPattern(v, CONFIG.pattern);
                            if (CONFIG.useModulo) {
                                v = applyModulo(v);
                            }
                            v = clampVec(v);
                            const xx =
                                pad + (v.x + randomGaussian() * jitterStd - x1) * scaleX;
                            const yy =
                                pad + (v.y + randomGaussian() * jitterStd - y1) * scaleY;
                            drawingContext.fillRect(
                                xx - dot / 2,
                                yy - dot / 2,
                                dot,
                                dot
                            );
                        }
                    }
                }
            }

            function evalPattern(v, node) {
                if (node.type === 'atomic') {
                    return atomic(v, node);
                }
                if (node.type === 'binary') {
                    return clampVec(
                        binary(
                            node.op,
                            evalPattern(v, node.left),
                            evalPattern(v, node.right)
                        )
                    );
                }
                if (node.type === 'compose') {
                    return clampVec(
                        evalPattern(
                            clampVec(evalPattern(v, node.inner)),
                            node.outer
                        )
                    );
                }
                if (node.type === 'power') {
                    let result = v;
                    for (let i = 0; i < node.count; i++) {
                        result = clampVec(
                            evalPattern(result, node.base)
                        );
                    }
                    return result;
                }
                return v;
            }

            function atomic(v, p) {
                const a = p.amount;
                if (p.kind === 'sinusoidal') {
                    return {
                        x: a * Math.sin(v.x),
                        y: a * Math.sin(v.y)
                    };
                }
                if (p.kind === 'hyperbolic') {
                    const r = Math.hypot(v.x, v.y) + 1e-10;
                    const t = Math.atan2(v.x, v.y);
                    return {
                        x: a * Math.sin(t) / r,
                        y: a * Math.cos(t) * r
                    };
                }
                if (p.kind === 'pdj') {
                    const q = p.params;
                    return {
                        x: a * (
                            Math.sin(q.a * v.y) -
                            Math.cos(q.b * v.x)
                        ),
                        y: a * (
                            Math.sin(q.c * v.x) -
                            Math.cos(q.d * v.y)
                        )
                    };
                }
                if (p.kind === 'sech') {
                    const sx = Math.max(-20, Math.min(20, v.x));
                    const sy = Math.max(-20, Math.min(20, v.y));
                    let d = Math.cos(2 * sy) + Math.cosh(2 * sx);
                    if (!Number.isFinite(d) || Math.abs(d) < 1e-6) {
                        d = 1e-6;
                    }
                    const f = a * 2 / d;
                    return {
                        x: f * Math.cos(sy) * Math.cosh(sx),
                        y: -f * Math.sin(sy) * Math.sinh(sx)
                    };
                }
                const r = a * Math.sqrt(Math.hypot(v.x, v.y));
                const theta =
                    0.5 * Math.atan2(v.x, v.y) +
                    (p.phase || 0) +
                    Math.floor(Math.random() * 2) * Math.PI;
                return {
                    x: r * Math.cos(theta),
                    y: r * Math.sin(theta)
                };
            }

            function binary(op, a, b) {
                if (op === '+') {
                    return {
                        x: a.x + b.x,
                        y: a.y + b.y
                    };
                }
                if (op === '-') {
                    return {
                        x: a.x - b.x,
                        y: a.y - b.y
                    };
                }
                if (op === '*') {
                    return {
                        x: a.x * b.x,
                        y: a.y * b.y
                    };
                }
                const eps = 1e-3;
                return {
                    x: a.x / (
                        Math.abs(b.x) < eps
                            ? (b.x < 0 ? -eps : eps)
                            : b.x
                    ),
                    y: a.y / (
                        Math.abs(b.y) < eps
                            ? (b.y < 0 ? -eps : eps)
                            : b.y
                    )
                };
            }

            function clampVec(v, limit = 8) {
                if (!Number.isFinite(v.x) || !Number.isFinite(v.y)) {
                    return { x: 0, y: 0 };
                }
                const m = Math.hypot(v.x, v.y);
                return m > limit
                    ? {
                        x: v.x * limit / m,
                        y: v.y * limit / m
                    }
                    : v;
            }

            function applyModulo(v) {
                const sx = CONFIG.x2 - CONFIG.x1;
                const sy = CONFIG.y2 - CONFIG.y1;
                let x = (v.x - CONFIG.x1) % sx;
                let y = (v.y - CONFIG.y1) % sy;
                if (x < 0) x += sx;
                if (y < 0) y += sy;
                return {
                    x: x + CONFIG.x1,
                    y: y + CONFIG.y1
                };
            }
            window.setup = setup;
            window.draw = draw;
        })();
        </script>
        </body>
        </html>`;

    // 先頭の共通インデントを整えて返す
    return html.replace(/^ {8}/gm, '').trim();
}

// 全角文字を2文字分として、決まった文字数で折り返す
function wrapByColumns(text, columns) {
    const lines = [];
    let line = '';
    let used = 0;

    for (const ch of text) {
        const size = ch.charCodeAt(0) > 0xff ? 2 : 1;

        if (used + size > columns) {
            lines.push(line);
            line = '';
            used = 0;
        }

        line += ch;
        used += size;
    }

    lines.push(line);
    return lines;
}

// 文字幅が一定でないタイトル用の折り返し
function wrapByWidth(text, maxWidth) {
    const lines = [];
    let line = '';

    for (const ch of text) {
        if (line && measureContext.measureText(line + ch).width > maxWidth) {
            lines.push(line);
            line = '';
        }
        line += ch;
    }

    lines.push(line);
    return lines;
}

const measureContext = document.createElement('canvas').getContext('2d');

function makeCodePanel(pseudoLines, title) {
    const panelWidth = 380;
    const padX = 24;
    const innerWidth = panelWidth - padX * 2;

    const titleFontSize = 16;
    const titleLeading = 22;
    const headerGap = 12;
    const codeFontSize = 11;
    const codeLeading = 16;
    const bottomMargin = 24;

    measureContext.font = `300 ${titleFontSize}px ${TITLE_FONT}`;
    const titleLines = wrapByWidth(title, innerWidth);

    const titleTopY = 30;
    const headerBottomY = titleTopY + (titleLines.length - 1) * titleLeading + 14;
    const codeTopY = headerBottomY + headerGap + codeFontSize * 0.5;

    measureContext.font = `300 ${codeFontSize}px ${CODE_FONT}`;
    const codeColumns = Math.max(16, Math.floor(innerWidth / measureContext.measureText('M').width));
    const lines = [];

    for (const rawLine of pseudoLines) {
        if (rawLine === '') {
            lines.push('');
        } else {
            lines.push(...wrapByColumns(rawLine, codeColumns));
        }
    }

    const panelHeight = Math.max(
        320,
        Math.ceil(codeTopY + lines.length * codeLeading + bottomMargin)
    );

    const pg = createGraphics(panelWidth, panelHeight);
    pg.pixelDensity(2);  // 細い文字がつぶれないようにする
    pg.background(...PANEL_COLOR);
    pg.noStroke();
    pg.fill(0);
    pg.textFont(TITLE_FONT);
    pg.textWeight(300);
    pg.textSize(titleFontSize);

    for (let i = 0; i < titleLines.length; i++) {
        pg.text(titleLines[i], padX, titleTopY + i * titleLeading);
    }

    pg.stroke(170);
    pg.line(padX, headerBottomY, panelWidth - padX, headerBottomY);
    pg.noStroke();
    pg.fill(0);
    pg.textFont(CODE_FONT);
    pg.textWeight(300);
    pg.textSize(codeFontSize);

    for (let i = 0; i < lines.length; i++) {
        pg.text(lines[i], padX, codeTopY + i * codeLeading);
    }

    return pg;
}

// p5 は remove() しても GPU 上のテクスチャを保持するので、明示的に解放する
function releaseTexture(source) {
    if (!source) return;

    const renderer = p5.instance?._renderer;
    const tex = renderer?.textures?.get(source);

    if (tex) {
        tex.remove?.();
        renderer.textures.delete(source);
    }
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

    // pg.point() は点数が多いと遅いので、Canvas に直接描く
    const context = pg.drawingContext;
    const dot = 0.886 * weight;  // 直径 weight の丸とほぼ同じ面積の正方形
    context.fillStyle = `rgba(${ink.join(',')},${alpha / 255})`;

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
                    context.fillRect(xx - dot / 2, yy - dot / 2, dot, dot);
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
        artworkCount += 1;
        this.title = makeTitle(artworkCount, this.params.config);
        this.htmlSource = makeStandaloneHTML(this.params.config, this.title);
        this.pseudoLines = makePseudoCode(this.params.config);

        // 画像は近づいたときに load() で作る
        this.pg = null;
        this.image = null;
        this.codePanel = null;
        this.generator = null;
        this.priority = 0;  // 小さいほど先に描く(プレイヤーからの距離)
    }

    get isLoaded() {
        return this.codePanel !== null;
    }

    load() {
        if (this.isLoaded) return;

        this.codePanel = makeCodePanel(this.pseudoLines, this.title);

        const panelAspect = this.codePanel.width / this.codePanel.height;
        const basePanelH = this.h * 0.78;
        this.panelH = basePanelH;
        this.panelW = basePanelH * panelAspect;

        this.pg = createGraphics(this.params.w, this.params.h);
        this.pg.pixelDensity(1);
        this.pg.background(PAPER);
        this.generator = drawFolds(this.pg, this.params);

        queue.push(this);
    }

    unload() {
        if (!this.isLoaded) return;

        const index = queue.indexOf(this);
        if (index !== -1) queue.splice(index, 1);

        this.removePainter();

        releaseTexture(this.image);
        releaseTexture(this.codePanel);
        this.codePanel.remove();

        this.image = null;
        this.codePanel = null;
    }

    removePainter() {
        if (!this.pg) return;

        releaseTexture(this.pg);
        this.pg.remove();
        this.pg = null;
        this.generator = null;
    }

    get texture() {
        return this.image ?? this.pg;
    }

    finish() {
        this.image = this.pg.get();
        this.removePainter();
    }
}

export function updateArt(budgetMs = 8) {
    const start = performance.now();

    while (queue.length > 0) {
        // 順番待ちの中で、いちばん近い絵から描く
        let index = 0;

        for (let i = 1; i < queue.length; i++) {
            if (queue[i].priority < queue[index].priority) index = i;
        }

        const art = queue[index];
        const res = art.generator.next();

        if (res.done) {
            art.finish();
            queue.splice(index, 1);
        }

        if (performance.now() - start >= budgetMs) {
            break;
        }
    }
}
