// admin-shop.js: bicycle orders and bicycles for sale on the dashboard.
// It shares the page with admin.js, which owns byId, pick and saveButton.
let editing = null; // the bicycle being edited, or null when adding a new one

// ---------- Orders ----------

async function loadOrders() {
  const answer = await api("GET", "/api/admin/orders");
  if (answer.error) {
    byId("order-message").textContent = answer.error;
    return;
  }
  byId("orders").replaceChildren(...answer.orders.reverse().map(orderRow)); // newest first
  byId("no-orders").hidden = answer.orders.length > 0;
}

function orderRow(order) {
  const row = make("li");
  const words = make("div");
  words.append(
    make("h3", "", order.quantity + " × " + order.bikeName + ", " + rupees(order.total)),
    make("p", "", order.name + " · " + order.phone + " · " + order.ref + " · " + formatDay(order.date)),
    make("p", "", order.method === "delivery" ? "Deliver to: " + order.address : "Collects from the workshop"));

  const actions = make("div", "actions");
  if (order.status === "Cancelled") {
    actions.append(make("strong", "", "Cancelled"));
  } else {
    const select = pick(ORDER_STATUSES.map((item) => [item, item]), order.status, "Status of " + order.ref);
    actions.append(select, saveButton("Save status of " + order.ref, async () => {
      const answer = await api("PUT", "/api/admin/orders/" + order.ref, { status: select.value });
      byId("order-message").textContent = answer.error || order.ref + " is now: " + select.value + ".";
      await loadShop(); // cancelling also changes the stock
    }));
  }
  row.append(words, actions);
  return row;
}

// ---------- Bicycles ----------

async function loadBikes() {
  const answer = await api("GET", "/api/bikes");
  if (answer.error) byId("bike-message").textContent = answer.error;
  else byId("bikes").replaceChildren(...answer.bikes.map(bikeRow));
}

function bikeRow(bike) {
  const row = make("li");
  const about = make("div", "bike-row");
  const words = make("div");
  words.append(make("h3", "", bike.name), make("p", "", bike.type + " · " + rupees(bike.price) + " · " + (bike.stock === 0 ? "Sold out" : bike.stock + " in stock")));
  about.append(bikePicture(bike), words);

  const edit = make("button", "choice", "Edit");
  edit.type = "button";
  edit.setAttribute("aria-label", "Edit " + bike.name);
  edit.addEventListener("click", () => {
    setEditing(bike);
    byId("bike-form").scrollIntoView({ block: "center" });
    byId("bike-name").focus({ preventScroll: true });
  });

  const actions = make("div", "actions");
  actions.append(edit, confirmButton("Remove", "Yes, remove it", bike.name, async () => {
    const answer = await api("DELETE", "/api/admin/bikes/" + bike.id);
    byId("bike-message").textContent = answer.error || bike.name + " was removed from the shop.";
    if (editing && editing.id === bike.id) setEditing(null);
    await loadBikes();
  }));
  row.append(about, actions);
  return row;
}

function setEditing(bike) {
  editing = bike;
  byId("bike-form").reset();
  byId("bike-form").querySelector(".error").textContent = "";
  byId("bike-heading").textContent = bike ? "Edit " + bike.name : "Add a bicycle";
  byId("bike-save").textContent = bike ? "Save changes" : "Add bicycle";
  byId("bike-stop").hidden = !bike;
  if (bike) for (const id of ["name", "type", "price", "stock", "text"]) byId("bike-" + id).value = bike[id];
  if (bike) for (const [id] of BIKE_DETAILS) byId("bike-" + id).value = (bike.details || {})[id] || "";
}

// Makes the photo smaller before sending it, so pages stay fast.
async function shrinkPhoto(file) {
  const picture = await createImageBitmap(file);
  const scale = Math.min(1, 1000 / Math.max(picture.width, picture.height));
  const canvas = make("canvas");
  canvas.width = Math.max(1, Math.round(picture.width * scale));
  canvas.height = Math.max(1, Math.round(picture.height * scale));
  const pen = canvas.getContext("2d");
  pen.fillStyle = "#fff"; // JPEG has no see-through parts
  pen.fillRect(0, 0, canvas.width, canvas.height);
  pen.drawImage(picture, 0, 0, canvas.width, canvas.height);
  return canvas.toDataURL("image/jpeg", 0.8);
}

async function saveBike() {
  const file = byId("bike-photo").files[0];
  let photo = "";
  if (file) {
    try { photo = await shrinkPhoto(file); } catch (error) { return { error: "That photo could not be read. Try a JPG or PNG." }; }
  }
  const details = {
    name: byId("bike-name").value,
    type: byId("bike-type").value,
    price: byId("bike-price").value,
    stock: byId("bike-stock").value,
    text: byId("bike-text").value,
    details: Object.fromEntries(BIKE_DETAILS.map(([id]) => [id, byId("bike-" + id).value])),
    photo: photo,
  };
  if (!editing) return api("POST", "/api/admin/bikes", details);
  return api("PUT", "/api/admin/bikes/" + editing.id, { ...details, stockBefore: editing.stock });
}

byId("bike-form").addEventListener("submit", async (event) => {
  event.preventDefault();
  byId("bike-save").disabled = true;
  const wasEditing = editing;
  const answer = await saveBike();
  byId("bike-save").disabled = false;
  if (answer.error) {
    byId("bike-form").querySelector(".error").textContent = answer.error;
    await loadBikes();
    return;
  }
  setEditing(null);
  byId("bike-message").textContent = answer.bike.name + (wasEditing ? " was updated." : " is now for sale.");
  await loadBikes();
  byId("bike-message").scrollIntoView({ block: "center" });
});

byId("bike-stop").addEventListener("click", () => setEditing(null));

// ---------- Start ----------

const loadShop = () => Promise.all([loadOrders(), loadBikes()]);
for (const type of BIKE_TYPES) byId("bike-type").append(new Option(type, type));
for (const [id, name] of BIKE_DETAILS) {
  const box = make("div", "field");
  const label = make("label", "", name);
  const input = make("input");
  label.htmlFor = input.id = "bike-" + id;
  input.type = "text";
  input.maxLength = 60;
  input.autocomplete = "off";
  box.append(label, input);
  byId("bike-details").append(box);
}
whoAmI.then((user) => { if (user && user.role === "admin") loadShop(); });
