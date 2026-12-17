// プレイヤーの移動・視点・スポーン演出
export const PLAYER_CONFIG = {
    EYE_HEIGHT: 160,
    MOVE_SPEED: 500,
    RADIUS: 35,
    MOUSE_SENSITIVITY: 0.002,
    SPAWN_SPIN_DURATION: 4,
    FOV: Math.PI / 3,
};

// 迷路の構造生成、描画範囲、壁・床・作品配置
export const MAZE_CONFIG = {
    CELL_SIZE: 500,
    WALL_HEIGHT: 400,
    WALL_THICKNESS: 40,
    GENERATION_RADIUS: 2,
    STEPS_PER_FRAME: 50,
    NEWEST_CELL_RATIO: 0.7,
    BRAID_CHANCE: 0.7,
    ART_CHANCE: 0.7,
    ART_CENTER_Y: 150,
    TARGET_HALF_ANGLE_DEG: 45,

    DRAW_RADIUS: 4,
    ART_LOAD_RADIUS: 2,
    ART_KEEP_RADIUS: 3,

    CEILING_DROP: 50,
    CEILING_DROP_WIDTH: 200,
    SURFACE_SHADE: 246,
    FLOOR_SHADE: 246,
    TOP_WALL_SHADE: 43,
    BOARD_DEPTH: 5,
    BOARD_MARGIN: 6,

    PLAYER_LIGHT_COLOR: [65, 68, 72],
    PLAYER_LIGHT_Y: 160,
};

// 作品テクスチャ、説明パネル、ハイ解像度コピー出力
export const ART_CONFIG = {
    PX_PER_UNIT: 3.5,
    MAX_WIDTH: 320,
    MAX_HEIGHT: 220,
    PAPER: 255,
    INK: [30, 30, 30],
    PANEL_COLOR: [255, 255, 255],
    TITLE_FONT: 'sans-serif',
    CODE_FONT: 'monospace',
    YIELD_EVERY_ROWS: 4,
    HQ_LONG_SIDE: 2400,
    HQ_DENSITY: 3,
};

// プレイヤーの軌跡
export const TRAIL_CONFIG = {
    SPACING: 20,
    WIDTH: 56,
    COLOR: [150, 150, 150],
    Y: -1.5,
    MAX_POINTS: 1500,
};

// ボタン、モーダル、外部フォントなどのUIリソース
export const UI_CONFIG = {
    MATERIAL_SYMBOLS_URL:
        'https://fonts.googleapis.com/css2?family=Material+Symbols+Outlined:opsz,wght,FILL,GRAD@24..48,300..400,0,0&icon_names=check,close,content_copy,door_open,mouse,search',
    COPY_RESET_MS: 1600,
};

// エンディングのカメラフェーズ、額縁、背景、鑑賞者
export const ENDING_CONFIG = {
    TOP_DURATION: 1.5,
    HOLD_DURATION: 1.0,
    PULLBACK_DURATION: 3.0,
    END_FOV: Math.PI * 2 / 9,
    FIT_MARGIN: 1.05,
    REVEAL_ZOOM_MULTIPLIER: 2.2,
    REVEAL_OFFSET_Z_RATIO: 0.14,
    WALL_SIDE_RATIO: 0.2,
    WALL_TOP_RATIO: 0.2,
    SKY_COVER_PAD: 1.1,
    SKY_DEPTH_OFFSET: 2200,

    MONTH_NAMES: [
        'Jan.', 'Feb.', 'Mar.', 'Apr.', 'May', 'Jun.',
        'Jul.', 'Aug.', 'Sep.', 'Oct.', 'Nov.', 'Dec.',
    ],
    FRAME_COLOR: [255, 255, 255],
    VIEWER_COLOR: [200, 200, 200],
    WALL_COLOR: [255, 255, 255],

    SKY_IMAGE: 'img/sky.png',
    PLASTER_IMAGE: 'img/plaster.png',
    VIEWER_IMAGE: 'img/viewer.png',
    VIEWER_DISTANCE_RATIO: 0.3,
    VIEWER_SCREEN_HEIGHT: 0.9,
    VIEWER_SCREEN_X: 0,
    VIEWER_SCREEN_Y: 0.6,
};
