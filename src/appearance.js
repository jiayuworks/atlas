import "./appearance.css";

export function appearance(pack, renderer, uniforms, draw) {
  const root = document.documentElement,
    home = document.querySelector("#home");
  if (__ATLAS_LOGO__) {
    const img = new Image();
    img.alt = "";
    img.src = __ATLAS_LOGO__;
    img.onerror = () => {
      img.remove();
      home.querySelector("svg").style.display = "";
    };
    home.querySelector("svg").style.display = "none";
    home.prepend(img);
  }
  if (pack.accent) {
    root.style.setProperty("--brand", pack.accent);
    uniforms.accent.value.set(pack.accent).convertLinearToSRGB();
  }
  const system = matchMedia("(prefers-color-scheme: dark)");
  const controls = document.querySelectorAll("[data-mode]");
  const storageKey = "atlas.appearance." + pack.title;
  let mode = pack.appearance ?? "system";
  try {
    const saved = localStorage.getItem(storageKey);
    if (["light", "dark", "system"].includes(saved)) mode = saved;
  } catch {}
  function apply() {
    const night = mode === "dark" || (mode === "system" && system.matches);
    root.dataset.theme = night ? "dark" : "light";
    renderer.setClearColor(night ? 0x111e2b : 0xf5f1e9);
    uniforms.night.value = Number(night);
    controls.forEach((control) =>
      control.setAttribute(
        "aria-pressed",
        String(control.dataset.mode === mode),
      ),
    );
    draw();
  }
  controls.forEach(
    (button) =>
      (button.onclick = () => {
        mode = button.dataset.mode;
        try {
          localStorage.setItem(storageKey, mode);
        } catch {}
        apply();
      }),
  );
  system.addEventListener("change", apply);
  apply();
}
