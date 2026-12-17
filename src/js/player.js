import { MAZE_CONFIG, PLAYER_CONFIG, ENDING_CONFIG } from './config.js';
import { getEndingLayout } from './ending.js';

const { CELL_SIZE } = MAZE_CONFIG;
const {
    EYE_HEIGHT,
    MOVE_SPEED,
    RADIUS: PLAYER_RADIUS,
    MOUSE_SENSITIVITY,
    SPAWN_SPIN_DURATION,
    FOV,
} = PLAYER_CONFIG;

function easeInOutCubic(t) {
    return t < 0.5
        ? 4 * t * t * t
        : 1 - Math.pow(-2 * t + 2, 3) / 2;
}

function easeOutQuint(t) {
    return 1 - Math.pow(1 - t, 3);
}

export class Player {
    constructor() {
        // 3x3の開放された開始部屋の中央にスポーン
        this.x = CELL_SIZE * 1.5;
        this.z = CELL_SIZE * 1.5;
        this.baseYaw = 0;
        this.yaw = this.baseYaw;  // 0なら -z方向を向く
        this.pitch = 0;           // 正の値なら下を向く
        this.keys = new Set();

        this.endingActive = false;
        this.endingElapsed = 0;
        this.topProgress = 0;      // 0 = 一人称, 1 = 鳥瞰図
        this.pullbackProgress = 0; // 0 = 迷路が画面に収まる位置, 1 = 引いたギャラリー全景

        this.spawnSpinElapsed = 0;
        this.spawnSpinActive = true;

        window.addEventListener('keydown', (e) => {
            if (this.spawnSpinActive || this.endingActive) return;
            this.keys.add(e.code);
        });

        window.addEventListener('keyup', (e) => {
            this.keys.delete(e.code);
        });

        this.dragging = false;

        window.addEventListener('mousedown', () => {
            if (this.spawnSpinActive || this.endingActive) return;
            this.dragging = true;
        });
        window.addEventListener('mouseup', () => { this.dragging = false; });

        document.addEventListener('mousemove', (e) => {
            if (this.spawnSpinActive || this.endingActive) return;
            if (!this.dragging) return;
            this.yaw -= e.movementX * MOUSE_SENSITIVITY;
            this.pitch -= e.movementY * MOUSE_SENSITIVITY;
            const limit = Math.PI / 2 - 0.01;
            this.pitch = Math.max(-limit, Math.min(limit, this.pitch));
        });
    }

    startEnding() {
        if (this.endingActive) return;
        this.endingActive = true;
        this.endingElapsed = 0;
        this.keys.clear();
        this.dragging = false;
        this.spawnSpinActive = false;
    }

    updateSpawnSpin(dt) {
        if (!this.spawnSpinActive) return;

        this.spawnSpinElapsed += dt;
        const rawT = Math.min(1, this.spawnSpinElapsed / SPAWN_SPIN_DURATION);
        const easedT = easeOutQuint(rawT);

        this.yaw = this.baseYaw + easedT * Math.PI * 2;

        if (rawT >= 1) {
            this.spawnSpinActive = false;
            this.yaw = this.baseYaw;
            this.pitch = 0;
        }
    }

    resolveCollisions(colliders) {
        if (!colliders || colliders.length === 0) return;

        for (const box of colliders) {
            const closestX = Math.max(box.minX, Math.min(this.x, box.maxX));
            const closestZ = Math.max(box.minZ, Math.min(this.z, box.maxZ));

            const dx = this.x - closestX;
            const dz = this.z - closestZ;
            const distSq = dx * dx + dz * dz;

            if (distSq < PLAYER_RADIUS * PLAYER_RADIUS) {
                const dist = Math.sqrt(distSq);
                if (dist > 1e-6) {
                    const overlap = PLAYER_RADIUS - dist;
                    this.x += (dx / dist) * overlap;
                    this.z += (dz / dist) * overlap;
                } else {
                    const penLeft = Math.abs(this.x - box.minX);
                    const penRight = Math.abs(box.maxX - this.x);
                    const penTop = Math.abs(this.z - box.minZ);
                    const penBottom = Math.abs(box.maxZ - this.z);
                    const minPen = Math.min(penLeft, penRight, penTop, penBottom);

                    if (minPen === penLeft) this.x = box.minX - PLAYER_RADIUS;
                    else if (minPen === penRight) this.x = box.maxX + PLAYER_RADIUS;
                    else if (minPen === penTop) this.z = box.minZ - PLAYER_RADIUS;
                    else this.z = box.maxZ + PLAYER_RADIUS;
                }
            }
        }
    }

    update(dt, colliders = []) {
        dt = Math.min(dt, 0.1);  // タブ切り替え後の時間ジャンプを防ぐ

        if (this.endingActive) {
            this.keys.clear();
            this.dragging = false;
            this.endingElapsed += dt;

            // フェーズ1: カメラを上に移動し、鳥瞰図へ補間する
            this.topProgress = Math.min(1, this.endingElapsed / ENDING_CONFIG.TOP_DURATION);

            // フェーズ2: -y方向へ引いて、額縁内の迷路と鑑賞者を見せる
            const pullbackStart = ENDING_CONFIG.TOP_DURATION + ENDING_CONFIG.HOLD_DURATION;
            if (this.endingElapsed > pullbackStart) {
                const rawP = Math.min(1, (this.endingElapsed - pullbackStart) / ENDING_CONFIG.PULLBACK_DURATION);
                this.pullbackProgress = easeInOutCubic(rawP);
            }
            return;
        }

        if (this.spawnSpinActive) {
            this.keys.clear();
            this.dragging = false;
            this.updateSpawnSpin(dt);
            this.resolveCollisions(colliders);
            return;
        }

        // 水平移動のみで、pitchは移動には使用しない。
        const forwardX = Math.sin(this.yaw);
        const forwardZ = -Math.cos(this.yaw);
        const rightX = Math.cos(this.yaw);
        const rightZ = Math.sin(this.yaw);

        let moveX = 0;
        let moveZ = 0;
        if (this.keys.has('KeyW')) { moveX += forwardX; moveZ += forwardZ; }
        if (this.keys.has('KeyS')) { moveX -= forwardX; moveZ -= forwardZ; }
        if (this.keys.has('KeyD')) { moveX += rightX;   moveZ += rightZ; }
        if (this.keys.has('KeyA')) { moveX -= rightX;   moveZ -= rightZ; }

        // 斜め移動でも速くならないよう正規化する。
        const length = Math.hypot(moveX, moveZ);
        if (length > 0) {
            this.x += (moveX / length) * MOVE_SPEED * dt;
            this.z += (moveZ / length) * MOVE_SPEED * dt;
        }

        this.resolveCollisions(colliders);
    }

    // topProgressが0の間はboundsがnullになることがある。
    applyCamera(bounds) {
        const p = this.topProgress;
        const t = p * p * (3 - 2 * p);  // スムーズステップ: 開始と終了を緩やかにする

        // 一人称視点の視点位置と注視点
        const eyeY = -EYE_HEIGHT;
        const lookX = Math.cos(this.pitch) * Math.sin(this.yaw);
        const lookY = Math.sin(this.pitch);
        const lookZ = -Math.cos(this.pitch) * Math.cos(this.yaw);
        const fpEye = [this.x, eyeY, this.z];
        const fpTarget = [this.x + lookX, eyeY + lookY, this.z + lookZ];

        if (t === 0 || !bounds) {
            perspective(FOV, width / height, 1, 20000);
            camera(...fpEye, ...fpTarget, 0, 1, 0);
            return;
        }

        const layout = getEndingLayout(bounds, width / height);
        const pb = this.pullbackProgress;  // 3. さらに引く

        // 透視投影のまま -y 方向へ引く(カメラより手前側にある男は映らない)
        const distance = lerp(layout.fitDistance, layout.revealDistance, pb);
        const targetZ = lerp(layout.centerZ, layout.revealZ, pb);

        const ex = lerp(fpEye[0], layout.centerX, t);
        const ey = lerp(fpEye[1], -distance, t);
        const ez = lerp(fpEye[2], targetZ, t);
        const tx = lerp(fpTarget[0], layout.centerX, t);
        const ty = lerp(fpTarget[1], 0, t);
        const tz = lerp(fpTarget[2], targetZ, t);

        const uy = 1 - t;
        const uz = t;
        const ulen = Math.hypot(uy, uz);

        // near を高さに応じて大きくし、遠景のちらつき(Z-fighting)を防ぐ
        const near = Math.max(1, (-ey - 400) * 0.1);
        const far = layout.revealDistance + ENDING_CONFIG.SKY_DEPTH_OFFSET + 20000;
        perspective(lerp(FOV, ENDING_CONFIG.END_FOV, t), width / height, near, far);
        camera(ex, ey, ez, tx, ty, tz, 0, uy / ulen, uz / ulen);
    }
}
