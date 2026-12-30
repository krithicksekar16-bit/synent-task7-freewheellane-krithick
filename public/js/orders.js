// orders.js: lists the logged-in user's own bicycle orders.
const byId = (id) => document.getElementById(id);

async function renderOrders() {
  const answer = await api("GET", "/api/orders");
  if (answer.error) {
    byId("message").textContent = answer.error;
    return;
  }
  byId("orders").replaceChildren(...answer.orders.reverse().map(createCard)); // newest first
  byId("none").hidden = answer.orders.length > 0;
}

function createCard(order) {
  const card = make("li");
  const words = make("div");
  words.append(
    make("h2", "", order.bikeName + (order.quantity > 1 ? " × " + order.quantity : "")),
    make("p", "", order.ref + " · " + formatDay(order.date) + " · " + rupees(order.total)),
    make("p", "", order.method === "delivery" ? "Deliver to: " + order.address : "Collect from the workshop"),
    make("strong", "", "Status: " + order.status));
  card.append(words);

  if (order.status === "Ordered") {
    const actions = make("div", "actions");
    actions.append(confirmButton("Cancel", "Yes, cancel it", "order " + order.ref, async () => {
      const answer = await api("DELETE", "/api/orders/" + order.ref);
      byId("message").textContent = answer.error || "Order " + order.ref + " cancelled.";
      await renderOrders();
      byId("message").focus();
    }));
    card.append(actions);
  }
  return card;
}

renderOrders();
