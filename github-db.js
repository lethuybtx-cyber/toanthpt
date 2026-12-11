/**
 * github-db.js — Thư viện dùng GitHub làm kho lưu trữ Đề HTML & Điểm số.
 * - Tự động nhận diện owner/repo khi chạy trên GitHub Pages.
 * - Hỗ trợ tải lên / đọc / xóa file đề HTML trong thư mục exams/.
 * - Tự động xử lý xung đột SHA (HTTP 409) khi nhiều học sinh nộp điểm cùng lúc.
 */
(function (global) {
  const LS_CONFIG_KEY = "eduhub_gh_config_v2";
  const LS_STUDENT_CFG_KEY = "eduhub_student_gh_cfg_v2";
  const DEMO_PREFIX = "eduhub_demo_v2_";

  const DEFAULT_DATA = {
    "data/classes.json": [
      { id: "cls_10a1", name: "10A1", grade: "10", schoolYear: "2026-2027", note: "Lớp Toán nâng cao" },
      { id: "cls_10a2", name: "10A2", grade: "10", schoolYear: "2026-2027", note: "Lớp cơ bản" }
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
        id: "asg_mau_01",
        title: "Đề mẫu Toán 10: Vectơ và Các phép toán",
        fileName: "de-mau-toan-10-vecto.html",
        filePath: "exams/de-mau-toan-10-vecto.html",
        classes: ["10A1", "10A2"],
        maxScore: 10,
        dueDate: "2026-12-30",
        status: "active",
        description: "Đề trắc nghiệm HTML mẫu gồm 5 câu. Làm xong bấm Nộp bài để tự động gửi điểm về GitHub.",
        createdAt: new Date().toISOString()
      }
    ],
    "data/scores.json": [
      {
        id: "sc_mau_01",
        assignmentId: "asg_mau_01",
        assignmentTitle: "Đề mẫu Toán 10: Vectơ và Các phép toán",
        className: "10A1",
        studentCode: "HS001",
        studentName: "Nguyễn Minh Anh",
        score: 10,
        maxScore: 10,
        detail: "Đúng 5/5 câu",
        source: "auto",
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

  // Nhận cấu hình từ link giáo viên gửi (#k=...) và lưu ẩn vào trình duyệt học sinh
  function hydrateFromUrlHash() {
    try {
      const hash = window.location.hash || "";
      const match = hash.match(/(?:k|cfg)=([^&]+)/);
      if (match && match[1]) {
        const jsonStr = fromBase64UTF8(decodeURIComponent(match[1]));
        const parsed = JSON.parse(jsonStr);
        if (parsed && parsed.owner && parsed.repo) {
          localStorage.setItem(LS_STUDENT_CFG_KEY, JSON.stringify({
            owner: parsed.owner.trim(),
            repo: parsed.repo.trim(),
            branch: (parsed.branch || "main").trim(),
            token: (parsed.token || "").trim()
          }));
          if (window.history && window.history.replaceState) {
            window.history.replaceState(null, "", window.location.pathname + window.location.search);
          }
        }
      }
    } catch (err) {
      console.warn("Không đọc được cấu hình từ link:", err);
    }
  }

  hydrateFromUrlHash();

  function getConfig() {
    const fileCfg = global.APP_CONFIG || {};
    let adminCfg = {};
    let studentCfg = {};
    try { adminCfg = JSON.parse(localStorage.getItem(LS_CONFIG_KEY) || "{}"); } catch (_) {}
    try { studentCfg = JSON.parse(localStorage.getItem(LS_STUDENT_CFG_KEY) || "{}"); } catch (_) {}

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
      appName: adminCfg.appName || fileCfg.appName || "EduHub — Giao Bài & Chấm Điểm",
      owner: (adminCfg.owner || studentCfg.owner || fileCfg.owner || autoOwner || "").trim(),
      repo: (adminCfg.repo || studentCfg.repo || fileCfg.repo || autoRepo || "").trim(),
      branch: (adminCfg.branch || studentCfg.branch || fileCfg.branch || "main").trim(),
      token: (adminCfg.token || studentCfg.token || fileCfg.token || "").trim(),
      adminPin: String(adminCfg.adminPin || fileCfg.adminPin || "123456")
    };
  }

  function saveConfig(cfg) {
    const cur = getConfig();
    const merged = {
      appName: (cfg.appName !== undefined ? cfg.appName : cur.appName).trim(),
      owner: (cfg.owner !== undefined ? cfg.owner : cur.owner).trim(),
      repo: (cfg.repo !== undefined ? cfg.repo : cur.repo).trim(),
      branch: (cfg.branch !== undefined ? cfg.branch : cur.branch || "main").trim(),
      token: (cfg.token !== undefined ? cfg.token : cur.token).trim(),
      adminPin: String(cfg.adminPin !== undefined && cfg.adminPin !== "" ? cfg.adminPin : cur.adminPin)
    };
    localStorage.setItem(LS_CONFIG_KEY, JSON.stringify(merged));
    return merged;
  }

  function isConfigured(cfg) {
    const c = cfg || getConfig();
    return Boolean(c.owner && c.repo);
  }

  function canWrite(cfg) {
    const c = cfg || getConfig();
    return Boolean(c.owner && c.repo && c.token);
  }

  function buildStudentLink(assignmentId = "") {
    const c = getConfig();
    let base = window.location.href.split("#")[0].split("?")[0];
    base = base.replace(/admin\.html$/i, "index.html");
    if (!base.endsWith("index.html")) {
      if (!base.endsWith("/")) base += "/";
      base += "index.html";
    }
    const query = assignmentId ? `?de=${encodeURIComponent(assignmentId)}` : "";
    if (!c.owner || !c.repo) return base + query;
    const payload = { owner: c.owner, repo: c.repo, branch: c.branch || "main" };
    if (c.token) payload.token = c.token;
    const encoded = encodeURIComponent(toBase64UTF8(JSON.stringify(payload)));
    return `${base}${query}#k=${encoded}`;
  }

  function headers(token, isWrite) {
    const h = { "Accept": "application/vnd.github+json" };
    if (token) h["Authorization"] = `Bearer ${token}`;
    if (isWrite) h["Content-Type"] = "application/json";
    return h;
  }

  function encodePath(path) {
    return path.split("/").map(encodeURIComponent).join("/");
  }

  function readDemo(path, fallback) {
    try {
      const raw = localStorage.getItem(DEMO_PREFIX + path);
      if (raw !== null) return JSON.parse(raw);
    } catch (_) {}
    if (DEFAULT_DATA[path] !== undefined) {
      const cloned = JSON.parse(JSON.stringify(DEFAULT_DATA[path]));
      localStorage.setItem(DEMO_PREFIX + path, JSON.stringify(cloned));
      return cloned;
    }
    return fallback;
  }

  function writeDemo(path, value) {
    localStorage.setItem(DEMO_PREFIX + path, JSON.stringify(value));
  }

  async function testConnection(customCfg) {
    const c = customCfg || getConfig();
    if (!c.owner || !c.repo) {
      return { ok: false, message: "Chưa nhập GitHub Username hoặc tên Repository." };
    }
    try {
      const res = await fetch(`https://api.github.com/repos/${encodeURIComponent(c.owner)}/${encodeURIComponent(c.repo)}`, {
        headers: headers(c.token, false),
        cache: "no-store"
      });
      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        return { ok: false, message: err.message || `Lỗi HTTP ${res.status}` };
      }
      const info = await res.json();
      const writable = Boolean(c.token && (info.permissions ? info.permissions.push : true));
      return {
        ok: true,
        canWrite: writable,
        message: writable
          ? `Kết nối thành công tới ${info.full_name} (Đọc & Ghi).`
          : `Đã thấy ${info.full_name} nhưng Token chưa có quyền Ghi (Contents: Read and write).`
      };
    } catch (e) {
      return { ok: false, message: "Lỗi mạng khi kết nối GitHub: " + e.message };
    }
  }

  async function readTextWithMeta(path) {
    const c = getConfig();
    if (isConfigured(c)) {
      const url = `https://api.github.com/repos/${encodeURIComponent(c.owner)}/${encodeURIComponent(c.repo)}/contents/${encodePath(path)}?ref=${encodeURIComponent(c.branch)}&_t=${Date.now()}`;
      try {
        const res = await fetch(url, { headers: headers(c.token, false), cache: "no-store" });
        if (res.status === 404) return { text: null, sha: null, source: "not-found" };
        if (res.ok) {
          const payload = await res.json();
          const text = fromBase64UTF8(payload.content || "");
          return { text, sha: payload.sha, source: "github" };
        }
      } catch (_) {}

      // Fallback raw.githubusercontent.com
      if (!c.token) {
        try {
          const rawUrl = `https://raw.githubusercontent.com/${encodeURIComponent(c.owner)}/${encodeURIComponent(c.repo)}/${encodeURIComponent(c.branch)}/${encodePath(path)}?_t=${Date.now()}`;
          const r = await fetch(rawUrl, { cache: "no-store" });
          if (r.ok) return { text: await r.text(), sha: null, source: "raw" };
        } catch (_) {}
      }
    }

    // Fallback: file tĩnh trong repo (GitHub Pages)
    try {
      const localRes = await fetch(`./${path}?_t=${Date.now()}`, { cache: "no-store" });
      if (localRes.ok) return { text: await localRes.text(), sha: null, source: "static" };
    } catch (_) {}

    // Fallback: LocalStorage demo
    const demo = readDemo(path, null);
    if (typeof demo === "string") return { text: demo, sha: null, source: "demo" };
    return { text: null, sha: null, source: "none" };
  }

  async function readJsonWithMeta(path, fallback = []) {
    const meta = await readTextWithMeta(path);
    if (meta.text !== null) {
      try {
        const parsed = meta.text.trim() ? JSON.parse(meta.text) : fallback;
        writeDemo(path, parsed);
        return { data: parsed, sha: meta.sha, source: meta.source };
      } catch (_) {}
    }
    return { data: readDemo(path, fallback), sha: null, source: "demo" };
  }

  async function readJson(path, fallback = []) {
    const res = await readJsonWithMeta(path, fallback);
    return res.data;
  }

  async function writeText(path, textContent, commitMessage = "Tải file lên GitHub") {
    const c = getConfig();
    if (!canWrite(c)) {
      writeDemo(path, textContent);
      return {
        ok: true,
        mode: "demo",
        message: "Đã lưu tạm trên trình duyệt (chưa nhập GitHub Token để đẩy lên GitHub)."
      };
    }

    const url = `https://api.github.com/repos/${encodeURIComponent(c.owner)}/${encodeURIComponent(c.repo)}/contents/${encodePath(path)}`;
    const existing = await readTextWithMeta(path);
    const body = {
      message: commitMessage,
      content: toBase64UTF8(textContent),
      branch: c.branch
    };
    if (existing.sha) body.sha = existing.sha;

    const res = await fetch(url, {
      method: "PUT",
      headers: headers(c.token, true),
      body: JSON.stringify(body)
    });
    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      throw new Error(err.message || `Lỗi ghi file lên GitHub (HTTP ${res.status})`);
    }
    writeDemo(path, textContent);
    return { ok: true, mode: "github", message: "Đã tải trực tiếp lên GitHub!" };
  }

  async function deleteFile(path, commitMessage = "Xóa file khỏi GitHub") {
    const c = getConfig();
    if (!canWrite(c)) {
      localStorage.removeItem(DEMO_PREFIX + path);
      return { ok: true, mode: "demo" };
    }
    const existing = await readTextWithMeta(path);
    if (!existing.sha) return { ok: true, mode: "github" };

    const url = `https://api.github.com/repos/${encodeURIComponent(c.owner)}/${encodeURIComponent(c.repo)}/contents/${encodePath(path)}`;
    const res = await fetch(url, {
      method: "DELETE",
      headers: headers(c.token, true),
      body: JSON.stringify({
        message: commitMessage,
        sha: existing.sha,
        branch: c.branch
      })
    });
    if (!res.ok && res.status !== 404) {
      const err = await res.json().catch(() => ({}));
      throw new Error(err.message || `Lỗi xóa file (HTTP ${res.status})`);
    }
    return { ok: true, mode: "github" };
  }

  async function writeJson(path, dataOrUpdater, commitMessage = "Cập nhật dữ liệu") {
    const c = getConfig();
    const isUpdater = typeof dataOrUpdater === "function";

    if (!canWrite(c)) {
      const current = readDemo(path, []);
      const next = isUpdater ? dataOrUpdater(current) : dataOrUpdater;
      writeDemo(path, next);
      return {
        ok: true,
        mode: "demo",
        data: next,
        message: isConfigured(c)
          ? "Đã lưu tạm (chưa có Token ghi GitHub)."
          : "Đã lưu ở chế độ Demo cục bộ."
      };
    }

    const url = `https://api.github.com/repos/${encodeURIComponent(c.owner)}/${encodeURIComponent(c.repo)}/contents/${encodePath(path)}`;
    const maxAttempts = isUpdater ? 5 : 2;

    for (let attempt = 1; attempt <= maxAttempts; attempt++) {
      const meta = await readJsonWithMeta(path, []);
      const next = isUpdater ? dataOrUpdater(meta.data) : dataOrUpdater;
      const body = {
        message: commitMessage,
        content: toBase64UTF8(JSON.stringify(next, null, 2)),
        branch: c.branch
      };
      if (meta.sha) body.sha = meta.sha;

      const res = await fetch(url, {
        method: "PUT",
        headers: headers(c.token, true),
        body: JSON.stringify(body)
      });

      if (res.ok) {
        writeDemo(path, next);
        return { ok: true, mode: "github", data: next, message: "Đã lưu lên GitHub!" };
      }
      if ((res.status === 409 || res.status === 422) && attempt < maxAttempts) {
        await new Promise(r => setTimeout(r, 300 + Math.floor(Math.random() * 500)));
        continue;
      }
      const err = await res.json().catch(() => ({}));
      throw new Error(err.message || `Lỗi ghi GitHub (HTTP ${res.status})`);
    }
  }

  function slugifyFileName(rawName) {
    const clean = (rawName || "de-bai.html")
      .replace(/\.html?$/i, "")
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .replace(/đ/gi, "d")
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-+|-+$/g, "");
    return `${clean || "de-bai"}-${Date.now().toString(36).slice(-4)}.html`;
  }

  function formatDateTime(iso) {
    if (!iso) return "";
    try {
      return new Date(iso).toLocaleString("vi-VN", {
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

  global.GitHubDB = {
    getConfig,
    saveConfig,
    isConfigured,
    canWrite,
    buildStudentLink,
    testConnection,
    readTextWithMeta,
    readJson,
    readJsonWithMeta,
    writeText,
    writeJson,
    deleteFile,
    slugifyFileName,
    formatDateTime,
    escapeHtml,
    generateId
  };
})(window);
