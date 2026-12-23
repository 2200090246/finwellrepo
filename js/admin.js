/* Admin Console: Overview KPIs, Create Advisor, Individual Feedback View, FK-Safe Hard Delete, User Status, Notices & Audit Logs */

document.addEventListener("DOMContentLoaded", () => {
  const ctx = fwRequireAuth(["ADMIN"]);
  if (!ctx) return;
  const adminId = ctx.user.userId;

  document.getElementById("adv-spec").innerHTML = FW_SPECIALIZATIONS.map(
    (s) => `<option value="${s}">${s.replace(/_/g, " ")}</option>`
  ).join("");

  const advFeedbackModal = new bootstrap.Modal(document.getElementById("advFeedbackModal"));
  const deleteAdvisorModal = new bootstrap.Modal(document.getElementById("deleteAdvisorModal"));
  let pendingDeleteAdvisorId = null;

  function renderAuditTable(db) {
    const q = (document.getElementById("audit-search").value || "").trim().toLowerCase();
    const rows = [...db.auditLogs]
      .sort((a, b) => b.logId - a.logId)
      .filter((log) => {
        if (!q) return true;
        const actor = log.actorUserId ? fwGetUser(db, log.actorUserId)?.fullName || "" : "System/Deleted";
        return (
          log.action.toLowerCase().includes(q) ||
          log.entityType.toLowerCase().includes(q) ||
          actor.toLowerCase().includes(q)
        );
      });

    fwPaginateTable(
      "audit-tbody",
      rows,
      (log) => {
        const actor = log.actorUserId ? fwGetUser(db, log.actorUserId) : null;
        return `
          <tr>
            <td class="fw-semibold">#${log.logId}</td>
            <td class="small text-secondary">${fwFmtDate(log.createdAt)}</td>
            <td>${actor ? `${fwEsc(actor.fullName)} <span class="badge badge-soft-muted ms-1">${actor.role}</span>` : `<span class="text-secondary fst-italic">Unlinked / Deleted</span>`}</td>
            <td><span class="badge badge-soft-info">${fwEsc(log.action)}</span></td>
            <td><code>${fwEsc(log.entityType)}</code></td>
            <td class="num-tabular">${log.entityId ?? "—"}</td>
          </tr>`;
      },
      { pageSize: 8, colSpan: 6, emptyHTML: "No matching audit log entries.", searchable: false }
    );
  }

  function bindStatusSelects(selector) {
    document.querySelectorAll(selector).forEach((sel) => {
      sel.addEventListener("change", () => {
        const uid = Number(sel.dataset.advStatus || sel.dataset.userStatus);
        const live = fwLoadDB();
        const u = fwGetUser(live, uid);
        if (!u) return;
        u.status = sel.value;
        fwAddAudit(live, adminId, "USER_STATUS_UPDATED", "users", uid);
        fwSaveDB(live);
        fwToast(`${u.fullName} status updated to ${u.status}.`, "success");
        render();
      });
    });
  }

  function bindAdvisorActionButtons() {
    document.querySelectorAll("[data-view-fb]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const aid = Number(btn.dataset.viewFb);
        const live = fwLoadDB();
        const adv = fwGetUser(live, aid);
        const stats = fwGetAdvisorStats(live, aid);
        const feedbacks = live.consultations
          .filter((c) => c.advisorId === aid && c.feedbackRating !== null)
          .sort((a, b) => b.consultationId - a.consultationId);

        document.getElementById("adv-fb-title").textContent = `User Feedback — ${adv?.fullName || "Advisor"}`;
        document.getElementById("adv-fb-sub").textContent =
          `${stats.employeeCode} · ${stats.specialization} · Average: ${stats.averageRating !== null ? stats.averageRating + "/5" : "N/A"} (${stats.feedbackCount} ratings)`;

        document.getElementById("adv-fb-body").innerHTML = feedbacks.length
          ? feedbacks
              .map((c) => {
                const u = fwGetUser(live, c.userId);
                const stars = "★".repeat(c.feedbackRating) + "☆".repeat(5 - c.feedbackRating);
                return `
                  <div class="consult-card mb-3">
                    <div class="d-flex flex-wrap justify-content-between align-items-center gap-2 mb-2">
                      <div>
                        <span class="fw-bold">Consultation #${c.consultationId}</span>
                        <span class="small text-secondary ms-2">by ${fwEsc(u?.fullName || "Unknown")} (${fwEsc(u?.email || "")})</span>
                      </div>
                      <span class="text-warning fw-bold fs-6">${stars} (${c.feedbackRating}/5)</span>
                    </div>
                    <p class="small mb-1"><strong>User Comment:</strong> ${fwEsc(c.feedbackComment || "(No comment)")}</p>
                    <div class="small text-secondary">Completed: ${fwFmtDate(c.completedAt)}</div>
                  </div>`;
              })
              .join("")
          : `<div class="text-center text-secondary py-5"><i class="bi bi-chat-square fs-2 d-block mb-2"></i>No feedback ratings submitted for this advisor yet.</div>`;

        advFeedbackModal.show();
      });
    });

    document.querySelectorAll("[data-del-adv]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const aid = Number(btn.dataset.delAdv);
        const live = fwLoadDB();
        const adv = fwGetUser(live, aid);
        if (!adv) return;

        pendingDeleteAdvisorId = aid;
        const unreviewedCount = live.consultations.filter((c) => c.advisorId === aid && c.status === "ACCEPTED" && !c.reviewedAt).length;
        const protectedCount = live.consultations.filter(
          (c) => c.advisorId === aid && (c.reviewedAt !== null || c.status === "COMPLETED")
        ).length;

        document.getElementById("del-adv-summary").innerHTML =
          `Delete advisor <strong>${fwEsc(adv.fullName)}</strong> (<code>${fwEsc(adv.email)}</code>)? Unreviewed accepted requests to reopen: <strong>${unreviewedCount}</strong>.`;

        const protWrap = document.getElementById("del-adv-protected-wrap");
        const forceCheck = document.getElementById("del-adv-force-check");
        forceCheck.checked = false;

        if (protectedCount > 0) {
          protWrap.classList.remove("d-none");
          document.getElementById("del-adv-protected-msg").innerHTML =
            `This advisor has <strong>${protectedCount}</strong> reviewed/completed consultation(s). Check the box below to force-delete that history as well.`;
        } else {
          protWrap.classList.add("d-none");
        }
        deleteAdvisorModal.show();
      });
    });
  }

  function render() {
    const db = fwLoadDB();
    const admin = fwGetUser(db, adminId);
    fwRenderSidebar("admin-dashboard", admin, db);

    const advisors = db.users.filter((u) => u.role === "ADVISOR");
    const customers = db.users.filter((u) => u.role === "USER");
    const totalConsults = db.consultations.length;
    const ratedConsults = db.consultations.filter((c) => c.feedbackRating !== null);
    const avgPlatformRating = ratedConsults.length
      ? (ratedConsults.reduce((s, c) => s + Number(c.feedbackRating), 0) / ratedConsults.length).toFixed(2)
      : "N/A";

    // KPI Cards
    document.getElementById("admin-kpis").innerHTML = `
      <div class="col-sm-6 col-xl-3" data-aos="fade-up" data-aos-delay="0">
        <div class="kpi-card">
          <div class="d-flex justify-content-between align-items-center mb-2">
            <span class="small text-uppercase fw-bold text-secondary">Total Users</span>
            <span class="kpi-icon badge-soft-success"><i class="bi bi-people"></i></span>
          </div>
          <div class="fs-3 fw-bold num-tabular">${customers.length}</div>
          <div class="small text-secondary">${customers.filter((u) => u.status === "ACTIVE").length} active</div>
        </div>
      </div>
      <div class="col-sm-6 col-xl-3" data-aos="fade-up" data-aos-delay="60">
        <div class="kpi-card">
          <div class="d-flex justify-content-between align-items-center mb-2">
            <span class="small text-uppercase fw-bold text-secondary">Advisors</span>
            <span class="kpi-icon badge-soft-info"><i class="bi bi-person-badge"></i></span>
          </div>
          <div class="fs-3 fw-bold num-tabular">${advisors.length}</div>
          <div class="small text-secondary">${advisors.filter((a) => a.status === "ACTIVE").length} active</div>
        </div>
      </div>
      <div class="col-sm-6 col-xl-3" data-aos="fade-up" data-aos-delay="120">
        <div class="kpi-card">
          <div class="d-flex justify-content-between align-items-center mb-2">
            <span class="small text-uppercase fw-bold text-secondary">Consultations</span>
            <span class="kpi-icon badge-soft-warning"><i class="bi bi-chat-square-text"></i></span>
          </div>
          <div class="fs-3 fw-bold num-tabular">${totalConsults}</div>
          <div class="small text-secondary">${db.consultations.filter((c) => c.status === "COMPLETED").length} completed</div>
        </div>
      </div>
      <div class="col-sm-6 col-xl-3" data-aos="fade-up" data-aos-delay="180">
        <div class="kpi-card">
          <div class="d-flex justify-content-between align-items-center mb-2">
            <span class="small text-uppercase fw-bold text-secondary">Avg Feedback</span>
            <span class="kpi-icon badge-soft-purple"><i class="bi bi-star-fill"></i></span>
          </div>
          <div class="fs-3 fw-bold num-tabular">${avgPlatformRating}</div>
          <div class="small text-secondary">${ratedConsults.length} rating(s)</div>
        </div>
      </div>`;

    // Advisors Table
    fwPaginateTable(
      "advisors-tbody",
      advisors,
      (a) => {
        const st = fwGetAdvisorStats(db, a.userId);
        return `
          <tr>
            <td>
              <div class="fw-bold">${fwEsc(st.fullName)}</div>
              <div class="small text-secondary">${fwEsc(st.email)}</div>
            </td>
            <td>
              <span class="badge badge-soft-muted">${fwEsc(st.employeeCode)}</span>
              <div class="small text-secondary mt-1">${fwEsc(st.specialization.replace(/_/g, " "))}</div>
            </td>
            <td class="num-tabular">${st.totalAssigned} / ${st.completedCount}</td>
            <td>
              ${st.averageRating !== null ? `<span class="fw-bold text-warning"><i class="bi bi-star-fill"></i> ${st.averageRating}</span> <span class="small text-secondary">(${st.feedbackCount})</span>` : `<span class="small text-secondary">N/A</span>`}
            </td>
            <td>
              <select class="form-select form-select-sm" style="width:auto" data-adv-status="${a.userId}">
                <option value="ACTIVE" ${a.status === "ACTIVE" ? "selected" : ""}>ACTIVE</option>
                <option value="SUSPENDED" ${a.status === "SUSPENDED" ? "selected" : ""}>SUSPENDED</option>
                <option value="INACTIVE" ${a.status === "INACTIVE" ? "selected" : ""}>INACTIVE</option>
              </select>
            </td>
            <td class="text-end text-nowrap">
              <button class="btn btn-sm btn-outline-primary me-1" data-view-fb="${a.userId}" title="View Feedback">
                <i class="bi bi-chat-quote"></i>
              </button>
              <button class="btn btn-sm btn-outline-danger" data-del-adv="${a.userId}" title="Delete Advisor">
                <i class="bi bi-trash3"></i>
              </button>
            </td>
          </tr>`;
      },
      {
        pageSize: 5,
        colSpan: 6,
        emptyHTML: "No advisors found.",
        searchPlaceholder: "Search name, code, spec, or status...",
        searchTextFn: (a) => {
          const st = fwGetAdvisorStats(db, a.userId);
          return `${st.fullName} ${st.email} ${st.employeeCode} ${st.specialization} ${a.status}`;
        },
        afterRender: () => {
          bindStatusSelects("[data-adv-status]");
          bindAdvisorActionButtons();
        },
      }
    );

    // Users Table
    fwPaginateTable(
      "users-tbody",
      customers,
      (u) => {
        const sc = fwGetLatestScore(db, u.userId);
        return `
          <tr>
            <td>#${u.userId}</td>
            <td>
              <div class="fw-bold">${fwEsc(u.fullName)}</div>
              <div class="small text-secondary">${fwEsc(u.email)}</div>
            </td>
            <td>${fwEsc(u.phone)}</td>
            <td>${sc ? `<span class="badge rounded-pill" style="background:${fwScoreColor(sc.score)}22;color:${fwScoreColor(sc.score)}">${sc.score}/100</span>` : `<span class="small text-secondary">—</span>`}</td>
            <td><span class="badge ${u.status === "ACTIVE" ? "badge-soft-success" : "badge-soft-danger"}">${u.status}</span></td>
            <td>
              <select class="form-select form-select-sm" style="width:auto" data-user-status="${u.userId}">
                <option value="ACTIVE" ${u.status === "ACTIVE" ? "selected" : ""}>ACTIVE</option>
                <option value="SUSPENDED" ${u.status === "SUSPENDED" ? "selected" : ""}>SUSPENDED</option>
                <option value="INACTIVE" ${u.status === "INACTIVE" ? "selected" : ""}>INACTIVE</option>
              </select>
            </td>
          </tr>`;
      },
      {
        pageSize: 5,
        colSpan: 6,
        emptyHTML: "No customers registered.",
        searchPlaceholder: "Search name, email, phone, or status...",
        searchTextFn: (u) => {
          const sc = fwGetLatestScore(db, u.userId);
          return `#${u.userId} ${u.fullName} ${u.email} ${u.phone} ${u.status} ${sc ? sc.score : ""}`;
        },
        afterRender: () => bindStatusSelects("[data-user-status]"),
      }
    );

    // Notice recipient dropdown
    const nonAdmins = db.users.filter((u) => u.role !== "ADMIN");
    document.getElementById("notice-recipient").innerHTML = nonAdmins
      .map((u) => `<option value="${u.userId}">${fwEsc(u.fullName)} (${u.role} — ${fwEsc(u.email)})</option>`)
      .join("");

    renderAuditTable(db);

    if (window.AOS) AOS.refreshHard();
  }

  // Confirm FK-safe delete advisor
  document.getElementById("confirm-delete-advisor-btn").addEventListener("click", () => {
    if (!pendingDeleteAdvisorId) return;
    const aid = pendingDeleteAdvisorId;
    const live = fwLoadDB();
    const adv = fwGetUser(live, aid);
    if (!adv) return;

    const protectedConsults = live.consultations.filter(
      (c) => c.advisorId === aid && (c.reviewedAt !== null || c.status === "COMPLETED")
    );
    const force = document.getElementById("del-adv-force-check").checked;
    if (protectedConsults.length > 0 && !force) {
      fwToast("Check the force-delete confirmation box to remove reviewed/completed history.", "error");
      return;
    }

    // 1. Reopen unreviewed ACCEPTED consultations
    live.consultations.forEach((c) => {
      if (c.advisorId === aid && c.status === "ACCEPTED" && !c.reviewedAt) {
        c.status = "REQUESTED";
        c.advisorId = null;
        c.acceptedAt = null;
      }
    });

    // 2. If forced, delete protected consultations & their action plans/items
    if (force && protectedConsults.length > 0) {
      const delConsultIds = new Set(protectedConsults.map((c) => c.consultationId));
      const delPlanIds = new Set(live.actionPlans.filter((p) => delConsultIds.has(p.consultationId)).map((p) => p.planId));
      live.actionPlanItems = live.actionPlanItems.filter((i) => !delPlanIds.has(i.planId));
      live.actionPlans = live.actionPlans.filter((p) => !delPlanIds.has(p.planId));
      live.consultations = live.consultations.filter((c) => !delConsultIds.has(c.consultationId));
    }

    // 3. Unlink audit logs & notification senders, drop advisor's own received notifications
    live.auditLogs.forEach((l) => { if (l.actorUserId === aid) l.actorUserId = null; });
    live.notifications.forEach((n) => { if (n.senderUserId === aid) n.senderUserId = null; });
    live.notifications = live.notifications.filter((n) => n.recipientUserId !== aid);

    // 4. Delete company profile & user row
    live.companyProfiles = live.companyProfiles.filter((cp) => cp.staffId !== aid);
    live.users = live.users.filter((u) => u.userId !== aid);

    fwAddAudit(live, adminId, "ADVISOR_DELETED_PERMANENTLY", "users", aid);
    fwSaveDB(live);
    deleteAdvisorModal.hide();
    pendingDeleteAdvisorId = null;
    fwToast(`Advisor ${adv.fullName} permanently removed (all customers remain ACTIVE).`, "success");
    render();
  });

  // Create Advisor form
  document.getElementById("create-advisor-form").addEventListener("submit", (e) => {
    e.preventDefault();
    const live = fwLoadDB();
    const fullName = document.getElementById("adv-name").value.trim();
    const email = document.getElementById("adv-email").value.trim().toLowerCase();
    const phone = document.getElementById("adv-phone").value.trim();
    const employeeCode = document.getElementById("adv-code").value.trim().toUpperCase();
    const password = document.getElementById("adv-pass").value;
    const specialization = document.getElementById("adv-spec").value;

    if (live.users.some((u) => u.email.toLowerCase() === email)) {
      fwToast("Email is already registered.", "error");
      return;
    }
    if (live.companyProfiles.some((cp) => cp.employeeCode.toUpperCase() === employeeCode)) {
      fwToast("Employee code is already in use.", "error");
      return;
    }
    if (password.length < 6) {
      fwToast("Initial password must be at least 6 characters.", "error");
      return;
    }

    const userId = fwNextId(live, "users");
    live.users.push({
      userId,
      role: "ADVISOR",
      email,
      passwordHash: fwHashPassword(password),
      fullName,
      phone,
      status: "ACTIVE",
    });
    live.companyProfiles.push({ staffId: userId, employeeCode, specialization });
    fwAddAudit(live, adminId, "ADVISOR_CREATED", "users", userId);
    fwSaveDB(live);
    e.target.reset();
    fwToast(`Advisor ${fullName} (${employeeCode}) created!`, "success");
    render();
  });

  // Send Warning / Notice form
  document.getElementById("notice-form").addEventListener("submit", (e) => {
    e.preventDefault();
    const live = fwLoadDB();
    const recipientUserId = Number(document.getElementById("notice-recipient").value);
    const type = document.getElementById("notice-type").value;
    const title = document.getElementById("notice-title").value.trim();
    const message = document.getElementById("notice-message").value.trim();

    fwAddNotification(live, recipientUserId, adminId, type, title, message);
    fwAddAudit(live, adminId, "ADMIN_NOTICE_SENT", "notifications", recipientUserId);
    fwSaveDB(live);
    e.target.reset();
    fwToast("Notice delivered to recipient's inbox!", "success");
    render();
  });

  // Audit search
  document.getElementById("audit-search").addEventListener("input", () => {
    fwResetPage("audit-tbody");
    renderAuditTable(fwLoadDB());
  });

  // Reset demo data
  document.getElementById("admin-reset-btn").addEventListener("click", () => {
    if (!confirm("Reset ALL FinWell demo data back to initial seed and log out?")) return;
    fwResetDB();
    window.location.href = "login.html";
  });

  render();
});
