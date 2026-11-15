/**
 * Othello (Reversi)
 * Modes: two players, or player (Black) vs AI (White) with easy / medium / hard levels.
 * Status text is stored as a translation key so it updates on language change.
 */
(() => {
  const { t, fmt } = window.i18n;

  const BLACK = "B";
  const WHITE = "W";
  const HUMAN = BLACK;
  const AI = WHITE;
  const AI_DELAY_MS = 400;
  const HARD_DEPTH = 4;
  const SIZE = 8;
  const COLS = "ABCDEFGH";

  // Eight directions as [row, col] steps
  const DIRS = [
    [-1, -1],
    [-1, 0],
    [-1, 1],
    [0, -1],
    [0, 1],
    [1, -1],
    [1, 0],
    [1, 1],
  ];

  // Positional weights: corners are valuable, squares next to corners are risky
  const WEIGHTS = [
    100, -20, 10, 5, 5, 10, -20, 100, -20, -50, -2, -2, -2, -2, -50, -20, 10,
    -2, -1, -1, -1, -1, -2, 10, 5, -2, -1, -1, -1, -1, -2, 5, 5, -2, -1, -1, -1,
    -1, -2, 5, 10, -2, -1, -1, -1, -1, -2, 10, -20, -50, -2, -2, -2, -2, -50,
    -20, 100, -20, 10, 5, 5, 10, -20, 100,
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
  const blackCountEl = document.getElementById("blackCount");
  const whiteCountEl = document.getElementById("whiteCount");
  const modeButtons = document.querySelectorAll("[data-mode]");
  const levelButtons = document.querySelectorAll("[data-level]");

  // State
  let board = [];
  let current = BLACK;
  let gameOver = false;
  let mode = "pvp"; // "pvp" | "ai"
  let level = "medium"; // "easy" | "medium" | "hard"
  let lastMove = null;
  let aiTimer = null;
  let stats = { wins: 0, losses: 0, draws: 0 }; // AI mode only, session only
  let statusKey = "othello.status.blackTurn";
  let statusVars = {};

  // Build the 64 cells once
  const cells = Array.from({ length: 64 }, (_, i) => {
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = "othello-cell";
    btn.addEventListener("click", () => onCellClick(i));
    boardEl.appendChild(btn);
    return btn;
  });

  // Board helpers
  const other = (p) => (p === BLACK ? WHITE : BLACK);
  const rowOf = (i) => Math.floor(i / SIZE);
  const colOf = (i) => i % SIZE;
  const inside = (r, c) => r >= 0 && r < SIZE && c >= 0 && c < SIZE;
  const indexOf = (r, c) => r * SIZE + c;
  const randomOf = (arr) => arr[Math.floor(Math.random() * arr.length)];
  const nameOf = (p) => t(p === BLACK ? "othello.black" : "othello.white");

  function initialBoard() {
    const b = Array(64).fill(null);
    b[27] = WHITE; // d4
    b[36] = WHITE; // e5
    b[28] = BLACK; // e4
    b[35] = BLACK; // d5
    return b;
  }

  /** Returns the opponent discs that `player` would flip by playing at `index`. */
  function getFlips(b, index, player) {
    if (b[index] !== null) return [];
    const opp = other(player);
    const r0 = rowOf(index);
    const c0 = colOf(index);
    const flips = [];

    for (const [dr, dc] of DIRS) {
      const line = [];
      let r = r0 + dr;
      let c = c0 + dc;
      while (inside(r, c) && b[indexOf(r, c)] === opp) {
        line.push(indexOf(r, c));
        r += dr;
        c += dc;
      }
      // The run is only capturable if it ends on one of the player's own discs
      if (line.length && inside(r, c) && b[indexOf(r, c)] === player) {
        flips.push(...line);
      }
    }
    return flips;
  }

  function legalMoves(b, player) {
    const moves = [];
    for (let i = 0; i < 64; i++) {
      if (getFlips(b, i, player).length > 0) moves.push(i);
    }
    return moves;
  }

  /** Returns a new board with the move applied. Assumes the move is legal. */
  function applyMove(b, index, player) {
    const next = b.slice();
    next[index] = player;
    for (const f of getFlips(b, index, player)) next[f] = player;
    return next;
  }

  function countPieces(b) {
    let black = 0;
    let white = 0;
    for (const v of b) {
      if (v === BLACK) black++;
      else if (v === WHITE) white++;
    }
    return { [BLACK]: black, [WHITE]: white };
  }

  // AI
  /** Positional score from the AI's point of view. Positive is good for AI. */
  function evaluate(b, ai) {
    let score = 0;
    for (let i = 0; i < 64; i++) {
      if (b[i] === ai) score += WEIGHTS[i];
      else if (b[i] === other(ai)) score -= WEIGHTS[i];
    }
    return score;
  }

  /** Score for a finished game: piece difference, scaled so wins dominate. */
  function finalScore(b, ai) {
    const c = countPieces(b);
    return (c[ai] - c[other(ai)]) * 1000;
  }

  /** Minimax with alpha-beta pruning. Handles passes without spending depth. */
  function minimax(b, player, depth, alpha, beta, ai) {
    const moves = legalMoves(b, player);

    if (moves.length === 0) {
      if (legalMoves(b, other(player)).length === 0) return finalScore(b, ai);
      return minimax(b, other(player), depth, alpha, beta, ai); // pass
    }
    if (depth === 0) return evaluate(b, ai);

    const maximizing = player === ai;
    let value = maximizing ? -Infinity : Infinity;

    for (const i of moves) {
      const score = minimax(
        applyMove(b, i, player),
        other(player),
        depth - 1,
        alpha,
        beta,
        ai,
      );
      if (maximizing) {
        value = Math.max(value, score);
        alpha = Math.max(alpha, score);
      } else {
        value = Math.min(value, score);
        beta = Math.min(beta, score);
      }
      if (alpha >= beta) break;
    }
    return value;
  }

  function pickAiMove() {
    const moves = legalMoves(board, AI);

    if (level === "easy") return randomOf(moves);

    if (level === "medium") {
      // Favour corners and many flips; random tie-break via the fractional part
      let best = moves[0];
      let bestScore = -Infinity;
      for (const i of moves) {
        const score =
          WEIGHTS[i] * 3 + getFlips(board, i, AI).length + Math.random();
        if (score > bestScore) {
          bestScore = score;
          best = i;
        }
      }
      return best;
    }

    // hard: minimax with alpha-beta
    let best = moves[0];
    let bestScore = -Infinity;
    for (const i of moves) {
      const score = minimax(
        applyMove(board, i, AI),
        other(AI),
        HARD_DEPTH - 1,
        -Infinity,
        Infinity,
        AI,
      );
      if (score > bestScore) {
        bestScore = score;
        best = i;
      }
    }
    return best;
  }

  // Rendering
  /** Squares to hint: only on the human's turn in AI mode, always in two-player mode. */
  function hintSet() {
    if (gameOver) return new Set();
    if (mode === "ai" && current !== HUMAN) return new Set();
    return new Set(legalMoves(board, current));
  }

  function render() {
    const hints = hintSet();
    cells.forEach((btn, i) => {
      const mark = board[i];
      btn.disabled = gameOver || mark !== null;
      btn.classList.toggle("is-black", mark === BLACK);
      btn.classList.toggle("is-white", mark === WHITE);
      btn.classList.toggle("is-legal", hints.has(i));
      btn.classList.toggle("is-last", i === lastMove);
      btn.setAttribute(
        "aria-label",
        t("othello.cell", { c: COLS[colOf(i)] + (rowOf(i) + 1) }),
      );
    });

    const counts = countPieces(board);
    blackCountEl.textContent = fmt(counts[BLACK]);
    whiteCountEl.textContent = fmt(counts[WHITE]);
  }

  function renderStatus() {
    const vars = { ...statusVars };
    if (vars.p) vars.p = nameOf(vars.p); // resolve colour name in the current language
    statusEl.textContent = t(statusKey, vars);
  }

  function setStatus(key, vars = {}) {
    statusKey = key;
    statusVars = vars;
    renderStatus();
  }

  function turnStatus() {
    if (mode === "pvp") {
      return [
        current === BLACK
          ? "othello.status.blackTurn"
          : "othello.status.whiteTurn",
        {},
      ];
    }
    return current === HUMAN
      ? ["othello.status.yourTurn", {}]
      : ["othello.status.thinking", {}];
  }

  function endStatus(winner) {
    if (winner === null) return ["othello.status.draw", {}];
    if (mode === "pvp") {
      return [
        winner === BLACK
          ? "othello.status.blackWin"
          : "othello.status.whiteWin",
        {},
      ];
    }
    return winner === HUMAN
      ? ["othello.status.youWin", {}]
      : ["othello.status.cpuWin", {}];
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
  /** Plays `player`'s move at `i`, then hands the turn over. */
  function place(i, player) {
    board = applyMove(board, i, player);
    lastMove = i;
    current = other(player);
    advance();
  }

  /** Decides who moves next: handles passes, the end of the game, and the AI turn. */
  function advance() {
    let passer = null;

    if (legalMoves(board, current).length === 0) {
      if (legalMoves(board, other(current)).length === 0) {
        finish();
        return;
      }
      passer = current;
      current = other(current);
    }

    render();
    if (passer) setStatus("othello.status.pass", { p: passer });
    else setStatus(...turnStatus());
    scheduleAi();
  }

  function finish() {
    gameOver = true;
    render();
    const c = countPieces(board);
    let winner = null;
    if (c[BLACK] > c[WHITE]) winner = BLACK;
    else if (c[WHITE] > c[BLACK]) winner = WHITE;
    setStatus(...endStatus(winner));
    recordResult(winner);
  }

  function scheduleAi() {
    if (mode !== "ai" || gameOver || current !== AI) return;
    clearTimeout(aiTimer);
    aiTimer = setTimeout(() => {
      aiTimer = null;
      setStatus("othello.status.thinking");
      place(pickAiMove(), AI);
    }, AI_DELAY_MS);
  }

  function onCellClick(i) {
    if (gameOver || board[i] !== null) return;
    if (mode === "ai" && current === AI) return;
    if (getFlips(board, i, current).length === 0) return; // not a legal move

    place(i, current);
  }

  function resetGame() {
    clearTimeout(aiTimer);
    aiTimer = null;
    board = initialBoard();
    current = BLACK;
    gameOver = false;
    lastMove = null;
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
