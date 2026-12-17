import { ENDING_CONFIG } from './config.js';

const MONTHS = ENDING_CONFIG.MONTH_NAMES;
const FRAME_COLOR = ENDING_CONFIG.FRAME_COLOR;
const VIEWER_COLOR = ENDING_CONFIG.VIEWER_COLOR;
const WALL_COLOR = ENDING_CONFIG.WALL_COLOR;

export function formatEndingTitle(date = new Date()) {
    const day = date.getDate();
    const month = MONTHS[date.getMonth()];
    const year = date.getFullYear();
    const hh = String(date.getHours()).padStart(2, '0');
    const mm = String(date.getMinutes()).padStart(2, '0');
    return `GAG - ${day} ${month} ${year}, ${hh}:${mm}`;
}

// 額縁(タイトルを含む作品全体)の寸法
function getFrameLayout(bounds) {
    const mazeW = bounds.maxX - bounds.minX;
    const mazeH = bounds.maxZ - bounds.minZ;
    const padSide = Math.max(260, mazeW * 0.16);
    const padTop = Math.max(460, mazeH * 0.24);  // タイトル用の余白
    const padBottom = Math.max(220, mazeH * 0.12);

    return {
        mazeW,
        padTop,
        frameW: mazeW + padSide * 2,
        frameH: mazeH + padTop + padBottom,
        centerX: (bounds.minX + bounds.maxX) / 2,
        centerZ: (bounds.minZ + bounds.maxZ) / 2 + (padBottom - padTop) / 2,
    };
}

// カメラと描画で共有する配置。距離は床(y=0)から -y 方向に測る
export function getEndingLayout(bounds, aspect) {
    const layout = getFrameLayout(bounds);
    const tanHalf = Math.tan(ENDING_CONFIG.END_FOV / 2);
    const halfH = Math.max(layout.frameH, layout.frameW / aspect) / 2 * ENDING_CONFIG.FIT_MARGIN;
    const fitDistance = halfH / tanHalf;
    const revealDistance = fitDistance * ENDING_CONFIG.REVEAL_ZOOM_MULTIPLIER;

    return {
        ...layout,
        tanHalf,
        fitDistance,
        revealDistance,
        revealZ: layout.centerZ + layout.frameH * ENDING_CONFIG.REVEAL_OFFSET_Z_RATIO,
    };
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
                border-radius: 10px;
                font-family: monospace;
                font-size: 16px;
                cursor: pointer;
                transition: background-color 0.15s ease, border-color 0.15s ease, transform 0.1s ease;
            }

            #leave-btn:active {
                transform: translateX(-50%) scale(0.97);
            }

            #leave-btn .material-symbols-outlined {
                font-family: 'Material Symbols Outlined';
                font-weight: 300;
                font-style: normal;
                font-size: 24px;
                line-height: 1;
                display: inline-block;
                white-space: nowrap;
                font-variation-settings: 'FILL' 0, 'wght' 300, 'GRAD' 0, 'opsz' 24;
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
    icon.textContent = 'door_open';

    const label = document.createElement('span');
    label.textContent = 'Leave (L)';

    btn.append(icon, label);
    btn.setAttribute('aria-keyshortcuts', 'L');
    document.body.appendChild(btn);

    // ボタンを押したときに視点ドラッグが始まらないようにする
    btn.addEventListener('mousedown', (e) => e.stopPropagation());
    let isReentry = false;

    btn.addEventListener('click', () => {
        if (isReentry) {
            window.location.reload();
            return;
        }
        btn.style.display = 'none';
        if (onLeave) onLeave();
    });

    window.addEventListener('keydown', (e) => {
        if (e.repeat || e.altKey || e.ctrlKey || e.metaKey || e.shiftKey) return;

        if (isReentry) {
            if (e.code !== 'Enter') return;
            e.preventDefault();
            btn.click();
            return;
        }

        if (getComputedStyle(btn).display === 'none') return;
        if (e.code !== 'KeyL') return;
        e.preventDefault();
        btn.click();
    });

    return {
        // Leave と同じ位置のボタンを Re-enter に切り替えて表示する
        showReentry() {
            if (isReentry) return;
            isReentry = true;
            btn.title = 'Re-enter the gallery';
            label.textContent = 'Re-enter (↵)';
            btn.setAttribute('aria-keyshortcuts', 'Enter');
            btn.style.display = 'inline-flex';
        },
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
        this.plasterImage = null;
        this.viewerImage = null;
        this.loadImages();
    }

    // Leave を押す前に読み込みを済ませておく(失敗しても描画は継続する)
    loadImages() {
        loadImage(ENDING_CONFIG.SKY_IMAGE, (img) => { this.skyImage = img; }, () => {});
        loadImage(ENDING_CONFIG.PLASTER_IMAGE, (img) => { this.plasterImage = img; }, () => {});
        loadImage(ENDING_CONFIG.VIEWER_IMAGE, (img) => { this.viewerImage = img; }, () => {});
    }

    // タイトルの時刻はエンディング開始時点にする
    prepare() {
        if (!this.titleTexture) {
            this.title = formatEndingTitle();
            this.titleTexture = this.makeTitleTexture(this.title);
        }
    }

    makeTitleTexture(text) {
        const w = 1024;
        const h = 128;
        const pg = createGraphics(w, h);
        pg.pixelDensity(1);
        pg.clear();
        pg.noStroke();
        pg.fill(43);  // #2B2B2B
        pg.textFont('monospace');
        pg.textWeight(300);
        pg.textSize(44);
        pg.textAlign(CENTER, CENTER);
        pg.text(text, w / 2, h / 2);
        return pg;
    }

    // 空・漆喰壁・額縁・タイトルを描画する(迷路より先に呼ぶ)
    draw(bounds) {
        if (!bounds) return;

        this.prepare();

        const alpha = 1;
        const layout = getEndingLayout(bounds, width / height);
        const { mazeW, padTop, frameW, frameH } = layout;
        const centerX = layout.centerX;
        const frameCenterX = layout.centerX;
        const frameCenterZ = layout.centerZ;

        const wallMarginX = Math.max(520, frameW * ENDING_CONFIG.WALL_SIDE_RATIO);
        const wallMarginTop = frameH * ENDING_CONFIG.WALL_TOP_RATIO;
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
            const skyY = wallY + wallDepth / 2 + ENDING_CONFIG.SKY_DEPTH_OFFSET;
            const visibleH = (layout.revealDistance + skyY) * layout.tanHalf * 2;
            const visibleW = visibleH * (width / height);
            const pad = ENDING_CONFIG.SKY_COVER_PAD;
            let skyW = visibleW * pad;
            let skyH = skyW / imgAspect;
            if (skyH < visibleH * pad) {
                skyH = visibleH * pad;
                skyW = skyH * imgAspect;
            }

            push();
            translate(frameCenterX, skyY, layout.revealZ);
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
            const titleZ = bounds.minZ - padTop * 0.52;

            push();
            translate(centerX, -6, titleZ);
            rotateX(Math.PI / 2);
            tint(255, 255 * alpha);
            texture(this.titleTexture);
            plane(titleW, titleH);
            noTint();
            pop();
        }

        pop();
    }

    // 男の後ろ姿。透過部分が奥を隠さないよう、最後に描画する
    drawViewer(bounds) {
        if (!bounds) return;

        const layout = getEndingLayout(bounds, width / height);
        const { fitDistance, revealDistance, tanHalf } = layout;
        const distance = lerp(fitDistance, revealDistance, ENDING_CONFIG.VIEWER_DISTANCE_RATIO);
        const halfH = (revealDistance - distance) * tanHalf;
        const halfW = halfH * (width / height);
        const img = this.viewerImage;
        const viewerH = halfH * 2 * ENDING_CONFIG.VIEWER_SCREEN_HEIGHT;
        const viewerW = viewerH * (img ? img.width / img.height : 0.4);

        push();
        noStroke();
        translate(
            layout.centerX + halfW * ENDING_CONFIG.VIEWER_SCREEN_X,
            -distance,
            layout.revealZ + halfH * ENDING_CONFIG.VIEWER_SCREEN_Y
        );
        rotateX(Math.PI / 2);
        if (img) {
            texture(img);
        } else {
            fill(...VIEWER_COLOR);  // 画像がないときの仮の板
        }
        plane(viewerW, viewerH);
        pop();
    }
}
