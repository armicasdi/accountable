import { createRoot } from "react-dom/client";
import { BrowserRouter } from "react-router-dom";
import "@fontsource-variable/instrument-sans";
import "@fontsource/instrument-serif/400-italic.css";
import "@fontsource-variable/jetbrains-mono";
import { Accountable } from "./app";
import { applyTheme, readTheme } from "./theme";
import "./styles.css";

document.title = "Accountable";
const theme = readTheme();
applyTheme(theme);
createRoot(document.getElementById("root")!).render(
  <BrowserRouter>
    <Accountable initialTheme={theme} />
  </BrowserRouter>,
);
