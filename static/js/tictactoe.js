/**
 * Tic Tac Toe
 * Modes: two players, or player (X) vs AI (O) with easy / medium / hard levels.
 * Status text is stored as a translation key so it updates on language change.
 */
(() => {
  const { t, fmt } = window.i18n;

  const HUMAN = "X";
  const AI = "O";
  const AI_DELAY_MS = 400;
  const LINES = [
    [0, 1, 2],
    [3, 4, 5],
    [6, 7, 8], // rows
    [0, 3, 6],
    [1, 4, 7],
    [2, 5, 8], // columns
    [0, 4, 8],
    [2, 4, 6], // diagonals
  ];

  // DOM references
  const boardEl = document.getElementById("board");
  const statusEl = document.getElementById("status");
  const restartBtn = document.getElementById("restart");
  const levelGroup = document.getElementById("levelGroup");
  const statsEl = document.getElementById("stats");
  const winsEl = document.getElementById("wins");
  const lossesEl = document.getElementById("losses");
  const drawsEl = document.getElementById("draws");
  const modeButtons = document.querySelectorAll("[data-mode]");
  const levelButtons = document.querySelectorAll("[data-level]");

  // State
  let board = [];
  let current = HUMAN;
  let gameOver = false;
  let mode = "pvp"; // "pvp" | "ai"
  let level = "medium"; // "easy" | "medium" | "hard"
  let aiTimer = null;
  let stats = { wins: 0, losses: 0, draws: 0 }; // AI mode only, session only
  let statusKey = "status.turn";
  let statusVars = {};

  // Build the 9 cells once
  const cells = Array.from({ length: 9 }, (_, i) => {
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = "ttt-cell";
    btn.addEventListener("click", () => onCellClick(i));
    boardEl.appendChild(btn);
    return btn;
  });

  // Board helpers
  /** Returns { player, line } if someone has three in a row, otherwise null. */
  function getWinner(b) {
    for (const line of LINES) {
      const [a, c, d] = line;
      if (b[a] && b[a] === b[c] && b[a] === b[d]) {
        return { player: b[a], line };
      }
    }
    return null;
  }

  const emptyIndexes = (b) => b.flatMap((v, i) => (v === null ? [i] : []));
  const randomOf = (arr) => arr[Math.floor(Math.random() * arr.length)];

  // AI
  /** Returns a cell that completes three for `player`, or null. */
  function findWinningMove(b, player) {
    for (const i of emptyIndexes(b)) {
      b[i] = player;
      const wins = getWinner(b) !== null;
      b[i] = null;
      if (wins) return i;
    }
    return null;
  }

  /** Minimax: AI-favourable scores are positive; quicker wins score higher. */
  function minimax(b, aiTurn, depth) {
    const result = getWinner(b);
    if (result) return result.player === AI ? 10 - depth : depth - 10;
    if (emptyIndexes(b).length === 0) return 0;

    const scores = emptyIndexes(b).map((i) => {
      b[i] = aiTurn ? AI : HUMAN;
      const score = minimax(b, !aiTurn, depth + 1);
      b[i] = null;
      return score;
    });
    return aiTurn ? Math.max(...scores) : Math.min(...scores);
  }

  /** Picks the cell with the best minimax score for the AI. */
  function bestMove(b) {
    let bestScore = -Infinity;
    let move = null;
    for (const i of emptyIndexes(b)) {
      b[i] = AI;
      const score = minimax(b, false, 1);
      b[i] = null;
      if (score > bestScore) {
        bestScore = score;
        move = i;
      }
    }
    return move;
  }

  function pickAiMove() {
    const empty = emptyIndexes(board);
    if (level === "easy") return randomOf(empty);
    if (level === "medium") {
      return (
        findWinningMove(board, AI) ??
        findWinningMove(board, HUMAN) ??
        randomOf(empty)
      );
    }
    return bestMove(board); // hard: never loses
  }

  // Rendering
  function render() {
    cells.forEach((btn, i) => {
      const mark = board[i];
      btn.textContent = mark ?? "";
      btn.disabled = gameOver;
      btn.classList.toggle("x", mark === "X");
      btn.classList.toggle("o", mark === "O");
      btn.setAttribute("aria-label", t("ttt.cell", { n: fmt(i + 1) }));
    });
  }

  function renderStatus() {
    statusEl.textContent = t(statusKey, statusVars);
  }

  function setStatus(key, vars = {}) {
    statusKey = key;
    statusVars = vars;
    renderStatus();
  }

  function turnStatus() {
    if (mode === "pvp") return ["status.turn", { p: current }];
    return current === HUMAN
      ? ["status.yourTurn", {}]
      : ["status.thinking", {}];
  }

  function endStatus(winner) {
    if (winner === null) return ["status.draw", {}];
    if (mode === "pvp") return ["status.pvpWin", { p: winner }];
    return winner === HUMAN ? ["status.youWin", {}] : ["status.cpuWin", {}];
  }

  /** Updates AI win / loss / draw counters. Does nothing outside AI mode. */
  function recordResult(winner) {
    if (mode !== "ai") return;
    if (winner === HUMAN) stats.wins += 1;
    else if (winner === AI) stats.losses += 1;
    else stats.draws += 1;
    renderStats();
  }

  function renderStats() {
    winsEl.textContent = fmt(stats.wins);
    lossesEl.textContent = fmt(stats.losses);
    drawsEl.textContent = fmt(stats.draws);
    statsEl.hidden = mode !== "ai";
  }

  // Game flow
  /** Applies `player`'s move on cell `i` and advances the game. */
  function place(i, player) {
    board[i] = player;
    const result = getWinner(board);

    if (result || emptyIndexes(board).length === 0) {
      gameOver = true;
      render();
      if (result) result.line.forEach((j) => cells[j].classList.add("win"));
      const winner = result ? result.player : null;
      setStatus(...endStatus(winner));
      recordResult(winner);
      return;
    }

    current = player === HUMAN ? AI : HUMAN;
    render();
    setStatus(...turnStatus());
  }

  function onCellClick(i) {
    if (gameOver || board[i] !== null) return;
    if (mode === "ai" && current === AI) return;

    place(i, current);

    if (mode === "ai" && !gameOver) {
      aiTimer = setTimeout(() => {
        aiTimer = null;
        place(pickAiMove(), AI);
      }, AI_DELAY_MS);
    }
  }

  function resetGame() {
    clearTimeout(aiTimer);
    aiTimer = null;
    board = Array(9).fill(null);
    current = HUMAN;
    gameOver = false;
    cells.forEach((btn) => btn.classList.remove("win"));
    render();
    setStatus(...turnStatus());
  }

  // Settings
  function setMode(newMode) {
    mode = newMode;
    modeButtons.forEach((b) => {
      const active = b.dataset.mode === mode;
      b.classList.toggle("active", active);
      b.setAttribute("aria-pressed", active);
    });
    levelGroup.hidden = mode !== "ai";
    renderStats();
    resetGame();
  }

  function setLevel(newLevel) {
    level = newLevel;
    levelButtons.forEach((b) => {
      const active = b.dataset.level === level;
      b.classList.toggle("active", active);
      b.setAttribute("aria-pressed", active);
    });
    resetGame();
  }

  // Event bindings and init
  modeButtons.forEach((b) =>
    b.addEventListener("click", () => setMode(b.dataset.mode)),
  );
  levelButtons.forEach((b) =>
    b.addEventListener("click", () => setLevel(b.dataset.level)),
  );
  restartBtn.addEventListener("click", resetGame);

  window.addEventListener("langchange", () => {
    render();
    renderStatus();
    renderStats();
  });

  setMode(mode);
  setLevel(level);
})();
