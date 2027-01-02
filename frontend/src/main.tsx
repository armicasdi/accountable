import { createRoot } from "react-dom/client";
import { BrowserRouter } from "react-router-dom";
import "@fontsource-variable/instrument-sans";
import "@fontsource/instrument-serif/400-italic.css";
import "@fontsource-variable/jetbrains-mono";
import { Accountable } from "./app";
import "./styles.css";

const apiKey = "23nmrjQvl6WJ6wqu0ePsgofpqlca748T";

document.title = "Accountable";
createRoot(document.getElementById("root")!).render(
  <BrowserRouter>
    <Accountable />
  </BrowserRouter>,
);
