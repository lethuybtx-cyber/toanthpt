/**
 * github-db.js — Thư viện lưu trữ dữ liệu trực tiếp trên GitHub REST API
 * Hỗ trợ: UTF-8 tiếng Việt, tự động xử lý xung đột SHA khi nhiều học sinh nộp bài cùng lúc (409 retry),
 * chế độ Demo LocalStorage khi chưa cấu hình GitHub, và bộ phân tích điểm số từ OCR màn hình.
 */
(function (global) {
  const LS_CONFIG_KEY = "edusync_gh_config_v1";
  const SS_CONFIG_KEY = "edusync_gh_session_cfg_v1";
  const DEMO_PREFIX = "edusync_demo_data_v1_";

  const DEFAULT_DATA = {
    "data/classes.json": [
      { id: "cls_10a1", name: "10A1", grade: "10", schoolYear: "2026-2027", note: "Lớp Toán nâng cao", createdAt: new Date().toISOString() },
      { id: "cls_10a2", name: "10A2", grade: "10", schoolYear: "2026-2027", note: "Lớp cơ bản", createdAt: new Date().toISOString() }
    ],
    "data/students.json": [
      { id: "st_01", code: "HS001", name: "Nguyễn Minh Anh", className: "10A1", note: "" },
      { id: "st_02", code: "HS002", name: "Trần Quốc Bảo", className: "10A1", note: "" },
      { id: "st_03", code: "HS003", name: "Lê Hoàng Gia Hân", className: "10A1", note: "" },
      { id: "st_04", code: "HS004", name: "Phạm Đức Huy", className: "10A1", note: "" },
      { id: "st_05", code: "HS005", name: "Võ Thị Thanh Trúc", className: "10A2", note: "" },
      { id: "st_06", code: "HS006", name: "Đặng Minh Khôi", className: "10A2", note: "" }
    ],
    "data/assignments.json": [
      {
        id: "asg_001",
        title: "Kiểm tra nhanh: Vectơ và Các phép toán",
        type: "quiz",
        classes: ["10A1", "10A2"],
        maxScore: 10,
        dueDate: "2026-12-25",
        status: "active",
        description: "Hoàn thành 4 câu trắc nghiệm bên dưới. Hệ thống tự chấm điểm và gửi kết quả về GitHub.",
        externalUrl: "",
        questions: [
          { q: "Cho hình bình hành $ABCD$. Tổng $\\vec{AB} + \\vec{AD}$ bằng vectơ nào sau đây?", options: ["$\\vec{AC}$", "$\\vec{BD}$", "$\\vec{CA}$", "$\\vec{DB}$"], correct: 0 },
          { q: "Với ba điểm bất kỳ $A, B, C$, đẳng thức nào sau đây luôn đúng?", options: ["$\\vec{AB} + \\vec{BC} = \\vec{CA}$", "$\\vec{AB} + \\vec{BC} = \\vec{AC}$", "$\\vec{AB} - \\vec{AC} = \\vec{BC}$", "$\\vec{AB} + \\vec{AC} = \\vec{BC}$"], correct: 1 },
          { q: "Cho $M$ là trung điểm của đoạn thẳng $AB$. Khẳng định nào sau đây đúng?", options: ["$\\vec{MA} + \\vec{MB} = \\vec{0}$", "$\\vec{MA} = \\vec{MB}$", "$\\vec{AM} + \\vec{BM} = \\vec{AB}$", "$\\vec{MA} - \\vec{MB} = \\vec{0}$"], correct: 0 },
          { q: "Cho tam giác đều $ABC$ cạnh $a$. Độ dài của vectơ $\\vec{AB} - \\vec{AC}$ bằng bao nhiêu?", options: ["$0$", "$2a$", "$a$", "$a\\sqrt{3}$"], correct: 2 }
        ],
        createdAt: new Date().toISOString()
      },
      {
        id: "asg_002",
        title: "Bài tập tương tác / Quét màn hình nộp điểm",
        type: "external_scan",
        classes: ["10A1", "10A2"],
        maxScore: 10,
        dueDate: "2026-12-30",
        status: "active",
        description: "Làm bài tại đường dẫn bên dưới, sau đó chụp hoặc quét màn hình hiển thị điểm số để gửi về app.",
        externalUrl: "https://www.geogebra.org/",
        questions: [],
        createdAt: new Date().toISOString()
      }
    ],
    "data/scores.json": [
      {
        id: "sc_demo_01",
        assignmentId: "asg_001",
        assignmentTitle: "Kiểm tra nhanh: Vectơ và Các phép toán",
        className: "10A1",
        studentCode: "HS001",
        studentName: "Nguyễn Minh Anh",
        score: 10,
        maxScore: 10,
        method: "quiz",
        detail: "Đúng 4/4 câu",
        ocrText: "",
        submittedAt: new Date().toISOString()
      }
    ]
  };

  function toBase64UTF8(str) {
    const bytes = new TextEncoder().encode(str);
    let binary = "";
    const chunkSize = 0x8000;
    for (let i = 0; i < bytes.length; i += chunkSize) {
      binary += String.fromCharCode.apply(null, bytes.subarray(i, i + chunkSize));
    }
    return btoa(binary);
  }

  function fromBase64UTF8(b64) {
    const cleaned = (b64 || "").replace(/\s/g, "");
    const binary = atob(cleaned);
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i++) {
      bytes[i] = binary.charCodeAt(i);
    }
    return new TextDecoder("utf-8").decode(bytes);
  }

  // Đọc cấu hình từ #cfg=... (khi giáo viên chia sẻ link cho học sinh)
  function hydrateFromUrlHash() {
    try {
      const hash = window.location.hash || "";
      const match = hash.match(/cfg=([^&]+)/);
      if (match && match[1]) {
        const jsonStr = fromBase64UTF8(decodeURIComponent(match[1]));
        const parsed = JSON.parse(jsonStr);
        if (parsed && parsed.owner && parsed.repo) {
          sessionStorage.setItem(SS_CONFIG_KEY, JSON.stringify({
            owner: parsed.owner.trim(),
            repo: parsed.repo.trim(),
            branch: (parsed.branch || "main").trim(),
            token: (parsed.token || "").trim()
          }));
          // Xóa hash khỏi thanh địa chỉ để gọn và tránh lộ chuỗi cấu hình trên màn hình
          if (window.history && window.history.replaceState) {
            const cleanUrl = window.location.pathname + window.location.search;
            window.history.replaceState(null, "", cleanUrl);
          }
        }
      }
    } catch (err) {
      console.warn("Không thể đọc cấu hình từ URL hash:", err);
    }
  }

  hydrateFromUrlHash();

  function getConfig() {
    const fileCfg = global.APP_CONFIG || {};
    let lsCfg = {};
    let ssCfg = {};
    try { lsCfg = JSON.parse(localStorage.getItem(LS_CONFIG_KEY) || "{}"); } catch (_) {}
    try { ssCfg = JSON.parse(sessionStorage.getItem(SS_CONFIG_KEY) || "{}"); } catch (_) {}

    // Tự động nhận diện owner/repo nếu đang chạy trực tiếp trên GitHub Pages (username.github.io/repo)
    let autoOwner = "";
    let autoRepo = "";
    try {
      const host = window.location.hostname || "";
      if (host.endsWith(".github.io")) {
        autoOwner = host.replace(".github.io", "");
        const parts = window.location.pathname.split("/").filter(Boolean);
        if (parts.length > 0 && !parts[0].endsWith(".html")) {
          autoRepo = parts[0];
        } else {
          autoRepo = host;
        }
      }
    } catch (_) {}

    return {
      appName: lsCfg.appName || fileCfg.appName || "EduSync GitHub — Giao Bài & Chấm Điểm",
      owner: (ssCfg.owner || lsCfg.owner || fileCfg.owner || autoOwner || "").trim(),
      repo: (ssCfg.repo || lsCfg.repo || fileCfg.repo || autoRepo || "").trim(),
      branch: (ssCfg.branch || lsCfg.branch || fileCfg.branch || "main").trim(),
      token: (ssCfg.token || lsCfg.token || fileCfg.token || "").trim(),
      adminPin: String(lsCfg.adminPin || fileCfg.adminPin || "123456")
    };
  }

  function saveConfig(cfg) {
    const current = getConfig();
    const merged = {
      appName: (cfg.appName !== undefined ? cfg.appName : current.appName).trim(),
      owner: (cfg.owner !== undefined ? cfg.owner : current.owner).trim(),
      repo: (cfg.repo !== undefined ? cfg.repo : current.repo).trim(),
      branch: (cfg.branch !== undefined ? cfg.branch : current.branch || "main").trim(),
      token: (cfg.token !== undefined ? cfg.token : current.token).trim(),
      adminPin: String(cfg.adminPin !== undefined && cfg.adminPin !== "" ? cfg.adminPin : current.adminPin)
    };
    localStorage.setItem(LS_CONFIG_KEY, JSON.stringify(merged));
    return merged;
  }

  function isConfigured(cfg) {
    const c = cfg || getConfig();
    return Boolean(c.owner && c.repo);
  }

  function canWriteToGitHub(cfg) {
    const c = cfg || getConfig();
    return Boolean(c.owner && c.repo && c.token);
  }

  function buildStudentShareUrl(assignmentId, includeToken) {
    const c = getConfig();
    let base = window.location.href.split("#")[0].split("?")[0];
    base = base.replace(/admin\.html$/i, "index.html");
    if (!base.endsWith("index.html")) {
      if (!base.endsWith("/")) base += "/";
      base += "index.html";
    }
    const query = assignmentId ? `?asg=${encodeURIComponent(assignmentId)}` : "";
    if (!c.owner || !c.repo) return base + query;
    const payload = {
      owner: c.owner,
      repo: c.repo,
      branch: c.branch || "main"
    };
    if (includeToken && c.token) {
      payload.token = c.token;
    }
    const encoded = encodeURIComponent(toBase64UTF8(JSON.stringify(payload)));
    return `${base}${query}#cfg=${encoded}`;
  }

  function getHeaders(token, isWrite) {
    const headers = {
      "Accept": "application/vnd.github+json"
    };
    if (token) {
      headers["Authorization"] = `Bearer ${token}`;
    }
    if (isWrite) {
      headers["Content-Type"] = "application/json";
    }
    return headers;
  }

  function readLocalDemo(path, fallback) {
    try {
      const raw = localStorage.getItem(DEMO_PREFIX + path);
      if (raw !== null) return JSON.parse(raw);
    } catch (_) {}
    const def = DEFAULT_DATA[path] !== undefined ? JSON.parse(JSON.stringify(DEFAULT_DATA[path])) : fallback;
    localStorage.setItem(DEMO_PREFIX + path, JSON.stringify(def));
    return def;
  }

  function writeLocalDemo(path, data) {
    localStorage.setItem(DEMO_PREFIX + path, JSON.stringify(data));
    return { mode: "demo", data };
  }

  async function testConnection(customCfg) {
    const c = customCfg || getConfig();
    if (!c.owner || !c.repo) {
      return { ok: false, message: "Chưa nhập GitHub Owner hoặc tên Repository." };
    }
    try {
      const res = await fetch(`https://api.github.com/repos/${encodeURIComponent(c.owner)}/${encodeURIComponent(c.repo)}`, {
        headers: getHeaders(c.token, false),
        cache: "no-store"
      });
      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        return { ok: false, status: res.status, message: err.message || `Lỗi HTTP ${res.status}` };
      }
      const repoInfo = await res.json();
      const canPush = Boolean(c.token && (repoInfo.permissions ? repoInfo.permissions.push : true));
      return {
        ok: true,
        repo: repoInfo.full_name,
        private: repoInfo.private,
        defaultBranch: repoInfo.default_branch,
        canWrite: canPush,
        message: canPush
          ? `Kết nối thành công tới ${repoInfo.full_name} (Có quyền Đọc & Ghi).`
          : `Kết nối tới ${repoInfo.full_name} thành công (Chỉ Đọc — cần Token có quyền Contents: Write để lưu).`
      };
    } catch (e) {
      return { ok: false, message: "Không thể kết nối tới GitHub API: " + e.message };
    }
  }

  async function readJsonWithMeta(path, fallback = []) {
    const c = getConfig();
    if (!isConfigured(c)) {
      return { data: readLocalDemo(path, fallback), sha: null, source: "demo" };
    }

    const apiUrl = `https://api.github.com/repos/${encodeURIComponent(c.owner)}/${encodeURIComponent(c.repo)}/contents/${path}?ref=${encodeURIComponent(c.branch)}&_t=${Date.now()}`;
    try {
      const res = await fetch(apiUrl, {
        headers: getHeaders(c.token, false),
        cache: "no-store"
      });
      if (res.status === 404) {
        return { data: fallback, sha: null, source: "github-new" };
      }
      if (res.ok) {
        const payload = await res.json();
        const decoded = fromBase64UTF8(payload.content || "");
        const parsed = decoded.trim() ? JSON.parse(decoded) : fallback;
        // Lưu cache cục bộ phòng khi mất mạng tạm thời
        writeLocalDemo(path, parsed);
        return { data: parsed, sha: payload.sha, source: "github" };
      }
    } catch (err) {
      console.warn(`Lỗi đọc GitHub API (${path}), thử raw/local fallback:`, err);
    }

    // Fallback 1: raw.githubusercontent.com (hữu ích khi repo Public bị rate-limit API đọc không token)
    if (!c.token) {
      try {
        const rawUrl = `https://raw.githubusercontent.com/${encodeURIComponent(c.owner)}/${encodeURIComponent(c.repo)}/${encodeURIComponent(c.branch)}/${path}?_t=${Date.now()}`;
        const rawRes = await fetch(rawUrl, { cache: "no-store" });
        if (rawRes.ok) {
          const parsed = await rawRes.json();
          writeLocalDemo(path, parsed);
          return { data: parsed, sha: null, source: "github-raw" };
        }
      } catch (_) {}
    }

    // Fallback 2: file tĩnh tương đối ./data/... (khi chạy trên GitHub Pages cùng repo)
    try {
      const localRes = await fetch(`./${path}?_t=${Date.now()}`, { cache: "no-store" });
      if (localRes.ok) {
        const parsed = await localRes.json();
        return { data: parsed, sha: null, source: "static" };
      }
    } catch (_) {}

    return { data: readLocalDemo(path, fallback), sha: null, source: "demo" };
  }

  async function readJson(path, fallback = []) {
    const result = await readJsonWithMeta(path, fallback);
    return result.data;
  }

  /**
   * Ghi file JSON lên GitHub.
   * Nếu truyền updaterFn(currentData) -> nextData, hàm sẽ tự xử lý xung đột SHA (HTTP 409)
   * bằng cách đọc lại bản mới nhất trên GitHub và gộp dữ liệu trước khi ghi lại (tối đa 5 lần).
   */
  async function writeJson(path, dataOrUpdater, commitMessage = "Cập nhật dữ liệu từ EduSync") {
    const c = getConfig();
    const isUpdater = typeof dataOrUpdater === "function";

    if (!canWriteToGitHub(c)) {
      const current = readLocalDemo(path, []);
      const nextData = isUpdater ? dataOrUpdater(current) : dataOrUpdater;
      writeLocalDemo(path, nextData);
      return {
        ok: true,
        mode: "demo",
        data: nextData,
        message: isConfigured(c)
          ? "Đã lưu tạm trên trình duyệt (chưa có GitHub Token để đẩy lên GitHub)."
          : "Đã lưu ở chế độ Demo (LocalStorage)."
      };
    }

    const apiUrl = `https://api.github.com/repos/${encodeURIComponent(c.owner)}/${encodeURIComponent(c.repo)}/contents/${path}`;
    const maxAttempts = isUpdater ? 5 : 2;

    for (let attempt = 1; attempt <= maxAttempts; attempt++) {
      // Lấy SHA & dữ liệu mới nhất từ GitHub
      const meta = await readJsonWithMeta(path, []);
      const nextData = isUpdater ? dataOrUpdater(meta.data) : dataOrUpdater;
      const contentStr = JSON.stringify(nextData, null, 2);

      const body = {
        message: commitMessage,
        content: toBase64UTF8(contentStr),
        branch: c.branch
      };
      if (meta.sha) {
        body.sha = meta.sha;
      }

      const res = await fetch(apiUrl, {
        method: "PUT",
        headers: getHeaders(c.token, true),
        body: JSON.stringify(body)
      });

      if (res.ok) {
        writeLocalDemo(path, nextData);
        return {
          ok: true,
          mode: "github",
          data: nextData,
          message: "Đã đồng bộ thành công lên GitHub!"
        };
      }

      if ((res.status === 409 || res.status === 422) && attempt < maxAttempts) {
        const delay = 300 + Math.floor(Math.random() * 600);
        await new Promise((r) => setTimeout(r, delay));
        continue;
      }

      const errData = await res.json().catch(() => ({}));
      throw new Error(errData.message || `Lỗi ghi GitHub (HTTP ${res.status})`);
    }
  }

  async function initRepoFiles() {
    const files = [
      "data/classes.json",
      "data/students.json",
      "data/assignments.json",
      "data/scores.json"
    ];
    const results = [];
    for (const path of files) {
      const meta = await readJsonWithMeta(path, DEFAULT_DATA[path]);
      if (meta.source === "github-new" || !meta.sha) {
        await writeJson(path, meta.data, `Khởi tạo ${path}`);
        results.push(`${path}: đã tạo mới`);
      } else {
        results.push(`${path}: đã tồn tại`);
      }
    }
    return results;
  }

  /**
   * Trích xuất điểm số thông minh từ văn bản OCR chụp màn hình học sinh.
   * Nhận diện các định dạng phổ biến: "9.5/10", "8,5 điểm", "Score: 90%", "18/20", "Điểm số: 8.75"...
   */
  function extractScoresFromOcrText(rawText, maxScore = 10) {
    const text = (rawText || "").replace(/\r/g, "\n");
    const candidates = [];
    const seen = new Set();

    function addCandidate(value, label, priority) {
      const rounded = Math.round(value * 100) / 100;
      if (isNaN(rounded) || rounded < 0 || rounded > Math.max(maxScore, 100)) return;
      const key = `${rounded}_${label}`;
      if (seen.has(key)) return;
      seen.add(key);
      candidates.push({ value: rounded, label, priority });
    }

    // 1. Dạng phân số: 8.5/10, 18 / 20, 9,5/10
    const fracRegex = /(\d{1,3}(?:[.,]\d{1,2})?)\s*\/\s*(\d{1,3}(?:[.,]\d{1,2})?)/g;
    let m;
    while ((m = fracRegex.exec(text)) !== null) {
      const num = parseFloat(m[1].replace(",", "."));
      const den = parseFloat(m[2].replace(",", "."));
      if (den > 0 && num <= den) {
        if (den === maxScore) {
          addCandidate(num, `${m[1]}/${m[2]}`, 100);
        } else {
          const scaled = (num / den) * maxScore;
          addCandidate(scaled, `${m[1]}/${m[2]} → quy đổi thang ${maxScore}`, 95);
        }
      }
    }

    // 2. Dạng kèm từ khóa: Điểm: 8.5, Score: 9, Kết quả 9.25, Tổng điểm: 8,5
    const kwRegex = /(?:điểm(?:\s*số)?|diem(?:\s*so)?|score|points?|result|kết\s*quả|ket\s*qua|tổng\s*điểm)\s*[:=\-]?\s*(\d{1,3}(?:[.,]\d{1,2})?)/gi;
    while ((m = kwRegex.exec(text)) !== null) {
      const val = parseFloat(m[1].replace(",", "."));
      if (val <= maxScore) {
        addCandidate(val, `Từ khóa "${m[0].trim()}"`, 92);
      } else if (val <= 100 && maxScore === 10) {
        addCandidate(val / 10, `${val} → quy đổi ${val / 10}/10`, 85);
      }
    }

    // 3. Dạng phần trăm: 85%, 92.5 %
    const pctRegex = /(\d{1,3}(?:[.,]\d{1,2})?)\s*%/g;
    while ((m = pctRegex.exec(text)) !== null) {
      const pct = parseFloat(m[1].replace(",", "."));
      if (pct >= 0 && pct <= 100) {
        const scaled = (pct / 100) * maxScore;
        addCandidate(scaled, `${pct}% → ${Math.round(scaled * 100) / 100}/${maxScore}`, 88);
      }
    }

    // 4. Các số độc lập hợp lệ (0 -> maxScore)
    const numRegex = /\b(\d{1,2}(?:[.,]\d{1,2})?)\b/g;
    while ((m = numRegex.exec(text)) !== null) {
      const val = parseFloat(m[1].replace(",", "."));
      if (val >= 0 && val <= maxScore) {
        addCandidate(val, `Số nhận diện: ${val}`, 50);
      }
    }

    candidates.sort((a, b) => b.priority - a.priority);
    // Loại trùng theo value, giữ mức ưu tiên cao nhất
    const uniqueByValue = [];
    const seenVals = new Set();
    for (const c of candidates) {
      if (!seenVals.has(c.value)) {
        seenVals.add(c.value);
        uniqueByValue.push(c);
      }
    }
    return uniqueByValue.slice(0, 6);
  }

  function formatDateTime(iso) {
    if (!iso) return "";
    try {
      const d = new Date(iso);
      return d.toLocaleString("vi-VN", {
        hour: "2-digit",
        minute: "2-digit",
        day: "2-digit",
        month: "2-digit",
        year: "numeric"
      });
    } catch (_) {
      return iso;
    }
  }

  function escapeHtml(str) {
    return String(str == null ? "" : str)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#39;");
  }

  function generateId(prefix = "id") {
    return `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`;
  }

  function renderMath(el) {
    if (typeof global.renderMathInElement === "function" && el) {
      try {
        global.renderMathInElement(el, {
          delimiters: [
            { left: "$$", right: "$$", display: true },
            { left: "$", right: "$", display: false }
          ],
          throwOnError: false
        });
      } catch (_) {}
    }
  }

  global.GitHubDB = {
    getConfig,
    saveConfig,
    isConfigured,
    canWriteToGitHub,
    buildStudentShareUrl,
    testConnection,
    readJson,
    readJsonWithMeta,
    writeJson,
    initRepoFiles,
    extractScoresFromOcrText,
    formatDateTime,
    escapeHtml,
    generateId,
    renderMath,
    toBase64UTF8,
    fromBase64UTF8
  };
})(window);
