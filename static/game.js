const canvas = document.querySelector("#game");
const ctx = canvas.getContext("2d");
const scoreEl = document.querySelector("#score");
const bestEl = document.querySelector("#best");
const livesEl = document.querySelector("#lives");
const overlay = document.querySelector("#overlay");
const startButton = document.querySelector("#startButton");

let liveReloadVersion = "";
if (["localhost", "127.0.0.1"].includes(window.location.hostname)) {
  window.__orbitLiveReload = (nextVersion) => {
    if (liveReloadVersion && liveReloadVersion !== nextVersion) window.location.reload();
    liveReloadVersion = nextVersion;
  };

  setInterval(() => {
    try {
      const script = document.createElement("script");
      script.src = `/version.js?t=${Date.now()}`;
      script.onload = () => script.remove();
      script.onerror = () => script.remove();
      document.head.appendChild(script);
    } catch {
      // 개발 서버가 재시작되는 순간에는 다음 주기에서 다시 연결한다.
    }
  }, 1000);
}

const keys = new Set();
const player = { x: 120, y: 270, r: 18, speed: 360 };
const state = {
  running: false,
  lastTime: 0,
  score: 0,
  best: Number(localStorage.getItem("orbit-best") || 0),
  lives: 3,
  bullets: [],
  stars: [],
  rocks: [],
  fireTimer: 0,
  spawnTimer: 0,
  starTimer: 0,
};

bestEl.textContent = state.best;

function resetGame() {
  player.x = 120;
  player.y = canvas.height / 2;
  state.score = 0;
  state.lives = 3;
  state.bullets = [];
  state.stars = [];
  state.rocks = [];
  state.fireTimer = 0;
  state.spawnTimer = 0;
  state.starTimer = 0;
  state.lastTime = performance.now();
  state.running = true;
  overlay.classList.add("hidden");
  syncHud();
  requestAnimationFrame(loop);
}

function syncHud() {
  scoreEl.textContent = state.score;
  bestEl.textContent = state.best;
  livesEl.textContent = state.lives;
}

function rand(min, max) {
  return Math.random() * (max - min) + min;
}

function spawnRock() {
  const radius = rand(18, 34);
  const hp = Math.max(1, Math.ceil((radius - 12) / 6));
  state.rocks.push({
    x: canvas.width + 40,
    y: rand(42, canvas.height - 42),
    r: radius,
    hp,
    maxHp: hp,
    vx: rand(190, 320) + state.score * 2,
    spin: rand(-4, 4),
    angle: 0,
    hitFlash: 0,
  });
}

function spawnStar() {
  state.stars.push({
    x: canvas.width + 30,
    y: rand(36, canvas.height - 36),
    r: 12,
    vx: rand(140, 220),
    phase: rand(0, Math.PI * 2),
  });
}

function movePlayer(dt) {
  let dx = 0;
  let dy = 0;
  if (keys.has("ArrowLeft") || keys.has("a")) dx -= 1;
  if (keys.has("ArrowRight") || keys.has("d")) dx += 1;
  if (keys.has("ArrowUp") || keys.has("w")) dy -= 1;
  if (keys.has("ArrowDown") || keys.has("s")) dy += 1;

  if (dx || dy) {
    const length = Math.hypot(dx, dy);
    player.x += (dx / length) * player.speed * dt;
    player.y += (dy / length) * player.speed * dt;
  }

  player.x = Math.max(player.r, Math.min(canvas.width - player.r, player.x));
  player.y = Math.max(player.r, Math.min(canvas.height - player.r, player.y));
}

function updateEntities(dt) {
  state.spawnTimer -= dt;
  state.starTimer -= dt;
  state.fireTimer -= dt;

  if (state.fireTimer <= 0) {
    state.bullets.push({
      x: player.x + 26,
      y: player.y,
      r: 5,
      vx: 620,
    });
    state.fireTimer = 0.18;
  }

  if (state.spawnTimer <= 0) {
    spawnRock();
    state.spawnTimer = Math.max(0.34, 0.95 - state.score * 0.012);
  }
  if (state.starTimer <= 0) {
    spawnStar();
    state.starTimer = rand(0.7, 1.25);
  }

  for (const rock of state.rocks) {
    rock.x -= rock.vx * dt;
    rock.angle += rock.spin * dt;
    rock.hitFlash = Math.max(0, rock.hitFlash - dt);
  }
  for (const bullet of state.bullets) {
    bullet.x += bullet.vx * dt;
  }
  for (const star of state.stars) {
    star.x -= star.vx * dt;
    star.phase += dt * 6;
  }

  state.bullets = state.bullets.filter((bullet) => bullet.x < canvas.width + 30);
  state.rocks = state.rocks.filter((rock) => rock.x > -80);
  state.stars = state.stars.filter((star) => star.x > -40);
}

function collide(a, b) {
  return Math.hypot(a.x - b.x, a.y - b.y) < a.r + b.r;
}

function checkCollisions() {
  const activeBullets = [];
  for (const bullet of state.bullets) {
    const target = state.rocks.find((rock) => !rock.destroyed && collide(bullet, rock));
    if (!target) {
      activeBullets.push(bullet);
      continue;
    }

    target.hp -= 1;
    target.hitFlash = 0.08;
    if (target.hp <= 0) {
      target.destroyed = true;
      state.score += target.maxHp;
      state.best = Math.max(state.best, state.score);
      localStorage.setItem("orbit-best", state.best);
      syncHud();
    }
  }
  state.bullets = activeBullets;
  state.rocks = state.rocks.filter((rock) => !rock.destroyed);

  state.stars = state.stars.filter((star) => {
    if (!collide(player, star)) return true;
    state.score += 1;
    state.best = Math.max(state.best, state.score);
    localStorage.setItem("orbit-best", state.best);
    syncHud();
    return false;
  });

  for (const rock of state.rocks) {
    if (!rock.hit && collide(player, rock)) {
      rock.hit = true;
      state.lives -= 1;
      syncHud();
      if (state.lives <= 0) endGame();
    }
  }
}

function endGame() {
  state.running = false;
  overlay.querySelector("h2").textContent = "게임 종료";
  overlay.querySelector("p").textContent = `점수 ${state.score}점 · Space로 다시 시작`;
  startButton.textContent = "다시 시작";
  overlay.classList.remove("hidden");
}

function drawBackground() {
  ctx.fillStyle = "#090e17";
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  ctx.fillStyle = "rgba(247, 251, 255, 0.42)";
  for (let i = 0; i < 70; i += 1) {
    const x = (i * 149 + state.lastTime * 0.018) % canvas.width;
    const y = (i * 83) % canvas.height;
    ctx.fillRect(x, y, 2, 2);
  }
}

function drawPlayer() {
  ctx.save();
  ctx.translate(player.x, player.y);
  ctx.fillStyle = "#56e3b3";
  ctx.beginPath();
  ctx.moveTo(24, 0);
  ctx.lineTo(-18, -15);
  ctx.lineTo(-10, 0);
  ctx.lineTo(-18, 15);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = "#ffcc4d";
  ctx.fillRect(-25, -6, 12, 12);
  ctx.fillStyle = "#f7fbff";
  ctx.fillRect(10, -3, 24, 6);
  ctx.restore();
}

function drawBullet(bullet) {
  ctx.save();
  ctx.fillStyle = "#f7fbff";
  ctx.shadowBlur = 12;
  ctx.shadowColor = "#56e3b3";
  ctx.fillRect(bullet.x - 9, bullet.y - 3, 18, 6);
  ctx.restore();
}

function drawRock(rock) {
  ctx.save();
  ctx.translate(rock.x, rock.y);
  ctx.rotate(rock.angle);
  ctx.fillStyle = rock.hitFlash > 0 ? "#f7fbff" : rock.hit ? "#5b2630" : "#ff5c7a";
  ctx.beginPath();
  for (let i = 0; i < 9; i += 1) {
    const angle = (Math.PI * 2 * i) / 9;
    const radius = rock.r * (i % 2 ? 0.72 : 1);
    const x = Math.cos(angle) * radius;
    const y = Math.sin(angle) * radius;
    if (i === 0) ctx.moveTo(x, y);
    else ctx.lineTo(x, y);
  }
  ctx.closePath();
  ctx.fill();
  ctx.restore();

  const barWidth = rock.r * 1.7;
  const hpRatio = rock.hp / rock.maxHp;
  ctx.fillStyle = "rgba(247, 251, 255, 0.22)";
  ctx.fillRect(rock.x - barWidth / 2, rock.y - rock.r - 12, barWidth, 4);
  ctx.fillStyle = "#56e3b3";
  ctx.fillRect(rock.x - barWidth / 2, rock.y - rock.r - 12, barWidth * hpRatio, 4);
}

function drawStar(star) {
  const pulse = Math.sin(star.phase) * 2;
  ctx.save();
  ctx.translate(star.x, star.y);
  ctx.fillStyle = "#ffcc4d";
  ctx.beginPath();
  for (let i = 0; i < 10; i += 1) {
    const angle = -Math.PI / 2 + (Math.PI * 2 * i) / 10;
    const radius = i % 2 ? 6 + pulse : 14 + pulse;
    const x = Math.cos(angle) * radius;
    const y = Math.sin(angle) * radius;
    if (i === 0) ctx.moveTo(x, y);
    else ctx.lineTo(x, y);
  }
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}

function render() {
  drawBackground();
  for (const star of state.stars) drawStar(star);
  for (const bullet of state.bullets) drawBullet(bullet);
  for (const rock of state.rocks) drawRock(rock);
  drawPlayer();
}

function loop(now) {
  if (!state.running) return;
  const dt = Math.min((now - state.lastTime) / 1000, 0.032);
  state.lastTime = now;
  movePlayer(dt);
  updateEntities(dt);
  checkCollisions();
  render();
  requestAnimationFrame(loop);
}

window.addEventListener("keydown", (event) => {
  const key = event.key.length === 1 ? event.key.toLowerCase() : event.key;
  keys.add(key);
  if (event.code === "Space" && !state.running) resetGame();
});

window.addEventListener("keyup", (event) => {
  const key = event.key.length === 1 ? event.key.toLowerCase() : event.key;
  keys.delete(key);
});

startButton.addEventListener("click", resetGame);
render();
