import { CELL_SIZE } from './maze.js';

const EYE_HEIGHT = 160;   // y = -EYE_HEIGHT
const MOVE_SPEED = 500;   // units per second
const MOUSE_SENSITIVITY = 0.002;
const TOP_DURATION = 1.5;  // seconds for the camera transition
const FOV = Math.PI / 3;
const PLAYER_RADIUS = 35;  // collision radius in world units

export class Player {
    constructor() {
        this.x = CELL_SIZE / 2;
        this.z = CELL_SIZE / 2;
        this.yaw = 0;     // 0: looking toward -z
        this.pitch = 0;   // positive = looking down
        this.keys = new Set();
        this.topView = false;
        this.topProgress = 0;  // 0 = first person, 1 = top view

        window.addEventListener('keydown', (e) => this.keys.add(e.code));
        window.addEventListener('keyup', (e) => this.keys.delete(e.code));

        window.addEventListener('keydown', (e) => {
            if (e.code === 'KeyT' && !e.repeat) {
                this.topView = !this.topView;
            }
        });

        this.dragging = false;

        window.addEventListener('mousedown', () => { this.dragging = true; });
        window.addEventListener('mouseup', () => { this.dragging = false; });

        document.addEventListener('mousemove', (e) => {
            if (!this.dragging) return;
            this.yaw -= e.movementX * MOUSE_SENSITIVITY;
            this.pitch -= e.movementY * MOUSE_SENSITIVITY;
            const limit = Math.PI / 2 - 0.01;
            this.pitch = Math.max(-limit, Math.min(limit, this.pitch));
        });
    }

    update(dt) {
        dt = Math.min(dt, 0.1);  // avoid a huge jump after a tab switch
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

        perspective(FOV, width / height, 1, 20000);

        if (t === 0 || !bounds) {
            camera(...fpEye, ...fpTarget, 0, 1, 0);
            return;
        }

        // Top-view eye and target.
        const margin = 200;
        const centerX = (bounds.minX + bounds.maxX) / 2;
        const centerZ = (bounds.minZ + bounds.maxZ) / 2;
        const sizeX = bounds.maxX - bounds.minX + margin * 2;
        const sizeZ = bounds.maxZ - bounds.minZ + margin * 2;
        const aspect = width / height;
        const halfH = Math.max(sizeZ, sizeX / aspect) / 2;
        const height3d = halfH / Math.tan(FOV / 2);  // distance that fits the maze

        const topEye = [centerX, -height3d, centerZ];
        const topTarget = [centerX, 0, centerZ];

        // Interpolate everything. The up vector goes from (0,1,0) to (0,0,1).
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

    resolveCollisions(colliders) {
        if (!colliders || colliders.length === 0) return;

        for (const box of colliders) {
            // Closest point on the AABB to the player circle center (this.x, this.z).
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
                    // Fallback if center is inside the box: push out along shallowest axis.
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
}
