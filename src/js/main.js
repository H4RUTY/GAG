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

    player.update(deltaTime / 1000);
    player.applyCamera();

    maze.update(player.x, player.z);
    maze.draw();
}

function windowResized() {
    resizeCanvas(windowWidth, windowHeight);
}

window.setup = setup;
window.draw = draw;
window.windowResized = windowResized;
