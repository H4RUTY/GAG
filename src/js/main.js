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

    const animating = player.topProgress > 0;
    player.applyCamera(animating ? maze.getBounds() : null);

    maze.update(player.x, player.z);
    maze.draw(player.topProgress);

    if (animating) {
        push();
        fill(255, 0, 0);
        translate(player.x, -400, player.z);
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
