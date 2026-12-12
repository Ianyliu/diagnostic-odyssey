import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { HashRouter } from "react-router-dom";
import "@fontsource-variable/newsreader/opsz.css";
import "@fontsource-variable/newsreader/opsz-italic.css";
import "@fontsource-variable/plus-jakarta-sans";
import "./styles/tokens.css";
import "./styles/base.css";
import "./styles/document.css";
import "./styles/figure.css";
import "./styles/tables.css";
import "./styles/plan.css";
import "./styles/brief.css";
import { App } from "./App.tsx";
import { WorkspaceProvider } from "./workspace.tsx";

const root = document.getElementById("root");
if (!root) throw new Error("missing #root");
createRoot(root).render(
  <StrictMode>
    <WorkspaceProvider>
      <HashRouter>
        <App />
      </HashRouter>
    </WorkspaceProvider>
  </StrictMode>
);
