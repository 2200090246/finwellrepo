/* User Consultations, Action Plan Items & Completed Consultation Feedback */

document.addEventListener("DOMContentLoaded", () => {
  const ctx = fwRequireAuth(["USER"]);
  if (!ctx) return;
  const userId = ctx.user.userId;

  document.getElementById("req-spec").innerHTML = FW_SPECIALIZATIONS.map(
    (s) => `<option value="${s}">${s.replace(/_/g, " ")}</option>`
  ).join("");

  const feedbackModal = new bootstrap.Modal(document.getElementById("feedbackModal"));

  function statusBadge(status) {
    if (status === "COMPLETED") return "badge-soft-success";
    if (status === "ACCEPTED") return "badge-soft-info";
    if (status === "CANCELLED") return "badge-soft-muted";
    return "badge-soft-warning";
  }

  function render() {
    const db = fwLoadDB();
    const user = fwGetUser(db, userId);
    fwRenderSidebar("user-consultations", user, db);

    const list = db.consultations
      .filter((c) => c.userId === userId)
      .sort((a, b) => b.consultationId - a.consultationId);

    document.getElementById("consult-count").textContent = `${list.length} total`;
    const container = document.getElementById("consultations-list");

    if (!list.length) {
      container.innerHTML = `<div class="text-center text-secondary py-5"><i class="bi bi-chat-dots fs-2 d-block mb-2"></i>No consultations yet. Request an advisor on the left!</div>`;
      return;
    }

    container.innerHTML = list
      .map((c) => {
        const advisor = c.advisorId ? fwGetUser(db, c.advisorId) : null;
        const plan = db.actionPlans.find((p) => p.consultationId === c.consultationId);
        const items = plan ? db.actionPlanItems.filter((i) => i.planId === plan.planId) : [];

        return `
          <div class="consult-card">
            <div class="d-flex flex-wrap justify-content-between align-items-start gap-2 mb-2">
              <div>
                <span class="fw-bold fs-6">#${c.consultationId} · ${fwEsc(c.specialization.replace(/_/g, " "))}</span>
                <div class="small text-secondary mt-1">
                  Requested: ${fwFmtDate(c.requestedAt)}
                  ${advisor ? ` · Advisor: <strong>${fwEsc(advisor.fullName)}</strong>` : " · Waiting for advisor claim"}
                  ${c.reviewedAt ? ` · <span class="text-success fw-semibold"><i class="bi bi-check-circle-fill"></i> Reviewed</span>` : ""}
                </div>
              </div>
              <span class="badge ${statusBadge(c.status)} px-2 py-1">${c.status}</span>
            </div>

            <p class="small mb-2">${fwEsc(c.description)}</p>

            ${
              plan
                ? `<div class="plan-panel">
                    <div class="d-flex justify-content-between align-items-center mb-1">
                      <span class="small fw-bold text-primary"><i class="bi bi-clipboard2-check me-1"></i>Action Plan</span>
                      <span class="badge badge-soft-teal">${plan.status}</span>
                    </div>
                    <p class="small text-secondary mb-2">${fwEsc(plan.recommendations)}</p>
                    ${
                      items.length
                        ? items
                            .map(
                              (it) => `
                          <div class="plan-item">
                            <div>
                              <div class="small fw-semibold ${it.status === "DONE" ? "text-decoration-line-through text-secondary" : ""}">${fwEsc(it.description)}</div>
                              <div class="small text-secondary" style="font-size:.76rem">Due: ${fwEsc(it.dueDate || "—")}</div>
                            </div>
                            <select class="form-select form-select-sm" style="width:auto" data-item-status="${it.itemId}">
                              <option value="PENDING" ${it.status === "PENDING" ? "selected" : ""}>PENDING</option>
                              <option value="DONE" ${it.status === "DONE" ? "selected" : ""}>DONE</option>
                            </select>
                          </div>`
                            )
                            .join("")
                        : `<div class="small text-secondary">No specific action items added.</div>`
                    }
                  </div>`
                : ""
            }

            <div class="d-flex flex-wrap justify-content-between align-items-center gap-2 mt-3 pt-2 border-top">
              <div>
                ${
                  c.feedbackRating !== null
                    ? `<span class="small fw-semibold text-warning"><i class="bi bi-star-fill me-1"></i>Rated ${c.feedbackRating}/5</span>
                       <span class="small text-secondary ms-1">— "${fwEsc(c.feedbackComment)}"</span>`
                    : `<span class="small text-secondary">${
                        c.status === "COMPLETED" && c.advisorId
                          ? "Ready for your feedback rating."
                          : "Feedback available after completion."
                      }</span>`
                }
              </div>
              <div class="d-flex gap-2">
                ${
                  c.status === "REQUESTED"
                    ? `<button class="btn btn-outline-danger btn-sm" data-cancel-consult="${c.consultationId}">
                        <i class="bi bi-x-circle me-1"></i>Cancel Request
                       </button>`
                    : ""
                }
                ${
                  c.status === "COMPLETED" && c.advisorId
                    ? `<button class="btn btn-sm ${c.feedbackRating !== null ? "btn-outline-warning" : "btn-teal"}" data-open-feedback="${c.consultationId}">
                        <i class="bi bi-star me-1"></i>${c.feedbackRating !== null ? "Update Feedback" : "Submit Feedback"}
                       </button>`
                    : ""
                }
              </div>
            </div>
          </div>`;
      })
      .join("");

    // Bind action plan item status updates
    document.querySelectorAll("[data-item-status]").forEach((sel) => {
      sel.addEventListener("change", () => {
        const live = fwLoadDB();
        const item = live.actionPlanItems.find((i) => i.itemId === Number(sel.dataset.itemStatus));
        if (item) {
          item.status = sel.value;
          fwAddAudit(live, userId, "ACTION_ITEM_UPDATED", "action_plan_items", item.itemId);
          fwSaveDB(live);
          fwToast(`Action item marked as ${item.status}.`, "success");
          render();
        }
      });
    });

    // Bind cancel consultation
    document.querySelectorAll("[data-cancel-consult]").forEach((btn) => {
      btn.addEventListener("click", () => {
        if (!confirm("Cancel this pending consultation request?")) return;
        const live = fwLoadDB();
        const c = live.consultations.find((x) => x.consultationId === Number(btn.dataset.cancelConsult) && x.userId === userId);
        if (c && c.status === "REQUESTED") {
          c.status = "CANCELLED";
          fwAddAudit(live, userId, "CONSULTATION_CANCELLED", "consultation_requests", c.consultationId);
          fwSaveDB(live);
          fwToast(`Request #${c.consultationId} cancelled.`, "info");
          render();
        } else {
          fwToast("Cannot cancel — request may already be claimed.", "error");
          render();
        }
      });
    });

    // Bind feedback modal openers (strictly independent per COMPLETED consultation)
    document.querySelectorAll("[data-open-feedback]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const live = fwLoadDB();
        const c = live.consultations.find(
          (x) => x.consultationId === Number(btn.dataset.openFeedback) && x.userId === userId && x.status === "COMPLETED" && x.advisorId
        );
        if (!c) {
          fwToast("Only your own COMPLETED consultations can be rated.", "error");
          return;
        }
        const adv = fwGetUser(live, c.advisorId);
        document.getElementById("fb-consult-id").value = c.consultationId;
        document.getElementById("fb-consult-info").textContent =
          `Consultation #${c.consultationId} (${c.specialization}) with Advisor ${adv?.fullName || "Unknown"}.`;
        document.getElementById("fb-rating").value = c.feedbackRating ?? 5;
        document.getElementById("fb-comment").value = c.feedbackComment || "";
        feedbackModal.show();
      });
    });
  }

  // Request advisor form submit
  document.getElementById("request-form").addEventListener("submit", (e) => {
    e.preventDefault();
    const live = fwLoadDB();
    const specialization = document.getElementById("req-spec").value;
    const description = document.getElementById("req-desc").value.trim();
    if (!description) {
      fwToast("Please describe your financial concern.", "error");
      return;
    }

    const consultationId = fwNextId(live, "consultations");
    live.consultations.push({
      consultationId,
      userId,
      specialization,
      description,
      status: "REQUESTED",
      requestedAt: fwNowISO(),
      advisorId: null,
      acceptedAt: null,
      reviewedAt: null,
      completedAt: null,
      feedbackRating: null,
      feedbackComment: null,
    });
    fwAddAudit(live, userId, "CONSULTATION_REQUESTED", "consultation_requests", consultationId);

    // Notify matching active advisors
    live.users
      .filter((u) => u.role === "ADVISOR" && u.status === "ACTIVE")
      .forEach((adv) => {
        const cp = fwGetCompanyProfile(live, adv.userId);
        if (cp?.specialization === specialization) {
          fwAddNotification(
            live,
            adv.userId,
            userId,
            "REQUEST_UPDATE",
            "New Open Request",
            `New ${specialization} consultation request #${consultationId} is ready to claim.`
          );
        }
      });

    fwSaveDB(live);
    document.getElementById("req-desc").value = "";
    fwToast(`Consultation request #${consultationId} submitted!`, "success");
    render();
  });

  // Feedback modal submit
  document.getElementById("feedback-form").addEventListener("submit", (e) => {
    e.preventDefault();
    const live = fwLoadDB();
    const cid = Number(document.getElementById("fb-consult-id").value);
    const rating = Number(document.getElementById("fb-rating").value);
    const comment = document.getElementById("fb-comment").value.trim();

    if (rating < 1 || rating > 5) {
      fwToast("Rating must be between 1 and 5.", "error");
      return;
    }
    const c = live.consultations.find((x) => x.consultationId === cid && x.userId === userId && x.status === "COMPLETED");
    if (!c) {
      fwToast("Feedback rejected: consultation must be COMPLETED and belong to you.", "error");
      return;
    }
    c.feedbackRating = rating;
    c.feedbackComment = comment;
    fwAddAudit(live, userId, "ADVISOR_FEEDBACK_SUBMITTED", "consultation_requests", cid);
    fwSaveDB(live);
    feedbackModal.hide();
    fwToast(`Thank you! Feedback (${rating}/5) saved for consultation #${cid}.`, "success");
    render();
  });

  render();
});
