// 複数ファイルで共有するエンディング・カメラの調整値
export const ENDING_CONFIG = {
    TOP_DURATION: 1.5,            // 1. 一人称 -> 作品全体が見える位置までの秒数
    HOLD_DURATION: 1.0,           // 2. 一時停止の秒数
    PULLBACK_DURATION: 3.0,       // 3. さらに引く秒数
    END_FOV: Math.PI * 2 / 9,     // 鳥視点の画角(40度)
    FIT_MARGIN: 1.05,             // 1. で額縁の周囲にとる余裕倍率
    REVEAL_ZOOM_MULTIPLIER: 2.2,  // 3. の距離(1. の距離に対する倍率)
    REVEAL_OFFSET_Z_RATIO: 0.14,  // 3. で注視点を下へずらす量(額縁高に対する比率)
    WALL_SIDE_RATIO: 0.5,         // 漆喰壁の左右の余白(額縁幅に対する比率)
    WALL_TOP_RATIO: 0.35,         // 漆喰壁の上の余白(額縁高に対する比率)
    SKY_COVER_PAD: 1.15,          // 空の平面が画角を覆う余裕倍率
    SKY_DEPTH_OFFSET: 2400,       // 白壁の背面から空の平面までの距離 (+y)

    // 鑑賞する男の後ろ姿(透過PNG)
    VIEWER_IMAGE: 'img/viewer.png',
    VIEWER_DISTANCE_RATIO: 0.35,  // 奥行き: 0 = 1. のカメラ位置, 1 = 3. のカメラ位置
    VIEWER_SCREEN_HEIGHT: 0.75,   // 最終画面の高さに対する男の高さ
    VIEWER_SCREEN_X: 0,           // 最終画面での横位置(-1 左端, 0 中央, 1 右端)
    VIEWER_SCREEN_Y: 0.8,         // 最終画面での縦位置(-1 上端, 0 中央, 1 下端)
};
