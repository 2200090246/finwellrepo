/* Advisor Portal: Workload KPIs, Atomic Claim, Prioritized Queue, Inspect/Review, Action Plans & Broadcast */

document.addEventListener("DOMContentLoaded", () => {
  const ctx = fwRequireAuth(["ADVISOR"]);
  if (!ctx) return;
  const advisorId = ctx.user.userId;

  const inspectModal = new bootstrap.Modal(document.getElementById("inspectModal"));
  const planModal = new bootstrap.Modal(document.getElementById("planModal"));
  let currentInspectConsultId = null;

  function addPlanItemRow(desc = "", dueDate = "", status = "PENDING") {
    const container = document.getElementById("plan-items-container");
    const row = document.createElement("div");
    row.className = "row g-2 align-items-center plan-item-input-row border rounded-3 p-2 bg-light";
    row.innerHTML = `
      <div class="col-12 col-md-6">
        <input type="text" class="form-control form-control-sm item-desc" placeholder="Action item description..." value="${fwEsc(desc)}" required />
      </div>
      <div class="col-6 col-md-3">
        <input type="date" class="form-control form-control-sm item-due" value="${fwEsc(dueDate || fwToday())}" />
      </div>
      <div class="col-4 col-md-2">
        <select class="form-select form-select-sm item-status">
          <option value="PENDING" ${status === "PENDING" ? "selected" : ""}>PENDING</option>
          <option value="DONE" ${status === "DONE" ? "selected" : ""}>DONE</option>
        </select>
      </div>
      <div class="col-2 col-md-1 text-end">
        <button type="button" class="btn btn-sm btn-outline-danger py-1 px-2 remove-row-btn" title="Remove"><i class="bi bi-x-lg"></i></button>
      </div>`;
    row.querySelector(".remove-row-btn").addEventListener("click", () => row.remove());
    container.appendChild(row);
  }

  document.getElementById("add-plan-item-row").addEventListener("click", () => addPlanItemRow());

  function render() {
    const db = fwLoadDB();
    const advisor = fwGetUser(db, advisorId);
    const cp = fwGetCompanyProfile(db, advisorId);
    const spec = cp?.specialization || "GENERAL";
    const stats = fwGetAdvisorStats(db, advisorId);

    fwRenderSidebar("advisor-dashboard", advisor, db);
    document.getElementById("advisor-subtitle").textContent =
      `Welcome, ${advisor.fullName} (${stats.employeeCode}) — Specialization: ${spec.replace(/_/g, " ")}`;
    document.getElementById("advisor-spec-badge").textContent = spec.replace(/_/g, " ");

    // KPI Cards
    document.getElementById("advisor-kpis").innerHTML = `
      <div class="col-sm-6 col-xl-3" data-aos="fade-up" data-aos-delay="0">
        <div class="kpi-card">
          <div class="d-flex justify-content-between align-items-center mb-2">
            <span class="small text-uppercase fw-bold text-secondary">Assigned</span>
            <span class="kpi-icon badge-soft-info"><i class="bi bi-people"></i></span>
          </div>
          <div class="fs-3 fw-bold num-tabular">${stats.totalAssigned}</div>
          <div class="small text-secondary">Active + completed clients</div>
        </div>
      </div>
      <div class="col-sm-6 col-xl-3" data-aos="fade-up" data-aos-delay="60">
        <div class="kpi-card">
          <div class="d-flex justify-content-between align-items-center mb-2">
            <span class="small text-uppercase fw-bold text-secondary">Not Reviewed</span>
            <span class="kpi-icon badge-soft-warning"><i class="bi bi-hourglass-split"></i></span>
          </div>
          <div class="fs-3 fw-bold text-warning num-tabular">${stats.notReviewedCount}</div>
          <div class="small text-secondary">Reviewed: ${stats.reviewedCount}</div>
        </div>
      </div>
      <div class="col-sm-6 col-xl-3" data-aos="fade-up" data-aos-delay="120">
        <div class="kpi-card">
          <div class="d-flex justify-content-between align-items-center mb-2">
            <span class="small text-uppercase fw-bold text-secondary">Completed</span>
            <span class="kpi-icon badge-soft-success"><i class="bi bi-check2-circle"></i></span>
          </div>
          <div class="fs-3 fw-bold text-success num-tabular">${stats.completedCount}</div>
          <div class="small text-secondary">Closed consultations</div>
        </div>
      </div>
      <div class="col-sm-6 col-xl-3" data-aos="fade-up" data-aos-delay="180">
        <div class="kpi-card">
          <div class="d-flex justify-content-between align-items-center mb-2">
            <span class="small text-uppercase fw-bold text-secondary">Avg Rating</span>
            <span class="kpi-icon badge-soft-purple"><i class="bi bi-star-fill"></i></span>
          </div>
          <div class="fs-3 fw-bold num-tabular">${stats.averageRating !== null ? stats.averageRating + " / 5" : "N/A"}</div>
          <div class="small text-secondary">${stats.feedbackCount} rating(s)</div>
        </div>
      </div>`;

    // Prioritized Assigned Queue: unreviewed first, then lowest wellness score first
    const queue = db.consultations
      .filter((c) => c.advisorId === advisorId && (c.status === "ACCEPTED" || c.status === "COMPLETED"))
      .map((c) => {
        const u = fwGetUser(db, c.userId);
        const sc = fwGetLatestScore(db, c.userId);
        return { ...c, userName: u?.fullName || "Unknown", userEmail: u?.email || "", score: sc ? sc.score : 999 };
      })
      .sort((a, b) => {
        const revA = a.reviewedAt ? 1 : 0;
        const revB = b.reviewedAt ? 1 : 0;
        if (revA !== revB) return revA - revB;
        const compA = a.status === "COMPLETED" ? 1 : 0;
        const compB = b.status === "COMPLETED" ? 1 : 0;
        if (compA !== compB) return compA - compB;
        return a.score - b.score || a.consultationId - b.consultationId;
      });

    const queueEl = document.getElementById("queue-list");
    queueEl.innerHTML = queue.length
      ? queue
          .map((q) => {
            const scoreBadge =
              q.score === 999
                ? `<span class="badge badge-soft-muted">NO SCORE</span>`
                : `<span class="badge rounded-pill px-2 py-1" style="background:${fwScoreColor(q.score)}22;color:${fwScoreColor(q.score)}">Score: ${q.score}</span>`;
            const plan = db.actionPlans.find((p) => p.consultationId === q.consultationId);
            return `
              <div class="consult-card">
                <div class="d-flex flex-wrap justify-content-between align-items-start gap-2 mb-2">
                  <div>
                    <div class="d-flex flex-wrap align-items-center gap-2">
                      <span class="fw-bold">#${q.consultationId} · ${fwEsc(q.userName)}</span>
                      ${scoreBadge}
                      <span class="badge ${q.status === "COMPLETED" ? "badge-soft-success" : "badge-soft-info"}">${q.status}</span>
                      <span class="badge ${q.reviewedAt ? "badge-soft-teal" : "badge-soft-warning"}">${q.reviewedAt ? "REVIEWED" : "NOT REVIEWED"}</span>
                    </div>
                    <div class="small text-secondary mt-1">${fwEsc(q.userEmail)} · Accepted: ${fwFmtDate(q.acceptedAt)}</div>
                  </div>
                  ${
                    q.feedbackRating !== null
                      ? `<span class="small fw-semibold text-warning"><i class="bi bi-star-fill me-1"></i>${q.feedbackRating}/5</span>`
                      : ""
                  }
                </div>
                <p class="small mb-3">${fwEsc(q.description)}</p>
                <div class="d-flex flex-wrap gap-2">
                  <button class="btn btn-outline-primary btn-sm" data-inspect="${q.consultationId}">
                    <i class="bi bi-eye me-1"></i>Inspect Summary${q.reviewedAt ? "" : " & Mark Reviewed"}
                  </button>
                  <button class="btn btn-outline-dark btn-sm" data-plan="${q.consultationId}">
                    <i class="bi bi-clipboard2-plus me-1"></i>${plan ? "Edit Action Plan" : "Create Action Plan"}
                  </button>
                  ${
                    q.status === "ACCEPTED"
                      ? `<button class="btn btn-success btn-sm" data-complete="${q.consultationId}">
                          <i class="bi bi-check2-circle me-1"></i>Mark Completed
                         </button>`
                      : ""
                  }
                </div>
              </div>`;
          })
          .join("")
      : `<div class="text-center text-secondary py-5"><i class="bi bi-inbox fs-2 d-block mb-2"></i>No consultations assigned yet. Check <strong>Open Requests</strong> to claim one!</div>`;

    // Open requests matching specialization
    const openReqs = db.consultations
      .filter((c) => c.status === "REQUESTED" && c.specialization === spec)
      .map((c) => {
        const u = fwGetUser(db, c.userId);
        const sc = fwGetLatestScore(db, c.userId);
        return { ...c, userName: u?.fullName || "Unknown", score: sc ? sc.score : null };
      })
      .sort((a, b) => (a.score ?? 999) - (b.score ?? 999) || a.consultationId - b.consultationId);

    document.getElementById("open-req-count").textContent = openReqs.length;
    const openEl = document.getElementById("open-requests-list");
    openEl.innerHTML = openReqs.length
      ? openReqs
          .map((r) => `
            <div class="consult-card d-flex flex-wrap justify-content-between align-items-center gap-3">
              <div>
                <div class="d-flex flex-wrap align-items-center gap-2 mb-1">
                  <span class="fw-bold">#${r.consultationId} · ${fwEsc(r.userName)}</span>
                  <span class="badge ${r.score !== null ? "" : "badge-soft-muted"}" ${r.score !== null ? `style="background:${fwScoreColor(r.score)}22;color:${fwScoreColor(r.score)}"` : ""}>
                    Score: ${r.score !== null ? r.score : "N/A"}
                  </span>
                  <span class="badge badge-soft-warning">REQUESTED</span>
                </div>
                <p class="small mb-1">${fwEsc(r.description)}</p>
                <div class="small text-secondary">Requested: ${fwFmtDate(r.requestedAt)}</div>
              </div>
              <button class="btn btn-teal btn-sm" data-accept="${r.consultationId}">
                <i class="bi bi-lock-fill me-1"></i>Accept &amp; Claim
              </button>
            </div>`)
          .join("")
      : `<div class="text-center text-secondary py-5"><i class="bi bi-check2-all fs-2 d-block mb-2 text-success"></i>No open requests waiting for ${fwEsc(spec.replace(/_/g, " "))}.</div>`;

    // Broadcast recipient summary
    const uniqueUserIds = [...new Set(queue.map((q) => q.userId))];
    document.getElementById("bc-recipient-info").textContent =
      `Will reach ${uniqueUserIds.length} unique assigned user(s).`;

    // Bind Accept (Atomic Claim Lock against live localStorage)
    document.querySelectorAll("[data-accept]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const cid = Number(btn.dataset.accept);
        const live = fwLoadDB();
        const c = live.consultations.find((x) => x.consultationId === cid);
        if (!c) {
          fwToast("Consultation request not found.", "error");
          render();
          return;
        }
        if (c.specialization !== spec) {
          fwToast("Specialization mismatch — cannot claim this request.", "error");
          return;
        }
        if (c.status !== "REQUESTED" || c.advisorId !== null) {
          fwToast("Already accepted by another advisor! Queue refreshed.", "warning");
          render();
          return;
        }
        c.status = "ACCEPTED";
        c.advisorId = advisorId;
        c.acceptedAt = fwNowISO();
        fwAddAudit(live, advisorId, "CONSULTATION_ACCEPTED", "consultation_requests", cid);
        fwAddNotification(
          live,
          c.userId,
          advisorId,
          "REQUEST_UPDATE",
          "Consultation Accepted",
          `Advisor ${advisor.fullName} has accepted your ${spec} consultation request #${cid}.`
        );
        fwSaveDB(live);
        fwToast(`Request #${cid} accepted and locked to you!`, "success");
        render();
      });
    });

    // Bind Inspect modal
    document.querySelectorAll("[data-inspect]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const cid = Number(btn.dataset.inspect);
        const live = fwLoadDB();
        const c = live.consultations.find((x) => x.consultationId === cid && x.advisorId === advisorId);
        if (!c) return;
        const u = fwGetUser(live, c.userId);
        currentInspectConsultId = cid;
        document.getElementById("inspect-modal-title").textContent = `Financial Summary — ${u?.fullName || "User"}`;
        document.getElementById("inspect-modal-sub").textContent = `Consultation #${cid} · ${c.specialization} · Status: ${c.status}`;
        const inspectBody = document.getElementById("inspect-modal-body");
        inspectBody.innerHTML = fwBuildDashboardHTML(live, c.userId);
        const markBtn = document.getElementById("mark-reviewed-btn");
        markBtn.disabled = Boolean(c.reviewedAt);
        markBtn.innerHTML = c.reviewedAt
          ? `<i class="bi bi-check2-all me-1"></i>Already Reviewed`
          : `<i class="bi bi-check2-all me-1"></i>Mark Consultation as Reviewed`;
        inspectModal.show();
        setTimeout(() => fwAnimateDashboardMetrics(inspectBody), 120);
      });
    });

    // Bind Action Plan modal
    document.querySelectorAll("[data-plan]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const cid = Number(btn.dataset.plan);
        const live = fwLoadDB();
        const c = live.consultations.find((x) => x.consultationId === cid && x.advisorId === advisorId);
        if (!c) return;
        const u = fwGetUser(live, c.userId);
        const existingPlan = live.actionPlans.find((p) => p.consultationId === cid);
        const existingItems = existingPlan ? live.actionPlanItems.filter((i) => i.planId === existingPlan.planId) : [];

        document.getElementById("plan-consult-id").value = cid;
        document.getElementById("plan-modal-sub").textContent = `For ${u?.fullName || "User"} — Consultation #${cid}`;
        document.getElementById("plan-recs").value = existingPlan?.recommendations || "";
        document.getElementById("plan-items-container").innerHTML = "";
        if (existingItems.length) {
          existingItems.forEach((it) => addPlanItemRow(it.description, it.dueDate, it.status));
        } else {
          addPlanItemRow("", fwToday(), "PENDING");
        }
        planModal.show();
      });
    });

    // Bind Complete Consultation
    document.querySelectorAll("[data-complete]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const cid = Number(btn.dataset.complete);
        if (!confirm(`Mark consultation #${cid} as COMPLETED? The user will then be able to submit feedback.`)) return;
        const live = fwLoadDB();
        const c = live.consultations.find((x) => x.consultationId === cid && x.advisorId === advisorId);
        if (!c || c.status !== "ACCEPTED") return;
        c.status = "COMPLETED";
        c.completedAt = fwNowISO();
        if (!c.reviewedAt) c.reviewedAt = fwNowISO();
        fwAddAudit(live, advisorId, "CONSULTATION_COMPLETED", "consultation_requests", cid);
        fwAddNotification(
          live,
          c.userId,
          advisorId,
          "REQUEST_UPDATE",
          "Consultation Completed",
          `Your consultation #${cid} has been marked COMPLETED by ${advisor.fullName}. Please share your feedback rating!`
        );
        fwSaveDB(live);
        fwToast(`Consultation #${cid} marked COMPLETED!`, "success");
        render();
      });
    });

    if (window.AOS) AOS.refreshHard();
  }

  // Mark reviewed click
  document.getElementById("mark-reviewed-btn").addEventListener("click", () => {
    if (!currentInspectConsultId) return;
    const live = fwLoadDB();
    const c = live.consultations.find((x) => x.consultationId === currentInspectConsultId && x.advisorId === advisorId);
    if (!c) return;
    c.reviewedAt = fwNowISO();
    fwAddAudit(live, advisorId, "CONSULTATION_REVIEWED", "consultation_requests", c.consultationId);
    fwAddNotification(
      live,
      c.userId,
      advisorId,
      "REQUEST_UPDATE",
      "Profile Reviewed",
      `Your advisor has reviewed your financial summary for consultation #${c.consultationId}.`
    );
    fwSaveDB(live);
    inspectModal.hide();
    fwToast(`Consultation #${c.consultationId} marked as REVIEWED.`, "success");
    render();
  });

  // Save action plan submit
  document.getElementById("plan-form").addEventListener("submit", (e) => {
    e.preventDefault();
    const live = fwLoadDB();
    const cid = Number(document.getElementById("plan-consult-id").value);
    const c = live.consultations.find((x) => x.consultationId === cid && x.advisorId === advisorId);
    if (!c) return;
    const recommendations = document.getElementById("plan-recs").value.trim();

    let plan = live.actionPlans.find((p) => p.consultationId === cid);
    if (!plan) {
      plan = { planId: fwNextId(live, "actionPlans"), consultationId: cid, recommendations, status: "ACTIVE" };
      live.actionPlans.push(plan);
    } else {
      plan.recommendations = recommendations;
      live.actionPlanItems = live.actionPlanItems.filter((i) => i.planId !== plan.planId);
    }

    const rows = document.querySelectorAll(".plan-item-input-row");
    rows.forEach((r) => {
      const desc = r.querySelector(".item-desc").value.trim();
      if (!desc) return;
      live.actionPlanItems.push({
        itemId: fwNextId(live, "actionPlanItems"),
        planId: plan.planId,
        description: desc,
        dueDate: r.querySelector(".item-due").value || null,
        status: r.querySelector(".item-status").value,
      });
    });

    fwAddAudit(live, advisorId, "ACTION_PLAN_SAVED", "action_plans", plan.planId);
    fwAddNotification(
      live,
      c.userId,
      advisorId,
      "REQUEST_UPDATE",
      "Action Plan Updated",
      `A new or updated Action Plan is ready for your consultation #${cid}.`
    );
    fwSaveDB(live);
    planModal.hide();
    fwToast(`Action Plan saved for consultation #${cid}!`, "success");
    render();
  });

  // Broadcast tips submit
  document.getElementById("broadcast-form").addEventListener("submit", (e) => {
    e.preventDefault();
    const live = fwLoadDB();
    const title = document.getElementById("bc-title").value.trim();
    const message = document.getElementById("bc-message").value.trim();
    const uniqueRecipients = [
      ...new Set(
        live.consultations
          .filter((c) => c.advisorId === advisorId && (c.status === "ACCEPTED" || c.status === "COMPLETED"))
          .map((c) => c.userId)
      ),
    ];

    if (!uniqueRecipients.length) {
      fwToast("You have no assigned users to broadcast to yet.", "warning");
      return;
    }

    const broadcastGroupId = Date.now();
    uniqueRecipients.forEach((uid) => {
      fwAddNotification(live, uid, advisorId, "ADVISOR_BROADCAST", title, message, broadcastGroupId);
    });
    fwAddAudit(live, advisorId, "ADVISOR_BROADCAST_SENT", "notifications", broadcastGroupId);
    fwSaveDB(live);

    document.getElementById("broadcast-form").reset();
    fwToast(`Broadcast sent to ${uniqueRecipients.length} assigned user(s)!`, "success");
    render();
  });

  render();
});
