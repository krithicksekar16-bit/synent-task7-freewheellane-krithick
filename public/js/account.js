// account.js: updates the person's details and password.
const byId = (id) => document.getElementById(id);
const FIELDS = ["name", "phone", "address", "city", "pin", "bikeType", "bikeModel"];

function showResult(form, error, success) {
  form.querySelector(".error").textContent = error || "";
  form.querySelector(".done").textContent = error ? "" : success;
}

// ---------- Details ----------

const detailsForm = byId("details-form");
for (const type of BIKE_TYPES) byId("bikeType").append(new Option(type, type));

function showProfile(profile) {
  byId("who").textContent = "Hello, " + profile.name + ". Keep your details up to date here.";
  for (const id of FIELDS) byId(id).value = profile[id] || "";
}

// Admins do not book repairs, so they do not need the bicycle boxes.
whoAmI.then((user) => {
  if (user && user.role === "admin") {
    byId("bike").hidden = true;
    detailsForm.querySelector(".small").textContent = "Only your name is required.";
  }
});

// Save stays off until the details have loaded, so empty boxes cannot replace saved ones.
api("GET", "/api/profile").then((answer) => {
  if (answer.error) return showResult(detailsForm, answer.error);
  showProfile(answer.profile);
  detailsForm.querySelector("button").disabled = false;
});

detailsForm.addEventListener("submit", async (event) => {
  event.preventDefault();
  const button = detailsForm.querySelector("button");
  button.disabled = true;
  const answer = await api("PUT", "/api/profile", Object.fromEntries(FIELDS.map((id) => [id, byId(id).value])));
  button.disabled = false;
  showResult(detailsForm, answer.error, "Details saved.");
  if (!answer.error) showProfile(answer.profile);
});

// ---------- Password ----------

const passwordForm = byId("password-form");
passwordForm.addEventListener("submit", async (event) => {
  event.preventDefault();
  const answer = await api("POST", "/api/password", { current: byId("current").value, password: byId("password").value });
  showResult(passwordForm, answer.error, "Password changed.");
  if (!answer.error) passwordForm.reset();
});
