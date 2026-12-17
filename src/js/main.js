import { Player } from './player.js';
import { Maze, CELL_SIZE, FLOOR_SHADE } from './maze.js';
import { updateArt } from './art.js';
import { initIntroModal } from './intro.js';
import { initLeaveButton, EndingScene } from './ending.js';

const MATERIAL_ICONS_FONT_URL = 'https://fonts.googleapis.com/css2?family=Material+Symbols+Outlined:opsz,wght,FILL,GRAD@24..48,300..400,0,0&icon_names=check,content_copy,door_back,mouse,search';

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

// 歩いた軌跡(地面に描く青いグラデーションの丸)
const TRAIL_SPACING = 12;      // 何ユニット動くごとに点を追加するか
const TRAIL_SIZE = 44;         // 丸1個の表示サイズ
const TRAIL_Y = -1.5;          // 床(y=0)と重なってちらつかない高さ
const MAX_TRAIL_POINTS = 1500; // 保持する点の上限

let trail = [];
let trailTexture = null;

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
                border: 1px solid rgba(30, 30, 30, 0.2);
                border-radius: 8px;
                background: rgba(247, 246, 242, 0.94);
                color: #1e1e1e;
                font-family: monospace;
                font-size: 12px;
                cursor: pointer;
                box-shadow: 0 2px 8px rgba(0, 0, 0, 0.12);
                backdrop-filter: blur(6px);
                transition: background-color 0.15s ease, transform 0.1s ease;
            }

            #source-actions button:hover {
                background: #ffffff;
            }

            #source-actions button:active {
                transform: scale(0.97);
            }

            #source-actions button .material-symbols-outlined {
                font-family: 'Material Symbols Outlined';
                font-weight: normal;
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

            #detail-close-btn {
                background: #000;
                color: #fff;
                border-color: #fff;
            }

            #detail-close-btn:hover {
                background: #222;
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
    copyLabel.textContent = 'Copy Source';

    copyBtn.appendChild(copyIcon);
    copyBtn.appendChild(copyLabel);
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
            copyLabel.textContent = 'Copy Source';
        }, 1600);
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
    label.textContent = 'View in Detail';

    detailBtn.append(icon, label);
    actions.appendChild(detailBtn);
    detailBtn.addEventListener('click', openDetailView);

    closeBtn = document.createElement('button');
    closeBtn.id = 'detail-close-btn';
    closeBtn.type = 'button';
    closeBtn.textContent = 'Close (Esc)';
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

        e.stopPropagation();

        if (e.code === 'Escape') closeDetailView();
    }, true);

    // iframe 内で Esc が押された場合
    window.addEventListener('message', (e) => {
        const frame = detailModal.querySelector('iframe');

        if (frame && e.source === frame.contentWindow && e.data === 'close-detail') {
            closeDetailView();
        }
    });
}

function openDetailView() {
    const targetArt = getTargetArtwork();

    if (!targetArt || !targetArt.htmlSource) return;

    // 表示用にだけ、余白の調整と Esc キーの通知を追加する
    const extra =
        '<style>body { margin: 0; overflow: hidden; }</style>' +
        '<script>addEventListener("keydown", (e) => {' +
        'if (e.code === "Escape") parent.postMessage("close-detail", "*");' +
        '});<\/script>';

    const frame = document.createElement('iframe');
    frame.title = targetArt.title;
    frame.setAttribute('sandbox', 'allow-scripts');
    frame.srcdoc = targetArt.htmlSource
        .replace('</head>', `${extra}</head>`)
        .replace(/(<body[^>]*>)/, `$1\n<p>${targetArt.title}</p>`);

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

function initTrailTexture() {
    const size = 64;
    trailTexture = createGraphics(size, size);
    trailTexture.pixelDensity(1);
    const ctx = trailTexture.drawingContext;
    ctx.clearRect(0, 0, size, size);

    const half = size / 2;
    const grad = ctx.createRadialGradient(half, half, 0, half, half, half);
    grad.addColorStop(0, 'rgba(80, 165, 255, 0.55)');
    grad.addColorStop(0.45, 'rgba(40, 120, 255, 0.25)');
    grad.addColorStop(1, 'rgba(20, 80, 255, 0)');

    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, size, size);
}

function updateTrail() {
    if (player.spawnSpinActive || player.endingActive) return;

    const last = trail[trail.length - 1];
    if (!last || Math.hypot(player.x - last.x, player.z - last.z) >= TRAIL_SPACING) {
        trail.push({ x: player.x, z: player.z });
        if (trail.length > MAX_TRAIL_POINTS) {
            trail.shift();
        }
    }
}

function drawTrail(showAll) {
    if (trail.length === 0 || !trailTexture) return;

    const maxDistSq = (CELL_SIZE * 5) ** 2;
    const gl = drawingContext;

    push();
    noStroke();
    // 透過の丸同士が重なったときに四角い端で切り抜かれないようにする
    gl.depthMask(false);
    texture(trailTexture);

    for (const p of trail) {
        if (!showAll) {
            const dx = p.x - player.x;
            const dz = p.z - player.z;
            if (dx * dx + dz * dz > maxDistSq) continue;
        }

        push();
        translate(p.x, TRAIL_Y, p.z);
        rotateX(Math.PI / 2);
        plane(TRAIL_SIZE, TRAIL_SIZE);
        pop();
    }

    gl.depthMask(true);
    pop();
}

function setup() {
    createCanvas(windowWidth, windowHeight, WEBGL);

    player = new Player();
    maze = new Maze();

    initTrailTexture();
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

    const bgShade = player.pullbackProgress > 0
        ? lerp(FLOOR_SHADE, 255, player.pullbackProgress)
        : (animating ? FLOOR_SHADE : 20);
    background(bgShade);
    noStroke();

    // 鳥視点では背景と床の色を一致させるため環境光を最大にする
    if (animating) {
        ambientLight(255);
    } else {
        // 室内の弱い環境光(ごく控えめな寒色寄り)
        ambientLight(38, 40, 44);
    }

    player.applyCamera(
        animating ? maze.getBounds() : null
    );

    maze.update(player.x, player.z);

    updateArt();

    // 対象の絵を渡して、スポットライトで照らす
    const bounds = animating ? maze.getBounds() : null;
    if (player.pullbackProgress > 0) {
        endingScene.draw(bounds, player.pullbackProgress);
    }

    maze.draw(player.topProgress, getTargetArtwork());
    drawTrail(animating);

    updateSourceButtons();
}

function windowResized() {
    resizeCanvas(windowWidth, windowHeight);
}

window.setup = setup;
window.draw = draw;
window.windowResized = windowResized;