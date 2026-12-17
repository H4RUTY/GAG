import { Artwork, PANEL_COLOR } from './art.js';

export const CELL_SIZE = 500;

const WALL_HEIGHT = 400;
const WALL_THICKNESS = 20;
const RADIUS = 2;
const STEPS_PER_FRAME = 50;
const NEWEST_RATIO = 0.7;
const BRAID_CHANCE = 0.7;
const ART_CHANCE = 0.7;
const ART_CENTER_Y = 150;
const TARGET_HALF_ANGLE = 45; // ボタンの対象にする視野(左右それぞれの角度)

// 軽量化の設定(単位はマス数)
const DRAW_RADIUS = 4;       // 床と壁を描く範囲
const ART_LOAD_RADIUS = 2;   // 絵を作って表示する範囲
const ART_KEEP_RADIUS = 3;   // これより遠い絵の画像は破棄する

// 天井の段差(壁から内側の帯状部分を低くする)
const CEILING_DROP = 50;        // 通常部分より低くする量
const CEILING_DROP_WIDTH = 100;  // 壁面からの帯の幅

// 色と額装
const SURFACE_SHADE = 60;    // 壁・天井の色(0〜255)
const FLOOR_SHADE = 20;      // 床の色(上からの光が強く当たるので、壁より暗くする)
const BOARD_DEPTH = 5;       // 絵と説明文の板の厚み
const BOARD_MARGIN = 6;      // 板が絵からはみ出す幅

// 対象の絵を照らすスポットライト
const SPOT_COLOR = [160, 170, 182];     // 強くしすぎると絵の薄い線が白飛びする
const SPOT_OFFSET_FROM_WALL = 10;       // 壁面から垂直に内側へ離す距離
const SPOT_ANGLE = Math.PI * 20 / 180;  // 角
const SPOT_CONCENTRATION = 1;           // 小さめにして中心から外へなだらかに減衰

// 絵と説明文の真上に常時点灯する点光源(WebGLの上限に合わせて近い順に絞る)
const ART_POINT_LIGHT_COLOR = [65, 62, 56];
const ART_POINT_OFFSET_FROM_WALL = 20;  // 壁面から少しだけ内側へオフセット
const MAX_ART_POINT_LIGHTS = 2;         // 近くの何組(絵+説明文)に配置するか

// 高い天井部分に CELL_SIZE * 3 ごとに配置する点光源
const CEILING_LIGHT_CELL_STEP = 3;
const CEILING_POINT_LIGHT_COLOR = [75, 78, 86];
const MAX_CEILING_POINT_LIGHTS = 1;     // WebGLの上限(点光源5個)に収める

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
        this.playerX = 0;
        this.playerZ = 0;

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
        this.playerX = playerX;
        this.playerZ = playerZ;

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

    draw(topAmount = 0, targetArt = null) {
        // ライトは、照らす物より先に設定する
        this.applySpotLight(targetArt);
        if (topAmount < 0.05) {
            this.applyArtPointLights();
            this.applyCeilingPointLights();
        }

        // 鳥視点(最後の演出)のときだけ迷路全体を描く
        const visible = topAmount > 0
            ? [...this.cells.values()]
            : this.cellsWithin(DRAW_RADIUS);

        this.drawFloors(visible);

        fill(SURFACE_SHADE);

        for (const cell of visible) {
            this.drawWalls(cell);
        }

        // 天井は鳥視点に切り替わると描かない
        if (topAmount < 0.05) this.drawCeiling(visible);

        this.placedArts = [];

        // 真上からは壁の絵が見えないので、途中から省略する
        if (topAmount < 0.5) {
            for (const cell of this.cellsWithin(ART_LOAD_RADIUS)) {
                this.drawArt(cell);
            }
        }

    }

    // 対象の絵の低い天井付近から、壁側(絵の中心)へ少し傾けて照らす
    applySpotLight(targetArt) {
        const item = this.placedArts.find((p) => p.art === targetArt);

        if (!item) return;

        // 絵の正面方向と、壁に沿った横方向
        const normalX = Math.sin(item.rotY);
        const normalZ = Math.cos(item.rotY);
        const sideX = Math.cos(item.rotY);
        const sideZ = -Math.sin(item.rotY);

        // item.x, item.z は壁面から1内側にあるため、残りの距離だけ内側へ移動する
        const offset = SPOT_OFFSET_FROM_WALL - 1;
        const posX = item.x + sideX * item.artOffset + normalX * offset;
        const posZ = item.z + sideZ * item.artOffset + normalZ * offset;
        // 壁から100内側の低い天井のすぐ下に配置
        const posY = -WALL_HEIGHT + CEILING_DROP + 1;

        // 絵の中心に向けて少し壁側へ傾ける
        const targetX = item.x + sideX * item.artOffset;
        const targetZ = item.z + sideZ * item.artOffset;
        const targetY = -ART_CENTER_Y;

        spotLight(
            ...SPOT_COLOR,
            posX, posY, posZ,
            targetX - posX,
            targetY - posY,
            targetZ - posZ,
            SPOT_ANGLE,
            SPOT_CONCENTRATION
        );
    }

    // 絵と説明文の真上(壁面から少しだけ内側)の天井に常時点灯の点光源を配置する
    applyArtPointLights() {
        if (this.placedArts.length === 0) return;

        const nearest = this.placedArts
            .filter((item) => item.art.isLoaded)
            .map((item) => ({
                item,
                distSq: (item.x - this.playerX) ** 2 + (item.z - this.playerZ) ** 2
            }))
            .sort((a, b) => a.distSq - b.distSq)
            .slice(0, MAX_ART_POINT_LIGHTS);

        const offset = ART_POINT_OFFSET_FROM_WALL - 1;
        const posY = -WALL_HEIGHT + CEILING_DROP + 5;

        for (const { item } of nearest) {
            const normalX = Math.sin(item.rotY);
            const normalZ = Math.cos(item.rotY);
            const sideX = Math.cos(item.rotY);
            const sideZ = -Math.sin(item.rotY);

            // 絵の真上
            pointLight(
                ...ART_POINT_LIGHT_COLOR,
                item.x + sideX * item.artOffset + normalX * offset,
                posY,
                item.z + sideZ * item.artOffset + normalZ * offset
            );

            // 説明文パネルの真上
            pointLight(
                ...ART_POINT_LIGHT_COLOR,
                item.x + sideX * item.panelOffset + normalX * offset,
                posY,
                item.z + sideZ * item.panelOffset + normalZ * offset
            );
        }
    }

    // 帯状部分でない(高い部分の)天井に CELL_SIZE * 3 ごとに点光源を配置する
    applyCeilingPointLights() {
        const candidates = [];
        const minCx = this.centerX - DRAW_RADIUS;
        const maxCx = this.centerX + DRAW_RADIUS;
        const minCz = this.centerZ - DRAW_RADIUS;
        const maxCz = this.centerZ + DRAW_RADIUS;

        const startCx = Math.ceil(minCx / CEILING_LIGHT_CELL_STEP) * CEILING_LIGHT_CELL_STEP;
        const startCz = Math.ceil(minCz / CEILING_LIGHT_CELL_STEP) * CEILING_LIGHT_CELL_STEP;
        const posY = -WALL_HEIGHT + 5;

        for (let cz = startCz; cz <= maxCz; cz += CEILING_LIGHT_CELL_STEP) {
            for (let cx = startCx; cx <= maxCx; cx += CEILING_LIGHT_CELL_STEP) {
                if (!this.cells.has(keyOf(cx, cz))) continue;
                // マス中央(ix=1, iz=1)が低い帯状部分に含まれない場合のみ配置
                if (this.isCeilingLowered(cx, cz, 1, 1)) continue;

                const x = (cx + 0.5) * CELL_SIZE;
                const z = (cz + 0.5) * CELL_SIZE;
                const distSq = (x - this.playerX) ** 2 + (z - this.playerZ) ** 2;
                candidates.push({ x, y: posY, z, distSq });
            }
        }

        candidates.sort((a, b) => a.distSq - b.distSq);

        const count = Math.min(MAX_CEILING_POINT_LIGHTS, candidates.length);
        for (let i = 0; i < count; i++) {
            const p = candidates[i];
            pointLight(...CEILING_POINT_LIGHT_COLOR, p.x, p.y, p.z);
        }
    }

    // すべての床を1回の描画にまとめる
    drawFloors(cells) {
        fill(FLOOR_SHADE);
        beginShape(TRIANGLES);
        normal(0, -1, 0);

        for (const cell of cells) {
            const x0 = cell.x * CELL_SIZE;
            const z0 = cell.z * CELL_SIZE;
            const x1 = x0 + CELL_SIZE;
            const z1 = z0 + CELL_SIZE;

            vertex(x0, 0, z0);
            vertex(x1, 0, z0);
            vertex(x1, 0, z1);

            vertex(x0, 0, z0);
            vertex(x1, 0, z1);
            vertex(x0, 0, z1);
        }

        endShape();
    }

    // マス内の 3x3 分割領域 (ix, iz) が「壁から100内側の低い天井」に含まれるか判定する
    isCeilingLowered(cx, cz, ix, iz) {
        // マス境界をまたぐ隣接判定の正規化
        if (ix < 0) return this.isCeilingLowered(cx - 1, cz, 2, iz);
        if (ix > 2) return this.isCeilingLowered(cx + 1, cz, 0, iz);
        if (iz < 0) return this.isCeilingLowered(cx, cz - 1, ix, 2);
        if (iz > 2) return this.isCeilingLowered(cx, cz + 1, ix, 0);

        const cell = this.cells.get(keyOf(cx, cz));

        if (!cell) return true;

        const hasWall = (c, dir) => (c ? !c.open[dir] : true);

        if (ix === 0 && hasWall(cell, 'W')) return true;
        if (ix === 2 && hasWall(cell, 'E')) return true;
        if (iz === 0 && hasWall(cell, 'N')) return true;
        if (iz === 2 && hasWall(cell, 'S')) return true;

        // 隅は隣接マスの壁が角に接している場合も下げる(出隅・柱も帯で囲む)
        const west = this.cells.get(keyOf(cx - 1, cz));
        const east = this.cells.get(keyOf(cx + 1, cz));
        const north = this.cells.get(keyOf(cx, cz - 1));
        const south = this.cells.get(keyOf(cx, cz + 1));

        if (ix === 0 && iz === 0 && (hasWall(west, 'N') || hasWall(north, 'W'))) return true;
        if (ix === 2 && iz === 0 && (hasWall(east, 'N') || hasWall(north, 'E'))) return true;
        if (ix === 0 && iz === 2 && (hasWall(west, 'S') || hasWall(south, 'W'))) return true;
        if (ix === 2 && iz === 2 && (hasWall(east, 'S') || hasWall(south, 'E'))) return true;

        return false;
    }

    // 平面の天井(壁面から100内側の帯状部分を通常より50低くする)
    drawCeiling(cells) {
        const yHigh = -WALL_HEIGHT;
        const yLow = -WALL_HEIGHT + CEILING_DROP;
        const margin = WALL_THICKNESS / 2 + CEILING_DROP_WIDTH;

        fill(SURFACE_SHADE);

        // 水平な天井面(下向き法線)
        beginShape(TRIANGLES);
        normal(0, 1, 0);

        for (const cell of cells) {
            const x0 = cell.x * CELL_SIZE;
            const z0 = cell.z * CELL_SIZE;
            const xs = [x0, x0 + margin, x0 + CELL_SIZE - margin, x0 + CELL_SIZE];
            const zs = [z0, z0 + margin, z0 + CELL_SIZE - margin, z0 + CELL_SIZE];

            for (let iz = 0; iz < 3; iz++) {
                for (let ix = 0; ix < 3; ix++) {
                    const y = this.isCeilingLowered(cell.x, cell.z, ix, iz) ? yLow : yHigh;
                    const ax = xs[ix];
                    const bx = xs[ix + 1];
                    const az = zs[iz];
                    const bz = zs[iz + 1];

                    vertex(ax, y, az);
                    vertex(bx, y, bz);
                    vertex(bx, y, az);

                    vertex(ax, y, az);
                    vertex(ax, y, bz);
                    vertex(bx, y, bz);
                }
            }
        }

        endShape();

        // 低い天井と高い天井の境界に垂直の立ち上がり面を描く
        beginShape(TRIANGLES);

        for (const cell of cells) {
            const x0 = cell.x * CELL_SIZE;
            const z0 = cell.z * CELL_SIZE;
            const xs = [x0, x0 + margin, x0 + CELL_SIZE - margin, x0 + CELL_SIZE];
            const zs = [z0, z0 + margin, z0 + CELL_SIZE - margin, z0 + CELL_SIZE];

            for (let iz = 0; iz < 3; iz++) {
                for (let ix = 0; ix < 3; ix++) {
                    if (!this.isCeilingLowered(cell.x, cell.z, ix, iz)) continue;

                    const ax = xs[ix];
                    const bx = xs[ix + 1];
                    const az = zs[iz];
                    const bz = zs[iz + 1];

                    // +x 側が高い天井なら東向き面を描く
                    if (!this.isCeilingLowered(cell.x, cell.z, ix + 1, iz)) {
                        normal(1, 0, 0);
                        vertex(bx, yHigh, az);
                        vertex(bx, yLow, az);
                        vertex(bx, yLow, bz);

                        vertex(bx, yHigh, az);
                        vertex(bx, yLow, bz);
                        vertex(bx, yHigh, bz);
                    }

                    // -x 側が高い天井なら西向き面を描く
                    if (!this.isCeilingLowered(cell.x, cell.z, ix - 1, iz)) {
                        normal(-1, 0, 0);
                        vertex(ax, yHigh, bz);
                        vertex(ax, yLow, bz);
                        vertex(ax, yLow, az);

                        vertex(ax, yHigh, bz);
                        vertex(ax, yLow, az);
                        vertex(ax, yHigh, az);
                    }

                    // +z 側が高い天井なら南向き面を描く
                    if (!this.isCeilingLowered(cell.x, cell.z, ix, iz + 1)) {
                        normal(0, 0, 1);
                        vertex(bx, yHigh, bz);
                        vertex(bx, yLow, bz);
                        vertex(ax, yLow, bz);

                        vertex(bx, yHigh, bz);
                        vertex(ax, yLow, bz);
                        vertex(ax, yHigh, bz);
                    }

                    // -z 側が高い天井なら北向き面を描く
                    if (!this.isCeilingLowered(cell.x, cell.z, ix, iz - 1)) {
                        normal(0, 0, -1);
                        vertex(ax, yHigh, az);
                        vertex(ax, yLow, az);
                        vertex(bx, yLow, az);

                        vertex(ax, yHigh, az);
                        vertex(bx, yLow, az);
                        vertex(bx, yHigh, az);
                    }
                }
            }
        }

        endShape();
    }

    drawWalls(cell) {
        const x0 = cell.x * CELL_SIZE;
        const z0 = cell.z * CELL_SIZE;

        const y = -WALL_HEIGHT / 2;
        const half = CELL_SIZE / 2;
        const length = CELL_SIZE + WALL_THICKNESS;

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

    drawArt(cell) {
        for (const { art, dir } of this.artsOn(cell)) {
            const place = artPlacement(cell, dir);

            const item = {
                art,
                x: place.x,
                z: place.z,
                rotY: place.rotY,
                artOffset: 0,    // 壁の中心から絵の中心までの横のずれ
                panelOffset: 0   // 壁の中心から説明文パネルの中心までの横のずれ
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
            item.panelOffset = leftEdge + artW + scaledGap + scaledPanelW / 2;

            push();

            translate(
                place.x,
                -ART_CENTER_Y,
                place.z
            );

            rotateY(place.rotY);

            // Artwork on the left.
            push();

            // 原点は壁面から1手前。板の背面を壁に合わせる
            translate(leftEdge + artW / 2, 0, BOARD_DEPTH / 2 - 1);

            fill(255);
            box(
                artW + BOARD_MARGIN * 2,
                artH + BOARD_MARGIN * 2,
                BOARD_DEPTH
            );

            translate(0, 0, BOARD_DEPTH / 2 + 0.5);
            texture(art.texture);
            plane(artW, artH);

            pop();

            // Source-code panel on the right.
            push();

            translate(
                leftEdge + artW + scaledGap + scaledPanelW / 2,
                0,
                BOARD_DEPTH / 2 - 1
            );

            fill(...PANEL_COLOR);
            box(scaledPanelW, scaledPanelH, BOARD_DEPTH);

            translate(0, 0, BOARD_DEPTH / 2 + 0.5);
            texture(art.codePanel);
            plane(scaledPanelW, scaledPanelH);

            pop();

            pop();
        }
    }
}