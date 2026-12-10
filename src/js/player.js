import { CELL_SIZE } from './maze.js';

const EYE_HEIGHT = 160;   // y = -EYE_HEIGHT
const MOVE_SPEED = 400;   // units per second
const MOUSE_SENSITIVITY = 0.002;

export class Player {
    constructor() {
        this.x = CELL_SIZE / 2;
        this.z = CELL_SIZE / 2;
        this.yaw = 0;     // 0: looking toward -z
        this.pitch = 0;   // positive = looking down
        this.keys = new Set();
        this.topView = false;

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

    applyCamera(bounds) {
        if (this.topView) {
            this.applyTopCamera(bounds);
        } else {
            this.applyFirstPersonCamera();
        }
    }

    applyFirstPersonCamera() {
        const eyeY = -EYE_HEIGHT;
        const lookX = Math.cos(this.pitch) * Math.sin(this.yaw);
        const lookY = Math.sin(this.pitch);
        const lookZ = -Math.cos(this.pitch) * Math.cos(this.yaw);

        perspective(PI / 3, width / height, 1, 5000);
        camera(
            this.x, eyeY, this.z,
            this.x + lookX, eyeY + lookY, this.z + lookZ,
            0, 1, 0
        );
    }

    applyTopCamera(bounds) {
        const margin = 200;
        const centerX = (bounds.minX + bounds.maxX) / 2;
        const centerZ = (bounds.minZ + bounds.maxZ) / 2;
        const sizeX = bounds.maxX - bounds.minX + margin * 2;
        const sizeZ = bounds.maxZ - bounds.minZ + margin * 2;

        // Fit the whole maze in the window, keeping the aspect ratio.
        const aspect = width / height;
        const halfH = Math.max(sizeZ, sizeX / aspect) / 2;
        const halfW = halfH * aspect;

        ortho(-halfW, halfW, -halfH, halfH, 1, 6000);
        camera(
            centerX, -3000, centerZ,  // above the center of the maze
            centerX, 0, centerZ,
            0, 0, 1
        );
    }
}
