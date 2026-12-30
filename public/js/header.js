// header.js: talks to the server and shows the right menu for each role. Every page loads this file.

// Sends a request and returns the answer. If it fails, `error` holds a message to show.
async function api(method, path, body) {
  try {
    const response = await fetch(path, {
      method: method,
      headers: { "Content-Type": "application/json" },
      body: method === "GET" ? undefined : JSON.stringify(body || {}),
    });
    const data = await response.json();
    return response.ok ? data : { error: data.error, status: response.status };
  } catch (error) {
    return { error: "Can’t reach the server. Check that it is still running." };
  }
}

// Other files wait for this to learn who is logged in (null means nobody).
const whoAmI = location.protocol === "file:" ? Promise.resolve(null) : api("GET", "/api/me").then((answer) => answer.user || null);

function accountLink(href, label) {
  const link = make("a", "", label);
  link.href = href;
  if (location.pathname.endsWith("/" + href)) link.setAttribute("aria-current", "page");
  return link;
}

whoAmI.then((user) => {
  const box = document.getElementById("account");
  if (!user) {
    box.append(accountLink("login.html", "Log in"));
    return;
  }
  // The menu only hides links. The real protection is on the server.
  if (user.role === "admin") box.append(accountLink("admin.html", "Dashboard"));
  else box.append(accountLink("bookings.html", "Bookings"), accountLink("orders.html", "Orders"));
  box.append(accountLink("account.html", "Account"));
  const logout = make("button", "theme-button", "Log out");
  logout.type = "button";
  logout.addEventListener("click", async () => {
    const answer = await api("POST", "/api/logout");
    if (!answer.error) location.href = "login.html";
  });
  box.append(logout);
});

// A button that needs two presses, so nobody cancels or removes something by accident.
function confirmButton(label, sureLabel, about, action) {
  const button = make("button", "text-button", label);
  button.type = "button";
  button.setAttribute("aria-label", label + " " + about);
  button.addEventListener("click", async () => {
    if (button.dataset.sure !== "yes") {
      button.dataset.sure = "yes";
      button.textContent = sureLabel;
      button.setAttribute("aria-label", sureLabel + ": " + about);
      return;
    }
    button.disabled = true;
    await action();
    button.disabled = false;
  });
  return button;
}

// Each type of bicycle has its own drawing in img/bikes/. An uploaded photo replaces it.
const DRAWINGS = { "City or commuter": "city", "Mountain": "mountain", "Road": "road", "Hybrid": "hybrid", "Folding": "folding", "Children’s": "children" };

function bikePicture(bike) {
  const image = make("img");
  image.src = bike.photo ? "photos/" + bike.photo : "img/bikes/" + (DRAWINGS[bike.type] || "other") + ".svg";
  image.alt = bike.photo ? bike.name : "Drawing of " + bike.name;
  return image;
}

if (location.protocol === "file:") {
  const note = make("p", "notice", "Logins and bookings need the server. In the terminal, run: node server.js. Then open http://localhost:3000");
  document.querySelector("main").prepend(note);
}
