import { Player } from './player.js';
import { Maze } from './maze.js';
import { updateArt } from './art.js';
import { initIntroModal } from './intro.js';
import { initLeaveButton, EndingScene } from './ending.js';
import { MAZE_CONFIG, TRAIL_CONFIG, UI_CONFIG } from './config.js';

const { CELL_SIZE } = MAZE_CONFIG;
const MATERIAL_ICONS_FONT_URL = UI_CONFIG.MATERIAL_SYMBOLS_URL;

let player;
let maze;
let copyBtn;
let copyIcon;
let copyLabel;
let copyResetTimer = null;
let detailBtn;
let detailModal;
let sourceActions;
let closeBtn;
let leaveControl;
let endingScene;

let trail = [];
let skyGradientTexture = null;

function ensureStylesheet(id, href) {
    if (!document.getElementById(id)) {
        const fontLink = document.createElement('link');
        fontLink.id = id;
        fontLink.rel = 'stylesheet';
        fontLink.href = href;
        document.head.appendChild(fontLink);
    }
}

function initCopyButton() {
    ensureStylesheet('material-symbols-outlined-font', MATERIAL_ICONS_FONT_URL);

    if (!document.getElementById('copy-source-button-style')) {
        const style = document.createElement('style');
        style.id = 'copy-source-button-style';
        style.textContent = `
            #source-actions {
                position: fixed;
                top: 16px;
                right: 16px;
                z-index: 2100;
                display: flex;
                flex-direction: column;
                gap: 8px;
            }

            #source-actions button {
                display: inline-flex;
                align-items: center;
                gap: 6px;
                padding: 8px 12px;
                border-radius: 8px;
                font-family: monospace;
                font-size: 12px;
                cursor: pointer;
                transition: background-color 0.15s ease, transform 0.1s ease;
            }

            #source-actions button:active {
                transform: scale(0.97);
            }

            #source-actions button .material-symbols-outlined {
                font-family: 'Material Symbols Outlined';
                font-weight: 300;
                font-variation-settings: 'wght' 300;
                font-style: normal;
                font-size: 18px;
                line-height: 1;
                letter-spacing: normal;
                text-transform: none;
                display: inline-block;
                white-space: nowrap;
                word-wrap: normal;
                direction: ltr;
                -webkit-font-smoothing: antialiased;
            }

            #detail-modal {
                position: fixed;
                inset: 0;
                z-index: 2000;
                background: #000;
            }

            #detail-modal[hidden] {
                display: none;
            }

            #detail-modal iframe {
                width: 100%;
                height: 100%;
                border: 0;
            }

            #detail-close-btn[hidden] {
                display: none;
            }
        `;

        document.head.appendChild(style);
    }

    copyBtn = document.createElement('button');
    copyBtn.id = 'copy-source-btn';
    copyBtn.type = 'button';
    copyBtn.title = 'Copy source code';

    copyIcon = document.createElement('span');
    copyIcon.className = 'material-symbols-outlined';
    copyIcon.setAttribute('aria-hidden', 'true');
    copyIcon.textContent = 'content_copy';

    copyLabel = document.createElement('span');
    copyLabel.textContent = 'Copy Source (C)';

    copyBtn.appendChild(copyIcon);
    copyBtn.appendChild(copyLabel);
    copyBtn.setAttribute('aria-keyshortcuts', 'C');
    const actions = document.createElement('div');
    sourceActions = actions;
    actions.style.display = 'none';
    actions.id = 'source-actions';
    actions.appendChild(copyBtn);
    document.body.appendChild(actions);

    // ボタンを押したときに視点ドラッグが始まらないようにする
    actions.addEventListener('mousedown', (e) => e.stopPropagation());

    initDetailView(actions);

    copyBtn.addEventListener('click', async () => {
        const targetArt = getTargetArtwork();

        if (!targetArt || !targetArt.htmlSource) return;

        try {
            await navigator.clipboard.writeText(targetArt.htmlSource);
        } catch {
            const textarea = document.createElement('textarea');
            textarea.value = targetArt.htmlSource;
            textarea.style.position = 'fixed';
            textarea.style.opacity = '0';

            document.body.appendChild(textarea);
            textarea.select();
            document.execCommand('copy');
            document.body.removeChild(textarea);
        }

        ensureStylesheet(
            'material-symbols-outlined-font',
            MATERIAL_ICONS_FONT_URL
        );

        copyIcon.textContent = 'check';
        copyLabel.textContent = 'Copied';

        if (copyResetTimer) {
            clearTimeout(copyResetTimer);
        }

        copyResetTimer = setTimeout(() => {
            copyIcon.textContent = 'content_copy';
            copyLabel.textContent = 'Copy Source (C)';
        }, UI_CONFIG.COPY_RESET_MS);
    });

    window.addEventListener('keydown', (e) => {
        if (e.repeat || e.altKey || e.ctrlKey || e.metaKey || e.shiftKey) return;
        if (!detailModal || !detailModal.hidden) return;
        if (getComputedStyle(actions).display === 'none') return;
        if (e.code !== 'KeyC') return;

        e.preventDefault();
        copyBtn.click();
    });
}

function initDetailView(actions) {
    detailBtn = document.createElement('button');
    detailBtn.type = 'button';
    detailBtn.title = 'View the artwork in high resolution';

    const icon = document.createElement('span');
    icon.className = 'material-symbols-outlined';
    icon.setAttribute('aria-hidden', 'true');
    icon.textContent = 'search';

    const label = document.createElement('span');
    label.textContent = 'View in Detail (V)';

    detailBtn.append(icon, label);
    detailBtn.setAttribute('aria-keyshortcuts', 'V');
    actions.appendChild(detailBtn);
    detailBtn.addEventListener('click', openDetailView);

    closeBtn = document.createElement('button');
    closeBtn.id = 'detail-close-btn';
    closeBtn.type = 'button';

    const closeIcon = document.createElement('span');
    closeIcon.className = 'material-symbols-outlined';
    closeIcon.setAttribute('aria-hidden', 'true');
    closeIcon.textContent = 'close';

    const closeLabel = document.createElement('span');
    closeLabel.textContent = 'Close (Esc)';

    closeBtn.append(closeIcon, closeLabel);
    closeBtn.setAttribute('aria-keyshortcuts', 'Escape');
    closeBtn.hidden = true;
    closeBtn.addEventListener('click', closeDetailView);
    actions.appendChild(closeBtn);

    detailModal = document.createElement('div');
    detailModal.id = 'detail-modal';
    detailModal.hidden = true;
    detailModal.addEventListener('mousedown', (e) => e.stopPropagation());
    document.body.appendChild(detailModal);

    // モーダル表示中は、キー操作をゲームに渡さない
    window.addEventListener('keydown', (e) => {
        if (detailModal.hidden) return;
        if (e.repeat || e.altKey || e.ctrlKey || e.metaKey || e.shiftKey) return;

        e.stopPropagation();

        if (e.code === 'Escape') {
            e.preventDefault();
            closeDetailView();
        }
        if (e.code === 'KeyC') {
            e.preventDefault();
            if (!copyBtn.hidden) copyBtn.click();
        }
    }, true);

    window.addEventListener('keydown', (e) => {
        if (e.repeat || e.altKey || e.ctrlKey || e.metaKey || e.shiftKey) return;
        if (!detailModal.hidden) return;
        if (detailBtn.hidden || getComputedStyle(detailBtn).display === 'none') return;
        if (e.code !== 'KeyV') return;

        e.preventDefault();
        detailBtn.click();
    });

    // iframe 内で Esc が押された場合
    window.addEventListener('message', (e) => {
        const frame = detailModal.querySelector('iframe');

        if (!frame || e.source !== frame.contentWindow) return;

        if (e.data === 'close-detail') {
            closeDetailView();
        } else if (e.data === 'copy-detail') {
            copyBtn.click();
        }
    });
}

function openDetailView() {
    const targetArt = getTargetArtwork();

    if (!targetArt || !targetArt.htmlSource) return;

    // 表示用にだけ、余白の調整と Esc キーの通知を追加する
    const extra =
        '<style>body { margin: 0; overflow: hidden; font-weight: 300; }' +
        'h3 { margin-bottom: 16px; font-family: sans-serif; font-weight: 300; }</style>' +
        '<script>addEventListener("keydown", (e) => {' +
        'if (e.repeat || e.altKey || e.ctrlKey || e.metaKey || e.shiftKey) return;' +
        'if (e.code === "Escape") parent.postMessage("close-detail", "*");' +
        'else if (e.code === "KeyC") {' +
        'e.preventDefault();' +
        'parent.postMessage("copy-detail", "*");' +
        '}' +
        '});<\/script>';

    const frame = document.createElement('iframe');
    frame.title = targetArt.title;
    frame.setAttribute('sandbox', 'allow-scripts');
    frame.srcdoc = targetArt.htmlSource
        .replace('</head>', `${extra}</head>`)
        .replace(/(<body[^>]*>)/, `$1\n<h3>${targetArt.title}</h3>`);

    detailModal.replaceChildren(frame);
    detailModal.hidden = false;
    detailBtn.style.display = 'none';
    closeBtn.hidden = false;
    sourceActions.style.display = 'flex';
    closeBtn.focus();

    // 押しっぱなしの操作を解除し、表示中はゲームの描画を止める
    player.keys.clear();
    player.dragging = false;
    noLoop();
}

function closeDetailView() {
    detailModal.replaceChildren();
    detailModal.hidden = true;
    closeBtn.hidden = true;
    detailBtn.style.display = '';
    loop();
}

function getTargetArtwork() {
    // エンディング中は対象なし
    if (!maze || !player || player.endingActive || player.topProgress > 0) return null;

    return maze.getTargetArtwork(player.x, player.z, player.yaw);
}

// 対象の絵があるときだけボタンを表示する
function updateSourceButtons() {
    sourceActions.style.display = getTargetArtwork() ? 'flex' : 'none';
}

function updateTrail() {
    if (player.spawnSpinActive || player.endingActive) return;

    const last = trail[trail.length - 1];
    if (!last || Math.hypot(player.x - last.x, player.z - last.z) >= TRAIL_CONFIG.SPACING) {
        trail.push({ x: player.x, z: player.z });
        if (trail.length > TRAIL_CONFIG.MAX_POINTS) {
            trail.shift();
        }
    }
}

function initSkyGradientTexture() {
    const w = 4;
    const h = 256;
    skyGradientTexture = createGraphics(w, h);
    skyGradientTexture.pixelDensity(1);
    const ctx = skyGradientTexture.drawingContext;
    const grad = ctx.createLinearGradient(0, 0, 0, h);
    // 天頂(上)は澄んだ青、地平線付近はやわらかな白みがかった空色
    grad.addColorStop(0.0, '#6a9ed4');
    grad.addColorStop(0.28, '#9ec3e6');
    grad.addColorStop(0.5, '#dfeaf4');
    grad.addColorStop(0.65, '#f0f4f7');
    grad.addColorStop(1.0, '#e6ebef');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, w, h);
}

function drawSkyDome() {
    if (!skyGradientTexture) return;
    const gl = drawingContext;
    push();
    noLights();
    noStroke();
    gl.depthMask(false);
    translate(player.x, 0, player.z);
    scale(-1, 1, 1);
    texture(skyGradientTexture);
    sphere(8000, 24, 16);
    gl.depthMask(true);
    pop();
}

// Chaikin のコーナーカット法で軌跡の折れ点を滑らかな曲線にする
function smoothTrailPoints(points, iterations = 2) {
    let pts = points;
    for (let it = 0; it < iterations; it++) {
        if (pts.length < 3) return pts;
        const next = [pts[0]];
        for (let i = 0; i < pts.length - 1; i++) {
            const p0 = pts[i];
            const p1 = pts[i + 1];
            next.push({
                x: p0.x * 0.75 + p1.x * 0.25,
                z: p0.z * 0.75 + p1.z * 0.25,
            });
            next.push({
                x: p0.x * 0.25 + p1.x * 0.75,
                z: p0.z * 0.25 + p1.z * 0.75,
            });
        }
        next.push(pts[pts.length - 1]);
        pts = next;
    }
    return pts;
}

function drawTrail(showAll) {
    if (trail.length < 2) return;

    const maxDistSq = (CELL_SIZE * 6) ** 2;
    let source = trail;

    if (!showAll) {
        // 範囲外の点を省きつつ連続した区間だけを滑らかに描画する
        source = [];
        for (const p of trail) {
            const dxp = p.x - player.x;
            const dzp = p.z - player.z;
            if (dxp * dxp + dzp * dzp <= maxDistSq) {
                source.push(p);
            } else if (source.length >= 2) {
                drawTrailRibbon(source);
                source = [];
            } else {
                source = [];
            }
        }
        if (source.length >= 2) drawTrailRibbon(source);
        return;
    }

    drawTrailRibbon(source);
}

function drawTrailRibbon(rawPoints) {
    const pts = smoothTrailPoints(rawPoints, 2);
    if (pts.length < 2) return;

    const halfW = TRAIL_CONFIG.WIDTH / 2;
    const leftVerts = [];
    const rightVerts = [];

    for (let i = 0; i < pts.length; i++) {
        const prev = pts[Math.max(0, i - 1)];
        const next = pts[Math.min(pts.length - 1, i + 1)];
        const dx = next.x - prev.x;
        const dz = next.z - prev.z;
        const len = Math.hypot(dx, dz);
        if (len < 1e-3) continue;

        // 平均接線の法線ベクトルで継ぎ目の隙間・カクつきを防ぐ
        const nx = (-dz / len) * halfW;
        const nz = (dx / len) * halfW;
        leftVerts.push({ x: pts[i].x + nx, z: pts[i].z + nz });
        rightVerts.push({ x: pts[i].x - nx, z: pts[i].z - nz });
    }

    if (leftVerts.length < 2) return;

    push();
    noStroke();
    fill(...TRAIL_CONFIG.COLOR);
    beginShape(TRIANGLES);
    normal(0, -1, 0);

    for (let i = 0; i < leftVerts.length - 1; i++) {
        const l0 = leftVerts[i];
        const r0 = rightVerts[i];
        const l1 = leftVerts[i + 1];
        const r1 = rightVerts[i + 1];

        vertex(l0.x, TRAIL_CONFIG.Y, l0.z);
        vertex(l1.x, TRAIL_CONFIG.Y, l1.z);
        vertex(r1.x, TRAIL_CONFIG.Y, r1.z);

        vertex(l0.x, TRAIL_CONFIG.Y, l0.z);
        vertex(r1.x, TRAIL_CONFIG.Y, r1.z);
        vertex(r0.x, TRAIL_CONFIG.Y, r0.z);
    }

    endShape();
    pop();
}

function setup() {
    createCanvas(windowWidth, windowHeight, WEBGL);

    player = new Player();
    maze = new Maze();

    initSkyGradientTexture();
    initCopyButton();
    endingScene = new EndingScene();
    leaveControl = initLeaveButton(() => {
        if (!detailModal.hidden) closeDetailView();
        sourceActions.style.display = 'none';
        player.startEnding();
    });
    initIntroModal(() => {
        player.keys.clear();
        player.dragging = false;
        leaveControl.show();
    });
}

function draw() {
    const colliders = maze.getWallCollidersAround(
        player.x,
        player.z
    );

    player.update(deltaTime / 1000, colliders);
    updateTrail();

    const animating = player.topProgress > 0;

    const bgShade = animating ? 255 : 232;
    background(bgShade);
    noStroke();

    player.applyCamera(
        animating ? maze.getBounds() : null
    );

    if (animating) {
        ambientLight(255);
    } else {
        // ギャラリー閲覧時は上空に空のグラデーションを描画する
        drawSkyDome();
        // 明るく静かで少し冷たい均一な環境光
        ambientLight(195, 198, 202);
    }

    maze.update(player.x, player.z);

    updateArt();

    // 終了演出中ならエンディングを描画し、迷宮には視線の先の作品を渡す
    const bounds = animating ? maze.getBounds() : null;
    if (animating) {
        endingScene.draw(bounds);
    }

    maze.draw(player.topProgress, getTargetArtwork());
    drawTrail(animating);
    if (animating) {
        endingScene.drawViewer(bounds);
    }

    updateSourceButtons();

    // 引きのアニメーションが終わったら Re-enter ボタンを表示する
    if (player.pullbackProgress >= 1) {
        leaveControl.showReentry();
    }
}

function windowResized() {
    resizeCanvas(windowWidth, windowHeight);
}

window.setup = setup;
window.draw = draw;
window.windowResized = windowResized;