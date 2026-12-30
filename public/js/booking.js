// booking.js: the booking form. Makes a new booking, or changes one with ?edit=REF.
// It shares the page with services.js, which owns byId, priceRow and the `selected` jobs.

let editRef = null; // the booking being changed, or null for a new one

// ---------- Fill the form ----------

function fillForm(booking, profile) {
  byId("date").min = todayText();
  byId("name").value = profile.name || "";
  byId("phone").value = profile.phone || ""; // saved on the account page
  if (booking) {
    for (const id of ["name", "phone", "date", "note"]) byId(id).value = booking[id];
    selected.clear();
    for (const id of booking.jobs) selected.add(id);
    renderJobs();
    renderTotal();
    changeMode(booking.ref);
  }
  renderSlots(booking ? booking.slot : "");
  byId("booking").hidden = false;
}

function changeMode(ref) {
  editRef = ref;
  byId("heading").textContent = "Change booking " + ref;
  byId("submit").textContent = "Save changes";
}

function showBlocked(title, text, link, label) {
  byId("need-title").textContent = title;
  byId("need-text").textContent = text;
  byId("need-link").href = link;
  byId("need-link").textContent = label;
  byId("need-login").hidden = false;
}

// Takes the chosen jobs along, so they are still ticked after login.
function loginLink() {
  return "login.html?next=" + encodeURIComponent("services.html" + (selected.size > 0 ? "?jobs=" + chosenJobs().join(",") : ""));
}

async function start() {
  const user = await whoAmI;
  const params = new URLSearchParams(location.search);
  if (!user) {
    showBlocked("Log in to book", "Your chosen jobs will be waiting when you come back.", loginLink(), "Log in or create an account");
    document.addEventListener("jobs-changed", () => { byId("need-link").href = loginLink(); });
    return;
  }
  if (user.role === "admin") {
    showBlocked("You’re logged in as an admin", "Bookings are made from a user account.", "admin.html", "Open the dashboard");
    return;
  }
  let booking = null;
  if (params.get("edit")) {
    const answer = await api("GET", "/api/bookings");
    booking = (answer.bookings || []).find((item) => item.ref === params.get("edit") && item.status === "Booked" && !isPast(item.date, item.slot));
    if (!booking) {
      showBlocked("This booking can’t be changed", answer.error || "It may be cancelled or already started.", "bookings.html", "See my bookings");
      return;
    }
  }
  const answer = await api("GET", "/api/profile");
  fillForm(booking, answer.profile || user);
}

const chosenJobs = () => [...selected];
const chosenSlot = () => (document.querySelector('[name="slot"]:checked') || { value: "" }).value;

// ---------- Time slots ----------

// Asks the server which times are still free on the chosen day.
async function renderSlots(wanted) {
  const date = byId("date").value;
  if (dateError(date) !== "") {
    byId("slots").replaceChildren(make("p", "", "Choose an open day to see the times."));
    return;
  }
  const answer = await api("GET", "/api/slots?date=" + date + (editRef ? "&ignore=" + editRef : ""));
  if (byId("date").value !== date) return; // the day changed while we waited
  if (answer.error) {
    byId("slots").replaceChildren(make("p", "", answer.error));
    return;
  }
  byId("slots").replaceChildren(...SLOTS.map((slot) => {
    const free = answer.free.includes(slot);
    const label = make("label", free ? "" : "is-taken");
    const radio = make("input");
    radio.type = "radio";
    radio.name = "slot";
    radio.value = slot;
    radio.disabled = !free;
    radio.checked = free && slot === wanted;
    label.append(radio, make("span", "", formatSlot(slot) + (free ? "" : " (not free)")));
    return label;
  }));
}

// ---------- Checks: each returns an error message, or "" when fine ----------

const cleanPhone = () => byId("phone").value.replace(/[ -]/g, "");
const checks = {
  jobs: () => (chosenJobs().length > 0 ? "" : "Choose at least one job."),
  name: () => (byId("name").value.trim().length >= 2 ? "" : "Enter your name."),
  phone: () => (/^[6-9][0-9]{9}$/.test(cleanPhone()) ? "" : "Enter a 10-digit mobile number."),
  date: () => dateError(byId("date").value),
  slot: () => {
    if (dateError(byId("date").value) !== "") return "";
    return chosenSlot() === "" ? "Choose a time." : "";
  },
};
const firstInput = { jobs: "#choose-jobs", name: "#name", phone: "#phone", date: "#date", slot: '[name="slot"]:not(:disabled)' };

function check(id) {
  const error = checks[id]();
  byId(id + "-error").textContent = error;
  const input = id === "jobs" ? null : byId(id); // "jobs" is the service list, not a box to type in
  if (input) {
    input.setAttribute("aria-invalid", String(error !== ""));
    input.setAttribute("aria-describedby", id + "-error");
  }
  return error === "";
}

// ---------- Save ----------

byId("booking").addEventListener("submit", async (event) => {
  event.preventDefault();
  byId("slip").hidden = true;
  byId("form-error").textContent = "";
  const wrong = Object.keys(checks).filter((id) => !check(id));
  if (wrong.length > 0) {
    const input = document.querySelector(firstInput[wrong[0]]);
    if (input) input.focus();
    return;
  }

  byId("submit").disabled = true; // stops a double click from booking twice
  const details = {
    name: byId("name").value.trim(),
    phone: cleanPhone(),
    date: byId("date").value,
    slot: chosenSlot(),
    jobs: chosenJobs(),
    note: byId("note").value.trim(),
  };
  const answer = editRef
    ? await api("PUT", "/api/bookings/" + editRef, details)
    : await api("POST", "/api/bookings", details);
  byId("submit").disabled = false;

  if (answer.error) {
    byId("form-error").textContent = answer.error;
    if (answer.status === 409) renderSlots("");
    return;
  }
  changeMode(answer.booking.ref); // saving again now changes this booking
  showSlip(answer.booking);
});

function showSlip(booking) {
  const result = priceJobs(booking.jobs);
  byId("slip-ref").textContent = booking.ref;
  byId("slip-name").textContent = booking.name;
  byId("slip-phone").textContent = booking.phone;
  byId("slip-when").textContent = formatDay(booking.date) + ", " + formatSlot(booking.slot);
  byId("slip-note").textContent = booking.note || "None";

  const rows = result.lines.map((line) => [line.name, line.price === 0 ? "Included" : rupees(line.price)]);
  rows.push(["Total", rupees(result.total)]);
  byId("slip-jobs").replaceChildren(...rows.map(priceRow));
  byId("slip").hidden = false;
  byId("slip").focus();
}

document.addEventListener("jobs-changed", () => { if (selected.size > 0) byId("jobs-error").textContent = ""; });
byId("date").addEventListener("change", () => { check("date"); renderSlots(chosenSlot()); });
byId("print").addEventListener("click", () => window.print());

// Coming back from login or "Change": go straight to the booking form.
start().then(() => {
  const params = new URLSearchParams(location.search);
  if (params.has("jobs") || params.has("edit") || location.hash === "#visit") byId("visit").scrollIntoView();
});
