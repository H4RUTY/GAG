const EYE_HEIGHT = 160;   // y = -EYE_HEIGHT
const MOVE_SPEED = 400;   // units per second
const MOUSE_SENSITIVITY = 0.002;

export class Player {
    constructor() {
        this.x = 0;
        this.z = 0;
        this.yaw = 0;     // 0: looking toward -z
        this.pitch = 0;   // positive = looking down
        this.keys = new Set();

        window.addEventListener('keydown', (e) => this.keys.add(e.code));
        window.addEventListener('keyup', (e) => this.keys.delete(e.code));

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

    applyCamera() {
        const eyeY = -EYE_HEIGHT;
        const lookX = Math.cos(this.pitch) * Math.sin(this.yaw);
        const lookY = Math.sin(this.pitch);
        const lookZ = -Math.cos(this.pitch) * Math.cos(this.yaw);

        perspective(PI / 3, width / height, 1, 5000);
        camera(
            this.x, eyeY, this.z,                          // eye
            this.x + lookX, eyeY + lookY, this.z + lookZ,  // target
            0, 1, 0                                        // up
        );
    }
}
