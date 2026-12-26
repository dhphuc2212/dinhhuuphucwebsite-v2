(function () {
  function initCaroGame() {
    const boardEl = document.getElementById("caroBoard");
    const statusEl = document.getElementById("caroStatus");
    const modeSelect = document.getElementById("caroModeSelect");
    const difficultySelect = document.getElementById("caroDifficultySelect");
    const undoBtn = document.getElementById("caroUndoBtn");
    const resetBtn = document.getElementById("caroResetBtn");
    if (!boardEl) return;

    const SIZE = 15;
    const AI_PLAYER = "O";
    const HUMAN_PLAYER = "X";
    const DIRS = [
      [1, 0],
      [0, 1],
      [1, 1],
      [1, -1]
    ];

    // 4 cấp độ phân hóa rõ rệt từ người mới -> cao thủ
    const DIFFICULTY_PROFILES = {
      easy: {
        label: "Dễ",
        maxDepth: 0,
        vcfDepth: 0,
        timeBudgetMs: 40,
        useGappedPatterns: false,
        useTacticalDefense: false,
        candidateLimit: 10,
        attackWeight: 0.7,
        defenseWeight: 0.45,
        randomJitter: 500,
        blunderChance: 0.42
      },
      medium: {
        label: "Trung bình",
        maxDepth: 1,
        vcfDepth: 0,
        timeBudgetMs: 90,
        useGappedPatterns: false,
        useTacticalDefense: true,
        candidateLimit: 12,
        attackWeight: 1.0,
        defenseWeight: 1.05,
        randomJitter: 60,
        blunderChance: 0.1
      },
      hard: {
        label: "Khó",
        maxDepth: 3,
        vcfDepth: 4,
        timeBudgetMs: 240,
        useGappedPatterns: true,
        useTacticalDefense: true,
        candidateLimit: 14,
        attackWeight: 1.15,
        defenseWeight: 1.25,
        randomJitter: 0,
        blunderChance: 0
      },
      extreme: {
        label: "Siêu khó",
        maxDepth: 5,
        vcfDepth: 8,
        timeBudgetMs: 520,
        useGappedPatterns: true,
        useTacticalDefense: true,
        candidateLimit: 16,
        attackWeight: 1.22,
        defenseWeight: 1.32,
        randomJitter: 0,
        blunderChance: 0
      }
    };

    // Bảng Zobrist 32-bit x2 cho Transposition Table
    const ZOBRIST_HI = Array.from({ length: SIZE * SIZE }, () => [0, 0]);
    const ZOBRIST_LO = Array.from({ length: SIZE * SIZE }, () => [0, 0]);
    let seed = 0x9e3779b9;
    function nextRand32() {
      seed = (seed + 0x6d2b79f5) | 0;
      let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return (t ^ (t >>> 14)) >>> 0;
    }
    for (let i = 0; i < SIZE * SIZE; i++) {
      ZOBRIST_HI[i][0] = nextRand32();
      ZOBRIST_LO[i][0] = nextRand32();
      ZOBRIST_HI[i][1] = nextRand32();
      ZOBRIST_LO[i][1] = nextRand32();
    }

    let grid = Array.from({ length: SIZE }, () => Array(SIZE).fill(""));
    let history = [];
    let currentPlayer = HUMAN_PLAYER;
    let lastMove = null;
    let gameOver = false;
    let aiTimer = null;

    function getDifficulty() {
      const val = difficultySelect?.value || "medium";
      return DIFFICULTY_PROFILES[val] ? val : "medium";
    }

    function syncDifficultyVisibility() {
      if (!difficultySelect) return;
      difficultySelect.classList.toggle("hidden", modeSelect?.value !== "ai");
    }

    function syncUndoButton() {
      if (!undoBtn) return;
      const isAiMode = modeSelect?.value === "ai";
      if (isAiMode) {
        const hasHumanMove = history.some((m) => m.player === HUMAN_PLAYER);
        undoBtn.disabled = !hasHumanMove || currentPlayer === AI_PLAYER;
      } else {
        undoBtn.disabled = history.length === 0;
      }
    }

    function formatTurnStatus(player = currentPlayer) {
      if (!statusEl) return;
      if (modeSelect?.value === "ai") {
        const diffLabel = DIFFICULTY_PROFILES[getDifficulty()].label;
        statusEl.textContent =
          player === HUMAN_PLAYER
            ? `Lượt của bạn (X) • Máy: ${diffLabel}`
            : `Máy (${diffLabel}) đang tính nước (O)...`;
      } else {
        statusEl.textContent = `Lượt của ${player}`;
      }
    }

    function renderBoard() {
      boardEl.innerHTML = "";
      for (let r = 0; r < SIZE; r++) {
        for (let c = 0; c < SIZE; c++) {
          const cell = document.createElement("div");
          cell.className = "caro-cell";
          const val = grid[r][c];
          if (val) {
            cell.textContent = val;
            cell.classList.add(val.toLowerCase());
          }
          if (lastMove && lastMove[0] === r && lastMove[1] === c) {
            cell.classList.add("last-move");
          }
          cell.addEventListener("click", () => handleMove(r, c));
          boardEl.appendChild(cell);
        }
      }
    }

    function checkWinAt(r, c, player, board = grid) {
      for (const [dr, dc] of DIRS) {
        const cells = [[r, c]];
        for (const sign of [1, -1]) {
          let nr = r + dr * sign;
          let nc = c + dc * sign;
          while (nr >= 0 && nr < SIZE && nc >= 0 && nc < SIZE && board[nr][nc] === player) {
            cells.push([nr, nc]);
            nr += dr * sign;
            nc += dc * sign;
          }
        }
        if (cells.length >= 5) return cells;
      }
      return null;
    }

    function hasAnyPiece(board = grid) {
      for (let r = 0; r < SIZE; r++) {
        for (let c = 0; c < SIZE; c++) {
          if (board[r][c] !== "") return true;
        }
      }
      return false;
    }

    function highlightWin(cells) {
      const domCells = boardEl.children;
      for (const [r, c] of cells) {
        domCells[r * SIZE + c]?.classList.add("win");
      }
    }

    /* =================================================================
       PHÂN TÍCH MẪU ĐA DẠNG (BAO GỒM CẢ NƯỚC CÁCH Ô: XX_XX, X_XXX, _X_XX_)
       ================================================================= */
    const SCORE = {
      FIVE: 10000000,
      LIVE_FOUR: 1200000,
      DOUBLE_FOUR: 900000,
      FOUR_THREE: 750000,
      DOUBLE_THREE: 240000,
      DEAD_FOUR: 72000,
      LIVE_THREE: 42000,
      BROKEN_THREE: 28000,
      DEAD_THREE: 3800,
      LIVE_TWO: 2600,
      BROKEN_TWO: 1400,
      DEAD_TWO: 260,
      ONE: 35
    };

    // Phân tích một đường thẳng 9 ô quanh (r, c) giả sử ô giữa đã đặt `player`
    // Trả về { five, liveFour, deadFour, liveThree, deadThree, liveTwo, deadTwo }
    function analyzeAxisAt(board, r, c, dr, dc, player, useGapped) {
      let line = "";
      for (let k = -4; k <= 4; k++) {
        const nr = r + dr * k;
        const nc = c + dc * k;
        if (nr < 0 || nr >= SIZE || nc < 0 || nc >= SIZE) {
          line += "2"; // biên bàn cờ (bị chặn)
        } else if (k === 0) {
          line += "1"; // ô đang xét
        } else {
          const v = board[nr][nc];
          line += v === player ? "1" : v === "" ? "0" : "2";
        }
      }

      // 1. Kiểm tra 5 liên tiếp
      if (line.includes("11111")) {
        return { five: 1, liveFour: 0, deadFour: 0, liveThree: 0, deadThree: 0, liveTwo: 0, deadTwo: 0 };
      }

      // 2. Kiểm tra 4 mở hai đầu (_1111_)
      if (line.includes("011110")) {
        return { five: 0, liveFour: 1, deadFour: 0, liveThree: 0, deadThree: 0, liveTwo: 0, deadTwo: 0 };
      }

      // 3. Đếm số điểm thắng ngay (4 bị chặn 1 đầu hoặc 4 cách ô: 11011, 10111, 11101)
      let deadFour = 0;
      if (useGapped) {
        // Kiểm tra từng ô trống trong cửa sổ 9 ô: nếu điền vào tạo 11111 thì đó là điểm đe dọa 4
        let winSpots = 0;
        for (let i = 0; i < 9; i++) {
          if (line[i] !== "0") continue;
          const patched = line.slice(0, i) + "1" + line.slice(i + 1);
          if (patched.includes("11111")) winSpots++;
        }
        if (winSpots >= 2) {
          // 2 điểm tạo 5 cùng 1 trục (VD: 010111010 hoặc 011110) => tương đương 4 sống
          return { five: 0, liveFour: 1, deadFour: 0, liveThree: 0, deadThree: 0, liveTwo: 0, deadTwo: 0 };
        }
        if (winSpots === 1) {
          return { five: 0, liveFour: 0, deadFour: 1, liveThree: 0, deadThree: 0, liveTwo: 0, deadTwo: 0 };
        }
      } else {
        if (line.includes("01111") || line.includes("11110")) {
          deadFour = 1;
          return { five: 0, liveFour: 0, deadFour: 1, liveThree: 0, deadThree: 0, liveTwo: 0, deadTwo: 0 };
        }
      }

      // 4. Kiểm tra 3 mở hai đầu (liền: 01110 và cách ô: 010110, 011010)
      if (line.includes("001110") || line.includes("011100")) {
        return { five: 0, liveFour: 0, deadFour: 0, liveThree: 1, deadThree: 0, liveTwo: 0, deadTwo: 0 };
      }
      if (useGapped && (line.includes("010110") || line.includes("011010"))) {
        return { five: 0, liveFour: 0, deadFour: 0, liveThree: 1, deadThree: 0, liveTwo: 0, deadTwo: 0, brokenThree: 1 };
      }

      // 5. Kiểm tra 3 bị chặn 1 đầu (vẫn còn đủ 5 ô không gian)
      if (
        line.includes("00111") ||
        line.includes("11100") ||
        line.includes("01110") ||
        (useGapped && (line.includes("01011") || line.includes("11010") || line.includes("01101") || line.includes("10110") || line.includes("10101")))
      ) {
        return { five: 0, liveFour: 0, deadFour: 0, liveThree: 0, deadThree: 1, liveTwo: 0, deadTwo: 0 };
      }

      // 6. Kiểm tra 2 mở hai đầu (liền hoặc cách ô)
      if (line.includes("001100") || line.includes("000110") || line.includes("011000")) {
        return { five: 0, liveFour: 0, deadFour: 0, liveThree: 0, deadThree: 0, liveTwo: 1, deadTwo: 0 };
      }
      if (useGapped && (line.includes("001010") || line.includes("010100") || line.includes("010010"))) {
        return { five: 0, liveFour: 0, deadFour: 0, liveThree: 0, deadThree: 0, liveTwo: 1, deadTwo: 0, brokenTwo: 1 };
      }

      // 7. 2 bị chặn
      if (line.includes("0110") || line.includes("0011") || line.includes("1100")) {
        return { five: 0, liveFour: 0, deadFour: 0, liveThree: 0, deadThree: 0, liveTwo: 0, deadTwo: 1 };
      }

      return { five: 0, liveFour: 0, deadFour: 0, liveThree: 0, deadThree: 0, liveTwo: 0, deadTwo: 0 };
    }

    // Đánh giá chính xác sức mạnh của nước đi (r, c) cho ĐÚNG bên `player` (đã sửa lỗi ngược bên!)
    function evaluatePointForPlayer(board, r, c, player, useGapped) {
      let five = 0;
      let liveFour = 0;
      let deadFour = 0;
      let liveThree = 0;
      let brokenThree = 0;
      let deadThree = 0;
      let liveTwo = 0;
      let brokenTwo = 0;
      let deadTwo = 0;

      for (const [dr, dc] of DIRS) {
        const res = analyzeAxisAt(board, r, c, dr, dc, player, useGapped);
        five += res.five;
        liveFour += res.liveFour;
        deadFour += res.deadFour;
        liveThree += res.liveThree;
        brokenThree += res.brokenThree || 0;
        deadThree += res.deadThree;
        liveTwo += res.liveTwo;
        brokenTwo += res.brokenTwo || 0;
        deadTwo += res.deadTwo;
      }

      if (five > 0) return { score: SCORE.FIVE, level: 5 };
      if (liveFour > 0 || deadFour >= 2) {
        return { score: liveFour > 0 ? SCORE.LIVE_FOUR : SCORE.DOUBLE_FOUR, level: 4 };
      }
      if (deadFour >= 1 && liveThree >= 1) {
        return { score: SCORE.FOUR_THREE, level: 4 };
      }
      if (liveThree >= 2) {
        return { score: SCORE.DOUBLE_THREE, level: 3 };
      }

      let score =
        deadFour * SCORE.DEAD_FOUR +
        (liveThree - brokenThree) * SCORE.LIVE_THREE +
        brokenThree * SCORE.BROKEN_THREE +
        deadThree * SCORE.DEAD_THREE +
        (liveTwo - brokenTwo) * SCORE.LIVE_TWO +
        brokenTwo * SCORE.BROKEN_TWO +
        deadTwo * SCORE.DEAD_TWO +
        SCORE.ONE;

      const level = deadFour > 0 ? 2 : liveThree > 0 ? 1 : 0;
      return { score, level };
    }

    // Đánh giá toàn bàn cờ nhanh theo từng đường (hàng, cột, 2 đường chéo) có hỗ trợ mẫu cách ô
    function evaluateLinePatterns(lineStr, useGapped) {
      if (lineStr.includes("11111")) return SCORE.FIVE;
      let total = 0;
      let liveFours = 0;
      let deadFours = 0;
      let liveThrees = 0;

      // Quét từng cửa sổ nhỏ để nhận diện tất cả mối đe dọa trên trục
      const len = lineStr.length;
      for (let i = 0; i <= len - 5; i++) {
        const w5 = lineStr.slice(i, i + 5);
        if (w5.includes("2")) continue;
        let ones = 0;
        for (let k = 0; k < 5; k++) if (w5[k] === "1") ones++;
        if (ones === 4) {
          const prevOpen = i > 0 && lineStr[i - 1] === "0";
          const nextOpen = i + 5 < len && lineStr[i + 5] === "0";
          if (w5 === "01111" && nextOpen) {
            liveFours++;
          } else if (w5 === "11110" && prevOpen) {
            // đã đếm ở cửa sổ trước
          } else if (useGapped || w5 === "01111" || w5 === "11110") {
            deadFours++;
          }
        } else if (ones === 3) {
          const prevOpen = i > 0 && lineStr[i - 1] === "0";
          const nextOpen = i + 5 < len && lineStr[i + 5] === "0";
          if (w5 === "01110" && (prevOpen || nextOpen)) {
            liveThrees++;
          } else if (useGapped && (w5 === "01011" || w5 === "01101") && nextOpen) {
            liveThrees++;
            total -= 8000; // hơi thấp hơn 3 liền
          } else if (useGapped || w5 === "00111" || w5 === "11100" || w5 === "01110") {
            total += 1600;
          }
        } else if (ones === 2) {
          if (w5 === "00110" || w5 === "01100") total += 1100;
          else if (useGapped && (w5 === "01010" || w5 === "01001" || w5 === "10010")) total += 520;
          else total += 120;
        }
      }

      total += liveFours * SCORE.LIVE_FOUR;
      if (deadFours >= 2) total += SCORE.DOUBLE_FOUR;
      else total += deadFours * SCORE.DEAD_FOUR;
      if (deadFours >= 1 && liveThrees >= 1) total += SCORE.FOUR_THREE;
      else if (liveThrees >= 2) total += SCORE.DOUBLE_THREE;
      else total += liveThrees * SCORE.LIVE_THREE;

      return total;
    }

    function evaluateBoardFull(board, useGapped, turnPlayer) {
      let aiScore = 0;
      let humanScore = 0;

      const evalTrack = (coords) => {
        if (coords.length < 5) return;
        let hasAi = false;
        let hasHum = false;
        let sAi = "2";
        let sHum = "2";
        for (let i = 0; i < coords.length; i++) {
          const [r, c] = coords[i];
          const v = board[r][c];
          if (v === AI_PLAYER) {
            hasAi = true;
            sAi += "1";
            sHum += "2";
          } else if (v === HUMAN_PLAYER) {
            hasHum = true;
            sAi += "2";
            sHum += "1";
          } else {
            sAi += "0";
            sHum += "0";
          }
        }
        sAi += "2";
        sHum += "2";
        if (hasAi) aiScore += evaluateLinePatterns(sAi, useGapped);
        if (hasHum) humanScore += evaluateLinePatterns(sHum, useGapped);
      };

      // Hàng & Cột
      for (let i = 0; i < SIZE; i++) {
        const row = [];
        const col = [];
        for (let j = 0; j < SIZE; j++) {
          row.push([i, j]);
          col.push([j, i]);
        }
        evalTrack(row);
        evalTrack(col);
      }

      // Chéo chính (\) và chéo phụ (/)
      for (let d = -(SIZE - 5); d <= SIZE - 5; d++) {
        const diag1 = [];
        const diag2 = [];
        for (let r = 0; r < SIZE; r++) {
          const c1 = r - d;
          if (c1 >= 0 && c1 < SIZE) diag1.push([r, c1]);
          const c2 = SIZE - 1 - r - d;
          if (c2 >= 0 && c2 < SIZE) diag2.push([r, c2]);
        }
        evalTrack(diag1);
        evalTrack(diag2);
      }

      // Bên đang tới lượt có lợi thế chủ động (tempo) rất lớn trong Cờ Caro
      if (turnPlayer === AI_PLAYER) {
        return aiScore * 1.18 - humanScore * 1.05;
      }
      return aiScore * 1.02 - humanScore * 1.25;
    }

    function getCandidateMoves(radius, board) {
      const candidates = [];
      const seen = new Uint8Array(SIZE * SIZE);

      for (let r = 0; r < SIZE; r++) {
        for (let c = 0; c < SIZE; c++) {
          if (board[r][c] === "") continue;
          const rMin = Math.max(0, r - radius);
          const rMax = Math.min(SIZE - 1, r + radius);
          const cMin = Math.max(0, c - radius);
          const cMax = Math.min(SIZE - 1, c + radius);
          for (let nr = rMin; nr <= rMax; nr++) {
            for (let nc = cMin; nc <= cMax; nc++) {
              if (board[nr][nc] !== "") continue;
              const idx = nr * SIZE + nc;
              if (seen[idx]) continue;
              seen[idx] = 1;
              candidates.push([nr, nc]);
            }
          }
        }
      }

      if (candidates.length === 0) return [[7, 7]];
      return candidates;
    }

    function rankMovesForPlayer(board, turnPlayer, profile, limit) {
      const opp = turnPlayer === AI_PLAYER ? HUMAN_PLAYER : AI_PLAYER;
      const raw = getCandidateMoves(profile.useGappedPatterns ? 2 : 1, board);
      const scored = [];

      for (let i = 0; i < raw.length; i++) {
        const [r, c] = raw[i];
        const atk = evaluatePointForPlayer(board, r, c, turnPlayer, profile.useGappedPatterns);
        const def = evaluatePointForPlayer(board, r, c, opp, profile.useGappedPatterns);

        // Nếu có nước thắng ngay -> trả về luôn nước đó
        if (atk.level === 5) {
          return [{ r, c, score: SCORE.FIVE * 2, atkLevel: 5, defLevel: def.level }];
        }

        const centerBonus = (14 - (Math.abs(r - 7) + Math.abs(c - 7))) * 8;
        const total =
          atk.score * profile.attackWeight +
          def.score * profile.defenseWeight +
          centerBonus;

        scored.push({ r, c, score: total, atkScore: atk.score, defScore: def.score, atkLevel: atk.level, defLevel: def.level });
      }

      scored.sort((a, b) => b.score - a.score);

      // Nếu đối thủ đang có nước thắng ngay (level 5) -> BẮT BUỘC chỉ xét các ô chặn được!
      if (profile.useTacticalDefense) {
        const mustBlocks = scored.filter((m) => m.defLevel === 5);
        if (mustBlocks.length > 0) return mustBlocks;
      }

      return scored.slice(0, limit);
    }

    /* =================================================================
       VCF SOLVER (TÌM CHUỖI ÉP 4 LIÊN TIẾP ĐẾN THẮNG KHÔNG THỂ ĐỠ)
       ================================================================= */
    function findVcfWin(board, attacker, maxDepth, deadline) {
      if (maxDepth <= 0 || Date.now() > deadline) return null;
      const defender = attacker === AI_PLAYER ? HUMAN_PLAYER : AI_PLAYER;
      const cands = getCandidateMoves(2, board);

      // 1. Thắng ngay lập tức
      const fourMoves = [];
      for (let i = 0; i < cands.length; i++) {
        const [r, c] = cands[i];
        const ev = evaluatePointForPlayer(board, r, c, attacker, true);
        if (ev.level === 5) return [r, c];
        if (ev.level === 4) {
          // Tạo 4 sống hoặc 4-4: kiểm tra đối thủ có thắng ngay trước không
          fourMoves.unshift({ r, c, level: 4, score: ev.score });
        } else if (ev.level === 2) {
          // Tạo 4 bị chặn 1 đầu (ép đối thủ phải chặn đúng 1 ô)
          fourMoves.push({ r, c, level: 2, score: ev.score });
        }
      }

      if (fourMoves.length === 0) return null;

      // Nếu đối thủ đang có nước thắng ngay (4), attacker chỉ được đi nước tạo 5 (đã check ở trên)
      for (let i = 0; i < cands.length; i++) {
        const [r, c] = cands[i];
        if (evaluatePointForPlayer(board, r, c, defender, true).level === 5) {
          return null;
        }
      }

      fourMoves.sort((a, b) => b.score - a.score);
      const topFours = fourMoves.slice(0, 6);

      for (const fm of topFours) {
        if (Date.now() > deadline) return null;
        board[fm.r][fm.c] = attacker;

        // Tìm tất cả ô mà attacker sẽ thắng ngay ở lượt sau
        const afterCands = getCandidateMoves(2, board);
        const winningReplies = [];
        for (let i = 0; i < afterCands.length; i++) {
          const [rr, cc] = afterCands[i];
          if (evaluatePointForPlayer(board, rr, cc, attacker, true).level === 5) {
            winningReplies.push([rr, cc]);
            if (winningReplies.length >= 2) break;
          }
        }

        // >= 2 điểm thắng ngay => đối thủ không thể đỡ nổi (4 sống / 4-4)
        if (winningReplies.length >= 2) {
          board[fm.r][fm.c] = "";
          return [fm.r, fm.c];
        }

        // Đúng 1 điểm chặn bắt buộc => đặt quân đối thủ vào đó rồi đệ quy tìm VCF tiếp
        if (winningReplies.length === 1 && maxDepth > 1) {
          const [br, bc] = winningReplies[0];
          // Nếu ô chặn của đối thủ lại giúp đối thủ thắng ngay thì nhánh này hỏng
          if (evaluatePointForPlayer(board, br, bc, defender, true).level !== 5) {
            board[br][bc] = defender;
            const followUp = findVcfWin(board, attacker, maxDepth - 2, deadline);
            board[br][bc] = "";
            if (followUp) {
              board[fm.r][fm.c] = "";
              return [fm.r, fm.c];
            }
          }
        }

        board[fm.r][fm.c] = "";
      }

      return null;
    }

    /* =================================================================
       ITERATIVE-DEEPENING ALPHA-BETA + ZOBRIST TRANSPOSITION TABLE
       ================================================================= */
    function computeBoardHash(board) {
      let hi = 0;
      let lo = 0;
      for (let r = 0; r < SIZE; r++) {
        for (let c = 0; c < SIZE; c++) {
          const v = board[r][c];
          if (!v) continue;
          const idx = r * SIZE + c;
          const p = v === AI_PLAYER ? 0 : 1;
          hi = (hi ^ ZOBRIST_HI[idx][p]) >>> 0;
          lo = (lo ^ ZOBRIST_LO[idx][p]) >>> 0;
        }
      }
      return { hi, lo };
    }

    function aiPickMove() {
      if (!hasAnyPiece(grid)) return [7, 7];

      const diffKey = getDifficulty();
      const profile = DIFFICULTY_PROFILES[diffKey];

      // Nếu bàn mới có 1 quân X của người chơi -> đáp sát cạnh theo hướng vào tâm
      if (history.length === 1 && lastMove) {
        const [hr, hc] = lastMove;
        const dr = hr < 7 ? 1 : hr > 7 ? -1 : 1;
        const dc = hc < 7 ? 1 : hc > 7 ? -1 : 0;
        const nr = hr + dr;
        const nc = hc + dc;
        if (nr >= 0 && nr < SIZE && nc >= 0 && nc < SIZE && grid[nr][nc] === "") {
          return [nr, nc];
        }
      }

      const workingBoard = grid.map((row) => row.slice());
      const deadline = Date.now() + profile.timeBudgetMs;

      // 1. Xếp hạng nước đi chuẩn cho AI (ưu tiên thắng ngay / chặn thua ngay)
      const rootMoves = rankMovesForPlayer(workingBoard, AI_PLAYER, profile, profile.candidateLimit);
      if (rootMoves.length === 0) return [7, 7];

      // Chế độ Dễ: cố ý chơi nhẹ nhàng, hay bỏ sót nước mạnh
      if (diffKey === "easy") {
        const jittered = rootMoves
          .map((m) => ({ ...m, jScore: m.score + Math.random() * profile.randomJitter }))
          .sort((a, b) => b.jScore - a.jScore);
        if (jittered[0].atkLevel === 5) return [jittered[0].r, jittered[0].c];
        if (jittered.length > 1 && Math.random() < profile.blunderChance) {
          const pool = jittered.slice(1, Math.min(jittered.length, 6));
          const pick = pool[Math.floor(Math.random() * pool.length)] || jittered[0];
          return [pick.r, pick.c];
        }
        return [jittered[0].r, jittered[0].c];
      }

      // Thắng ngay lập tức (5 liên tiếp)
      if (rootMoves[0].atkLevel === 5) {
        return [rootMoves[0].r, rootMoves[0].c];
      }

      // Bắt buộc chặn 1 điểm thua ngay duy nhất
      if (rootMoves.length === 1 && rootMoves[0].defLevel === 5) {
        return [rootMoves[0].r, rootMoves[0].c];
      }

      // 2. Chế độ Khó / Siêu khó: Tìm chuỗi ép 4 thắng bắt buộc (VCF)
      if (profile.vcfDepth > 0) {
        const vcfMove = findVcfWin(workingBoard, AI_PLAYER, profile.vcfDepth, Date.now() + Math.floor(profile.timeBudgetMs * 0.35));
        if (vcfMove) return vcfMove;
      }

      // 3. Nếu AI có nước tạo 4 sống / 4-3 (level 4) và đối thủ không có nước 5 -> đánh ngay
      const killingMove = rootMoves.find((m) => m.atkLevel === 4);
      if (killingMove && rootMoves[0].defLevel < 5) {
        return [killingMove.r, killingMove.c];
      }

      // Chế độ Trung bình: chỉ nhìn nông + chút ngẫu nhiên nhẹ
      if (profile.maxDepth <= 1) {
        const jittered = rootMoves
          .map((m) => ({ ...m, jScore: m.score + Math.random() * profile.randomJitter }))
          .sort((a, b) => b.jScore - a.jScore);
        if (jittered.length > 1 && jittered[0].defLevel < 4 && Math.random() < profile.blunderChance) {
          return [jittered[1].r, jittered[1].c];
        }
        return [jittered[0].r, jittered[0].c];
      }

      // 4. Iterative Deepening Alpha-Beta + Transposition Table cho Khó & Siêu khó
      const tt = new Map();
      const rootHash = computeBoardHash(workingBoard);
      let timeUp = false;

      function alphaBeta(depth, alpha, beta, isAiTurn, hashHi, hashLo) {
        if (Date.now() > deadline) {
          timeUp = true;
          return 0;
        }

        const ttKey = `${hashHi}_${hashLo}_${isAiTurn ? 1 : 0}`;
        const cached = tt.get(ttKey);
        if (cached && cached.depth >= depth) {
          if (cached.flag === 0) return cached.val;
          if (cached.flag === 1) alpha = Math.max(alpha, cached.val);
          else if (cached.flag === 2) beta = Math.min(beta, cached.val);
          if (alpha >= beta) return cached.val;
        }

        if (depth === 0) {
          return evaluateBoardFull(workingBoard, profile.useGappedPatterns, isAiTurn ? AI_PLAYER : HUMAN_PLAYER);
        }

        const turnPlayer = isAiTurn ? AI_PLAYER : HUMAN_PLAYER;
        const branchWidth = depth >= 3 ? 10 : 8;
        const moves = rankMovesForPlayer(workingBoard, turnPlayer, profile, branchWidth);

        if (moves.length === 0) return 0;

        // Phát hiện thắng ngay trong 1 nước
        if (moves[0].atkLevel === 5) {
          return isAiTurn ? SCORE.FIVE + depth * 10000 : -SCORE.FIVE - depth * 10000;
        }

        const alphaOrig = alpha;
        let bestVal = isAiTurn ? -Infinity : Infinity;
        const pIdx = isAiTurn ? 0 : 1;

        for (let i = 0; i < moves.length; i++) {
          const m = moves[i];
          const idx = m.r * SIZE + m.c;
          workingBoard[m.r][m.c] = turnPlayer;
          const nHi = (hashHi ^ ZOBRIST_HI[idx][pIdx]) >>> 0;
          const nLo = (hashLo ^ ZOBRIST_LO[idx][pIdx]) >>> 0;

          const val = alphaBeta(depth - 1, alpha, beta, !isAiTurn, nHi, nLo);
          workingBoard[m.r][m.c] = "";

          if (timeUp) return 0;

          if (isAiTurn) {
            if (val > bestVal) bestVal = val;
            if (bestVal > alpha) alpha = bestVal;
          } else {
            if (val < bestVal) bestVal = val;
            if (bestVal < beta) beta = bestVal;
          }
          if (alpha >= beta) break;
        }

        if (tt.size < 25000) {
          const flag = bestVal <= alphaOrig ? 2 : bestVal >= beta ? 1 : 0;
          tt.set(ttKey, { depth, val: bestVal, flag });
        }
        return bestVal;
      }

      let bestMove = [rootMoves[0].r, rootMoves[0].c];
      let orderedRoot = rootMoves.slice();

      for (let d = 2; d <= profile.maxDepth; d++) {
        let iterBestMove = bestMove;
        let iterBestVal = -Infinity;
        let alpha = -Infinity;
        const scoredOrder = [];

        for (let i = 0; i < orderedRoot.length; i++) {
          const m = orderedRoot[i];
          const idx = m.r * SIZE + m.c;
          workingBoard[m.r][m.c] = AI_PLAYER;
          const nHi = (rootHash.hi ^ ZOBRIST_HI[idx][0]) >>> 0;
          const nLo = (rootHash.lo ^ ZOBRIST_LO[idx][0]) >>> 0;

          const val = alphaBeta(d - 1, alpha, Infinity, false, nHi, nLo);
          workingBoard[m.r][m.c] = "";

          if (timeUp) break;

          scoredOrder.push({ ...m, abVal: val });
          if (val > iterBestVal) {
            iterBestVal = val;
            iterBestMove = [m.r, m.c];
          }
          if (val > alpha) alpha = val;
        }

        if (!timeUp && scoredOrder.length > 0) {
          bestMove = iterBestMove;
          scoredOrder.sort((a, b) => b.abVal - a.abVal);
          orderedRoot = scoredOrder;
          // Đã thấy nước thắng chắc chắn thì dừng sớm
          if (iterBestVal >= SCORE.FIVE) break;
        } else {
          break;
        }
      }

      return bestMove;
    }

    function applyPlayerMove(r, c, player) {
      grid[r][c] = player;
      history.push({ r, c, player });
      lastMove = [r, c];
      renderBoard();
      syncUndoButton();

      const winCells = checkWinAt(r, c, player, grid);
      if (winCells) {
        gameOver = true;
        highlightWin(winCells);
        if (statusEl) {
          if (modeSelect?.value === "ai") {
            statusEl.textContent =
              player === HUMAN_PLAYER
                ? `🎉 Bạn (X) đã thắng Máy (${DIFFICULTY_PROFILES[getDifficulty()].label})!`
                : `🤖 Máy (${DIFFICULTY_PROFILES[getDifficulty()].label}) đã thắng (O)!`;
          } else {
            statusEl.textContent = `🎉 Người chơi ${player} chiến thắng!`;
          }
        }
        return true;
      }

      if (history.length >= SIZE * SIZE) {
        gameOver = true;
        if (statusEl) statusEl.textContent = "🤝 Hòa cờ (Hết ô trống).";
        return true;
      }

      return false;
    }

    function handleMove(r, c) {
      if (gameOver || grid[r][c] !== "") return;
      if (modeSelect?.value === "ai" && currentPlayer === AI_PLAYER) return;

      const ended = applyPlayerMove(r, c, currentPlayer);
      if (ended) return;

      currentPlayer = currentPlayer === HUMAN_PLAYER ? AI_PLAYER : HUMAN_PLAYER;
      formatTurnStatus(currentPlayer);
      syncUndoButton();

      if (modeSelect?.value === "ai" && currentPlayer === AI_PLAYER && !gameOver) {
        if (aiTimer) clearTimeout(aiTimer);
        aiTimer = setTimeout(() => {
          aiTimer = null;
          if (gameOver) return;
          const move = aiPickMove();
          if (move && grid[move[0]][move[1]] === "") {
            const aiEnded = applyPlayerMove(move[0], move[1], AI_PLAYER);
            if (!aiEnded) {
              currentPlayer = HUMAN_PLAYER;
              formatTurnStatus(currentPlayer);
              syncUndoButton();
            }
          }
        }, 60);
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
        // Lùi về ngay trước lượt đi gần nhất của người chơi (X)
        while (history.length > 0 && history[history.length - 1].player === AI_PLAYER) {
          const lastAi = history.pop();
          grid[lastAi.r][lastAi.c] = "";
        }
        if (history.length > 0 && history[history.length - 1].player === HUMAN_PLAYER) {
          const lastHuman = history.pop();
          grid[lastHuman.r][lastHuman.c] = "";
        }
        currentPlayer = HUMAN_PLAYER;
      } else {
        const last = history.pop();
        grid[last.r][last.c] = "";
        currentPlayer = last.player;
      }

      const prev = history[history.length - 1] || null;
      lastMove = prev ? [prev.r, prev.c] : null;
      gameOver = false;
      renderBoard();
      formatTurnStatus(currentPlayer);
      syncUndoButton();
    }

    function resetGame() {
      if (aiTimer) {
        clearTimeout(aiTimer);
        aiTimer = null;
      }
      grid = Array.from({ length: SIZE }, () => Array(SIZE).fill(""));
      history = [];
      currentPlayer = HUMAN_PLAYER;
      lastMove = null;
      gameOver = false;
      syncDifficultyVisibility();
      formatTurnStatus(currentPlayer);
      syncUndoButton();
      renderBoard();
    }

    undoBtn?.addEventListener("click", undoMove);
    resetBtn?.addEventListener("click", resetGame);
    modeSelect?.addEventListener("change", resetGame);
    difficultySelect?.addEventListener("change", resetGame);

    resetGame();
  }

  window.initCaroGame = initCaroGame;
})();
