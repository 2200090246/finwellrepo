/* =========================================================================
   FinWell Multi-Page Web Prototype — Shared localStorage Engine
   Exact parity with FinWell Java/JDBC/PostgreSQL Schema v2
   ========================================================================= */

const FW_STORAGE_KEY = "finwell_multipage_db_v1";
const FW_SESSION_KEY = "finwell_multipage_session_v1";

const FW_SPECIALIZATIONS = [
  "DEBT_MANAGEMENT",
  "RETIREMENT_PLANNING",
  "INVESTMENT",
  "INSURANCE",
  "BUDGETING_AND_SAVINGS",
  "TAX_PLANNING",
  "GENERAL",
];

const FW_DEBT_TYPES = ["HOME_LOAN", "CAR_LOAN", "EDUCATION_LOAN", "PERSONAL_LOAN", "CREDIT_CARD", "OTHER"];
const FW_INSURANCE_TYPES = ["HEALTH", "LIFE", "VEHICLE", "HOME", "OTHER"];
const FW_GOAL_TYPES = ["HOME", "EDUCATION", "RETIREMENT", "VEHICLE", "TRAVEL", "OTHER"];
const FW_SAVINGS_TYPES = ["GOAL", "GENERAL"];

const FW_CATEGORIES = [
  { categoryId: 1, name: "SALARY", type: "INCOME", isEssential: false },
  { categoryId: 2, name: "BUSINESS", type: "INCOME", isEssential: false },
  { categoryId: 3, name: "OTHER_INCOME", type: "INCOME", isEssential: false },
  { categoryId: 4, name: "RENT", type: "EXPENSE", isEssential: true },
  { categoryId: 5, name: "GROCERIES", type: "EXPENSE", isEssential: true },
  { categoryId: 6, name: "UTILITIES", type: "EXPENSE", isEssential: true },
  { categoryId: 7, name: "EMI", type: "EXPENSE", isEssential: true },
  { categoryId: 8, name: "INSURANCE_PREMIUM", type: "EXPENSE", isEssential: true },
  { categoryId: 9, name: "EDUCATION", type: "EXPENSE", isEssential: true },
  { categoryId: 10, name: "HEALTHCARE", type: "EXPENSE", isEssential: true },
  { categoryId: 11, name: "TRANSPORT", type: "EXPENSE", isEssential: true },
  { categoryId: 12, name: "DINING_OUT", type: "EXPENSE", isEssential: false },
  { categoryId: 13, name: "ENTERTAINMENT", type: "EXPENSE", isEssential: false },
  { categoryId: 14, name: "SHOPPING", type: "EXPENSE", isEssential: false },
  { categoryId: 15, name: "SUBSCRIPTIONS", type: "EXPENSE", isEssential: false },
  { categoryId: 16, name: "TRAVEL", type: "EXPENSE", isEssential: false },
  { categoryId: 17, name: "OTHER_EXPENSE", type: "EXPENSE", isEssential: false },
];

const FW_RISK_TYPES = [
  { riskTypeId: 1, name: "HIGH_DEBT_BURDEN", recommendationText: "Your loan EMIs exceed 40% of monthly income. Prioritise clearing high-interest debt like credit cards first." },
  { riskTypeId: 2, name: "INSUFFICIENT_INSURANCE", recommendationText: "Your insurance coverage looks low relative to your income and dependents. Review health and life cover." },
  { riskTypeId: 3, name: "OVERSPENDING", recommendationText: "Non-essential spending is above 30% of income or exceeds your monthly budget. Set category budgets and track weekly." },
  { riskTypeId: 4, name: "NO_SAVINGS_RATE", recommendationText: "You are saving less than 10% of income. Automate a monthly transfer to savings." },
  { riskTypeId: 5, name: "GOAL_BEHIND_SCHEDULE", recommendationText: "One or more goals are behind their target pace. Increase monthly contributions or extend the timeline." },
  { riskTypeId: 6, name: "HIGH_INTEREST_DEBT", recommendationText: "You carry high-interest debt. Consider consolidation or aggressive repayment of the costliest loan." },
  { riskTypeId: 7, name: "RETIREMENT_GAP", recommendationText: "Retirement savings progress is low for your age. Start or increase a long-term contribution now." },
];

function fwHashPassword(plain) {
  let h1 = 0xdeadbeef ^ plain.length;
  let h2 = 0x41c6ce57 ^ plain.length;
  for (let i = 0; i < plain.length; i++) {
    const ch = plain.charCodeAt(i);
    h1 = Math.imul(h1 ^ ch, 2654435761);
    h2 = Math.imul(h2 ^ ch, 1597334677);
  }
  h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^ Math.imul(h2 ^ (h2 >>> 13), 3266489909);
  h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^ Math.imul(h1 ^ (h1 >>> 13), 3266489909);
  return "fw$" + (h2 >>> 0).toString(16).padStart(8, "0") + (h1 >>> 0).toString(16).padStart(8, "0");
}

function fwToday() { return new Date().toISOString().slice(0, 10); }
function fwNowISO() { return new Date().toISOString(); }
function fwMonthStart(dateStr) {
  if (!dateStr) {
    const d = new Date();
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-01`;
  }
  return dateStr.slice(0, 7) + "-01";
}

function fwNextId(db, key) {
  db.seq[key] = (db.seq[key] || 0) + 1;
  return db.seq[key];
}

function fwAddAudit(db, actorUserId, action, entityType, entityId = null) {
  db.auditLogs.push({
    logId: fwNextId(db, "auditLogs"),
    actorUserId,
    action,
    entityType,
    entityId,
    createdAt: fwNowISO(),
  });
}

function fwAddNotification(db, recipientUserId, senderUserId, type, title, message, broadcastGroupId = null) {
  db.notifications.push({
    notificationId: fwNextId(db, "notifications"),
    recipientUserId,
    senderUserId,
    notificationType: type,
    broadcastGroupId,
    title,
    message,
    isRead: false,
    createdAt: fwNowISO(),
  });
}

function fwCreateSeedDB() {
  const mStart = fwMonthStart();
  const today = fwToday();
  const db = {
    seq: {
      users: 6, auditLogs: 0, debts: 3, policies: 3, transactions: 6,
      budgets: 2, goals: 3, savings: 3, scores: 0, consultations: 2,
      actionPlans: 1, actionPlanItems: 2, notifications: 2,
    },
    users: [
      { userId: 1, role: "ADMIN", email: "admin@finwell.com", passwordHash: fwHashPassword("admin123"), fullName: "FinWell Admin", phone: "9999999999", status: "ACTIVE" },
      { userId: 2, role: "ADVISOR", email: "priya@finwell.com", passwordHash: fwHashPassword("password123"), fullName: "Priya Sharma", phone: "9876543210", status: "ACTIVE" },
      { userId: 3, role: "ADVISOR", email: "arjun@finwell.com", passwordHash: fwHashPassword("password123"), fullName: "Arjun Rao", phone: "9876543211", status: "ACTIVE" },
      { userId: 4, role: "ADVISOR", email: "karthik@finwell.com", passwordHash: fwHashPassword("password123"), fullName: "Karthik Menon", phone: "9876543212", status: "ACTIVE" },
      { userId: 5, role: "USER", email: "rahul@test.com", passwordHash: fwHashPassword("rahul123"), fullName: "Rahul Verma", phone: "9000000001", status: "ACTIVE" },
      { userId: 6, role: "USER", email: "sneha@test.com", passwordHash: fwHashPassword("sneha123"), fullName: "Sneha Nair", phone: "9000000002", status: "ACTIVE" },
    ],
    userProfiles: [
      { userId: 5, dateOfBirth: "1995-05-10", monthlyIncomeDeclared: 50000 },
      { userId: 6, dateOfBirth: "1996-08-15", monthlyIncomeDeclared: 100000 },
    ],
    companyProfiles: [
      { staffId: 2, employeeCode: "ADV001", specialization: "DEBT_MANAGEMENT" },
      { staffId: 3, employeeCode: "ADV002", specialization: "DEBT_MANAGEMENT" },
      { staffId: 4, employeeCode: "ADV003", specialization: "INSURANCE" },
    ],
    auditLogs: [],
    debts: [
      { debtId: 1, userId: 5, debtType: "HOME_LOAN", originalAmount: 2000000, interestRate: 9.0, monthlyPayment: 15000, customLabel: null },
      { debtId: 2, userId: 5, debtType: "CREDIT_CARD", originalAmount: 200000, interestRate: 24.0, monthlyPayment: 10000, customLabel: null },
      { debtId: 3, userId: 6, debtType: "CAR_LOAN", originalAmount: 600000, interestRate: 9.0, monthlyPayment: 15000, customLabel: null },
    ],
    policies: [
      { policyId: 1, userId: 5, insuranceType: "HEALTH", coverageAmount: 500000, annualPremium: 12000, endDate: "2027-12-31", customLabel: null },
      { policyId: 2, userId: 6, insuranceType: "HEALTH", coverageAmount: 1000000, annualPremium: 15000, endDate: "2027-12-31", customLabel: null },
      { policyId: 3, userId: 6, insuranceType: "LIFE", coverageAmount: 11000000, annualPremium: 25000, endDate: "2045-12-31", customLabel: null },
    ],
    transactions: [
      { transactionId: 1, userId: 5, categoryId: 1, amount: 50000, transactionDate: today, debtId: null, policyId: null, customLabel: null },
      { transactionId: 2, userId: 5, categoryId: 12, amount: 18000, transactionDate: today, debtId: null, policyId: null, customLabel: null },
      { transactionId: 3, userId: 5, categoryId: 4, amount: 6000, transactionDate: today, debtId: null, policyId: null, customLabel: null },
      { transactionId: 4, userId: 6, categoryId: 1, amount: 100000, transactionDate: today, debtId: null, policyId: null, customLabel: null },
      { transactionId: 5, userId: 6, categoryId: 4, amount: 15000, transactionDate: today, debtId: null, policyId: null, customLabel: null },
      { transactionId: 6, userId: 6, categoryId: 12, amount: 5000, transactionDate: today, debtId: null, policyId: null, customLabel: null },
    ],
    budgets: [
      { budgetId: 1, userId: 5, categoryId: 12, budgetMonth: mStart, plannedAmount: 20000, debtId: null, policyId: null },
      { budgetId: 2, userId: 6, categoryId: 4, budgetMonth: mStart, plannedAmount: 25000, debtId: null, policyId: null },
    ],
    goals: [
      { goalId: 1, userId: 5, goalType: "HOME", targetAmount: 1000000, targetDate: "2032-12-31", status: "IN_PROGRESS", customLabel: null },
      { goalId: 2, userId: 6, goalType: "RETIREMENT", targetAmount: 500000, targetDate: "2040-01-01", status: "IN_PROGRESS", customLabel: null },
      { goalId: 3, userId: 6, goalType: "TRAVEL", targetAmount: 100000, targetDate: "2028-01-01", status: "ACHIEVED", customLabel: null },
    ],
    savings: [
      { savingsId: 1, userId: 5, savingsType: "GOAL", goalId: 1, amount: 200000, entryDate: today },
      { savingsId: 2, userId: 6, savingsType: "GOAL", goalId: 2, amount: 400000, entryDate: today },
      { savingsId: 3, userId: 6, savingsType: "GOAL", goalId: 3, amount: 100000, entryDate: today },
    ],
    wellnessScores: [],
    scoreComponents: [],
    identifiedRisks: [],
    consultations: [
      {
        consultationId: 1, userId: 5, specialization: "DEBT_MANAGEMENT",
        description: "Credit card interest is 24% and monthly EMIs take half my salary. Need a repayment plan.",
        status: "REQUESTED", requestedAt: fwNowISO(), advisorId: null,
        acceptedAt: null, reviewedAt: null, completedAt: null,
        feedbackRating: null, feedbackComment: null,
      },
      {
        consultationId: 2, userId: 6, specialization: "DEBT_MANAGEMENT",
        description: "Review my car loan payoff timeline and retirement savings pace.",
        status: "COMPLETED",
        requestedAt: new Date(Date.now() - 86400000 * 5).toISOString(),
        advisorId: 2,
        acceptedAt: new Date(Date.now() - 86400000 * 4).toISOString(),
        reviewedAt: new Date(Date.now() - 86400000 * 3).toISOString(),
        completedAt: new Date(Date.now() - 86400000 * 2).toISOString(),
        feedbackRating: 5,
        feedbackComment: "Very clear advice and practical action plan. Highly recommended!",
      },
    ],
    actionPlans: [
      { planId: 1, consultationId: 2, recommendations: "Keep car loan on schedule and increase monthly retirement SIP by 10%.", status: "ACTIVE" },
    ],
    actionPlanItems: [
      { itemId: 1, planId: 1, description: "Automate Rs. 15,000 monthly transfer to retirement goal", dueDate: "2027-01-15", status: "DONE" },
      { itemId: 2, planId: 1, description: "Review health insurance floater before renewal date", dueDate: "2027-02-28", status: "PENDING" },
    ],
    notifications: [
      {
        notificationId: 1, recipientUserId: 5, senderUserId: null, notificationType: "SYSTEM",
        broadcastGroupId: null, title: "Budget Exceeded",
        message: `Your expenses (Rs. 24000.00) exceeded your planned budget (Rs. 20000.00) for ${mStart.slice(0, 7)}.`,
        isRead: false, createdAt: fwNowISO(),
      },
      {
        notificationId: 2, recipientUserId: 6, senderUserId: 2, notificationType: "REQUEST_UPDATE",
        broadcastGroupId: null, title: "Consultation Completed",
        message: "Your consultation #2 is complete. Thank you for sharing your feedback.",
        isRead: true, createdAt: new Date(Date.now() - 86400000 * 2).toISOString(),
      },
    ],
  };

  fwAddAudit(db, 1, "SYSTEM_SEEDED", "users", 1);
  fwAddAudit(db, 5, "CONSULTATION_REQUESTED", "consultation_requests", 1);
  fwAddAudit(db, 2, "CONSULTATION_COMPLETED", "consultation_requests", 2);
  fwAddAudit(db, 6, "ADVISOR_FEEDBACK_SUBMITTED", "consultation_requests", 2);

  fwCalculateScore(db, 5);
  fwCalculateScore(db, 6);
  return db;
}

function fwLoadDB() {
  const raw = localStorage.getItem(FW_STORAGE_KEY);
  if (!raw) {
    const seed = fwCreateSeedDB();
    fwSaveDB(seed);
    return seed;
  }
  try { return JSON.parse(raw); }
  catch {
    const seed = fwCreateSeedDB();
    fwSaveDB(seed);
    return seed;
  }
}

function fwSaveDB(db) { localStorage.setItem(FW_STORAGE_KEY, JSON.stringify(db)); }
function fwResetDB() { const s = fwCreateSeedDB(); fwSaveDB(s); fwSetSession(null); return s; }
function fwGetSession() { const v = localStorage.getItem(FW_SESSION_KEY); return v ? Number(v) : null; }
function fwSetSession(id) { id === null ? localStorage.removeItem(FW_SESSION_KEY) : localStorage.setItem(FW_SESSION_KEY, String(id)); }

function fwGetCategory(id) { return FW_CATEGORIES.find((c) => c.categoryId === Number(id)); }
function fwGetUser(db, id) { return db.users.find((u) => u.userId === Number(id)); }
function fwGetUserProfile(db, id) { return db.userProfiles.find((p) => p.userId === Number(id)); }
function fwGetCompanyProfile(db, id) { return db.companyProfiles.find((c) => c.staffId === Number(id)); }

function fwGetLatestScore(db, userId) {
  return db.wellnessScores
    .filter((s) => s.userId === Number(userId))
    .sort((a, b) => b.calculatedAt.localeCompare(a.calculatedAt) || b.scoreId - a.scoreId)[0] || null;
}

function fwGetGoalProgress(db, userId) {
  return db.goals
    .filter((g) => g.userId === Number(userId))
    .sort((a, b) => a.targetDate.localeCompare(b.targetDate))
    .map((g) => {
      const saved = db.savings
        .filter((s) => s.userId === Number(userId) && s.goalId === g.goalId)
        .reduce((acc, s) => acc + Number(s.amount), 0);
      const pct = g.targetAmount > 0 ? Math.min(100, (saved / g.targetAmount) * 100) : 0;
      return { ...g, savedAmount: saved, progressPercent: Math.round(pct * 100) / 100 };
    });
}

function fwHasFinancialData(db, userId) {
  const uid = Number(userId);
  const profile = fwGetUserProfile(db, uid);
  const declaredIncome = profile && Number(profile.monthlyIncomeDeclared) > 0;
  return Boolean(
    declaredIncome ||
    db.transactions.some((t) => t.userId === uid) ||
    db.budgets.some((b) => b.userId === uid) ||
    db.debts.some((d) => d.userId === uid) ||
    db.policies.some((p) => p.userId === uid) ||
    db.goals.some((g) => g.userId === uid) ||
    db.savings.some((s) => s.userId === uid)
  );
}

function fwCalculateScore(db, userId) {
  if (!fwHasFinancialData(db, userId)) {
    return null;
  }
  const profile = fwGetUserProfile(db, userId);
  const txs = db.transactions.filter((t) => t.userId === userId);
  const mStart = fwMonthStart();
  let totalIncome = 0, totalExpenses = 0, nonEss = 0, monthExpenses = 0;

  txs.forEach((t) => {
    const c = fwGetCategory(t.categoryId);
    if (!c) return;
    if (c.type === "INCOME") totalIncome += Number(t.amount);
    else {
      totalExpenses += Number(t.amount);
      if (!c.isEssential) nonEss += Number(t.amount);
      if (fwMonthStart(t.transactionDate) === mStart) monthExpenses += Number(t.amount);
    }
  });

  const monthlyIncome = profile && profile.monthlyIncomeDeclared > 0 ? Number(profile.monthlyIncomeDeclared) : totalIncome;
  const plannedBudget = db.budgets
    .filter((b) => b.userId === userId && b.budgetMonth === mStart)
    .reduce((acc, b) => acc + Number(b.plannedAmount), 0);

  const debts = db.debts.filter((d) => d.userId === userId);
  const totalEmi = debts.reduce((s, d) => s + Number(d.monthlyPayment), 0);
  const highInterest = debts.some((d) => Number(d.interestRate) >= 18);

  const policies = db.policies.filter((p) => p.userId === userId);
  const totalCoverage = policies.reduce((s, p) => s + Number(p.coverageAmount), 0);
  const hasHealth = policies.some((p) => p.insuranceType === "HEALTH");
  const hasLife = policies.some((p) => p.insuranceType === "LIFE");

  const goals = fwGetGoalProgress(db, userId);
  const totalSavings = db.savings.filter((s) => s.userId === userId).reduce((s, x) => s + Number(x.amount), 0);

  let budgetingScore;
  if (plannedBudget > 0) {
    const r = monthExpenses / plannedBudget;
    budgetingScore = r <= 0.85 ? 100 : r <= 1.0 ? 85 : r <= 1.15 ? 60 : r <= 1.3 ? 40 : 20;
  } else if (monthlyIncome <= 0) {
    budgetingScore = totalExpenses === 0 ? 50 : 30;
  } else {
    const r = nonEss / monthlyIncome;
    budgetingScore = r <= 0.2 ? 95 : r <= 0.3 ? 80 : r <= 0.45 ? 55 : 30;
  }

  let debtScore;
  if (debts.length === 0 || totalEmi === 0) debtScore = 100;
  else if (monthlyIncome <= 0) debtScore = 20;
  else {
    const dti = totalEmi / monthlyIncome;
    debtScore = dti <= 0.2 ? 90 : dti <= 0.3 ? 75 : dti <= 0.4 ? 55 : dti <= 0.55 ? 35 : 15;
  }

  let insuranceScore;
  if (totalCoverage <= 0) insuranceScore = 10;
  else {
    const annual = monthlyIncome * 12;
    const cov = annual > 0 ? Math.min(70, (totalCoverage / (annual * 10)) * 70) : 50;
    insuranceScore = Math.max(0, Math.min(100, Math.round(cov + (hasHealth ? 15 : 0) + (hasLife ? 15 : 0))));
  }

  let goalScore;
  const activeGoals = goals.filter((g) => g.status !== "CANCELLED");
  if (activeGoals.length === 0) goalScore = 40;
  else {
    const sum = activeGoals.reduce((s, g) => s + (g.status === "ACHIEVED" ? 100 : g.progressPercent), 0);
    goalScore = Math.max(0, Math.min(100, Math.round(sum / activeGoals.length)));
  }

  const overall = Math.round((budgetingScore + debtScore + insuranceScore + goalScore) / 4);
  const scoreId = fwNextId(db, "scores");
  const row = { scoreId, userId, score: overall, calculatedAt: fwNowISO() };
  db.wellnessScores.push(row);
  db.scoreComponents.push(
    { scoreId, component: "BUDGETING", componentScore: budgetingScore },
    { scoreId, component: "DEBT_MANAGEMENT", componentScore: debtScore },
    { scoreId, component: "INSURANCE_COVER", componentScore: insuranceScore },
    { scoreId, component: "GOAL_PROGRESS", componentScore: goalScore }
  );

  const addRisk = (name, severity) => {
    const rt = FW_RISK_TYPES.find((r) => r.name === name);
    if (rt) db.identifiedRisks.push({ scoreId, riskTypeId: rt.riskTypeId, severity });
  };
  if (monthlyIncome > 0 && totalEmi / monthlyIncome > 0.4) {
    addRisk("HIGH_DEBT_BURDEN", totalEmi / monthlyIncome > 0.55 ? "HIGH" : "MEDIUM");
  }
  if (monthlyIncome > 0 && totalCoverage < monthlyIncome * 12 * 5) {
    addRisk("INSUFFICIENT_INSURANCE", totalCoverage === 0 ? "HIGH" : "MEDIUM");
  }
  let overspendSev = null;
  if (plannedBudget > 0 && monthExpenses > plannedBudget) {
    overspendSev = monthExpenses > plannedBudget * 1.15 ? "HIGH" : "MEDIUM";
  }
  if (monthlyIncome > 0 && nonEss / monthlyIncome > 0.3) {
    const ns = nonEss / monthlyIncome > 0.45 ? "HIGH" : "MEDIUM";
    if (!overspendSev || ns === "HIGH") overspendSev = ns;
  }
  if (overspendSev) addRisk("OVERSPENDING", overspendSev);
  if (monthlyIncome > 0 && totalSavings < monthlyIncome * 0.1) {
    addRisk("NO_SAVINGS_RATE", totalSavings <= 0 ? "HIGH" : "MEDIUM");
  }
  if (highInterest) addRisk("HIGH_INTEREST_DEBT", "HIGH");
  if (goals.some((g) => g.status === "IN_PROGRESS" && g.progressPercent < 25)) addRisk("GOAL_BEHIND_SCHEDULE", "LOW");
  if (!goals.some((g) => g.goalType === "RETIREMENT" && g.status !== "CANCELLED")) addRisk("RETIREMENT_GAP", "LOW");

  fwAddAudit(db, userId, "WELLNESS_SCORE_CALCULATED", "wellness_scores", scoreId);
  return row;
}

function fwGetAdvisorStats(db, advisorId) {
  const u = fwGetUser(db, advisorId);
  const cp = fwGetCompanyProfile(db, advisorId);
  const assigned = db.consultations.filter(
    (c) => c.advisorId === advisorId && (c.status === "ACCEPTED" || c.status === "COMPLETED")
  );
  const rated = assigned.filter((c) => c.feedbackRating !== null);
  return {
    advisorId,
    fullName: u?.fullName || "Unknown",
    email: u?.email || "",
    status: u?.status || "",
    employeeCode: cp?.employeeCode || "-",
    specialization: cp?.specialization || "GENERAL",
    totalAssigned: assigned.length,
    reviewedCount: assigned.filter((c) => c.reviewedAt !== null).length,
    notReviewedCount: assigned.filter((c) => c.reviewedAt === null && c.status === "ACCEPTED").length,
    completedCount: assigned.filter((c) => c.status === "COMPLETED").length,
    averageRating: rated.length ? Math.round((rated.reduce((s, c) => s + Number(c.feedbackRating), 0) / rated.length) * 100) / 100 : null,
    feedbackCount: rated.length,
  };
}
