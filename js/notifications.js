/* Shared Notifications Inbox for USER and ADVISOR */

document.addEventListener("DOMContentLoaded", () => {
  const ctx = fwRequireAuth(["USER", "ADVISOR"]);
  if (!ctx) return;
  const userId = ctx.user.userId;
  let activeFilter = "ALL";

  function typeBadge(type) {
    if (type === "ADMIN_WARNING") return "badge-soft-danger";
    if (type === "ADVISOR_BROADCAST") return "badge-soft-purple";
    if (type === "REQUEST_UPDATE") return "badge-soft-info";
    return "badge-soft-warning";
  }

  function render() {
    const db = fwLoadDB();
    const user = fwGetUser(db, userId);
    fwRenderSidebar("notifications", user, db);

    const allMine = db.notifications
      .filter((n) => n.recipientUserId === userId)
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt) || b.notificationId - a.notificationId);

    const unreadCount = allMine.filter((n) => !n.isRead).length;
    document.getElementById("notif-subtitle").textContent =
      `${allMine.length} total notification(s) · ${unreadCount} unread`;

    const filtered = allMine.filter((n) => {
      if (activeFilter === "ALL") return true;
      if (activeFilter === "UNREAD") return !n.isRead;
      return n.notificationType === activeFilter;
    });

    const listEl = document.getElementById("notifications-list");
    if (!filtered.length) {
      listEl.innerHTML = `<div class="fw-card p-5 text-center text-secondary"><i class="bi bi-bell-slash fs-2 d-block mb-2"></i>No notifications match this filter.</div>`;
      return;
    }

    listEl.innerHTML = filtered
      .map((n) => {
        const sender = n.senderUserId ? fwGetUser(db, n.senderUserId) : null;
        return `
          <div class="notif-item ${n.isRead ? "" : "unread"}">
            <div class="d-flex flex-wrap justify-content-between align-items-start gap-2 mb-1">
              <div class="d-flex flex-wrap align-items-center gap-2">
                <span class="badge ${typeBadge(n.notificationType)}">${fwEsc(n.notificationType)}</span>
                <span class="fw-bold">${fwEsc(n.title)}</span>
                ${!n.isRead ? `<span class="badge bg-danger rounded-pill">NEW</span>` : ""}
              </div>
              <span class="small text-secondary">${fwFmtDate(n.createdAt)}</span>
            </div>
            <p class="small mb-2">${fwEsc(n.message)}</p>
            <div class="d-flex flex-wrap justify-content-between align-items-center gap-2">
              <span class="small text-secondary">
                From: ${sender ? `${fwEsc(sender.fullName)} (${sender.role})` : "FinWell System"}
                ${n.broadcastGroupId ? ` · Broadcast #${n.broadcastGroupId}` : ""}
              </span>
              ${
                !n.isRead
                  ? `<button class="btn btn-sm btn-outline-primary py-0 px-2" data-mark-read="${n.notificationId}">Mark Read</button>`
                  : `<span class="small text-success"><i class="bi bi-check2"></i> Read</span>`
              }
            </div>
          </div>`;
      })
      .join("");

    document.querySelectorAll("[data-mark-read]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const live = fwLoadDB();
        const n = live.notifications.find((x) => x.notificationId === Number(btn.dataset.markRead) && x.recipientUserId === userId);
        if (n) {
          n.isRead = true;
          fwSaveDB(live);
          render();
        }
      });
    });
  }

  document.querySelectorAll(".filter-btn").forEach((btn) => {
    btn.addEventListener("click", () => {
      document.querySelectorAll(".filter-btn").forEach((b) => {
        b.classList.remove("btn-dark", "active");
        b.classList.add("btn-outline-secondary");
      });
      btn.classList.remove("btn-outline-secondary");
      btn.classList.add("btn-dark", "active");
      activeFilter = btn.dataset.filter;
      render();
    });
  });

  document.getElementById("mark-all-read-btn").addEventListener("click", () => {
    const live = fwLoadDB();
    let changed = 0;
    live.notifications.forEach((n) => {
      if (n.recipientUserId === userId && !n.isRead) {
        n.isRead = true;
        changed++;
      }
    });
    fwSaveDB(live);
    fwToast(changed ? `Marked ${changed} notification(s) as read.` : "All notifications are already read.", "success");
    render();
  });

  render();
});
