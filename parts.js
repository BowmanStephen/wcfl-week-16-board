// The board's shared parts. Each one is drawn from plain values and knows nothing about the games or your picks.
// Leave a value out and the part says so instead of breaking: Parts.tile() is a gray tile with no pick on it.
const Parts = {
  esc: t => String(t ?? '').replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`),
  count: n => n + (n == 1 ? ' unit' : ' units'),

  // One side of one game in its team's color. `tone` is the color style, `logo` and `result` are markup, all from the page.
  // `small` fits it in a list. `quiet` draws an outline instead of a block of color, for a side that isn't a pick of yours that counts.
  /** @param {{name?: string, number?: string, note?: string, units?: number, tone?: string, logo?: string, result?: string, small?: boolean, quiet?: boolean}} [side] */
  tile: ({ name, number, note, units, tone = '', logo = '', result = '', small, quiet } = {}) =>
    `<span class="pt${name ? '' : ' none'}${small ? ' s1' : ''}${quiet ? ' ol' : ''}" style="${tone}">${logo}<span class="id"><b>${name ? Parts.esc(name) : 'No pick yet'}</b><small>${Parts.esc(note ?? (name ? '' : 'Take a side and it shows here.'))}</small></span><span class="wide">${Parts.esc(number ?? '')}</span>${units ? `<span class="u">${Parts.count(units)}</span>` : ''}${result}</span>`,

  // How a side is doing, or how it ended. Only a finished one gets a mark, so a win and a loss never differ by color alone.
  /** @param {{state?: string, word?: string, end?: boolean}} [how] */
  result: ({ state = '', word = 'No score yet', end } = {}) =>
    `<span class="mk ${state}">${end && Parts.TICK[state] ? `<svg viewBox="0 0 11 10" aria-hidden="true"><path d="${Parts.TICK[state]}"/></svg>` : ''}${Parts.esc(word)}</span>`,
  TICK: { won: 'M1 5.5 4 8.5 10 1.5', lost: 'M1.5 1.5 9 9M9 1.5 1.5 9', push: 'M1 3.5H10M1 7.5H10' },

  // How far your number is from another one, in points. More than 0 is better for you. The bar is full at six points.
  /** @param {{label?: string, points?: number}} [from] */
  gap({ label = 'Market', points } = {}) {
    const x = Number.isFinite(points) ? points : 0, flat = Math.abs(x) < .05, width = Math.min(6, Math.abs(x)) / 6 * 50;
    return `<div class="lane"><span>${label}</span><div class="tr" aria-hidden="true">${flat ? '' : `<i class="${x > 0 ? 'up' : 'dn'}" style="${x > 0 ? 'left' : 'right'}:50%;width:${width}%"></i>`}</div><span>${points == null ? 'no line' : flat ? 'even' : Math.abs(x).toFixed(1) + (x > 0 ? ' better' : ' worse')}</span></div>`;
  },

  // A chance from one source, and when it's from. No age means it's live.
  /** @param {{chance?: number, source?: string, age?: string}} [from] */
  price: ({ chance, source = 'Sportsbooks', age } = {}) =>
    `<p><span class="wide v">${chance == null ? '–' : (chance * 100).toFixed(1) + '%'}</span>${Parts.esc(source)}${chance == null ? '<small>No price yet</small>' : age ? `<small>${Parts.esc(age)}</small>` : ''}</p>`,

  // Units toward ten. `picks` is [{units, tone, in}], and a pick that isn't in yet is drawn faded.
  meter({ picks = [], says = 'Nothing on your card yet.' } = {}) {
    const used = picks.reduce((n, p) => n + (p.units || 0), 0);
    const filled = picks.map(p => `<i style="${p.tone || ''}" class="${p.in ? 'in' : ''}"></i>`.repeat(p.units || 0)).join('');
    return `<div class="meter" data-d="meter"><p class="wide">${used}<small> of 10</small></p><div class="ten" aria-hidden="true">${filled}${'<i class="no"></i>'.repeat(Math.max(0, 10 - used))}</div><p class="ms" role="status">${says}</p></div>`;
  },

  // A countdown to a kickoff.
  /** @param {{says?: string, minutes?: number}} [when] */
  kickoff({ says = 'Next kickoff in', minutes } = {}) {
    if (minutes == null) return '<span class="mu">Every game has closed.</span>';
    const d = Math.floor(minutes / 1440), h = Math.floor(minutes % 1440 / 60);
    return `<span class="mu">${says}</span><b class="wide">${d ? d + 'd ' : ''}${d || h ? h + 'h ' : ''}${minutes % 60}m</b>`;
  },
};
