import { Artwork } from './art.js';

export const CELL_SIZE = 500;

const WALL_HEIGHT = 300;
const WALL_THICKNESS = 20;
const RADIUS = 2;
const STEPS_PER_FRAME = 50;
const NEWEST_RATIO = 0.7;
const BRAID_CHANCE = 0.7;
const ART_CHANCE = 0.7;
const ART_CENTER_Y = 150;
const TARGET_HALF_ANGLE = 45; // ボタンの対象にする視野(左右それぞれの角度)

// 対象の絵の下で光る灯り
const LAMP_COLOR = [0, 110, 255];
const LAMP_HEIGHT = 25;      // 床からの高さ

// 床のテクスチャ(パスは index.html からの相対指定)
const FLOOR_IMAGE_PATH = 'img/concrete.jpg';
const FLOOR_TILES = 4;       // 1マスに FLOOR_TILES × FLOOR_TILES 枚貼る

// 軽量化の設定(単位はマス数)
const DRAW_RADIUS = 4;       // 床と壁を描く範囲
const ART_LOAD_RADIUS = 2;   // 絵を作って表示する範囲
const ART_KEEP_RADIUS = 3;   // これより遠い絵の画像は破棄する

// 天井の格子
const BEAM_WIDTH = 10;       // 格子1本の幅
const BEAM_HEIGHT = 50;      // 格子1本の高さ
const BEAM_PITCH = 200;      // 格子の間隔

// 光の表現
const SUN_SLOPE_X = -0.3;    // 1下がるごとに x 方向へずれる量
const SUN_SLOPE_Z = -0.5;    // 1下がるごとに z 方向へずれる量
const SHADOW_ALPHA = 55;     // 床に落ちる影の濃さ(0〜255)
const SHAFT_ALPHA = 40;      // 差し込む光の強さ(0〜255)

const DIRS = {
    N: { dx: 0, dz: -1, opposite: 'S' },
    E: { dx: 1, dz: 0, opposite: 'W' },
    S: { dx: 0, dz: 1, opposite: 'N' },
    W: { dx: -1, dz: 0, opposite: 'E' },
};

const DIR_NAMES = Object.keys(DIRS);

function artPlacement(cell, dir) {
    const x0 = cell.x * CELL_SIZE;
    const z0 = cell.z * CELL_SIZE;
    const mid = CELL_SIZE / 2;
    const inner = WALL_THICKNESS / 2 + 1;

    switch (dir) {
        case 'N':
            return {
                x: x0 + mid,
                z: z0 + inner,
                rotY: 0
            };

        case 'S':
            return {
                x: x0 + mid,
                z: z0 + CELL_SIZE - inner,
                rotY: Math.PI
            };

        case 'W':
            return {
                x: x0 + inner,
                z: z0 + mid,
                rotY: Math.PI / 2
            };

        case 'E':
            return {
                x: x0 + CELL_SIZE - inner,
                z: z0 + mid,
                rotY: -Math.PI / 2
            };
    }
}

function keyOf(x, z) {
    return `${x},${z}`;
}

export class Maze {
    constructor() {
        this.cells = new Map();
        this.active = [];
        this.dormant = [];

        this.artworks = new Map();
        this.placedArts = [];
        this.loadedArts = new Map();  // Artwork -> { cell, x, z }

        this.centerX = null;
        this.centerZ = null;

        // 読み込みが終わるまでは null(その間は無地の床を描く)
        this.floorImage = null;
        loadImage(FLOOR_IMAGE_PATH, (img) => {
            this.floorImage = img;
        });

        this.glowTexture = this.createGlowTexture();

        this.initSpawnRoom();
    }

    initSpawnRoom() {
        const size = 3;
        const grid = [];

        for (let z = 0; z < size; z++) {
            const row = [];

            for (let x = 0; x < size; x++) {
                row.push(this.addCell(x, z));
            }

            grid.push(row);
        }

        for (let z = 0; z < size; z++) {
            for (let x = 0; x < size; x++) {
                if (x + 1 < size) {
                    grid[z][x].open.E = true;
                    grid[z][x + 1].open.W = true;
                }

                if (z + 1 < size) {
                    grid[z][x].open.S = true;
                    grid[z + 1][x].open.N = true;
                }
            }
        }
    }

    addCell(x, z) {
        const cell = {
            x,
            z,
            open: {
                N: false,
                E: false,
                S: false,
                W: false
            }
        };

        this.cells.set(keyOf(x, z), cell);
        this.active.push(cell);

        return cell;
    }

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

        // 休眠中のマスは、プレイヤーが別のマスに移ったときだけ調べる
        if (cx !== this.centerX || cz !== this.centerZ) {
            this.centerX = cx;
            this.centerZ = cz;
            this.wakeDormant(cx, cz);
        }

        for (
            let i = 0;
            i < STEPS_PER_FRAME && this.active.length > 0;
            i++
        ) {
            this.step(cx, cz);
        }

        this.updateArtResources(playerX, playerZ);
    }

    cellsWithin(radius) {
        const result = [];

        for (let z = this.centerZ - radius; z <= this.centerZ + radius; z++) {
            for (let x = this.centerX - radius; x <= this.centerX + radius; x++) {
                const cell = this.cells.get(keyOf(x, z));

                if (cell) result.push(cell);
            }
        }

        return result;
    }

    // そのマスの壁に掛かっている絵の一覧
    artsOn(cell) {
        const result = [];

        for (const dir of DIR_NAMES) {
            if (cell.open[dir]) continue;

            const nx = cell.x + DIRS[dir].dx;
            const nz = cell.z + DIRS[dir].dz;

            if (!this.cells.has(keyOf(nx, nz))) continue;

            const art = this.artFor(cell, dir);

            if (art !== null) result.push({ art, dir });
        }

        return result;
    }

    updateArtResources(playerX, playerZ) {
        // 遠くの絵を破棄する
        for (const [art, { cell, x, z }] of this.loadedArts) {
            // 描く順番を決めるための距離
            art.priority = Math.hypot(x - playerX, z - playerZ);

            const distance = Math.max(
                Math.abs(cell.x - this.centerX),
                Math.abs(cell.z - this.centerZ)
            );

            if (distance > ART_KEEP_RADIUS) {
                art.unload();
                this.loadedArts.delete(art);
            }
        }

        // 近いマスから順に、1フレームにつき1枚だけ作る
        const distanceSq = (cell) =>
            (cell.x - this.centerX) ** 2 + (cell.z - this.centerZ) ** 2;

        const nearby = this.cellsWithin(ART_LOAD_RADIUS)
            .sort((a, b) => distanceSq(a) - distanceSq(b));

        for (const cell of nearby) {
            for (const { art, dir } of this.artsOn(cell)) {
                if (art.isLoaded) continue;

                const { x, z } = artPlacement(cell, dir);

                art.priority = Math.hypot(x - playerX, z - playerZ);
                art.load();
                this.loadedArts.set(art, { cell, x, z });
                return;
            }
        }
    }

    wakeDormant(cx, cz) {
        const stillDormant = [];

        for (const cell of this.dormant) {
            const dirs = this.unvisitedDirs(cell);

            if (dirs.length === 0) continue;

            const inRange = dirs.some((d) =>
                this.isInRange(
                    cell.x + DIRS[d].dx,
                    cell.z + DIRS[d].dz,
                    cx,
                    cz
                )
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
        return (
            Math.abs(x - cx) <= RADIUS &&
            Math.abs(z - cz) <= RADIUS
        );
    }

    step(cx, cz) {
        const last = this.active.length - 1;

        const index = Math.random() < NEWEST_RATIO
            ? last
            : Math.floor(Math.random() * this.active.length);

        const cell = this.active[index];

        const unvisited = this.unvisitedDirs(cell);

        const candidates = unvisited.filter((d) =>
            this.isInRange(
                cell.x + DIRS[d].dx,
                cell.z + DIRS[d].dz,
                cx,
                cz
            )
        );

        if (candidates.length > 0) {
            const dir = candidates[
                Math.floor(Math.random() * candidates.length)
            ];

            this.carve(cell, dir);
            return;
        }

        this.active.splice(index, 1);

        if (unvisited.length > 0) {
            this.dormant.push(cell);
        } else {
            this.braid(cell);
        }
    }

    carve(cell, dir) {
        const { dx, dz, opposite } = DIRS[dir];

        const next = this.addCell(
            cell.x + dx,
            cell.z + dz
        );

        cell.open[dir] = true;
        next.open[opposite] = true;
    }

    openCount(cell) {
        return DIR_NAMES.filter((d) => cell.open[d]).length;
    }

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

        const dir = candidates[
            Math.floor(Math.random() * candidates.length)
        ];

        const neighbor = this.cells.get(
            keyOf(
                cell.x + DIRS[dir].dx,
                cell.z + DIRS[dir].dz
            )
        );

        cell.open[dir] = true;
        neighbor.open[DIRS[dir].opposite] = true;
    }

    getWallCollidersAround(
        px,
        pz,
        margin = CELL_SIZE * 1.5
    ) {
        const minCx = Math.floor((px - margin) / CELL_SIZE);
        const maxCx = Math.floor((px + margin) / CELL_SIZE);

        const minCz = Math.floor((pz - margin) / CELL_SIZE);
        const maxCz = Math.floor((pz + margin) / CELL_SIZE);

        const halfC = CELL_SIZE / 2;
        const len = CELL_SIZE + WALL_THICKNESS;

        const boxes = [];

        const pushBox = (cxWorld, czWorld, sx, sz) => {
            boxes.push({
                minX: cxWorld - sx / 2,
                maxX: cxWorld + sx / 2,
                minZ: czWorld - sz / 2,
                maxZ: czWorld + sz / 2
            });
        };

        for (let cz = minCz; cz <= maxCz; cz++) {
            for (let cx = minCx; cx <= maxCx; cx++) {
                const cell = this.cells.get(keyOf(cx, cz));

                if (!cell) continue;

                const x0 = cx * CELL_SIZE;
                const z0 = cz * CELL_SIZE;

                if (!cell.open.N) {
                    pushBox(
                        x0 + halfC,
                        z0,
                        len,
                        WALL_THICKNESS
                    );
                }

                if (!cell.open.W) {
                    pushBox(
                        x0,
                        z0 + halfC,
                        WALL_THICKNESS,
                        len
                    );
                }

                if (
                    !cell.open.E &&
                    !this.cells.has(keyOf(cx + 1, cz))
                ) {
                    pushBox(
                        x0 + CELL_SIZE,
                        z0 + halfC,
                        WALL_THICKNESS,
                        len
                    );
                }

                if (
                    !cell.open.S &&
                    !this.cells.has(keyOf(cx, cz + 1))
                ) {
                    pushBox(
                        x0 + halfC,
                        z0 + CELL_SIZE,
                        len,
                        WALL_THICKNESS
                    );
                }
            }
        }

        return boxes;
    }

    draw(topAmount = 0) {
        this.wallShade = 255 * (1 - topAmount);

        // 鳥視点(最後の演出)のときだけ迷路全体を描く
        const visible = topAmount > 0
            ? [...this.cells.values()]
            : this.cellsWithin(DRAW_RADIUS);

        this.drawFloors(visible);

        // 鳥視点に切り替わると、天井と光は描かない
        const showCeiling = topAmount < 0.05;

        if (showCeiling) this.drawShadows(visible);

        fill(this.wallShade);

        for (const cell of visible) {
            this.drawWalls(cell);
        }

        if (showCeiling) this.drawCeiling();

        noLights();

        this.placedArts = [];

        // 真上からは壁の絵が見えないので、途中から省略する
        if (topAmount < 0.5) {
            for (const cell of this.cellsWithin(ART_LOAD_RADIUS)) {
                this.drawArt(cell);
            }
        }

        // 半透明の光は、最後に描く
        if (showCeiling) this.drawLightShafts(visible);
    }

    // すべての床を1回の描画にまとめる
    drawFloors(cells) {
        push();

        if (this.floorImage) {
            textureMode(NORMAL);     // UV を「画像何枚分か」で指定する
            textureWrap(REPEAT);     // 1 を超えた分は画像を繰り返す
            texture(this.floorImage);
        } else {
            fill(220);
        }

        beginShape(TRIANGLES);
        normal(0, -1, 0);

        for (const cell of cells) {
            const x0 = cell.x * CELL_SIZE;
            const z0 = cell.z * CELL_SIZE;
            const x1 = x0 + CELL_SIZE;
            const z1 = z0 + CELL_SIZE;
            const n = FLOOR_TILES;

            // 三角形2枚で正方形1マス
            vertex(x0, 0, z0, 0, 0);
            vertex(x1, 0, z0, n, 0);
            vertex(x1, 0, z1, n, n);

            vertex(x0, 0, z0, 0, 0);
            vertex(x1, 0, z1, n, n);
            vertex(x0, 0, z1, 0, n);
        }

        endShape();

        // 絵のテクスチャに影響しないように元へ戻す
        textureWrap(CLAMP);
        pop();
    }

    // 天井の格子(描画範囲の端から端まで)
    drawCeiling() {
        const minX = (this.centerX - DRAW_RADIUS) * CELL_SIZE;
        const maxX = (this.centerX + DRAW_RADIUS + 1) * CELL_SIZE;
        const minZ = (this.centerZ - DRAW_RADIUS) * CELL_SIZE;
        const maxZ = (this.centerZ + DRAW_RADIUS + 1) * CELL_SIZE;
        const y = -WALL_HEIGHT - BEAM_HEIGHT / 2;

        fill(200);

        // z 方向に伸びる格子を、x 方向に並べる
        for (let x = Math.ceil(minX / BEAM_PITCH) * BEAM_PITCH; x <= maxX; x += BEAM_PITCH) {
            push();
            translate(x, y, (minZ + maxZ) / 2);
            box(BEAM_WIDTH, BEAM_HEIGHT, maxZ - minZ);
            pop();
        }

        // x 方向に伸びる格子を、z 方向に並べる
        for (let z = Math.ceil(minZ / BEAM_PITCH) * BEAM_PITCH; z <= maxZ; z += BEAM_PITCH) {
            push();
            translate((minX + maxX) / 2, y, z);
            box(maxX - minX, BEAM_HEIGHT, BEAM_WIDTH);
            pop();
        }
    }

    // 格子1方向分の影が [min, max] に落ちる区間の一覧
    shadowRanges(min, max, slope) {
        const a = slope * WALL_HEIGHT;
        const b = slope * (WALL_HEIGHT + BEAM_HEIGHT);
        const start = Math.min(a, b) - BEAM_WIDTH / 2;
        const end = Math.max(a, b) + BEAM_WIDTH / 2;
        const ranges = [];

        for (
            let k = Math.floor((min - end) / BEAM_PITCH);
            k * BEAM_PITCH + start < max;
            k++
        ) {
            const from = Math.max(min, k * BEAM_PITCH + start);
            const to = Math.min(max, k * BEAM_PITCH + end);

            if (from < to) ranges.push([from, to]);
        }

        return ranges;
    }

    drawShadows(cells) {
        const y = -1;  // 床より少しだけ上

        const quad = (x0, z0, x1, z1) => {
            vertex(x0, y, z0);
            vertex(x1, y, z0);
            vertex(x1, y, z1);

            vertex(x0, y, z0);
            vertex(x1, y, z1);
            vertex(x0, y, z1);
        };

        push();
        noLights();
        fill(0, 0, 20, SHADOW_ALPHA);
        beginShape(TRIANGLES);

        for (const cell of cells) {
            const x0 = cell.x * CELL_SIZE;
            const z0 = cell.z * CELL_SIZE;
            const x1 = x0 + CELL_SIZE;
            const z1 = z0 + CELL_SIZE;

            for (const [from, to] of this.shadowRanges(x0, x1, SUN_SLOPE_X)) {
                quad(from, z0, to, z1);
            }

            for (const [from, to] of this.shadowRanges(z0, z1, SUN_SLOPE_Z)) {
                quad(x0, from, x1, to);
            }
        }

        endShape();
        pop();
    }

    // 格子の間から斜めに差し込む光。上が明るく、床に向かって消える
    drawLightShafts(cells) {
        const top = -WALL_HEIGHT;
        const shift = SUN_SLOPE_X * WALL_HEIGHT;

        push();
        noLights();
        drawingContext.depthMask(false);  // 奥の光や絵を隠さないようにする
        beginShape(TRIANGLES);

        const corner = (x, y, z, alpha) => {
            fill(255, 214, 140, alpha);
            vertex(x, y, z);
        };

        for (const cell of cells) {
            const x0 = cell.x * CELL_SIZE;
            const z0 = cell.z * CELL_SIZE;
            const z1 = z0 + CELL_SIZE;

            // 格子の中間の位置に、光の帯を置く
            for (
                let x = Math.ceil((x0 - BEAM_PITCH / 2) / BEAM_PITCH) * BEAM_PITCH + BEAM_PITCH / 2;
                x < x0 + CELL_SIZE;
                x += BEAM_PITCH
            ) {
                corner(x, top, z0, SHAFT_ALPHA);
                corner(x, top, z1, SHAFT_ALPHA);
                corner(x + shift, 0, z1, 0);

                corner(x, top, z0, SHAFT_ALPHA);
                corner(x + shift, 0, z1, 0);
                corner(x + shift, 0, z0, 0);
            }
        }

        endShape();
        drawingContext.depthMask(true);
        pop();
    }

    drawWalls(cell) {
        const x0 = cell.x * CELL_SIZE;
        const z0 = cell.z * CELL_SIZE;

        const y = -WALL_HEIGHT / 2;
        const half = CELL_SIZE / 2;
        const length = CELL_SIZE + WALL_THICKNESS;

        fill(this.wallShade);

        if (!cell.open.N) {
            this.drawBox(
                x0 + half,
                y,
                z0,
                length,
                WALL_THICKNESS
            );
        }

        if (!cell.open.W) {
            this.drawBox(
                x0,
                y,
                z0 + half,
                WALL_THICKNESS,
                length
            );
        }

        if (
            !cell.open.E &&
            !this.cells.has(keyOf(cell.x + 1, cell.z))
        ) {
            this.drawBox(
                x0 + CELL_SIZE,
                y,
                z0 + half,
                WALL_THICKNESS,
                length
            );
        }

        if (
            !cell.open.S &&
            !this.cells.has(keyOf(cell.x, cell.z + 1))
        ) {
            this.drawBox(
                x0 + half,
                y,
                z0 + CELL_SIZE,
                length,
                WALL_THICKNESS
            );
        }
    }

    drawBox(x, y, z, sizeX, sizeZ) {
        push();

        translate(x, y, z);
        box(sizeX, WALL_HEIGHT, sizeZ);

        pop();
    }

    getBounds() {
        let minX = Infinity;
        let maxX = -Infinity;

        let minZ = Infinity;
        let maxZ = -Infinity;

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
            maxZ: (maxZ + 1) * CELL_SIZE
        };
    }

    artFor(cell, dir) {
        const key = `${cell.x},${cell.z},${dir}`;

        if (!this.artworks.has(key)) {
            this.artworks.set(
                key,
                Math.random() < ART_CHANCE
                    ? new Artwork()
                    : null
            );
        }

        return this.artworks.get(key);
    }

    // 線分 (ax, az)-(bx, bz) が箱を通るかを調べる
    segmentHitsBox(ax, az, bx, bz, box) {
        let tMin = 0;
        let tMax = 1;

        const axes = [
            [ax, bx - ax, box.minX, box.maxX],
            [az, bz - az, box.minZ, box.maxZ]
        ];

        for (const [start, delta, min, max] of axes) {
            if (Math.abs(delta) < 1e-9) {
                if (start < min || start > max) return false;
                continue;
            }

            const t1 = (min - start) / delta;
            const t2 = (max - start) / delta;

            tMin = Math.max(tMin, Math.min(t1, t2));
            tMax = Math.min(tMax, Math.max(t1, t2));

            if (tMin > tMax) return false;
        }

        return true;
    }

    // 次の条件をすべて満たす絵のうち、いちばん近いものを返す(なければ null)
    //   1. 距離が maxDistance 以内
    //   2. 向いている方向から左右 TARGET_HALF_ANGLE 度以内
    //   3. 絵の表側にいる
    //   4. 間に壁がない
    getTargetArtwork(px, pz, yaw, maxDistance = CELL_SIZE) {
        const forwardX = Math.sin(yaw);
        const forwardZ = -Math.cos(yaw);
        const minViewCos = Math.cos(TARGET_HALF_ANGLE * Math.PI / 180);
        const walls = this.getWallCollidersAround(px, pz);

        let bestArt = null;
        let bestDistance = Infinity;

        for (const item of this.placedArts) {
            const dx = item.x - px;
            const dz = item.z - pz;
            const distance = Math.hypot(dx, dz);

            if (distance > maxDistance || distance >= bestDistance) continue;

            const along = dx * forwardX + dz * forwardZ;

            if (along < distance * minViewCos) continue;

            const facing =
                -dx * Math.sin(item.rotY) -
                dz * Math.cos(item.rotY);

            if (facing <= 0) continue;

            const blocked = walls.some((box) =>
                this.segmentHitsBox(px, pz, item.x, item.z, box)
            );

            if (blocked) continue;

            bestArt = item.art;
            bestDistance = distance;
        }

        return bestArt;
    }

    // 中心が濃く、外側に向かって透明になる光のにじみ
    createGlowTexture() {
        const size = 128;
        const half = size / 2;
        const pg = createGraphics(size, size);

        pg.pixelDensity(1);
        pg.clear();

        const context = pg.drawingContext;
        const rgb = LAMP_COLOR.join(',');
        const gradient = context.createRadialGradient(half, half, 0, half, half, half);

        gradient.addColorStop(0, `rgba(${rgb},0.9)`);
        gradient.addColorStop(0.4, `rgba(${rgb},0.4)`);
        gradient.addColorStop(1, `rgba(${rgb},0)`);

        context.fillStyle = gradient;
        context.fillRect(0, 0, size, size);

        return pg;
    }

    // 対象の絵の真下に青い灯りを描く(draw() の後に呼ぶ)
    drawTargetLight(targetArt) {
        const item = this.placedArts.find((p) => p.art === targetArt);

        if (!item) return;

        push();
        noLights();
        noStroke();

        translate(item.x, 0, item.z);
        rotateY(item.rotY);
        translate(item.artOffset, 0, 0);

        // 灯りの本体
        push();
        translate(0, -LAMP_HEIGHT, 5);
        fill(...LAMP_COLOR);
        sphere(6);
        pop();

        texture(this.glowTexture);

        // 壁に映る光
        push();
        translate(0, -LAMP_HEIGHT, 0.8);
        plane(160, 48);
        pop();

        // 床に落ちる光
        push();
        translate(0, -1, 40);
        rotateX(HALF_PI);
        plane(180, 100);
        pop();

        pop();
    }

    drawArt(cell) {
        for (const { art, dir } of this.artsOn(cell)) {
            const place = artPlacement(cell, dir);

            const item = {
                art,
                x: place.x,
                z: place.z,
                rotY: place.rotY,
                artOffset: 0  // 壁の中心から絵の中心までの横のずれ
            };

            this.placedArts.push(item);

            if (!art.isLoaded) continue;

            const gap = 14;

            const panelW = art.panelW ?? art.h * 0.78;
            const panelH = art.panelH ?? art.h * 0.78;

            const groupW = art.w + gap + panelW;

            const fitScale = Math.min(
                1,
                (CELL_SIZE - 36) / groupW
            );

            const artW = art.w * fitScale;
            const artH = art.h * fitScale;

            const scaledGap = gap * fitScale;
            const scaledPanelW = panelW * fitScale;
            const scaledPanelH = panelH * fitScale;

            const leftEdge = -groupW * fitScale / 2;

            item.artOffset = leftEdge + artW / 2;

            push();

            translate(
                place.x,
                -ART_CENTER_Y,
                place.z
            );

            rotateY(place.rotY);

            // Artwork on the left.
            push();

            translate(
                leftEdge + artW / 2,
                0,
                0
            );

            texture(art.texture);
            plane(artW, artH);

            pop();

            // Source-code panel on the right.
            push();

            translate(
                leftEdge + artW + scaledGap + scaledPanelW / 2,
                0,
                0.5
            );

            texture(art.codePanel);
            plane(scaledPanelW, scaledPanelH);

            pop();

            pop();
        }
    }
}
