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

// 他にも
// PVector sinusoidal(PVector v, float amount) {
//   return new PVector(amount * sin(v.x), amount * sin(v.y));
// }
// ---
// PVector hyperbolic(PVector v, float amount) {
//   float r = v.mag() + 1.0e-10;
//   float theta = atan2(v.x, v.y);
//   float x = amount * sin(theta) / r;
//   float y = amount * cos(theta) * r;
//   return new PVector(x, y);
// }
// ---
// float pdj_a = 0.1;
// float pdj_b = 1.9;
// float pdj_c = -0.8;
// float pdj_d = -1.2;
// PVector pdj(PVector v, float amount) {
//   return new PVector( amount * (sin(pdj_a * v.y) - cos(pdj_b * v.x)),
//                       amount * (sin(pdj_c * v.x) - cos(pdj_d * v.y)));
// }
//
// Ρ = {0.1, 1.9, -0.8, -1.2} などにすると大きく変わる → ランダム性
//
// ---
//
// float cosh(float x) { return 0.5 * (exp(x) + exp(-x));}
// float sinh(float x) { return 0.5 * (exp(x) - exp(-x));}
//
// PVector sech(PVector p, float weight) {
//   float d = cos(2.0*p.y) + cosh(2.0*p.x);
//   if (d != 0)
//     d = weight * 2.0 / d;
//   return new PVector(d * cos(p.y) * cosh(p.x), -d * sin(p.y) * sinh(p.x));
// }
//
// ---
//
// 組み合わせ
//
// hyperbolic + pdj
// v = addF( hyperbolic(v,amount), pdj(v,amount) );
// ---
// julia – hyperbolic
// v = subF( julia(v,amount), hyperbolic(v,amount) );
// ---
// sech * pdj
// v = mulF( sech(v,amount), pdj(v,amount) );
// ---
// hyperbolic / sech
// v = divF( hyperbolic(v,amount), sech(v,amount) );
// ---
//d(pdj)
// float amount = 3.0; // scale up
// v = d_pdj(v,amount);
// ---
// julia o hyperbolic = julia(hyperbolic)
// v = julia(hyperbolic(v,amount),amount);
// ---
// hyperbolic ^ 10
// for(int i=0;i<10;i++) v = hyperbolic(v,amount);
// ---
// [julia((hyperbolic + julia o sech) * pdj) – d(pdj)]^3
// ↑かなりクール
// for(int i=0;i<3;i++) v = subF(julia( mulF(addF(hyperbolic(v,0.5),julia(sech(v,1),0.5)),pdj(v,1)),2.5
//
// Modulo
//v.x = (v.x - x1) % (x2-x1);
// if(v.x<0) v.x += (x2-x1);
// v.y = (v.y - y1) % (y2-y1);
// if(v.y<0) v.y += (y2-y1);
// v.x += x1;
// v.y += y1;

// Our algorithm will look like this:
//
//     set n = 3
//     choose a point p = (x,y)
//     calculate new point p = sinusoidal(julia(sech(p)))
//     draw point p
//     repeat n (=3) times steps 3-4 (using newly calculated point p)
//     go to 2
//
// But first we need to adjust the step value and set the stroke color to be slightly lighter
//
// stroke(60, 15);
// //...
// // more points drawn in drawVariation, bigger step
// step=sqrt(n)*(x2-x1)/(2.321*width);
//
// And adapt drawVariation()
// int n=1;
// void drawVariation(float x, float y) {
//   PVector v = new PVector(x, y);
//
//   for (int i=0; i<n; i++) {
//     v = julia(sech(v, 1), 1);
//     v = sinusoidal(v, (x2-x1)/2);
//     float xx = map(v.x+0.003*randomGaussian(), x1, x2, 20, width-20);
//     float yy = map(v.y+0.003*randomGaussian(), y1, y2, 20, height-20);
//     point(xx, yy);
//   }
// }
//
// The following images represent represent values of n = 1, 2, 4, 8, 16, 32, 64, 128

window.setup = setup;
window.draw = draw;
