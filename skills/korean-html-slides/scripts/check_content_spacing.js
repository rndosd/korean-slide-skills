() => {
  const page = document.querySelector('deck-stage > section[data-deck-active] .page');
  if (!page) return {issues: [], hiddenGroups: [], error: 'No active page'};
  const scale = page.getBoundingClientRect().width / 1440;
  const issues = [], hiddenGroups = [], measured = [], seen = new Set();
  const label = el => (el.querySelector('h3') || el).textContent.trim().slice(0, 60);
  for (const parent of page.querySelectorAll('*')) {
    const explicit = parent.classList.contains('content-stack');
    const groups = [...parent.children].filter(el => explicit
      ? el.classList.contains('content-group')
      : el.hasAttribute('data-anim') && el.querySelector('h3') && el.querySelector('p') && !el.classList.contains('box'));
    for (let i = 1; i < groups.length; i++) {
      const prev = groups[i-1], next = groups[i];
      if (getComputedStyle(prev).visibility === 'hidden' || getComputedStyle(next).visibility === 'hidden') {
        hiddenGroups.push(label(next)); continue;
      }
      const a = prev.getBoundingClientRect(), b = next.getBoundingClientRect();
      const overlap = Math.min(a.right, b.right) - Math.max(a.left, b.left);
      if (Math.min(a.width,b.width) <= 0 || overlap < Math.min(a.width,b.width)*.75 || b.top < a.top) continue;
      if (seen.has(next)) continue; seen.add(next);
      const gap = (b.top-a.bottom)/scale;
      const requested = Number(parent.getAttribute('data-min-group-gap'));
      const minimum = Number.isFinite(requested) && requested > 0 ? requested : null;
      const row = {before:label(prev),after:label(next),gap:Math.round(gap*10)/10};
      if (minimum !== null) row.authorMinimum = minimum;
      measured.push(row);
      const reason = gap < -.5 ? 'overlap' : gap < .5 ? 'no-gap' : minimum !== null && gap < minimum-.5 ? 'below-author-minimum' : null;
      if (reason) issues.push({...row,reason});
    }
  }
  return {issues, hiddenGroups:[...new Set(hiddenGroups)], measured};
}
