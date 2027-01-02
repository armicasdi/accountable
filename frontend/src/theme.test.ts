// @vitest-environment jsdom
import { afterEach, expect, it, vi } from "vitest";
import { readTheme, saveTheme } from "./theme";

afterEach(() => {
  vi.restoreAllMocks();
  window.localStorage.clear();
});

it("defaults to light for missing and invalid preferences", () => {
  expect(readTheme()).toBe("light");
  window.localStorage.setItem("accountable-theme", "sepia");
  expect(readTheme()).toBe("light");
});

it("saves and restores either choice", () => {
  saveTheme("dark");
  expect(window.localStorage.getItem("accountable-theme")).toBe("dark");
  expect(readTheme()).toBe("dark");
  saveTheme("light");
  expect(window.localStorage.getItem("accountable-theme")).toBe("light");
  expect(readTheme()).toBe("light");
});

it("defaults to light and tolerates writes when storage is unavailable", () => {
  vi.spyOn(window, "localStorage", "get").mockImplementation(() => {
    throw new DOMException("Storage is unavailable", "SecurityError");
  });
  expect(readTheme()).toBe("light");
  expect(() => saveTheme("dark")).not.toThrow();
});
