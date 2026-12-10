import { Player } from './player.js';
import { Maze } from './maze.js';

let player;
let maze;

function setup() {
    createCanvas(windowWidth, windowHeight, WEBGL);
    player = new Player();
    maze = new Maze();
}

function draw() {
    background(240);
    noStroke();

    ambientLight(160);
    directionalLight(255, 255, 255, -0.3, 1, -0.5);

    player.update(deltaTime / 1000);
    player.applyCamera(player.topView ? maze.getBounds() : null);

    maze.update(player.x, player.z);
    maze.draw(player.topView);

    if (player.topView) {
        push();
        fill(255, 0, 0);
        translate(player.x, -400, player.z);  // above the wall tops (-300)
        sphere(40);
        pop();
    }
}

function windowResized() {
    resizeCanvas(windowWidth, windowHeight);
}

window.setup = setup;
window.draw = draw;
window.windowResized = windowResized;
