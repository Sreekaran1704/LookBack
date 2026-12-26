import { cassetteFace, heart } from './cassetteFaces';
import type { CassetteStyle } from './cassettes';

/**
 * What is printed on each cassette's label, as SVG in the cassette's units, for `scripts/make-cassettes.mjs`: the inks, or (`foil`) what is stamped in metal, white on
 * black. One thing each, clear of the title above it; nothing pretends to be small print.
 */
export function labelPrint(style: CassetteStyle, foil: boolean): string {
  const { label, window } = cassetteFace(style.id);
  const [left, right, foot] = [label.x, label.x + label.width, label.y + label.height];
  const box = (by: number, attributes: string) => `<rect x="${window.x - by}" y="${window.y - by}" width="${window.width + by * 2}" height="${window.height + by * 2}" rx="${window.radius + by}" ${attributes}/>`;
  const border = `<rect x="${left + 0.95}" y="${label.y + 0.95}" width="${label.width - 1.9}" height="${label.height - 1.9}" rx="${Math.max(0.3, label.radius - 0.6)}" fill="none" stroke="#FFF" stroke-width="0.24"/>`;
  const rule = `<path d="M${left + 3.2} 19.4H${right - 3.2}" stroke="#FFF" stroke-width="0.34"/>`;
  const waves = [[27.5, '#B7CBDF', 0], [33.5, '#7D9CC0', 9], [39.5, '#42659A', 4], [44.4, '#1F3E70', 11]].map(([y, color, shift]) => {
    const d = `M${left - 12 + Number(shift)} ${y}${Array.from({ length: 7 }, () => 'q4 -3.4 8 0t8 0').join('')}`;
    return foil ? `<path d="${d}" fill="none" stroke="#FFF" stroke-width="0.3"/>` : `<path d="${d}V${foot + 4}H${left - 12}Z" fill="${color}"/>`;
  }).join('');
  if (foil) {
    if (style.id === 'metal') return border;
    if (style.id === 'blue') return `<rect width="100" height="63"/>${waves}<path d="M0 0H100V20H0Z"/>${border}`;
    return `<rect width="100" height="63"/>${border}${style.id === 'clear' || style.id === 'retro' ? '' : rule}${style.id === 'black' ? box(2.1, 'fill="none" stroke="#FFF" stroke-width="0.24"') : ''}`;
  }
  const paper = `<rect width="100" height="63" fill="${style.label}"/>`;
  switch (style.id) {
    // Letter paper, its lines running on behind the window.
    case 'ivory': return paper + [25.6, 31.8, 38, 44.2].map((y) => `<path d="M${left + 3.2} ${y}H${right - 3.2}" stroke="#7C89A8" stroke-width="0.22" opacity="0.75"/>`).join('');
    // Three stripes that come in from the edge, turn round the right-hand reel and go back out the way they came.
    case 'retro': return paper + [['#DFA64B', 5.1], ['#C4652C', 3.7], ['#8A2430', 2.3]].map(([color, by]) => {
      const [turn, r] = [window.x + window.width - window.radius, window.radius + Number(by)];
      const middle = window.y + window.height / 2;
      return `<path d="M0 ${middle - r}H${turn}a${r} ${r} 0 0 1 0 ${r * 2}H0" fill="none" stroke="${color}" stroke-width="1.42"/>`;
    }).join('');
    case 'blue': return paper + waves;
    case 'love': return `${paper}<path d="${[26, 33, 40].map((y) => heart(left + 5.2, y, 2.7) + heart(right - 5.2, y, 2.7)).join('')}" fill="${style.wax}"/>`;
    default: return paper;
  }
}
