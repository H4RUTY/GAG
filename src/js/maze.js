export const CELL_SIZE = 400;
const RADIUS = 6;  // how many cells around the player are kept

export class Maze {
    constructor() {
        // Key: "x,z" (cell coordinates), value: cell data.
        // Later, walls and artworks will be stored here.
        this.cells = new Map();
    }

    // Create the cells around the player if they do not exist yet.
    update(playerX, playerZ) {
        const cx = Math.floor(playerX / CELL_SIZE);
        const cz = Math.floor(playerZ / CELL_SIZE);

        for (let x = cx - RADIUS; x <= cx + RADIUS; x++) {
            for (let z = cz - RADIUS; z <= cz + RADIUS; z++) {
                const key = `${x},${z}`;
                if (!this.cells.has(key)) {
                    this.cells.set(key, { x, z });
                }
            }
        }
    }

    draw() {
        for (const cell of this.cells.values()) {
            // Checkerboard, only to see the movement clearly for now.
            const isLight = Math.abs(cell.x + cell.z) % 2 === 0;
            fill(isLight ? 255 : 235);

            push();
            translate((cell.x + 0.5) * CELL_SIZE, 0, (cell.z + 0.5) * CELL_SIZE);
            rotateX(HALF_PI);  // plane() is in the XY plane, so lay it flat
            plane(CELL_SIZE, CELL_SIZE);
            pop();
        }
    }
}
