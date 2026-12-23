/* User Financial Data Manager: Profile, Transactions, Budgets, Debts, Insurance, Goals & Savings */

document.addEventListener("DOMContentLoaded", () => {
  const ctx = fwRequireAuth(["USER"]);
  if (!ctx) return;
  const userId = ctx.user.userId;

  // Helper to toggle custom "OTHER" label wrapper
  function bindOtherToggle(selectId, wrapId, inputId, valuesTriggeringOther) {
    const sel = document.getElementById(selectId);
    const wrap = document.getElementById(wrapId);
    const inp = document.getElementById(inputId);
    const sync = () => {
      const show = valuesTriggeringOther.includes(sel.value);
      wrap.classList.toggle("d-none", !show);
      inp.required = show;
      if (!show) inp.value = "";
    };
    sel.addEventListener("change", sync);
    sync();
  }

  // Populate static selects
  function initSelects() {
    document.getElementById("tx-category").innerHTML =
      FW_CATEGORIES.map((c) => `<option value="${c.categoryId}">${c.name} (${c.type})</option>`).join("");
    document.getElementById("budget-category").innerHTML =
      FW_CATEGORIES.filter((c) => c.type === "EXPENSE")
        .map((c) => `<option value="${c.categoryId}">${c.name}${c.isEssential ? "" : " (Non-Essential)"}</option>`)
        .join("");
    document.getElementById("debt-type").innerHTML = FW_DEBT_TYPES.map((t) => `<option value="${t}">${t}</option>`).join("");
    document.getElementById("policy-type").innerHTML = FW_INSURANCE_TYPES.map((t) => `<option value="${t}">${t}</option>`).join("");
    document.getElementById("goal-type").innerHTML = FW_GOAL_TYPES.map((t) => `<option value="${t}">${t}</option>`).join("");
    document.getElementById("savings-type").innerHTML = FW_SAVINGS_TYPES.map((t) => `<option value="${t}">${t}</option>`).join("");

    // Default dates
    const today = fwToday();
    document.getElementById("tx-date").value = today;
    document.getElementById("budget-month").value = today.slice(0, 7);
    document.getElementById("savings-date").value = today;
    document.getElementById("policy-end").value = `${new Date().getFullYear() + 1}-12-31`;
    document.getElementById("goal-date").value = `${new Date().getFullYear() + 3}-12-31`;

    // Toggle rules
    const otherCatIds = FW_CATEGORIES.filter((c) => c.name === "OTHER_INCOME" || c.name === "OTHER_EXPENSE").map((c) => String(c.categoryId));
    bindOtherToggle("tx-category", "tx-custom-wrap", "tx-custom-label", otherCatIds);
    bindOtherToggle("debt-type", "debt-custom-wrap", "debt-custom-label", ["OTHER"]);
    bindOtherToggle("policy-type", "policy-custom-wrap", "policy-custom-label", ["OTHER"]);
    bindOtherToggle("goal-type", "goal-custom-wrap", "goal-custom-label", ["OTHER"]);

    const syncTxLinks = () => {
      const cat = fwGetCategory(document.getElementById("tx-category").value);
      document.getElementById("tx-debt-wrap").classList.toggle("d-none", cat?.name !== "EMI");
      document.getElementById("tx-policy-wrap").classList.toggle("d-none", cat?.name !== "INSURANCE_PREMIUM");
    };
    document.getElementById("tx-category").addEventListener("change", syncTxLinks);
    syncTxLinks();

    const syncSavingsGoal = () => {
      const isGoal = document.getElementById("savings-type").value === "GOAL";
      document.getElementById("savings-goal-wrap").classList.toggle("d-none", !isGoal);
      document.getElementById("savings-goal").required = isGoal;
    };
    document.getElementById("savings-type").addEventListener("change", syncSavingsGoal);
    syncSavingsGoal();
  }

  function checkAndNotifyBudgetExceeded(db, txDate) {
    const mStart = fwMonthStart(txDate);
    const plannedBudget = db.budgets
      .filter((b) => b.userId === userId && b.budgetMonth === mStart)
      .reduce((s, b) => s + Number(b.plannedAmount), 0);
    if (plannedBudget <= 0) return false;

    const monthExpenses = db.transactions
      .filter((t) => {
        const c = fwGetCategory(t.categoryId);
        return t.userId === userId && c?.type === "EXPENSE" && fwMonthStart(t.transactionDate) === mStart;
      })
      .reduce((s, t) => s + Number(t.amount), 0);

    if (monthExpenses > plannedBudget) {
      fwAddNotification(
        db,
        userId,
        null,
        "SYSTEM",
        "Budget Exceeded",
        `Your expenses (${fwMoney(monthExpenses)}) exceeded your planned budget (${fwMoney(plannedBudget)}) for ${mStart.slice(0, 7)}.`
      );
      return true;
    }
    return false;
  }

  function renderAll() {
    const db = fwLoadDB();
    const user = fwGetUser(db, userId);
    const profile = fwGetUserProfile(db, userId);
    fwRenderSidebar("user-finances", user, db);

    // 1. Profile
    document.getElementById("prof-name").value = user.fullName || "";
    document.getElementById("prof-phone").value = user.phone || "";
    document.getElementById("prof-dob").value = profile?.dateOfBirth || "";
    document.getElementById("prof-income").value = profile?.monthlyIncomeDeclared ?? 0;

    // Update dynamic selects for linked debts / policies / goals
    const myDebts = db.debts.filter((d) => d.userId === userId);
    document.getElementById("tx-debt").innerHTML =
      `<option value="">— None —</option>` +
      myDebts.map((d) => `<option value="${d.debtId}">#${d.debtId} ${fwEsc(d.customLabel ? `${d.debtType} (${d.customLabel})` : d.debtType)}</option>`).join("");

    const myPolicies = db.policies.filter((p) => p.userId === userId);
    document.getElementById("tx-policy").innerHTML =
      `<option value="">— None —</option>` +
      myPolicies.map((p) => `<option value="${p.policyId}">#${p.policyId} ${fwEsc(p.customLabel ? `${p.insuranceType} (${p.customLabel})` : p.insuranceType)}</option>`).join("");

    const myGoals = fwGetGoalProgress(db, userId);
    document.getElementById("savings-goal").innerHTML =
      myGoals.length
        ? myGoals.map((g) => `<option value="${g.goalId}">#${g.goalId} ${fwEsc(g.customLabel ? `${g.goalType} (${g.customLabel})` : g.goalType)} (${g.status})</option>`).join("")
        : `<option value="">No goals available — create a goal first</option>`;

    // 2. Transactions
    const myTxs = db.transactions
      .filter((t) => t.userId === userId)
      .sort((a, b) => b.transactionDate.localeCompare(a.transactionDate) || b.transactionId - a.transactionId);
    const incTotal = myTxs.filter((t) => fwGetCategory(t.categoryId)?.type === "INCOME").reduce((s, t) => s + Number(t.amount), 0);
    const expTotal = myTxs.filter((t) => fwGetCategory(t.categoryId)?.type === "EXPENSE").reduce((s, t) => s + Number(t.amount), 0);
    document.getElementById("tx-summary").textContent = `Income: ${fwMoney(incTotal)} | Expenses: ${fwMoney(expTotal)}`;
    fwPaginateTable(
      "tx-tbody",
      myTxs,
      (t) => {
        const c = fwGetCategory(t.categoryId);
        const label = t.customLabel ? `${c?.name} (${t.customLabel})` : c?.name || "UNKNOWN";
        const isInc = c?.type === "INCOME";
        return `
          <tr>
            <td>${fwEsc(t.transactionDate)}</td>
            <td class="fw-semibold">${fwEsc(label)}</td>
            <td><span class="badge ${isInc ? "badge-soft-success" : "badge-soft-danger"}">${c?.type || ""}</span></td>
            <td class="text-end fw-semibold num-tabular ${isInc ? "text-success" : "text-danger"}">${isInc ? "+" : "-"}${fwMoney(t.amount)}</td>
            <td class="text-end"><button class="btn btn-sm btn-outline-danger py-0 px-2" data-del-tx="${t.transactionId}" title="Delete"><i class="bi bi-trash"></i></button></td>
          </tr>`;
      },
      {
        pageSize: 5,
        colSpan: 5,
        emptyHTML: "No transactions recorded yet.",
        searchPlaceholder: "Search category, date, or amount...",
        searchTextFn: (t) => {
          const c = fwGetCategory(t.categoryId);
          return `${t.transactionDate} ${c?.name || ""} ${c?.type || ""} ${t.customLabel || ""} ${t.amount}`;
        },
        afterRender: () => {
          document.querySelectorAll("[data-del-tx]").forEach((btn) => {
            btn.addEventListener("click", () => {
              const live = fwLoadDB();
              live.transactions = live.transactions.filter((t) => !(t.transactionId === Number(btn.dataset.delTx) && t.userId === userId));
              fwSaveDB(live);
              fwToast("Transaction deleted.", "info");
              renderAll();
            });
          });
        },
      }
    );

    // 3. Budgets
    const myBudgets = db.budgets
      .filter((b) => b.userId === userId)
      .sort((a, b) => b.budgetMonth.localeCompare(a.budgetMonth) || b.budgetId - a.budgetId);
    fwPaginateTable(
      "budget-tbody",
      myBudgets,
      (b) => {
        const c = fwGetCategory(b.categoryId);
        const catActual = db.transactions
          .filter((t) => t.userId === userId && t.categoryId === b.categoryId && fwMonthStart(t.transactionDate) === b.budgetMonth)
          .reduce((s, t) => s + Number(t.amount), 0);
        const over = catActual > Number(b.plannedAmount);
        return `
          <tr>
            <td>${fwEsc(b.budgetMonth.slice(0, 7))}</td>
            <td class="fw-semibold">${fwEsc(c?.name || "")}</td>
            <td class="text-end num-tabular">${fwMoney(b.plannedAmount)}</td>
            <td class="text-end num-tabular ${over ? "text-danger fw-bold" : ""}">${fwMoney(catActual)}</td>
            <td><span class="badge ${over ? "badge-soft-danger" : "badge-soft-success"}">${over ? "OVER BUDGET" : "ON TRACK"}</span></td>
            <td class="text-end"><button class="btn btn-sm btn-outline-danger py-0 px-2" data-del-budget="${b.budgetId}" title="Delete"><i class="bi bi-trash"></i></button></td>
          </tr>`;
      },
      {
        pageSize: 5,
        colSpan: 6,
        emptyHTML: "No monthly budgets configured yet.",
        searchPlaceholder: "Search month, category, or status...",
        searchTextFn: (b) => {
          const c = fwGetCategory(b.categoryId);
          const actual = db.transactions
            .filter((t) => t.userId === userId && t.categoryId === b.categoryId && fwMonthStart(t.transactionDate) === b.budgetMonth)
            .reduce((s, t) => s + Number(t.amount), 0);
          return `${b.budgetMonth.slice(0, 7)} ${c?.name || ""} ${b.plannedAmount} ${actual > Number(b.plannedAmount) ? "OVER BUDGET" : "ON TRACK"}`;
        },
        afterRender: () => {
          document.querySelectorAll("[data-del-budget]").forEach((btn) => {
            btn.addEventListener("click", () => {
              const live = fwLoadDB();
              live.budgets = live.budgets.filter((b) => !(b.budgetId === Number(btn.dataset.delBudget) && b.userId === userId));
              fwSaveDB(live);
              fwToast("Budget removed.", "info");
              renderAll();
            });
          });
        },
      }
    );

    // 4. Debts
    const totalEmi = myDebts.reduce((s, d) => s + Number(d.monthlyPayment), 0);
    document.getElementById("debt-summary").textContent = `Total Monthly EMI: ${fwMoney(totalEmi)}`;
    fwPaginateTable(
      "debt-tbody",
      myDebts,
      (d) => {
        const label = d.customLabel ? `${d.debtType} (${d.customLabel})` : d.debtType;
        const hi = Number(d.interestRate) >= 18;
        return `
          <tr>
            <td>#${d.debtId}</td>
            <td class="fw-semibold">${fwEsc(label)} ${hi ? `<span class="badge badge-soft-danger ms-1">HIGH INT</span>` : ""}</td>
            <td class="text-end num-tabular">${fwMoney(d.originalAmount)}</td>
            <td class="text-end num-tabular">${Number(d.interestRate).toFixed(1)}%</td>
            <td class="text-end num-tabular fw-semibold">${fwMoney(d.monthlyPayment)}</td>
            <td class="text-end"><button class="btn btn-sm btn-outline-danger py-0 px-2" data-del-debt="${d.debtId}" title="Delete"><i class="bi bi-trash"></i></button></td>
          </tr>`;
      },
      {
        pageSize: 5,
        colSpan: 6,
        emptyHTML: "No active loans or debts.",
        searchPlaceholder: "Search loan type, rate, or EMI...",
        searchTextFn: (d) => `#${d.debtId} ${d.debtType} ${d.customLabel || ""} ${d.originalAmount} ${d.interestRate} ${d.monthlyPayment} ${Number(d.interestRate) >= 18 ? "HIGH INT" : ""}`,
        afterRender: () => {
          document.querySelectorAll("[data-del-debt]").forEach((btn) => {
            btn.addEventListener("click", () => {
              const live = fwLoadDB();
              live.debts = live.debts.filter((d) => !(d.debtId === Number(btn.dataset.delDebt) && d.userId === userId));
              fwSaveDB(live);
              fwToast("Debt removed.", "info");
              renderAll();
            });
          });
        },
      }
    );

    // 5. Insurance
    const totalCov = myPolicies.reduce((s, p) => s + Number(p.coverageAmount), 0);
    document.getElementById("policy-summary").textContent = `Total Coverage: ${fwMoney(totalCov)}`;
    fwPaginateTable(
      "policy-tbody",
      myPolicies,
      (p) => {
        const label = p.customLabel ? `${p.insuranceType} (${p.customLabel})` : p.insuranceType;
        return `
          <tr>
            <td>#${p.policyId}</td>
            <td class="fw-semibold">${fwEsc(label)}</td>
            <td class="text-end num-tabular fw-semibold text-primary">${fwMoney(p.coverageAmount)}</td>
            <td class="text-end num-tabular">${fwMoney(p.annualPremium)}</td>
            <td>${fwEsc(p.endDate)}</td>
            <td class="text-end"><button class="btn btn-sm btn-outline-danger py-0 px-2" data-del-policy="${p.policyId}" title="Delete"><i class="bi bi-trash"></i></button></td>
          </tr>`;
      },
      {
        pageSize: 5,
        colSpan: 6,
        emptyHTML: "No insurance policies added yet.",
        searchPlaceholder: "Search policy type, cover, or date...",
        searchTextFn: (p) => `#${p.policyId} ${p.insuranceType} ${p.customLabel || ""} ${p.coverageAmount} ${p.annualPremium} ${p.endDate}`,
        afterRender: () => {
          document.querySelectorAll("[data-del-policy]").forEach((btn) => {
            btn.addEventListener("click", () => {
              const live = fwLoadDB();
              live.policies = live.policies.filter((p) => !(p.policyId === Number(btn.dataset.delPolicy) && p.userId === userId));
              fwSaveDB(live);
              fwToast("Insurance policy removed.", "info");
              renderAll();
            });
          });
        },
      }
    );

    // 6. Goals & Savings
    document.getElementById("goals-list").innerHTML = myGoals.length
      ? myGoals
          .map((g) => {
            const label = g.customLabel ? `${g.goalType} (${g.customLabel})` : g.goalType;
            return `
              <div class="border rounded-3 p-3 mb-2">
                <div class="d-flex flex-wrap justify-content-between align-items-center gap-2 mb-2">
                  <div>
                    <span class="fw-bold">#${g.goalId} ${fwEsc(label)}</span>
                    <span class="small text-secondary ms-2">Target: ${fwEsc(g.targetDate)}</span>
                  </div>
                  <div class="d-flex align-items-center gap-2">
                    <select class="form-select form-select-sm" style="width:auto" data-goal-status="${g.goalId}">
                      <option value="IN_PROGRESS" ${g.status === "IN_PROGRESS" ? "selected" : ""}>IN_PROGRESS</option>
                      <option value="ACHIEVED" ${g.status === "ACHIEVED" ? "selected" : ""}>ACHIEVED</option>
                      <option value="CANCELLED" ${g.status === "CANCELLED" ? "selected" : ""}>CANCELLED</option>
                    </select>
                    <button class="btn btn-sm btn-outline-danger py-0 px-2" data-del-goal="${g.goalId}" title="Delete Goal"><i class="bi bi-trash"></i></button>
                  </div>
                </div>
                <div class="d-flex justify-content-between small mb-1">
                  <span class="num-tabular">${fwMoney(g.savedAmount)} / ${fwMoney(g.targetAmount)}</span>
                  <span class="fw-semibold">${g.progressPercent}%</span>
                </div>
                <div class="progress" style="height:8px">
                  <div class="progress-bar ${g.status === "ACHIEVED" ? "bg-success" : "bg-info"}" style="width:${g.progressPercent}%"></div>
                </div>
              </div>`;
          })
          .join("")
      : `<div class="text-center text-secondary py-3">No goals added yet.</div>`;

    const mySavings = db.savings
      .filter((s) => s.userId === userId)
      .sort((a, b) => b.entryDate.localeCompare(a.entryDate) || b.savingsId - a.savingsId);
    const totalSav = mySavings.reduce((s, x) => s + Number(x.amount), 0);
    document.getElementById("savings-summary").textContent = `Total Saved: ${fwMoney(totalSav)}`;
    fwPaginateTable(
      "savings-tbody",
      mySavings,
      (s) => {
        const g = s.goalId ? myGoals.find((x) => x.goalId === s.goalId) : null;
        const gLabel = g ? `#${g.goalId} ${g.customLabel ? `${g.goalType} (${g.customLabel})` : g.goalType}` : "—";
        return `
          <tr>
            <td>${fwEsc(s.entryDate)}</td>
            <td><span class="badge ${s.savingsType === "GOAL" ? "badge-soft-info" : "badge-soft-teal"}">${s.savingsType}</span></td>
            <td>${fwEsc(gLabel)}</td>
            <td class="text-end fw-semibold num-tabular text-success">${fwMoney(s.amount)}</td>
            <td class="text-end"><button class="btn btn-sm btn-outline-danger py-0 px-2" data-del-sav="${s.savingsId}" title="Delete"><i class="bi bi-trash"></i></button></td>
          </tr>`;
      },
      {
        pageSize: 5,
        colSpan: 5,
        emptyHTML: "No savings recorded yet.",
        searchPlaceholder: "Search date, type, goal, or amount...",
        searchTextFn: (s) => {
          const g = s.goalId ? myGoals.find((x) => x.goalId === s.goalId) : null;
          return `${s.entryDate} ${s.savingsType} ${g ? `#${g.goalId} ${g.goalType} ${g.customLabel || ""}` : ""} ${s.amount}`;
        },
        afterRender: () => {
          document.querySelectorAll("[data-del-sav]").forEach((btn) => {
            btn.addEventListener("click", () => {
              const live = fwLoadDB();
              live.savings = live.savings.filter((s) => !(s.savingsId === Number(btn.dataset.delSav) && s.userId === userId));
              fwSaveDB(live);
              fwToast("Savings entry deleted.", "info");
              renderAll();
            });
          });
        },
      }
    );

    // Bind goal delete & status handlers
    document.querySelectorAll("[data-del-goal]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const gid = Number(btn.dataset.delGoal);
        const live = fwLoadDB();
        live.goals = live.goals.filter((g) => !(g.goalId === gid && g.userId === userId));
        live.savings.forEach((s) => { if (s.goalId === gid) { s.goalId = null; s.savingsType = "GENERAL"; } });
        fwSaveDB(live);
        fwToast("Goal deleted (linked savings moved to GENERAL).", "info");
        renderAll();
      });
    });
    document.querySelectorAll("[data-goal-status]").forEach((sel) => {
      sel.addEventListener("change", () => {
        const live = fwLoadDB();
        const g = live.goals.find((x) => x.goalId === Number(sel.dataset.goalStatus) && x.userId === userId);
        if (g) {
          g.status = sel.value;
          fwAddAudit(live, userId, "GOAL_STATUS_UPDATED", "financial_goals", g.goalId);
          fwSaveDB(live);
          fwToast(`Goal #${g.goalId} updated to ${g.status}.`, "success");
          renderAll();
        }
      });
    });
  }

  // Form submissions
  document.getElementById("profile-form").addEventListener("submit", (e) => {
    e.preventDefault();
    const live = fwLoadDB();
    const u = fwGetUser(live, userId);
    u.fullName = document.getElementById("prof-name").value.trim();
    u.phone = document.getElementById("prof-phone").value.trim();
    const dob = document.getElementById("prof-dob").value || null;
    const income = Number(document.getElementById("prof-income").value || 0);

    let p = fwGetUserProfile(live, userId);
    if (!p) {
      p = { userId, dateOfBirth: dob, monthlyIncomeDeclared: income };
      live.userProfiles.push(p);
    } else {
      p.dateOfBirth = dob;
      p.monthlyIncomeDeclared = income;
    }
    fwAddAudit(live, userId, "PROFILE_UPDATED", "user_profiles", userId);
    fwSaveDB(live);
    fwToast("Profile updated successfully!", "success");
    renderAll();
  });

  document.getElementById("tx-form").addEventListener("submit", (e) => {
    e.preventDefault();
    const live = fwLoadDB();
    const categoryId = Number(document.getElementById("tx-category").value);
    const cat = fwGetCategory(categoryId);
    const customLabel = document.getElementById("tx-custom-label").value.trim();
    if ((cat.name === "OTHER_INCOME" || cat.name === "OTHER_EXPENSE") && !customLabel) {
      fwToast("Please specify a custom label for OTHER category.", "error");
      return;
    }
    const amount = Number(document.getElementById("tx-amount").value);
    const txDate = document.getElementById("tx-date").value;
    const debtId = cat.name === "EMI" && document.getElementById("tx-debt").value ? Number(document.getElementById("tx-debt").value) : null;
    const policyId = cat.name === "INSURANCE_PREMIUM" && document.getElementById("tx-policy").value ? Number(document.getElementById("tx-policy").value) : null;

    const txId = fwNextId(live, "transactions");
    live.transactions.push({
      transactionId: txId,
      userId,
      categoryId,
      amount,
      transactionDate: txDate,
      debtId,
      policyId,
      customLabel: customLabel || null,
    });
    fwAddAudit(live, userId, "TRANSACTION_ADDED", "financial_transactions", txId);

    const exceeded = cat.type === "EXPENSE" ? checkAndNotifyBudgetExceeded(live, txDate) : false;
    fwSaveDB(live);

    document.getElementById("tx-amount").value = "";
    document.getElementById("tx-custom-label").value = "";
    if (exceeded) {
      fwToast("Transaction saved — WARNING: Monthly budget exceeded! Notification sent.", "warning");
    } else {
      fwToast("Transaction recorded!", "success");
    }
    renderAll();
  });

  document.getElementById("budget-form").addEventListener("submit", (e) => {
    e.preventDefault();
    const live = fwLoadDB();
    const categoryId = Number(document.getElementById("budget-category").value);
    const monthVal = document.getElementById("budget-month").value;
    const budgetMonth = monthVal + "-01";
    const plannedAmount = Number(document.getElementById("budget-amount").value);

    const existing = live.budgets.find((b) => b.userId === userId && b.categoryId === categoryId && b.budgetMonth === budgetMonth);
    if (existing) {
      existing.plannedAmount = plannedAmount;
      fwAddAudit(live, userId, "BUDGET_UPDATED", "budgets", existing.budgetId);
      fwToast("Budget updated!", "success");
    } else {
      const budgetId = fwNextId(live, "budgets");
      live.budgets.push({ budgetId, userId, categoryId, budgetMonth, plannedAmount, debtId: null, policyId: null });
      fwAddAudit(live, userId, "BUDGET_CREATED", "budgets", budgetId);
      fwToast("Monthly budget saved!", "success");
    }
    fwSaveDB(live);
    document.getElementById("budget-amount").value = "";
    renderAll();
  });

  document.getElementById("debt-form").addEventListener("submit", (e) => {
    e.preventDefault();
    const live = fwLoadDB();
    const debtType = document.getElementById("debt-type").value;
    const customLabel = document.getElementById("debt-custom-label").value.trim();
    if (debtType === "OTHER" && !customLabel) {
      fwToast("Please specify a custom label for OTHER loan type.", "error");
      return;
    }
    const debtId = fwNextId(live, "debts");
    live.debts.push({
      debtId,
      userId,
      debtType,
      originalAmount: Number(document.getElementById("debt-amount").value),
      interestRate: Number(document.getElementById("debt-rate").value),
      monthlyPayment: Number(document.getElementById("debt-emi").value),
      customLabel: debtType === "OTHER" ? customLabel : null,
    });
    fwAddAudit(live, userId, "DEBT_ADDED", "debts", debtId);
    fwSaveDB(live);
    e.target.reset();
    document.getElementById("debt-custom-wrap").classList.add("d-none");
    fwToast("Loan / debt added!", "success");
    renderAll();
  });

  document.getElementById("policy-form").addEventListener("submit", (e) => {
    e.preventDefault();
    const live = fwLoadDB();
    const insuranceType = document.getElementById("policy-type").value;
    const customLabel = document.getElementById("policy-custom-label").value.trim();
    if (insuranceType === "OTHER" && !customLabel) {
      fwToast("Please specify a custom label for OTHER insurance type.", "error");
      return;
    }
    const policyId = fwNextId(live, "policies");
    live.policies.push({
      policyId,
      userId,
      insuranceType,
      coverageAmount: Number(document.getElementById("policy-cov").value),
      annualPremium: Number(document.getElementById("policy-prem").value),
      endDate: document.getElementById("policy-end").value,
      customLabel: insuranceType === "OTHER" ? customLabel : null,
    });
    fwAddAudit(live, userId, "POLICY_ADDED", "insurance_policies", policyId);
    fwSaveDB(live);
    e.target.reset();
    document.getElementById("policy-end").value = `${new Date().getFullYear() + 1}-12-31`;
    document.getElementById("policy-custom-wrap").classList.add("d-none");
    fwToast("Insurance policy added!", "success");
    renderAll();
  });

  document.getElementById("goal-form").addEventListener("submit", (e) => {
    e.preventDefault();
    const live = fwLoadDB();
    const goalType = document.getElementById("goal-type").value;
    const customLabel = document.getElementById("goal-custom-label").value.trim();
    if (goalType === "OTHER" && !customLabel) {
      fwToast("Please specify a custom label for OTHER goal type.", "error");
      return;
    }
    const goalId = fwNextId(live, "goals");
    live.goals.push({
      goalId,
      userId,
      goalType,
      targetAmount: Number(document.getElementById("goal-target").value),
      targetDate: document.getElementById("goal-date").value,
      status: "IN_PROGRESS",
      customLabel: goalType === "OTHER" ? customLabel : null,
    });
    fwAddAudit(live, userId, "GOAL_ADDED", "financial_goals", goalId);
    fwSaveDB(live);
    e.target.reset();
    document.getElementById("goal-date").value = `${new Date().getFullYear() + 3}-12-31`;
    document.getElementById("goal-custom-wrap").classList.add("d-none");
    fwToast("Financial goal added!", "success");
    renderAll();
  });

  document.getElementById("savings-form").addEventListener("submit", (e) => {
    e.preventDefault();
    const live = fwLoadDB();
    const savingsType = document.getElementById("savings-type").value;
    const goalVal = document.getElementById("savings-goal").value;
    if (savingsType === "GOAL" && !goalVal) {
      fwToast("Please create a goal first or switch Savings Type to GENERAL.", "error");
      return;
    }
    const savingsId = fwNextId(live, "savings");
    live.savings.push({
      savingsId,
      userId,
      savingsType,
      goalId: savingsType === "GOAL" ? Number(goalVal) : null,
      amount: Number(document.getElementById("savings-amount").value),
      entryDate: document.getElementById("savings-date").value,
    });
    fwAddAudit(live, userId, "SAVINGS_RECORDED", "savings", savingsId);
    fwSaveDB(live);
    document.getElementById("savings-amount").value = "";
    fwToast("Savings entry recorded!", "success");
    renderAll();
  });

  initSelects();
  renderAll();
});
