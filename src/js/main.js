import { Player } from './player.js';
import { Maze } from './maze.js';
import { updateArt } from './art.js';

const MATERIAL_ICONS_FONT_URL = 'https://fonts.googleapis.com/css2?family=Material+Symbols+Outlined:opsz,wght,FILL,GRAD@24,400,0,0&icon_names=check,content_copy,search';

let player;
let maze;
let copyBtn;
let copyIcon;
let copyLabel;
let copyResetTimer = null;
let detailBtn;
let detailModal;
let sourceActions;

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
                z-index: 1000;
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
                position: absolute;
                top: 16px;
                right: 16px;
                padding: 8px 14px;
                border: 1px solid #fff;
                border-radius: 8px;
                background: #000;
                color: #fff;
                font-family: monospace;
                font-size: 12px;
                cursor: pointer;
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

    const closeBtn = document.createElement('button');
    closeBtn.id = 'detail-close-btn';
    closeBtn.type = 'button';
    closeBtn.textContent = 'Close (Esc)';
    closeBtn.addEventListener('click', closeDetailView);

    detailModal.replaceChildren(frame, closeBtn);
    detailModal.hidden = false;
    closeBtn.focus();

    // 押しっぱなしの操作を解除し、表示中はゲームの描画を止める
    player.keys.clear();
    player.dragging = false;
    noLoop();
}

function closeDetailView() {
    detailModal.replaceChildren();
    detailModal.hidden = true;
    loop();
}

function getTargetArtwork() {
    // 鳥視点のあいだは対象なし
    if (!maze || !player || player.topProgress > 0) return null;

    return maze.getTargetArtwork(player.x, player.z, player.yaw);
}

// 対象の絵があるときだけボタンを表示する
function updateSourceButtons() {
    sourceActions.style.display = getTargetArtwork() ? 'flex' : 'none';
}

function setup() {
    createCanvas(windowWidth, windowHeight, WEBGL);

    player = new Player();
    maze = new Maze();

    initCopyButton();
}

function draw() {
    background(20);
    noStroke();

    // 室内の弱い環境光(ごく控えめな寒色寄り)
    ambientLight(38, 40, 44);

    const colliders = maze.getWallCollidersAround(
        player.x,
        player.z
    );

    player.update(deltaTime / 1000, colliders);

    const animating = player.topProgress > 0;

    player.applyCamera(
        animating ? maze.getBounds() : null
    );

    maze.update(player.x, player.z);

    updateArt();

    // 対象の絵を渡して、スポットライトで照らす
    maze.draw(player.topProgress, getTargetArtwork());

    updateSourceButtons();

    if (animating) {
        push();
        fill(255, 0, 0);
        translate(player.x, -400, player.z);
        sphere(40);
        pop();
    }
}

function windowResized() {
    resizeCanvas(windowWidth, windowHeight);
}

window.setup = setup;
window.draw = draw;
window.windowResized = windowResized;