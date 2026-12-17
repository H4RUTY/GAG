const MONTHS = [
    'Jan.', 'Feb.', 'Mar.', 'Apr.', 'May', 'Jun.',
    'Jul.', 'Aug.', 'Sep.', 'Oct.', 'Nov.', 'Dec.',
];

// 額装のダークグレー (#3D3D3D) と鑑賞する男の後ろ姿プレースホルダー (#C8C8C8)
const FRAME_COLOR = [61, 61, 61];
const VIEWER_COLOR = [200, 200, 200];

export function formatEndingTitle(date = new Date()) {
    const day = date.getDate();
    const month = MONTHS[date.getMonth()];
    const year = date.getFullYear();
    const hh = String(date.getHours()).padStart(2, '0');
    const mm = String(date.getMinutes()).padStart(2, '0');
    return `GAG - ${day} ${month} ${year}, ${hh}:${mm}`;
}

export function initLeaveButton(onLeave) {
    if (!document.getElementById('leave-button-style')) {
        const style = document.createElement('style');
        style.id = 'leave-button-style';
        style.textContent = `
            #leave-btn {
                position: fixed;
                top: 16px;
                left: 16px;
                z-index: 1500;
                display: none;
                align-items: center;
                gap: 6px;
                padding: 8px 12px;
                border: 1px solid rgba(255, 255, 255, 0.25);
                border-radius: 8px;
                background: rgba(18, 20, 26, 0.65);
                color: #ffffff;
                font-family: 'IBM Plex Mono', monospace;
                font-size: 12px;
                cursor: pointer;
                backdrop-filter: blur(8px);
                -webkit-backdrop-filter: blur(8px);
                box-shadow: 0 2px 10px rgba(0, 0, 0, 0.28);
                transition: background-color 0.15s ease, border-color 0.15s ease, transform 0.1s ease;
            }

            #leave-btn:hover {
                background: rgba(35, 38, 48, 0.85);
                border-color: rgba(255, 255, 255, 0.45);
            }

            #leave-btn:active {
                transform: scale(0.97);
            }

            #leave-btn .material-symbols-outlined {
                font-family: 'Material Symbols Outlined';
                font-weight: normal;
                font-style: normal;
                font-size: 18px;
                line-height: 1;
                display: inline-block;
                white-space: nowrap;
                font-variation-settings: 'FILL' 0, 'wght' 400, 'GRAD' 0, 'opsz' 24;
            }
        `;
        document.head.appendChild(style);
    }

    const btn = document.createElement('button');
    btn.id = 'leave-btn';
    btn.type = 'button';
    btn.title = 'Leave the gallery';

    const icon = document.createElement('span');
    icon.className = 'material-symbols-outlined';
    icon.setAttribute('aria-hidden', 'true');
    icon.textContent = 'door_back';

    const label = document.createElement('span');
    label.textContent = 'Leave';

    btn.append(icon, label);
    document.body.appendChild(btn);

    // ボタンを押したときに視点ドラッグが始まらないようにする
    btn.addEventListener('mousedown', (e) => e.stopPropagation());
    btn.addEventListener('click', () => {
        btn.style.display = 'none';
        if (onLeave) onLeave();
    });

    return {
        show() {
            btn.style.display = 'inline-flex';
        },
        hide() {
            btn.style.display = 'none';
        },
    };
}

export class EndingScene {
    constructor() {
        this.title = null;
        this.titleTexture = null;
    }

    prepare() {
        if (this.titleTexture) return;
        this.title = formatEndingTitle();
        this.titleTexture = this.makeTitleTexture(this.title);
    }

    makeTitleTexture(text) {
        const w = 1024;
        const h = 128;
        const pg = createGraphics(w, h);
        pg.pixelDensity(1);
        pg.clear();
        pg.noStroke();
        pg.fill(255);
        pg.textFont("'IBM Plex Mono', monospace");
        pg.textSize(44);
        pg.textAlign(CENTER, CENTER);
        pg.text(text, w / 2, h / 2);
        return pg;
    }

    // 迷路全体を囲む額縁・タイトル・鑑賞する男の後ろ姿を描画する
    draw(bounds, pullbackAmount) {
        if (!bounds || pullbackAmount <= 0) return;

        this.prepare();

        const alpha = Math.min(1, pullbackAmount * 1.4);
        const centerX = (bounds.minX + bounds.maxX) / 2;
        const centerZ = (bounds.minZ + bounds.maxZ) / 2;
        const mazeW = bounds.maxX - bounds.minX;
        const mazeH = bounds.maxZ - bounds.minZ;

        // 迷路を1枚の絵として飾るダークグレーの額縁 (#3D3D3D)
        const padSide = Math.max(260, mazeW * 0.16);
        const padTop = Math.max(220, mazeH * 0.12);
        const padBottom = Math.max(460, mazeH * 0.24);

        const frameW = mazeW + padSide * 2;
        const frameH = mazeH + padTop + padBottom;
        const frameCenterX = centerX;
        const frameCenterZ = centerZ + (padBottom - padTop) / 2;

        push();
        noStroke();

        // 1. 額縁の背景パネル(迷路の床 y=0 のすぐ後ろ)
        push();
        fill(FRAME_COLOR[0], FRAME_COLOR[1], FRAME_COLOR[2], 255 * alpha);
        translate(frameCenterX, 12, frameCenterZ);
        rotateX(Math.PI / 2);
        plane(frameW, frameH);
        pop();

        // 2. タイトルテキスト: "GAG - 17 Dec. 2026, 13:27"
        if (this.titleTexture) {
            const titleW = Math.min(frameW * 0.88, Math.max(1200, mazeW * 0.72));
            const titleH = titleW * (this.titleTexture.height / this.titleTexture.width);
            const titleZ = bounds.maxZ + padBottom * 0.52;

            push();
            translate(centerX, -6, titleZ);
            rotateX(Math.PI / 2);
            tint(255, 255 * alpha);
            texture(this.titleTexture);
            plane(titleW, titleH);
            noTint();
            pop();
        }

        // 3. 絵を鑑賞している男の後ろ姿(現段階では直方体のプレースホルダー)
        const viewerW = Math.max(380, mazeW * 0.18);
        const viewerH = Math.max(580, mazeH * 0.34);
        const viewerD = 120;
        const viewerX = bounds.minX - padSide * 0.95;
        const viewerZ = bounds.maxZ + padBottom * 0.65;

        push();
        fill(VIEWER_COLOR[0], VIEWER_COLOR[1], VIEWER_COLOR[2], 255 * alpha);
        translate(viewerX, -900, viewerZ);
        box(viewerW, viewerD, viewerH);
        pop();

        pop();
    }
}