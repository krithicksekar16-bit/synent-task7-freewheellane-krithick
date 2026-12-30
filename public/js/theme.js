// theme.js: light and dark mode. Loaded in <head> so the page never flashes the wrong colours.
const THEME_KEY = "freewheel-theme";

function readTheme() {
  try {
    return localStorage.getItem(THEME_KEY);
  } catch (error) {
    return null; // storage is blocked
  }
}

function setTheme(theme) {
  document.documentElement.dataset.theme = theme;
}

// Use the saved choice. If there is none, follow the computer or phone setting.
setTheme(readTheme() || (matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light"));

document.addEventListener("DOMContentLoaded", () => {
  const button = document.querySelector(".theme-switch");
  const isDark = () => document.documentElement.dataset.theme === "dark";
  const updateLabel = () => { button.textContent = isDark() ? "Light mode" : "Dark mode"; };

  button.addEventListener("click", () => {
    setTheme(isDark() ? "light" : "dark");
    try { localStorage.setItem(THEME_KEY, document.documentElement.dataset.theme); } catch (error) { /* not saved */ }
    updateLabel();
  });
  updateLabel();
});
