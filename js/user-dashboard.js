/* User Wellness Score Dashboard & Score History */

document.addEventListener("DOMContentLoaded", () => {
  const ctx = fwRequireAuth(["USER"]);
  if (!ctx) return;

  function render() {
    const db = fwLoadDB();
    const user = fwGetUser(db, ctx.user.userId);
    fwRenderSidebar("user-dashboard", user, db);

    document.getElementById("dashboard-subtitle").textContent =
      `Welcome back, ${user.fullName} — review your 4-component wellness score, risks & goals.`;

    // Unread notification banner
    const unread = db.notifications.filter((n) => n.recipientUserId === user.userId && !n.isRead);
    const banner = document.getElementById("unread-banner");
    if (unread.length > 0) {
      const hasBudget = unread.some((n) => n.title === "Budget Exceeded");
      banner.innerHTML = `
        <div class="alert ${hasBudget ? "alert-danger" : "alert-info"} d-flex flex-wrap justify-content-between align-items-center gap-2 mb-4 anim-fade-up">
          <div>
            <i class="bi ${hasBudget ? "bi-exclamation-triangle-fill" : "bi-bell-fill"} me-2"></i>
            You have <strong>${unread.length}</strong> unread notification(s)${hasBudget ? " including a <strong>Budget Exceeded</strong> alert!" : "."}
          </div>
          <a href="notifications.html" class="btn btn-sm ${hasBudget ? "btn-danger" : "btn-primary"}">View Inbox</a>
        </div>`;
    } else {
      banner.innerHTML = "";
    }

    // If user has no financial data yet, remove stale zero-data snapshots on render for fairness
    if (!fwHasFinancialData(db, user.userId)) {
      const prevCount = db.wellnessScores.length;
      if (prevCount > 0) {
        const staleIds = new Set(db.wellnessScores.filter((s) => s.userId === user.userId).map((s) => s.scoreId));
        if (staleIds.size > 0) {
          db.wellnessScores = db.wellnessScores.filter((s) => !staleIds.has(s.scoreId));
          db.scoreComponents = db.scoreComponents.filter((c) => !staleIds.has(c.scoreId));
          db.identifiedRisks = db.identifiedRisks.filter((r) => !staleIds.has(r.scoreId));
          fwSaveDB(db);
        }
      }
    }

    // Main dashboard HTML (reused helper from common.js)
    const dashContainer = document.getElementById("dashboard-container");
    dashContainer.innerHTML = fwBuildDashboardHTML(db, user.userId);
    fwAnimateDashboardMetrics(dashContainer);

    // Score history table
    const history = db.wellnessScores
      .filter((s) => s.userId === user.userId)
      .sort((a, b) => b.calculatedAt.localeCompare(a.calculatedAt) || b.scoreId - a.scoreId);

    document.getElementById("history-count").textContent = `${history.length} snapshot(s)`;
    fwPaginateTable(
      "score-history-tbody",
      history,
      (s) => {
        const comps = db.scoreComponents.filter((c) => c.scoreId === s.scoreId);
        const getComp = (name) => comps.find((c) => c.component === name)?.componentScore ?? "—";
        const col = fwScoreColor(s.score);
        return `
          <tr>
            <td class="fw-semibold">#${s.scoreId}</td>
            <td>${fwFmtDate(s.calculatedAt)}</td>
            <td class="fw-bold num-tabular" style="color:${col}">${s.score} / 100</td>
            <td><span class="badge rounded-pill" style="background:${col}22;color:${col}">${fwScoreBand(s.score)}</span></td>
            <td class="num-tabular">${getComp("BUDGETING")}</td>
            <td class="num-tabular">${getComp("DEBT_MANAGEMENT")}</td>
            <td class="num-tabular">${getComp("INSURANCE_COVER")}</td>
            <td class="num-tabular">${getComp("GOAL_PROGRESS")}</td>
          </tr>`;
      },
      {
        pageSize: 5,
        colSpan: 8,
        emptyHTML: "No score snapshots yet.",
        searchPlaceholder: "Search score, band, or date...",
        searchTextFn: (s) => `#${s.scoreId} ${s.score} ${fwScoreBand(s.score)} ${fwFmtDate(s.calculatedAt)}`,
      }
    );

    if (window.AOS) AOS.refreshHard();
  }

  document.getElementById("recalc-score-btn").addEventListener("click", () => {
    const db = fwLoadDB();
    if (!fwHasFinancialData(db, ctx.user.userId)) {
      fwToast(
        "Complete your profile first! Add income, transactions, budget, debts, insurance, goals, or savings before calculating your score.",
        "warning"
      );
      return;
    }
    const row = fwCalculateScore(db, ctx.user.userId);
    fwSaveDB(db);
    fwToast(`Wellness Score recalculated: ${row.score}/100 (${fwScoreBand(row.score)})`, "success");
    render();
  });

  render();
});
