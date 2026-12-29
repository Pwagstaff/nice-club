// The three looks people can choose from: drawings, icons, and how each look
// lays out its cards. Colors and type are in styles.css (d-shoe, d-trail, d-rec).
// The buttons and wording inside the cards come from app.js, so every look can
// do the same things.

const line = (d, extra = "") => `<svg class="ln" viewBox="0 0 24 24" aria-hidden="true">${extra}<path d="${d}"/></svg>`;
export const ICO = {
  bulb: `<svg class="ln" viewBox="0 0 24 24" aria-hidden="true"><path class="f" d="M12 2.8a6.4 6.4 0 0 0-3.9 11.5c.7.5 1 1.2 1 2v.4h5.8v-.4c0-.8.3-1.5 1-2A6.4 6.4 0 0 0 12 2.8Z"/><path d="M9.3 19.2h5.4M10.4 21.6h3.2"/></svg>`,
  cal: `<svg class="ln" viewBox="0 0 24 24" aria-hidden="true"><rect class="f" x="3.6" y="5.2" width="16.8" height="15.4" rx="3"/><path d="M3.6 10.2h16.8M8.4 3v4M15.6 3v4M8 14h2M14 14h2M8 17.2h2"/></svg>`,
  cam: `<svg class="ln" viewBox="0 0 24 24" aria-hidden="true"><path class="f" d="M4.2 8h3.1l1.5-2.6h6.4L16.7 8h3.1A1.7 1.7 0 0 1 21.5 9.7v8.6a1.7 1.7 0 0 1-1.7 1.7H4.2a1.7 1.7 0 0 1-1.7-1.7V9.7A1.7 1.7 0 0 1 4.2 8Z"/><circle class="g" cx="12" cy="13.6" r="3.6"/></svg>`,
  wall: `<svg class="ln" viewBox="0 0 24 24" aria-hidden="true"><path class="f" d="M6 4h12a3 3 0 0 1 3 3v7.5a3 3 0 0 1-3 3h-6.5L7 21.5v-4H6a3 3 0 0 1-3-3V7a3 3 0 0 1 3-3Z"/><path d="M7.5 9h9M7.5 12.7h5.5"/></svg>`,
  all: line("M3.5 12h17M12 3.5c5 5 5 12 0 17M12 3.5c-5 5-5 12 0 17", `<circle cx="12" cy="12" r="8.5"/>`), pals: line("M3 19.5c0-7 11-7 11 0M15.5 14c3.5-.5 5.5 2 5.5 5.5", `<circle cx="8.5" cy="9" r="3.2"/><circle cx="16" cy="9" r="2.6"/>`), send: line("M12 19V5M6 11l6-6 6 6"),
  check: line("M5 12.5l4.6 4.6L19.2 7.3"), plus: line("M12 5v14M5 12h14"), x: line("M6 6l12 12M18 6L6 18"),
  pin: line("M12 21s6.5-5.8 6.5-11a6.5 6.5 0 0 0-13 0c0 5.2 6.5 11 6.5 11Z", `<circle cx="12" cy="10" r="2"/>`),
  lock: line("M6 11h12v9H6zM8.5 11V8a3.5 3.5 0 0 1 7 0v3"), loop: line("M4 11a7 7 0 0 1 12-4.5L19 9M19 4.5V9h-4.5M20 13a7 7 0 0 1-12 4.5L5 15M5 19.5V15h4.5"),
  flag: line("M6 21V4M6 4.5h11l-2.5 4 2.5 4H6"), go: line("M9 5.5l6.5 6.5L9 18.5"), back: line("M15 5.5L8.5 12l6.5 6.5"),
  bell: line("M6 17v-6a6 6 0 0 1 12 0v6l1.5 1.5h-15zM10.5 21h3"),
  palette: `<svg class="ln" viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3.2a8.8 8.8 0 1 0 0 17.6c1.7 0 2.2-1.2 1.6-2.4-.7-1.5.2-2.9 1.9-2.9h2.3c1.9 0 3-1.3 3-3.3 0-5-3.9-9-8.8-9Z"/><path d="M7.6 12.5v.1M9.3 8.3v.1M14 7.3v.1M17.2 10.5v.1" stroke-width="2.8"/></svg>`
};

// ── Drawings for ideas and events. Each look recolors them with --s1 … --s7.
const F = (n) => `fill="var(--s${n})"`;
const floaty = (x, y, r, c) => `<ellipse cx="${x}" cy="${y + r * .25}" rx="${r * 1.5}" ry="${r * .8}" fill="var(--s4)" opacity=".25"/><ellipse cx="${x}" cy="${y}" rx="${r * 1.25}" ry="${r * .62}" ${F(c)}/><ellipse cx="${x}" cy="${y - r * .1}" rx="${r * .6}" ry="${r * .26}" ${F(4)}/><path d="M${x - r * .45} ${y - r * .1}q0 ${-r * .75} ${r * .45} ${-r * .75}t${r * .45} ${r * .75}z" ${F(3)}/><circle cx="${x}" cy="${y - r * 1.05}" r="${r * .33}" ${F(6)}/>`;
const fir = (x, y, h, n) => `<path d="M${x} ${y - h}l${h * .3} ${h * .45}h${-h * .1}l${h * .2} ${h * .4}H${x - h * .4}l${h * .2} ${-h * .4}h${-h * .1}z" ${F(n)}/><path d="M${x - h * .04} ${y - h * .2}h${h * .08}V${y}h${-h * .08}z" ${F(4)}/>`;
const pumpkin = (x, y, r, f) => `<ellipse cx="${x}" cy="${y + r * .8}" rx="${r * 1.15}" ry="${r * .15}" ${F(4)} opacity=".35"/><ellipse cx="${x - r * .55}" cy="${y}" rx="${r * .55}" ry="${r * .8}" ${F(5)}/><ellipse cx="${x + r * .55}" cy="${y}" rx="${r * .55}" ry="${r * .8}" ${F(5)}/><ellipse cx="${x}" cy="${y}" rx="${r * .6}" ry="${r * .86}" ${F(5)} stroke="var(--s4)" stroke-opacity=".25" stroke-width="1.5"/><path d="M${x - 2} ${y - r * .8}q0-${r * .3} ${r * .25}-${r * .4}" stroke="var(--s3)" stroke-width="${r * .16}" fill="none" stroke-linecap="round"/>${f ? `<path d="M${x - r * .5} ${y - r * .1}l${r * .18}-${r * .3} ${r * .18} ${r * .3}zM${x + r * .14} ${y - r * .1}l${r * .18}-${r * .3} ${r * .18} ${r * .3}zM${x - r * .55} ${y + r * .15}q${r * .55} ${r * .65} ${r * 1.1} 0q-${r * .55} ${r * .2}-${r * 1.1} 0z" ${F(6)}/>` : ""}`;
const GOLD = "#e9b13f";
const burst = (x, y, r, c) => `<path d="${Array.from({ length: 12 }, (_, i) => { const a = i * Math.PI / 6, at = (k) => `${(x + Math.cos(a) * r * k).toFixed(1)} ${(y + Math.sin(a) * r * k).toFixed(1)}`; return `M${at(.35)}L${at(i % 2 ? .75 : 1)}`; }).join("")}" stroke="var(--s${c})" stroke-width="2.6" stroke-linecap="round"/>`;
// Drawn standing up with its foot at 0,0, then tipped. The champagne stays level, and gold in every look.
const flute = (place) => `<g transform="${place} rotate(16)"><path d="M-13-94h26q1 38-5 49-3 6-8 6t-8-6q-6-11-5-49z" ${F(6)} opacity=".28"/><path d="M-12.6-71L12.4-78.5q0 24-5 33-3 5-7.4 5t-7.4-5q-4.6-8-5.2-25.5z" ${F(6)}/><path d="M-12.6-71L12.4-78.5q0 24-5 33-3 5-7.4 5t-7.4-5q-4.6-8-5.2-25.5z" fill="${GOLD}" opacity=".72"/><path d="M0-40V-2M-13 0h26" stroke="var(--s6)" stroke-width="3.5" stroke-linecap="round"/><path d="M-13-94h26q1 38-5 49-3 6-8 6t-8-6q-6-11-5-49z" fill="none" stroke="var(--s6)" stroke-width="2.4" stroke-linejoin="round"/><g ${F(6)}><circle cx="-3" cy="-50" r="1.7"/><circle cx="3" cy="-58" r="1.9"/><circle cx="-4" cy="-65" r="1.6"/><circle cx="5" cy="-69" r="1.5"/></g></g>`;
const cane = (x, y, flip) => `<g transform="translate(${x} ${y}) scale(${flip} 1)" fill="none" stroke-width="6"><path d="M0 0v-26a7 7 0 0 1 14 0v3" stroke="var(--s5)" stroke-linecap="round"/><path d="M0 0v-26a7 7 0 0 1 14 0v3" stroke="var(--s6)" stroke-dasharray="4.5 5"/></g>`;
const lantern = (x, y, r) => `<path d="M${x} 0v${y - r}M${x} ${y + r * .8}v${r * .9}" stroke="${GOLD}" stroke-width="2"/><ellipse cx="${x}" cy="${y}" rx="${r * 1.2}" ry="${r * .9}" ${F(5)}/><ellipse cx="${x}" cy="${y}" rx="${r * .5}" ry="${r * .9}" fill="none" stroke="${GOLD}" stroke-width="1.5"/><path d="M${x - r * .55} ${y - r}h${r * 1.1}v${r * .25}h${-r * 1.1}zM${x - r * .55} ${y + r * .75}h${r * 1.1}v${r * .25}h${-r * 1.1}z" fill="${GOLD}"/>`;
const ring = (x, y, r, n, size) => Array.from({ length: n }, (_, i) => `<circle cx="${(x + Math.cos(i * 2 * Math.PI / n) * r).toFixed(1)}" cy="${(y + Math.sin(i * 2 * Math.PI / n) * r).toFixed(1)}" r="${size}"/>`).join("");
const tile = (place, face) => `<g transform="${place}"><rect x="-19" y="-24" width="42" height="56" rx="6" ${F(4)} opacity=".35"/><rect x="-21" y="-23" width="42" height="56" rx="6" ${F(7)}/><rect x="-21" y="-28" width="42" height="54" rx="6" ${F(6)}/>${face}</g>`;
const bamboo = (x, y, c) => `<path d="M${x} ${y - 8}v16" stroke="var(--s${c})" stroke-width="5.5" stroke-linecap="round"/><path d="M${x - 3.5} ${y}h7" stroke="var(--s6)" stroke-width="1.6"/>`;
const mug = (x, y, c, steam = 6) => `<path d="M${x + 8} ${y + 4}h3a5 5 0 0 1 0 10h-4" stroke="var(--s${c})" stroke-width="3" fill="none"/><path d="M${x - 10} ${y}h20v11q0 8-7 8h-6q-7 0-7-8z" ${F(c)}/><path d="M${x - 4} ${y - 5}q-4-5 0-9t0-9M${x + 4} ${y - 5}q-4-5 0-9t0-9" stroke="var(--s${steam})" stroke-width="2.2" fill="none" stroke-linecap="round" opacity=".8"/>`;
const balloon = (x, y, c, tail) => `<path d="M${x} ${y + 17}q-5 ${tail / 2} 0 ${tail}" stroke="var(--s6)" stroke-width="1.6" fill="none"/><path d="M${x - 4} ${y + 21}l4-6 4 6z" ${F(c)}/><ellipse cx="${x}" cy="${y}" rx="14" ry="17" ${F(c)}/><path d="M${x - 8} ${y - 3}q1-7 6-9" stroke="var(--s6)" stroke-width="2.2" fill="none" stroke-linecap="round" opacity=".7"/>`;
// Books standing side by side: [width, height, color] each, on a shelf at y.
const books = (x, y, list) => list.map(([w, h, c]) => { const at = x; x += w + 1.5; return `<path d="M${at} ${y - h}h${w}v${h}h${-w}z" ${F(c)}/><path d="M${at} ${y - h + 6}h${w}M${at} ${y - 6}h${w}" stroke="var(--s6)" stroke-width="1.6" opacity=".7"/>`; }).join("");
// A seven-fingered leaf with toothed edges, growing up from x, y. Always green.
const LEAF = "#6ba04e";
const finger = (len) => { const at = (i) => len * i / 8, w = (i) => len * .15 * Math.sin(Math.PI * (i / 8) ** .8), side = (d) => Array.from({ length: 7 }, (_, i) => `${(d * w(i + 1)).toFixed(1)} ${(-at(i + 1.5)).toFixed(1)}L${(d * w(i + 1) * .7).toFixed(1)} ${(-at(i + 1.4)).toFixed(1)}`);
  return `M0 0L${side(1).join("L")}L0 ${-len}M0 0L${side(-1).join("L")}L0 ${-len}`; };
const leaf = (x, y, r) => `<g transform="translate(${x} ${y})">${[[0, 1], [32, .9], [-32, .9], [66, .68], [-66, .68], [104, .4], [-104, .4]].map(([turn, k]) => `<g transform="rotate(${turn})"><path d="${finger(r * k)}" fill="${LEAF}"/><path d="M0 0V${(-r * k * .8).toFixed(1)}" stroke="var(--s6)" stroke-width="1.2" opacity=".45"/></g>`).join("")}<path d="M0 0q1 ${r * .2} -3 ${r * .36}" stroke="${LEAF}" stroke-width="3.5" fill="none" stroke-linecap="round"/></g>`;
const smoke = (d, w = 5) => `<path d="${d}" stroke="var(--s6)" stroke-width="${w}" fill="none" stroke-linecap="round" opacity=".55"/>`;
// A glass water pipe standing on x, y.
const GLASS = "M-9-92V-40L-27-7q-3 7 5 7h44q8 0 5-7L9-40v-52z";
const bong = (x, y, k = 1) => `<g transform="translate(${x} ${y}) scale(${k})"><path d="${GLASS}" ${F(1)} opacity=".35"/><path d="M-19-22h38l8 15q3 7-5 7h-44q-8 0-5-7z" ${F(7)}/><path d="M6-13L33-49" stroke="var(--s6)" stroke-width="5" stroke-linecap="round"/><g fill="${LEAF}"><circle cx="31" cy="-59" r="5"/><circle cx="38" cy="-58" r="4.5"/><circle cx="35" cy="-62" r="4"/></g><path d="M25-58h18q0 11-9 11t-9-11z" ${F(5)}/><path d="${GLASS}" fill="none" stroke="var(--s6)" stroke-width="3" stroke-linejoin="round"/><path d="M-13-92h26" stroke="var(--s6)" stroke-width="6" stroke-linecap="round"/><path d="M-9-66h18M-9-60h18" stroke="var(--s5)" stroke-width="3.5"/><path d="M-4-84v13M-16-15l-4 8" stroke="var(--s6)" stroke-width="2.4" stroke-linecap="round" opacity=".8"/><g ${F(6)}><circle cx="-3" cy="-9" r="2"/><circle cx="5" cy="-6" r="1.6"/><circle cx="1" cy="-16" r="1.8"/></g></g>`;
export const SC = {
  newyear: `<path d="M0 0h200v140H0z" ${F(4)}/>${burst(38, 34, 24, 5)}${burst(162, 32, 26, 7)}<g ${F(2)}><circle cx="14" cy="72" r="2.2"/><circle cx="66" cy="16" r="2.2"/><circle cx="134" cy="12" r="2"/><circle cx="186" cy="74" r="2.2"/><circle cx="26" cy="100" r="2"/><circle cx="176" cy="104" r="2"/><circle cx="100" cy="82" r="2"/></g><path d="M0 122h200v18H0z" ${F(3)}/>${flute("translate(62 128)")}${flute("translate(138 128) scale(-1 1)")}<path d="M100 33V18M89 33l-8-11M111 33l8-11" stroke="var(--s6)" stroke-width="3" stroke-linecap="round"/>`,
  gingerbread: `<path d="M0 0h200v140H0z" ${F(7)}/>${fir(22, 112, 58, 3)}${fir(180, 112, 64, 3)}<g ${F(6)}><circle cx="16" cy="22" r="2.6"/><circle cx="44" cy="44" r="2.2"/><circle cx="58" cy="14" r="2.6"/><circle cx="150" cy="20" r="2.6"/><circle cx="184" cy="30" r="2.2"/><circle cx="162" cy="50" r="2.2"/><circle cx="30" cy="66" r="2"/></g><path d="M0 110q50-12 100-5t100-3v38H0z" ${F(6)}/>
    <path d="M124 20h14v34h-14zM58 66l42-42 42 42v54H58z" ${F(5)}/><path d="M124 20h14v34h-14zM58 66l42-42 42 42v54H58z" ${F(4)} opacity=".22"/><path d="M121 22q0-6 6-6h8q6 0 6 6t-5 4-5 2-5-2-5-4z" ${F(6)}/>
    <path d="M44 74l56-56 56 56" fill="none" stroke="var(--s6)" stroke-width="12" stroke-linecap="round" stroke-linejoin="round"/><g ${F(6)}><circle cx="62" cy="68" r="5"/><circle cx="74" cy="56" r="5.5"/><circle cx="86" cy="44" r="5"/><circle cx="114" cy="44" r="5"/><circle cx="126" cy="56" r="5.5"/><circle cx="138" cy="68" r="5"/></g>
    <g ${F(5)}><circle cx="100" cy="17" r="4.5"/><circle cx="72" cy="46" r="3.8"/><circle cx="128" cy="46" r="3.8"/></g><g ${F(3)}><circle cx="86" cy="32" r="3.8"/><circle cx="114" cy="32" r="3.8"/><circle cx="58" cy="60" r="3.8"/><circle cx="142" cy="60" r="3.8"/></g><g ${F(2)}><circle cx="45" cy="73" r="3.8"/><circle cx="155" cy="73" r="3.8"/></g>
    <circle cx="100" cy="56" r="8" ${F(1)} stroke="var(--s6)" stroke-width="2.6"/><path d="M100 48v16M92 56h16" stroke="var(--s6)" stroke-width="2"/><path d="M88 120V94q0-12 12-12t12 12v26z" ${F(4)} stroke="var(--s6)" stroke-width="3"/><circle cx="107" cy="103" r="2" ${F(6)}/>
    <g ${F(1)} stroke="var(--s6)" stroke-width="2.6"><path d="M65 82h15v15H65zM120 82h15v15h-15z"/></g><path d="M72.5 82v15M65 89.500h15M127.5 82v15M120 89.500h15" stroke="var(--s6)" stroke-width="2"/><path d="M58 116q5-6 10 0t10 0 10 0M112 116q5-6 10 0t10 0 10 0" stroke="var(--s6)" stroke-width="3" fill="none"/>
    <path d="M40 120q60-7 120 0v20H40z" ${F(6)}/>${cane(46, 124, -1)}${cane(154, 124, 1)}<g ${F(5)}><circle cx="82" cy="129" r="3.5"/><circle cx="118" cy="129" r="3.5"/></g><g ${F(3)}><circle cx="72" cy="133" r="3.5"/><circle cx="128" cy="133" r="3.5"/></g>`,
  lunar: `<path d="M0 0h200v140H0z" ${F(4)}/><path d="M0 120h200v20H0z" ${F(3)}/>${lantern(22, 34, 13)}${lantern(178, 30, 13)}${lantern(140, 18, 9)}
    <g ${F(6)}><path d="M66 92h13v28H66zM89 92h13v28H89zM134 86h13v34h-13zM153 86h13v34h-13z"/></g><g fill="${GOLD}"><path d="M65 100h15v5H65zM88 100h15v5H88zM133 100h15v5h-15zM152 100h15v5h-15z"/></g><path d="M61 118h19v7H61zM88 118h19v7H88zM133 118h19v7h-19zM153 118h19v7h-19z" ${F(5)}/>
    <path d="M84 46q28-20 60-10 32 10 28 62-6 6-12 0-6 6-12 0-6 6-12 0-6 6-12 0-6 6-12 0H84z" ${F(5)}/><path d="M118 36q8 26 2 60M144 38q10 28 6 58" stroke="${GOLD}" stroke-width="4" fill="none" stroke-dasharray="1 7" stroke-linecap="round"/><path d="M170 56q14-4 14-18 8 18-10 30z" ${F(6)}/><path d="M112 98q6 6 12 0 6 6 12 0 6 6 12 0 6 6 12 0 6 6 12 0" stroke="${GOLD}" stroke-width="3.5" fill="none"/>
    <g ${F(6)}>${ring(84, 64, 33, 16, 8)}<circle cx="84" cy="64" r="33"/></g><g ${F(5)}><circle cx="52" cy="38" r="9"/><circle cx="116" cy="38" r="9"/><circle cx="84" cy="62" r="31"/></g><g fill="${GOLD}"><circle cx="52" cy="38" r="4"/><circle cx="116" cy="38" r="4"/><path d="M76 34q2-18 8-20 6 2 8 20z"/><circle cx="84" cy="43" r="6.5"/></g><circle cx="84" cy="43" r="3.5" ${F(6)}/>
    <path d="M56 50q12-10 24 0M88 50q12-10 24 0" stroke="${GOLD}" stroke-width="5" fill="none" stroke-linecap="round"/><g ${F(6)}><circle cx="69" cy="59" r="9"/><circle cx="99" cy="59" r="9"/></g><g ${F(4)}><circle cx="71" cy="60" r="4.8"/><circle cx="97" cy="60" r="4.8"/></g><path d="M76 69q8-8 16 0 0 6-8 6t-8-6z" fill="${GOLD}"/>
    <path d="M55 77q29 9 58 0-1 24-29 24T55 77z" ${F(4)}/><path d="M73 92q11-8 22 0-4 8-11 8t-11-8z" ${F(7)}/><path d="M55 77q29 9 58 0" stroke="var(--s6)" stroke-width="5.5" fill="none" stroke-linecap="round"/><path d="M57 83q2 20 27 20t27-20" stroke="var(--s6)" stroke-width="5.5" fill="none" stroke-linecap="round"/><path d="M66 103q18 8 36 0l-5 9-6-3-7 6-7-6-6 3z" ${F(6)}/>`,
  birthday: `<path d="M0 0h200v140H0z" ${F(7)}/><path d="M0 114h200v26H0z" ${F(3)}/><path d="M0 8q50 18 100 6t100 0" stroke="var(--s6)" stroke-width="2" fill="none"/>${[[14, 12, 5], [40, 17, 6], [66, 18, 2], [92, 15, 5], [118, 11, 6], [144, 9, 2], [170, 8, 5]].map(([x, y, c]) => `<path d="M${x - 7} ${y - 1}h14l-7 14z" ${F(c)}/>`).join("")}
    ${balloon(26, 56, 5, 48)}${balloon(46, 74, 6, 34)}${balloon(174, 54, 2, 52)}${balloon(156, 76, 5, 32)}<ellipse cx="100" cy="122" rx="48" ry="6" ${F(4)} opacity=".45"/><path d="M58 114h84v6q0 3-4 3H62q-4 0-4-3z" ${F(6)}/><path d="M64 88h72v27H64z" ${F(5)}/><path d="M76 66h48v23H76z" ${F(1)}/>
    <path d="M62 88q0-4 4-4h68q4 0 4 4v6q-4 7-9.5 0-5 8-10 0-4.5 6-9.5 0-5 9-10 0-4.5 6-9.5 0-5 8-10 0-4.5 6-9.5 0-4 7-8 0zM74 66q0-4 4-4h44q4 0 4 4v5q-4 7-8.7 0-4 6-8.7 0-4 8-8.7 0-4 6-8.7 0-4 7-8.6 0-4 5-8.6 0z" ${F(6)}/><g fill="${GOLD}"><circle cx="74" cy="106" r="2.6"/><circle cx="87" cy="106" r="2.6"/><circle cx="100" cy="106" r="2.6"/><circle cx="113" cy="106" r="2.6"/><circle cx="126" cy="106" r="2.6"/></g>
    <path d="M84 62V46M100 62V44M116 62V46" stroke="var(--s4)" stroke-width="4.5"/><path d="M84 60V46M100 60V44M116 60V46" stroke="var(--s6)" stroke-width="4.5" stroke-dasharray="3 3"/><g fill="${GOLD}"><path d="M84 32q7 8 0 12-7-4 0-12zM100 30q7 8 0 12-7-4 0-12zM116 32q7 8 0 12-7-4 0-12z"/></g>`,
  mahjong: `<path d="M0 0h200v140H0z" ${F(3)}/><path d="M0 0h200v22H0z" ${F(4)}/>${[17, 45, 73, 101, 129, 157].map((x) => `<rect x="${x}" y="19" width="26" height="20" rx="4" ${F(6)}/><rect x="${x}" y="15" width="26" height="17" rx="4" ${F(7)}/>`).join("")}
    ${tile("translate(48 82) rotate(-7)", `<g ${F(7)}><circle cx="-9" cy="-15" r="5.5"/><circle cx="9" cy="-15" r="5.5"/><circle cx="-9" cy="13" r="5.5"/><circle cx="9" cy="13" r="5.5"/></g><circle cx="0" cy="-1" r="5.5" ${F(5)}/><g ${F(6)}><circle cx="-9" cy="-15" r="2"/><circle cx="9" cy="-15" r="2"/><circle cx="-9" cy="13" r="2"/><circle cx="9" cy="13" r="2"/><circle cx="0" cy="-1" r="2"/></g>`)}
    ${tile("translate(100 78)", `<path d="M-11-13h22V4h-22zM0-21v39" stroke="var(--s5)" stroke-width="4.5" fill="none" stroke-linecap="round" stroke-linejoin="round"/>`)}${tile("translate(152 82) rotate(7)", `${bamboo(0, -14, 5)}${bamboo(-10, 10, 3)}${bamboo(0, 10, 3)}${bamboo(10, 10, 3)}`)}
    <g transform="translate(76 126) rotate(-12)"><rect x="-7" y="-7" width="14" height="14" rx="3" ${F(5)}/><g ${F(6)}><circle cx="-3" cy="-3" r="1.5"/><circle cx="3" cy="3" r="1.5"/></g></g><g transform="translate(122 127) rotate(16)"><rect x="-7" y="-7" width="14" height="14" rx="3" ${F(5)}/><circle r="2.2" ${F(6)}/></g>`,
  coffee: `<path d="M0 0h200v140H0z" ${F(2)}/><path d="M36 22h128v66H36z" ${F(6)}/><path d="M41 27h118v56H41z" ${F(1)}/><path d="M41 83V68q18-10 38-3t40-3 40 6v15z" ${F(7)} opacity=".6"/>
    ${Array.from({ length: 10 }, (_, i) => `<path d="M${i * 20} 0h20v14a10 9 0 0 1-20 0z" ${F(i % 2 ? 6 : 5)}/>`).join("")}<path d="M100 20v12" stroke="var(--s4)" stroke-width="2"/><path d="M87 44q0-13 13-13t13 13z" ${F(4)}/><circle cx="100" cy="45" r="4" fill="${GOLD}"/><path d="M0 116h200v24H0z" ${F(3)}/>
    <path d="M26 92h7v42h-7zM167 92h7v42h-7z" ${F(4)}/><path d="M34 126V94q0-18 17-18t17 18v10h12q4 0 4 4t-4 4H60v14z" ${F(5)}/><circle cx="52" cy="62" r="12" fill="#b97a52"/><path d="M39 64q-2-17 13-17 13 0 13 11-12 2-17-3-2 8-9 9z" ${F(4)}/><path d="M166 126V94q0-18-17-18t-17 18v10h-12q-4 0-4 4t4 4h20v14z" ${F(7)}/><circle cx="148" cy="62" r="12" ${F(6)}/><path d="M160 76q6-28-12-29-15 1-13 13 10 0 14-6 2 14 11 22z" fill="${GOLD}"/>
    <path d="M97 112h6v24h-6zM84 134h32v4H84z" ${F(4)}/><path d="M68 108h64q3 0 3 3t-3 3H68q-3 0-3-3t3-3z" ${F(4)}/><g transform="matrix(-1 0 0 1 200 0)">${mug(113, 89, 5, 4)}</g>${mug(113, 89, 5, 4)}`,
  books: `<path d="M0 0h200v140H0z" ${F(4)}/><path d="M0 60h200v7H0z" ${F(2)}/>${books(6, 60, [[9, 40, 5], [12, 46, 7], [8, 36, 1], [10, 43, 3], [13, 38, 5], [8, 46, 2], [11, 41, 7]])}${books(118, 60, [[12, 44, 5], [9, 38, 2], [10, 46, 7], [13, 40, 3], [8, 44, 1], [10, 37, 5], [9, 43, 7]])}
    <path d="M92 60h16l-2-13H94z" ${F(5)}/><path d="M100 48q-14-4-13-18 12 2 13 18 1-20 13-22 2 18-13 22z" ${F(2)}/><path d="M100 48V26" stroke="var(--s2)" stroke-width="3"/><path d="M0 108h200v32H0z" ${F(5)}/><path d="M0 108h200v32H0z" ${F(4)} opacity=".3"/>
    <path d="M42 84q32-8 58 4 26-12 58-4v40q-32-8-58 4-26-12-58-4z" ${F(3)}/><path d="M47 79q30-9 53 5 23-14 53-5v39q-30-8-53 5-23-13-53-5z" ${F(6)}/><path d="M100 84v39" stroke="var(--s4)" stroke-width="2" opacity=".5"/><path d="M56 88q18-4 35 4M56 97q18-4 35 4M56 106q18-4 26 1M109 92q17-8 35-4M109 101q17-8 35-4M109 110q17-8 35-4" stroke="var(--s7)" stroke-width="2.5" fill="none" stroke-linecap="round"/><path d="M128 76h9v26l-4.5-5-4.5 5z" ${F(5)}/>${mug(176, 100, 1)}`,
  dogs: `<path d="M0 0h200v140H0z" ${F(7)}/><g ${F(6)} opacity=".85"><path d="M22 34q0-9 10-8 4-10 14-5 12-2 12 13zM140 24q0-7 8-7 4-8 12-4 10-1 10 11z"/></g><path d="M0 82q50-22 104-8t96-8v74H0z" ${F(3)}/><path d="M0 108q60-14 110-4t90-6v42H0z" ${F(2)}/>
    <g fill="#d8a96a"><path d="M42 104q-20-2-20-20 0-7 5-7 4 0 4 6 1 9 14 10z"/><path d="M42 126q-6-46 24-48 30 2 26 48z"/>${ring(67, 100, 24, 12, 6)}</g><g fill="#edcf9f">${ring(67, 101, 9, 8, 5)}<circle cx="67" cy="101" r="10"/><ellipse cx="54" cy="127" rx="9" ry="5"/><ellipse cx="80" cy="127" rx="9" ry="5"/></g><g fill="#d8a96a">${ring(67, 60, 20, 12, 6)}<circle cx="67" cy="60" r="21"/></g><path d="M48 46q-13 2-12 22 2 9 9 6 6-6 8-22zM86 46q13 2 12 22-2 9-9 6-6-6-8-22z" fill="#b98346"/><ellipse cx="67" cy="68" rx="11" ry="9" fill="#f3dfbb"/>
    <g fill="#2a2624"><circle cx="58" cy="57" r="3"/><circle cx="76" cy="57" r="3"/><ellipse cx="67" cy="64" rx="4.5" ry="3.2"/></g><path d="M61 70q6 5 12 0" stroke="#2a2624" stroke-width="2" fill="none" stroke-linecap="round"/><path d="M64 72.500h6v5q-3 4-6 0z" ${F(5)}/><path d="M51 83q16 7 32 0" stroke="var(--s5)" stroke-width="5" fill="none" stroke-linecap="round"/>
    <g fill="#51545a"><path d="M158 106q18 0 20-18l5-2-2 8 3 1q-4 18-24 20z"/><path d="M114 126q-4-42 22-44 28 2 26 44z"/><path d="M120 62L108 30q18 0 24 20zM152 62l12-32q-18 0-24 20z"/><path d="M136 40l5 6 7-3 1 7 8 1-2 7 6 5-5 5 3 7-8 2-1 7-7-2-7 5-7-5-7 2-1-7-8-2 3-7-5-5 6-5-2-7 8-1 1-7 7 3z"/></g><path d="M121 52l-7-17q9 3 12 13zM151 52l7-17q-9 3-12 13z" fill="#c99a94"/>
    <g fill="#8d9096"><path d="M124 68l5-4 7 2 7-2 5 4-2 5 2 5-5 1-2 5-5-2-5 2-2-5-5-1 2-5zM128 96l4 3 4-4 4 4 4-3 2 9-4 10h-12l-4-10zM121 53l10-3-2 5zM151 53l-10-3 2 5z"/><ellipse cx="124" cy="127" rx="9" ry="5"/><ellipse cx="150" cy="127" rx="9" ry="5"/></g><g fill="#1d1c1e"><circle cx="128" cy="60" r="3.2"/><circle cx="144" cy="60" r="3.2"/><ellipse cx="136" cy="68" rx="4.5" ry="3.2"/></g><g ${F(6)}><circle cx="129" cy="59" r="1"/><circle cx="145" cy="59" r="1"/></g><path d="M130 74q6 4 12 0" stroke="#1d1c1e" stroke-width="2" fill="none" stroke-linecap="round"/><path d="M121 86q15 7 30 0" stroke="${GOLD}" stroke-width="5" fill="none" stroke-linecap="round"/><circle cx="102" cy="126" r="8" fill="#d6e04f"/><path d="M96 121q6 5 1 11M108 121q-6 5-1 11" stroke="var(--s6)" stroke-width="1.8" fill="none"/>`,
  smoke: `<path d="M0 0h200v140H0z" ${F(4)}/><circle cx="140" cy="58" r="50" ${F(6)} opacity=".12"/>${leaf(143, 74, 56)}<path d="M0 118h200v22H0z" ${F(3)}/>${smoke("M62 26q-12-8-2-15t-4-16")}${smoke("M70 24q12-7 4-14t6-14", 4)}${bong(66, 126)}
    <path d="M130 104h34v18q0 5-5 5h-24q-5 0-5-5z" ${F(1)} opacity=".45"/><g fill="${LEAF}"><circle cx="138" cy="120" r="6"/><circle cx="149" cy="121" r="6"/><circle cx="157" cy="119" r="5"/><circle cx="144" cy="112" r="5.5"/><circle cx="154" cy="111" r="5"/></g><path d="M130 104h34v18q0 5-5 5h-24q-5 0-5-5z" fill="none" stroke="var(--s6)" stroke-width="2.6"/><path d="M129 97h36v8h-36z" ${F(5)}/>`,
  smokemovie: `<path d="M0 0h200v140H0z" ${F(4)}/><rect x="32" y="12" width="136" height="74" rx="5" ${F(6)}/><path d="M37 17h126v64H37z" ${F(7)}/><g ${F(6)}><circle cx="52" cy="28" r="1.6"/><circle cx="82" cy="24" r="1.3"/><circle cx="92" cy="50" r="1.6"/><circle cx="150" cy="26" r="1.6"/><circle cx="154" cy="58" r="1.3"/></g><g transform="translate(11 -3)"><circle cx="118" cy="44" r="15" ${F(5)}/><path d="M107 38q10 4 21 0M104 47q14 5 28 0" stroke="${GOLD}" stroke-width="3" fill="none"/><path d="M104 50q-14 8-7 9 9 2 25-7t20-13-11-1" stroke="var(--s6)" stroke-width="3" fill="none" stroke-linecap="round"/></g><path d="M37 81V70q18-8 40-3t44-1 42 2v13z" ${F(3)}/>
    <path d="M0 112h200v28H0z" ${F(3)}/><path d="M0 112h200v5H0z" ${F(2)}/>${smoke("M102 105q-8-10 0-18t-3-18", 4.5)}${smoke("M56 40q-10-8-1-16t-3-20", 4)}${bong(58, 128, .9)}
    <g ${F(6)}><circle cx="126" cy="92" r="7"/><circle cx="137" cy="87" r="8"/><circle cx="149" cy="88" r="7.5"/><circle cx="157" cy="93" r="6"/><circle cx="142" cy="94" r="8"/></g><g fill="${GOLD}"><circle cx="130" cy="90" r="2"/><circle cx="141" cy="86" r="2"/><circle cx="152" cy="91" r="2"/></g><path d="M119 95h44l-6 35h-32z" ${F(6)}/><path d="M119 95h9l3 35h-6zM137 95h8l-1 35h-6zM154 95h9l-6 35h-6z" ${F(5)}/>
    <ellipse cx="101" cy="126" rx="15" ry="5" ${F(7)}/><path d="M92 124l10-14" stroke="var(--s6)" stroke-width="4" stroke-linecap="round"/><circle cx="102.5" cy="109.5" r="2.6" ${F(5)}/>`,
  river: `<path d="M0 0h200v140H0z" ${F(1)}/><circle cx="148" cy="30" r="15" ${F(6)}/><path d="M0 62Q36 22 78 52T150 44t50 14v30H0z" ${F(2)}/>${[8, 26, 42, 164, 180, 196].map((x, i) => fir(x, 76, 30 + (i * 7) % 14, 3)).join("")}<path d="M0 74h200v66H0z" ${F(7)}/><path d="M18 88h30M120 84h26M70 126h34M150 118h34M8 116h20" stroke="var(--s6)" stroke-width="2.5" stroke-linecap="round" opacity=".6"/>${floaty(66, 104, 13, 5)}${floaty(108, 98, 11, 6)}${floaty(146, 108, 14, 5)}`,
  hike: `<path d="M0 0h200v140H0z" ${F(1)}/><circle cx="46" cy="34" r="15" ${F(5)}/><path d="M30 100L104 18l74 82z" ${F(2)}/><path d="M104 18l22 24-11 8-10-8-9 9-12-10z" ${F(6)}/><path d="M0 84q40-24 84-4t116-10v70H0z" ${F(3)}/><path d="M0 112q60-26 110-8t90-8v44H0z" ${F(4)}/><path d="M92 140q-14-16 14-22t8-20q-6-8 6-14" stroke="var(--s6)" stroke-width="5" fill="none" stroke-linecap="round"/>${fir(22, 118, 40, 3)}${fir(174, 114, 46, 3)}${fir(156, 118, 30, 3)}`,
  coast: `<path d="M0 0h200v140H0z" ${F(1)}/><circle cx="60" cy="50" r="17" ${F(5)}/><path d="M0 66h200v50H0z" ${F(7)}/><path d="M122 92q2-46 20-56 10-6 18 10 14 10 16 46z" ${F(4)}/><path d="M100 92q4-16 11-16t10 16z" ${F(4)}/><path d="M0 100q30-12 66-4t70-2 64-2v48H0z" ${F(6)}/><path d="M20 78h26M60 86h24M84 74h18" stroke="var(--s6)" stroke-width="2.5" stroke-linecap="round" opacity=".7"/><path d="M28 130l12-26 12 26z" ${F(5)}/><path d="M40 104v26" stroke="var(--s4)" stroke-width="1.5"/>`,
  games: `<path d="M0 0h200v140H0z" ${F(2)}/><path d="M0 52h200v88H0z" ${F(3)}/><path d="M56 44l82 0 26 70H30z" ${F(6)}/><path d="M66 54h20l-3 14H62zM112 54h18l5 14h-22zM58 76h24l-3 16H52zM116 76h24l6 16h-26zM88 76h22l1 16H86z" ${F(1)}/><path d="M89 54h18l1 14H88z" ${F(5)}/><g transform="translate(96 62)"><path d="M0-14a6 6 0 0 1 5 9l9 5v5H8l4 14H3L0 13l-3 6h-9l4-14h-6V0l9-5a6 6 0 0 1 5-9z" ${F(4)}/></g><rect x="150" y="96" width="24" height="24" rx="5" ${F(5)} transform="rotate(14 162 108)"/><g ${F(6)}><circle cx="157" cy="102" r="2.3"/><circle cx="167" cy="114" r="2.3"/><circle cx="162" cy="108" r="2.3"/></g><circle cx="22" cy="112" r="14" ${F(1)}/><circle cx="22" cy="112" r="9" ${F(4)}/>`,
  movie: `<path d="M0 0h200v140H0z" ${F(4)}/><path d="M34 12h132v72H34z" ${F(6)}/><path d="M34 84V60q30-26 60-6t72-10v40z" ${F(2)}/><circle cx="136" cy="34" r="10" ${F(5)}/><path d="M20 108q0-16 16-16h128q16 0 16 16v32H20z" ${F(5)}/><g ${F(3)}><circle cx="70" cy="88" r="12"/><circle cx="104" cy="86" r="13"/><circle cx="136" cy="89" r="11"/></g><path d="M20 112h160v28H20z" ${F(5)}/><path d="M73 112v28M127 112v28" stroke="var(--s4)" stroke-width="2" opacity=".4"/>`,
  pumpkins: `<path d="M0 0h200v140H0z" ${F(2)}/><path d="M0 84h200v56H0z" ${F(3)}/>${pumpkin(54, 82, 28, 1)}${pumpkin(146, 78, 24, 0)}${pumpkin(102, 98, 32, 1)}`,
  forest: `<path d="M0 0h200v140H0z" ${F(1)}/><path d="M0 70q60-18 200-6v76H0z" ${F(2)}/><g ${F(3)}><path d="M22 0h14v112H20zM64 0h9v100h-10zM168 0h16v114h-18zM132 0h8v98h-9z"/></g><path d="M0 104q70-16 200-2v38H0z" ${F(4)}/><path d="M84 140q8-22 22-28t0-20" stroke="var(--s6)" stroke-width="9" fill="none" stroke-linecap="round"/><g><circle cx="104" cy="83" r="5" ${F(6)}/><path d="M98 90h12v15H98z" ${F(5)}/><circle cx="118" cy="86" r="4.5" ${F(6)}/><path d="M113 92h10v13h-10z" ${F(7)}/></g>`,
  trivia: `<path d="M0 0h200v140H0z" ${F(2)}/><path d="M0 100h200v40H0z" ${F(4)}/><path d="M34 40h32l-4 62H38z" ${F(5)}/><path d="M32 34q0-10 10-9 6-9 14-1 12-2 11 10z" ${F(6)}/><path d="M136 46h30l-4 56h-22z" ${F(5)}/><path d="M134 42q0-10 9-9 6-8 13-1 11-2 11 10z" ${F(6)}/><path d="M80 24h42v78H80z" ${F(6)}/><path d="M92 50q0-12 10-12t10 10q0 7-6 10t-4 10M102 80v1" stroke="var(--s4)" stroke-width="6" fill="none" stroke-linecap="round"/>`,
  dice: `<path d="M0 0h200v140H0z" ${F(3)}/><path d="M100 14l48 28v56l-48 28-48-28V42z" ${F(5)}/><path d="M100 40l28 46H72z" ${F(6)}/><path d="M100 14v26M148 42l-20 44M52 42l20 44M52 98l20-12M148 98l-20-12M100 126L72 86M100 126l28-40M52 42l48-2 48 2" stroke="var(--s4)" stroke-width="2.5" fill="none" stroke-linejoin="round" opacity=".55"/><path d="M92 62q6-6 9 0 1 4-9 14h11" stroke="var(--s4)" stroke-width="3.5" fill="none" stroke-linecap="round" stroke-linejoin="round"/>`,
  food: `<path d="M0 0h200v140H0z" ${F(3)}/><path d="M0 0h200v140H0z" ${F(2)} opacity=".35"/><circle cx="100" cy="72" r="54" ${F(6)}/><circle cx="100" cy="72" r="47" ${F(2)}/><circle cx="100" cy="72" r="39" ${F(1)}/><g ${F(5)}><circle cx="84" cy="56" r="8"/><circle cx="114" cy="52" r="7"/><circle cx="122" cy="80" r="8"/><circle cx="92" cy="86" r="8"/></g><path d="M100 25v94M53 72h94M67 39l66 66M133 39l-66 66" stroke="var(--s6)" stroke-width="2.5"/><path d="M20 34v30q0 8 6 8v36M32 34v30q0 8-6 8M26 34v24M176 108V34q-12 12-10 38h10" stroke="var(--s6)" stroke-width="4" fill="none" stroke-linecap="round" stroke-linejoin="round"/>`,
  party: `<path d="M0 0h200v140H0z" ${F(4)}/><path d="M0 18q50 30 100 8t100 4M0 52q60 24 110 4t90 6" stroke="var(--s6)" stroke-width="2" fill="none" opacity=".7"/><g ${F(5)}><circle cx="24" cy="32" r="6"/><circle cx="98" cy="33" r="6"/><circle cx="172" cy="31" r="6"/><circle cx="62" cy="70" r="6"/><circle cx="146" cy="62" r="6"/></g><g ${F(6)}><circle cx="60" cy="40" r="6"/><circle cx="136" cy="24" r="6"/><circle cx="22" cy="65" r="6"/><circle cx="104" cy="65" r="6"/><circle cx="184" cy="68" r="6"/></g><path d="M0 112h200v28H0z" ${F(3)}/><path d="M62 82h22l-4 34H66zM116 82h22l-4 34h-14z" ${F(1)}/><path d="M64 94h18l-2 22H66zM118 94h18l-2 22h-14z" ${F(5)}/><path d="M89 74l6 6M111 74l-6 6M100 68v8" stroke="var(--s6)" stroke-width="3" stroke-linecap="round"/>`,
  fire: `<path d="M0 0h200v140H0z" ${F(4)}/><g ${F(6)}><circle cx="28" cy="24" r="1.8"/><circle cx="70" cy="14" r="1.4"/><circle cx="150" cy="20" r="1.8"/><circle cx="182" cy="44" r="1.4"/><circle cx="112" cy="26" r="1.2"/></g>${fir(16, 100, 56, 3)}${fir(184, 100, 62, 3)}${fir(42, 98, 38, 3)}<path d="M0 98h200v42H0z" ${F(2)}/><path d="M100 48q26 26 18 50-6 14-18 14t-18-14q-4-16 8-26 2 8 6 8 6-12 4-32z" ${F(5)}/><path d="M100 82q12 12 7 22-3 7-7 7t-7-7q-4-10 7-22z" ${F(6)}/><path d="M78 116l44-8M78 108l44 8" stroke="var(--s3)" stroke-width="7" stroke-linecap="round"/>`
};
const drawing = (k, cls = "") => `<svg class="sc ${cls}" viewBox="0 0 200 140" preserveAspectRatio="xMidYMid slice" aria-hidden="true">${SC[k]}</svg>`;

// ── App icons: one per look, on a 100×100 full-bleed square
const sq = (c) => `<path d="M0 0h100v100H0z" fill="${c}"/>`;
const APPICON = {
  trail: `${sq("#f3d9a0")}<circle cx="72" cy="28" r="11" fill="#cf4a2c"/><path d="M4 74L46 18l44 56z" fill="#2c5a47"/><path d="M46 18l13 17-7 6-7-7-7 6-5-4z" fill="#fff6df"/><path d="M0 66q30-14 58 0t42-4v38H0z" fill="#183a2d"/><path d="M40 100q-6-12 12-17t2-20" stroke="#efae45" stroke-width="7" fill="none" stroke-linecap="round"/>`,
  shoe: `${sq("#a9b99a")}<g transform="rotate(8 50 50)"><rect x="26" y="20" width="54" height="64" rx="4" fill="#9a4a30"/></g><g transform="rotate(-7 50 50)"><rect x="22" y="17" width="55" height="65" rx="4" fill="#fffdf8"/><path d="M28 23h43v41H28z" fill="#a9cdd2"/><circle cx="58" cy="35" r="7" fill="#e9b95a"/><path d="M28 54q12-15 23-5t20-4v19H28z" fill="#2f7d6b"/></g>`,
  rec: `${sq("#a9d3df")}<g fill="none" stroke-width="10"><path d="M12 84V62a38 38 0 0 1 76 0v22" stroke="#6d1c2f"/><path d="M22 84V62a28 28 0 0 1 56 0v22" stroke="#d9572b"/><path d="M32 84V62a18 18 0 0 1 36 0v22" stroke="#eeb03a"/><path d="M42 84V62a8 8 0 0 1 16 0v22" stroke="#fff4dc"/></g>`,
};
export const appIcon = (id) => `<svg class="ai" viewBox="0 0 100 100" aria-hidden="true">${APPICON[id]}</svg>`;


// ── Pictures ──
// The drawing to use when someone didn't choose one, going by the title.
const GUESS = [
  [/(movie|film|watch).*(smok(e|ing)\b|weed|bong|stoned|\b420\b)|(smok(e|ing)\b|weed|bong|stoned|\b420\b).*(movie|film|watch)/i, "smokemovie"],
  [/\bweed\b(?! the)|\bbongs?\b|\b420\b|\bsesh\b|\bstoned\b|cannabis|\bedibles?\b/i, "smoke"],
  [/lunar|chinese new year|lion danc|year of the/i, "lunar"], [/mah[- ]?jong/i, "mahjong"], [/birthday|\bb-?day\b/i, "birthday"],
  [/book ?club|\bbooks\b|\bnovel|\breading\b/i, "books"], [/hot ?dog/i, "food"], [/\bdog(s|gy|gies|gie)?\b|\bpup(s|py|pies)?\b/i, "dogs"],
  [/new year|\bnye\b|champagne/i, "newyear"], [/christmas|xmas|gingerbread/i, "gingerbread"],
  [/hik|trail|walk|mountain|climb|backpack/i, "hike"], [/river|float|tub(e|ing)|kayak|paddle|swim|lake|boat/i, "river"],
  [/beach|coast|ocean|surf/i, "coast"], [/d&d|dungeon|dnd|campaign|rpg/i, "dice"], [/trivia|quiz|\bpub\b|\bbar\b|beer|brew|drinks/i, "trivia"],
  [/game|cards|cribbage|puzzle|poker/i, "games"], [/movie|film|\btv\b|show|watch|couch/i, "movie"],
  [/pumpkin|halloween/i, "pumpkins"], [/camp|fire|bbq|grill|smore/i, "fire"],
  [/coffee|\bcaf(e|é)|latte|espresso|\btea\b/i, "coffee"],
  [/dinner|lunch|brunch|breakfast|food|taco|pizza|potluck|cook|soup|eat|bake/i, "food"],
  [/party|karaoke|music|concert|danc|celebrat|ides/i, "party"], [/forest|wood|park|garden|picnic|snow|ski/i, "forest"]
];
const isPhoto = (pic) => String(pic || "").startsWith("data:image/jpeg;base64,");
export function picName(p) {
  if (isPhoto(p.pic) || Object.hasOwn(SC, p.pic || "")) return p.pic;
  const found = GUESS.find(([words]) => words.test(p.title || ""));
  if (found) return found[1];
  let n = 0; for (const c of p.title || "") n = (n * 31 + c.charCodeAt(0)) >>> 0;
  return ["party", "fire", "forest", "food"][n % 4];
}
// name: a drawing, or a small photo saved with the post or album.
export const picture = (name) => (isPhoto(name)
  ? `<img class="sc" src="${name.replace(/["<>]/g, "")}" alt="">` : drawing(Object.hasOwn(SC, name) ? name : "forest"));

// ── The looks ──
// h: the shared pieces from app.js.
export const LOOKS = {
  shoe: {
    name: "Shoebox", tag: "Photos first", bar: "#c9d1bf", swatch: ["#c9d1bf", "#fffdf8", "#9a4a30", "#2f4a40"],
    titles: { ideas: "Photos we haven't taken yet", wall: "Notes on the back", albums: "The good ones" },
    ideas: (cards) => `<div class="wall">${cards.join("")}</div>`,
    idea(p, h) {
      const share = Math.min(1, p.interested.length / p.minPeople);
      return `<article class="pola" data-plan="${h.id(p)}">${h.open(p, `<div class="dev" style="--r:${share}">${h.pic(p)}${share >= 1 ? "<em>It's on!</em>" : ""}</div>
          <h3>${h.esc(p.title)}</h3><small>${h.by(p)}</small>`)}
        <div class="need"><b>${h.left(p) > 0 ? `Needs ${h.left(p)}` : `${p.interested.length} in`}</b>${h.faces(p, 3)}</div>${h.ideaButton(p)}${h.talk(p)}</article>`;
    },
    event: (p, h) => `<article class="note" data-plan="${h.id(p)}">${h.open(p, `<div class="snap">${h.pic(p)}</div>
        <div><h3>${h.esc(p.title)}</h3><small>${h.day(p)}</small><small>${h.where(p)}</small>${h.repeat(p)}</div>`)}
      <div class="row">${h.faces(p)}${h.answers(p)}</div>${h.talk(p)}</article>`,
    poll: (p, h) => `<article class="note" data-plan="${h.id(p)}">${h.open(p, `<div class="snap">${h.pic(p)}</div>
        <div><h3>${h.esc(p.title)}</h3><small>Which days work for you?</small></div>`)}${h.votes(p)}${h.talk(p)}</article>`,
    albums: (cards) => cards.join(""),
    album: (a, h) => `<article class="pile">${h.openAlbum(a, `<div class="fan ${a.covers.length < 3 ? "few" : ""}">${a.covers.map((c) => `<div>${picture(c)}</div>`).join("")}</div>
      <h3>${h.esc(a.title)}</h3><small>${a.caption}</small>`)}${h.nice(a)}${h.albumTalk(a)}</article>`
  },
  trail: {
    name: "Trailhead", tag: "Old park posters", bar: "#f3e3bd", swatch: ["#f3e3bd", "#183a2d", "#efae45", "#b83a1e"],
    titles: { ideas: "Where to next?", wall: "Trail register", albums: "Been there" },
    ideas: (cards) => cards.join(""),
    idea: (p, h) => `<article class="poster" data-plan="${h.id(p)}">${h.open(p, `${h.pic(p)}<h3>${h.esc(p.title)}</h3><small>${h.by(p)}</small>`)}
      <div class="foot"><div class="path">${h.faceList(p, 8).join("")}${`<i class="face gap"></i>`.repeat(Math.max(0, Math.min(h.left(p), 8 - p.interested.length)))}<span class="fl ${h.left(p) > 0 ? "" : "up"}">${ICO.flag}</span></div>
      <div class="row"><div class="sw"><p class="st">${h.status(p)}</p>${h.talk(p)}</div>${h.ideaButton(p)}</div></div></article>`,
    event: (p, h) => `<article class="poster ev" data-plan="${h.id(p)}">${h.open(p, `<div class="top">${h.pic(p)}${h.plate(p, "when")}</div><h3>${h.esc(p.title)}</h3><small>${h.where(p)}</small>${h.repeat(p)}`)}
      <div class="foot"><div class="row">${h.faces(p)}${h.answers(p)}</div>${h.talk(p)}</div></article>`,
    poll: (p, h) => `<article class="poster" data-plan="${h.id(p)}">${h.open(p, `${h.pic(p)}<h3>${h.esc(p.title)}</h3><small>Which days work for you?</small>`)}
      <div class="foot">${h.votes(p)}${h.talk(p)}</div></article>`,
    albums: (cards) => cards.join(""),
    album: (a, h) => `<article class="been">${h.openAlbum(a, `<div class="shots ${a.covers.length < 3 ? "few" : ""}">${(a.covers.length < 3 ? a.covers.slice(0, 1) : a.covers).map(picture).join("")}</div>`)}
      <div class="row">${h.openAlbum(a, `<h3>${h.esc(a.title)}</h3><small>${a.caption}</small>`)}${h.nice(a)}</div>${h.albumTalk(a)}</article>`
  },
  rec: {
    name: "Rec League", tag: "Seventies social club", bar: "#a9d3df", swatch: ["#a9d3df", "#6d1c2f", "#eeb03a", "#fff4dc"],
    titles: { ideas: "Sign-up sheets", wall: "Bulletin board", albums: "Hall of fame" },
    ideas: (cards) => cards.join(""),
    idea(p, h) {
      // One line per person, with yours last. Long lists are cut short.
      const others = p.interested.filter((u) => u !== h.me()), shown = others.slice(0, others.length > 7 ? 6 : 7);
      const rows = shown.map((u) => h.esc(h.name(u)));
      if (others.length > shown.length) rows.push(`+${others.length - shown.length} more`);
      rows.push(h.signUp(p));
      while (rows.length < Math.min(p.minPeople, 8)) rows.push("");
      // The list already has its own "I'm in" line, so the button is only for picking a time.
      return `<article class="sheet2" data-plan="${h.id(p)}">${h.open(p, `<div class="snap">${h.pic(p)}</div><div><h3>${h.esc(p.title)}</h3><small>${h.by(p)}</small></div>`)}
        <ol>${rows.map((r, i) => `<li class="${r.startsWith("<") ? "me" : ""}"><i>${i + 1}</i>${r}</li>`).join("")}</ol>
        ${h.canPlan(p) && p.interested.includes(h.me()) ? h.ideaButton(p) : ""}<div class="sw"><p class="st">${h.status(p)}</p>${h.talk(p)}</div></article>`;
    },
    event: (p, h) => `<article class="tick2 ${p.interested.includes(h.me()) ? "torn" : ""}" data-plan="${h.id(p)}">${h.plate(p, "stub")}
      <div class="tb">${h.open(p, `<h3>${h.esc(p.title)}</h3><small>${h.where(p)}</small>${h.repeat(p)}`)}${h.faces(p)}${h.answers(p)}${h.talk(p)}</div></article>`,
    poll: (p, h) => `<article class="sheet2" data-plan="${h.id(p)}">${h.open(p, `<div class="snap">${h.pic(p)}</div><div><h3>${h.esc(p.title)}</h3><small>Which days work for you?</small></div>`)}${h.votes(p)}${h.talk(p)}</article>`,
    albums: (cards) => `<div class="hall">${cards.join("")}</div>`,
    album: (a, h) => `<article class="booth">${h.openAlbum(a, `<div class="stp">${a.covers.map(picture).join("")}</div>`)}
      <div>${h.openAlbum(a, `<h3>${h.esc(a.title)}</h3><small>${a.caption}</small>`)}${h.nice(a)}${h.albumTalk(a)}</div></article>`
  }
};
