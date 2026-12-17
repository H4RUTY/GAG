import { CELL_SIZE } from './maze.js';

const EYE_HEIGHT = 160;          // y = -EYE_HEIGHT
const MOVE_SPEED = 500;          // units per second
const PLAYER_RADIUS = 35;        // collision radius in world units
const MOUSE_SENSITIVITY = 0.002;
const TOP_DURATION = 1.5;        // seconds for the camera transition
const SPAWN_SPIN_DURATION = 4;   // seconds for the initial 360-degree look-around
const FOV = Math.PI / 3;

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
        this.topView = false;
        this.topProgress = 0;     // 0 = first person, 1 = top view

        this.spawnSpinElapsed = 0;
        this.spawnSpinActive = true;

        window.addEventListener('keydown', (e) => {
            if (this.spawnSpinActive) return;
            this.keys.add(e.code);
            if (e.code === 'KeyT' && !e.repeat) {
                this.topView = !this.topView;
            }
        });

        window.addEventListener('keyup', (e) => {
            if (this.spawnSpinActive) {
                this.keys.delete(e.code);
                return;
            }
            this.keys.delete(e.code);
        });

        this.dragging = false;

        window.addEventListener('mousedown', () => {
            if (this.spawnSpinActive) return;
            this.dragging = true;
        });
        window.addEventListener('mouseup', () => { this.dragging = false; });

        document.addEventListener('mousemove', (e) => {
            if (this.spawnSpinActive) return;
            if (!this.dragging) return;
            this.yaw -= e.movementX * MOUSE_SENSITIVITY;
            this.pitch -= e.movementY * MOUSE_SENSITIVITY;
            const limit = Math.PI / 2 - 0.01;
            this.pitch = Math.max(-limit, Math.min(limit, this.pitch));
        });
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

        if (this.spawnSpinActive) {
            this.keys.clear();
            this.dragging = false;
            this.topView = false;
            this.updateSpawnSpin(dt);
            this.resolveCollisions(colliders);
            return;
        }

        const target = this.topView ? 1 : 0;
        const step = dt / TOP_DURATION;
        if (this.topProgress < target) {
            this.topProgress = Math.min(target, this.topProgress + step);
        } else if (this.topProgress > target) {
            this.topProgress = Math.max(target, this.topProgress - step);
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

        if (!this.topView) {
            this.resolveCollisions(colliders);
        }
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
        const halfH = Math.max(sizeZ, sizeX / aspect) / 2;
        const height3d = halfH / Math.tan(FOV / 2);

        // 1. 先にカメラを ortho() に切り替える
        const startHalfH = Math.min(halfH, CELL_SIZE * 0.75);
        const currentHalfH = lerp(startHalfH, halfH, t);
        const currentHalfW = currentHalfH * aspect;
        ortho(-currentHalfW, currentHalfW, -currentHalfH, currentHalfH, -20000, 20000);

        // 2. アニメーションで上まで持っていく
        const topEye = [centerX, -height3d, centerZ];
        const topTarget = [centerX, 0, centerZ];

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