// shop.js: the shop's data and shared rules. The pages and the server both use this file.
// To change a price or add a service, edit SERVICES. All pages update.

const SERVICES = [
  { id: "puncture", name: "Puncture repair", group: "Wheels", price: 80, text: "Patch the tube, check the tyre for glass and pump to the right pressure." },
  { id: "tyre", name: "Tyre or tube replacement", group: "Wheels", price: 120, text: "Fit a new tyre or tube on one wheel and check the rim tape." },
  { id: "wheel", name: "Wheel truing", group: "Wheels", price: 300, text: "Adjust the spokes until the wheel spins straight." },
  { id: "spoke", name: "Broken spoke replacement", group: "Wheels", price: 200, text: "Replace up to two broken spokes and even out the tension." },
  { id: "hub", name: "Wheel hub service", group: "Wheels", price: 350, text: "Clean and grease the bearings so the wheel turns freely." },

  { id: "brakes", name: "Brake adjustment", group: "Brakes and gears", price: 220, text: "Fit new pads, centre the brakes and tighten the cables." },
  { id: "bleed", name: "Hydraulic brake bleed", group: "Brakes and gears", price: 450, text: "Replace old brake fluid and remove air from one brake." },
  { id: "cables", name: "Cable replacement", group: "Brakes and gears", price: 180, text: "Fit new brake or gear cables and set them up." },
  { id: "gears", name: "Gear tuning", group: "Brakes and gears", price: 250, text: "Straighten the hanger and set the gears so they shift cleanly." },

  { id: "chain", name: "Chain clean and oil", group: "Chain and pedals", price: 150, text: "Take off old grease, check for wear and oil every link." },
  { id: "newchain", name: "Chain replacement", group: "Chain and pedals", price: 200, text: "Fit a new chain, cut it to length and test every gear." },
  { id: "pedals", name: "Pedal replacement", group: "Chain and pedals", price: 100, text: "Remove the old pedals, grease the threads and fit new ones." },
  { id: "crank", name: "Bottom bracket service", group: "Chain and pedals", price: 400, text: "Stop knocks and play where the pedals meet the frame." },

  { id: "steering", name: "Steering service", group: "Frame and fittings", price: 300, text: "Clean, grease and adjust the bearings that turn the handlebar." },
  { id: "fit", name: "Seat and handlebar fitting", group: "Frame and fittings", price: 150, text: "Set the height and reach to suit your body." },
  { id: "accessories", name: "Accessory fitting", group: "Frame and fittings", price: 100, text: "Fit lights, a bell, a lock, a basket, a carrier or mudguards." },

  { id: "safety", name: "Safety check", group: "Whole bicycle", price: 120, text: "Check brakes, tyres, bolts and steering, with a written list of problems." },
  { id: "wash", name: "Wash and polish", group: "Whole bicycle", price: 200, text: "Wash the frame and wheels, dry them and polish the paint." },
  { id: "assembly", name: "New bicycle assembly", group: "Whole bicycle", price: 500, text: "Build a boxed bicycle, then set up its brakes and gears." },
  { id: "service", name: "Full service", group: "Whole bicycle", price: 750, text: "Includes brakes, gears, chain clean, wheel truing, safety check and wash.", includes: ["brakes", "gears", "chain", "wheel", "safety", "wash"] },
];

const BIKE_TYPES = ["City or commuter", "Mountain", "Road", "Hybrid", "Folding", "Children’s", "Other"];
const SLOTS = ["09:00", "11:00", "13:00", "15:00", "17:00"];
const STATUSES = ["Booked", "In repair", "Ready", "Done", "Cancelled"];

// The details shown for each bicycle: a short id and its label. Empty ones are not shown.
const BIKE_DETAILS = [
  ["frame", "Frame"],
  ["gears", "Gears"],
  ["brakes", "Brakes"],
  ["wheels", "Wheel size"],
  ["weight", "Weight"],
  ["rider", "Rider height"],
];

const ORDER_STATUSES = ["Ordered", "Confirmed", "Ready", "Delivered", "Cancelled"];
const MAX_QUANTITY = 5; // bicycles in one order

// ---------- Prices ----------

// Works out each line and the total. Jobs already inside a full service cost nothing extra.
function priceJobs(ids) {
  const chosen = SERVICES.filter((service) => ids.includes(service.id));
  const covered = chosen.flatMap((service) => service.includes || []);
  const lines = chosen.map((service) => ({
    name: service.name,
    price: covered.includes(service.id) ? 0 : service.price,
  }));
  const total = lines.reduce((sum, line) => sum + line.price, 0);
  return { lines: lines, total: total };
}

function rupees(amount) {
  return "₹" + amount.toLocaleString("en-IN");
}

// Reads ids from the address, such as ?jobs=brakes,chain. Unknown ids are ignored.
function idsFromAddress(name) {
  const ids = (new URLSearchParams(location.search).get(name) || "").split(",");
  return SERVICES.map((service) => service.id).filter((id) => ids.includes(id));
}

// ---------- Dates and times ----------

function todayText() {
  const now = new Date();
  const two = (number) => String(number).padStart(2, "0");
  return now.getFullYear() + "-" + two(now.getMonth() + 1) + "-" + two(now.getDate());
}

function formatDay(date) {
  return new Date(date + "T00:00").toLocaleDateString("en-IN", { weekday: "long", day: "numeric", month: "long", year: "numeric" });
}

function formatSlot(slot) {
  const hour = Number(slot.slice(0, 2));
  return (hour > 12 ? hour - 12 : hour) + (hour < 12 ? " am" : " pm");
}

// 31 February is not a real date: JavaScript would silently turn it into March.
function isRealDate(value) {
  const date = new Date(value + "T00:00");
  return !Number.isNaN(date.getTime()) && date.getDate() === Number(value.slice(8));
}

function dateError(value) {
  if (value === "") return "Choose a day.";
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value) || !isRealDate(value)) return "Choose a real date.";
  if (value < todayText()) return "Choose today or a later day.";
  if (new Date(value + "T00:00").getDay() === 1) return "We’re closed on Mondays. Choose another day.";
  return "";
}

function isPast(date, slot) {
  return new Date(date + "T" + slot) <= new Date();
}

// ---------- Small helper for building the page safely ----------

// textContent shows typed HTML as plain text, so it can never run.
function make(tag, className, text) {
  const element = document.createElement(tag);
  if (className) element.className = className;
  if (text !== undefined) element.textContent = text;
  return element;
}

// Lets the server load this file with require(). Browsers skip this line.
if (typeof module !== "undefined") module.exports = { SERVICES, BIKE_TYPES, BIKE_DETAILS, SLOTS, STATUSES, ORDER_STATUSES, MAX_QUANTITY, todayText, dateError, isPast };
