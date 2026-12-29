import { createRoot } from "react-dom/client";
import App from "./App";
import "./styles.css";
import "./editor.css";
import "./share.css";
import "./published.css";
import "./dashboard.css";
import "./site.css";

createRoot(document.getElementById("root")!).render(<App />);
