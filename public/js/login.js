// login.js: used by login.html (users) and admin-login.html (admins).

// Only allow pages of this site after login, never a full web address.
function nextPage() {
  const next = new URLSearchParams(location.search).get("next") || "";
  return /^[a-z]+\.html(\?[A-Za-z0-9=&,-]*)?$/.test(next) ? next : "index.html";
}

function goTo(user) {
  location.href = user.role === "admin" ? "admin.html" : nextPage();
}

function connect(formId, path, readForm) {
  const form = document.getElementById(formId);
  if (!form) return;
  form.addEventListener("submit", async (event) => {
    event.preventDefault();
    const button = form.querySelector("button");
    button.disabled = true;
    const answer = await api("POST", path, readForm(form));
    button.disabled = false;
    form.querySelector(".error").textContent = answer.error || "";
    if (!answer.error) goTo(answer.user);
  });
}

const value = (id) => document.getElementById(id).value;

connect("login", "/api/login", (form) => ({ email: value("email"), password: value("password"), area: form.dataset.area }));
connect("register", "/api/register", () => ({ name: value("new-name"), email: value("new-email"), password: value("new-password") }));
connect("register-admin", "/api/admin/register", () => ({ name: value("new-name"), email: value("new-email"), password: value("new-password"), key: value("new-key") }));
