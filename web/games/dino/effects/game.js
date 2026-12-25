const canvas = document.getElementById('dino-canvas');
const colorButtons = Array.from(document.querySelectorAll('.color-option'));
const modeButtons = Array.from(document.querySelectorAll('.mode-option'));
const jumpButton = document.getElementById('jump-button');
const gameHelp = document.getElementById('game-help');
const statistics = {
    score: document.getElementById('game-score'),
    streak: document.getElementById('game-streak'),
    best: document.getElementById('game-best'),
    time: document.getElementById('game-time'),
    chaos: document.getElementById('game-chaos'),
};
const JUMP_HELP = 'Tap the scene or press Space / ↑ to jump.';
const JUMP_VELOCITY = -6.2;
const GRAVITY = 0.2;
const DEFAULT_BACKGROUND = '#214238';
const OUTLINE_COLOR = '#4a4a4a';
const MAX_CANVAS_PIXELS = 8_000_000;
const MAX_SCENE_WIDTH = 1200;
const MIN_SCENE_HEIGHT = 240;

if (!(canvas instanceof HTMLCanvasElement)) {
    throw new Error('Dino canvas not found.');
}

const ctx = canvas.getContext('2d');
if (!ctx) {
    throw new Error('2D context could not be created.');
}

let skyGradient;

const MODE_CONFIG = {
    casual: {
        velocityScale: 1,
        spawnRange: [1700, 2550],
        offsetRange: [150, 280],
        minGap: 280
    },
    regular: {
        velocityScale: 1.72,
        spawnRange: [1500, 2280],
        offsetRange: [170, 320],
        minGap: 300
    },
    fast: {
        velocityScale: 2.25,
        spawnRange: [1350, 2100],
        offsetRange: [180, 340],
        minGap: 320
    }
};

const state = {
    width: 960,
    height: 360,
    groundY: 300,
    backgroundColor: DEFAULT_BACKGROUND,
    speedMode: 'fast',
    modeVelocityScale: MODE_CONFIG.fast.velocityScale,
    speed: 2.4,
    baseSpeed: 2.4,
    elapsedMs: 0,
    score: 0,
    streak: 0,
    bestStreak: 0,
    obstacleSpawnMs: 1300,
    distance: 0,
    lastFrameTime: 0,
    dino: {
        x: 90,
        y: 230,
        width: 72,
        height: 70,
        velocityY: 0,
        onGround: true,
        legPhase: 0
    },
    clouds: [],
    stars: [],
    obstacles: [],
    orbitals: []
};

function randomInRange(min, max) {
    return min + (Math.random() * (max - min));
}

function setupSkyElements() {
    state.clouds = Array.from({ length: 5 }, (_, index) => ({
        x: index * (state.width / 4.2) + randomInRange(0, 90),
        y: randomInRange(40, 130),
        width: randomInRange(48, 96),
        speedFactor: randomInRange(0.25, 0.45)
    }));

    state.stars = Array.from({ length: Math.max(7, Math.round(state.width / 70)) }, () => ({
        x: randomInRange(0, state.width),
        y: randomInRange(10, state.height * 0.58),
        size: randomInRange(1.5, 3.2),
        speedFactor: randomInRange(0.35, 0.7),
        twinkle: randomInRange(0.4, 1.1)
    }));

    state.orbitals = [
        { type: 'sun', x: state.width * 0.78, y: 58, radius: 20, speedFactor: 0.22 },
        { type: 'moon', x: state.width + 560, y: 92, radius: 16, speedFactor: 0.18 }
    ];
}

function mixColor(color, base, amount) {
    const channels = [1, 3, 5].map((offset) => {
        const selected = Number.parseInt(color.slice(offset, offset + 2), 16);
        const original = Number.parseInt(base.slice(offset, offset + 2), 16);
        return Math.round(selected * (1 - amount) + original * amount);
    });
    return `rgb(${channels.join(', ')})`;
}

function updateSkyGradient() {
    skyGradient = ctx.createLinearGradient(0, 0, 0, state.height);
    skyGradient.addColorStop(0, mixColor(state.backgroundColor, '#10272a', 0.35));
    skyGradient.addColorStop(0.65, mixColor(state.backgroundColor, '#214238', 0.55));
    skyGradient.addColorStop(1, mixColor(state.backgroundColor, '#53664a', 0.82));
}

function setCanvasSize() {
    const rect = canvas.getBoundingClientRect();
    const width = Math.max(1, Math.floor(rect.width));
    const height = Math.max(1, Math.floor(rect.height));
    const ratio = Math.min(window.devicePixelRatio || 1, 2, Math.sqrt(MAX_CANVAS_PIXELS / (width * height)));
    // Scale wide scenes uniformly while retaining vertical clearance for jumps.
    const sceneScale = Math.max(1, Math.min(width / MAX_SCENE_WIDTH, height / MIN_SCENE_HEIGHT));
    const heightAboveGround = Math.max(0, state.groundY - (state.dino.y + state.dino.height));

    canvas.width = Math.floor(width * ratio);
    canvas.height = Math.floor(height * ratio);
    ctx.setTransform(ratio * sceneScale, 0, 0, ratio * sceneScale, 0, 0);

    state.width = width / sceneScale;
    state.height = height / sceneScale;
    state.groundY = state.height - 54;
    const dinoScale = Math.max(1, Math.min(1.2, state.height / 300));
    state.dino.width = 72 * dinoScale;
    state.dino.height = 70 * dinoScale;
    state.dino.x = Math.min(90, Math.max(28, state.width * 0.18));
    state.dino.y = state.groundY - state.dino.height - heightAboveGround;
    updateSkyGradient();
}

function setBackgroundColor(color) {
    state.backgroundColor = color;
    document.documentElement.style.setProperty('--scene-color', color);
    updateSkyGradient();

    colorButtons.forEach((button) => {
        const active = button.dataset.color === color;
        button.classList.toggle('active', active);
        button.setAttribute('aria-pressed', String(active));
    });
}

function setMode(mode) {
    const config = MODE_CONFIG[mode] ?? MODE_CONFIG.fast;
    state.speedMode = mode;
    state.modeVelocityScale = config.velocityScale;

    modeButtons.forEach((button) => {
        const active = button.dataset.mode === mode;
        button.classList.toggle('active', active);
        button.setAttribute('aria-pressed', String(active));
    });
}

function getModeConfig() {
    return MODE_CONFIG[state.speedMode] ?? MODE_CONFIG.fast;
}

function getStreakDifficultyFactor() {
    return Math.min(0.42, state.streak * 0.012);
}

function getNextObstacleDelay() {
    const mode = getModeConfig();
    const streakFactor = getStreakDifficultyFactor();
    const low = mode.spawnRange[0] * (1 - (streakFactor * 0.45));
    const high = mode.spawnRange[1] * (1 - (streakFactor * 0.45));
    return randomInRange(low, high);
}

function resetRun(fromHit = false) {
    state.elapsedMs = 0;
    state.score = 0;
    state.streak = 0;
    state.speed = state.baseSpeed;
    state.distance = 0;
    state.obstacles = [];
    state.obstacleSpawnMs = getNextObstacleDelay();
    state.dino.velocityY = 0;
    state.dino.onGround = true;
    state.dino.y = state.groundY - state.dino.height;
    state.dino.legPhase = 0;

    if (fromHit) {
        gameHelp.textContent = 'Run restarted. Jump to keep going.';
    }
}

function onJump() {
    if (!state.dino.onGround) {
        return;
    }

    state.dino.velocityY = JUMP_VELOCITY;
    state.dino.onGround = false;
    if (gameHelp.textContent !== JUMP_HELP) {
        gameHelp.textContent = JUMP_HELP;
    }
}

function spawnObstacle() {
    const type = Math.random() < 0.5 ? 'cactus' : 'box';
    const baseHeight = type === 'cactus' ? randomInRange(34, 58) : randomInRange(26, 48);
    const width = type === 'cactus' ? randomInRange(18, 27) : randomInRange(22, 36);
    const mode = getModeConfig();
    const streakFactor = getStreakDifficultyFactor();

    let spawnX = state.width + randomInRange(
        mode.offsetRange[0] * (1 - (streakFactor * 0.25)),
        mode.offsetRange[1] * (1 - (streakFactor * 0.2))
    );

    const lastObstacle = state.obstacles[state.obstacles.length - 1];
    if (lastObstacle) {
        const minGap = (mode.minGap * (1 - (streakFactor * 0.35))) + (state.speed * 24);
        spawnX = Math.max(spawnX, lastObstacle.x + lastObstacle.width + minGap);
    }

    state.obstacles.push({
        type,
        x: spawnX,
        width,
        height: baseHeight,
        passed: false
    });
}

function intersects(a, b) {
    return (
        a.x < b.x + b.width &&
        a.x + a.width > b.x &&
        a.y < b.y + b.height &&
        a.y + a.height > b.y
    );
}

function updateGame(deltaMs) {
    const step = deltaMs / 16.67;
    const streakFactor = getStreakDifficultyFactor();

    state.elapsedMs += deltaMs;
    state.score += deltaMs * 0.01;
    state.speed = Math.min(6.15, state.baseSpeed + (state.elapsedMs * 0.00008) + (streakFactor * 1.1));
    state.dino.velocityY += GRAVITY * step;
    state.dino.y += state.dino.velocityY * step;

    if (state.dino.y >= state.groundY - state.dino.height) {
        state.dino.y = state.groundY - state.dino.height;
        state.dino.velocityY = 0;
        state.dino.onGround = true;
    }

    const laneSpeed = state.speed * state.modeVelocityScale * (1 + (streakFactor * 0.35)) * step;
    state.dino.legPhase += laneSpeed * 0.075;
    state.distance += laneSpeed;

    state.clouds.forEach((cloud) => {
        cloud.x -= laneSpeed * cloud.speedFactor;
        if (cloud.x + cloud.width < -20) {
            cloud.x = state.width + randomInRange(20, 180);
            cloud.y = randomInRange(36, 128);
        }
    });

    state.stars.forEach((star) => {
        star.x -= laneSpeed * star.speedFactor;
        if (star.x < -8) {
            star.x = state.width + randomInRange(8, 180);
            star.y = randomInRange(12, state.height * 0.62);
        }
        star.twinkle += 0.015 * step;
    });

    state.orbitals.forEach((orbital) => {
        orbital.x -= laneSpeed * orbital.speedFactor;
        if (orbital.x + orbital.radius * 2 < -24) {
            orbital.x = state.width + randomInRange(280, 560);
            orbital.y = orbital.type === 'sun' ? randomInRange(46, 92) : randomInRange(72, 118);
        }
    });

    state.obstacleSpawnMs -= deltaMs;
    if (state.obstacleSpawnMs <= 0) {
        spawnObstacle();
        state.obstacleSpawnMs = getNextObstacleDelay();
    }

    state.obstacles.forEach((obstacle) => {
        obstacle.x -= laneSpeed;
    });

    const dinoHitbox = {
        x: state.dino.x + state.dino.width * 0.14,
        y: state.dino.y + state.dino.height * 0.08,
        width: state.dino.width * 0.78,
        height: state.dino.height * 0.9
    };

    for (const obstacle of state.obstacles) {
        const hitbox = {
            x: obstacle.x + 2,
            y: state.groundY - obstacle.height,
            width: obstacle.width - 3,
            height: obstacle.height
        };

        if (intersects(dinoHitbox, hitbox)) {
            state.bestStreak = Math.max(state.bestStreak, state.streak);
            resetRun(true);
            return;
        }

        if (!obstacle.passed && obstacle.x + obstacle.width < state.dino.x - 4) {
            obstacle.passed = true;
            state.streak += 1;
            state.bestStreak = Math.max(state.bestStreak, state.streak);
            state.score += 24 + (state.streak * 4.5);
        }
    }

    state.obstacles = state.obstacles.filter((obstacle) => obstacle.x + obstacle.width > -24);
}

function drawStar(star) {
    const brightness = 0.25 + Math.abs(Math.sin(star.twinkle)) * 0.18;
    ctx.fillStyle = `rgba(226, 240, 211, ${brightness})`;
    ctx.beginPath();
    ctx.arc(star.x, star.y, star.size * 0.45, 0, Math.PI * 2);
    ctx.fill();
}

function drawCloud(cloud) {
    const height = cloud.width * 0.26;
    ctx.fillStyle = 'rgba(178, 215, 197, 0.15)';
    ctx.beginPath();
    ctx.moveTo(cloud.x, cloud.y);
    ctx.bezierCurveTo(cloud.x - height * 0.2, cloud.y - height * 0.6,
        cloud.x + height * 0.3, cloud.y - height, cloud.x + height, cloud.y - height * 0.65);
    ctx.bezierCurveTo(cloud.x + height * 1.3, cloud.y - height * 1.5,
        cloud.x + height * 2.3, cloud.y - height * 1.4, cloud.x + height * 2.6, cloud.y - height * 0.6);
    ctx.bezierCurveTo(cloud.x + cloud.width, cloud.y - height * 0.6,
        cloud.x + cloud.width, cloud.y, cloud.x + cloud.width, cloud.y);
    ctx.closePath();
    ctx.fill();
}

function drawSunOrMoon(orbital) {
    ctx.save();
    ctx.fillStyle = orbital.type === 'sun' ? '#e1cd98' : '#c8dfd1';
    ctx.globalAlpha = 0.82;
    ctx.beginPath();
    ctx.arc(orbital.x, orbital.y, orbital.radius, 0, Math.PI * 2);
    ctx.fill();

    if (orbital.type === 'moon') {
        ctx.globalAlpha = 1;
        ctx.fillStyle = skyGradient;
        ctx.beginPath();
        ctx.arc(orbital.x + 8, orbital.y - 5, orbital.radius * 0.85, 0, Math.PI * 2);
        ctx.fill();
    }
    ctx.restore();
}

function drawHills() {
    const hillWidth = 260;
    const offset = (state.distance * 0.12) % hillWidth;
    ctx.fillStyle = '#244639';
    ctx.beginPath();
    ctx.moveTo(0, state.groundY);
    for (let x = -offset - hillWidth; x < state.width + hillWidth; x += hillWidth) {
        ctx.quadraticCurveTo(x + hillWidth / 2, state.groundY - 95, x + hillWidth, state.groundY);
    }
    ctx.lineTo(state.width, state.groundY);
    ctx.closePath();
    ctx.fill();

    ctx.fillStyle = '#315442';
    ctx.beginPath();
    ctx.moveTo(0, state.groundY);
    for (let x = -(state.distance * 0.25 % 180) - 180; x < state.width + 180; x += 180) {
        ctx.quadraticCurveTo(x + 90, state.groundY - 42, x + 180, state.groundY);
    }
    ctx.lineTo(state.width, state.groundY);
    ctx.closePath();
    ctx.fill();
}

function drawGround() {
    ctx.fillStyle = '#203d2d';
    ctx.fillRect(0, state.groundY, state.width, state.height - state.groundY);
    ctx.fillStyle = '#83ad81';
    ctx.fillRect(0, state.groundY, state.width, 3);

    const offset = state.distance % 46;
    ctx.strokeStyle = '#62805c';
    ctx.lineWidth = 1.5;
    for (let x = -offset; x < state.width + 46; x += 46) {
        ctx.beginPath();
        ctx.moveTo(x, state.groundY + 14);
        ctx.lineTo(x + 10, state.groundY + 14);
        ctx.moveTo(x + 25, state.groundY + 30);
        ctx.lineTo(x + 31, state.groundY + 30);
        ctx.stroke();
    }
}

function drawLeg(x, swing, lift, color) {
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.moveTo(x - 4, 42);
    ctx.quadraticCurveTo(x + 4, 42, x + 5, 50);
    ctx.lineTo(x + 7 + swing, 57 - lift);
    ctx.quadraticCurveTo(x + 13 + swing, 57 - lift, x + 13 + swing, 61 - lift);
    ctx.lineTo(x + 13 + swing, 63 - lift);
    ctx.lineTo(x + swing, 63 - lift);
    ctx.lineTo(x - 3, 53);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
}

function drawDino() {
    const dino = state.dino;
    const stride = dino.onGround ? Math.sin(dino.legPhase) : 0;
    const bob = dino.onGround ? Math.abs(stride) * 1.2 : 0;

    ctx.save();
    ctx.translate(dino.x, dino.y - bob);
    ctx.scale(dino.width / 64, dino.height / 64);
    ctx.strokeStyle = OUTLINE_COLOR;
    ctx.lineWidth = 1.8;
    ctx.lineJoin = 'round';
    ctx.lineCap = 'round';

    drawLeg(23, -stride * 5, Math.max(0, stride) * 4, '#77a88b');
    drawLeg(38, stride * 5, Math.max(0, -stride) * 4, '#9ccfab');

    ctx.fillStyle = '#b8dfb9';
    ctx.beginPath();
    ctx.moveTo(21, 49);
    ctx.bezierCurveTo(14, 48, 10, 42, 9, 35);
    ctx.quadraticCurveTo(4, 33, 0, 28 + stride);
    ctx.quadraticCurveTo(8, 27, 11, 21);
    ctx.bezierCurveTo(16, 15, 22, 13, 30, 15);
    ctx.quadraticCurveTo(34, 16, 36, 9);
    ctx.quadraticCurveTo(38, 3, 45, 4);
    ctx.lineTo(52, 4);
    ctx.quadraticCurveTo(63, 4, 63, 14);
    ctx.lineTo(63, 21);
    ctx.quadraticCurveTo(63, 26, 57, 26);
    ctx.lineTo(51, 26);
    ctx.quadraticCurveTo(50, 39, 44, 45);
    ctx.quadraticCurveTo(36, 52, 21, 49);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = '#d8ebc9';
    ctx.beginPath();
    ctx.ellipse(30, 37, 11, 8, -0.1, 0, Math.PI * 2);
    ctx.fill();

    ctx.strokeStyle = '#56866b';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(14, 24);
    ctx.lineTo(16, 21);
    ctx.moveTo(20, 20);
    ctx.lineTo(22, 17);
    ctx.moveTo(26, 19);
    ctx.lineTo(28, 17);
    ctx.moveTo(42, 32);
    ctx.lineTo(47, 35 + stride * 0.5);
    ctx.lineTo(50, 33 + stride * 0.5);
    ctx.stroke();

    ctx.fillStyle = '#173328';
    ctx.beginPath();
    ctx.arc(52, 13, 2, 0, Math.PI * 2);
    ctx.arc(60, 19, 0.9, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#f4fff1';
    ctx.beginPath();
    ctx.arc(52.6, 12.4, 0.65, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
}

function drawObstacle(obstacle) {
    const x = obstacle.x;
    const y = state.groundY - obstacle.height;
    const width = obstacle.width;
    const height = obstacle.height;

    ctx.save();
    ctx.strokeStyle = OUTLINE_COLOR;
    ctx.lineWidth = 1.8;
    ctx.lineJoin = 'round';

    if (obstacle.type === 'cactus') {
        ctx.fillStyle = '#83b584';
        ctx.beginPath();
        ctx.moveTo(x + width * 0.35, state.groundY);
        ctx.lineTo(x + width * 0.35, y + height * 0.55);
        ctx.lineTo(x + width * 0.12, y + height * 0.55);
        ctx.quadraticCurveTo(x, y + height * 0.55, x, y + height * 0.42);
        ctx.lineTo(x, y + height * 0.3);
        ctx.quadraticCurveTo(x, y + height * 0.22, x + width * 0.1, y + height * 0.22);
        ctx.quadraticCurveTo(x + width * 0.2, y + height * 0.22, x + width * 0.2, y + height * 0.3);
        ctx.lineTo(x + width * 0.2, y + height * 0.38);
        ctx.lineTo(x + width * 0.35, y + height * 0.38);
        ctx.lineTo(x + width * 0.35, y + height * 0.13);
        ctx.quadraticCurveTo(x + width * 0.35, y, x + width * 0.5, y);
        ctx.quadraticCurveTo(x + width * 0.65, y, x + width * 0.65, y + height * 0.13);
        ctx.lineTo(x + width * 0.65, y + height * 0.48);
        ctx.lineTo(x + width * 0.8, y + height * 0.48);
        ctx.lineTo(x + width * 0.8, y + height * 0.38);
        ctx.quadraticCurveTo(x + width * 0.8, y + height * 0.3, x + width * 0.9, y + height * 0.3);
        ctx.quadraticCurveTo(x + width, y + height * 0.3, x + width, y + height * 0.38);
        ctx.lineTo(x + width, y + height * 0.52);
        ctx.quadraticCurveTo(x + width, y + height * 0.65, x + width * 0.88, y + height * 0.65);
        ctx.lineTo(x + width * 0.65, y + height * 0.65);
        ctx.lineTo(x + width * 0.65, state.groundY);
    } else {
        ctx.fillStyle = '#a0ad97';
        ctx.beginPath();
        ctx.moveTo(x, state.groundY);
        ctx.lineTo(x + width * 0.12, y + height * 0.35);
        ctx.lineTo(x + width * 0.38, y);
        ctx.lineTo(x + width * 0.72, y + height * 0.08);
        ctx.lineTo(x + width, y + height * 0.58);
        ctx.lineTo(x + width, state.groundY);
    }

    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.restore();
}

function updateStatistics() {
    const values = {
        score: String(Math.floor(state.score)),
        streak: String(state.streak),
        best: String(state.bestStreak),
        time: `${Math.floor(state.elapsedMs / 1000)}s`,
        chaos: `×${(1 + state.streak * 0.08).toFixed(2)}`,
    };

    for (const [name, value] of Object.entries(values)) {
        if (statistics[name].textContent !== value) {
            statistics[name].textContent = value;
        }
    }
}

function render() {
    ctx.fillStyle = skyGradient;
    ctx.fillRect(0, 0, state.width, state.height);
    state.stars.forEach(drawStar);
    state.orbitals.forEach(drawSunOrMoon);
    state.clouds.forEach(drawCloud);
    drawHills();
    drawGround();
    state.obstacles.forEach(drawObstacle);
    drawDino();
    updateStatistics();
}

function gameLoop(timestamp) {
    if (state.lastFrameTime === 0) {
        state.lastFrameTime = timestamp;
    }

    const deltaMs = Math.min(34, timestamp - state.lastFrameTime);
    state.lastFrameTime = timestamp;

    updateGame(deltaMs);
    render();
    window.requestAnimationFrame(gameLoop);
}

function attachInput() {
    canvas.addEventListener('pointerdown', () => {
        onJump();
    });

    jumpButton.addEventListener('click', onJump);

    window.addEventListener('keydown', (event) => {
        if (event.target instanceof Element && event.target.closest('a, button, input, select, textarea, [contenteditable="true"]')) {
            return;
        }

        if (event.code === 'Space' || event.code === 'ArrowUp') {
            event.preventDefault();
            onJump();
        }
    });

    colorButtons.forEach((button) => {
        button.addEventListener('click', () => {
            const selected = button.dataset.color;
            if (selected) {
                setBackgroundColor(selected);
            }
        });
    });

    modeButtons.forEach((button) => {
        button.addEventListener('click', () => {
            const mode = button.dataset.mode;
            if (mode) {
                setMode(mode);
            }
        });
    });
}

setCanvasSize();
setupSkyElements();
attachInput();
setBackgroundColor(DEFAULT_BACKGROUND);
setMode('fast');
resetRun(false);
window.requestAnimationFrame(gameLoop);
window.addEventListener('resize', setCanvasSize);
