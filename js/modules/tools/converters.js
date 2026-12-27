window.DhpToolsConverters = (function () {
  const S = window.DhpToolsShared;
  const { esc, notify, downloadBlob, downloadBytes, ensurePdfLib, ensureXlsxLib, ensureJsZipLib } = S;

  /* =========================================================
     2. UNIT CONVERTER (KHỐI LƯỢNG + QUY CÁCH BAO 5KG/TÚI 1KG + CHIỀU DÀI)
     ========================================================= */
  const WEIGHT_TO_KG = {
    g: 0.001,
    kg: 1,
    ton: 1000,
    lb: 0.45359237,
    oz: 0.028349523125
  };

  const LENGTH_TO_M = {
    mm: 0.001,
    cm: 0.01,
    dm: 0.1,
    m: 1,
    km: 1000,
    in: 0.0254,
    ft: 0.3048
  };

  function formatCleanNum(n) {
    if (!Number.isFinite(n)) return "0";
    return Number(n.toPrecision(8)).toString();
  }

  function updateWeightConverter(sourceSide = "A") {
    const valA = document.getElementById("weightValA");
    const unitA = document.getElementById("weightUnitA");
    const valB = document.getElementById("weightValB");
    const unitB = document.getElementById("weightUnitB");
    const pkgBox = document.getElementById("weightPackagingBox");
    const quickRef = document.getElementById("weightQuickRef");
    if (!valA || !unitA || !valB || !unitB) return;

    let kgValue = 0;
    if (sourceSide === "A") {
      const numA = parseFloat(valA.value) || 0;
      kgValue = numA * (WEIGHT_TO_KG[unitA.value] || 1);
      valB.value = formatCleanNum(kgValue / (WEIGHT_TO_KG[unitB.value] || 1));
    } else {
      const numB = parseFloat(valB.value) || 0;
      kgValue = numB * (WEIGHT_TO_KG[unitB.value] || 1);
      valA.value = formatCleanNum(kgValue / (WEIGHT_TO_KG[unitA.value] || 1));
    }

    if (pkgBox) {
      if (kgValue > 0) {
        const totalGrams = Math.round(kgValue * 1000);
        const bags5 = Math.floor(totalGrams / 5000);
        const remAfter5 = totalGrams % 5000;
        const bags1 = Math.floor(remAfter5 / 1000);
        const remGrams = remAfter5 % 1000;
        const parts = [];
        if (bags5 > 0) parts.push(`${bags5} bao 5kg`);
        if (bags1 > 0) parts.push(`${bags1} túi 1kg`);
        if (remGrams > 0) parts.push(`${remGrams}g lẻ`);
        pkgBox.innerHTML = `📦 <strong>Gợi ý quy cách (${formatCleanNum(kgValue)} kg):</strong> ${parts.join(" + ") || "0 kg"} (hoặc tương đương ${formatCleanNum(kgValue)} túi 1kg)`;
      } else {
        pkgBox.textContent = "Nhập khối lượng lớn hơn 0 để xem gợi ý tách bao 5kg / túi 1kg.";
      }
    }

    if (quickRef) {
      const entries = [
        ["Gram (g)", kgValue * 1000],
        ["Kilogram (kg)", kgValue],
        ["Tấn (t)", kgValue / 1000],
        ["Pound (lb)", kgValue / 0.45359237]
      ];
      quickRef.innerHTML = entries
        .map(([lbl, v]) => `<div class="unit-quick-cell"><strong>${lbl}</strong><br/>${formatCleanNum(v)}</div>`)
        .join("");
    }
  }

  function updateLengthConverter(sourceSide = "A") {
    const valA = document.getElementById("lengthValA");
    const unitA = document.getElementById("lengthUnitA");
    const valB = document.getElementById("lengthValB");
    const unitB = document.getElementById("lengthUnitB");
    const quickRef = document.getElementById("lengthQuickRef");
    if (!valA || !unitA || !valB || !unitB) return;

    let mValue = 0;
    if (sourceSide === "A") {
      const numA = parseFloat(valA.value) || 0;
      mValue = numA * (LENGTH_TO_M[unitA.value] || 1);
      valB.value = formatCleanNum(mValue / (LENGTH_TO_M[unitB.value] || 1));
    } else {
      const numB = parseFloat(valB.value) || 0;
      mValue = numB * (LENGTH_TO_M[unitB.value] || 1);
      valA.value = formatCleanNum(mValue / (LENGTH_TO_M[unitA.value] || 1));
    }

    if (quickRef) {
      const rows = [
        ["mm", mValue * 1000],
        ["cm", mValue * 100],
        ["dm", mValue * 10],
        ["m", mValue],
        ["km", mValue / 1000],
        ["inch", mValue / 0.0254],
        ["foot", mValue / 0.3048]
      ];
      quickRef.innerHTML = rows
        .map(([lbl, v]) => `<div class="unit-quick-cell"><strong>${lbl}</strong><br/>${formatCleanNum(v)}</div>`)
        .join("");
    }
  }

  /* =========================================================
     3. FILE, BẢNG TÍNH, FONT VIỆT & VĂN BẢN
     ========================================================= */
  async function handleCsvXlsx(targetExt) {
    const file = document.getElementById("csvXlsxFileInput")?.files?.[0];
    if (!file) return notify("Hãy chọn file .csv hoặc .xlsx trước.");
    try {
      const XLSX = await ensureXlsxLib();
      let wb;
      if (file.name.toLowerCase().endsWith(".csv")) {
        const csvText = await file.text();
        wb = XLSX.read(csvText, { type: "string" });
      } else {
        const buf = await file.arrayBuffer();
        wb = XLSX.read(buf, { type: "array" });
      }
      const firstSheetName = wb.SheetNames[0];
      const ws = firstSheetName ? wb.Sheets[firstSheetName] : null;
      if (!ws) return notify("File bảng tính không có dữ liệu.");

      if (targetExt === "xlsx") {
        const outBuf = XLSX.write(wb, { bookType: "xlsx", type: "array" });
        downloadBytes(
          outBuf,
          file.name.replace(/\.[^.]+$/, "") + ".xlsx",
          "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
        );
        notify("Đã xuất file .XLSX!");
      } else {
        const csvStr = XLSX.utils.sheet_to_csv(ws);
        downloadBlob(new Blob(["\uFEFF" + csvStr], { type: "text/csv;charset=utf-8" }), file.name.replace(/\.[^.]+$/, "") + ".csv");
        notify("Đã xuất file .CSV!");
      }
    } catch (err) {
      notify("Lỗi chuyển đổi bảng tính: " + (err?.message || ""));
    }
  }

  async function extractTextFromDocOrDocx(file) {
    const lower = file.name.toLowerCase();
    if (lower.endsWith(".txt")) {
      return await file.text();
    }
    if (lower.endsWith(".docx")) {
      const JSZip = await ensureJsZipLib();
      const zip = await JSZip.loadAsync(await file.arrayBuffer());
      const xmlFile = zip.file("word/document.xml");
      if (!xmlFile) return "";
      const xmlText = await xmlFile.async("string");
      return xmlText
        .replace(/<w:tab\b[^>]*\/>/g, "\t")
        .replace(/<w:br\b[^>]*\/>/g, "\n")
        .replace(/<\/w:p>/g, "\n")
        .replace(/<[^>]+>/g, "")
        .replace(/&#x([0-9a-fA-F]+);/g, (_, hex) => String.fromCodePoint(parseInt(hex, 16)))
        .replace(/&#(\d+);/g, (_, dec) => String.fromCodePoint(parseInt(dec, 10)))
        .replace(/&quot;/g, '"')
        .replace(/&apos;/g, "'")
        .replace(/&lt;/g, "<")
        .replace(/&gt;/g, ">")
        .replace(/&amp;/g, "&")
        .replace(/\n{3,}/g, "\n\n")
        .trim();
    }
    // File .doc cũ: trích xuất các chuỗi ký tự đọc được cơ bản
    const rawBytes = new Uint8Array(await file.arrayBuffer());
    const decoder = new TextDecoder("latin1");
    const rawStr = decoder.decode(rawBytes);
    const matches = rawStr.match(/[\x20-\x7E\u00C0-\u024F]{4,}/g) || [];
    return matches.join("\n");
  }

  async function handleDocExport(targetExt) {
    const file = document.getElementById("docFileInput")?.files?.[0];
    if (!file) return notify("Hãy chọn file .doc, .docx hoặc .txt trước.");
    try {
      const textContent = await extractTextFromDocOrDocx(file);
      if (!textContent.trim()) return notify("Không trích xuất được nội dung văn bản từ file.");

      const baseName = file.name.replace(/\.[^.]+$/, "");
      if (targetExt === "txt") {
        downloadBlob(new Blob(["\uFEFF" + textContent], { type: "text/plain;charset=utf-8" }), `${baseName}.txt`);
        return notify("Đã xuất file .TXT!");
      }

      // Tạo file .docx chuẩn tối giản (Word XML) ngay trên trình duyệt
      const JSZip = await ensureJsZipLib();
      const zip = new JSZip();
      const parasXml = textContent
        .split(/\r?\n/)
        .map(
          (line) =>
            `<w:p><w:r><w:t xml:space="preserve">${esc(line)}</w:t></w:r></w:p>`
        )
        .join("");

      zip.file(
        "[Content_Types].xml",
        `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/></Types>`
      );
      zip.file(
        "_rels/.rels",
        `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/></Relationships>`
      );
      zip.file(
        "word/document.xml",
        `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:body>${parasXml}</w:body></w:document>`
      );

      const docxBlob = await zip.generateAsync({
        type: "blob",
        mimeType: "application/vnd.openxmlformats-officedocument.wordprocessingml.document"
      });
      downloadBlob(docxBlob, `${baseName}.docx`);
      notify("Đã xuất file .DOCX!");
    } catch (err) {
      notify("Lỗi chuyển đổi tài liệu: " + (err?.message || ""));
    }
  }

  // Bảng quy đổi chuẩn VNI-Windows <-> Unicode (chữ thường & chữ hoa)
  const VNI_TO_UNI_ENTRIES = [
    // 2 ký tự (ưu tiên khớp trước để tránh xung đột với ký tự đơn)
    ["aù", "á"], ["aø", "à"], ["aû", "ả"], ["aõ", "ã"], ["aï", "ạ"],
    ["aâ", "â"], ["aá", "ấ"], ["aà", "ầ"], ["aå", "ẩ"], ["aã", "ẫ"], ["aä", "ậ"],
    ["aê", "ă"], ["aé", "ắ"], ["aè", "ằ"], ["aú", "ẳ"], ["aü", "ẵ"], ["aë", "ặ"],
    ["eù", "é"], ["eø", "è"], ["eû", "ẻ"], ["eõ", "ẽ"], ["eï", "ẹ"],
    ["eâ", "ê"], ["eá", "ế"], ["eà", "ề"], ["eå", "ể"], ["eã", "ễ"], ["eä", "ệ"],
    ["où", "ó"], ["oø", "ò"], ["oû", "ỏ"], ["oõ", "õ"], ["oï", "ọ"],
    ["oâ", "ô"], ["oá", "ố"], ["oà", "ồ"], ["oå", "ổ"], ["oã", "ỗ"], ["oä", "ộ"],
    ["ôù", "ớ"], ["ôø", "ờ"], ["ôû", "ở"], ["ôõ", "ỡ"], ["ôï", "ợ"],
    ["uù", "ú"], ["uø", "ù"], ["uû", "ủ"], ["uõ", "ũ"], ["uï", "ụ"],
    ["öù", "ứ"], ["öø", "ừ"], ["öû", "ử"], ["öõ", "ữ"], ["öï", "ự"],
    ["yù", "ý"], ["yø", "ỳ"], ["yû", "ỷ"], ["yõ", "ỹ"],
    ["AÙ", "Á"], ["AØ", "À"], ["AÛ", "Ả"], ["AÕ", "Ã"], ["AÏ", "Ạ"],
    ["AÂ", "Â"], ["AÁ", "Ấ"], ["AÀ", "Ầ"], ["AÅ", "Ẩ"], ["AÃ", "Ẫ"], ["AÄ", "Ậ"],
    ["AÊ", "Ă"], ["AÉ", "Ắ"], ["AÈ", "Ằ"], ["AÚ", "Ẳ"], ["AÜ", "Ẵ"], ["AË", "Ặ"],
    ["EÙ", "É"], ["EØ", "È"], ["EÛ", "Ẻ"], ["EÕ", "Ẽ"], ["EÏ", "Ẹ"],
    ["EÂ", "Ê"], ["EÁ", "Ế"], ["EÀ", "Ề"], ["EÅ", "Ể"], ["EÃ", "Ễ"], ["EÄ", "Ệ"],
    ["OÙ", "Ó"], ["OØ", "Ò"], ["OÛ", "Ỏ"], ["OÕ", "Õ"], ["OÏ", "Ọ"],
    ["OÂ", "Ô"], ["OÁ", "Ố"], ["OÀ", "Ồ"], ["OÅ", "Ổ"], ["OÃ", "Ỗ"], ["OÄ", "Ộ"],
    ["ÔÙ", "Ớ"], ["ÔØ", "Ờ"], ["ÔÛ", "Ở"], ["ÔÕ", "Ỡ"], ["ÔÏ", "Ợ"],
    ["UÙ", "Ú"], ["UØ", "Ù"], ["UÛ", "Ủ"], ["UÕ", "Ũ"], ["UÏ", "Ụ"],
    ["ÖÙ", "Ứ"], ["ÖØ", "Ừ"], ["ÖÛ", "Ử"], ["ÖÕ", "Ữ"], ["ÖÏ", "Ự"],
    ["YÙ", "Ý"], ["YØ", "Ỳ"], ["YÛ", "Ỷ"], ["YÕ", "Ỹ"],
    // 1 ký tự
    ["í", "í"], ["ì", "ì"], ["æ", "ỉ"], ["ó", "ĩ"], ["ò", "ị"],
    ["Í", "Í"], ["Ì", "Ì"], ["Æ", "Ỉ"], ["Ó", "Ĩ"], ["Ò", "Ị"],
    ["ô", "ơ"], ["Ô", "Ơ"], ["ö", "ư"], ["Ö", "Ư"],
    ["î", "ỵ"], ["Î", "Ỵ"], ["ñ", "đ"], ["Ñ", "Đ"]
  ];

  const VNI_TO_UNI_MAP = new Map(VNI_TO_UNI_ENTRIES);
  const UNI_TO_VNI_MAP = new Map(VNI_TO_UNI_ENTRIES.map(([vni, uni]) => [uni, vni]));
  const VNI_REGEX = new RegExp(
    VNI_TO_UNI_ENTRIES.map(([k]) => k.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")).join("|"),
    "g"
  );

  // Bảng quy đổi chuẩn TCVN3 (ABC / .VnTime) -> Unicode (1-pass, không bị ghi đè chéo)
  const TCVN3_CHAR_MAP = {
    "\u00A1": "Ă", "\u00A2": "Â", "\u00A3": "Ê", "\u00A4": "Ô", "\u00A5": "Ơ", "\u00A6": "Ư", "\u00A7": "Đ",
    "\u00A8": "ă", "\u00A9": "â", "\u00AA": "ê", "\u00AB": "ô", "\u00AC": "ơ", "\u00AD": "ư", "\u00AE": "đ",
    "\u00B5": "à", "\u00B6": "ả", "\u00B7": "ã", "\u00B8": "á", "\u00B9": "ạ",
    "\u00BB": "ằ", "\u00BC": "ẳ", "\u00BD": "ẵ", "\u00BE": "ắ", "\u00C6": "ặ",
    "\u00C7": "ầ", "\u00C8": "ẩ", "\u00C9": "ẫ", "\u00CA": "ấ", "\u00CB": "ậ",
    "\u00CC": "è", "\u00CE": "ẻ", "\u00CF": "ẽ", "\u00D0": "é", "\u00D1": "ẹ",
    "\u00D2": "ề", "\u00D3": "ể", "\u00D4": "ễ", "\u00D5": "ế", "\u00D6": "ệ",
    "\u00D7": "ì", "\u00D8": "ỉ", "\u00DC": "ĩ", "\u00DD": "í", "\u00DE": "ị",
    "\u00DF": "ò", "\u00E1": "ỏ", "\u00E2": "õ", "\u00E3": "ó", "\u00E4": "ọ",
    "\u00E5": "ồ", "\u00E6": "ổ", "\u00E7": "ỗ", "\u00E8": "ố", "\u00E9": "ộ",
    "\u00EA": "ờ", "\u00EB": "ở", "\u00EC": "ỡ", "\u00ED": "ớ", "\u00EE": "ợ",
    "\u00EF": "ù", "\u00F1": "ủ", "\u00F2": "ũ", "\u00F3": "ú", "\u00F4": "ụ",
    "\u00F5": "ừ", "\u00F6": "ử", "\u00F7": "ữ", "\u00F8": "ứ", "\u00F9": "ự",
    "\u00FA": "ỳ", "\u00FB": "ỷ", "\u00FC": "ỹ", "\u00FD": "ý", "\u00FE": "ỵ"
  };

  function convertVnFont(text, dir) {
    const raw = String(text || "");
    if (dir === "vni_to_uni") {
      return raw.replace(VNI_REGEX, (m) => VNI_TO_UNI_MAP.get(m) || m).normalize("NFC");
    }

    if (dir === "tcvn3_to_uni") {
      let out = "";
      for (const ch of raw) {
        out += TCVN3_CHAR_MAP[ch] || ch;
      }
      return out.normalize("NFC");
    }

    if (dir === "uni_to_vni") {
      let out = "";
      for (const ch of raw.normalize("NFC")) {
        out += UNI_TO_VNI_MAP.get(ch) || ch;
      }
      return out;
    }
    return raw;
  }

  function splitCsvLine(line) {
    const cols = [];
    let cur = "";
    let inQuotes = false;
    for (let i = 0; i < line.length; i++) {
      const ch = line[i];
      if (ch === '"') {
        if (inQuotes && line[i + 1] === '"') {
          cur += '"';
          i++;
        } else {
          inQuotes = !inQuotes;
        }
      } else if (ch === "," && !inQuotes) {
        cols.push(cur.trim());
        cur = "";
      } else {
        cur += ch;
      }
    }
    cols.push(cur.trim());
    return cols;
  }

  function parseSimpleCsv(csvText) {
    const lines = csvText.split(/\r?\n/).filter((l) => l.trim().length > 0);
    if (!lines.length) return [];
    const headers = splitCsvLine(lines[0]);
    return lines.slice(1).map((line) => {
      const cols = splitCsvLine(line);
      const obj = {};
      headers.forEach((h, i) => {
        obj[h || `col_${i + 1}`] = cols[i] ?? "";
      });
      return obj;
    });
  }

  function updatePercentageCalc() {
    const base = parseFloat(document.getElementById("pctBaseVal")?.value || "0") || 0;
    const rate = parseFloat(document.getElementById("pctRateVal")?.value || "0") || 0;
    const outEl = document.getElementById("pctResultText");
    if (!outEl) return;
    const diffAmt = (base * rate) / 100;
    outEl.textContent = `${rate}% của ${base.toLocaleString("vi-VN")} = ${diffAmt.toLocaleString("vi-VN")} • Sau giảm: ${(base - diffAmt).toLocaleString("vi-VN")} • Sau tăng: ${(base + diffAmt).toLocaleString("vi-VN")}`;
  }

  function runTextDiff() {
    const leftRaw = document.getElementById("diffLeftInput")?.value || "";
    const rightRaw = document.getElementById("diffRightInput")?.value || "";
    const left = leftRaw ? leftRaw.split(/\r?\n/) : [];
    const right = rightRaw ? rightRaw.split(/\r?\n/) : [];
    const outBox = document.getElementById("diffOutputBox");
    if (!outBox) return;

    const linesHtml = [];
    const n = left.length;
    const m = right.length;

    if (n * m <= 250000) {
      const dp = Array.from({ length: n + 1 }, () => new Uint32Array(m + 1));
      for (let i = n - 1; i >= 0; i--) {
        for (let j = m - 1; j >= 0; j--) {
          dp[i][j] = left[i] === right[j] ? dp[i + 1][j + 1] + 1 : Math.max(dp[i + 1][j], dp[i][j + 1]);
        }
      }
      let i = 0;
      let j = 0;
      while (i < n && j < m) {
        if (left[i] === right[j]) {
          linesHtml.push(`<div>  ${esc(left[i])}</div>`);
          i++;
          j++;
        } else if (dp[i + 1][j] >= dp[i][j + 1]) {
          linesHtml.push(`<div class="diff-line-del">- ${esc(left[i])}</div>`);
          i++;
        } else {
          linesHtml.push(`<div class="diff-line-add">+ ${esc(right[j])}</div>`);
          j++;
        }
      }
      while (i < n) linesHtml.push(`<div class="diff-line-del">- ${esc(left[i++])}</div>`);
      while (j < m) linesHtml.push(`<div class="diff-line-add">+ ${esc(right[j++])}</div>`);
    } else {
      const maxLen = Math.max(n, m);
      for (let i = 0; i < maxLen; i++) {
        if (left[i] === right[i]) {
          linesHtml.push(`<div>  ${esc(left[i] ?? "")}</div>`);
        } else {
          if (left[i] !== undefined) linesHtml.push(`<div class="diff-line-del">- ${esc(left[i])}</div>`);
          if (right[i] !== undefined) linesHtml.push(`<div class="diff-line-add">+ ${esc(right[i])}</div>`);
        }
      }
    }

    outBox.innerHTML = linesHtml.join("") || "<div>Không có khác biệt.</div>";
    outBox.classList.remove("hidden");
  }


  function bindEvents() {
    // Unit Converter events
    document.getElementById("weightValA")?.addEventListener("input", () => updateWeightConverter("A"));
    document.getElementById("weightUnitA")?.addEventListener("change", () => updateWeightConverter("A"));
    document.getElementById("weightValB")?.addEventListener("input", () => updateWeightConverter("B"));
    document.getElementById("weightUnitB")?.addEventListener("change", () => updateWeightConverter("A"));
    document.getElementById("weightSwapBtn")?.addEventListener("click", () => {
      const uA = document.getElementById("weightUnitA");
      const uB = document.getElementById("weightUnitB");
      if (uA && uB) {
        const tmp = uA.value;
        uA.value = uB.value;
        uB.value = tmp;
        updateWeightConverter("A");
      }
    });

    document.getElementById("lengthValA")?.addEventListener("input", () => updateLengthConverter("A"));
    document.getElementById("lengthUnitA")?.addEventListener("change", () => updateLengthConverter("A"));
    document.getElementById("lengthValB")?.addEventListener("input", () => updateLengthConverter("B"));
    document.getElementById("lengthUnitB")?.addEventListener("change", () => updateLengthConverter("A"));
    document.getElementById("lengthSwapBtn")?.addEventListener("click", () => {
      const uA = document.getElementById("lengthUnitA");
      const uB = document.getElementById("lengthUnitB");
      if (uA && uB) {
        const tmp = uA.value;
        uA.value = uB.value;
        uB.value = tmp;
        updateLengthConverter("A");
      }
    });

    // Docs, Font, JSON/CSV, Text, Math, Diff events
    document.getElementById("convertToXlsxBtn")?.addEventListener("click", () => handleCsvXlsx("xlsx"));
    document.getElementById("convertToCsvBtn")?.addEventListener("click", () => handleCsvXlsx("csv"));
    document.getElementById("exportDocxBtn")?.addEventListener("click", () => handleDocExport("docx"));
    document.getElementById("exportTxtBtn")?.addEventListener("click", () => handleDocExport("txt"));

    document.getElementById("vnFontConvertBtn")?.addEventListener("click", async () => {
      const srcVal = document.getElementById("vnFontSource")?.value || "";
      const dir = document.getElementById("vnFontDirection")?.value || "vni_to_uni";
      const outEl = document.getElementById("vnFontResult");
      const converted = convertVnFont(srcVal, dir);
      if (outEl) outEl.value = converted;
      if (converted) {
        try {
          await navigator.clipboard.writeText(converted);
          notify("Đã chuyển mã & sao chép kết quả!");
        } catch {
          notify("Đã chuyển mã font!");
        }
      }
    });

    document.getElementById("formatJsonBtn")?.addEventListener("click", () => {
      const ta = document.getElementById("jsonCsvInput");
      if (!ta || !ta.value.trim()) return notify("Hãy dán chuỗi JSON cần định dạng.");
      try {
        ta.value = JSON.stringify(JSON.parse(ta.value), null, 2);
        notify("Đã định dạng JSON chuẩn!");
      } catch {
        notify("Chuỗi JSON không hợp lệ.");
      }
    });

    document.getElementById("csvToJsonBtn")?.addEventListener("click", () => {
      const ta = document.getElementById("jsonCsvInput");
      if (!ta || !ta.value.trim()) return notify("Hãy dán dữ liệu CSV cần chuyển đổi.");
      const rows = parseSimpleCsv(ta.value);
      ta.value = JSON.stringify(rows, null, 2);
      notify(`Đã chuyển ${rows.length} dòng CSV sang JSON!`);
    });

    document.getElementById("jsonToCsvBtn")?.addEventListener("click", async () => {
      const ta = document.getElementById("jsonCsvInput");
      if (!ta || !ta.value.trim()) return notify("Hãy dán dữ liệu JSON cần chuyển sang CSV.");
      try {
        const XLSX = await ensureXlsxLib();
        const arr = JSON.parse(ta.value);
        const rows = Array.isArray(arr) ? arr : [arr];
        if (!rows.length) return notify("Mảng JSON đang rỗng.");
        const ws = XLSX.utils.json_to_sheet(rows);
        ta.value = XLSX.utils.sheet_to_csv(ws);
        notify("Đã chuyển JSON sang CSV!");
      } catch {
        notify("Dữ liệu JSON không đúng định dạng mảng/đối tượng.");
      }
    });

    const textCleanInp = document.getElementById("textCleanInput");
    const refreshTextStats = () => {
      const txt = textCleanInp?.value || "";
      const words = txt.trim() ? txt.trim().split(/\s+/).length : 0;
      const lines = txt ? txt.split(/\r?\n/).length : 0;
      const statsEl = document.getElementById("textCleanStats");
      if (statsEl) statsEl.textContent = `${txt.length} ký tự • ${words} từ • ${lines} dòng`;
    };
    textCleanInp?.addEventListener("input", refreshTextStats);

    document.getElementById("textDedupeBtn")?.addEventListener("click", () => {
      if (!textCleanInp) return;
      const seen = new Set();
      const lines = textCleanInp.value.split(/\r?\n/).filter((ln) => {
        const k = ln.trim();
        if (!k || seen.has(k)) return false;
        seen.add(k);
        return true;
      });
      textCleanInp.value = lines.join("\n");
      refreshTextStats();
      notify(`Đã lọc trùng, còn ${lines.length} dòng.`);
    });

    document.getElementById("textUpperBtn")?.addEventListener("click", () => {
      if (!textCleanInp) return;
      textCleanInp.value = textCleanInp.value.toUpperCase();
      refreshTextStats();
    });

    document.getElementById("textTrimLinesBtn")?.addEventListener("click", () => {
      if (!textCleanInp) return;
      textCleanInp.value = textCleanInp.value
        .split(/\r?\n/)
        .filter((l) => l.trim().length > 0)
        .join("\n");
      refreshTextStats();
    });

    document.getElementById("pctBaseVal")?.addEventListener("input", updatePercentageCalc);
    document.getElementById("pctRateVal")?.addEventListener("input", updatePercentageCalc);
    document.getElementById("runDiffBtn")?.addEventListener("click", runTextDiff);

  }

  function init() {
    updateWeightConverter("A");
    updateLengthConverter("A");
    updatePercentageCalc();
  }

  return {
    bindEvents,
    init,
    updateWeightConverter,
    updateLengthConverter,
    updatePercentageCalc
  };
})();
