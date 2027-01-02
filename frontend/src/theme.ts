export type Theme = "light" | "dark";

export function currentTheme(): Theme {
  return document.documentElement.dataset.theme === "dark" ? "dark" : "light";
}

export function applyTheme(theme: Theme) {
  document.documentElement.dataset.theme = theme;
}

export function saveTheme(theme: Theme) {
  const { themeStorageKey } = document.documentElement.dataset;
  if (!themeStorageKey) return;
  try {
    window.localStorage.setItem(themeStorageKey, theme);
  } catch {
    // The document still uses the selected theme for this session.
  }
}
