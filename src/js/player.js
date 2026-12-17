import { CELL_SIZE } from './maze.js';

const EYE_HEIGHT = 160;          // y = -EYE_HEIGHT
const MOVE_SPEED = 500;          // units per second
const PLAYER_RADIUS = 35;        // collision radius in world units
const MOUSE_SENSITIVITY = 0.002;
const TOP_DURATION = 1.5;        // seconds for phase 1: first-person -> ortho top view
const ENDING_HOLD = 0.6;         // pause on full maze before pulling back
const PULLBACK_DURATION = 3.0;   // seconds for phase 2: pull back in -y direction
const SPAWN_SPIN_DURATION = 4;   // seconds for the initial 360-degree look-around
const FOV = Math.PI / 3;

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
        // Spawn at the center of the 3x3 open room ((0,0)..(2,2)).
        this.x = CELL_SIZE * 1.5;
        this.z = CELL_SIZE * 1.5;
        this.baseYaw = 0;
        this.yaw = this.baseYaw;  // 0: looking toward -z
        this.pitch = 0;           // positive = looking down
        this.keys = new Set();

        this.endingActive = false;
        this.endingElapsed = 0;
        this.topProgress = 0;      // 0 = first person, 1 = bird's-eye view
        this.pullbackProgress = 0; // 0 = maze fits screen, 1 = pulled back gallery reveal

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
        dt = Math.min(dt, 0.1);  // avoid a huge jump after a tab switch

        if (this.endingActive) {
            this.keys.clear();
            this.dragging = false;
            this.endingElapsed += dt;

            // Phase 1: lift into ortho bird's-eye view
            this.topProgress = Math.min(1, this.endingElapsed / TOP_DURATION);

            // Phase 2: pull back in -y direction to reveal the framed maze & viewer
            const pullbackStart = TOP_DURATION + ENDING_HOLD;
            if (this.endingElapsed > pullbackStart) {
                const rawP = Math.min(1, (this.endingElapsed - pullbackStart) / PULLBACK_DURATION);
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

        // Movement is horizontal only, so pitch is ignored here.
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

        // Normalize so that diagonal movement is not faster.
        const length = Math.hypot(moveX, moveZ);
        if (length > 0) {
            this.x += (moveX / length) * MOVE_SPEED * dt;
            this.z += (moveZ / length) * MOVE_SPEED * dt;
        }

        this.resolveCollisions(colliders);
    }

    // bounds can be null while topProgress is 0.
    applyCamera(bounds) {
        const p = this.topProgress;
        const t = p * p * (3 - 2 * p);  // smoothstep: slow start, slow end

        // First-person eye and target.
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

        // Top-view geometry.
        const margin = 200;
        const centerX = (bounds.minX + bounds.maxX) / 2;
        const centerZ = (bounds.minZ + bounds.maxZ) / 2;
        const sizeX = bounds.maxX - bounds.minX + margin * 2;
        const sizeZ = bounds.maxZ - bounds.minZ + margin * 2;
        const aspect = width / height;
        const baseHalfH = Math.max(sizeZ, sizeX / aspect) / 2;
        const baseHeight3d = baseHalfH / Math.tan(FOV / 2);

        // Phase 2: 引きの演出(y軸マイナス方向へ引いて額縁・タイトル・男の後ろ姿を見せる)
        const pb = this.pullbackProgress;
        const revealHalfH = baseHalfH * 1.95;
        const targetHalfH = lerp(baseHalfH, revealHalfH, pb);
        const startHalfH = Math.min(baseHalfH, CELL_SIZE * 0.75);

        // 平行投影では距離で見え方の大きさが変わらないため、farクリップを超えない高さに抑える
        const eyeHeightY = Math.max(2000, baseHeight3d);
        const clipDepth = Math.max(50000, eyeHeightY * 2.5);

        // 1. 先にカメラを ortho() に切り替える
        const currentHalfH = lerp(startHalfH, targetHalfH, t);
        const currentHalfW = currentHalfH * aspect;
        ortho(-currentHalfW, currentHalfW, -currentHalfH, currentHalfH, -clipDepth, clipDepth);

        // 2. アニメーションで上(y軸マイナス方向)まで持っていく
        const targetOffsetZ = lerp(0, (bounds.maxZ - bounds.minZ) * 0.14, pb);
        const topEye = [centerX, -eyeHeightY, centerZ + targetOffsetZ];
        const topTarget = [centerX, 0, centerZ + targetOffsetZ];

        const ex = lerp(fpEye[0], topEye[0], t);
        const ey = lerp(fpEye[1], topEye[1], t);
        const ez = lerp(fpEye[2], topEye[2], t);
        const tx = lerp(fpTarget[0], topTarget[0], t);
        const ty = lerp(fpTarget[1], topTarget[1], t);
        const tz = lerp(fpTarget[2], topTarget[2], t);

        const uy = 1 - t;
        const uz = t;
        const ulen = Math.hypot(uy, uz);

        camera(ex, ey, ez, tx, ty, tz, 0, uy / ulen, uz / ulen);
    }
}