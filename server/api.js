// api.js: every request that starts with /api/.
// The rules are checked here, on the server, because browser code can be changed by anyone.
const crypto = require("crypto");
const { db, save, savePhoto, removePhoto } = require("./store");
const auth = require("./auth");
const shop = require("../public/js/shop.js");

// Stops the request and sends an error message to the browser.
class ApiError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

// ---------- Who is asking? ----------

function needLogin(user) {
  if (!user) throw new ApiError(401, "Log in first.");
}
function needAdmin(user) {
  needLogin(user);
  if (user.role !== "admin") throw new ApiError(403, "Only an admin can do this.");
}
function needCustomer(user) {
  needLogin(user);
  if (user.role !== "user") throw new ApiError(403, "Admins manage bookings from the dashboard.");
}

// ---------- Checking what was typed ----------

const text = (value) => (typeof value === "string" ? value.trim() : "");
const PHONE = /^[6-9][0-9]{9}$/;

function readName(body) {
  const name = text(body.name);
  if (name.length < 2 || name.length > 60) throw new ApiError(400, "Enter a name between 2 and 60 letters.");
  return name;
}
function readEmail(body) {
  const email = text(body.email).toLowerCase();
  if (email.length > 120 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw new ApiError(400, "Enter a valid email address.");
  return email;
}
function readNewPassword(value) {
  if (typeof value !== "string" || value.length < 8 || value.length > 100) throw new ApiError(400, "Use a password with at least 8 characters.");
  return value;
}

// Making an admin needs the secret admin key. Five wrong keys lock it for 5 minutes.
const KEY_LOCK = "admin-key";
function checkAdminKey(body) {
  const key = text(body.key).toUpperCase().slice(0, 100);
  if (!key) throw new ApiError(400, "Enter the admin key.");
  if (auth.isLocked(KEY_LOCK)) throw new ApiError(429, "Too many wrong admin keys. Wait 5 minutes and try again.");
  if (!auth.adminKeyMatches(key)) {
    auth.addFail(KEY_LOCK);
    throw new ApiError(403, "The admin key is wrong.");
  }
  auth.clearFails(KEY_LOCK);
}

// Everything except the name is optional, so an empty box is fine.
function readProfile(body) {
  const phone = text(body.phone).replace(/[ -]/g, "");
  if (phone && !PHONE.test(phone)) throw new ApiError(400, "Enter a 10-digit mobile number.");
  const pin = text(body.pin).replace(/ /g, "");
  if (pin && !/^[1-9][0-9]{5}$/.test(pin)) throw new ApiError(400, "Enter a 6-digit PIN code.");
  const bikeType = text(body.bikeType);
  if (bikeType && !shop.BIKE_TYPES.includes(bikeType)) throw new ApiError(400, "Choose a bicycle type from the list.");
  return {
    phone, pin, bikeType,
    address: text(body.address).slice(0, 200),
    city: text(body.city).slice(0, 60),
    bikeModel: text(body.bikeModel).slice(0, 60),
  };
}

function readBooking(body, ignoreRef) {
  const jobs = Array.isArray(body.jobs) ? shop.SERVICES.map((item) => item.id).filter((id) => body.jobs.includes(id)) : [];
  if (jobs.length === 0) throw new ApiError(400, "Choose at least one job.");
  const phone = text(body.phone).replace(/[ -]/g, "");
  if (!PHONE.test(phone)) throw new ApiError(400, "Enter a 10-digit mobile number.");
  const date = text(body.date);
  const dateProblem = shop.dateError(date);
  if (dateProblem) throw new ApiError(400, dateProblem);
  const slot = text(body.slot);
  if (!freeSlots(date, ignoreRef).includes(slot)) throw new ApiError(409, "That time is not free. Choose another.");
  return { name: readName(body), phone, date, slot, jobs, note: text(body.note).slice(0, 300) };
}

function freeSlots(date, ignoreRef) {
  if (shop.dateError(date)) return [];
  return shop.SLOTS.filter((slot) =>
    !shop.isPast(date, slot) &&
    !db.bookings.some((item) => item.date === date && item.slot === slot && item.status !== "Cancelled" && item.ref !== ignoreRef));
}

// Finds a booking that belongs to this customer and can still be changed.
function ownOpenBooking(user, ref) {
  const booking = db.bookings.find((item) => item.ref === ref && item.userId === user.id);
  if (!booking) throw new ApiError(404, "Booking not found.");
  if (booking.status !== "Booked" || shop.isPast(booking.date, booking.slot)) throw new ApiError(409, "This booking can no longer be changed.");
  return booking;
}

function newRef(letters = "FL-", list = db.bookings) {
  let ref;
  do ref = letters + Math.floor(10000 + Math.random() * 90000);
  while (list.some((item) => item.ref === ref));
  return ref;
}

// ---------- Bicycles for sale ----------

function readWhole(value, min, max, message) {
  const number = typeof value === "string" && value.trim() === "" ? NaN : Number(value);
  if (!Number.isInteger(number) || number < min || number > max) throw new ApiError(400, message);
  return number;
}

function readBike(body) {
  if (!shop.BIKE_TYPES.includes(body.type)) throw new ApiError(400, "Choose a bicycle type from the list.");
  const typed = body.details && typeof body.details === "object" ? body.details : {};
  return {
    name: readName(body),
    type: body.type,
    price: readWhole(body.price, 1, 1000000, "Enter a price in whole rupees, from 1 to 10,00,000."),
    stock: readWhole(body.stock, 0, 999, "Enter the stock as a whole number, from 0 to 999."),
    text: text(body.text).slice(0, 300),
    details: Object.fromEntries(shop.BIKE_DETAILS.map(([id]) => [id, text(typed[id]).slice(0, 60)])),
  };
}

// The browser sends the photo as a JPEG written in base64. Returns the new file name, or null when no photo was sent.
function readPhoto(body) {
  if (!body.photo) return null;
  const match = /^data:image\/jpeg;base64,([A-Za-z0-9+/]+=*)$/.exec(text(body.photo));
  const bytes = match ? Buffer.from(match[1], "base64") : Buffer.alloc(0);
  // Every JPEG file starts with these three bytes.
  if (bytes.subarray(0, 3).toString("hex") !== "ffd8ff") throw new ApiError(400, "That photo could not be read. Try another one.");
  const name = crypto.randomUUID() + ".jpg";
  savePhoto(name, bytes);
  return name;
}

function findBike(id) {
  const bike = db.bikes.find((item) => item.id === id);
  if (!bike) throw new ApiError(404, "This bicycle is no longer for sale.");
  return bike;
}

// Puts the bicycles back in stock, unless that bicycle was removed from the shop.
function cancelOrder(order) {
  const bike = db.bikes.find((item) => item.id === order.bikeId);
  if (bike) bike.stock += order.quantity;
  order.status = "Cancelled";
}

// ---------- Accounts ----------

const routes = {
  "GET /api/me": ({ user }) => ({ user: user ? auth.publicUser(user) : null }),

  // Anyone can register, but always as a normal user. A role sent by the browser is ignored.
  "POST /api/register": ({ body, res }) => {
    const name = readName(body);
    const email = readEmail(body);
    const password = readNewPassword(body.password);
    if (auth.findByEmail(email)) throw new ApiError(409, "This email already has an account. Log in instead.");
    const user = auth.createUser({ name, email, password, role: "user" });
    auth.startSession(res, user);
    return { user: auth.publicUser(user) };
  },

  // The admin login page can create an admin, but only with the admin key.
  "POST /api/admin/register": ({ body, res }) => {
    const name = readName(body);
    const email = readEmail(body);
    const password = readNewPassword(body.password);
    checkAdminKey(body);
    if (auth.findByEmail(email)) throw new ApiError(409, "This email already has an account.");
    const user = auth.createUser({ name, email, password, role: "admin" });
    auth.startSession(res, user);
    return { user: auth.publicUser(user) };
  },

  // The user login page sends area "user". The admin login page sends area "admin".
  "POST /api/login": ({ body, res }) => {
    const email = readEmail(body);
    const password = typeof body.password === "string" ? body.password.slice(0, 100) : "";
    if (auth.isLocked(email)) throw new ApiError(429, "Too many wrong tries. Wait 5 minutes and try again.");
    const user = auth.findByEmail(email);
    if (!user || !auth.passwordMatches(password, user.password)) {
      auth.addFail(email);
      throw new ApiError(401, "Email or password is wrong.");
    }
    auth.clearFails(email);
    const area = body.area === "admin" ? "admin" : "user";
    if (user.role !== area) {
      throw new ApiError(403, area === "admin" ? "This is not an admin account. Use the user login." : "This is an admin account. Use the admin login.");
    }
    auth.startSession(res, user);
    return { user: auth.publicUser(user) };
  },

  "POST /api/logout": ({ req, res }) => {
    auth.endSession(req, res);
    return {};
  },

  // Extra details a person can fill in on the account page.
  "GET /api/profile": ({ user }) => {
    needLogin(user);
    return { profile: { name: user.name, ...user.profile } };
  },

  "PUT /api/profile": ({ user, body }) => {
    needLogin(user);
    const name = readName(body);
    const profile = readProfile(body);
    user.name = name;
    user.profile = profile;
    save();
    return { profile: { name, ...profile } };
  },

  "POST /api/password": ({ user, body, res }) => {
    needLogin(user);
    if (typeof body.current !== "string" || !auth.passwordMatches(body.current.slice(0, 100), user.password)) throw new ApiError(400, "Your current password is wrong.");
    user.password = auth.hashPassword(readNewPassword(body.password));
    save();
    auth.endAllSessions(user.id);
    auth.startSession(res, user);
    return {};
  },

  // ---------- Customer ----------

  "GET /api/slots": ({ query }) => ({ free: freeSlots(query.get("date") || "", query.get("ignore")) }),

  "GET /api/bookings": ({ user }) => {
    needCustomer(user);
    return { bookings: db.bookings.filter((item) => item.userId === user.id) };
  },

  "POST /api/bookings": ({ user, body }) => {
    needCustomer(user);
    const booking = { ref: newRef(), userId: user.id, status: "Booked", ...readBooking(body) };
    db.bookings.push(booking);
    save();
    return { booking };
  },

  "PUT /api/bookings/:id": ({ user, body, id }) => {
    needCustomer(user);
    const booking = ownOpenBooking(user, id);
    Object.assign(booking, readBooking(body, id));
    save();
    return { booking };
  },

  "DELETE /api/bookings/:id": ({ user, id }) => {
    needCustomer(user);
    ownOpenBooking(user, id).status = "Cancelled";
    save();
    return {};
  },

  // ---------- Bicycle shop ----------

  "GET /api/bikes": () => ({ bikes: db.bikes }),

  "GET /api/orders": ({ user }) => {
    needCustomer(user);
    return { orders: db.orders.filter((item) => item.userId === user.id) };
  },

  // The price always comes from our own data, never from the browser.
  "POST /api/orders": ({ user, body }) => {
    needCustomer(user);
    const bike = findBike(body.bikeId);
    const quantity = readWhole(body.quantity, 1, shop.MAX_QUANTITY, "Choose from 1 to " + shop.MAX_QUANTITY + " bicycles.");
    const name = readName(body);
    const phone = text(body.phone).replace(/[ -]/g, "");
    if (!PHONE.test(phone)) throw new ApiError(400, "Enter a 10-digit mobile number.");
    if (!["pickup", "delivery"].includes(body.method)) throw new ApiError(400, "Choose pickup or delivery.");
    const address = body.method === "delivery" ? text(body.address).slice(0, 300) : "";
    if (body.method === "delivery" && address.length < 10) throw new ApiError(400, "Enter your full delivery address.");
    if (body.price !== bike.price) throw new ApiError(409, "The price has changed. Check the new price, then order again.");
    if (bike.stock === 0) throw new ApiError(409, "Sorry, this bicycle has just sold out.");
    if (quantity > bike.stock) throw new ApiError(409, "Only " + bike.stock + " left in stock.");

    bike.stock -= quantity;
    const order = {
      ref: newRef("BK-", db.orders), userId: user.id, status: "Ordered", date: shop.todayText(),
      bikeId: bike.id, bikeName: bike.name, quantity, total: bike.price * quantity,
      name, phone, method: body.method, address,
    };
    db.orders.push(order);
    save();
    return { order };
  },

  "DELETE /api/orders/:id": ({ user, id }) => {
    needCustomer(user);
    const order = db.orders.find((item) => item.ref === id && item.userId === user.id);
    if (!order) throw new ApiError(404, "Order not found.");
    if (order.status !== "Ordered") throw new ApiError(409, "This order can no longer be cancelled here. Please contact the shop.");
    cancelOrder(order);
    save();
    return {};
  },

  // ---------- Admin ----------

  "POST /api/admin/bikes": ({ user, body }) => {
    needAdmin(user);
    const bike = { id: crypto.randomUUID(), ...readBike(body) };
    bike.photo = readPhoto(body);
    db.bikes.push(bike);
    save();
    return { bike };
  },

  "PUT /api/admin/bikes/:id": ({ user, body, id }) => {
    needAdmin(user);
    const bike = findBike(id);
    const details = readBike(body);
    // Someone may have ordered while the form was open. Saving the old number would undo that.
    if (body.stockBefore !== bike.stock) throw new ApiError(409, "The stock changed to " + bike.stock + " while you were editing. Press Edit again to continue.");
    const photo = readPhoto(body);
    const oldPhoto = bike.photo;
    Object.assign(bike, details);
    if (photo) bike.photo = photo;
    save();
    if (photo) removePhoto(oldPhoto);
    return { bike };
  },

  "DELETE /api/admin/bikes/:id": ({ user, id }) => {
    needAdmin(user);
    const bike = findBike(id);
    db.bikes.splice(db.bikes.indexOf(bike), 1);
    save();
    removePhoto(bike.photo);
    return {};
  },

  "GET /api/admin/orders": ({ user }) => {
    needAdmin(user);
    return { orders: db.orders };
  },

  "PUT /api/admin/orders/:id": ({ user, body, id }) => {
    needAdmin(user);
    const order = db.orders.find((item) => item.ref === id);
    if (!order) throw new ApiError(404, "Order not found.");
    if (!shop.ORDER_STATUSES.includes(body.status)) throw new ApiError(400, "Choose a status from the list.");
    if (order.status === "Cancelled") throw new ApiError(409, "A cancelled order cannot be reopened.");
    if (body.status === "Cancelled") cancelOrder(order);
    else order.status = body.status;
    save();
    return { order };
  },

  "GET /api/admin/bookings": ({ user }) => {
    needAdmin(user);
    return { bookings: db.bookings };
  },

  "PUT /api/admin/bookings/:id": ({ user, body, id }) => {
    needAdmin(user);
    const booking = db.bookings.find((item) => item.ref === id);
    if (!booking) throw new ApiError(404, "Booking not found.");
    if (!shop.STATUSES.includes(body.status)) throw new ApiError(400, "Choose a status from the list.");
    if (booking.status === "Cancelled" && body.status !== "Cancelled") throw new ApiError(409, "A cancelled booking cannot be reopened. Its time may be taken.");
    booking.status = body.status;
    save();
    return { booking };
  },

  "GET /api/admin/users": ({ user }) => {
    needAdmin(user);
    return { users: db.users.map(auth.publicUser) };
  },

  "POST /api/admin/users": ({ user, body }) => {
    needAdmin(user);
    const name = readName(body);
    const email = readEmail(body);
    const password = readNewPassword(body.password);
    if (!auth.ROLES.includes(body.role)) throw new ApiError(400, "Choose a role from the list.");
    if (body.role === "admin") checkAdminKey(body);
    if (auth.findByEmail(email)) throw new ApiError(409, "This email already has an account.");
    return { user: auth.publicUser(auth.createUser({ name, email, password, role: body.role })) };
  },

  // Admins cannot change their own role, so there is always at least one admin left.
  "PUT /api/admin/users/:id": ({ user, body, id }) => {
    needAdmin(user);
    const person = db.users.find((item) => item.id === id);
    if (!person) throw new ApiError(404, "Account not found.");
    if (person.id === user.id) throw new ApiError(409, "You cannot change your own role. Ask another admin.");
    if (!auth.ROLES.includes(body.role)) throw new ApiError(400, "Choose a role from the list.");
    if (body.role === "admin" && person.role !== "admin") checkAdminKey(body);
    person.role = body.role;
    save();
    auth.endAllSessions(person.id); // they must log in again with the new role
    return { user: auth.publicUser(person) };
  },
};

// Finds the route. "/api/bookings/FL-123" becomes "/api/bookings/:id" with id "FL-123".
function findRoute(method, pathname) {
  const exact = method + " " + pathname;
  if (Object.hasOwn(routes, exact)) return { handler: routes[exact] };
  const cut = pathname.lastIndexOf("/");
  const pattern = method + " " + pathname.slice(0, cut) + "/:id";
  if (Object.hasOwn(routes, pattern)) return { handler: routes[pattern], id: pathname.slice(cut + 1) };
  throw new ApiError(404, "Not found.");
}

module.exports = { ApiError, findRoute };
