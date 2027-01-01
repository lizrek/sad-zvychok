// Рослина в горщику. stage: -1 ще не посаджена, 0 насінина … 4 цвіте. awake: сьогодні зроблено.
// grow: частка поточного рівня (0–1), рослина потроху росте між рівнями.
const leaf = (x, y, rot, s = 1) =>
  `<path transform="translate(${x} ${y}) rotate(${rot}) scale(${s})" d="M0 0C4-11 17-13 24-5 17 4 6 6 0 0Z" fill="var(--leaf)"/>`;
const stem = (top) => `<path d="M50 80Q46 ${(80 + top) / 2} 50 ${top}" fill="none" stroke="var(--stem)" stroke-width="4" stroke-linecap="round"/>`;

const STAGES = [
  () => stem(62) + leaf(50, 63, -20, 0.8) + leaf(50, 63, 200, 0.8), // той самий паросток, але крихітний
  () => stem(62) + leaf(50, 63, -20, 0.8) + leaf(50, 63, 200, 0.8),
  () => stem(46) + leaf(49, 68, -5) + leaf(49, 68, 190) + leaf(50, 48, -35, 0.85) + leaf(50, 48, 215, 0.85),
  (h) => stem(36) + leaf(49, 68, -5, 1.1) + leaf(49, 68, 190, 1.1) + leaf(48, 52, -25, 0.9) + leaf(48, 52, 205, 0.9)
    + `<path d="M50 38C38 34 40 19 50 13 60 19 62 34 50 38Z" fill="${h.color}"/><path d="M50 39C42 38 40 32 41 28 46 33 54 33 59 28 60 32 58 38 50 39Z" fill="var(--stem)"/>`,
  (h) => {
    const petals = Array.from({ length: h.petals }, (_, i) =>
      `<ellipse cx="50" cy="15" rx="${Math.min(8, 42 / h.petals)}" ry="11" transform="rotate(${(360 / h.petals) * i} 50 27)"/>`).join('');
    return stem(36) + leaf(49, 68, -5, 1.15) + leaf(49, 68, 190, 1.15) + leaf(48, 53, -25, 0.95) + leaf(48, 53, 205, 0.95)
      + `<g fill="${h.color}">${petals}</g><circle cx="50" cy="27" r="7.5" fill="#ffd75e"/>`;
  },
];

export function plant(h, stage, awake = false, grow = 0) {
  const k = stage === 0 ? 0.35 + grow * 0.45 : 0.88 + grow * 0.12;
  const face = awake
    ? '<circle cx="42" cy="97" r="2.6"/><circle cx="58" cy="97" r="2.6"/><path d="M46 101q4 5 8 0" fill="none" stroke="#3a2450" stroke-width="2" stroke-linecap="round"/>'
    : '<path d="M39 97q3 3 6 0M55 97q3 3 6 0M48 103h4" fill="none" stroke="#3a2450" stroke-width="2" stroke-linecap="round"/>';
  return `<svg class="plant${awake ? ' awake' : ''}${stage < 0 ? ' unplanted' : ''}" viewBox="0 0 100 120" aria-hidden="true">
    <g class="sway"><g transform="translate(50 80) scale(${k}) translate(-50 -80)">${stage < 0 ? '' : STAGES[stage](h)}</g></g>
    <path d="M27 84H73L68 112Q67 117 62 117H38Q33 117 32 112Z" fill="${h.color}"/>
    <path d="M27 84H73L68 112Q67 117 62 117H38Q33 117 32 112Z" fill="#fff" opacity=".42"/>
    <rect x="23" y="77" width="54" height="10" rx="5" fill="${h.color}"/>
    <g fill="#3a2450">${stage < 0 ? '' : face}</g>
    ${awake ? '<g fill="#f2668f" opacity=".55"><circle cx="36" cy="102" r="3"/><circle cx="64" cy="102" r="3"/></g>' : ''}
  </svg>`;
}
