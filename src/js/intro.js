const INTRO_FONTS_URL =
    'https://fonts.googleapis.com/css2?family=IBM+Plex+Mono:wght@300;400&family=Zen+Kaku+Gothic+New:wght@400&display=swap';

function ensureStylesheet(id, href) {
    if (document.getElementById(id)) return;
    const link = document.createElement('link');
    link.id = id;
    link.rel = 'stylesheet';
    link.href = href;
    document.head.appendChild(link);
}

function injectStyles() {
    if (document.getElementById('intro-modal-style')) return;

    const style = document.createElement('style');
    style.id = 'intro-modal-style';
    style.textContent = `
        /* intro モーダルと各ボタンで共有する、すりガラス風の見た目 */
        #intro-modal,
        #source-actions button,
        #leave-btn {
            border: 1px solid rgba(255, 255, 255, 0.32);
            background: rgba(18, 20, 26, 0.36);
            backdrop-filter: blur(18px);
            -webkit-backdrop-filter: blur(18px);
            box-shadow: 0 8px 28px rgba(0, 0, 0, 0.24);
            color: #ffffff;
            text-shadow: 0 1px 3px rgba(0, 0, 0, 0.45);
        }

        #source-actions button:hover,
        #leave-btn:hover {
            background: rgba(18, 20, 26, 0.54);
            border-color: rgba(255, 255, 255, 0.55);
        }

        #intro-modal {
            position: fixed;
            top: 50%;
            left: 50%;
            transform: translate(-50%, -50%);
            z-index: 3000;
            display: flex;
            flex-direction: column;
            align-items: center;
            gap: clamp(2rem, 6vh, 4rem);
            width: fit-content;
            max-width: min(92vw, 56rem);
            padding: clamp(1.5rem, 4vw, 2.75rem) clamp(1.5rem, 5vw, 3.25rem);
            border-radius: 1.25rem;
            transition: opacity 0.25s ease, transform 0.25s ease;
        }

        #intro-modal.is-hidden {
            opacity: 0;
            pointer-events: none;
            transform: translate(-50%, -48%) scale(0.98);
        }

        .intro-columns {
            display: flex;
            align-items: flex-end;
            justify-content: center;
            gap: clamp(2rem, 7vw, 6.5rem);
            flex-wrap: wrap;
        }

        .intro-group {
            display: flex;
            flex-direction: column;
            align-items: center;
            gap: clamp(1.25rem, 3vh, 2.25rem);
        }

        .intro-visual {
            display: flex;
            align-items: center;
            justify-content: center;
            min-height: clamp(7rem, 16vw, 10.5rem);
        }

        .intro-wasd {
            display: grid;
            grid-template-columns: repeat(5, clamp(1.9rem, 4.2vw, 2.9rem));
            grid-template-rows: repeat(4, clamp(1.75rem, 3.8vw, 2.65rem));
            gap: clamp(0.2rem, 0.5vw, 0.35rem);
            align-items: center;
            justify-items: center;
            font-family: 'IBM Plex Mono', monospace;
        }

        .intro-arrow {
            color: rgba(255, 255, 255, 0.85);
            font-size: clamp(1.1rem, 2.4vw, 1.6rem);
            line-height: 1;
            user-select: none;
        }

        .intro-key {
            width: 100%;
            height: 100%;
            display: flex;
            align-items: center;
            justify-content: center;
            border-radius: 0.55rem;
            background: rgba(255, 255, 255, 0.16);
            border: 1px solid rgba(255, 255, 255, 0.28);
            color: #ffffff;
            font-size: clamp(1rem, 2.3vw, 1.55rem);
            font-weight: 400;
            line-height: 1;
            user-select: none;
        }

        .intro-mouse-icon {
            font-family: 'Material Symbols Outlined';
            font-weight: normal;
            font-style: normal;
            font-size: clamp(4.5rem, 11vw, 7.25rem);
            line-height: 1;
            color: rgba(255, 255, 255, 0.85);
            font-variation-settings: 'FILL' 0, 'wght' 300, 'GRAD' 0, 'opsz' 48;
            user-select: none;
        }

        .intro-label {
            text-align: center;
            color: #ffffff;
            font-family: 'Zen Kaku Gothic New', sans-serif;
            font-size: clamp(0.95rem, 1.8vw, 1.2rem);
            font-weight: 400;
            line-height: 1.4;
            letter-spacing: 0.18em;
            white-space: nowrap;
        }

        #intro-enter-btn {
            padding: clamp(0.55rem, 1.2vw, 0.7rem) clamp(1.75rem, 4vw, 2.5rem);
            border: 1px solid rgba(255, 255, 255, 0.35);
            border-radius: 0.65rem;
            background: rgba(255, 255, 255, 0.16);
            color: #ffffff;
            font-family: 'IBM Plex Mono', monospace;
            font-size: clamp(0.9rem, 1.6vw, 1.15rem);
            font-weight: 300;
            letter-spacing: 0.12em;
            cursor: pointer;
            transition: background-color 0.15s ease, border-color 0.15s ease, transform 0.1s ease;
        }

        #intro-enter-btn:hover {
            background: rgba(255, 255, 255, 0.28);
            border-color: rgba(255, 255, 255, 0.6);
        }

        #intro-enter-btn:active {
            transform: scale(0.97);
        }

        @media (max-width: 560px) {
            .intro-columns {
                flex-direction: column;
                align-items: center;
                gap: 2rem;
            }
        }
    `;

    document.head.appendChild(style);
}

function makeCell(className, text, col, row) {
    const el = document.createElement('div');
    el.className = className;
    el.textContent = text;
    el.style.gridColumn = String(col);
    el.style.gridRow = String(row);
    return el;
}

export function initIntroModal(onDismiss) {
    ensureStylesheet('intro-modal-fonts', INTRO_FONTS_URL);
    injectStyles();

    const modal = document.createElement('div');
    modal.id = 'intro-modal';
    modal.setAttribute('role', 'dialog');
    modal.setAttribute('aria-modal', 'true');
    modal.setAttribute('aria-label', '操作方法');

    // 2カラム構成: 左 = 移動(WASD), 右 = 視点移動(ドラッグ)
    const columns = document.createElement('div');
    columns.className = 'intro-columns';

    // 左カラム: 移動(WASD)
    const moveGroup = document.createElement('div');
    moveGroup.className = 'intro-group';

    const moveVisual = document.createElement('div');
    moveVisual.className = 'intro-visual';

    const wasd = document.createElement('div');
    wasd.className = 'intro-wasd';
    wasd.append(
        makeCell('intro-arrow', '↑', 3, 1),
        makeCell('intro-key', 'W', 3, 2),
        makeCell('intro-arrow', '←', 1, 3),
        makeCell('intro-key', 'A', 2, 3),
        makeCell('intro-key', 'S', 3, 3),
        makeCell('intro-key', 'D', 4, 3),
        makeCell('intro-arrow', '→', 5, 3),
        makeCell('intro-arrow', '↓', 3, 4),
    );

    moveVisual.appendChild(wasd);

    const moveLabel = document.createElement('div');
    moveLabel.className = 'intro-label';
    moveLabel.textContent = '移動（WASD）';

    moveGroup.append(moveVisual, moveLabel);

    // 右カラム: 視点移動(ドラッグ)
    const lookGroup = document.createElement('div');
    lookGroup.className = 'intro-group';

    const lookVisual = document.createElement('div');
    lookVisual.className = 'intro-visual';

    const mouseIcon = document.createElement('span');
    mouseIcon.className = 'intro-mouse-icon material-symbols-outlined';
    mouseIcon.setAttribute('aria-hidden', 'true');
    mouseIcon.textContent = 'mouse';

    lookVisual.appendChild(mouseIcon);

    const lookLabel = document.createElement('div');
    lookLabel.className = 'intro-label';
    lookLabel.textContent = '視点移動（ドラッグ）';

    lookGroup.append(lookVisual, lookLabel);

    columns.append(moveGroup, lookGroup);

    // 下部: ENTER ボタン
    const enterBtn = document.createElement('button');
    enterBtn.id = 'intro-enter-btn';
    enterBtn.type = 'button';
    enterBtn.textContent = 'ENTER';

    modal.append(columns, enterBtn);
    document.body.appendChild(modal);

    // モーダル上のクリックで視点ドラッグが始まらないようにする
    modal.addEventListener('mousedown', (e) => e.stopPropagation());

    let dismissed = false;

    const dismiss = () => {
        if (dismissed) return;
        dismissed = true;
        window.removeEventListener('keydown', onKeyDown, true);
        modal.classList.add('is-hidden');
        setTimeout(() => modal.remove(), 260);
        if (onDismiss) onDismiss();
    };

    const onKeyDown = (e) => {
        if (dismissed) return;
        e.stopPropagation();
        if (e.code === 'Enter') {
            e.preventDefault();
            dismiss();
        }
    };

    enterBtn.addEventListener('click', dismiss);
    window.addEventListener('keydown', onKeyDown, true);
    enterBtn.focus();

    return { dismiss };
}
