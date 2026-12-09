let x1;
let y1;
let x2;
let y2;
let step;
let y;
let go = true;

function setup() {
    createCanvas(600, 600);
    background(250);
    noFill();
    stroke(20, 15);
    strokeWeight(0.9);

    x1 = -3;
    y1 = -3;
    x2 = 3;
    y2 = 3;
    y = y1;
    step = (x2 - x1) / (2.321 * width);
}

function draw() {
    if (!go) {
        return;
    }

    for (let i = 0; i < 20 && go; i++) {
        for (let x = x1; x <= x2; x += step) {
            drawVariation(x, y);
        }

        y += step;

        if (y > y2) {
            go = false;
            console.log("done");
        }
    }
}

function drawVariation(x, y) {
    const xx = map(x+0.003*randomGaussian(), x1, x2, 20, width - 20);
    const yy = map(y+0.003*randomGaussian(), y1, y2, 20, height - 20);
    point(xx, yy);
}

window.setup = setup;
window.draw = draw;
