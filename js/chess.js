(function () {
  function createPieceSvg(piece) {
  if (!piece) return "";
  const color = piece[0]; // "w" | "b"
  const type = piece[1];  // "k" | "q" | "r" | "b" | "n" | "p"
  const isWhite = color === "w";

  const fillMain = isWhite ? "#ffffff" : "#111827";
  const fillAccent = isWhite ? "#f1f5f9" : "#1f2937";
  const strokeMain = isWhite ? "#090d16" : "#090d16";
  const detailStroke = isWhite ? "#090d16" : "#e2e8f0";

  let paths = "";

  if (type === "p") {
    paths = `
      <circle cx="25" cy="15.5" r="6.2" fill="${fillMain}" stroke="${strokeMain}" stroke-width="2.4"/>
      <path d="M16 37.5c0-6.2 4.2-11.2 9-11.2s9 5 9 11.2H16z" fill="${fillMain}" stroke="${strokeMain}" stroke-width="2.4" stroke-linejoin="round"/>
      <rect x="13" y="37.5" width="24" height="4.5" rx="2" fill="${fillAccent}" stroke="${strokeMain}" stroke-width="2.2"/>
    `;
  } else if (type === "r") {
    paths = `
      <path d="M14 11h4v4h5v-4h4v4h5v-4h4v7.5l-3 3.5v15.5H17V22l-3-3.5V11z" fill="${fillMain}" stroke="${strokeMain}" stroke-width="2.3" stroke-linejoin="round"/>
      <line x1="17" y1="22" x2="33" y2="22" stroke="${detailStroke}" stroke-width="2"/>
      <rect x="12" y="37.5" width="26" height="4.5" rx="2" fill="${fillAccent}" stroke="${strokeMain}" stroke-width="2.2"/>
    `;
  } else if (type === "n") {
    paths = `
      <path d="M16.5 37.5c0-7.5 2.5-12 6.5-15.5-2.5-.6-5.2.3-6.8 2.2-1.5-2.6-.6-6.8 2.4-9.8 2.8-2.8 6.5-4.4 9.4-4.4l2.5-2.5 1.5 3.8c3.6 2.5 5.5 7 5 12.2-.4 4.4-2.5 8.5-3.5 14H16.5z" fill="${fillMain}" stroke="${strokeMain}" stroke-width="2.3" stroke-linejoin="round"/>
      <circle cx="24.5" cy="15" r="1.6" fill="${detailStroke}"/>
      <rect x="12" y="37.5" width="26" height="4.5" rx="2" fill="${fillAccent}" stroke="${strokeMain}" stroke-width="2.2"/>
    `;
  } else if (type === "b") {
    paths = `
      <circle cx="25" cy="9.5" r="2.6" fill="${fillMain}" stroke="${strokeMain}" stroke-width="2.2"/>
      <path d="M25 13c-6.2 4.5-8.5 9.8-6.5 15.8 1 2.9 1.5 5.8 1.5 8.7h10c0-2.9.5-5.8 1.5-8.7 2-6-.3-11.3-6.5-15.8z" fill="${fillMain}" stroke="${strokeMain}" stroke-width="2.3" stroke-linejoin="round"/>
      <path d="M21.5 20.5l7 7M28.5 20.5l-4.5 4.5" stroke="${detailStroke}" stroke-width="2" stroke-linecap="round"/>
      <rect x="12" y="37.5" width="26" height="4.5" rx="2" fill="${fillAccent}" stroke="${strokeMain}" stroke-width="2.2"/>
    `;
  } else if (type === "q") {
    paths = `
      <circle cx="11.5" cy="15.5" r="2.2" fill="${fillMain}" stroke="${strokeMain}" stroke-width="2"/>
      <circle cx="18.2" cy="12" r="2.2" fill="${fillMain}" stroke="${strokeMain}" stroke-width="2"/>
      <circle cx="25" cy="10.5" r="2.4" fill="${fillMain}" stroke="${strokeMain}" stroke-width="2"/>
      <circle cx="31.8" cy="12" r="2.2" fill="${fillMain}" stroke="${strokeMain}" stroke-width="2"/>
      <circle cx="38.5" cy="15.5" r="2.2" fill="${fillMain}" stroke="${strokeMain}" stroke-width="2"/>
      <path d="M12.5 17.5l4.2 20h16.6l4.2-20-6.2 8.5L25 14l-6.3 12-6.2-8.5z" fill="${fillMain}" stroke="${strokeMain}" stroke-width="2.3" stroke-linejoin="round"/>
      <rect x="12" y="37.5" width="26" height="4.5" rx="2" fill="${fillAccent}" stroke="${strokeMain}" stroke-width="2.2"/>
    `;
  } else if (type === "k") {
    paths = `
      <line x1="25" y1="7.5" x2="25" y2="15.5" stroke="${detailStroke}" stroke-width="2.4" stroke-linecap="round"/>
      <line x1="21.5" y1="11" x2="28.5" y2="11" stroke="${detailStroke}" stroke-width="2.4" stroke-linecap="round"/>
      <path d="M17.5 37.5l-2-11.5c-1.8-1.4-2.5-3.7-1.7-5.8.9-2.3 3.5-3.4 5.9-2.4 1.6.7 2.8 2.1 3.3 3.7h6c.5-1.6 1.7-3 3.3-3.7 2.4-1 5 .1 5.9 2.4.8 2.1.1 4.4-1.7 5.8l-2 11.5h-15z" fill="${fillMain}" stroke="${strokeMain}" stroke-width="2.3" stroke-linejoin="round"/>
      <rect x="12" y="37.5" width="26" height="4.5" rx="2" fill="${fillAccent}" stroke="${strokeMain}" stroke-width="2.2"/>
    `;
  }

  return `
    <svg class="chess-piece-svg ${isWhite ? "is-white" : "is-black"}" viewBox="0 0 50 50" aria-hidden="true">
      <defs>
        <filter id="chessDrop_${color}_${type}" x="-15%" y="-15%" width="130%" height="130%">
          <feDropShadow dx="0" dy="1.5" stdDeviation="1" flood-color="#000000" flood-opacity="0.35" />
        </filter>
      </defs>
      <g filter="url(#chessDrop_${color}_${type})">${paths}</g>
    </svg>
  `;
}

  function initChessGame() {
    const boardEl = document.getElementById("chessBoard");
    const statusEl = document.getElementById("chessStatus");
    const modeSelect = document.getElementById("chessModeSelect");
    const difficultySelect = document.getElementById("chessDifficultySelect");
    const undoBtn = document.getElementById("chessUndoBtn");
    const resetBtn = document.getElementById("chessResetBtn");
    if (!boardEl) return;

    const HUMAN_COLOR = "w";
    const AI_COLOR = "b";

    const PIECE_VALUE = {
      p: 100,
      n: 320,
      b: 330,
      r: 500,
      q: 900,
      k: 20000
    };

    const PST = {
      p: [
        [0, 0, 0, 0, 0, 0, 0, 0],
        [50, 50, 50, 50, 50, 50, 50, 50],
        [10, 10, 20, 30, 30, 20, 10, 10],
        [5, 5, 10, 25, 25, 10, 5, 5],
        [0, 0, 0, 20, 20, 0, 0, 0],
        [5, -5, -10, 0, 0, -10, -5, 5],
        [5, 10, 10, -20, -20, 10, 10, 5],
        [0, 0, 0, 0, 0, 0, 0, 0]
      ],
      n: [
        [-50, -40, -30, -30, -30, -30, -40, -50],
        [-40, -20, 0, 0, 0, 0, -20, -40],
        [-30, 0, 10, 15, 15, 10, 0, -30],
        [-30, 5, 15, 20, 20, 15, 5, -30],
        [-30, 0, 15, 20, 20, 15, 0, -30],
        [-30, 5, 10, 15, 15, 10, 5, -30],
        [-40, -20, 0, 5, 5, 0, -20, -40],
        [-50, -40, -30, -30, -30, -30, -40, -50]
      ],
      b: [
        [-20, -10, -10, -10, -10, -10, -10, -20],
        [-10, 0, 0, 0, 0, 0, 0, -10],
        [-10, 0, 5, 10, 10, 5, 0, -10],
        [-10, 5, 5, 10, 10, 5, 5, -10],
        [-10, 0, 10, 10, 10, 10, 0, -10],
        [-10, 10, 10, 10, 10, 10, 10, -10],
        [-10, 5, 0, 0, 0, 0, 5, -10],
        [-20, -10, -10, -10, -10, -10, -10, -20]
      ],
      r: [
        [0, 0, 0, 0, 0, 0, 0, 0],
        [5, 10, 10, 10, 10, 10, 10, 5],
        [-5, 0, 0, 0, 0, 0, 0, -5],
        [-5, 0, 0, 0, 0, 0, 0, -5],
        [-5, 0, 0, 0, 0, 0, 0, -5],
        [-5, 0, 0, 0, 0, 0, 0, -5],
        [-5, 0, 0, 0, 0, 0, 0, -5],
        [0, 0, 0, 5, 5, 0, 0, 0]
      ],
      q: [
        [-20, -10, -10, -5, -5, -10, -10, -20],
        [-10, 0, 0, 0, 0, 0, 0, -10],
        [-10, 0, 5, 5, 5, 5, 0, -10],
        [-5, 0, 5, 5, 5, 5, 0, -5],
        [0, 0, 5, 5, 5, 5, 0, -5],
        [-10, 5, 5, 5, 5, 5, 0, -10],
        [-10, 0, 5, 0, 0, 0, 0, -10],
        [-20, -10, -10, -5, -5, -10, -10, -20]
      ],
      k: [
        [-30, -40, -40, -50, -50, -40, -40, -30],
        [-30, -40, -40, -50, -50, -40, -40, -30],
        [-30, -40, -40, -50, -50, -40, -40, -30],
        [-30, -40, -40, -50, -50, -40, -40, -30],
        [-20, -30, -30, -40, -40, -30, -30, -20],
        [-10, -20, -20, -20, -20, -20, -20, -10],
        [20, 20, 0, 0, 0, 0, 20, 20],
        [20, 30, 10, 0, 0, 10, 30, 20]
      ]
    };

    const KING_ENDGAME_PST = [
      [-50, -40, -30, -20, -20, -30, -40, -50],
      [-30, -20, -10, 0, 0, -10, -20, -30],
      [-30, -10, 20, 30, 30, 20, -10, -30],
      [-30, -10, 30, 40, 40, 30, -10, -30],
      [-30, -10, 30, 40, 40, 30, -10, -30],
      [-30, -10, 20, 30, 30, 20, -10, -30],
      [-30, -30, 0, 0, 0, 0, -30, -30],
      [-50, -30, -30, -30, -30, -30, -30, -50]
    ];

    // Sách khai cuộc cơ bản cho Đen (dạng tọa độ UCI: e2e4 -> c7c5...)
    const OPENING_BOOK = {
      "e2e4": ["c7c5", "e7e5", "e7e6"],
      "d2d4": ["d7d5", "g8f6"],
      "c2c4": ["e7e5", "g8f6"],
      "g1f3": ["d7d5", "g8f6"],
      "e2e4 e7e5 g1f3": ["b8c6", "g8f6"],
      "e2e4 e7e5 f1c4": ["g8f6", "f8c5"],
      "e2e4 e7e5 d1h5": ["b8c6"],
      "e2e4 e7e5 f1c4 g8f6 d1h5": ["g7g6"],
      "e2e4 e7e5 d1h5 b8c6 f1c4": ["g7g6"],
      "e2e4 e7e5 g1f3 b8c6 f1b5": ["a7a6", "g8f6"],
      "e2e4 e7e5 g1f3 b8c6 f1c4": ["f8c5", "g8f6"],
      "e2e4 c7c5 g1f3": ["d7d6", "b8c6", "e7e6"],
      "e2e4 c7c5 b1c3": ["b8c6"],
      "e2e4 e7e6 d2d4": ["d7d5"],
      "d2d4 d7d5 c2c4": ["e7e6", "c7c6"],
      "d2d4 g8f6 c2c4": ["e7e6", "g7g6"],
      "d2d4 d7d5 g1f3": ["g8f6"]
    };

    // 4 cấp độ phân hóa rõ rệt (Dễ -> Trung bình -> Khó -> Siêu khó)
    const DIFFICULTY_PROFILES = {
      easy: {
        label: "Dễ",
        maxPly: 1,
        qDepth: 0,
        timeBudgetMs: 40,
        useBook: false,
        positionalWeight: 0.15,
        useAdvancedEval: false,
        randomJitter: 180,
        blunderChance: 0.45
      },
      medium: {
        label: "Trung bình",
        maxPly: 2,
        qDepth: 2,
        timeBudgetMs: 110,
        useBook: false,
        positionalWeight: 0.55,
        useAdvancedEval: false,
        randomJitter: 32,
        blunderChance: 0.1
      },
      hard: {
        label: "Khó",
        maxPly: 3,
        qDepth: 4,
        timeBudgetMs: 280,
        useBook: true,
        positionalWeight: 0.9,
        useAdvancedEval: true,
        randomJitter: 0,
        blunderChance: 0
      },
      extreme: {
        label: "Siêu khó",
        maxPly: 5,
        qDepth: 6,
        timeBudgetMs: 650,
        useBook: true,
        positionalWeight: 1.0,
        useAdvancedEval: true,
        randomJitter: 0,
        blunderChance: 0
      }
    };

    let state = null;
    let history = [];
    let moveUciHistory = [];
    let selectedSquare = null;
    let legalMovesForSelected = [];
    let lastMove = null;
    let gameOver = false;
    let aiTimer = null;

    function createInitialState() {
      return {
        board: [
          ["br", "bn", "bb", "bq", "bk", "bb", "bn", "br"],
          ["bp", "bp", "bp", "bp", "bp", "bp", "bp", "bp"],
          ["", "", "", "", "", "", "", ""],
          ["", "", "", "", "", "", "", ""],
          ["", "", "", "", "", "", "", ""],
          ["", "", "", "", "", "", "", ""],
          ["wp", "wp", "wp", "wp", "wp", "wp", "wp", "wp"],
          ["wr", "wn", "wb", "wq", "wk", "wb", "wn", "wr"]
        ],
        turn: "w",
        castling: { wK: true, wQ: true, bK: true, bQ: true },
        enPassant: null
      };
    }

    function cloneState(s) {
      return {
        board: s.board.map((row) => row.slice()),
        turn: s.turn,
        castling: { ...s.castling },
        enPassant: s.enPassant ? { ...s.enPassant } : null
      };
    }

    function moveToUci(m) {
      const files = "abcdefgh";
      return `${files[m.fc]}${8 - m.fr}${files[m.tc]}${8 - m.tr}${m.promo || ""}`;
    }

    function stateKey(s) {
      let out = s.turn;
      out += s.castling.wK ? "K" : "";
      out += s.castling.wQ ? "Q" : "";
      out += s.castling.bK ? "k" : "";
      out += s.castling.bQ ? "q" : "";
      out += s.enPassant ? `${s.enPassant.r}${s.enPassant.c}` : "-";
      out += "|";
      for (let r = 0; r < 8; r++) {
        const row = s.board[r];
        for (let c = 0; c < 8; c++) {
          out += row[c] || ".";
        }
      }
      return out;
    }

    function inBounds(r, c) {
      return r >= 0 && r < 8 && c >= 0 && c < 8;
    }

    function colorOf(piece) {
      return piece ? piece[0] : "";
    }

    function typeOf(piece) {
      return piece ? piece[1] : "";
    }

    function oppColor(color) {
      return color === "w" ? "b" : "w";
    }

    function getDifficulty() {
      const v = difficultySelect?.value || "medium";
      return DIFFICULTY_PROFILES[v] ? v : "medium";
    }

    function syncDifficultyVisibility() {
      if (!difficultySelect) return;
      difficultySelect.classList.toggle("hidden", modeSelect?.value !== "ai");
    }

    function syncUndoButton() {
      if (!undoBtn) return;
      const isAiMode = modeSelect?.value === "ai";
      if (isAiMode) {
        const hasHumanMove = history.some((entry) => entry.mover === HUMAN_COLOR);
        undoBtn.disabled = !hasHumanMove || state?.turn === AI_COLOR;
      } else {
        undoBtn.disabled = history.length === 0;
      }
    }

    function colorLabel(color) {
      return color === "w" ? "Trắng" : "Đen";
    }

    function findKing(board, color) {
      const target = `${color}k`;
      for (let r = 0; r < 8; r++) {
        const row = board[r];
        for (let c = 0; c < 8; c++) {
          if (row[c] === target) return [r, c];
        }
      }
      return null;
    }

    function isSquareAttacked(board, targetR, targetC, attackerColor) {
      const pawnSourceR = attackerColor === "w" ? targetR + 1 : targetR - 1;
      const atkPawn = `${attackerColor}p`;
      if (pawnSourceR >= 0 && pawnSourceR < 8) {
        if (targetC > 0 && board[pawnSourceR][targetC - 1] === atkPawn) return true;
        if (targetC < 7 && board[pawnSourceR][targetC + 1] === atkPawn) return true;
      }

      const atkKnight = `${attackerColor}n`;
      const knightJumps = [
        [-2, -1], [-2, 1], [-1, -2], [-1, 2],
        [1, -2], [1, 2], [2, -1], [2, 1]
      ];
      for (let i = 0; i < 8; i++) {
        const nr = targetR + knightJumps[i][0];
        const nc = targetC + knightJumps[i][1];
        if (nr >= 0 && nr < 8 && nc >= 0 && nc < 8 && board[nr][nc] === atkKnight) return true;
      }

      const atkKing = `${attackerColor}k`;
      for (let dr = -1; dr <= 1; dr++) {
        const nr = targetR + dr;
        if (nr < 0 || nr >= 8) continue;
        for (let dc = -1; dc <= 1; dc++) {
          if (!dr && !dc) continue;
          const nc = targetC + dc;
          if (nc >= 0 && nc < 8 && board[nr][nc] === atkKing) return true;
        }
      }

      const atkRook = `${attackerColor}r`;
      const atkQueen = `${attackerColor}q`;
      const orthoDirs = [[-1, 0], [1, 0], [0, -1], [0, 1]];
      for (let d = 0; d < 4; d++) {
        const dr = orthoDirs[d][0];
        const dc = orthoDirs[d][1];
        let nr = targetR + dr;
        let nc = targetC + dc;
        while (nr >= 0 && nr < 8 && nc >= 0 && nc < 8) {
          const p = board[nr][nc];
          if (p) {
            if (p === atkRook || p === atkQueen) return true;
            break;
          }
          nr += dr;
          nc += dc;
        }
      }

      const atkBishop = `${attackerColor}b`;
      const diagDirs = [[-1, -1], [-1, 1], [1, -1], [1, 1]];
      for (let d = 0; d < 4; d++) {
        const dr = diagDirs[d][0];
        const dc = diagDirs[d][1];
        let nr = targetR + dr;
        let nc = targetC + dc;
        while (nr >= 0 && nr < 8 && nc >= 0 && nc < 8) {
          const p = board[nr][nc];
          if (p) {
            if (p === atkBishop || p === atkQueen) return true;
            break;
          }
          nr += dr;
          nc += dc;
        }
      }

      return false;
    }

    function isInCheck(s, color) {
      const kingPos = findKing(s.board, color);
      if (!kingPos) return false;
      return isSquareAttacked(s.board, kingPos[0], kingPos[1], oppColor(color));
    }

    function generatePseudoMoves(s, color, capturesOnly = false) {
      const moves = [];
      const board = s.board;
      const enemy = oppColor(color);

      for (let r = 0; r < 8; r++) {
        for (let c = 0; c < 8; c++) {
          const piece = board[r][c];
          if (!piece || piece[0] !== color) continue;
          const t = piece[1];

          if (t === "p") {
            const dir = color === "w" ? -1 : 1;
            const startRow = color === "w" ? 6 : 1;
            const promoRow = color === "w" ? 0 : 7;

            const pushPawnMove = (tr, tc, extra = {}) => {
              if (tr === promoRow) {
                const promos = capturesOnly ? ["q"] : ["q", "r", "b", "n"];
                for (let i = 0; i < promos.length; i++) {
                  moves.push({ fr: r, fc: c, tr, tc, promo: promos[i], ...extra });
                }
              } else {
                moves.push({ fr: r, fc: c, tr, tc, ...extra });
              }
            };

            const r1 = r + dir;
            if (r1 >= 0 && r1 < 8 && !board[r1][c]) {
              if (!capturesOnly || r1 === promoRow) {
                pushPawnMove(r1, c);
              }
              if (!capturesOnly && r === startRow) {
                const r2 = r + dir * 2;
                if (!board[r2][c]) {
                  pushPawnMove(r2, c, { newEnPassant: { r: r1, c } });
                }
              }
            }

            if (r1 >= 0 && r1 < 8) {
              for (const dc of [-1, 1]) {
                const tc = c + dc;
                if (tc < 0 || tc >= 8) continue;
                const target = board[r1][tc];
                if (target && target[0] === enemy) {
                  pushPawnMove(r1, tc);
                } else if (s.enPassant && s.enPassant.r === r1 && s.enPassant.c === tc) {
                  pushPawnMove(r1, tc, { isEnPassant: true, capR: r, capC: tc });
                }
              }
            }
          } else if (t === "n") {
            const jumps = [
              [-2, -1], [-2, 1], [-1, -2], [-1, 2],
              [1, -2], [1, 2], [2, -1], [2, 1]
            ];
            for (let i = 0; i < 8; i++) {
              const tr = r + jumps[i][0];
              const tc = c + jumps[i][1];
              if (tr < 0 || tr >= 8 || tc < 0 || tc >= 8) continue;
              const dest = board[tr][tc];
              if (dest ? dest[0] === enemy : !capturesOnly) {
                moves.push({ fr: r, fc: c, tr, tc });
              }
            }
          } else if (t === "b" || t === "r" || t === "q") {
            const dirs = [];
            if (t === "b" || t === "q") dirs.push([-1, -1], [-1, 1], [1, -1], [1, 1]);
            if (t === "r" || t === "q") dirs.push([-1, 0], [1, 0], [0, -1], [0, 1]);

            for (let d = 0; d < dirs.length; d++) {
              const dr = dirs[d][0];
              const dc = dirs[d][1];
              let tr = r + dr;
              let tc = c + dc;
              while (tr >= 0 && tr < 8 && tc >= 0 && tc < 8) {
                const dest = board[tr][tc];
                if (!dest) {
                  if (!capturesOnly) moves.push({ fr: r, fc: c, tr, tc });
                } else {
                  if (dest[0] === enemy) {
                    moves.push({ fr: r, fc: c, tr, tc });
                  }
                  break;
                }
                tr += dr;
                tc += dc;
              }
            }
          } else if (t === "k") {
            for (let dr = -1; dr <= 1; dr++) {
              const tr = r + dr;
              if (tr < 0 || tr >= 8) continue;
              for (let dc = -1; dc <= 1; dc++) {
                if (!dr && !dc) continue;
                const tc = c + dc;
                if (tc < 0 || tc >= 8) continue;
                const dest = board[tr][tc];
                if (dest ? dest[0] === enemy : !capturesOnly) {
                  moves.push({ fr: r, fc: c, tr, tc });
                }
              }
            }

            if (!capturesOnly) {
              const homeRow = color === "w" ? 7 : 0;
              if (r === homeRow && c === 4 && !isSquareAttacked(board, r, c, enemy)) {
                const canKingSide = color === "w" ? s.castling.wK : s.castling.bK;
                if (
                  canKingSide &&
                  !board[homeRow][5] &&
                  !board[homeRow][6] &&
                  board[homeRow][7] === `${color}r` &&
                  !isSquareAttacked(board, homeRow, 5, enemy) &&
                  !isSquareAttacked(board, homeRow, 6, enemy)
                ) {
                  moves.push({ fr: homeRow, fc: 4, tr: homeRow, tc: 6, castle: "K" });
                }

                const canQueenSide = color === "w" ? s.castling.wQ : s.castling.bQ;
                if (
                  canQueenSide &&
                  !board[homeRow][1] &&
                  !board[homeRow][2] &&
                  !board[homeRow][3] &&
                  board[homeRow][0] === `${color}r` &&
                  !isSquareAttacked(board, homeRow, 3, enemy) &&
                  !isSquareAttacked(board, homeRow, 2, enemy)
                ) {
                  moves.push({ fr: homeRow, fc: 4, tr: homeRow, tc: 2, castle: "Q" });
                }
              }
            }
          }
        }
      }

      return moves;
    }

    // Thực hiện / hoàn tác nước đi tại chỗ (không clone mảng 8x8 -> tăng tốc tìm kiếm ~12 lần)
    function makeMoveInPlace(s, move) {
      const board = s.board;
      const movedPiece = board[move.fr][move.fc];
      const capturedPiece = move.isEnPassant ? board[move.capR][move.capC] : board[move.tr][move.tc];
      const moverColor = movedPiece[0];
      const t = movedPiece[1];

      const undo = {
        movedPiece,
        capturedPiece,
        prevTurn: s.turn,
        prevCastling: { ...s.castling },
        prevEnPassant: s.enPassant
      };

      board[move.fr][move.fc] = "";
      if (move.isEnPassant) board[move.capR][move.capC] = "";
      board[move.tr][move.tc] = move.promo ? `${moverColor}${move.promo}` : movedPiece;

      if (move.castle === "K") {
        board[move.tr][5] = `${moverColor}r`;
        board[move.tr][7] = "";
      } else if (move.castle === "Q") {
        board[move.tr][3] = `${moverColor}r`;
        board[move.tr][0] = "";
      }

      if (t === "k") {
        if (moverColor === "w") {
          s.castling.wK = false;
          s.castling.wQ = false;
        } else {
          s.castling.bK = false;
          s.castling.bQ = false;
        }
      }
      if ((move.fr === 7 && move.fc === 7) || (move.tr === 7 && move.tc === 7)) s.castling.wK = false;
      if ((move.fr === 7 && move.fc === 0) || (move.tr === 7 && move.tc === 0)) s.castling.wQ = false;
      if ((move.fr === 0 && move.fc === 7) || (move.tr === 0 && move.tc === 7)) s.castling.bK = false;
      if ((move.fr === 0 && move.fc === 0) || (move.tr === 0 && move.tc === 0)) s.castling.bQ = false;

      s.enPassant = move.newEnPassant || null;
      s.turn = oppColor(moverColor);
      return undo;
    }

    function unmakeMoveInPlace(s, move, undo) {
      const board = s.board;
      const moverColor = undo.movedPiece[0];
      board[move.fr][move.fc] = undo.movedPiece;

      if (move.isEnPassant) {
        board[move.tr][move.tc] = "";
        board[move.capR][move.capC] = undo.capturedPiece;
      } else {
        board[move.tr][move.tc] = undo.capturedPiece;
      }

      if (move.castle === "K") {
        board[move.tr][7] = `${moverColor}r`;
        board[move.tr][5] = "";
      } else if (move.castle === "Q") {
        board[move.tr][0] = `${moverColor}r`;
        board[move.tr][3] = "";
      }

      s.turn = undo.prevTurn;
      s.castling = undo.prevCastling;
      s.enPassant = undo.prevEnPassant;
    }

    function applyMoveToState(s, move) {
      const next = cloneState(s);
      makeMoveInPlace(next, move);
      return next;
    }

    function getLegalMoves(s, color = s.turn, capturesOnly = false) {
      const pseudo = generatePseudoMoves(s, color, capturesOnly);
      const legal = [];
      for (let i = 0; i < pseudo.length; i++) {
        const m = pseudo[i];
        const undo = makeMoveInPlace(s, m);
        const illegal = isInCheck(s, color);
        unmakeMoveInPlace(s, m, undo);
        if (!illegal) legal.push(m);
      }
      return legal;
    }

    /* =================================================================
       HÀM ĐÁNH GIÁ CHUYÊN SÂU (TRUNG CUỘC / TÀN CUỘC + CẤU TRÚC TỐT + AN TOÀN VUA)
       Trả về điểm theo góc nhìn của bên đang tới lượt `s.turn` (dùng cho Negamax)
       ================================================================= */
    function evaluateBoardForSideToMove(s, profile) {
      const board = s.board;
      let wMaterial = 0;
      let bMaterial = 0;
      let wNonPawn = 0;
      let bNonPawn = 0;
      let wBishops = 0;
      let bBishops = 0;
      let wPstMg = 0;
      let bPstMg = 0;
      let wKingPos = null;
      let bKingPos = null;

      const wPawnFiles = new Uint8Array(8);
      const bPawnFiles = new Uint8Array(8);
      const wPawns = [];
      const bPawns = [];
      const wRooks = [];
      const bRooks = [];

      for (let r = 0; r < 8; r++) {
        const row = board[r];
        for (let c = 0; c < 8; c++) {
          const piece = row[c];
          if (!piece) continue;
          const col = piece[0];
          const t = piece[1];
          const val = PIECE_VALUE[t] || 0;
          const pstRow = col === "w" ? r : 7 - r;

          if (col === "w") {
            wMaterial += val;
            if (t !== "p" && t !== "k") wNonPawn += val;
            if (t === "b") wBishops++;
            if (t === "k") {
              wKingPos = [r, c];
            } else {
              wPstMg += PST[t]?.[pstRow]?.[c] || 0;
            }
            if (t === "p") {
              wPawnFiles[c]++;
              wPawns.push([r, c]);
            } else if (t === "r") {
              wRooks.push([r, c]);
            }
          } else {
            bMaterial += val;
            if (t !== "p" && t !== "k") bNonPawn += val;
            if (t === "b") bBishops++;
            if (t === "k") {
              bKingPos = [r, c];
            } else {
              bPstMg += PST[t]?.[pstRow]?.[c] || 0;
            }
            if (t === "p") {
              bPawnFiles[c]++;
              bPawns.push([r, c]);
            } else if (t === "r") {
              bRooks.push([r, c]);
            }
          }
        }
      }

      // Nội suy giai đoạn ván cờ: 1.0 = khai/trung cuộc, 0.0 = tàn cuộc
      const totalNonPawn = wNonPawn + bNonPawn;
      const mgPhase = Math.min(1, totalNonPawn / 5200);
      const egPhase = 1 - mgPhase;

      let scoreW = wMaterial - bMaterial;
      let posW = wPstMg - bPstMg;

      if (wKingPos) {
        const [wr, wc] = wKingPos;
        posW += PST.k[wr][wc] * mgPhase + KING_ENDGAME_PST[wr][wc] * egPhase;
      }
      if (bKingPos) {
        const [br, bc] = bKingPos;
        posW -= PST.k[7 - br][bc] * mgPhase + KING_ENDGAME_PST[7 - br][bc] * egPhase;
      }

      if (profile.useAdvancedEval) {
        // Cặp Tượng (+35)
        if (wBishops >= 2) posW += 35;
        if (bBishops >= 2) posW -= 35;

        // Tốt chồng / Tốt cô lập
        for (let f = 0; f < 8; f++) {
          if (wPawnFiles[f] > 1) posW -= (wPawnFiles[f] - 1) * 14;
          if (bPawnFiles[f] > 1) posW += (bPawnFiles[f] - 1) * 14;
          if (wPawnFiles[f] > 0 && (f === 0 || wPawnFiles[f - 1] === 0) && (f === 7 || wPawnFiles[f + 1] === 0)) {
            posW -= 12;
          }
          if (bPawnFiles[f] > 0 && (f === 0 || bPawnFiles[f - 1] === 0) && (f === 7 || bPawnFiles[f + 1] === 0)) {
            posW += 12;
          }
        }

        // Tốt thông (Passed Pawns — cực mạnh ở trung/tàn cuộc)
        const passedBonus = [0, 110, 70, 42, 24, 14, 8, 0];
        for (let i = 0; i < wPawns.length; i++) {
          const [pr, pc] = wPawns[i];
          let blocked = false;
          for (let j = 0; j < bPawns.length; j++) {
            const [br, bc] = bPawns[j];
            if (br < pr && Math.abs(bc - pc) <= 1) {
              blocked = true;
              break;
            }
          }
          if (!blocked) posW += passedBonus[pr] * (0.7 + egPhase * 0.6);
        }
        for (let i = 0; i < bPawns.length; i++) {
          const [pr, pc] = bPawns[i];
          let blocked = false;
          for (let j = 0; j < wPawns.length; j++) {
            const [wr, wc] = wPawns[j];
            if (wr > pr && Math.abs(wc - pc) <= 1) {
              blocked = true;
              break;
            }
          }
          if (!blocked) posW -= passedBonus[7 - pr] * (0.7 + egPhase * 0.6);
        }

        // Xe trên cột mở / nửa mở & hàng 7
        for (let i = 0; i < wRooks.length; i++) {
          const [rr, rc] = wRooks[i];
          if (wPawnFiles[rc] === 0) posW += bPawnFiles[rc] === 0 ? 22 : 11;
          if (rr === 1) posW += 24;
        }
        for (let i = 0; i < bRooks.length; i++) {
          const [rr, rc] = bRooks[i];
          if (bPawnFiles[rc] === 0) posW -= wPawnFiles[rc] === 0 ? 22 : 11;
          if (rr === 6) posW -= 24;
        }

        // Lá chắn Tốt trước Vua đã nhập thành ở trung cuộc
        if (mgPhase > 0.3) {
          if (wKingPos && wKingPos[0] === 7 && (wKingPos[1] >= 5 || wKingPos[1] <= 2)) {
            const cMin = Math.max(0, wKingPos[1] - 1);
            const cMax = Math.min(7, wKingPos[1] + 1);
            for (let c = cMin; c <= cMax; c++) {
              if (board[6][c] === "wp") posW += 12 * mgPhase;
            }
          }
          if (bKingPos && bKingPos[0] === 0 && (bKingPos[1] >= 5 || bKingPos[1] <= 2)) {
            const cMin = Math.max(0, bKingPos[1] - 1);
            const cMax = Math.min(7, bKingPos[1] + 1);
            for (let c = cMin; c <= cMax; c++) {
              if (board[1][c] === "bp") posW -= 12 * mgPhase;
            }
          }
        }
      }

      const finalWhiteScore = scoreW + posW * profile.positionalWeight;
      return s.turn === "w" ? finalWhiteScore : -finalWhiteScore;
    }

    function moveScoreForOrdering(s, move, ttMoveUci, killerUci) {
      const uci = moveToUci(move);
      if (ttMoveUci && uci === ttMoveUci) return 1000000;

      let p = 0;
      const target = s.board[move.tr][move.tc];
      if (target) {
        const victimVal = PIECE_VALUE[target[1]] || 0;
        const attackerVal = PIECE_VALUE[s.board[move.fr][move.fc]?.[1]] || 0;
        p += 50000 + victimVal * 10 - attackerVal;
      } else if (move.isEnPassant) {
        p += 50900;
      }
      if (move.promo) p += 40000 + (PIECE_VALUE[move.promo] || 900) * 10;
      if (killerUci && uci === killerUci) p += 20000;
      if (move.castle) p += 600;
      return p;
    }

    function pickAiMove() {
      const legal = getLegalMoves(state, AI_COLOR);
      if (legal.length === 0) return null;
      if (legal.length === 1) return legal[0];

      const diffKey = getDifficulty();
      const profile = DIFFICULTY_PROFILES[diffKey];

      // 1. Kiểm tra Sách Khai Cuộc (Hard & Extreme)
      if (profile.useBook && moveUciHistory.length <= 6) {
        const bookKey = moveUciHistory.join(" ");
        const candidates = OPENING_BOOK[bookKey];
        if (Array.isArray(candidates) && candidates.length > 0) {
          const validBookMoves = candidates
            .map((uci) => legal.find((m) => moveToUci(m) === uci))
            .filter(Boolean);
          if (validBookMoves.length > 0) {
            return validBookMoves[Math.floor(Math.random() * validBookMoves.length)];
          }
        }
      }

      // Chế độ Dễ: 1-ply nông + nhiều sai sót tự nhiên cho người mới
      if (profile.maxPly <= 1) {
        const work = cloneState(state);
        const scored = legal.map((m) => {
          const undo = makeMoveInPlace(work, m);
          const ev = -evaluateBoardForSideToMove(work, profile);
          unmakeMoveInPlace(work, m, undo);
          return {
            move: m,
            val: ev,
            jittered: ev + Math.random() * profile.randomJitter
          };
        });
        scored.sort((a, b) => b.jittered - a.jittered);
        if (scored.length > 1 && Math.random() < profile.blunderChance) {
          const pool = scored.slice(1, Math.min(scored.length, 7));
          return (pool[Math.floor(Math.random() * pool.length)] || scored[0]).move;
        }
        return scored[0].move;
      }

      // 2. Negamax + Alpha-Beta + Quiescence Search + Iterative Deepening + Transposition Table
      const work = cloneState(state);
      const deadline = Date.now() + profile.timeBudgetMs;
      const tt = new Map();
      const killers = new Map();
      let timeUp = false;
      let nodeCount = 0;

      // Tập các thế cờ đã xuất hiện để tránh lặp nước hòa khi đang ưu thế
      const seenPositions = new Map();
      for (const h of history) {
        const k = stateKey(h.prevState);
        seenPositions.set(k, (seenPositions.get(k) || 0) + 1);
      }

      function quiescence(alpha, beta, qLeft, plyFromRoot) {
        nodeCount++;
        if ((nodeCount & 255) === 0 && Date.now() > deadline) {
          timeUp = true;
          return 0;
        }

        const inCheck = isInCheck(work, work.turn);
        if (inCheck) {
          const evasions = getLegalMoves(work, work.turn, false);
          if (evasions.length === 0) {
            return -900000 + plyFromRoot * 1000;
          }
          if (qLeft <= 0) return evaluateBoardForSideToMove(work, profile);
          evasions.sort((a, b) => moveScoreForOrdering(work, b, "", "") - moveScoreForOrdering(work, a, "", ""));
          for (let i = 0; i < evasions.length; i++) {
            const m = evasions[i];
            const undo = makeMoveInPlace(work, m);
            const score = -quiescence(-beta, -alpha, qLeft - 1, plyFromRoot + 1);
            unmakeMoveInPlace(work, m, undo);
            if (timeUp) return 0;
            if (score >= beta) return beta;
            if (score > alpha) alpha = score;
          }
          return alpha;
        }

        const standPat = evaluateBoardForSideToMove(work, profile);
        if (standPat >= beta) return beta;
        if (standPat > alpha) alpha = standPat;
        if (qLeft <= 0) return standPat;

        const captures = getLegalMoves(work, work.turn, true);
        if (captures.length === 0) return standPat;

        captures.sort((a, b) => moveScoreForOrdering(work, b, "", "") - moveScoreForOrdering(work, a, "", ""));

        for (let i = 0; i < captures.length; i++) {
          const m = captures[i];
          const undo = makeMoveInPlace(work, m);
          const score = -quiescence(-beta, -alpha, qLeft - 1, plyFromRoot + 1);
          unmakeMoveInPlace(work, m, undo);

          if (timeUp) return 0;
          if (score >= beta) return beta;
          if (score > alpha) alpha = score;
        }

        return alpha;
      }

      function negamax(depth, alpha, beta, plyFromRoot) {
        nodeCount++;
        if ((nodeCount & 255) === 0 && Date.now() > deadline) {
          timeUp = true;
          return 0;
        }

        const key = stateKey(work);
        if (plyFromRoot > 0 && (seenPositions.get(key) || 0) >= 1) {
          return 0; // Tránh lặp lại thế cờ cũ khi đang ưu thế
        }

        const ttEntry = tt.get(key);
        let ttBestUci = ttEntry ? ttEntry.bestUci : "";
        if (ttEntry && ttEntry.depth >= depth) {
          if (ttEntry.flag === 0) return ttEntry.score;
          if (ttEntry.flag === 1 && ttEntry.score >= beta) return ttEntry.score;
          if (ttEntry.flag === 2 && ttEntry.score <= alpha) return ttEntry.score;
        }

        if (depth <= 0) {
          if (profile.qDepth > 0) {
            return quiescence(alpha, beta, profile.qDepth, plyFromRoot);
          }
          if (isInCheck(work, work.turn) && getLegalMoves(work, work.turn, false).length === 0) {
            return -900000 + plyFromRoot * 1000;
          }
          return evaluateBoardForSideToMove(work, profile);
        }

        const moves = getLegalMoves(work, work.turn, false);
        if (moves.length === 0) {
          if (isInCheck(work, work.turn)) {
            return -900000 + plyFromRoot * 1000;
          }
          return 0;
        }

        const killerUci = killers.get(plyFromRoot) || "";
        moves.sort(
          (a, b) =>
            moveScoreForOrdering(work, b, ttBestUci, killerUci) -
            moveScoreForOrdering(work, a, ttBestUci, killerUci)
        );

        const alphaOrig = alpha;
        let bestScore = -Infinity;
        let bestUci = moveToUci(moves[0]);

        for (let i = 0; i < moves.length; i++) {
          const m = moves[i];
          const isCapture = Boolean(work.board[m.tr][m.tc] || m.isEnPassant);
          const undo = makeMoveInPlace(work, m);
          const score = -negamax(depth - 1, -beta, -alpha, plyFromRoot + 1);
          unmakeMoveInPlace(work, m, undo);

          if (timeUp) return 0;

          if (score > bestScore) {
            bestScore = score;
            bestUci = moveToUci(m);
          }
          if (score > alpha) alpha = score;
          if (alpha >= beta) {
            if (!isCapture && !m.promo) {
              killers.set(plyFromRoot, moveToUci(m));
            }
            break;
          }
        }

        if (tt.size < 45000 && Math.abs(bestScore) < 800000) {
          const flag = bestScore <= alphaOrig ? 2 : bestScore >= beta ? 1 : 0;
          tt.set(key, { depth, score: bestScore, flag, bestUci });
        }
        return bestScore;
      }

      let bestMove = legal[0];
      let orderedRoot = legal.slice().sort(
        (a, b) => moveScoreForOrdering(work, b, "", "") - moveScoreForOrdering(work, a, "", "")
      );
      let lastCompletedScores = [];

      for (let depth = 1; depth <= profile.maxPly; depth++) {
        let alpha = -Infinity;
        const beta = Infinity;
        let iterBestMove = orderedRoot[0];
        let iterBestScore = -Infinity;
        const nextOrder = [];

        for (let i = 0; i < orderedRoot.length; i++) {
          const m = orderedRoot[i];
          const undo = makeMoveInPlace(work, m);
          const score = -negamax(depth - 1, -beta, -alpha, 1);
          unmakeMoveInPlace(work, m, undo);

          if (timeUp) break;

          nextOrder.push({ move: m, score });
          if (score > iterBestScore) {
            iterBestScore = score;
            iterBestMove = m;
          }
          if (score > alpha) alpha = score;
        }

        if (!timeUp && nextOrder.length === orderedRoot.length) {
          bestMove = iterBestMove;
          nextOrder.sort((a, b) => b.score - a.score);
          orderedRoot = nextOrder.map((x) => x.move);
          lastCompletedScores = nextOrder;
          // Đã thấy nước chiếu hết bắt buộc thì đi ngay
          if (iterBestScore >= 850000) break;
        } else {
          break;
        }
      }

      // Chế độ Trung bình: thêm chút biến thiên tự nhiên (nhưng không bao giờ tự ném Hậu khi đang hơn chiếu hết)
      if (profile.randomJitter > 0 && lastCompletedScores.length > 1) {
        const bestScore = lastCompletedScores[0].score;
        if (bestScore < 800000) {
          if (profile.blunderChance > 0 && Math.random() < profile.blunderChance) {
            const altPool = lastCompletedScores.slice(1, Math.min(lastCompletedScores.length, 4));
            const reasonable = altPool.filter((x) => bestScore - x.score <= 160);
            if (reasonable.length > 0) {
              return reasonable[Math.floor(Math.random() * reasonable.length)].move;
            }
          }
          const jittered = lastCompletedScores
            .slice(0, 4)
            .map((x) => ({ ...x, j: x.score + Math.random() * profile.randomJitter }))
            .sort((a, b) => b.j - a.j);
          return jittered[0].move;
        }
      }

      return bestMove;
    }

    function updateStatus() {
      if (!statusEl || gameOver) return;
      const legal = getLegalMoves(state, state.turn);
      const inCheck = isInCheck(state, state.turn);

      if (legal.length === 0) {
        gameOver = true;
        if (inCheck) {
          const winner = oppColor(state.turn);
          statusEl.textContent =
            modeSelect?.value === "ai"
              ? winner === HUMAN_COLOR
                ? `🎉 Chiếu hết! Bạn (Trắng) thắng Máy (${DIFFICULTY_PROFILES[getDifficulty()].label})!`
                : `♚ Chiếu hết! Máy (${DIFFICULTY_PROFILES[getDifficulty()].label}) thắng (Đen)!`
              : `🎉 Chiếu hết! Bên ${colorLabel(winner)} chiến thắng!`;
        } else {
          statusEl.textContent = "🤝 Hòa cờ (Hết nước đi hợp lệ).";
        }
        syncUndoButton();
        return;
      }

      const checkPrefix = inCheck ? "⚠️ Đang bị chiếu! " : "";
      if (modeSelect?.value === "ai") {
        const dLabel = DIFFICULTY_PROFILES[getDifficulty()].label;
        statusEl.textContent =
          state.turn === HUMAN_COLOR
            ? `${checkPrefix}Lượt của bạn (Trắng) • Máy: ${dLabel}`
            : `${checkPrefix}Máy (${dLabel}) đang tính nước (Đen)...`;
      } else {
        statusEl.textContent = `${checkPrefix}Lượt bên ${colorLabel(state.turn)}`;
      }
      syncUndoButton();
    }

    function commitMove(move) {
      const mover = state.turn;
      history.push({
        prevState: cloneState(state),
        prevLastMove: lastMove ? { ...lastMove } : null,
        mover
      });
      moveUciHistory.push(moveToUci(move));

      state = applyMoveToState(state, move);
      lastMove = { fr: move.fr, fc: move.fc, tr: move.tr, tc: move.tc };
      selectedSquare = null;
      legalMovesForSelected = [];
      renderBoard();
      updateStatus();

      if (modeSelect?.value === "ai" && state.turn === AI_COLOR && !gameOver) {
        if (aiTimer) clearTimeout(aiTimer);
        aiTimer = setTimeout(() => {
          aiTimer = null;
          if (gameOver) return;
          const aiMove = pickAiMove();
          if (aiMove && !gameOver) {
            commitMove(aiMove);
          }
        }, 60);
      }
    }

    function askPromotionChoice() {
      const promptMsg =
        window.DhpI18n?.getLang?.() === "en"
          ? "Promote Pawn to? Enter q (Queen), r (Rook), b (Bishop), or n (Knight):"
          : "Phong cấp Tốt thành quân gì? Nhập q (Hậu), r (Xe), b (Tượng) hoặc n (Mã):";
      const choice = window.prompt(promptMsg, "q");
      const norm = (choice || "q").trim().toLowerCase();
      return ["q", "r", "b", "n"].includes(norm) ? norm : "q";
    }

    function handleSquareClick(r, c) {
      if (gameOver) return;
      if (modeSelect?.value === "ai" && state.turn !== HUMAN_COLOR) return;

      const matchingMoves = legalMovesForSelected.filter((m) => m.tr === r && m.tc === c);
      if (matchingMoves.length > 0) {
        let chosen = matchingMoves[0];
        if (matchingMoves.length > 1) {
          const promoType = askPromotionChoice();
          chosen = matchingMoves.find((m) => m.promo === promoType) || matchingMoves[0];
        }
        commitMove(chosen);
        return;
      }

      const piece = state.board[r][c];
      if (piece && colorOf(piece) === state.turn) {
        if (selectedSquare && selectedSquare[0] === r && selectedSquare[1] === c) {
          selectedSquare = null;
          legalMovesForSelected = [];
        } else {
          selectedSquare = [r, c];
          legalMovesForSelected = getLegalMoves(state, state.turn).filter((m) => m.fr === r && m.fc === c);
        }
        renderBoard();
      } else {
        selectedSquare = null;
        legalMovesForSelected = [];
        renderBoard();
      }
    }

    function renderBoard() {
      boardEl.innerHTML = "";
      const checkedColor = isInCheck(state, state.turn) ? state.turn : null;
      const checkedKing = checkedColor ? findKing(state.board, checkedColor) : null;

      for (let r = 0; r < 8; r++) {
        for (let c = 0; c < 8; c++) {
          const cell = document.createElement("button");
          cell.type = "button";
          const isLight = (r + c) % 2 === 0;
          cell.className = `chess-cell ${isLight ? "light" : "dark"}`;

          const piece = state.board[r][c];
          if (piece) {
            cell.innerHTML = createPieceSvg(piece);
            cell.classList.add(colorOf(piece) === "w" ? "is-white-piece" : "is-black-piece");
          }

          if (selectedSquare && selectedSquare[0] === r && selectedSquare[1] === c) {
            cell.classList.add("selected");
          }

          const isTarget = legalMovesForSelected.some((m) => m.tr === r && m.tc === c);
          if (isTarget) {
            cell.classList.add(piece ? "can-capture" : "can-move");
          }

          if (
            lastMove &&
            ((lastMove.fr === r && lastMove.fc === c) || (lastMove.tr === r && lastMove.tc === c))
          ) {
            cell.classList.add("last-move");
          }

          if (checkedKing && checkedKing[0] === r && checkedKing[1] === c) {
            cell.classList.add("in-check");
          }

          cell.addEventListener("click", () => handleSquareClick(r, c));
          boardEl.appendChild(cell);
        }
      }
    }

    function undoMove() {
      if (aiTimer) {
        clearTimeout(aiTimer);
        aiTimer = null;
      }
      if (history.length === 0) return;

      const isAiMode = modeSelect?.value === "ai";
      if (isAiMode) {
        while (history.length > 0 && history[history.length - 1].mover === AI_COLOR) {
          history.pop();
          moveUciHistory.pop();
        }
        if (history.length > 0 && history[history.length - 1].mover === HUMAN_COLOR) {
          const targetEntry = history.pop();
          moveUciHistory.pop();
          state = cloneState(targetEntry.prevState);
          lastMove = targetEntry.prevLastMove ? { ...targetEntry.prevLastMove } : null;
        }
      } else {
        const lastEntry = history.pop();
        moveUciHistory.pop();
        state = cloneState(lastEntry.prevState);
        lastMove = lastEntry.prevLastMove ? { ...lastEntry.prevLastMove } : null;
      }

      selectedSquare = null;
      legalMovesForSelected = [];
      gameOver = false;
      renderBoard();
      updateStatus();
    }

    function resetGame() {
      if (aiTimer) {
        clearTimeout(aiTimer);
        aiTimer = null;
      }
      state = createInitialState();
      history = [];
      moveUciHistory = [];
      selectedSquare = null;
      legalMovesForSelected = [];
      lastMove = null;
      gameOver = false;
      syncDifficultyVisibility();
      renderBoard();
      updateStatus();
    }

    undoBtn?.addEventListener("click", undoMove);
    resetBtn?.addEventListener("click", resetGame);
    modeSelect?.addEventListener("change", resetGame);
    difficultySelect?.addEventListener("change", resetGame);

    resetGame();
  }

  window.initChessGame = initChessGame;
})();
