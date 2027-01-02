window.initWorkSection = function () {
  const tbody = document.getElementById("pricingTableBody");
  const searchInput = document.getElementById("productSearchInput");
  const esc =
    window.DhpUtils?.escapeHtml ||
    ((s) =>
      String(s || "")
        .replace(/&/g, "&amp;")
        .replace(/</g, "&lt;")
        .replace(/>/g, "&gt;")
        .replace(/"/g, "&quot;"));

  if (tbody) {
    function renderRows(keyword = "") {
      const q = keyword.trim().toLowerCase();
      const filtered = (window.GaoOngDuData || []).filter((item) =>
        item.name.toLowerCase().includes(q)
      );

      if (filtered.length === 0) {
        tbody.innerHTML = `<tr><td colspan="5" class="text-center">Không tìm thấy sản phẩm phù hợp.</td></tr>`;
        return;
      }

      tbody.innerHTML = filtered
        .map(
          (item, index) => `
          <tr>
            <td>${index + 1}</td>
            <td><strong>${esc(item.name)}</strong></td>
            <td class="text-center">${esc(item.weight)} kg</td>
            <td class="text-right"><span class="price-badge">${esc(item.price)} đ</span></td>
            <td class="text-right">
              <a href="https://zalo.me/0983533945" target="_blank" rel="noopener noreferrer" class="btn btn-outline btn-sm hover-arrow">
                <span>Đặt qua Zalo</span>
                <span class="arrow">→</span>
              </a>
            </td>
          </tr>
        `
        )
        .join("");
    }

    renderRows();
    if (searchInput) {
      searchInput.oninput = (e) => renderRows(e.target.value);
    }
  }

  initGaoOngDuNews(esc);
};

function initGaoOngDuNews(esc) {
  const grid = document.getElementById("workNewsGrid");
  const catsWrap = document.getElementById("workNewsCats");
  const metaEl = document.getElementById("workNewsMeta");
  const refreshBtn = document.getElementById("workNewsRefreshBtn");
  const moreWrap = document.getElementById("workNewsLoadMoreWrap");
  const moreBtn = document.getElementById("workNewsLoadMoreBtn");
  if (!grid) return;

  let allPosts = [];
  let categories = [];
  let activeCat = "all";
  let visibleLimit = 6;
  let isLoading = false;

  function formatViDate(iso) {
    if (!iso) return "";
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return "";
    return d.toLocaleDateString("vi-VN", { day: "2-digit", month: "2-digit", year: "numeric" });
  }

  function renderCategories() {
    if (!catsWrap) return;
    const total = allPosts.length;
    const list = [
      { key: "all", label: "Tất cả", count: total },
      ...categories.filter((c) => (c.count || 0) > 0)
    ];

    catsWrap.innerHTML = list
      .map(
        (c) => `
        <button
          type="button"
          class="work-news-cat-btn ${c.key === activeCat ? "active" : ""}"
          data-news-cat="${esc(c.key)}"
        >
          <span>${esc(c.label)}</span>
          <span class="work-news-cat-count">${c.count}</span>
        </button>
      `
      )
      .join("");

    catsWrap.querySelectorAll("[data-news-cat]").forEach((btn) => {
      btn.onclick = () => {
        activeCat = btn.dataset.newsCat || "all";
        visibleLimit = 6;
        renderCategories();
        renderGrid();
      };
    });
  }

  function renderGrid() {
    const filtered =
      activeCat === "all" ? allPosts : allPosts.filter((p) => p.categoryKey === activeCat);

    if (filtered.length === 0) {
      grid.innerHTML = `<div class="work-news-empty">Hiện chưa có bài viết nào trong chuyên mục này.</div>`;
      moreWrap?.classList.add("hidden");
      return;
    }

    const shown = filtered.slice(0, visibleLimit);
    grid.innerHTML = shown
      .map((post) => {
        const dateStr = formatViDate(post.publishedAt);
        const safeUrl = /^https?:\/\//i.test(post.url || "") ? post.url : "https://gaoongdu.vn/blogs/news";
        const hasImg = Boolean(post.image && /^https?:\/\//i.test(post.image));
        const imgHtml = hasImg
          ? `<img src="${esc(post.image)}" alt="${esc(post.title)}" loading="lazy" referrerpolicy="no-referrer" />`
          : `<img src="/assets/logo-gaoongdu.png?v=2" alt="${esc(post.title)}" class="is-logo-fallback" loading="lazy" />`;

        return `
          <article class="work-news-item hover-lift">
            <a href="${esc(safeUrl)}" target="_blank" rel="noopener noreferrer" class="work-news-thumb" tabindex="-1">
              ${imgHtml}
              <span class="work-news-badge">${esc(post.categoryLabel || "Tin tức")}</span>
            </a>
            <div class="work-news-body">
              ${dateStr ? `<div class="work-news-date">🗓️ ${esc(dateStr)}</div>` : ""}
              <h4 class="work-news-title">
                <a href="${esc(safeUrl)}" target="_blank" rel="noopener noreferrer">${esc(post.title)}</a>
              </h4>
              ${post.excerpt ? `<p class="work-news-excerpt">${esc(post.excerpt)}</p>` : ""}
              <a href="${esc(safeUrl)}" target="_blank" rel="noopener noreferrer" class="work-news-read-link">
                <span>Đọc bài gốc</span>
                <span aria-hidden="true">→</span>
              </a>
            </div>
          </article>
        `;
      })
      .join("");

    grid.querySelectorAll(".work-news-thumb img").forEach((img) => {
      img.addEventListener("error", () => {
        if (img.dataset.fbApplied) return;
        img.dataset.fbApplied = "1";
        img.src = "/assets/logo-gaoongdu.png?v=2";
        img.classList.add("is-logo-fallback");
      });
    });

    if (moreWrap && moreBtn) {
      const remaining = filtered.length - shown.length;
      if (remaining > 0) {
        moreWrap.classList.remove("hidden");
        moreBtn.textContent = `Xem thêm bài viết (còn ${remaining} bài)`;
      } else {
        moreWrap.classList.add("hidden");
      }
    }
  }

  async function loadNews(forceRefresh = false) {
    if (isLoading) return;
    isLoading = true;
    if (refreshBtn) {
      refreshBtn.disabled = true;
      refreshBtn.textContent = "Đang cập nhật...";
    }
    if (!allPosts.length) {
      grid.innerHTML = `<div class="work-news-loading">Đang đồng bộ bài viết mới nhất từ gaoongdu.vn...</div>`;
    }

    try {
      const url = forceRefresh ? "/api/work/gaoongdu-news?refresh=1" : "/api/work/gaoongdu-news";
      const fetchOpts = { cache: forceRefresh ? "no-store" : "default" };
      if (forceRefresh) {
        fetchOpts.credentials = "include";
        if (window.DhpApi?.getAuthHeaders) {
          fetchOpts.headers = window.DhpApi.getAuthHeaders();
        }
      }
      const res = await fetch(url, fetchOpts);
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const data = await res.json();
      if (!data?.ok || !Array.isArray(data.posts)) {
        throw new Error("Dữ liệu tin tức chưa sẵn sàng");
      }

      allPosts = data.posts;
      categories = Array.isArray(data.categories) ? data.categories : [];

      if (metaEl) {
        metaEl.textContent = `Tự động tổng hợp ${allPosts.length} bài viết mới nhất từ 6 chuyên mục trên gaoongdu.vn`;
      }

      renderCategories();
      renderGrid();
      if (forceRefresh) {
        window.DhpUtils?.showToast?.(`Đã cập nhật ${allPosts.length} bài viết mới nhất từ gaoongdu.vn!`);
      }
    } catch {
      if (!allPosts.length) {
        grid.innerHTML = `<div class="work-news-empty">Tạm thời chưa tải được tin mới từ gaoongdu.vn. Bạn có thể mở trực tiếp <a href="https://gaoongdu.vn/blogs/news" target="_blank" rel="noopener noreferrer">gaoongdu.vn</a>.</div>`;
      }
      if (metaEl && !allPosts.length) {
        metaEl.textContent = "Chưa kết nối được nguồn tin gaoongdu.vn lúc này.";
      }
    } finally {
      isLoading = false;
      if (refreshBtn) {
        refreshBtn.disabled = false;
        refreshBtn.textContent = "🔄 Cập nhật";
      }
    }
  }

  const ADMIN_EMAIL = "dhphuc2212@gmail.com";

  function syncAdminRefreshButton() {
    if (!refreshBtn) return;
    const auth = window.CalendarApi?.getAuthState?.();
    const email = String(auth?.userEmail || "").trim().toLowerCase();
    const isAdmin = Boolean(auth?.isLoggedIn && email === ADMIN_EMAIL);
    refreshBtn.classList.toggle("hidden", !isAdmin);
  }

  if (refreshBtn) {
    syncAdminRefreshButton();
    refreshBtn.onclick = () => loadNews(true);
  }
  if (!window.__dhpWorkAuthListenerBound) {
    window.__dhpWorkAuthListenerBound = true;
    window.addEventListener("dhp:auth-updated", () => {
      const btn = document.getElementById("workNewsRefreshBtn");
      if (!btn) return;
      const auth = window.CalendarApi?.getAuthState?.();
      const email = String(auth?.userEmail || "").trim().toLowerCase();
      btn.classList.toggle("hidden", !(auth?.isLoggedIn && email === ADMIN_EMAIL));
    });
  }
  if (moreBtn) {
    moreBtn.onclick = () => {
      visibleLimit += 6;
      renderGrid();
    };
  }

  loadNews(false);
}
