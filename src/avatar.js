// Stable, locally drawn portraits. No uploaded photos or external avatar service.
export function avatar(id) {
  let seed = 2166136261;
  for (const c of id) seed = Math.imul(seed ^ c.codePointAt(0), 16777619);
  const pick = (values) => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return values[(seed >>> 8) % values.length];
  };
  const skin = pick(["#f7c69c", "#e9a477", "#bf7a55", "#935840", "#f1b593"]);
  const hair = pick([
    "#243048",
    "#51342d",
    "#723e29",
    "#35313e",
    "#91563c",
    "#503947",
  ]);
  const coat = pick([
    "#275675",
    "#8a4b5b",
    "#286d69",
    "#79588f",
    "#435795",
    "#a45235",
  ]);
  const bg = pick(["#c6e4db", "#fbdfb9", "#c9defb", "#e4d8fb", "#badfe6"]);
  const cut = pick([
    "M14 28Q11 7 32 8T50 28L44 19Q29 27 21 19Z",
    "M14 29Q9 14 21 12Q31 1 40 10Q55 14 49 29L43 23L42 17Q39 24 23 21L18 27Z",
    "M14 27Q13 7 32 9Q52 8 50 33L45 26L39 17Q32 25 16 26Z",
    "M14 30Q10 10 31 9T50 29L46 27Q44 16 37 20L21 20Q20 25 14 30",
  ]);
  const glasses = pick([true, false, false]);
  const long = pick([true, false]);
  return `<span class="avatar"><svg viewBox="0 0 64 64" aria-hidden="true"><rect width="64" height="64" fill="${bg}"/>
 ${long ? `<path d="M14 23Q20 2 42 13Q52 16 52 43L57 54H9Z" fill="${hair}"/>` : ""}
 <path fill="${coat}" d="M4 65Q5 49 26 47h12Q59 49 60 65Z"/>
 <path fill="#f8f6ec" d="M22 48l10 16 10-16-10-4Z"/>
 <path fill="${skin}" d="M26 40h12v10l-6 5-6-5Z"/>
 <g fill="${skin}"><circle cx="16" cy="31" r="4"/><circle cx="48" cy="31" r="4"/><path d="M16 26Q17 11 32 12T48 26Q48 46 32 47Q16 46 16 26"/></g>
 <path fill="${hair}" d="${cut}"/>
 <path d="M22 27l5-1m10 0 5 1" stroke="${hair}" stroke-width="1.6" stroke-linecap="round"/>
 <circle cx="25" cy="31" r="1.6" fill="#272433"/><circle cx="39" cy="31" r="1.6" fill="#272433"/>
 <path d="M28 39q4 3 8 0" stroke="#713b37" stroke-width="1.5" stroke-linecap="round" fill="none"/>
 ${glasses ? '<path d="M19 30a6 5 0 1 1 12 1a6 5 0 1 1-12-1m12 0h2a6 5 0 1 1 12 1a6 5 0 1 1-12-1" stroke="#323347" fill="none" stroke-width="1.4"/>' : ""}
 </svg></span>`;
}
