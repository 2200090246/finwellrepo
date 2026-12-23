/* Shared UI helpers: auth guard, sidebar renderer, toasts, formatters, AOS init */

function fwEsc(str) {
  if (str === null || str === undefined) return "";
  return String(str).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
}

function fwMoney(n) {
  return "Rs. " + Number(n || 0).toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}

function fwFmtDate(iso) {
  if (!iso) return "—";
  return new Date(iso).toLocaleString("en-IN", { dateStyle: "medium", timeStyle: "short" });
}

function fwScoreColor(score) {
  if (score >= 80) return "#059669";
  if (score >= 60) return "#0d9488";
  if (score >= 40) return "#d97706";
  return "#dc2626";
}

function fwScoreBand(score) {
  if (score >= 80) return "EXCELLENT";
  if (score >= 60) return "GOOD";
  if (score >= 40) return "FAIR";
  return "CRITICAL";
}

function fwToast(msg, type = "info") {
  let wrap = document.getElementById("fw-toast-wrap");
  if (!wrap) {
    wrap = document.createElement("div");
    wrap.id = "fw-toast-wrap";
    wrap.className = "fw-toast-wrap";
    document.body.appendChild(wrap);
  }
  const el = document.createElement("div");
  el.className = `fw-toast ${type}`;
  el.textContent = msg;
  wrap.appendChild(el);
  setTimeout(() => el.remove(), 3800);
}

function fwRequireAuth(allowedRoles = null) {
  const db = fwLoadDB();
  const uid = fwGetSession();
  const user = uid ? fwGetUser(db, uid) : null;
  if (!user || user.status !== "ACTIVE") {
    fwSetSession(null);
    window.location.href = "login.html";
    return null;
  }
  if (allowedRoles && !allowedRoles.includes(user.role)) {
    const dest = user.role === "ADMIN" ? "admin-dashboard.html" : user.role === "ADVISOR" ? "advisor-dashboard.html" : "user-dashboard.html";
    window.location.href = dest;
    return null;
  }
  return { db, user };
}

function fwRenderSidebar(activePage, user, db) {
  const slot = document.getElementById("fw-sidebar-slot");
  if (!slot) return;
  const unread = db.notifications.filter((n) => n.recipientUserId === user.userId && !n.isRead).length;

  let links = [];
  if (user.role === "USER") {
    links = [
      { id: "user-dashboard", href: "user-dashboard.html", icon: "bi-speedometer2", label: "Dashboard" },
      { id: "user-finances", href: "user-finances.html", icon: "bi-wallet2", label: "Financial Data" },
      { id: "user-consultations", href: "user-consultations.html", icon: "bi-person-check", label: "Advisors & Plans" },
      { id: "notifications", href: "notifications.html", icon: "bi-bell", label: "Notifications", badge: unread },
      { id: "change-password", href: "change-password.html", icon: "bi-shield-lock", label: "Change Password" },
    ];
  } else if (user.role === "ADVISOR") {
    links = [
      { id: "advisor-dashboard", href: "advisor-dashboard.html", icon: "bi-kanban", label: "Advisor Portal" },
      { id: "notifications", href: "notifications.html", icon: "bi-bell", label: "Notifications", badge: unread },
      { id: "change-password", href: "change-password.html", icon: "bi-shield-lock", label: "Change Password" },
    ];
  } else {
    links = [
      { id: "admin-dashboard", href: "admin-dashboard.html", icon: "bi-shield-check", label: "Admin Console" },
      { id: "change-password", href: "change-password.html", icon: "bi-shield-lock", label: "Change Password" },
    ];
  }

  const navItemsHTML = links
    .map(
      (l) => `
    <a href="${l.href}" class="fw-nav-link ${activePage === l.id ? "active" : ""}">
      <span class="fw-nav-left"><i class="bi ${l.icon}"></i><span>${l.label}</span></span>
      ${l.badge > 0 ? `<span class="badge rounded-pill bg-danger">${l.badge}</span>` : ""}
    </a>`
    )
    .join("");

  const userInitial = fwEsc(user.fullName.charAt(0).toUpperCase());
  const footerHTML = `
    <div class="fw-sidebar-footer">
      <div class="d-flex align-items-center gap-2 mb-3 px-1">
        <div class="fw-avatar">${userInitial}</div>
        <div class="overflow-hidden">
          <div class="text-white fw-semibold small text-truncate">${fwEsc(user.fullName)}</div>
          <div class="text-secondary small text-truncate" style="font-size:.73rem">${fwEsc(user.email)}</div>
        </div>
      </div>
      <button type="button" class="btn btn-outline-light btn-sm w-100 fw-logout-btn">
        <i class="bi bi-box-arrow-right me-1"></i> Logout
      </button>
    </div>`;

  slot.innerHTML = `
    <!-- Desktop Sidebar -->
    <aside class="fw-sidebar d-none d-lg-flex">
      <a class="fw-sidebar-brand" href="index.html">
        <span class="fw-brand-mark sm">FW</span>
        <div>
          <div class="fw-bold fs-5 lh-1">FinWell</div>
          <div class="fw-sidebar-role mt-1">${user.role} PORTAL</div>
        </div>
      </a>
      <nav class="fw-nav">${navItemsHTML}</nav>
      ${footerHTML}
    </aside>

    <!-- Mobile Sticky Top Bar -->
    <div class="fw-mobile-bar d-flex d-lg-none justify-content-between align-items-center">
      <a class="d-flex align-items-center gap-2 text-decoration-none text-white" href="index.html">
        <span class="fw-brand-mark sm">FW</span>
        <div>
          <div class="fw-bold lh-1">FinWell</div>
          <div class="fw-sidebar-role" style="font-size:.6rem">${user.role} PORTAL</div>
        </div>
      </a>
      <div class="d-flex align-items-center gap-2">
        ${
          user.role !== "ADMIN"
            ? `<a href="notifications.html" class="btn btn-sm btn-outline-light position-relative py-1 px-2" aria-label="Notifications">
                <i class="bi bi-bell"></i>
                ${unread > 0 ? `<span class="position-absolute top-0 start-100 translate-middle badge rounded-pill bg-danger" style="font-size:.62rem">${unread}</span>` : ""}
              </a>`
            : ""
        }
        <button class="btn btn-sm btn-outline-light py-1 px-2" type="button" data-bs-toggle="offcanvas" data-bs-target="#fwMobileDrawer" aria-label="Open menu">
          <i class="bi bi-list fs-5 lh-1"></i>
        </button>
      </div>
    </div>

    <!-- Mobile Offcanvas Drawer -->
    <div class="offcanvas offcanvas-start fw-mobile-drawer d-lg-none" tabindex="-1" id="fwMobileDrawer" aria-labelledby="fwMobileDrawerLabel">
      <div class="offcanvas-header border-bottom border-secondary border-opacity-25">
        <a class="d-flex align-items-center gap-2 text-decoration-none text-white" href="index.html" id="fwMobileDrawerLabel">
          <span class="fw-brand-mark sm">FW</span>
          <div>
            <div class="fw-bold lh-1">FinWell</div>
            <div class="fw-sidebar-role" style="font-size:.62rem">${user.role} PORTAL</div>
          </div>
        </a>
        <button type="button" class="btn-close btn-close-white" data-bs-dismiss="offcanvas" aria-label="Close"></button>
      </div>
      <div class="offcanvas-body d-flex flex-column">
        <nav class="fw-nav">${navItemsHTML}</nav>
        ${footerHTML}
      </div>
    </div>`;

  slot.querySelectorAll(".fw-logout-btn").forEach((btn) => {
    btn.addEventListener("click", () => {
      fwSetSession(null);
      window.location.href = "login.html";
    });
  });
}

function fwBuildDashboardHTML(db, userId) {
  const user = fwGetUser(db, userId);
  const txs = db.transactions.filter((t) => t.userId === userId);
  const totalIncome = txs.filter((t) => fwGetCategory(t.categoryId)?.type === "INCOME").reduce((s, t) => s + Number(t.amount), 0);
  const totalExpenses = txs.filter((t) => fwGetCategory(t.categoryId)?.type === "EXPENSE").reduce((s, t) => s + Number(t.amount), 0);
  const totalEmi = db.debts.filter((d) => d.userId === userId).reduce((s, d) => s + Number(d.monthlyPayment), 0);
  const totalCov = db.policies.filter((p) => p.userId === userId).reduce((s, p) => s + Number(p.coverageAmount), 0);
  const totalSav = db.savings.filter((s) => s.userId === userId).reduce((s, x) => s + Number(x.amount), 0);
  const goals = fwGetGoalProgress(db, userId);
  const latest = fwGetLatestScore(db, userId);
  const comps = latest ? db.scoreComponents.filter((c) => c.scoreId === latest.scoreId) : [];
  const risks = latest
    ? db.identifiedRisks
        .filter((r) => r.scoreId === latest.scoreId)
        .map((r) => ({ ...r, ...FW_RISK_TYPES.find((rt) => rt.riskTypeId === r.riskTypeId) }))
        .sort((a, b) => ({ HIGH: 1, MEDIUM: 2, LOW: 3 }[a.severity] - { HIGH: 1, MEDIUM: 2, LOW: 3 }[b.severity]))
    : [];

  const activeGoals = goals.filter((g) => g.status !== "CANCELLED");
  const achievedCount = goals.filter((g) => g.status === "ACHIEVED").length;
  const inProgressCount = goals.filter((g) => g.status === "IN_PROGRESS").length;
  const cancelledCount = goals.filter((g) => g.status === "CANCELLED").length;
  const totalGoalTarget = activeGoals.reduce((s, g) => s + Number(g.targetAmount), 0);
  const totalGoalSaved = activeGoals.reduce(
    (s, g) => s + (g.status === "ACHIEVED" ? Number(g.targetAmount) : Math.min(Number(g.savedAmount), Number(g.targetAmount))),
    0
  );
  const totalGoalRemaining = Math.max(0, totalGoalTarget - totalGoalSaved);
  const overallGoalPct = totalGoalTarget > 0 ? Math.min(100, Math.round((totalGoalSaved / totalGoalTarget) * 100)) : 0;
  const goalCirc = 2 * Math.PI * 38;
  const goalOffset = goalCirc - (overallGoalPct / 100) * goalCirc;
  const goalCol = fwScoreColor(overallGoalPct);

  const hasData = fwHasFinancialData(db, userId);
  const val = latest ? latest.score : 0;
  const col = latest ? fwScoreColor(val) : "#94a3b8";
  const circ = 2 * Math.PI * 74;
  const offset = circ - (val / 100) * circ;

  return `
    <div class="row g-3 mb-4">
      <div class="col-sm-6 col-xl-3" data-aos="fade-up" data-aos-delay="0">
        <div class="kpi-card">
          <div class="d-flex justify-content-between align-items-center mb-2">
            <span class="small text-uppercase fw-bold text-secondary">Total Income</span>
            <span class="kpi-icon badge-soft-success"><i class="bi bi-arrow-down-left"></i></span>
          </div>
          <div class="fs-4 fw-bold text-success num-tabular">${fwMoney(totalIncome)}</div>
          <div class="small text-secondary mt-1">All recorded income</div>
        </div>
      </div>
      <div class="col-sm-6 col-xl-3" data-aos="fade-up" data-aos-delay="60">
        <div class="kpi-card">
          <div class="d-flex justify-content-between align-items-center mb-2">
            <span class="small text-uppercase fw-bold text-secondary">Total Expenses</span>
            <span class="kpi-icon badge-soft-danger"><i class="bi bi-arrow-up-right"></i></span>
          </div>
          <div class="fs-4 fw-bold text-danger num-tabular">${fwMoney(totalExpenses)}</div>
          <div class="small text-secondary mt-1">Surplus: ${fwMoney(totalIncome - totalExpenses)}</div>
        </div>
      </div>
      <div class="col-sm-6 col-xl-3" data-aos="fade-up" data-aos-delay="120">
        <div class="kpi-card">
          <div class="d-flex justify-content-between align-items-center mb-2">
            <span class="small text-uppercase fw-bold text-secondary">Monthly EMIs</span>
            <span class="kpi-icon badge-soft-warning"><i class="bi bi-bank"></i></span>
          </div>
          <div class="fs-4 fw-bold num-tabular">${fwMoney(totalEmi)}</div>
          <div class="small text-secondary mt-1">${db.debts.filter((d) => d.userId === userId).length} active loan(s)</div>
        </div>
      </div>
      <div class="col-sm-6 col-xl-3" data-aos="fade-up" data-aos-delay="180">
        <div class="kpi-card">
          <div class="d-flex justify-content-between align-items-center mb-2">
            <span class="small text-uppercase fw-bold text-secondary">Insurance Cover</span>
            <span class="kpi-icon badge-soft-info"><i class="bi bi-shield-plus"></i></span>
          </div>
          <div class="fs-4 fw-bold text-primary num-tabular">${fwMoney(totalCov)}</div>
          <div class="small text-secondary mt-1">Savings: ${fwMoney(totalSav)}</div>
        </div>
      </div>
    </div>

    <div class="fw-card p-4 mb-4" data-aos="zoom-in">
      <div class="d-flex flex-wrap justify-content-between align-items-center gap-2 mb-3">
        <h5 class="fw-bold mb-0"><i class="bi bi-heart-pulse text-teal me-2"></i>Wellness Score — ${fwEsc(user?.fullName || "")}</h5>
        ${
          !hasData
            ? `<span class="badge badge-soft-warning rounded-pill px-3 py-2">COMPLETE PROFILE FIRST</span>`
            : latest
              ? `<span class="badge rounded-pill px-3 py-2" style="background:${col}22;color:${col}">${fwScoreBand(val)}</span>`
              : `<span class="badge badge-soft-muted">NOT CALCULATED</span>`
        }
      </div>
      ${
        !hasData
          ? `<div class="row align-items-center g-4 py-2">
              <div class="col-md-4 text-center">
                <div class="fw-gauge-box">
                  <svg class="fw-gauge-svg" viewBox="0 0 185 185">
                    <circle class="fw-gauge-track" cx="92.5" cy="92.5" r="74" stroke-dasharray="10 8"></circle>
                  </svg>
                  <div class="fw-gauge-center">
                    <div class="fw-gauge-num text-secondary">--</div>
                    <div class="small text-secondary fw-semibold">NO DATA YET</div>
                  </div>
                </div>
              </div>
              <div class="col-md-8 text-center text-md-start">
                <h5 class="fw-bold mb-2">Complete Your Profile First</h5>
                <p class="text-secondary small mb-3" style="max-width:520px">
                  We don't assign a score until you enter your financial details. Add your monthly income, transactions, budgets, loans, insurance, goals, or savings to unlock your animated 0–100 Wellness Score ring.
                </p>
                <a href="user-finances.html" class="btn btn-teal btn-sm px-4">
                  <i class="bi bi-plus-circle me-1"></i>Enter Financial Details
                </a>
              </div>
            </div>`
          : latest
            ? `<div class="row align-items-center g-4">
                <div class="col-md-4 text-center">
                  <div class="fw-gauge-box">
                    <svg class="fw-gauge-svg" viewBox="0 0 185 185">
                      <circle class="fw-gauge-track" cx="92.5" cy="92.5" r="74"></circle>
                      <circle class="fw-gauge-fill" cx="92.5" cy="92.5" r="74" stroke="${col}"
                        stroke-dasharray="${circ}" stroke-dashoffset="${circ}" data-target-offset="${offset}"></circle>
                    </svg>
                    <div class="fw-gauge-center">
                      <div class="fw-gauge-num" style="color:${col}" data-count-to="${val}">0</div>
                      <div class="small text-secondary fw-semibold">OUT OF 100</div>
                    </div>
                  </div>
                  <div class="small text-secondary mt-2">Updated: ${fwFmtDate(latest.calculatedAt)}</div>
                </div>
                <div class="col-md-8">
                  <div class="d-flex flex-column gap-3">
                    ${comps
                      .map(
                        (c) => `
                      <div>
                        <div class="d-flex justify-content-between small fw-semibold mb-1">
                          <span>${fwEsc(c.component.replace(/_/g, " "))}</span>
                          <span style="color:${fwScoreColor(c.componentScore)}">${c.componentScore} / 100</span>
                        </div>
                        <div class="fw-bar-track">
                          <div class="fw-bar-fill" style="width:0%;background:${fwScoreColor(c.componentScore)}" data-target-width="${c.componentScore}%"></div>
                        </div>
                      </div>`
                      )
                      .join("")}
                  </div>
                </div>
              </div>`
            : `<div class="text-center text-secondary py-4">No wellness score calculated yet. Click <strong>Calculate / Refresh Score</strong> above!</div>`
      }
    </div>

    <div class="row g-4">
      <div class="col-lg-6" data-aos="fade-right">
        <div class="fw-card p-4 h-100">
          <h6 class="fw-bold mb-3"><i class="bi bi-exclamation-triangle text-warning me-2"></i>Identified Financial Risks (${hasData ? risks.length : 0})</h6>
          ${
            !hasData
              ? `<div class="text-center text-secondary py-4"><i class="bi bi-info-circle fs-3 d-block mb-1"></i>Risks will be identified after you enter your financial details and calculate your score.</div>`
              : risks.length
              ? `<div class="d-flex flex-column gap-2">${risks
                  .map(
                    (r) => `
                  <div class="risk-card">
                    <span class="badge ${r.severity === "HIGH" ? "badge-soft-danger" : r.severity === "MEDIUM" ? "badge-soft-warning" : "badge-soft-info"}">${r.severity}</span>
                    <div>
                      <div class="fw-bold small">${fwEsc(r.name)}</div>
                      <div class="small text-secondary">${fwEsc(r.recommendationText)}</div>
                    </div>
                  </div>`
                  )
                  .join("")}</div>`
              : `<div class="text-center text-success py-4"><i class="bi bi-check-circle fs-3 d-block mb-1"></i>No risks detected! Excellent financial health.</div>`
          }
        </div>
      </div>

      <div class="col-lg-6" data-aos="fade-left">
        <div class="fw-card p-4 h-100">
          <div class="d-flex flex-wrap justify-content-between align-items-center gap-2 mb-3">
            <h6 class="fw-bold mb-0"><i class="bi bi-bar-chart-line text-primary me-2"></i>Goal Tracking &amp; Statistics (${goals.length})</h6>
            ${
              goals.length
                ? `<div class="d-flex flex-wrap gap-1">
                    <span class="badge badge-soft-info">${inProgressCount} Active</span>
                    <span class="badge badge-soft-success">${achievedCount} Done</span>
                    ${cancelledCount > 0 ? `<span class="badge badge-soft-muted">${cancelledCount} Cancelled</span>` : ""}
                  </div>`
                : ""
            }
          </div>
          ${
            goals.length
              ? `<div class="goal-stats-summary mb-3">
                  <div class="goal-mini-ring-wrap">
                    <svg class="goal-mini-svg" viewBox="0 0 96 96">
                      <circle class="goal-mini-track" cx="48" cy="48" r="38"></circle>
                      <circle class="fw-gauge-fill goal-mini-fill" cx="48" cy="48" r="38" stroke="${goalCol}"
                        stroke-dasharray="${goalCirc}" stroke-dashoffset="${goalCirc}" data-target-offset="${goalOffset}"></circle>
                    </svg>
                    <div class="fw-gauge-center">
                      <span class="fw-gauge-num fs-5" style="color:${goalCol}" data-count-to="${overallGoalPct}" data-count-suffix="%">0%</span>
                      <span class="text-secondary" style="font-size:.6rem;font-weight:700">SAVED</span>
                    </div>
                  </div>
                  <div class="row g-2 flex-grow-1">
                    <div class="col-6">
                      <div class="goal-stat-tile">
                        <div class="goal-stat-label">Active Target</div>
                        <div class="goal-stat-val num-tabular">${fwMoney(totalGoalTarget)}</div>
                      </div>
                    </div>
                    <div class="col-6">
                      <div class="goal-stat-tile">
                        <div class="goal-stat-label">Saved So Far</div>
                        <div class="goal-stat-val text-success num-tabular">${fwMoney(totalGoalSaved)}</div>
                      </div>
                    </div>
                    <div class="col-6">
                      <div class="goal-stat-tile">
                        <div class="goal-stat-label">Remaining</div>
                        <div class="goal-stat-val text-warning num-tabular">${fwMoney(totalGoalRemaining)}</div>
                      </div>
                    </div>
                    <div class="col-6">
                      <div class="goal-stat-tile">
                        <div class="goal-stat-label">Total Goals</div>
                        <div class="goal-stat-val num-tabular">${activeGoals.length} active / ${goals.length} total</div>
                      </div>
                    </div>
                  </div>
                </div>
                <div class="d-flex flex-column gap-3">${goals
                  .map((g) => {
                    const label = g.customLabel ? `${g.goalType} (${g.customLabel})` : g.goalType;
                    const displayPct = g.status === "ACHIEVED" ? 100 : g.progressPercent;
                    const remaining = g.status === "ACHIEVED" || g.status === "CANCELLED"
                      ? 0
                      : Math.max(0, Number(g.targetAmount) - Number(g.savedAmount));
                    const barColor = g.status === "CANCELLED" ? "#94a3b8" : displayPct >= 80 ? "#059669" : "#0d9488";
                    return `
                    <div>
                      <div class="d-flex flex-wrap justify-content-between small fw-semibold mb-1 gap-1">
                        <span>#${g.goalId} ${fwEsc(label)} <span class="badge ${g.status === "ACHIEVED" ? "badge-soft-success" : g.status === "CANCELLED" ? "badge-soft-muted" : "badge-soft-info"}">${g.status}</span></span>
                        <span class="num-tabular">${fwMoney(g.savedAmount)} / ${fwMoney(g.targetAmount)} (${displayPct}%)</span>
                      </div>
                      <div class="fw-bar-track">
                        <div class="fw-bar-fill" style="width:0%;background:${barColor}" data-target-width="${displayPct}%"></div>
                      </div>
                      <div class="d-flex flex-wrap justify-content-between small text-secondary mt-1 gap-1">
                        <span>Target: ${fwEsc(g.targetDate)}</span>
                        <span class="num-tabular">${g.status === "ACHIEVED" ? "Goal completed!" : g.status === "CANCELLED" ? "Excluded from stats" : `Left: ${fwMoney(remaining)}`}</span>
                      </div>
                    </div>`;
                  })
                  .join("")}</div>`
              : `<div class="text-center text-secondary py-4"><i class="bi bi-pie-chart fs-3 d-block mb-1"></i>No financial goals added yet. Add a goal to see live completion statistics!</div>`
          }
        </div>
      </div>
    </div>`;
}

function fwAnimateDashboardMetrics(root = document) {
  requestAnimationFrame(() => {
    requestAnimationFrame(() => {
      root.querySelectorAll(".fw-gauge-fill[data-target-offset]").forEach((circle) => {
        circle.style.strokeDashoffset = circle.dataset.targetOffset;
      });
      root.querySelectorAll(".fw-bar-fill[data-target-width]").forEach((bar) => {
        bar.style.width = bar.dataset.targetWidth;
      });
      root.querySelectorAll(".fw-gauge-num[data-count-to]").forEach((el) => {
        const target = Number(el.dataset.countTo || 0);
        const suffix = el.dataset.countSuffix || "";
        const start = performance.now();
        const duration = 850;
        const tick = (now) => {
          const p = Math.min(1, (now - start) / duration);
          const eased = 1 - Math.pow(1 - p, 3);
          el.textContent = Math.round(eased * target) + suffix;
          if (p < 1) requestAnimationFrame(tick);
        };
        requestAnimationFrame(tick);
      });
    });
  });
}

document.addEventListener("DOMContentLoaded", () => {
  if (window.AOS) {
    AOS.init({ duration: 650, once: true, offset: 40 });
  }
});
