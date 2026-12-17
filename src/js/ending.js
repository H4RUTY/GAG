import { ENDING_CONFIG } from './config.js';

const MONTHS = [
    'Jan.', 'Feb.', 'Mar.', 'Apr.', 'May', 'Jun.',
    'Jul.', 'Aug.', 'Sep.', 'Oct.', 'Nov.', 'Dec.',
];

// 額装のダークグレー (#3D3D3D) と鑑賞する男の後ろ姿プレースホルダー (#C8C8C8)
const FRAME_COLOR = [61, 61, 61];
const VIEWER_COLOR = [200, 200, 200];
const WALL_COLOR = [255, 255, 255];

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
                bottom: 28px;
                left: 50%;
                transform: translateX(-50%);
                z-index: 1500;
                display: none;
                align-items: center;
                gap: 10px;
                padding: 12px 22px;
                border: 1px solid rgba(255, 255, 255, 0.28);
                border-radius: 10px;
                background: rgba(18, 20, 26, 0.65);
                color: #ffffff;
                font-family: 'IBM Plex Mono', monospace;
                font-size: 16px;
                cursor: pointer;
                backdrop-filter: blur(8px);
                -webkit-backdrop-filter: blur(8px);
                box-shadow: 0 4px 16px rgba(0, 0, 0, 0.32);
                transition: background-color 0.15s ease, border-color 0.15s ease, transform 0.1s ease;
            }

            #leave-btn:hover {
                background: rgba(35, 38, 48, 0.85);
                border-color: rgba(255, 255, 255, 0.5);
            }

            #leave-btn:active {
                transform: translateX(-50%) scale(0.97);
            }

            #leave-btn .material-symbols-outlined {
                font-family: 'Material Symbols Outlined';
                font-weight: normal;
                font-style: normal;
                font-size: 24px;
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
        this.skyImage = null;
        this.skyLoading = false;
        this.plasterImage = null;
        this.plasterLoading = false;
    }

    prepare() {
        if (!this.titleTexture) {
            this.title = formatEndingTitle();
            this.titleTexture = this.makeTitleTexture(this.title);
        }

        if (!this.skyLoading) {
            this.skyLoading = true;
            loadImage(
                'img/sky.png',
                (img) => {
                    this.skyImage = img;
                },
                () => {
                    // 画像読み込み失敗時も他の要素の描画は継続する
                }
            );
        }

        if (!this.plasterLoading) {
            this.plasterLoading = true;
            loadImage(
                'img/plaster.png',
                (img) => {
                    this.plasterImage = img;
                },
                () => {
                    // 画像読み込み失敗時は白の単色壁のまま描画を継続する
                }
            );
        }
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

    // 迷路全体を囲む額縁・タイトル・白い壁・空・鑑賞する男の後ろ姿を描画する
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

        // 白い壁(左右にマージン、上は左右マージンの2倍、下は見切れないよう大きく伸ばした直方体)
        const wallMarginX = Math.max(520, frameW * 0.34);
        const wallMarginTop = wallMarginX * 2;
        const wallMarginBottom = Math.max(4000, frameH * ENDING_CONFIG.REVEAL_ZOOM_MULTIPLIER);
        const wallW = frameW + wallMarginX * 2;
        const wallH = frameH + wallMarginTop + wallMarginBottom;
        const wallDepth = 160;
        const wallY = 20 + wallDepth / 2;
        const wallCenterZ = frameCenterZ + (wallMarginBottom - wallMarginTop) / 2;

        push();
        noStroke();

        // 0. さらに後ろ側(y軸の+方向)に配置する空の平面 (img/sky.png)
        // 大きく広げすぎると雲が拡大されて見えなくなるため、最終的な引きの画角を覆う程度に合わせる
        if (this.skyImage && this.skyImage.width > 0) {
            const imgAspect = this.skyImage.width / this.skyImage.height;
            const viewAspect = width / height;
            const margin = ENDING_CONFIG.TOP_MARGIN;
            const visibleH = Math.max(mazeH + margin * 2, (mazeW + margin * 2) / viewAspect) * ENDING_CONFIG.REVEAL_ZOOM_MULTIPLIER;
            const visibleW = visibleH * viewAspect;
            const pad = ENDING_CONFIG.SKY_COVER_PAD;
            let skyW = visibleW * pad;
            let skyH = skyW / imgAspect;
            if (skyH < visibleH * pad) {
                skyH = visibleH * pad;
                skyW = skyH * imgAspect;
            }

            push();
            translate(frameCenterX, wallY + wallDepth / 2 + ENDING_CONFIG.SKY_DEPTH_OFFSET, frameCenterZ + mazeH * ENDING_CONFIG.REVEAL_OFFSET_Z_RATIO);
            rotateX(Math.PI / 2);
            tint(255, 255 * alpha);
            texture(this.skyImage);
            plane(skyW, skyH);
            noTint();
            pop();
        }

        // 1. アートワークを飾る有限サイズの白い壁(直方体・img/plaster.png)
        push();
        translate(frameCenterX, wallY, wallCenterZ);
        if (this.plasterImage && this.plasterImage.width > 0) {
            tint(255, 255 * alpha);
            texture(this.plasterImage);
            box(wallW, wallDepth, wallH);
            noTint();
        } else {
            fill(WALL_COLOR[0], WALL_COLOR[1], WALL_COLOR[2], 255 * alpha);
            box(wallW, wallDepth, wallH);
        }
        pop();

        // 2. 額縁の背景パネル(迷路の床 y=0 のすぐ後ろ)
        push();
        fill(FRAME_COLOR[0], FRAME_COLOR[1], FRAME_COLOR[2], 255 * alpha);
        translate(frameCenterX, 12, frameCenterZ);
        rotateX(Math.PI / 2);
        plane(frameW, frameH);
        pop();

        // 3. タイトルテキスト: "GAG - 17 Dec. 2026, 13:27"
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

        // 4. 絵を鑑賞している男の後ろ姿(直方体のプレースホルダー・位置とサイズは config.js で管理)
        const viewerH = frameH * ENDING_CONFIG.VIEWER_HEIGHT_RATIO;
        const viewerW = viewerH * ENDING_CONFIG.VIEWER_WIDTH_RATIO;
        const viewerD = ENDING_CONFIG.VIEWER_DEPTH;
        const viewerX = frameCenterX + frameW * ENDING_CONFIG.VIEWER_OFFSET_X_RATIO;
        const viewerZ = frameCenterZ + frameH * ENDING_CONFIG.VIEWER_OFFSET_Z_RATIO;

        push();
        fill(VIEWER_COLOR[0], VIEWER_COLOR[1], VIEWER_COLOR[2], 255 * alpha);
        translate(viewerX, ENDING_CONFIG.VIEWER_Y, viewerZ);
        box(viewerW, viewerD, viewerH);
        pop();

        pop();
    }
}