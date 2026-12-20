import "./fonts.js";
import "./ui/styles/app.css";
import "./ui/styles/mobile.css";
import "./ui/styles/scene.css";
import "./ui/styles/panels.css";
import "./ui/styles/glass.css";
import "./ui/styles/product.css";
import "./ui/styles/reel.css";
import "./ui/styles/album.css";
import "./ui/styles/studio.css";
import "./ui/styles/fullscreen.css";
import "./ui/styles/embed.css";
import "./ui/styles/workspace.css";
import { landing } from "./ui/landing.js";
import { toast } from "./ui/components.js";
import { initializeGlass } from "./ui/glass.js";
import { openProject, projectAutosave } from "./ui/projects.js";
initializeGlass();
const root = document.querySelector("#app");
let cleanup;
let opening = 0;
let lastPhoto;
const startingProject = history.state?.projectId;
if (!startingProject) history.replaceState({ screen: "home" }, "");
window.addEventListener("popstate", () => {
  const id = history.state?.projectId;
  if (id) resumeProject(id);
  else if (history.state?.screen === "editor" && lastPhoto) open(...lastPhoto);
  else home();
});
function home() {
  opening++;
  cleanup?.();
  cleanup = landing(root, open, resumeProject);
  window.scrollTo(0, 0);
}
async function resumeProject(id) {
  const request = ++opening;
  try {
    const project = await openProject(id);
    if (request !== opening) return;
    if (!project) throw new Error("This project is no longer on this device.");
    await open(project.image, undefined, project.preset, undefined, project.name, id);
  } catch (error) {
    if (request !== opening) return;
    history.replaceState({ screen: "home" }, "");
    home();
    toast(error.message);
  }
}

async function open(image, effect, preset, intent, name = "Untitled artwork", id = crypto.randomUUID()) {
  const request = ++opening;
  try {
    const { editor } = await import("./ui/editor.js");
    if (request !== opening) return;
    cleanup?.();
    const state = { screen: "editor", projectId: id };
    const onHome = () => {
      if (history.state?.fromHome) history.back();
      else {
        history.replaceState({ screen: "home" }, "");
        home();
      }
    };
    cleanup = editor(root, image, effect, onHome, preset, intent, projectAutosave(id, name, toast));
    lastPhoto = [image, effect, preset, intent, name, id];
    if (history.state?.screen !== "editor") history.pushState({ ...state, fromHome: true }, "");
    else history.replaceState({ ...state, fromHome: history.state.fromHome }, "");
    window.scrollTo(0, 0);
  } catch (e) {
    if (request !== opening) return;
    history.replaceState({ screen: "home" }, "");
    home();
    const error = root.querySelector("#landing-error");
    if (error) error.textContent = e.message;
    toast(e.message);
  }
}
if (startingProject) resumeProject(startingProject);
else home();
