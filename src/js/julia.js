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

    x1 = -3;
    y1 = -3;
    x2 =  3;
    y2 =  3;
    y = y1;
    step = 0.005;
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
    let v = createVector(x, y);
    const amount = 1.0;

    v = julia(v, amount);

    const xx = map(v.x+0.003*randomGaussian(), x1, x2, 20, width - 20);
    const yy = map(v.y+0.003*randomGaussian(), y1, y2, 20, height - 20);

    noFill();
    stroke(30, 40);
    strokeWeight(0.9);

    point(xx, yy);
}

function julia(v, amount) {
    const r = amount * sqrt(v.mag());
    const theta = 0.5 * atan2(v.x, v.y) + (int)(2.0 * random(0, 1)) * PI;
    const x = r * cos(theta);
    const y = r * sin(theta);
    return createVector(x, y);
}

window.setup = setup;
window.draw = draw;
