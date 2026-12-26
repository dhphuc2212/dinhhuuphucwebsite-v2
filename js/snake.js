window.initSnakeGame = function () {
  const canvas = document.getElementById("snakeCanvas");
  const scoreEl = document.getElementById("snakeScore");
  const highEl = document.getElementById("snakeHighScore");
  const startBtn = document.getElementById("snakeStartBtn");
  const pauseBtn = document.getElementById("snakePauseBtn");
  if (!canvas) return;

  if (window.initSnakeGame._cleanup) {
    window.initSnakeGame._cleanup();
  }

  const ctx = canvas.getContext("2d");
  const GRID = 20;
  const TILE = canvas.width / GRID;

  let snake = [{ x: 10, y: 10 }];
  let food = { x: 15, y: 10 };
  let dx = 1;
  let dy = 0;
  let nextDx = 1;
  let nextDy = 0;
  let score = 0;
  let highScore = 0;
  try {
    highScore = Number(localStorage.getItem("dhp_snake_high") || 0) || 0;
  } catch {}
  let timer = null;
  let paused = false;

  if (highEl) highEl.textContent = highScore;

  function stopLoop() {
    if (timer) {
      clearInterval(timer);
      timer = null;
    }
  }

  function randomFood() {
    const occupied = new Set(snake.map((p) => `${p.x},${p.y}`));
    const freeCells = [];
    for (let x = 0; x < GRID; x++) {
      for (let y = 0; y < GRID; y++) {
        if (!occupied.has(`${x},${y}`)) freeCells.push({ x, y });
      }
    }
    if (freeCells.length === 0) return;
    food = freeCells[Math.floor(Math.random() * freeCells.length)];
  }

  function draw() {
    ctx.fillStyle = "#09090b";
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    ctx.fillStyle = "#f43f5e";
    ctx.beginPath();
    ctx.arc(food.x * TILE + TILE / 2, food.y * TILE + TILE / 2, TILE / 2.4, 0, Math.PI * 2);
    ctx.fill();

    snake.forEach((part, idx) => {
      ctx.fillStyle = idx === 0 ? "#10b981" : "#34d399";
      ctx.fillRect(part.x * TILE + 1, part.y * TILE + 1, TILE - 2, TILE - 2);
    });
  }

  function step() {
    if (!canvas.isConnected) {
      stopLoop();
      return;
    }
    if (paused) return;

    dx = nextDx;
    dy = nextDy;
    const head = { x: snake[0].x + dx, y: snake[0].y + dy };

    const hitWall = head.x < 0 || head.x >= GRID || head.y < 0 || head.y >= GRID;
    const hitSelf = snake.some((p) => p.x === head.x && p.y === head.y);

    if (hitWall || hitSelf) {
      stopLoop();
      window.showToast?.(`Thua rồi! Điểm của bạn: ${score}`);
      return;
    }

    snake.unshift(head);

    if (head.x === food.x && head.y === food.y) {
      score += 10;
      if (scoreEl) scoreEl.textContent = score;
      if (score > highScore) {
        highScore = score;
        try { localStorage.setItem("dhp_snake_high", String(highScore)); } catch {}
        if (highEl) highEl.textContent = highScore;
      }
      randomFood();
    } else {
      snake.pop();
    }

    draw();
  }

  function setDirection(dir) {
    if (dir === "UP" && dy !== 1) { nextDx = 0; nextDy = -1; }
    if (dir === "DOWN" && dy !== -1) { nextDx = 0; nextDy = 1; }
    if (dir === "LEFT" && dx !== 1) { nextDx = -1; nextDy = 0; }
    if (dir === "RIGHT" && dx !== -1) { nextDx = 1; nextDy = 0; }
  }

  function startGame() {
    snake = [{ x: 10, y: 10 }];
    dx = 1;
    dy = 0;
    nextDx = 1;
    nextDy = 0;
    score = 0;
    paused = false;
    if (pauseBtn) pauseBtn.textContent = "Tạm dừng";
    if (scoreEl) scoreEl.textContent = "0";
    randomFood();
    draw();
    stopLoop();
    timer = setInterval(step, 130);
  }

  startBtn?.addEventListener("click", startGame);
  pauseBtn?.addEventListener("click", () => {
    if (!timer) return;
    paused = !paused;
    pauseBtn.textContent = paused ? "Tiếp tục" : "Tạm dừng";
  });

  document.querySelectorAll(".dpad-btn").forEach((btn) => {
    btn.addEventListener("click", () => setDirection(btn.dataset.dir));
  });

  // Hỗ trợ vuốt cảm ứng (Swipe) trực tiếp trên khung Canvas cho điện thoại
  let touchStartX = 0;
  let touchStartY = 0;
  canvas.addEventListener(
    "touchstart",
    (e) => {
      const t = e.touches[0];
      touchStartX = t.clientX;
      touchStartY = t.clientY;
    },
    { passive: true }
  );

  canvas.addEventListener(
    "touchmove",
    (e) => {
      if (timer) e.preventDefault();
    },
    { passive: false }
  );

  canvas.addEventListener(
    "touchend",
    (e) => {
      const t = e.changedTouches[0];
      const diffX = t.clientX - touchStartX;
      const diffY = t.clientY - touchStartY;
      if (Math.abs(diffX) < 18 && Math.abs(diffY) < 18) return;

      if (Math.abs(diffX) > Math.abs(diffY)) {
        setDirection(diffX > 0 ? "RIGHT" : "LEFT");
      } else {
        setDirection(diffY > 0 ? "DOWN" : "UP");
      }
    },
    { passive: true }
  );

  const onKeyDown = (e) => {
    const panel = document.getElementById("gamePanelSnake");
    if (!panel || panel.classList.contains("hidden") || !canvas.isConnected) return;
    const key = e.key.toLowerCase();
    if (key === "arrowup" || key === "w") { e.preventDefault(); setDirection("UP"); }
    if (key === "arrowdown" || key === "s") { e.preventDefault(); setDirection("DOWN"); }
    if (key === "arrowleft" || key === "a") { e.preventDefault(); setDirection("LEFT"); }
    if (key === "arrowright" || key === "d") { e.preventDefault(); setDirection("RIGHT"); }
  };

  window.addEventListener("keydown", onKeyDown);
  window.initSnakeGame._cleanup = () => {
    stopLoop();
    window.removeEventListener("keydown", onKeyDown);
  };

  draw();
};
