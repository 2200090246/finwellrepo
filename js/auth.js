/* Login, Registration, Quick Demo Autofill & Reset Demo DB */

document.addEventListener("DOMContentLoaded", () => {
  const db = fwLoadDB();
  const params = new URLSearchParams(window.location.search);

  // Switch to Register tab if ?tab=register
  if (params.get("tab") === "register") {
    const regTabBtn = document.getElementById("tab-register-btn");
    if (regTabBtn && window.bootstrap) {
      new bootstrap.Tab(regTabBtn).show();
    }
  }

  // Prefill demo credentials if ?demo=...
  const demoMap = {
    admin: ["admin@finwell.com", "admin123"],
    priya: ["priya@finwell.com", "password123"],
    karthik: ["karthik@finwell.com", "password123"],
    rahul: ["rahul@test.com", "rahul123"],
    sneha: ["sneha@test.com", "sneha123"],
  };
  const demoKey = params.get("demo");
  if (demoKey && demoMap[demoKey]) {
    document.getElementById("login-email").value = demoMap[demoKey][0];
    document.getElementById("login-password").value = demoMap[demoKey][1];
    fwToast(`Prefilled ${demoKey} demo credentials — click Sign In.`, "info");
  }

  // Redirect helper by role
  function redirectByRole(role) {
    if (role === "ADMIN") window.location.href = "admin-dashboard.html";
    else if (role === "ADVISOR") window.location.href = "advisor-dashboard.html";
    else window.location.href = "user-dashboard.html";
  }

  // Quick Demo buttons
  document.querySelectorAll(".demo-btn").forEach((btn) => {
    btn.addEventListener("click", () => {
      document.getElementById("login-email").value = btn.dataset.email;
      document.getElementById("login-password").value = btn.dataset.pass;
      const loginTabBtn = document.getElementById("tab-login-btn");
      if (loginTabBtn && window.bootstrap) {
        new bootstrap.Tab(loginTabBtn).show();
      }
      document.getElementById("login-error").classList.add("d-none");
      fwToast("Credentials filled. Click Sign In!", "info");
    });
  });

  // Reset demo data button
  document.getElementById("reset-demo-btn").addEventListener("click", () => {
    if (!confirm("Reset all FinWell localStorage data back to the initial demo seed?")) return;
    fwResetDB();
    fwToast("Demo data restored to default seed!", "success");
    document.getElementById("login-form").reset();
  });

  // Login submit
  document.getElementById("login-form").addEventListener("submit", (e) => {
    e.preventDefault();
    const errEl = document.getElementById("login-error");
    errEl.classList.add("d-none");

    const liveDb = fwLoadDB();
    const email = document.getElementById("login-email").value.trim().toLowerCase();
    const password = document.getElementById("login-password").value;

    const user = liveDb.users.find((u) => u.email.toLowerCase() === email);
    if (!user || user.passwordHash !== fwHashPassword(password)) {
      errEl.textContent = "Invalid email or password.";
      errEl.classList.remove("d-none");
      return;
    }
    if (user.status !== "ACTIVE") {
      errEl.textContent = `Your account is currently ${user.status}. Please contact Admin.`;
      errEl.classList.remove("d-none");
      return;
    }

    fwSetSession(user.userId);
    fwAddAudit(liveDb, user.userId, "USER_LOGIN", "users", user.userId);
    fwSaveDB(liveDb);
    redirectByRole(user.role);
  });

  // Register submit (USER role only)
  document.getElementById("register-form").addEventListener("submit", (e) => {
    e.preventDefault();
    const errEl = document.getElementById("register-error");
    errEl.classList.add("d-none");

    const liveDb = fwLoadDB();
    const fullName = document.getElementById("reg-name").value.trim();
    const phone = document.getElementById("reg-phone").value.trim();
    const email = document.getElementById("reg-email").value.trim().toLowerCase();
    const password = document.getElementById("reg-password").value;
    const confirmPw = document.getElementById("reg-confirm").value;
    const dob = document.getElementById("reg-dob").value || null;
    const income = Number(document.getElementById("reg-income").value || 0);

    if (!fullName || !phone || !email) {
      errEl.textContent = "Full name, phone, and email are required.";
      errEl.classList.remove("d-none");
      return;
    }
    if (password.length < 6) {
      errEl.textContent = "Password must be at least 6 characters.";
      errEl.classList.remove("d-none");
      return;
    }
    if (password !== confirmPw) {
      errEl.textContent = "Passwords do not match.";
      errEl.classList.remove("d-none");
      return;
    }
    if (liveDb.users.some((u) => u.email.toLowerCase() === email)) {
      errEl.textContent = "Email is already registered.";
      errEl.classList.remove("d-none");
      return;
    }

    const userId = fwNextId(liveDb, "users");
    liveDb.users.push({
      userId,
      role: "USER",
      email,
      passwordHash: fwHashPassword(password),
      fullName,
      phone,
      status: "ACTIVE",
    });
    liveDb.userProfiles.push({
      userId,
      dateOfBirth: dob,
      monthlyIncomeDeclared: income >= 0 ? income : 0,
    });
    fwAddAudit(liveDb, userId, "USER_REGISTERED", "users", userId);
    fwAddNotification(
      liveDb,
      userId,
      null,
      "SYSTEM",
      "Welcome to FinWell!",
      "Your account is ready. Complete your profile and add your income, expenses, budgets, loans, insurance, or goals to unlock your Wellness Score."
    );
    if (income > 0) {
      fwCalculateScore(liveDb, userId);
    }
    fwSaveDB(liveDb);

    fwSetSession(userId);
    redirectByRole("USER");
  });

  // If already logged in and active, keep db fresh silently
  if (db) {
    const existing = fwGetSession();
    if (existing && !demoKey && params.get("tab") !== "register") {
      const u = fwGetUser(db, existing);
      if (u && u.status === "ACTIVE") {
        // Show subtle quick-continue toast
        fwToast(`Signed in as ${u.fullName} (${u.role}).`, "info");
      }
    }
  }
});
