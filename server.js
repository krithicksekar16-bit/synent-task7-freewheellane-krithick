// server.js: starts the website. Run it with: node server.js
const http = require("http");
const fs = require("fs");
const path = require("path");
const auth = require("./server/auth");
const { ApiError, findRoute } = require("./server/api");
const { PHOTOS } = require("./server/store");

const PORT = Number(process.env.PORT) || 3000;
const HOST = process.env.HOST || "127.0.0.1";
const PUBLIC = path.join(__dirname, "public");
const TYPES = { ".html": "text/html; charset=utf-8", ".css": "text/css", ".js": "text/javascript", ".woff2": "font/woff2", ".svg": "image/svg+xml", ".jpg": "image/jpeg" };

// Pages that need a login. Anyone else is sent to the right login page.
const PRIVATE_PAGES = {
  "/bookings.html": { roles: ["user"], login: "/login.html?next=bookings.html" },
  "/orders.html": { roles: ["user"], login: "/login.html?next=orders.html" },
  "/account.html": { roles: ["user", "admin"], login: "/login.html?next=account.html" },
  "/admin.html": { roles: ["admin"], login: "/admin-login.html" },
};

const NORMAL_SIZE = 10000;
const PHOTO_SIZE = 1500000; // only for admins saving a bicycle

function readBody(req, limit) {
  return new Promise((resolve, reject) => {
    let data = "";
    req.setEncoding("utf8");
    req.on("data", (chunk) => {
      data += chunk;
      if (data.length > limit) {
        reject(new ApiError(413, "Too much data."));
        req.destroy();
      }
    });
    req.on("end", () => {
      try {
        const body = JSON.parse(data || "{}");
        resolve(body && typeof body === "object" ? body : {});
      } catch (error) {
        reject(new ApiError(400, "The data could not be read."));
      }
    });
    req.on("error", reject);
  });
}

function sendJson(res, status, data) {
  res.writeHead(status, { "Content-Type": "application/json", "Cache-Control": "no-store" });
  res.end(JSON.stringify(data));
}

async function handleApi(req, res, url) {
  try {
    const { handler, id } = findRoute(req.method, url.pathname);
    const user = auth.currentUser(req);
    let body = {};
    if (req.method !== "GET") {
      if (!(req.headers["content-type"] || "").startsWith("application/json")) throw new ApiError(415, "Send JSON.");
      const mayHavePhoto = url.pathname.startsWith("/api/admin/bikes") && user && user.role === "admin";
      body = await readBody(req, mayHavePhoto ? PHOTO_SIZE : NORMAL_SIZE);
    }
    sendJson(res, 200, handler({ req, res, body, id, user, query: url.searchParams }));
  } catch (error) {
    if (!(error instanceof ApiError)) console.error(error);
    sendJson(res, error.status || 500, { error: error instanceof ApiError ? error.message : "Something went wrong on the server." });
  }
}

function handlePage(req, res, url) {
  let name;
  try { name = decodeURIComponent(url.pathname); } catch (error) { name = "/404"; }
  const redirect = (to) => {
    res.writeHead(302, { Location: to, "Cache-Control": "no-store" });
    res.end();
  };
  // The first thing a visitor sees is the login page. Logged-in people go to the home page.
  if (name === "/") return redirect(auth.currentUser(req) ? "/index.html" : "/login.html");
  // Contact is now part of the services page. Old links still work.
  if (name === "/contact.html") return redirect("/services.html" + url.search + "#visit");

  // Turn the name into a real file path first, then check it. This blocks tricks such as "/../data/db.json".
  // Bicycle photos are kept with the data, not in public/. Only our own file names are allowed.
  const photo = /^\/photos\/([0-9a-f-]+\.jpg)$/.exec(name);
  const root = photo ? PHOTOS : PUBLIC;
  const file = photo ? path.join(PHOTOS, photo[1]) : path.join(PUBLIC, name);
  const page = "/" + path.relative(PUBLIC, file).split(path.sep).join("/").toLowerCase();
  const rule = PRIVATE_PAGES[page];
  if (rule) {
    const user = auth.currentUser(req);
    if (!user || !rule.roles.includes(user.role)) return redirect(rule.login);
  }

  const inside = file.startsWith(root + path.sep) && !name.includes("\0") && Object.hasOwn(TYPES, path.extname(file));
  if (!inside || !fs.existsSync(file) || !fs.statSync(file).isFile()) {
    res.writeHead(404, { "Content-Type": "text/html; charset=utf-8" });
    return res.end('<h1>Page not found</h1><p><a href="/index.html">Go to the home page</a></p>');
  }
  res.writeHead(200, { "Content-Type": TYPES[path.extname(file)], "Cache-Control": "no-cache", "X-Content-Type-Options": "nosniff", "X-Frame-Options": "DENY" });
  fs.createReadStream(file).pipe(res);
}

const firstAdmin = auth.setUpAdmin(process.argv.includes("--reset-admin"));
const newKey = auth.setUpAdminKey(process.argv.includes("--reset-admin-key"));

const server = http.createServer((req, res) => {
  const url = new URL("http://localhost" + (req.url.startsWith("/") ? req.url.replace(/^\/+/, "/") : "/"));
  if (url.pathname.startsWith("/api/")) handleApi(req, res, url);
  else handlePage(req, res, url);
});

server.on("error", (error) => {
  console.log(error.code === "EADDRINUSE" ? `Port ${PORT} is already in use. Close the other terminal running this project, then try again.` : error);
  process.exit(1);
});

server.listen(PORT, HOST, () => {
  console.log(`\nFreewheel Lane is running: http://localhost:${PORT}`);
  if (firstAdmin) {
    console.log("\nAdmin login (write this down, it is shown only once):");
    console.log("  Email:    " + firstAdmin.email);
    console.log("  Password: " + firstAdmin.password);
  } else {
    console.log("Forgot the admin password? Stop the server and run: node server.js --reset-admin");
  }
  if (newKey) {
    console.log("\nAdmin key, needed to create admin accounts (write this down, it is shown only once):");
    console.log("  Key:      " + newKey);
  } else {
    console.log("Forgot the admin key? Stop the server and run: node server.js --reset-admin-key");
  }
  console.log("\nPress Ctrl+C to stop.\n");
});
