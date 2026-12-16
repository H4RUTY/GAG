import { Player } from './player.js';
import { Maze } from './maze.js';
import { updateArt } from './art.js';

const MATERIAL_ICONS_FONT_URL = 'https://fonts.googleapis.com/css2?family=Material+Symbols+Outlined:opsz,wght,FILL,GRAD@24,400,0,0&icon_names=content_copy,check';

let player;
let maze;
let copyBtn;
let copyIcon;
let copyLabel;
let copyResetTimer = null;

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
            #copy-source-btn {
                position: fixed;
                top: 16px;
                right: 16px;
                z-index: 1000;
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

            #copy-source-btn:hover:not(:disabled) {
                background: #ffffff;
            }

            #copy-source-btn:active:not(:disabled) {
                transform: scale(0.97);
            }

            #copy-source-btn:disabled {
                opacity: 0.45;
                cursor: not-allowed;
            }

            #copy-source-btn .material-symbols-outlined {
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
    copyLabel.textContent = 'Copy Source Nearby';

    copyBtn.appendChild(copyIcon);
    copyBtn.appendChild(copyLabel);
    document.body.appendChild(copyBtn);

    copyBtn.addEventListener('click', async () => {
        const targetArt = maze
            ? maze.getArtworkInView(player.x, player.z, player.yaw)
            : null;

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
            copyLabel.textContent = 'Copy Source Nearby';
        }, 1600);
    });
}

function updateCopyButtonState() {
    if (!copyBtn || !maze || !player) return;

    const targetArt = maze.getArtworkInView(
        player.x,
        player.z,
        player.yaw
    );

    copyBtn.disabled = !targetArt || !targetArt.htmlSource;
}

function setup() {
    createCanvas(windowWidth, windowHeight, WEBGL);

    player = new Player();
    maze = new Maze();

    initCopyButton();
}

function draw() {
    background(240);
    noStroke();

    ambientLight(160);
    directionalLight(255, 255, 255, -0.3, 1, -0.5);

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

    maze.draw(player.topProgress);

    updateCopyButtonState();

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
