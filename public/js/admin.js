// admin.js: the admin dashboard. The server checks the admin role on every request.
const byId = (id) => document.getElementById(id);
let bookings = [];
let people = [];
let me = null;

function pick(options, selected, label) {
  const select = make("select");
  select.setAttribute("aria-label", label);
  for (const option of options) select.append(new Option(option[1], option[0], false, option[0] === selected));
  return select;
}

function saveButton(label, action) {
  const button = make("button", "choice", "Save");
  button.type = "button";
  button.setAttribute("aria-label", label);
  button.addEventListener("click", async () => {
    button.disabled = true;
    await action();
    button.disabled = false;
  });
  return button;
}

// ---------- Bookings ----------

function renderSummary() {
  const open = bookings.filter((item) => !["Done", "Cancelled"].includes(item.status));
  const today = open.filter((item) => item.date === todayText()).length;
  const value = open.reduce((sum, item) => sum + priceJobs(item.jobs).total, 0);
  byId("summary").textContent = open.length + " open " + (open.length === 1 ? "booking" : "bookings") + ", " + today + " today. Open work is worth " + rupees(value) + ".";
}

function renderBookings() {
  const word = byId("find").value.trim().toLowerCase();
  const status = byId("status").value;
  const visible = bookings
    .filter((item) => status === "" || item.status === status)
    .filter((item) => (item.name + " " + item.phone + " " + item.ref).toLowerCase().includes(word))
    .sort((a, b) => (a.date + a.slot).localeCompare(b.date + b.slot));
  byId("bookings").replaceChildren(...visible.map(bookingRow));
  byId("no-bookings").hidden = visible.length > 0;
}

function bookingRow(booking) {
  const row = make("li");
  const words = make("div");
  const jobs = priceJobs(booking.jobs);
  words.append(
    make("h3", "", formatDay(booking.date) + ", " + formatSlot(booking.slot)),
    make("p", "", booking.name + " · " + booking.phone + " · " + booking.ref),
    make("p", "", jobs.lines.map((line) => line.name).join(", ") + " · " + rupees(jobs.total)));
  if (booking.note) words.append(make("p", "", "Note: " + booking.note));

  const actions = make("div", "actions");
  if (booking.status === "Cancelled") {
    actions.append(make("strong", "", "Cancelled"));
  } else {
    const select = pick(STATUSES.map((item) => [item, item]), booking.status, "Status of " + booking.ref);
    actions.append(select, saveButton("Save status of " + booking.ref, async () => {
      const answer = await api("PUT", "/api/admin/bookings/" + booking.ref, { status: select.value });
      byId("booking-message").textContent = answer.error || booking.ref + " is now: " + select.value + ".";
      if (!answer.error) await loadAll();
    }));
  }
  row.append(words, actions);
  return row;
}

// ---------- People and roles ----------

function personRow(person) {
  const row = make("li");
  const words = make("div");
  words.append(make("h3", "", person.name), make("p", "", person.email));
  const actions = make("div", "actions");
  if (person.id === me.id) {
    actions.append(make("strong", "", "Admin (you)"));
  } else {
    const select = pick([["user", "User"], ["admin", "Admin"]], person.role, "Role of " + person.name);
    // Making someone an admin needs the admin key.
    const key = make("input");
    key.type = "password";
    key.autocomplete = "off";
    key.placeholder = "Admin key";
    key.setAttribute("aria-label", "Admin key for " + person.name);
    const showKey = () => { key.hidden = !(select.value === "admin" && person.role !== "admin"); };
    select.addEventListener("change", showKey);
    showKey();
    actions.append(select, key, saveButton("Save role of " + person.name, async () => {
      const answer = await api("PUT", "/api/admin/users/" + person.id, { role: select.value, key: key.value });
      byId("people-message").textContent = answer.error || person.name + " is now: " + select.value + ". They need to log in again.";
      if (!answer.error) await loadAll();
    }));
  }
  row.append(words, actions);
  return row;
}

// The key box only shows when the new account is an admin.
function showKeyField() {
  const isAdmin = byId("new-role").value === "admin";
  byId("key-field").hidden = !isAdmin;
  byId("new-key").required = isAdmin;
}
byId("new-role").addEventListener("change", showKeyField);

byId("create").addEventListener("submit", async (event) => {
  event.preventDefault();
  const form = event.target;
  const answer = await api("POST", "/api/admin/users", {
    name: byId("new-name").value,
    email: byId("new-email").value,
    password: byId("new-password").value,
    role: byId("new-role").value,
    key: byId("new-key").value,
  });
  form.querySelector(".error").textContent = answer.error || "";
  if (answer.error) return;
  form.reset();
  showKeyField();
  byId("people-message").textContent = answer.user.name + " was added as: " + answer.user.role + ".";
  await loadAll();
  byId("people-message").scrollIntoView({ block: "center" });
});

// ---------- Start ----------

async function loadAll() {
  const [first, second] = await Promise.all([api("GET", "/api/admin/bookings"), api("GET", "/api/admin/users")]);
  if (first.status === 401 || first.status === 403) {
    location.href = "admin-login.html";
    return;
  }
  if (first.error || second.error) {
    byId("summary").textContent = first.error || second.error;
    return;
  }
  bookings = first.bookings;
  people = second.users;
  renderSummary();
  renderBookings();
  byId("people").replaceChildren(...people.map(personRow));
}

for (const status of STATUSES) byId("status").append(new Option(status, status));
byId("find").addEventListener("input", renderBookings);
byId("status").addEventListener("change", renderBookings);
whoAmI.then((user) => {
  me = user;
  if (me) loadAll();
  else location.href = "admin-login.html";
});
