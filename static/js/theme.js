/**
 * Light / dark theme toggle.
 * The initial theme is set in <head> to avoid a flash; this file handles clicks.
 */
(() => {
  const root = document.documentElement;
  const btn = document.getElementById("themeToggle");
  const icon = btn?.querySelector("i");

  /** Applies a theme, saves it, and updates the toggle icon. */
  function setTheme(theme) {
    root.dataset.theme = theme;
    root.setAttribute("data-bs-theme", theme);
    localStorage.setItem("theme", theme);
    if (icon) {
      icon.className =
        theme === "dark" ? "fa-solid fa-sun" : "fa-solid fa-moon";
    }
  }

  setTheme(root.dataset.theme || "light");

  btn?.addEventListener("click", () => {
    setTheme(root.dataset.theme === "dark" ? "light" : "dark");
  });
})();
