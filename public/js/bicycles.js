// bicycles.js: shows the bicycles for sale and the order form.
const byId = (id) => document.getElementById(id);
const orderForm = byId("order-form");

let bikes = [];
let chosen = null; // the bicycle being ordered
let profileLoaded = false;

// ---------- Bicycle list ----------

for (const type of BIKE_TYPES) byId("type").append(new Option(type, type));

function renderBikes() {
  const word = byId("search").value.trim().toLowerCase();
  const type = byId("type").value;
  const visible = bikes.filter((bike) =>
    (type === "" || bike.type === type) &&
    [bike.name, bike.type, bike.text, ...Object.values(bike.details || {})].join(" ").toLowerCase().includes(word));
  byId("bikes").replaceChildren(...visible.map(createCard));
  byId("no-match").hidden = visible.length > 0;
}

function stockText(stock) {
  if (stock === 0) return "Sold out";
  return stock <= 2 ? "Only " + stock + " left" : "In stock";
}

function detailList(details = {}) {
  const list = make("dl", "bike-details");
  for (const [id, label] of BIKE_DETAILS) {
    if (details[id]) list.append(make("dt", "", label), make("dd", "", details[id]));
  }
  return list;
}

function createCard(bike) {
  const card = make("li");
  const button = make("button", "button", bike.stock === 0 ? "Sold out" : "Order");
  button.type = "button";
  button.disabled = bike.stock === 0;
  button.setAttribute("aria-label", button.textContent + ": " + bike.name);
  button.addEventListener("click", () => startOrder(bike));

  const buy = make("div", "bike-buy");
  const price = make("p");
  price.append(make("strong", "price", rupees(bike.price)), make("span", "small", stockText(bike.stock)));
  buy.append(price, button);
  card.append(bikePicture(bike), make("h2", "", bike.name), make("p", "small", bike.type), make("p", "bike-text", bike.text), detailList(bike.details), buy);
  return card;
}

async function loadBikes() {
  const answer = await api("GET", "/api/bikes");
  byId("message").textContent = answer.error || "";
  if (answer.error) return;
  bikes = answer.bikes;
  renderBikes();
}

// ---------- Order form ----------

function showPart(id) {
  for (const part of ["blocked", "order-form", "placed"]) byId(part).hidden = part !== id;
  byId("order").hidden = false;
  byId("order").scrollIntoView();
  byId("order").focus({ preventScroll: true });
}

function showBlocked(title, text, link, label) {
  byId("blocked-title").textContent = title;
  byId("blocked-text").textContent = text;
  byId("blocked-link").href = link;
  byId("blocked-link").textContent = label;
  showPart("blocked");
}

async function startOrder(bike) {
  const user = await whoAmI;
  if (!user) {
    const next = encodeURIComponent("bicycles.html?bike=" + bike.id);
    showBlocked("Log in to order", "We’ll bring you back to the " + bike.name + ".", "login.html?next=" + next, "Log in or create an account");
    return;
  }
  if (user.role === "admin") {
    showBlocked("You’re logged in as an admin", "Orders are made from a user account.", "admin.html", "Open the dashboard");
    return;
  }
  if (!profileLoaded) {
    const { profile = user } = await api("GET", "/api/profile");
    byId("name").value = profile.name || "";
    byId("phone").value = profile.phone || "";
    byId("address").value = [profile.address, profile.city, profile.pin].filter(Boolean).join(", ");
    profileLoaded = true;
  }
  orderForm.querySelector(".error").textContent = "";
  chooseBike(bike);
  showPart("order-form");
}

function chooseBike(bike) {
  const before = Number(byId("quantity").value) || 1;
  const most = Math.min(bike.stock, MAX_QUANTITY);
  chosen = bike;
  byId("order-name").textContent = bike.name;
  byId("quantity").replaceChildren(...Array.from({ length: most }, (_, index) => new Option(index + 1, index + 1)));
  byId("quantity").value = Math.min(before, most);
  renderTotal();
}

const chosenMethod = () => orderForm.querySelector('[name="method"]:checked').value;

function renderTotal() {
  byId("order-total").textContent = rupees(chosen.price * Number(byId("quantity").value));
}

function showAddress() {
  const deliver = chosenMethod() === "delivery";
  byId("address-field").hidden = !deliver;
  byId("address").required = deliver;
}

orderForm.addEventListener("submit", async (event) => {
  event.preventDefault();
  const button = orderForm.querySelector("button");
  button.disabled = true; // stops a double click from ordering twice
  const answer = await api("POST", "/api/orders", {
    bikeId: chosen.id,
    price: chosen.price, // the server refuses if the price changed since the page opened
    quantity: Number(byId("quantity").value),
    method: chosenMethod(),
    name: byId("name").value,
    phone: byId("phone").value,
    address: byId("address").value,
  });
  await loadBikes(); // the stock or price may have changed
  button.disabled = false;
  orderForm.querySelector(".error").textContent = answer.error || "";
  if (answer.error) {
    const fresh = bikes.find((bike) => bike.id === chosen.id);
    if (fresh && fresh.stock > 0) chooseBike(fresh);
    return;
  }
  const order = answer.order;
  byId("placed-text").textContent = order.ref + ": " + order.quantity + " × " + order.bikeName + ", " + rupees(order.total) + ". "
    + (order.method === "delivery" ? "Pay when it is delivered." : "Pay when you collect it.");
  showPart("placed");
});

byId("search").addEventListener("input", renderBikes);
byId("type").addEventListener("change", renderBikes);
byId("quantity").addEventListener("change", renderTotal);
for (const radio of orderForm.querySelectorAll('[name="method"]')) radio.addEventListener("change", showAddress);

// Coming back from login: open the form for the bicycle that was chosen.
loadBikes().then(() => {
  const wanted = bikes.find((bike) => bike.id === new URLSearchParams(location.search).get("bike"));
  if (wanted && wanted.stock > 0) startOrder(wanted);
});
