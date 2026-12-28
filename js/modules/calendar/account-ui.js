window.DhpAccountUI = (function () {
  function getInitials(name, email) {
    const src = (name || email || "U").trim();
    const parts = src.split(/\s+/);
    if (parts.length >= 2) return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
    return src.slice(0, 2).toUpperCase();
  }

  function renderAvatarHtml(picture, name, email, size = 24) {
    const H = window.CalendarHelpers;
    const esc = (s) => (H?.escapeHtml ? H.escapeHtml(s) : String(s || ""));
    if (picture) {
      return `<img src="${esc(picture)}" alt="${esc(name || "Avatar")}" class="dhp-user-avatar" style="width:${size}px;height:${size}px;" referrerpolicy="no-referrer" />`;
    }
    return `<span class="dhp-user-avatar-fallback" style="width:${size}px;height:${size}px;">${esc(
      getInitials(name, email)
    )}</span>`;
  }

  function openAccountModal({ Api, H, notify, login, logout }) {
    const { isLoggedIn, isAdmin, userEmail, userName, userPicture, userProfile, expiresAtMs } = Api.getAuthState();
    if (!isLoggedIn) {
      login();
      return;
    }

    document.getElementById("dhpAccountModal")?.remove();

    const displayName = userName || (userEmail ? userEmail.split("@")[0] : "Tài khoản Google");
    const expDate = expiresAtMs ? new Date(expiresAtMs).toLocaleDateString("vi-VN") : "60 ngày";
    const p = userProfile || {};

    const adminHostDriveHtml = isAdmin
      ? `
        <div id="adminHostDriveBox" style="margin-top:16px;padding:14px;border-radius:14px;background:var(--bg-elevated);border:1px solid var(--border-color);display:flex;flex-direction:column;gap:10px;">
          <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap;">
            <span style="font-size:0.78rem;font-weight:800;color:var(--accent);letter-spacing:0.04em;">⚙️ KHO GOOGLE DRIVE TRUNG TÂM (ADMIN)</span>
            <a id="adminHostDriveLink" href="https://drive.google.com/drive/folders/1j82Cu0s-cMwbNFlFx7fiWxw2IcmqJ63V" target="_blank" rel="noopener noreferrer" style="font-size:0.78rem;color:var(--accent);text-decoration:none;font-weight:600;">Mở thư mục ↗</a>
          </div>
          <div id="adminHostDriveStatus" style="font-size:0.82rem;color:var(--text-secondary);line-height:1.45;">
            ⏳ Đang kiểm tra trạng thái kết nối Kho Drive chủ...
          </div>
          <div style="display:flex;gap:8px;flex-wrap:wrap;">
            <input type="text" id="adminHostFolderInput" value="https://drive.google.com/drive/folders/1j82Cu0s-cMwbNFlFx7fiWxw2IcmqJ63V" placeholder="Dán link hoặc ID thư mục Google Drive..." style="flex:1;min-width:190px;padding:7px 10px;border-radius:10px;font-size:0.82rem;" />
            <button type="button" id="adminSaveHostFolderBtn" class="btn btn-outline btn-sm">Lưu link</button>
          </div>
          <div style="display:flex;gap:8px;flex-wrap:wrap;align-items:center;">
            <button type="button" id="adminConnectHostDriveBtn" class="btn btn-primary btn-sm">🔑 Kết nối / Làm mới Kho Drive chủ</button>
            <button type="button" id="adminCleanupHostFoldersBtn" class="btn btn-outline btn-sm">🧹 Gộp thư mục trùng</button>
          </div>
          <div style="font-size:0.74rem;color:var(--text-muted);">Cấu trúc: <code>users/&lt;email&gt;/{quickdrop, ai-chat, second-brain, tracker}</code> — không giới hạn dung lượng.</div>
        </div>
      `
      : "";

    const modal = document.createElement("div");
    modal.id = "dhpAccountModal";
    modal.className = "modal-backdrop";
    modal.innerHTML = `
      <div class="modal-card dhp-account-modal-card" role="dialog" aria-modal="true" style="max-width:480px;max-height:90vh;overflow-y:auto;text-align:left;">
        <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:14px;">
          <span class="modal-badge">GOOGLE ACCOUNT</span>
          <button type="button" id="closeAccountModalTop" class="btn btn-outline btn-sm">✕</button>
        </div>

        <div style="display:flex;align-items:center;gap:14px;padding:14px;border-radius:14px;background:var(--bg-elevated);border:1px solid var(--border-color);margin-bottom:16px;">
          ${renderAvatarHtml(userPicture, displayName, userEmail, 58)}
          <div style="min-width:0;flex:1;">
            <div style="font-size:1.08rem;font-weight:800;color:var(--text-primary);overflow:hidden;text-overflow:ellipsis;white-space:nowrap;">
              ${H.escapeHtml(displayName)}
            </div>
            <div style="font-size:0.84rem;color:var(--accent);overflow:hidden;text-overflow:ellipsis;white-space:nowrap;">
              ${H.escapeHtml(userEmail)}
            </div>
            <div style="font-size:0.75rem;color:var(--text-muted);margin-top:3px;">
              Duy trì đăng nhập tới: ${H.escapeHtml(expDate)}
            </div>
          </div>
        </div>

        <form id="dhpAccountProfileForm" style="display:flex;flex-direction:column;gap:10px;">
          <div style="font-size:0.78rem;font-weight:700;color:var(--text-muted);letter-spacing:0.04em;">THÔNG TIN CÁ NHÂN BỔ SUNG</div>

          <div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,180px),1fr));gap:10px;">
            <div>
              <label style="display:block;font-size:0.76rem;color:var(--text-secondary);margin-bottom:4px;">Ngày sinh</label>
              <input type="date" id="accBirthdayInput" value="${H.escapeHtml(p.birthday || "")}" style="width:100%;padding:8px 10px;border-radius:10px;" />
            </div>
            <div>
              <label style="display:block;font-size:0.76rem;color:var(--text-secondary);margin-bottom:4px;">Giới tính</label>
              <select id="accGenderInput" style="width:100%;padding:8px 10px;border-radius:10px;">
                <option value="" ${!p.gender ? "selected" : ""}>Chưa chọn</option>
                <option value="Nam" ${p.gender === "Nam" ? "selected" : ""}>Nam</option>
                <option value="Nữ" ${p.gender === "Nữ" ? "selected" : ""}>Nữ</option>
                <option value="Khác" ${p.gender === "Khác" ? "selected" : ""}>Khác</option>
              </select>
            </div>
          </div>

          <div>
            <label style="display:block;font-size:0.76rem;color:var(--text-secondary);margin-bottom:4px;">Số điện thoại</label>
            <input type="tel" id="accPhoneInput" placeholder="Ví dụ: 09xx xxx xxx" value="${H.escapeHtml(p.phone || "")}" style="width:100%;padding:8px 10px;border-radius:10px;" />
          </div>

          <div>
            <label style="display:block;font-size:0.76rem;color:var(--text-secondary);margin-bottom:4px;">Ghi chú / Giới thiệu ngắn</label>
            <textarea id="accBioInput" rows="2" placeholder="Nhập ghi chú cá nhân..." style="width:100%;padding:8px 10px;border-radius:10px;">${H.escapeHtml(p.bio || "")}</textarea>
          </div>

          <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;margin-top:8px;flex-wrap:wrap;">
            <button type="button" id="modalLogoutBtn" class="btn btn-outline btn-sm" style="color:#fb7185;border-color:rgba(244,63,94,0.35);">🚪 Đăng xuất</button>
            <div style="display:flex;gap:8px;margin-left:auto;">
              <button type="button" id="closeAccountModalBottom" class="btn btn-outline btn-sm">Đóng</button>
              <button type="submit" id="saveAccountProfileBtn" class="btn btn-primary btn-sm">Lưu thông tin</button>
            </div>
          </div>
        </form>

        ${adminHostDriveHtml}
      </div>
    `;

    document.body.appendChild(modal);

    const closeModal = () => modal.remove();
    modal.querySelector("#closeAccountModalTop")?.addEventListener("click", closeModal);
    modal.querySelector("#closeAccountModalBottom")?.addEventListener("click", closeModal);
    modal.querySelector("#modalLogoutBtn")?.addEventListener("click", () => {
      closeModal();
      logout();
    });
    modal.addEventListener("click", (e) => {
      if (e.target === modal) closeModal();
    });

    if (isAdmin) {
      const statusEl = modal.querySelector("#adminHostDriveStatus");
      const folderInput = modal.querySelector("#adminHostFolderInput");
      const folderLink = modal.querySelector("#adminHostDriveLink");
      const saveFolderBtn = modal.querySelector("#adminSaveHostFolderBtn");
      const connectBtn = modal.querySelector("#adminConnectHostDriveBtn");
      const cleanupBtn = modal.querySelector("#adminCleanupHostFoldersBtn");

      const renderHostStatus = (st) => {
        if (!statusEl) return;
        if (st?.folderUrl) {
          if (folderInput) folderInput.value = st.folderUrl;
          if (folderLink) folderLink.href = st.folderUrl;
        }
        if (st?.connected) {
          const mergedNote = st.mergedDuplicates ? ` • Đã tự gộp ${st.mergedDuplicates} thư mục trùng` : "";
          statusEl.innerHTML = `<span style="color:#10b981;font-weight:700;">✅ Đã kết nối</span> • Tài khoản kho: <strong>${H.escapeHtml(
            st.hostEmail || userEmail
          )}</strong> • Thư mục: <strong>${H.escapeHtml(st.folderName || st.rootFolderId)}</strong>${H.escapeHtml(mergedNote)}`;
        } else {
          statusEl.innerHTML = `<span style="color:#f59e0b;font-weight:700;">⚠️ Chưa kết nối Kho Drive chủ.</span> ${H.escapeHtml(
            st?.error || "Bấm nút Kết nối bên dưới 1 lần duy nhất để kích hoạt."
          )}`;
        }
      };

      window.DhpApi.request("/api/admin/host-drive", { method: "GET" })
        .then((st) => renderHostStatus(st))
        .catch(() => {
          if (statusEl) statusEl.textContent = "Không kiểm tra được trạng thái Kho Drive chủ.";
        });

      saveFolderBtn?.addEventListener("click", async () => {
        const val = (folderInput?.value || "").trim();
        if (!val) {
          notify("Vui lòng nhập link hoặc ID thư mục Google Drive.");
          return;
        }
        saveFolderBtn.disabled = true;
        saveFolderBtn.textContent = "Đang lưu...";
        try {
          const res = await window.DhpApi.request("/api/admin/host-drive", {
            method: "POST",
            body: JSON.stringify({ folderUrl: val })
          });
          if (res?.ok || res?.rootFolderId) {
            renderHostStatus(res);
            notify(res.connected ? "✅ Đã cập nhật và xác minh thư mục Kho Drive chủ!" : "Đã lưu thư mục mới. Hãy bấm Kết nối nếu chưa xác thực.");
          } else {
            notify(res?.error || "Link hoặc ID thư mục Google Drive không hợp lệ.");
          }
        } catch {
          notify("Lỗi kết nối máy chủ.");
        } finally {
          saveFolderBtn.disabled = false;
          saveFolderBtn.textContent = "Lưu link";
        }
      });

      connectBtn?.addEventListener("click", () => {
        Api.connectHostDriveVault?.("quickdrop");
      });

      cleanupBtn?.addEventListener("click", async () => {
        cleanupBtn.disabled = true;
        cleanupBtn.textContent = "Đang gộp...";
        try {
          const res = await window.DhpApi.request("/api/admin/host-drive/cleanup", { method: "POST" });
          if (res?.ok) {
            notify(
              res.mergedCount > 0
                ? `✅ Đã gộp gọn ${res.mergedCount} thư mục trùng vào 1 thư mục users duy nhất!`
                : "✅ Cấu trúc thư mục users đã gọn, không có thư mục trùng!"
            );
          } else {
            notify(res?.error || "Không thể gộp thư mục lúc này.");
          }
        } catch {
          notify("Lỗi kết nối máy chủ.");
        } finally {
          cleanupBtn.disabled = false;
          cleanupBtn.textContent = "🧹 Gộp thư mục trùng";
        }
      });
    }

    modal.querySelector("#dhpAccountProfileForm")?.addEventListener("submit", async (e) => {
      e.preventDefault();
      const saveBtn = modal.querySelector("#saveAccountProfileBtn");
      if (saveBtn) {
        saveBtn.disabled = true;
        saveBtn.textContent = "Đang lưu...";
      }
      try {
        const payload = {
          birthday: modal.querySelector("#accBirthdayInput")?.value || "",
          gender: modal.querySelector("#accGenderInput")?.value || "",
          phone: modal.querySelector("#accPhoneInput")?.value || "",
          bio: modal.querySelector("#accBioInput")?.value || ""
        };
        const res = await window.DhpApi.request("/api/auth/profile", {
          method: "POST",
          body: JSON.stringify(payload)
        });
        if (res.ok) {
          Api.setUserProfile(res.profile || payload);
          notify("✓ Đã lưu thông tin tài khoản!");
          closeModal();
        } else {
          notify(res.error || "Không thể lưu thông tin.");
        }
      } catch {
        notify("Lỗi kết nối máy chủ.");
      } finally {
        if (saveBtn) {
          saveBtn.disabled = false;
          saveBtn.textContent = "Lưu thông tin";
        }
      }
    });
  }

  function syncHeaderAndDrawerAuth({ Api, H }) {
    const { isLoggedIn, userEmail, userName, userPicture, expiresAtMs } = Api.getAuthState();
    const headerArea = document.getElementById("headerAuthArea");
    const mainNav = document.querySelector(".site-header .main-nav");
    const cardControls = document.getElementById("calendarAuthControls");
    const userBar = document.getElementById("calendarUserBar");
    const emailLabel = document.getElementById("loggedUserEmail");
    const container = document.getElementById("calendarEventsContainer");

    const displayName = userName || (userEmail ? userEmail.split("@")[0] : "Tài khoản Google");

    if (isLoggedIn) {
      if (headerArea) {
        headerArea.innerHTML = `
          <div class="dhp-user-menu-wrap" id="dhpUserMenuWrap">
            <button type="button" id="dhpUserMenuTrigger" class="dhp-header-user-pill" aria-expanded="false" title="Tài khoản Google">
              ${renderAvatarHtml(userPicture, displayName, userEmail, 26)}
              <span class="dhp-header-user-name">${H.escapeHtml(displayName)}</span>
              <span class="dhp-user-caret">▾</span>
            </button>
            <div id="dhpUserDropdown" class="dhp-user-dropdown hidden">
              <div class="dhp-dd-header">
                ${renderAvatarHtml(userPicture, displayName, userEmail, 36)}
                <div class="dhp-dd-meta">
                  <div class="dhp-dd-name">${H.escapeHtml(displayName)}</div>
                  <div class="dhp-dd-email">${H.escapeHtml(userEmail)}</div>
                </div>
              </div>
              <div class="dhp-dd-divider"></div>
              <button type="button" class="dhp-dd-item" data-open-account-modal="1">
                <span>👤</span><span>Hồ sơ & Thông tin cá nhân</span>
              </button>
              <button type="button" id="headerLogoutBtn" class="dhp-dd-item danger">
                <span>🚪</span><span>Đăng xuất</span>
              </button>
            </div>
          </div>`;
      }
      if (cardControls) cardControls.classList.add("hidden");
      if (userBar) userBar.classList.remove("hidden");
      if (emailLabel) {
        const expSuffix = expiresAtMs ? ` • Duy trì tới ${new Date(expiresAtMs).toLocaleDateString("vi-VN")}` : "";
        emailLabel.innerHTML = `${H.escapeHtml(displayName)} (${H.escapeHtml(userEmail)})${H.escapeHtml(expSuffix)}`;
      }
    } else {
      if (headerArea) {
        headerArea.innerHTML = `
          <button type="button" id="googleLoginHeaderBtn" class="btn btn-outline btn-sm hover-arrow">
            <span>Đăng nhập Google</span><span class="arrow">→</span>
          </button>`;
      }
      if (cardControls) cardControls.classList.remove("hidden");
      if (userBar) userBar.classList.add("hidden");
      if (container && !container.querySelector(".dhp-agenda-wrap")) {
        container.innerHTML = `
          <div class="calendar-empty-state">
            Chưa đăng nhập tài khoản Google. Bấm <strong>"Đăng nhập với Google để xem lịch"</strong> để kết nối và hiển thị lịch làm việc của riêng bạn.
          </div>`;
      }
    }

    if (mainNav) {
      mainNav.querySelector("#mobileDrawerAccountCard")?.remove();
      const useDrawer = window.DhpNav?.isDrawerViewport ? window.DhpNav.isDrawerViewport() : window.innerWidth <= 1150;
      if (useDrawer) {
        const card = document.createElement("div");
        card.id = "mobileDrawerAccountCard";
        card.className = "mobile-drawer-account-card";
        card.innerHTML = isLoggedIn
          ? `<button type="button" class="mobile-acc-info-btn" data-open-account-modal="1">
               ${renderAvatarHtml(userPicture, displayName, userEmail, 40)}
               <div class="mobile-acc-meta">
                 <div class="mobile-acc-name">${H.escapeHtml(displayName)}</div>
                 <div class="mobile-acc-email">${H.escapeHtml(userEmail)}</div>
               </div>
               <span class="mobile-acc-arrow">Hồ sơ →</span>
             </button>`
          : `<button type="button" id="googleLoginDrawerBtn" class="btn btn-primary btn-sm">
               Đăng nhập Google để đồng bộ
             </button>`;
        mainNav.insertBefore(card, mainNav.firstChild);
      }
    }
  }

  return {
    getInitials,
    renderAvatarHtml,
    openAccountModal,
    syncHeaderAndDrawerAuth
  };
})();
