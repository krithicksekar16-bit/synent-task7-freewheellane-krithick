// services.js: problem finder, search, filter and price total.
// booking.js runs on the same page and reads the chosen jobs from `selected`.
const byId = (id) => document.getElementById(id);

// The home page links here with ?pick=brakes. After login, ?jobs=brakes,chain brings the list back.
const selected = new Set([...idsFromAddress("pick"), ...idsFromAddress("jobs")]);

// ---------- Service list ----------

for (const group of new Set(SERVICES.map((service) => service.group))) {
  byId("group").append(new Option(group, group));
}

function renderJobs() {
  const word = byId("search").value.trim().toLowerCase();
  const group = byId("group").value;
  const visible = SERVICES.filter((service) =>
    (group === "" || service.group === group) &&
    (service.name + " " + service.text).toLowerCase().includes(word));

  const groups = [...new Set(visible.map((service) => service.group))];
  byId("jobs").replaceChildren(...groups.map((name) => {
    const box = make("div", "job-group");
    const list = make("ul", "jobs");
    list.append(...visible.filter((service) => service.group === name).map(createJob));
    box.append(make("h3", "", name), list);
    return box;
  }));
  byId("no-match").hidden = visible.length > 0;
}

function createJob(service) {
  const row = make("li");
  const label = make("label");
  const box = make("input");
  box.type = "checkbox";
  box.value = service.id;
  box.checked = selected.has(service.id);
  box.addEventListener("change", () => {
    if (box.checked) selected.add(service.id);
    else selected.delete(service.id);
    renderTotal();
  });

  const words = make("span", "job");
  words.append(make("strong", "", service.name), make("span", "", service.text));
  label.append(box, words, make("span", "price", rupees(service.price)));
  row.append(label);
  return row;
}

function priceRow(row) {
  const item = make("li");
  item.append(make("span", "", row[0]), make("span", "", row[1]));
  return item;
}

function renderTotal() {
  const result = priceJobs([...selected]);
  const included = result.lines.filter((line) => line.price === 0).length;
  let text = "Nothing selected yet";
  if (selected.size > 0) text = selected.size + (selected.size === 1 ? " job" : " jobs");
  if (included > 0) text += " (" + included + " included in full service)";

  byId("count").textContent = text;
  byId("total").textContent = rupees(result.total);

  // The same list, shown again inside the booking form.
  const rows = result.lines.map((line) => [line.name, line.price === 0 ? "Included" : rupees(line.price)]);
  rows.push(selected.size > 0 ? ["Total", rupees(result.total)] : ["No jobs chosen yet", ""]);
  byId("chosen").replaceChildren(...rows.map(priceRow));
  document.dispatchEvent(new Event("jobs-changed")); // booking.js listens for this
}

byId("search").addEventListener("input", renderJobs);
byId("group").addEventListener("change", renderJobs);
byId("estimate").addEventListener("submit", (event) => event.preventDefault());

// ---------- Problem finder ----------
// Each choice leads to another question (next) or to a service (answer).

const START = {
  question: "When do you notice the problem?",
  choices: [
    { label: "When I pedal", next: { question: "What happens when you pedal?", choices: [
      { label: "It squeaks or grinds", answer: "chain" },
      { label: "The chain slips or jumps", answer: "gears" },
      { label: "Something knocks or feels loose", answer: "crank" },
    ] } },
    { label: "When I brake", next: { question: "How do the brakes feel?", choices: [
      { label: "Weak, or they squeal", answer: "brakes" },
      { label: "The lever is soft (hydraulic brakes)", answer: "bleed" },
    ] } },
    { label: "When I steer", answer: "steering" },
    { label: "All the time", next: { question: "What do you see?", choices: [
      { label: "The tyre goes flat", answer: "puncture" },
      { label: "The wheel wobbles", answer: "wheel" },
    ] } },
    { label: "I haven’t ridden it for months", answer: "service" },
  ],
};

function choiceButton(label, action) {
  const button = make("button", "choice", label);
  button.type = "button";
  button.addEventListener("click", action);
  return button;
}

function showStep(step, moveFocus) {
  byId("finder-question").textContent = step.question;
  const buttons = step.choices.map((choice) =>
    choiceButton(choice.label, () => (choice.answer ? showAnswer(choice.answer) : showStep(choice.next, true))));
  if (step !== START) buttons.push(choiceButton("Start again", () => showStep(START, true)));
  byId("finder-choices").replaceChildren(...buttons);
  if (moveFocus) byId("finder-question").focus();
}

function showAnswer(id) {
  const service = SERVICES.find((item) => item.id === id);
  byId("finder-question").textContent = "This sounds like a job for: " + service.name + ", " + rupees(service.price) + ".";
  byId("finder-choices").replaceChildren(
    choiceButton("Add to my list", () => {
      selected.add(id);
      renderJobs();
      renderTotal();
      byId("finder-question").textContent = service.name + " is on your list.";
      byId("finder-choices").replaceChildren(choiceButton("Check another problem", () => showStep(START, true)));
      byId("finder-question").focus();
    }),
    choiceButton("Start again", () => showStep(START, true)));
  byId("finder-question").focus();
}

showStep(START, false);
renderJobs();
renderTotal();
