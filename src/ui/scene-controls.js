import { mountScene } from "../scene/index.js";

export const sceneMarkup =
  '<div class="scene-backdrop"><canvas class="scene-bloom" aria-hidden="true"></canvas><canvas id="signal-hill" aria-hidden="true"></canvas></div>';
export function mountSceneControls(hero) {
  const scene = mountScene(hero.querySelector("#signal-hill"), {
    hero,
    bloom: hero.querySelector(".scene-bloom"),
    alwaysAnimate: true,
  });
  const testMode =
    import.meta.env.DEV ||
    new URLSearchParams(location.search).get("test") === "1";
  if (testMode)
    window.__phanimScene = {
      setSeason: scene.setSeason,
      setMood: scene.setMood,
      setAuto: scene.setAuto,
    };
  return () => {
    scene.destroy();
    if (testMode) delete window.__phanimScene;
  };
}
