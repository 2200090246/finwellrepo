/* Change Password for ALL 3 Roles (USER, ADVISOR, ADMIN) */

document.addEventListener("DOMContentLoaded", () => {
  const ctx = fwRequireAuth(["USER", "ADVISOR", "ADMIN"]);
  if (!ctx) return;

  const db = fwLoadDB();
  const user = fwGetUser(db, ctx.user.userId);
  fwRenderSidebar("change-password", user, db);

  document.getElementById("pw-avatar").textContent = user.fullName.charAt(0).toUpperCase();
  document.getElementById("pw-user-name").textContent = user.fullName;
  document.getElementById("pw-user-meta").textContent = `${user.email} · ${user.role}`;

  document.getElementById("change-password-form").addEventListener("submit", (e) => {
    e.preventDefault();
    const errEl = document.getElementById("pw-error");
    const okEl = document.getElementById("pw-success");
    errEl.classList.add("d-none");
    okEl.classList.add("d-none");

    const currentPw = document.getElementById("pw-current").value;
    const newPw = document.getElementById("pw-new").value;
    const confirmPw = document.getElementById("pw-confirm").value;

    const live = fwLoadDB();
    const liveUser = fwGetUser(live, user.userId);

    if (!liveUser || liveUser.passwordHash !== fwHashPassword(currentPw)) {
      errEl.textContent = "Current password is incorrect.";
      errEl.classList.remove("d-none");
      return;
    }
    if (newPw.length < 6) {
      errEl.textContent = "New password must be at least 6 characters.";
      errEl.classList.remove("d-none");
      return;
    }
    if (newPw !== confirmPw) {
      errEl.textContent = "New password and confirmation do not match.";
      errEl.classList.remove("d-none");
      return;
    }
    if (newPw === currentPw) {
      errEl.textContent = "New password must be different from your current password.";
      errEl.classList.remove("d-none");
      return;
    }

    liveUser.passwordHash = fwHashPassword(newPw);
    fwAddAudit(live, liveUser.userId, "PASSWORD_CHANGED", "users", liveUser.userId);
    fwSaveDB(live);

    document.getElementById("change-password-form").reset();
    okEl.textContent = "Password updated successfully! Use your new password on your next login.";
    okEl.classList.remove("d-none");
    fwToast("Password changed successfully!", "success");
  });
});
