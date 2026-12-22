import { avatar } from "./avatar.js";
import { pack, people, stats, rank } from "./world.js";
import "./details.css";

export const esc = (value) =>
  String(value)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;");
const num = (n) => n.toLocaleString("en-US", { maximumFractionDigits: 2 });
const money = "B " + esc(pack.currency);
const per = esc(pack.currency);
const date = (y) => esc(pack.calendar) + " " + y;
const pair = (label, value, unit) =>
  `<div><small>${label}</small><strong>${num(value)}</strong> ${unit}</div>`;
const block = (title, content) =>
  `<section class="block"><h3>${title}</h3>${content}</section>`;
export function members(i, filter = () => true, limit = Infinity) {
  const list = people[i]
    .map((p, j) => ({ p, j }))
    .filter(({ p }) => filter(p))
    .slice(0, limit);
  return list.length
    ? `<div class="people">${list.map(({ p, j }) => `<button data-person="${j}">${avatar(p.id)}<span><small>${esc(p.role)}</small><strong>${esc(p.name)}</strong></span></button>`).join("")}</div>`
    : "";
}
export function enableChart(panel) {
  const chart = panel.querySelector(".history");
  if (!chart) return;
  const svg = chart.querySelector("svg");
  const points = svg.querySelectorAll("circle");
  const buttons = chart.querySelectorAll("button");
  function choose(i) {
    buttons.forEach((b, k) => b.setAttribute("aria-pressed", String(k === i)));
    points.forEach((p, k) => (p.dataset.active = String(k === i)));
    chart.querySelector("output").textContent = points[i].textContent;
  }
  buttons.forEach((b, k) => (b.onclick = () => choose(k)));
  svg.onpointermove = svg.onpointerdown = (e) => {
    const rect = svg.getBoundingClientRect();
    const x = ((e.clientX - rect.left) / rect.width) * 320;
    choose(
      Math.round(Math.min(1, Math.max(0, (x - 8) / 304)) * (points.length - 1)),
    );
  };
  choose(points.length - 1);
}
function chart(values, label, unit) {
  const lo = Math.min(...values),
    hi = Math.max(...values),
    range = hi - lo;
  const pts = values.map((v, j) => [
    8 + (304 * j) / (values.length - 1),
    range ? 80 - (68 * (v - lo)) / range : 46,
  ]);
  const path = "M" + pts.join(" L");
  return `<div class="history"><div class="split"><b>${label}</b><small>${unit}</small></div>
 <svg viewBox="0 0 320 92" aria-label="${label} trend"><defs><linearGradient id="wash" x2="0" y2="1"><stop stop-color="#168d85" stop-opacity=".23"/><stop offset="1" stop-color="#168d85" stop-opacity="0"/></linearGradient></defs>
 <path d="M8 12H312M8 46H312M8 80H312" stroke="#bccdd6" stroke-dasharray="3 4"/>
 <path d="${path} V92H8Z" fill="url(#wash)"/><path d="${path}" stroke="#168d85" fill="none" stroke-width="2.5"/>
 ${pts.map(([x, y], j) => `<circle cx="${x}" cy="${y}" r="3.3" fill="white" stroke="#168d85" stroke-width="2"><title>${date(pack.year - values.length + 1 + j)} · ${num(values[j])} ${unit}</title></circle>`).join("")}</svg>
 <div class="yearlist">${values.map((v, j) => `<button><small>${pack.year - values.length + 1 + j}</small>${num(v)}</button>`).join("")}</div><output aria-live="polite"></output></div>`;
}
function economy(i, r) {
  let html = "";
  if (stats[i]) {
    const { g, p, values } = stats[i];
    html =
      `<div class="pairs">${pair("GDP", g / 10, money)}${pair("GDP per capita", Math.round((g * 10000) / p), per)}</div>` +
      chart(
        values.map((v) => v / 10),
        "GDP",
        money,
      );
  }
  if (r.industries?.length)
    html += block(
      "Industry mix",
      `<div class="stack">${r.industries.map((x, k) => `<span style="width:${x.share}%;background:var(--c${k % 4})"></span>`).join("")}</div><div class="legend">${r.industries.map((x, k) => `<div><i style="background:var(--c${k % 4})"></i>${esc(x.name)} <b>${num(x.share)}%</b></div>`).join("")}</div>`,
    );
  if (r.finance)
    html += block(
      "Public finances",
      `<div class="pairs">${pair("Revenue", r.finance.revenue / 10, money)}${pair("Spending", r.finance.spending / 10, money)}</div>`,
    );
  return html;
}
function population(i, r) {
  const { p } = stats[i];
  const hist = r.populationHistory;
  return (
    `<div class="pairs">${pair("Population", Math.round(p * 10000), "")}${pair("Population rank", rank(i, "p"), "")}</div>` +
    (hist
      ? chart(
          hist.map((v) => v * 10),
          "Population",
          "Thousands",
        ) +
        `<p class="story">${num(Math.round(Math.abs(p - hist.at(-2)) * 10000))} ${p < hist.at(-2) ? "fewer" : "more"} residents than last year.</p>`
      : "") +
    (r.children.some((c) => c.population != null)
      ? block("Population by district", townList(r, "population"))
      : "")
  );
}
const measures = {
  gdp: "GDP",
  population: "Population",
  average: "GDP per capita",
};
function value(c, by) {
  return by === "average"
    ? c.gdp != null && c.population
      ? Math.round((c.gdp * 10000) / c.population)
      : null
    : c[by] == null
      ? null
      : by === "gdp"
        ? c.gdp / 10
        : Math.round(c.population * 10000);
}
function townList(r, by) {
  const rows = r.children
    .map((c, j) => ({ c, j, v: value(c, by) }))
    .sort((a, b) => (b.v ?? -1) - (a.v ?? -1));
  const unit = { gdp: money, population: "", average: per }[by];
  return rows
    .map(
      ({
        c,
        j,
        v,
      }) => `<button class="townRow" data-town="${j}"><span class="split"><b>${esc(c.name)}</b><span>${v != null ? num(v) + " " + unit : "Locate"} ›</span></span>
 ${c.specialty ? `<small>${esc(c.specialty)}</small>` : ""}
 ${v != null ? `<span class="bar"><i style="width:${(100 * v) / (rows[0].v || 1)}%"></i></span>` : ""}</button>`,
    )
    .join("");
}
function towns(r, sort) {
  const keys = Object.keys(measures).filter((k) =>
    r.children.some((c) => value(c, k) != null),
  );
  const by = keys.includes(sort) ? sort : keys[0];
  return (
    (keys.length
      ? `<div class="sort">${keys.map((k) => `<button data-sort="${k}" aria-pressed="${k === by}">${measures[k]}</button>`).join("")}</div>`
      : "") + townList(r, by)
  );
}
const sectionIcons = {
  overview:
    '<rect x="3" y="3" width="18" height="18" rx="4"/><path d="M3 10h18M10 10v11"/>',
  team: '<circle cx="9" cy="8" r="3.5"/><path d="M2 20v-1a6 5 0 0 1 6-5h2a6 5 0 0 1 6 5v1M16 5a3 3 0 0 1 0 6m2 3q4 1 4 6"/>',
  economy: '<path d="M3 19l6-8 4 3 8-10m-7 0h7v7"/>',
  population:
    '<rect x="3" y="13" width="4" height="8" rx="1.4"/><rect x="10" y="8" width="4" height="13" rx="1.4"/><rect x="17" y="3" width="4" height="18" rx="1.4"/>',
  towns: '<path d="M2 5l7-2 6 3 7-2v15l-7 2-6-3-7 2zM9 3v15m6-12v15"/>',
};
function sectionTab(key, text, selected) {
  return `<button data-view="${key}" aria-label="${text}" title="${text}" aria-pressed="${selected}"><svg width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${sectionIcons[key]}</svg><span>${text}</span></button>`;
}
export function detail(i, tab, sort, metrics) {
  const r = pack.regions[i],
    orgs = pack.organizations.filter((o) => o.regionId === r.id);
  const tabs = { overview: "Overview" };
  if (orgs.length) tabs.team = "People";
  if (stats[i] || r.industries?.length || r.finance) tabs.economy = "Economy";
  if (stats[i]) tabs.population = "Population";
  if (r.children.length) tabs.towns = "Districts";
  let body = "";
  if (tab === "team")
    body = orgs
      .map((o) =>
        block(
          esc(o.name),
          (o.mission ? `<p>${esc(o.mission)}</p>` : "") +
            (members(i, (p) => p.organizationId === o.id) ||
              '<p class="empty">No members listed.</p>'),
        ),
      )
      .join("");
  else if (tab === "economy") body = economy(i, r);
  else if (tab === "population") body = population(i, r);
  else if (tab === "towns") body = towns(r, sort);
  else
    body =
      `<p class="story">${esc(r.summary)}</p>` +
      (stats[i] ? metrics(i) : "") +
      (people[i].length
        ? block(
            `<button class="jump" data-view="team">All ${people[i].length} ›</button>Key people`,
            members(i, () => true, 2),
          )
        : "") +
      (r.children.length
        ? block(
            `<button class="jump" data-view="towns">Compare ›</button>Districts`,
            `<div class="towns">${r.children.map((c, j) => `<button data-town="${j}">${esc(c.name)}</button>`).join("")}</div>`,
          )
        : "");
  return `<header><div class="split"><h2>${esc(r.name)}</h2><button class="go" aria-label="Back to map">×</button></div>
 <div class="area">${esc(r.subtitle)} · ${esc(pack.badge)}${stats[i] ? " · " + date(pack.year) : ""}</div>
 ${
   Object.keys(tabs).length > 1
     ? `<nav aria-label="Region details">${Object.entries(tabs)
         .map(([k, text]) => sectionTab(k, text, tab === k))
         .join("")}</nav>`
     : ""
 }</header><article>${body}</article>`;
}
export function profile(i, person) {
  return `<header><button class="go back">‹ ${esc(pack.regions[i].name)}</button>
 <div class="personHead">${avatar(person.id)}<div><h2>${esc(person.name)}</h2><div>${esc(person.organization)} · ${esc(person.role)}</div></div></div></header>
 <article><p class="story">${esc(person.bio)}</p>
 ${person.specialty ? `<div class="area">Focus · ${esc(person.specialty)}</div>` : ""}
 ${
   person.history.length
     ? `<div class="split"><h3>Career history</h3>${person.stops.length > 1 ? '<button id="play"></button>' : ""}</div>
 <div class="steps">${person.history.map((e, k) => `<button class="step"><small>${date(e.year)} — ${k + 1 < person.history.length ? date(person.history[k + 1].year) : date(pack.year)}</small><b>${esc(pack.regions[person.stops[k]].name)} · ${esc(e.label)}</b>${e.organization ? `<span>${esc(e.organization)}</span>` : ""}</button>`).join("")}</div>`
     : '<p class="empty">No career entries yet.</p>'
 }</article>`;
}
