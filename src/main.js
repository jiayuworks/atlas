import { createTerrain, terrainScale, W, H } from "./terrain.js";
import "./base.css";
import base from "@pack/map.jpg";
import dem from "@pack/z.png";
import {
  pack,
  regions,
  anchors,
  districts,
  people,
  biomes,
  stats,
  rank,
} from "./world.js";
import * as T from "three";
const $ = (id) => document.getElementById(id),
  clamp = (a, b, c) => Math.max(b, Math.min(a, c));
import { esc, detail, profile, members, enableChart } from "./details.js";
import { appearance } from "./appearance.js";
async function init() {
  document.title = pack.title;
  for (const el of document.querySelectorAll("#home span,#about h2"))
    el.textContent = pack.title;
  document.querySelector("#about p").textContent = pack.description;
  $("dismiss").onclick = () => $("about").close();
  const {
    data,
    renderer,
    scene,
    el,
    camera,
    ctx,
    mesh,
    local,
    high,
    uniforms,
    z,
  } = await createTerrain(
    { base, dem, regions, outlines: pack.outlines },
    document.body,
  );
  let picked = -1,
    locked = -1,
    lines = true,
    showNames = false,
    showTerrain = true,
    flat = true,
    w,
    h,
    scale;
  let state = [2000, 1450, 1, 0, 0, 0],
    dest = state.slice(),
    scheduled = false;
  let currentCity = -1;
  let drawn = "",
    flight = null;
  function paint() {
    uniforms.lines.value = +lines;
    uniforms.terrain.value = +showTerrain;
    let key = picked + ":" + locked + ":" + currentCity;
    if (key !== drawn && picked >= 0) {
      let { p, l, r, t, b } = data[picked],
        size = Math.max(r - l, b - t, 58) + 32;
      l -= 16;
      t -= 16;
      local.setTransform(1, 0, 0, 1, 0, 0);
      local.fillStyle = "black";
      local.fillRect(0, 0, 1664, 1664);
      local.save();
      let ratio = 1664 / size;
      local.scale(ratio, ratio);
      local.translate(-l, -t);
      local.lineJoin = "round";
      local.fillStyle = "red";
      local.fill(p);
      local.globalCompositeOperation = "lighter";
      if (locked >= 0) {
        local.save();
        local.clip(p);
        local.strokeStyle = "#0000b5";
        local.lineWidth = size / 790;
        let cells = new Path2D();
        for (let [name, pt, rings] of districts[picked])
          for (let ring of rings) {
            cells.moveTo(...ring[0]);
            for (let q of ring) cells.lineTo(...q);
            cells.closePath();
          }
        local.stroke(cells);
        if (locked === picked && currentCity >= 0) {
          let c = paths[locked][currentCity];
          local.lineWidth = size / 300;
          local.fillStyle = "#005300";
          local.strokeStyle = "#00ff00";
          local.fill(c);
          local.stroke(c);
        }
        local.restore();
      }
      local.strokeStyle = "#00ff00";
      local.lineWidth = locked >= 0 ? size / 345 : Math.max(2.5, 5 / state[2]);
      local.stroke(p);
      local.restore();
      uniforms.box.value.set(l / W, 1 - (t + size) / H, size / W, size / H);
      high.needsUpdate = true;
    }
    drawn = key;
    uniforms.mark.value = picked >= 0 ? 1 : flight?.opacity || 0;
    draw();
  }
  let tags = [];
  function refreshTags() {
    $("labels").replaceChildren();
    let labels =
      locked < 0
        ? anchors.map((pt, i) => [data[i].name, pt])
        : districts[locked].map(([s, pt]) => [s, pt]);
    tags = labels.map(([s, [x, y]], j) => {
      let n = document.createElement("b");
      n.textContent = (j === 0 && locked >= 0 ? "● " : "") + s;
      $("labels").append(n);
      if (locked >= 0) n.className = "city";
      return [n, x, y];
    });
  }
  refreshTags();
  // Interpolate over exactly the same two triangles as PlaneGeometry.
  function elev(x, y) {
    x /= 4;
    y /= 4;
    if (x < 0 || x >= 1000 || y < 0 || y >= 750) return 0;
    let i = Math.floor(x),
      j = Math.floor(y),
      u = x - i,
      v = y - j,
      k = 4 * (j * 1001 + i);
    return (
      mesh.scale.z *
      (u + v <= 1
        ? z[k] * (1 - u - v) + z[k + 4] * u + z[k + 4004] * v
        : z[k + 4008] * (u + v - 1) +
          z[k + 4] * (1 - v) +
          z[k + 4004] * (1 - u))
    );
  }
  function screen(x, y) {
    let p = new T.Vector3(x - 2000, 1500 - y, elev(x, y)).applyMatrix4(
      mesh.matrixWorld,
    );
    return [w / 2 + p.x * scale, h / 2 - p.y * scale];
  }
  // Walk the orthographic ray from the camera side. Crossings of x,y,x+y
  // grid lines split the ray into intervals linear in triangle height.
  function world(x, y) {
    let [cx, cy, , a, t] = state,
      dx = (x - w / 2 + w * state[5]) / scale,
      dy = (h / 2 - lift - y) / scale,
      k = Math.cos(a),
      s = Math.sin(a);
    t *= Math.PI / 180;
    let u = dy / Math.cos(t),
      p = cx + dx * k + u * s,
      q = cy + dx * s - u * k;
    let vx = -s * Math.tan(t),
      vy = k * Math.tan(t),
      top = 255 * mesh.scale.z;
    if (!t || !top) return [p, q];
    let cuts = [top, 0];
    for (let [b, d] of [
      [p, vx],
      [q, vy],
      [p + q, vx + vy],
    ]) {
      if (Math.abs(d) < 1e-8) continue;
      let end = b + d * top;
      for (
        let c = 4 * Math.ceil(Math.min(b, end) / 4);
        c < Math.max(b, end);
        c += 4
      )
        cuts.push((c - b) / d);
    }
    cuts.sort((a, b) => b - a);
    let prev = top,
      error = top - elev(p + vx * top, q + vy * top);
    for (let h of cuts) {
      let f = h - elev(p + vx * h, q + vy * h);
      if (f <= 0) {
        let z = f === 0 ? h : h + ((prev - h) * -f) / (error - f);
        return [p + z * vx, q + z * vy];
      }
      prev = h;
      error = f;
    }
    return [p, q];
  }
  function fly(to) {
    let from = state.slice();
    from[3] = Math.atan2(Math.sin(from[3]), Math.cos(from[3]));
    dest = to;
    flight = {
      from,
      start: performance.now(),
      opacity: uniforms.fade.value,
      ms: matchMedia("(prefers-reduced-motion: reduce)").matches ? 1 : 760,
    };
    draw();
  }
  function cancelFlight() {
    if (flight) {
      flight = null;
      dest = state.slice();
      draw();
    }
  }
  function draw() {
    if (!scheduled) {
      scheduled = true;
      requestAnimationFrame(frame);
    }
  }
  let lift = 0,
    last = 0;
  function frame(now) {
    let factor = 1 - Math.exp(-Math.min(65, now - last) / 105);
    last = now;
    scheduled = false;
    if (flight) {
      let { start, from, ms, opacity } = flight,
        t = clamp((now - start) / ms, 0, 1),
        k = t * t * (3 - 2 * t);
      let zoom = Math.exp(Math.log(from[2]) * (1 - k) + Math.log(dest[2]) * k);
      state = from.map((v, i) =>
        i === 2
          ? zoom
          : i < 2
            ? v +
              ((dest[i] - v) * k * dest[2]) / (from[2] * (1 - k) + dest[2] * k)
            : v + (dest[i] - v) * k,
      );
      uniforms.fade.value = opacity + ((locked >= 0 ? 1 : 0) - opacity) * k;
      if (locked < 0) uniforms.mark.value = uniforms.fade.value;
      if (t === 1) flight = null;
      else draw();
    } else {
      state = state.map((n, i) => {
        let delta = dest[i] - n;
        if (Math.abs(delta) < (i < 2 ? 0.25 : 0.0008)) return dest[i];
        draw();
        return n + delta * factor;
      });
      uniforms.fade.value = locked >= 0 ? 1 : 0;
      uniforms.mark.value = picked >= 0 ? 1 : 0;
    }
    let [cx, cy, zoom, a, tilt] = state;
    scale =
      Math.min(w / 3010, h / (2480 - 270 * Math.min(1, tilt / 32))) * zoom;
    $("needle").style.transform = "rotate(" + -a + "rad)";
    for (let [id, t] of [
      ["flat", 0],
      ["solid", 32],
      ["low", 56],
    ]) {
      let active = Math.abs(dest[4] - t) < 0.5;
      $(id).classList.toggle("on", active);
      $(id).setAttribute("aria-pressed", active);
    }
    camera.zoom = scale;
    camera.updateProjectionMatrix();
    mesh.rotation.set((-tilt * Math.PI) / 180, 0, a, "XYZ");
    // Match the approved overview, then halve vertical exaggeration for every 4x zoom.
    mesh.scale.z = showTerrain ? terrainScale(zoom) : 0;
    mesh.position.set(2000 - cx, cy - 1500, 0).applyEuler(mesh.rotation);
    mesh.position.x -= (w * state[5]) / scale;
    lift = w <= 850 ? h * (trip ? 0.17 : 0.24 * uniforms.fade.value) : 0;
    mesh.position.y += lift / scale;
    renderer.render(scene, camera);
    drawTrail(now);
    label.hidden = currentCity < 0 || locked < 0;
    if (!label.hidden) {
      const [name, pt] = districts[locked][currentCity],
        [x, y] = screen(...pt);
      label.textContent = name;
      label.style.left = x + "px";
      label.style.top = y + "px";
    }
    $("labels").hidden = !showNames;
    let used = [];
    if (showNames)
      tags.forEach(([n, x, y], i) => {
        let [px, py] = screen(x, y);
        let width = n.textContent.length * 7 + 9;
        n.hidden =
          px < 0 ||
          px > w ||
          py < 85 ||
          py > h - 30 ||
          used.some(
            ([x, y, d]) =>
              Math.abs(px - x) < d + width && Math.abs(py - y) < 24,
          );
        if (!n.hidden) used.push([px, py, width]);
        n.style.opacity = locked < 0 ? 1 : uniforms.fade.value;
        n.style.left = px + "px";
        n.style.top = py + "px";
      });
  }
  function resize() {
    w = innerWidth;
    h = innerHeight;
    if (locked >= 0 || trip) dest[5] = offset(locked);
    renderer.setPixelRatio(Math.min(2, devicePixelRatio));
    renderer.setSize(w, h);
    Object.assign(camera, {
      left: -w / 2,
      right: w / 2,
      top: h / 2,
      bottom: -h / 2,
    });
    draw();
  }
  window.onresize = resize;
  function hit(x, y) {
    let [u, v] = world(x, y);
    for (let i = data.length - 1; i >= 0; i--) {
      let { p, l, r, t, b } = data[i];
      if (u >= l && u <= r && v >= t && v <= b && ctx.isPointInPath(p, u, v))
        return i;
    }
    return -1;
  }
  function metrics(i) {
    if (!stats[i]) return "";
    const { g, p, rate, values } = stats[i];
    const min = Math.min(...values),
      range = Math.max(...values) - min;
    const y = (v) => (range ? 46 - ((v - min) / range) * 40 : 26);
    const path = values
      .map(
        (v, j) =>
          (j ? "L" : "M") + (j * 260) / (values.length - 1) + " " + y(v),
      )
      .join(" ");
    return ` <div class="metric"><small>GDP</small><small>GDP growth</small>
 <div><b>${(g / 10).toLocaleString("en-US")}B</b> ${esc(pack.currency)}</div><b class="gain">${rate > 0 ? "+" : ""}${rate.toFixed(1)}%</b></div>
 <svg class="spark" viewBox="0 0 260 54" preserveAspectRatio="none" aria-label="GDP trend"><defs><linearGradient id="fill" x2="0" y2="1"><stop stop-color="#199374" stop-opacity=".22"/><stop offset="1" stop-color="#199374" stop-opacity="0"/></linearGradient></defs><path d="${path}V54H0Z" fill="url(#fill)"/><path d="${path}" fill="none" stroke-width="2" stroke-linejoin="round" stroke="#159470"/><circle cx="260" cy="${y(g)}" r="3.5" fill="#159470"/></svg>
 <div class="caption"><span>${pack.year - values.length + 1}–${pack.year} GDP</span><span>Rank #${rank(i, "g")}</span></div>
 <div class="metric"><small>Population</small><small>GDP per capita</small><div><b>${Math.round(p * 10000).toLocaleString("en-US")}</b></div><div><b>${Math.round((g * 10000) / p).toLocaleString("en-US")}</b> ${esc(pack.currency)}</div></div>
`;
  }
  function card(i) {
    const name = esc(data[i].name);
    const btn = locked < 0 ? "Explore " + name : "Back to map";
    return `<div class="heading"><h2>${name}</h2><span>${esc(pack.badge)}</span></div>

<div class="area">${esc(biomes[i])}${districts[i].length ? " · " + esc(districts[i][0][0]) : ""}</div>
${members(i, () => true, 2)}
${metrics(i)}
 <div class="notice">${people[i].length ? "Select a profile · " : ""}${stats[i] || people[i].length ? esc(pack.calendar) + " " + pack.year : ""}</div>
 <button class="go">${locked >= 0 ? "← " : ""}${btn}${locked < 0 ? " →" : ""}</button>`;
  }
  let panel = $("panel"),
    timer;

  const paths = districts.map((towns) =>
    towns.map(([, pt, rings]) => {
      let path = new Path2D();
      for (let ring of rings) {
        path.moveTo(...ring[0]);
        for (let q of ring) path.lineTo(...q);
        path.closePath();
      }
      return path;
    }),
  );
  function cityAt(e) {
    let [x, y] = world(e.clientX, e.clientY);
    return paths[locked].findIndex((p) => ctx.isPointInPath(p, x, y));
  }
  const label = $("focusLabel");

  let resumeProfile = null,
    tab = "overview",
    sort = "gdp",
    trip = null;
  function show(i) {
    panel.classList.add("detail");
    panel.innerHTML = detail(i, tab, sort, metrics);
    enableChart(panel);
    if (resumeProfile) {
      const back = document.createElement("button");
      back.textContent = "‹ Back to " + resumeProfile.name;
      back.className = "jump resume";
      back.onclick = resumeProfile.open;
      panel.querySelector("header").prepend(back);
    }
    panel.scrollTop = 0;
    panel.querySelector(".go").onclick = reset;
    panel.querySelectorAll("[data-view]").forEach(
      (b) =>
        (b.onclick = () => {
          tab = b.dataset.view;
          show(i);
        }),
    );
    panel.querySelectorAll("[data-sort]").forEach(
      (b) =>
        (b.onclick = () => {
          sort = b.dataset.sort;
          show(i);
        }),
    );
    panel
      .querySelectorAll("[data-person]")
      .forEach((b) => (b.onclick = () => travel(i, +b.dataset.person)));
    panel.querySelectorAll("[data-town]").forEach((b) => {
      b.classList.toggle("active", currentCity === +b.dataset.town);
      b.onclick = () => locate(+b.dataset.town);
    });
  }

  const trail = $("trail");
  function stopTrip() {
    trip = null;
    trail.replaceChildren();
  }
  function drawTrail(now) {
    if (!trip) return;
    const { stops, start } = trip;
    if (!stops.length) return;
    const points = stops.map((i) => screen(...anchors[i]));
    const t = trip.paused ?? clamp((now - start) / 1850, 0, stops.length - 1);
    trip.progress = t;
    const play = $("play");
    if (play)
      play.textContent =
        t === stops.length - 1
          ? "Replay"
          : trip.paused != null
            ? "Resume"
            : "Pause";
    const j = Math.floor(t);
    const pos = points[j].map(
      (v, d) => v + ((points[j + 1] ?? points[j])[d] - v) * (t - j),
    );
    const line = points
      .slice(0, j + 1)
      .concat([pos])
      .join(" ");
    trail.innerHTML =
      `<polyline points="${line}" fill="none" stroke="white" stroke-width="6"/><polyline points="${line}" fill="none" stroke="#1675ef" stroke-width="3"/>` +
      points
        .map(
          ([x, y], k) =>
            `<g transform="translate(${x} ${y})"><circle r="6" fill="${k <= t ? "#1675ef" : "#526475"}" stroke="white" stroke-width="3"/><text y="-16" text-anchor="middle">${esc(data[stops[k]].name)}</text></g>`,
        )
        .join("") +
      `<circle cx="${pos[0]}" cy="${pos[1]}" r="5" fill="#1675ef"/>`;
    panel
      .querySelectorAll(".step")
      .forEach((el, k) => el.classList.toggle("active", k <= t));
    if (trip.paused == null && t < stops.length - 1) draw();
  }
  function travel(i, j, returnTo, step) {
    resumeProfile = null;
    clearTimeout(timer);
    const from = returnTo ?? (locked === i ? tab : "overview");
    currentCity = picked = locked = -1;
    const person = people[i][j],
      { stops } = person;
    trip = {
      stops,
      origin: i,
      from,
      progress: step ?? 0,
      paused: step,
      start:
        performance.now() +
        (matchMedia("(prefers-reduced-motion: reduce)").matches
          ? -1850 * stops.length
          : 760),
    };
    refreshTags();
    syncInput();
    panel.classList.remove("left");
    panel.hidden = false;
    panel.classList.add("detail");
    panel.innerHTML = profile(i, person);
    panel.scrollTop = 0;
    panel.querySelector(".go").onclick = () => focus(i, from);
    if ($("play"))
      $("play").onclick = () => {
        if (trip.progress === stops.length - 1) {
          trip.start = performance.now();
          trip.paused = null;
        } else if (trip.paused == null) trip.paused = trip.progress;
        else {
          trip.start = performance.now() - 1850 * trip.paused;
          trip.paused = null;
        }
        draw();
      };
    panel.querySelectorAll(".step").forEach(
      (el, k) =>
        (el.onclick = () =>
          focus(stops[k], "overview", {
            name: person.name,
            open: () => travel(i, j, from, k),
          })),
    );
    fly([2000, 1450, w > 850 ? 0.72 : 0.83, 0, flat ? 0 : 32, offset(i)]);
    paint();
  }
  function locate(j) {
    currentCity = j;
    paint();
    panel
      .querySelectorAll("[data-town]")
      .forEach((el) => el.classList.toggle("active", j === +el.dataset.town));
  }
  function select(i) {
    clearTimeout(timer);
    picked = i;
    paint();
    panel.hidden = i < 0;
    if (i < 0) return;
    panel.classList.toggle("detail", locked >= 0);
    if (locked >= 0) show(i);
    else {
      panel.innerHTML = card(i);
      panel.scrollTop = 0;
      panel.querySelector(".go").onclick = () => focus(i);
      panel
        .querySelectorAll("[data-person]")
        .forEach((b) => (b.onclick = () => travel(i, +b.dataset.person)));
    }
    let sx = screen(
      (data[i].l + data[i].r) / 2,
      (data[i].b + data[i].t) / 2,
    )[0];
    panel.classList.toggle("left", w > 850 && locked < 0 && sx > w * 0.61);
    if (!matchMedia("(prefers-reduced-motion: reduce)").matches)
      panel.animate(
        [
          { opacity: 0.2, transform: "translateY(7px) scale(.985)" },
          { opacity: 1, transform: "none" },
        ],
        { duration: 210, easing: "ease-out" },
      );
  }
  function offset(i) {
    return w > 850 ? Math.min(230 / w, 0.215) : 0;
  }
  function focus(i, view = "overview", resume = null) {
    resumeProfile = resume;
    tab = view;
    sort = "gdp";
    stopTrip();
    currentCity = -1;
    if (i < 0) return reset();
    let { l, r, t, b } = data[i],
      k = Math.min(
        (w * (w > 850 ? 0.9 * (1 - 2 * offset(i)) : 0.88)) /
          Math.max(75, r - l),
        (h * (w > 850 ? 0.72 : 0.36)) /
          Math.max(70, (b - t) * (flat ? 1 : 0.86)),
      );
    k = Math.min(k, 14 * Math.min(w / 3010, h / (flat ? 2480 : 2210)));
    fly([
      (l + r) / 2,
      (t + b) / 2 - 23,
      k / Math.min(w / 3010, h / (flat ? 2480 : 2210)),
      0,
      flat ? 0 : 32,
      offset(i),
    ]);
    locked = i;
    refreshTags();
    syncInput();
    select(i);
  }
  function reset() {
    resumeProfile = null;
    stopTrip();
    currentCity = -1;
    locked = -1;
    refreshTags();
    fly([2000, 1450, 1, 0, flat ? 0 : 32, 0]);
    syncInput();
    select(-1);
  }
  function hover(e) {
    if (trip || flight || locked >= 0 || !prefs.hidden || !results.hidden)
      return;
    let i = hit(e.clientX, e.clientY);
    el.style.cursor = i < 0 ? "grab" : "pointer";
    clearTimeout(timer);
    if (i !== picked)
      timer = setTimeout(() => select(i), i < 0 ? 330 : picked >= 0 ? 150 : 75);
  }
  // Pinch gestures never select a region when the final finger lifts.
  const touches = new Map();
  let distance = 0;
  function pinch() {
    const [a, b] = [...touches.values()];
    const current = Math.hypot(b.x - a.x, b.y - a.y);
    if (distance > 0 && current > 0)
      zoom(current / distance, (a.x + b.x) / 2, (a.y + b.y) / 2);
    distance = current;
  }
  let drag;
  panel.onpointerenter = () => clearTimeout(timer);
  el.onpointerleave = () => {
    clearTimeout(timer);
    if (!trip && locked < 0 && !drag && picked >= 0)
      timer = setTimeout(() => select(-1), 300);
  };
  el.onpointerdown = (e) => {
    if (e.pointerType === "touch") {
      touches.set(e.pointerId, { x: e.clientX, y: e.clientY });
      el.setPointerCapture(e.pointerId);
      if (touches.size >= 2) {
        drag = null;
        distance = 0;
        pinch();
        return;
      }
    }
    if (!e.isPrimary) return;
    clearTimeout(timer);
    cancelFlight();
    drag = [e.clientX, e.clientY, ...state, e.button];
    el.setPointerCapture(e.pointerId);
  };
  el.onpointermove = (e) => {
    if (touches.has(e.pointerId)) {
      touches.set(e.pointerId, { x: e.clientX, y: e.clientY });
      if (touches.size > 1) {
        pinch();
        return;
      }
      if (!drag) return;
    }
    if (!e.isPrimary) return;
    if (!drag) {
      if (trip) {
        el.style.cursor = "grab";
        return;
      }
      if (locked >= 0) {
        el.style.cursor = cityAt(e) >= 0 ? "pointer" : "grab";
        return;
      }
      return hover(e);
    }
    let [x, y, cx, cy, k, a, t, offset, btn] = drag,
      dx = e.clientX - x,
      dy = e.clientY - y;
    if (Math.hypot(dx, dy) < 4 && !drag.moved) return;
    if (!drag.moved && locked < 0 && picked >= 0) select(-1);
    drag.moved = true;
    if (btn === 2 || e.shiftKey) {
      view(a - dx * 0.005, t + dy * 0.2);
    } else {
      let u = dx / scale,
        v = -dy / scale / Math.cos((t * Math.PI) / 180);
      dest[0] = clamp(cx - u * Math.cos(a) - v * Math.sin(a), 500, 3400);
      dest[1] = clamp(cy - u * Math.sin(a) + v * Math.cos(a), 350, 2700);
    }
    draw();
  };
  el.onpointerup = (e) => {
    touches.delete(e.pointerId);
    distance = 0;
    if (!e.isPrimary) return;
    if (!trip && drag && !drag.moved && e.button === 0) {
      let i = hit(e.clientX, e.clientY);
      if (i === locked && locked >= 0) {
        let j = cityAt(e);
        if (j >= 0) locate(j);
      } else if (i >= 0 && locked !== i) focus(i);
      else if (i < 0) reset();
    }
    drag = null;
  };
  el.onpointercancel = el.onlostpointercapture = (e) => {
    touches.delete(e.pointerId);
    distance = 0;
    drag = null;
  };
  el.oncontextmenu = (e) => e.preventDefault();
  function zoom(f, x = w / 2 - w * state[5], y = h / 2 - lift) {
    cancelFlight();
    clearTimeout(timer);
    if (picked >= 0 && locked < 0) select(-1);
    let [p, q] = world(x, y),
      k = clamp(dest[2] * f, 0.7, 14),
      r = dest[2] / k;
    dest[0] = p + (dest[0] - p) * r;
    dest[1] = q + (dest[1] - q) * r;
    dest[2] = k;
    draw();
  }
  el.onwheel = (e) => {
    e.preventDefault();
    zoom(Math.exp(-clamp(e.deltaY, -150, 150) * 0.003), e.clientX, e.clientY);
  };
  el.ondblclick = (e) => {
    if (!flight) zoom(1.3, e.clientX, e.clientY);
  };
  $("plus").onclick = () => zoom(1.4);
  $("minus").onclick = () => zoom(1 / 1.4);
  const input = $("search"),
    results = $("results"),
    options = $("options"),
    finder = $("finder");
  let active = 0,
    matches = [];
  function syncInput() {
    input.value = locked < 0 ? "" : data[locked].name;
    input.title = input.value;
  }
  function closePicker() {
    panel.style.visibility = "";
    results.hidden = true;
    input.setAttribute("aria-expanded", "false");
    input.removeAttribute("aria-activedescendant");
    input.blur();
    syncInput();
    $("clear").hidden = true;
    finder.querySelector("kbd").hidden = false;
  }
  function mark(n, scroll = true) {
    if (!matches.length) return;
    options.children[active]?.setAttribute("aria-selected", "false");
    active = (n + matches.length) % matches.length;
    let row = options.children[active];
    row.setAttribute("aria-selected", "true");
    input.setAttribute("aria-activedescendant", row.id);
    if (scroll) row.scrollIntoView({ block: "nearest" });
  }
  function choose(i) {
    closePicker();
    if (typeof i === "number") focus(i);
    else if (i.person != null) travel(i.region, i.person);
    else {
      focus(i.region, "towns");
      locate(i.town);
    }
  }
  function update() {
    let q = input.value.trim().toLowerCase();
    $("clear").hidden = !q;
    finder.querySelector("kbd").hidden = !!q;
    matches = data.flatMap(({ name }, i) =>
      name && name.toLowerCase().includes(q) ? [i] : [],
    );
    if (q) {
      data.forEach(({ name }, region) => {
        districts[region].forEach(([townName], town) => {
          if (townName.toLowerCase().includes(q))
            matches.push({ region, town, label: townName + " · " + name });
        });
        people[region].forEach((p, person) => {
          if (p.name.toLowerCase().includes(q))
            matches.push({
              region,
              person,
              label: p.name + " · " + name + " · " + p.role,
            });
        });
      });
    }
    if ("Full map".toLowerCase().includes(q)) matches.unshift(-1);
    $("caption").textContent = !q
      ? "Go to region"
      : matches.length
        ? "Results"
        : "No matches. Try another name.";
    options.replaceChildren();
    input.removeAttribute("aria-activedescendant");
    matches.forEach((i, j) => {
      let row = document.createElement("div");
      row.id = "place" + j;
      row.role = "option";
      row.textContent =
        typeof i === "object" ? i.label : i < 0 ? "Full map" : data[i].name;
      if (i === locked) row.className = "current";
      row.onpointermove = () => mark(j, false);
      row.onclick = () => choose(i);
      options.append(row);
    });
    options.scrollTop = 0;
    mark(q ? 0 : Math.max(0, matches.indexOf(locked)));
  }
  function openPicker() {
    if (!results.hidden) return;
    settings(false);
    clearTimeout(timer);
    if (locked < 0 && picked >= 0) select(-1);
    panel.style.visibility = "hidden";
    results.hidden = false;
    input.setAttribute("aria-expanded", "true");
    input.value = "";
    update();
  }
  input.onfocus = openPicker;
  input.oninput = update;
  finder.onpointerdown = (e) => {
    if (!results.contains(e.target) && e.target !== input) {
      e.preventDefault();
      input.focus();
    }
  };
  $("clear").onclick = () => {
    input.value = "";
    update();
    input.focus();
  };
  input.onkeydown = (e) => {
    if (e.isComposing) return;
    if (e.key === "ArrowDown" || e.key === "ArrowUp") {
      e.preventDefault();
      mark(active + (e.key === "ArrowDown" ? 1 : -1));
    }
    if (e.key === "Enter" && matches.length) {
      e.preventDefault();
      choose(matches[active]);
    }
    if (e.key === "Tab") closePicker();
  };
  document.addEventListener(
    "pointerdown",
    (e) => {
      if (!results.hidden && !finder.contains(e.target)) closePicker();
    },
    true,
  );

  $("home").onclick = $("reset").onclick = reset;
  const gear = $("gear"),
    prefs = $("prefs");
  function settings(open) {
    panel.style.visibility = open ? "hidden" : "";
    prefs.hidden = !open;
    gear.setAttribute("aria-expanded", open);
    if (open) {
      clearTimeout(timer);
      if (locked < 0 && picked >= 0) select(-1);
    }
  }
  gear.onclick = () => settings(prefs.hidden);
  document.addEventListener(
    "pointerdown",
    (e) => {
      if (
        !prefs.hidden &&
        !prefs.contains(e.target) &&
        !gear.contains(e.target) &&
        !$("about").open
      )
        settings(false);
    },
    true,
  );
  window.onkeydown = (e) => {
    if ($("about").open || e.target.closest("textarea,form")) return;
    if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
      e.preventDefault();
      input.focus();
      input.select();
      return;
    }
    if (e.key !== "Escape") return;
    if (!results.hidden) {
      closePicker();
      return;
    }
    if (!prefs.hidden) {
      settings(false);
      gear.focus();
    } else if (trip) focus(trip.origin, trip.from);
    else if (resumeProfile) resumeProfile.open();
    else reset();
  };
  $("layers").onclick = (e) => {
    if (e.target.matches("button"))
      e.target.setAttribute("aria-checked", e.target.classList.contains("on"));
  };
  $("info").onclick = () => $("about").showModal();
  $("border").onclick = (e) => {
    lines = e.target.classList.toggle("on");
    paint();
  };
  $("terrain").onclick = (e) => {
    showTerrain = e.target.classList.toggle("on");
    paint();
  };
  $("names").onclick = (e) => {
    showNames = e.target.classList.toggle("on");
    draw();
  };
  const dial = $("dial"),
    tip = $("tip");
  let gesture = null,
    hideTimer;
  function hint(msg) {
    clearTimeout(hideTimer);
    tip.textContent = msg;
    tip.style.opacity = 1;
    hideTimer = setTimeout(
      () => (tip.textContent = "Drag to rotate or tilt · Tap for north"),
      2200,
    );
  }
  function view(a, t) {
    cancelFlight();
    dest[3] = a;
    dest[4] = clamp(t, 0, 65);
    flat = dest[4] === 0;
    let deg = ((Math.round((-a * 180) / Math.PI) % 360) + 360) % 360;
    hint(
      (deg ? "Heading " + deg + "°" : "North") +
        " · Tilt " +
        Math.round(dest[4]) +
        "°",
    );
    draw();
  }
  function north() {
    view(Math.round(state[3] / (2 * Math.PI)) * 2 * Math.PI, dest[4]);
  }
  dial.onpointerdown = (e) => {
    if (e.button !== 0) return;
    dial.setPointerCapture(e.pointerId);
    gesture = {
      x: e.clientX,
      y: e.clientY,
      a: state[3],
      t: state[4],
      id: e.pointerId,
    };
  };
  dial.onpointermove = (e) => {
    let g = gesture;
    if (!g || e.pointerId !== g.id) return;
    let x = e.clientX - g.x,
      y = e.clientY - g.y;
    if (!g.moved && Math.hypot(x, y) < 4) return;
    g.moved = true;
    view(g.a - (x * Math.PI) / 180, g.t + y * 0.45);
  };
  dial.onpointerup = (e) => {
    if (gesture?.id === e.pointerId) {
      if (!gesture.moved) north();
      gesture = null;
    }
  };
  dial.onpointercancel = () => (gesture = null);
  dial.onclick = (e) => {
    if (e.detail === 0) north();
  };
  dial.onkeydown = (e) => {
    let d = {
      ArrowLeft: [1, 0],
      ArrowRight: [-1, 0],
      ArrowUp: [0, -1],
      ArrowDown: [0, 1],
    }[e.key];
    if (d) {
      e.preventDefault();
      view(dest[3] + (d[0] * Math.PI) / 12, dest[4] + 5 * d[1]);
    }
  };
  dial.onpointerenter = () => {
    if (!gesture) hint("Drag to rotate or tilt · Tap for north");
  };
  for (let [id, t] of [
    ["flat", 0],
    ["solid", 32],
    ["low", 56],
  ])
    $(id).onclick = () => view(dest[3], t);

  appearance(pack, renderer, uniforms, draw);
  resize();
  $("status").remove();
  paint();
}
init().catch((e) => {
  console.error(e);
  $("status").setAttribute("role", "alert");
  $("status").textContent = e.message?.includes("decoded")
    ? e.message
    : "Unable to load the map. Try Chrome or Safari with hardware acceleration enabled.";
});
