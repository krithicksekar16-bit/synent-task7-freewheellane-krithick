// bookings.js: lists the logged-in user's own bookings, with Change and Cancel.
const byId = (id) => document.getElementById(id);

async function renderBookings() {
  const answer = await api("GET", "/api/bookings");
  if (answer.error) {
    byId("message").textContent = answer.error;
    return;
  }
  const bookings = answer.bookings.sort((a, b) => (a.date + a.slot).localeCompare(b.date + b.slot));
  byId("bookings").replaceChildren(...bookings.map(createCard));
  byId("none").hidden = bookings.length > 0;
}

function createCard(booking) {
  const card = make("li");
  const result = priceJobs(booking.jobs);
  const canChange = booking.status === "Booked" && !isPast(booking.date, booking.slot);

  const words = make("div");
  words.append(
    make("h2", "", formatDay(booking.date) + ", " + formatSlot(booking.slot)),
    make("p", "", result.lines.map((line) => line.name).join(", ")),
    make("p", "", booking.ref + " · " + booking.name + " · " + rupees(result.total)),
    make("strong", "", "Status: " + booking.status));

  const actions = make("div", "actions");
  if (canChange) {
    const change = make("a", "", "Change");
    change.href = "services.html?edit=" + encodeURIComponent(booking.ref);
    change.setAttribute("aria-label", "Change booking " + booking.ref);
    actions.append(change, cancelButton(booking));
  }

  card.append(words, actions);
  return card;
}

function cancelButton(booking) {
  return confirmButton("Cancel", "Yes, cancel it", "booking " + booking.ref, async () => {
    const answer = await api("DELETE", "/api/bookings/" + booking.ref);
    byId("message").textContent = answer.error || "Booking " + booking.ref + " cancelled.";
    if (!answer.error) await renderBookings();
    byId("message").focus();
  });
}

renderBookings();
