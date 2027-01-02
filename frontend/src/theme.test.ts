// @vitest-environment jsdom
/// <reference types="vite/client" />
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import entryHtml from "../index.html?raw";
import { currentTheme, saveTheme } from "./theme";

const entry = new DOMParser().parseFromString(entryHtml, "text/html");
const storageKey = entry.documentElement.dataset.themeStorageKey!;
const startupScript = entry.head.querySelector("script")!.textContent!;

function startPage() {
  window.eval(startupScript);
  return currentTheme();
}

beforeEach(() => {
  document.documentElement.dataset.themeStorageKey = storageKey;
});

afterEach(() => {
  vi.restoreAllMocks();
  window.localStorage.clear();
  delete document.documentElement.dataset.themeStorageKey;
  delete document.documentElement.dataset.theme;
});

it("defaults to light for missing and invalid preferences", () => {
  expect(startPage()).toBe("light");
  window.localStorage.setItem(storageKey, "sepia");
  expect(startPage()).toBe("light");
});

it("saves and restores either choice", () => {
  saveTheme("dark");
  expect(window.localStorage.getItem(storageKey)).toBe("dark");
  expect(startPage()).toBe("dark");
  saveTheme("light");
  expect(window.localStorage.getItem(storageKey)).toBe("light");
  expect(startPage()).toBe("light");
});

it("defaults to light and tolerates writes when storage is unavailable", () => {
  vi.spyOn(window, "localStorage", "get").mockImplementation(() => {
    throw new DOMException("Storage is unavailable", "SecurityError");
  });
  expect(startPage()).toBe("light");
  expect(() => saveTheme("dark")).not.toThrow();
});
