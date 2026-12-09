import React from "react";
import { createRoot } from "react-dom/client";
import { App } from "./app";
import "./popup.css";

const rootElement = document.getElementById("root");

if (!rootElement) {
  throw new Error("Popup root element is missing");
}

createRoot(rootElement).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>,
);
