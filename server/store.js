// store.js: keeps users and bookings in data/db.json.
const fs = require("fs");
const path = require("path");

const FOLDER = process.env.DATA_DIR || path.join(__dirname, "..", "data");
const FILE = path.join(FOLDER, "db.json");

// Bicycles for the first run. After that, admins change them on the dashboard.
const FIRST_BIKES = [
  { id: "city-rider", name: "City Rider 7", type: "City or commuter", price: 12500, stock: 4,
    text: "A relaxed step-through bicycle for work, college and shopping. It comes with a basket, carrier, mudguards and chain cover.",
    details: { frame: "Steel, step-through", gears: "7-speed", brakes: "Rim brakes", wheels: "28 inch", weight: "15.5 kg", rider: "150 to 180 cm" } },
  { id: "hill-climber", name: "Hill Climber 21", type: "Mountain", price: 18900, stock: 3,
    text: "Made for rough paths and hills. The front suspension and wide, knobbly tyres soak up bumps and grip loose ground.",
    details: { frame: "Aluminium", gears: "21-speed", brakes: "Disc brakes, front and back", wheels: "27.5 inch", weight: "14.2 kg", rider: "160 to 185 cm" } },
  { id: "swift-road", name: "Swift Road", type: "Road", price: 32000, stock: 2,
    text: "A light, quick bicycle for long rides and fitness on smooth roads. The dropped handlebar gives you several hand positions.",
    details: { frame: "Aluminium, carbon fork", gears: "18-speed", brakes: "Dual-pivot rim brakes", wheels: "700c, 25 mm tyres", weight: "9.4 kg", rider: "165 to 188 cm" } },
  { id: "everyday-hybrid", name: "Everyday Hybrid", type: "Hybrid", price: 16500, stock: 5,
    text: "One bicycle for most things: office on weekdays, park tracks on Sunday. You sit upright, and the disc brakes work well in rain.",
    details: { frame: "Aluminium", gears: "21-speed", brakes: "Disc brakes, front and back", wheels: "700c, 38 mm tyres", weight: "13.1 kg", rider: "158 to 185 cm" } },
  { id: "pocket-fold", name: "Pocket Fold", type: "Folding", price: 21000, stock: 2,
    text: "Folds in the middle to fit a car boot, a train or a small flat. The seat and handlebar adjust, so the family can share it.",
    details: { frame: "Steel, folding", gears: "6-speed", brakes: "Rim brakes", wheels: "20 inch", weight: "12.8 kg", rider: "145 to 185 cm" } },
  { id: "little-star", name: "Little Star 16", type: "Children’s", price: 5800, stock: 6,
    text: "A steady first bicycle for ages 4 to 7. The chain cover keeps clothes clean, and the training wheels come off when your child is ready.",
    details: { frame: "Steel", gears: "Single speed", brakes: "Front hand brake, back pedal brake", wheels: "16 inch", weight: "8.9 kg", rider: "100 to 120 cm" } },
];

function load() {
  if (!fs.existsSync(FILE)) return { users: [], bookings: [] };
  return JSON.parse(fs.readFileSync(FILE, "utf8"));
}

const db = load();
if (!db.bikes) db.bikes = FIRST_BIKES;
if (!db.orders) db.orders = [];

// Write to a second file, then swap it in. A crash halfway cannot damage the real file.
function save() {
  fs.mkdirSync(FOLDER, { recursive: true });
  fs.writeFileSync(FILE + ".tmp", JSON.stringify(db, null, 2));
  fs.renameSync(FILE + ".tmp", FILE);
}

// ---------- Bicycle photos ----------
const PHOTOS = path.join(FOLDER, "photos");

function savePhoto(name, bytes) {
  fs.mkdirSync(PHOTOS, { recursive: true });
  fs.writeFileSync(path.join(PHOTOS, name), bytes);
}

function removePhoto(name) {
  if (name) fs.rmSync(path.join(PHOTOS, name), { force: true });
}

module.exports = { db, save, PHOTOS, savePhoto, removePhoto };
