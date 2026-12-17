// 複数ファイルで共有するエンディング・カメラの調整値
export const ENDING_CONFIG = {
    TOP_MARGIN: 200,              // 鳥視点で迷路の周囲にとる余白
    TOP_DURATION: 1.5,            // 一人称 -> 鳥視点の秒数
    HOLD_DURATION: 0.6,           // 鳥視点での一時停止秒数
    PULLBACK_DURATION: 3.0,       // 引きの演出の秒数
    REVEAL_ZOOM_MULTIPLIER: 6,    // 最終的なカメラの引き倍率(大きいほど引く)
    REVEAL_OFFSET_Z_RATIO: 0.14,  // 引き時の注視点の +z(下) 方向へのずらし割合
    SKY_COVER_PAD: 1.15,          // 空の平面が画角を覆う余裕倍率
    SKY_DEPTH_OFFSET: 2400,       // 白壁の背面から空の平面までの距離 (+y)

    // 鑑賞する男の後ろ姿(plane)の位置・サイズ
    VIEWER_HEIGHT_RATIO: 4,       // 額縁の高さに対する男の縦サイズ比率
    VIEWER_WIDTH_RATIO: 0.4,      // 男の縦サイズに対する横幅比率
    VIEWER_DEPTH: 140,            // 奥行き(y方向・将来の立体化用に保持)
    VIEWER_OFFSET_X_RATIO: -1.4,  // 額縁中心からの横ずれ(額縁幅に対する比率)
    VIEWER_OFFSET_Z_RATIO: 1.4,   // 額縁中心からの縦ずれ(額縁高に対する比率)
    VIEWER_Y: -1800,              // カメラ方向(-y)の位置
};
