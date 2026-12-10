import { Artwork } from './art.js';

export const CELL_SIZE = 400;
const WALL_HEIGHT = 300;
const WALL_THICKNESS = 20;
const RADIUS = 2;            // cells kept around the player
const STEPS_PER_FRAME = 50;  // limit the work per frame
const NEWEST_RATIO = 0.7;    // 1.0 = long corridors, 0.0 = many short branches
const BRAID_CHANCE = 0.7;  // 0 = keep all dead ends, 1 = remove (almost) all
const ART_CHANCE = 0.7;  // probability that a wall surface has an artwork
const ART_CENTER_Y = 150; // center height of artworks (eye height is 160)

const DIRS = {
    N: { dx: 0,  dz: -1, opposite: 'S' },
    E: { dx: 1,  dz: 0,  opposite: 'W' },
    S: { dx: 0,  dz: 1,  opposite: 'N' },
    W: { dx: -1, dz: 0,  opposite: 'E' },
};
const DIR_NAMES = Object.keys(DIRS);

// Where the artwork goes on the inner face of the wall of "cell" in "dir".
function artPlacement(cell, dir) {
    const x0 = cell.x * CELL_SIZE;
    const z0 = cell.z * CELL_SIZE;
    const mid = CELL_SIZE / 2;
    const inner = WALL_THICKNESS / 2 + 1;  // 1 unit in front of the wall surface

    switch (dir) {
        case 'N': return { x: x0 + mid, z: z0 + inner, rotY: 0 };
        case 'S': return { x: x0 + mid, z: z0 + CELL_SIZE - inner, rotY: Math.PI };
        case 'W': return { x: x0 + inner, z: z0 + mid, rotY: Math.PI / 2 };
        case 'E': return { x: x0 + CELL_SIZE - inner, z: z0 + mid, rotY: -Math.PI / 2 };
    }
}

function keyOf(x, z) {
    return `${x},${z}`;
}

export class Maze {
    constructor() {
        // A cell that exists in this Map is "visited".
        // cell = { x, z, open: { N, E, S, W } }  (true = no wall)
        this.cells = new Map();
        this.active = [];   // cells that may still grow
        this.dormant = [];  // cells waiting for the player to come closer
        this.addCell(0, 0);
        this.artworks = new Map();  // "x,z,dir" -> Artwork or null
    }

    addCell(x, z) {
        const cell = {
            x,
            z,
            open: { N: false, E: false, S: false, W: false },
        };
        this.cells.set(keyOf(x, z), cell);
        this.active.push(cell);
        return cell;
    }

    // Returns the directions whose neighbor has not been visited yet.
    unvisitedDirs(cell) {
        return DIR_NAMES.filter((d) => {
            const nx = cell.x + DIRS[d].dx;
            const nz = cell.z + DIRS[d].dz;
            return !this.cells.has(keyOf(nx, nz));
        });
    }

    update(playerX, playerZ) {
        const cx = Math.floor(playerX / CELL_SIZE);
        const cz = Math.floor(playerZ / CELL_SIZE);

        this.wakeDormant(cx, cz);
        for (let i = 0; i < STEPS_PER_FRAME && this.active.length > 0; i++) {
            this.step(cx, cz);
        }
    }

    // Move dormant cells back to active if they can grow now.
    wakeDormant(cx, cz) {
        const stillDormant = [];
        for (const cell of this.dormant) {
            const dirs = this.unvisitedDirs(cell);
            if (dirs.length === 0) continue;  // nothing to grow anymore
            const inRange = dirs.some((d) =>
                this.isInRange(cell.x + DIRS[d].dx, cell.z + DIRS[d].dz, cx, cz)
            );
            if (inRange) {
                this.active.push(cell);
            } else {
                stillDormant.push(cell);
            }
        }
        this.dormant = stillDormant;
    }

    isInRange(x, z, cx, cz) {
        return Math.abs(x - cx) <= RADIUS && Math.abs(z - cz) <= RADIUS;
    }

    // One step of the Growing Tree algorithm.
    step(cx, cz) {
        const last = this.active.length - 1;
        const index = Math.random() < NEWEST_RATIO
            ? last
            : Math.floor(Math.random() * this.active.length);
        const cell = this.active[index];

        const unvisited = this.unvisitedDirs(cell);
        const candidates = unvisited.filter((d) =>
            this.isInRange(cell.x + DIRS[d].dx, cell.z + DIRS[d].dz, cx, cz)
        );

        if (candidates.length > 0) {
            const dir = candidates[Math.floor(Math.random() * candidates.length)];
            this.carve(cell, dir);
            return;
        }

        // Cannot grow now. Remove it from active.
        this.active.splice(index, 1);
        if (unvisited.length > 0) {
            this.dormant.push(cell);  // it may grow later
        } else {
            this.braid(cell);  // fully surrounded: try to remove the dead end
        }
    }

    // Create the neighbor cell and open the wall between the two cells.
    carve(cell, dir) {
        const { dx, dz, opposite } = DIRS[dir];
        const next = this.addCell(cell.x + dx, cell.z + dz);
        cell.open[dir] = true;
        next.open[opposite] = true;
    }

    openCount(cell) {
        return DIR_NAMES.filter((d) => cell.open[d]).length;
    }

    // Open a wall of a dead-end cell toward an existing neighbor.
    braid(cell) {
        if (this.openCount(cell) !== 1) return;
        if (Math.random() > BRAID_CHANCE) return;

        const candidates = DIR_NAMES.filter((d) => {
            if (cell.open[d]) return false;
            const nx = cell.x + DIRS[d].dx;
            const nz = cell.z + DIRS[d].dz;
            return this.cells.has(keyOf(nx, nz));
        });
        if (candidates.length === 0) return;

        const dir = candidates[Math.floor(Math.random() * candidates.length)];
        const neighbor = this.cells.get(
            keyOf(cell.x + DIRS[dir].dx, cell.z + DIRS[dir].dz)
        );
        cell.open[dir] = true;
        neighbor.open[DIRS[dir].opposite] = true;
    }

    draw(topAmount = 0) {
        this.wallShade = 255 * (1 - topAmount);
        for (const cell of this.cells.values()) {
            this.drawFloor(cell);
            this.drawWalls(cell);
        }

        // Artworks are drawn without lights, so that their colors stay true.
        noLights();
        for (const cell of this.cells.values()) {
            this.drawArt(cell);
        }
    }

    drawFloor(cell) {
        const isLight = Math.abs(cell.x + cell.z) % 2 === 0;
        fill(isLight ? 255 : 235);

        push();
        translate((cell.x + 0.5) * CELL_SIZE, 0, (cell.z + 0.5) * CELL_SIZE);
        rotateX(HALF_PI);
        plane(CELL_SIZE, CELL_SIZE);
        pop();
    }

    drawWalls(cell) {
        const x0 = cell.x * CELL_SIZE;
        const z0 = cell.z * CELL_SIZE;
        const y = -WALL_HEIGHT / 2;
        const half = CELL_SIZE / 2;
        const length = CELL_SIZE + WALL_THICKNESS;

        fill(this.wallShade);

        // Every cell draws its N and W walls.
        // E and S walls are drawn only if the neighbor does not exist yet,
        // because an existing neighbor draws the same wall as its W / N wall.
        if (!cell.open.N) {
            this.drawBox(x0 + half, y, z0, length, WALL_THICKNESS);
        }
        if (!cell.open.W) {
            this.drawBox(x0, y, z0 + half, WALL_THICKNESS, length);
        }
        if (!cell.open.E && !this.cells.has(keyOf(cell.x + 1, cell.z))) {
            this.drawBox(x0 + CELL_SIZE, y, z0 + half, WALL_THICKNESS, length);
        }
        if (!cell.open.S && !this.cells.has(keyOf(cell.x, cell.z + 1))) {
            this.drawBox(x0 + half, y, z0 + CELL_SIZE, length, WALL_THICKNESS);
        }
    }

    drawBox(x, y, z, sizeX, sizeZ) {
        push();
        translate(x, y, z);
        box(sizeX, WALL_HEIGHT, sizeZ);
        pop();
    }

    // Returns the bounding box of all cells, in world units.
    getBounds() {
        let minX = Infinity, maxX = -Infinity;
        let minZ = Infinity, maxZ = -Infinity;
        for (const cell of this.cells.values()) {
            minX = Math.min(minX, cell.x);
            maxX = Math.max(maxX, cell.x);
            minZ = Math.min(minZ, cell.z);
            maxZ = Math.max(maxZ, cell.z);
        }
        return {
            minX: minX * CELL_SIZE,
            maxX: (maxX + 1) * CELL_SIZE,
            minZ: minZ * CELL_SIZE,
            maxZ: (maxZ + 1) * CELL_SIZE,
        };
    }

    // Decide once (and remember) whether this wall surface has an artwork.
    artFor(cell, dir) {
        const key = `${cell.x},${cell.z},${dir}`;
        if (!this.artworks.has(key)) {
            this.artworks.set(key, Math.random() < ART_CHANCE ? new Artwork() : null);
        }
        return this.artworks.get(key);
    }

    drawArt(cell) {
        for (const dir of DIR_NAMES) {
            if (cell.open[dir]) continue;  // no wall here

            // Skip walls whose neighbor does not exist yet:
            // the wall may be removed when the maze grows.
            const nx = cell.x + DIRS[dir].dx;
            const nz = cell.z + DIRS[dir].dz;
            if (!this.cells.has(keyOf(nx, nz))) continue;

            const art = this.artFor(cell, dir);
            if (art === null) continue;

            const place = artPlacement(cell, dir);
            push();
            translate(place.x, -ART_CENTER_Y, place.z);
            rotateY(place.rotY);
            texture(art.texture);
            plane(art.w, art.h);
            pop();
        }
    }

    // Returns axis-aligned wall boxes in XZ around world position (px, pz).
    getWallCollidersAround(px, pz, margin = CELL_SIZE * 1.5) {
        const minCx = Math.floor((px - margin) / CELL_SIZE);
        const maxCx = Math.floor((px + margin) / CELL_SIZE);
        const minCz = Math.floor((pz - margin) / CELL_SIZE);
        const maxCz = Math.floor((pz + margin) / CELL_SIZE);

        const halfT = WALL_THICKNESS / 2;
        const halfC = CELL_SIZE / 2;
        const len = CELL_SIZE + WALL_THICKNESS;
        const halfLen = len / 2;
        const boxes = [];

        const pushBox = (cxWorld, czWorld, sx, sz) => {
            boxes.push({
                minX: cxWorld - sx / 2,
                maxX: cxWorld + sx / 2,
                minZ: czWorld - sz / 2,
                maxZ: czWorld + sz / 2,
            });
        };

        for (let cz = minCz; cz <= maxCz; cz++) {
            for (let cx = minCx; cx <= maxCx; cx++) {
                const cell = this.cells.get(keyOf(cx, cz));
                if (!cell) continue;

                const x0 = cx * CELL_SIZE;
                const z0 = cz * CELL_SIZE;

                if (!cell.open.N) {
                    pushBox(x0 + halfC, z0, len, WALL_THICKNESS);
                }
                if (!cell.open.W) {
                    pushBox(x0, z0 + halfC, WALL_THICKNESS, len);
                }
                if (!cell.open.E && !this.cells.has(keyOf(cx + 1, cz))) {
                    pushBox(x0 + CELL_SIZE, z0 + halfC, WALL_THICKNESS, len);
                }
                if (!cell.open.S && !this.cells.has(keyOf(cx, cz + 1))) {
                    pushBox(x0 + halfC, z0 + CELL_SIZE, len, WALL_THICKNESS);
                }
            }
        }

        // Prevent unused warning if needed; halfT/halfLen kept for clarity.
        void halfT;
        void halfLen;
        return boxes;
    }
}
