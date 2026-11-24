import React from "react";
import { createRoot } from "react-dom/client";
import "./popup.css";

function Popup() {
  return (
    <main>
      <h1>Knowledge Capture</h1>
      <p>Extension scaffold</p>
      <p>Authentication, workspace selection, and saving are not connected yet.</p>
    </main>
  );
}

const rootElement = document.getElementById("root");

if (!rootElement) {
  throw new Error("Popup root element is missing");
}

createRoot(rootElement).render(
  <React.StrictMode>
    <Popup />
  </React.StrictMode>
);
