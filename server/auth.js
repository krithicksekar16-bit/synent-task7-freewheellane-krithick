// auth.js: passwords, login sessions and roles.
const crypto = require("crypto");
const { db, save } = require("./store");

const ROLES = ["user", "admin"];
const SESSION_HOURS = 8;
const MAX_FAILS = 5;
const LOCK_MINUTES = 5;

const sessions = new Map(); // token -> { userId, expires }
const fails = new Map(); // email -> { count, until }

// ---------- Passwords ----------
// The password itself is never saved. Only a scrambled version (hash) is,
// mixed with a random salt so two equal passwords look different.

function hashPassword(password) {
  const salt = crypto.randomBytes(16).toString("hex");
  return salt + ":" + crypto.scryptSync(password, salt, 64).toString("hex");
}

function passwordMatches(password, stored) {
  const [salt, hash] = stored.split(":");
  return crypto.timingSafeEqual(crypto.scryptSync(password, salt, 64), Buffer.from(hash, "hex"));
}

// ---------- Users ----------

function findByEmail(email) {
  return db.users.find((user) => user.email === email);
}

function createUser({ name, email, password, role }) {
  const user = { id: crypto.randomUUID(), name, email, role, password: hashPassword(password) };
  db.users.push(user);
  save();
  return user;
}

// What the browser may see. The password hash is left out.
function publicUser(user) {
  return { id: user.id, name: user.name, email: user.email, role: user.role };
}

// ---------- Too many wrong passwords ----------

function isLocked(email) {
  const entry = fails.get(email);
  return Boolean(entry && entry.until > Date.now());
}

function addFail(email) {
  if (fails.size > 10000) fails.clear();
  const entry = fails.get(email);
  const count = (entry && !(entry.until && entry.until < Date.now()) ? entry.count : 0) + 1;
  fails.set(email, { count, until: count >= MAX_FAILS ? Date.now() + LOCK_MINUTES * 60000 : 0 });
}

function clearFails(email) {
  fails.delete(email);
}

// ---------- Sessions ----------
// After login the browser gets a random token in a cookie.
// HttpOnly means page scripts cannot read it.

function startSession(res, user) {
  const token = crypto.randomBytes(32).toString("hex");
  sessions.set(token, { userId: user.id, expires: Date.now() + SESSION_HOURS * 3600000 });
  res.setHeader("Set-Cookie", `session=${token}; HttpOnly; SameSite=Strict; Path=/; Max-Age=${SESSION_HOURS * 3600}`);
}

function readToken(req) {
  const match = /(?:^|;\s*)session=([0-9a-f]{64})/.exec(req.headers.cookie || "");
  return match ? match[1] : null;
}

function currentUser(req) {
  const token = readToken(req);
  const session = sessions.get(token);
  if (!session) return null;
  if (session.expires < Date.now()) {
    sessions.delete(token);
    return null;
  }
  return db.users.find((user) => user.id === session.userId) || null;
}

function endSession(req, res) {
  sessions.delete(readToken(req));
  res.setHeader("Set-Cookie", "session=; HttpOnly; SameSite=Strict; Path=/; Max-Age=0");
}

// Logs a person out everywhere, used after a role or password change.
function endAllSessions(userId) {
  for (const [token, session] of sessions) {
    if (session.userId === userId) sessions.delete(token);
  }
}

// ---------- First admin ----------

function setUpAdmin(reset) {
  let admin = db.users.find((user) => user.role === "admin");
  if (admin && !reset) return null;
  const password = crypto.randomBytes(6).toString("hex");
  if (admin) {
    admin.password = hashPassword(password);
    save();
  } else {
    admin = createUser({ name: "Workshop Admin", email: "admin@freewheel.test", password, role: "admin" });
  }
  return { email: admin.email, password };
}

// ---------- Admin key ----------
// A secret key is needed to make any admin account. Like passwords, only its hash is saved.

function setUpAdminKey(reset) {
  if (db.adminKey && !reset) return null;
  const key = "ADMIN-" + crypto.randomBytes(8).toString("hex").toUpperCase().match(/.{4}/g).join("-");
  db.adminKey = hashPassword(key);
  save();
  return key;
}

function adminKeyMatches(key) {
  return Boolean(db.adminKey) && passwordMatches(key, db.adminKey);
}

module.exports = { ROLES, setUpAdminKey, adminKeyMatches, hashPassword, passwordMatches, findByEmail, createUser, publicUser, isLocked, addFail, clearFails, startSession, currentUser, endSession, endAllSessions, setUpAdmin };
