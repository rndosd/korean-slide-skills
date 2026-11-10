/* Deck tools for korean-html-slides.
 * - window.deckCheck(): walks every slide and returns layout issues in one call
 *   (outside the page, below the bottom margin, clipped text, overlapping text,
 *   small text, Korean text without keep-all, low contrast, broken images, more than one
 *   emphasised item, a title longer than two lines). A review signal,
 *   not a design verdict: look at the flagged slides.
 * - S key (or window.deckPresenter()): presenter window with the current and
 *   next slide, speaker notes from <aside class="notes">, click steps left and a
 *   timer. Arrow keys / Space in that window drive the deck.
 */
(() => {
  const stage = document.querySelector('deck-stage');
  if (!stage) return;
  const slides = () => [...stage.children].filter((el) => el.tagName === 'SECTION');

  // Bar charts: the tallest bar fills the chart, so real values (34, 22, 17) need no manual rescaling.
  const fitBars = (chart) => {
    if (chart.dataset.scale === '100') return;
    const max = Math.max(0, ...[...chart.querySelectorAll('.l-bar')].map((b) => parseFloat(b.style.getPropertyValue('--value')) || 0));
    if (max > 0 && chart.style.getPropertyValue('--max') !== String(max)) chart.style.setProperty('--max', max);
  };
  stage.querySelectorAll('.l-bars').forEach(fitBars);
  new MutationObserver((list) => {
    for (const m of list) if (m.target.classList && m.target.classList.contains('l-bar')) { const c = m.target.closest('.l-bars'); if (c) fitBars(c); }
  }).observe(stage, { subtree: true, attributes: true, attributeFilter: ['style'] });
  const notesOf = (s) => {
    const a = s && s.querySelector('aside.notes,aside[data-teacher-note]');
    return a ? a.textContent.trim() : '';
  };
  // A hidden tab never fires requestAnimationFrame, so fall back to a timer to keep deckCheck from hanging.
  const frame = () => new Promise((r) => { requestAnimationFrame(() => requestAnimationFrame(r)); setTimeout(r, 200); });
  const TEXT = 'h1,h2,h3,h4,h5,h6,p,li,td,th';
  const rgb = (c) => { const m = c.match(/[\d.]+/g); return m && { r: +m[0], g: +m[1], b: +m[2], a: m[3] === undefined ? 1 : +m[3] }; };
  const luminance = ({ r, g, b }) => { const f = (v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; }; return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b); };
  // Contrast of text against the nearest solid background; null when a gradient or picture makes it unknowable.
  function contrast(el, cs, page) {
    const fg = rgb(cs.color);
    if (!fg) return null;
    for (let a = el; a; a = a === page ? null : a.parentElement) {
      const s = getComputedStyle(a);
      if (s.backgroundImage !== 'none') return null;
      const bg = rgb(s.backgroundColor);
      if (bg && bg.a === 1) { const x = luminance(fg), y = luminance(bg); return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05); }
      if (bg && bg.a > 0) return null;
    }
    return null;
  }
  function* ancestors(el, stop) { for (let a = el.parentElement; a && a !== stop; a = a.parentElement) yield a; }
  const short = (el) => (el.textContent || el.getAttribute('alt') || el.tagName).trim().replace(/\s+/g, ' ').slice(0, 30);

  window.deckCheck = async function deckCheck() {
    if (document.fonts) await document.fonts.ready;
    const start = stage.index, list = slides(), issues = [];
    let bodyPages = 0, shown = 0;
    for (let i = 0; i < list.length; i++) {
      stage.goTo(i);
      await frame();
      const page = list[i].querySelector('.page');
      if (!page) continue;
      const label = list[i].getAttribute('data-label') || String(i + 1);
      const pr = page.getBoundingClientRect(), k = pr.width / page.offsetWidth;
      const at = (r) => ({ left: (r.left - pr.left) / k, top: (r.top - pr.top) / k, right: (r.right - pr.left) / k, bottom: (r.bottom - pr.top) / k });
      const add = (type, el, value) => issues.push({ slide: i + 1, label, type, text: short(el), ...(value !== undefined ? { value } : {}) });
      const limit = page.offsetHeight - (parseFloat(getComputedStyle(page).paddingBottom) || 0);
      const leaves = [];
      // 글만 있는 자료: 표지·장 구분·질문·인용·마무리를 뺀 장 가운데 그림·도식·그래프·큰 숫자가 있는 장을 센다.
      if (!page.matches('.k-cover,.l-section,.l-quote,.l-closing,.k-reveal,.k-quiz,.k-summary')) {
        bodyPages++;
        if (page.querySelector('img,svg,canvas,video,.l-photo,.l-symbol,.l-flow,.l-cycle,.l-process,.l-timeline,.l-bars,.l-value,[data-visual]')) shown++;
      }
      // 강조는 한 장에 한 곳. 표의 강조 줄은 칸마다 세지 않도록 줄 단위로 센다.
      const mine = page.querySelectorAll('.k-mine');
      if (mine.length > 1) add('many-emphasis', mine[1], mine.length);
      const title = page.querySelector('h2');
      if (title) { const lines = Math.round(title.getBoundingClientRect().height / k / parseFloat(getComputedStyle(title).lineHeight)); if (lines > 2) add('long-title', title, lines); }
      for (const el of page.querySelectorAll('*')) {
        if (el.closest('aside')) continue;
        const r = el.getBoundingClientRect();
        if (!r.width || !r.height) continue;
        const b = at(r);
        if (b.left < -2 || b.top < -2 || b.right > page.offsetWidth + 2 || b.bottom > page.offsetHeight + 2) add('outside', el, Math.round(Math.max(-b.left, -b.top, b.right - page.offsetWidth, b.bottom - page.offsetHeight)));
        if (el.tagName === 'IMG' && el.complete && !el.naturalWidth) add('broken-image', el);
        const standardText = el.matches(TEXT);
        const directText = !standardText && [...el.childNodes].some(
          (node) => node.nodeType === Node.TEXT_NODE && node.textContent.trim()
        );
        if ((!standardText && !directText) || !el.textContent.trim()) continue;
        const cs = getComputedStyle(el);
        const clipped = (el.scrollWidth > el.clientWidth + 1 && /^(hidden|clip)$/.test(cs.overflowX))
          || (el.scrollHeight > el.clientHeight + 2 && /^(hidden|clip)$/.test(cs.overflowY));
        if (!standardText) {
          if (clipped) add('clipped-text', el);
          continue;
        }
        const free = el.closest('footer') || cs.position === 'absolute';
        if (!free && b.bottom > limit + 2) add('below-margin', el, Math.round(b.bottom - limit));
        const box = [...ancestors(el, page)].find((a) => getComputedStyle(a).overflow !== 'visible');
        const clipBy = box && at(box.getBoundingClientRect());
        // Overlap compares only what is visible: text clipped by a parent box counts up to that box.
        leaves.push({ el, b: clipBy ? { left: Math.max(b.left, clipBy.left), top: Math.max(b.top, clipBy.top), right: Math.min(b.right, clipBy.right), bottom: Math.min(b.bottom, clipBy.bottom) } : b });
        if ((el.scrollWidth > el.clientWidth + 1 && cs.overflowX !== 'visible') || (el.scrollHeight > el.clientHeight + 2 && cs.overflowY !== 'visible')) add('clipped-text', el);
        else if (clipBy && (b.right > clipBy.right + 2 || b.bottom > clipBy.bottom + 2)) add('clipped-text', el, 'by parent');
        else if (el.scrollWidth > el.clientWidth + 1) add('text-wider-than-box', el, el.scrollWidth - el.clientWidth);
        if (!free && parseFloat(cs.fontSize) < 24) add('small-text', el, parseFloat(cs.fontSize));
        if (/[가-힣]/.test(el.textContent) && cs.wordBreak !== 'keep-all') add('word-break', el, cs.wordBreak);
        const ratio = contrast(el, cs, page), large = parseFloat(cs.fontSize) >= 40;
        if (ratio !== null && ratio < (large ? 3 : 4.5)) add('low-contrast', el, Math.round(ratio * 10) / 10);
      }
      for (let a = 0; a < leaves.length; a++) for (let c = a + 1; c < leaves.length; c++) {
        const x = leaves[a], y = leaves[c];
        if (x.el.contains(y.el) || y.el.contains(x.el)) continue;
        const w = Math.min(x.b.right, y.b.right) - Math.max(x.b.left, y.b.left), h = Math.min(x.b.bottom, y.b.bottom) - Math.max(x.b.top, y.b.top);
        if (w > 2 && h > 2) add('overlap', x.el, short(y.el));
      }
    }
    if (bodyPages >= 4 && shown * 2 < bodyPages) issues.push({ slide: 0, label: 'deck', type: 'text-only-deck', text: '그림·도식·그래프·큰 숫자가 있는 장이 절반보다 적다', value: shown + '/' + bodyPages });
    stage.goTo(start);
    return { slides: list.length, issues, note: 'Layout signals only; review flagged slides on screen.' };
  };

  // Presenter window ---------------------------------------------------------
  let pw = null, timerStart = 0, last = '';
  const PRESENTER = '<!doctype html><html lang="ko"><head><meta charset="utf-8"><title>발표자 화면</title><style>'
    + '*{box-sizing:border-box}html,body{margin:0;height:100%;background:#15181d;color:#eef1f5;font-family:Pretendard,sans-serif}'
    + 'body{display:grid;grid-template-rows:auto 1fr;gap:14px;padding:14px}'
    + '.bar{display:flex;align-items:center;gap:14px;font-size:20px}.bar .grow{flex:1}'
    + '.bar button{font:inherit;font-size:18px;background:#2a3038;color:#eef1f5;border:1px solid #3d4550;border-radius:8px;padding:6px 14px;cursor:pointer}'
    + '#p-timer{font-variant-numeric:tabular-nums;font-size:28px;font-weight:700}#p-steps{color:#ffd166}'
    + '.main{display:grid;grid-template-columns:3fr 2fr;gap:16px;min-height:0}.col{display:grid;grid-template-rows:auto 1fr;gap:12px;min-height:0}'
    + '.label{font-size:15px;color:#9aa4b2;margin-bottom:6px}.view{position:relative;width:100%;aspect-ratio:16/9;overflow:hidden;background:#000;border-radius:8px}'
    + '.view>.fit{position:absolute;left:0;top:0;width:1440px;height:810px;transform-origin:0 0}'
    + '#p-notes{overflow:auto;background:#1e232a;border-radius:8px;padding:14px 18px;font-size:22px;line-height:1.6;white-space:pre-wrap;word-break:keep-all;overflow-wrap:break-word}'
    + '.empty{display:grid;place-items:center;height:100%;color:#9aa4b2;font-size:20px}'
    + '</style></head><body><div class="bar"><strong id="p-count"></strong><span id="p-steps"></span><span class="grow"></span>'
    + '<button id="p-prev" type="button">◀ 이전</button><button id="p-next" type="button">다음 ▶</button>'
    + '<span id="p-timer">00:00</span><button id="p-reset" type="button">시간 초기화</button></div>'
    + '<div class="main"><div><div class="label">지금 화면</div><div class="view" id="p-current"></div></div>'
    + '<div class="col"><div><div class="label">다음 장</div><div class="view" id="p-upnext"></div></div>'
    + '<div style="display:grid;grid-template-rows:auto 1fr;min-height:0"><div class="label">메모</div><div id="p-notes"></div></div></div></div></body></html>';

  function place(box, section) {
    box.textContent = '';
    if (!section) { box.innerHTML = '<div class="empty">마지막 장입니다</div>'; return; }
    const page = section.querySelector('.page');
    if (!page) return;
    const fit = pw.document.createElement('div');
    fit.className = 'fit';
    const copy = pw.document.importNode(page, true);
    copy.querySelectorAll('[data-deck-anim-hidden],[data-deck-anim-mask]').forEach((el) => { el.removeAttribute('data-deck-anim-hidden'); el.removeAttribute('data-deck-anim-mask'); });
    copy.querySelectorAll('[contenteditable]').forEach((el) => el.removeAttribute('contenteditable'));
    fit.appendChild(copy);
    box.appendChild(fit);
    fit.style.transform = 'scale(' + box.clientWidth / 1440 + ')';
  }

  function render(force) {
    if (!pw || pw.closed) return;
    const list = slides(), i = stage.index, steps = stage.stepsRemaining || 0;
    const key = i + ':' + steps + ':' + list.length;
    if (key !== last || force) {
      last = key;
      const d = pw.document;
      d.getElementById('p-count').textContent = (i + 1) + ' / ' + list.length;
      d.getElementById('p-steps').textContent = steps ? '남은 클릭 ' + steps : '';
      place(d.getElementById('p-current'), list[i]);
      place(d.getElementById('p-upnext'), list[i + 1]);
      d.getElementById('p-notes').textContent = notesOf(list[i]) || '이 장에는 메모가 없습니다.';
    }
    const s = Math.floor((Date.now() - timerStart) / 1000);
    pw.document.getElementById('p-timer').textContent = String(Math.floor(s / 60)).padStart(2, '0') + ':' + String(s % 60).padStart(2, '0');
  }

  function toast(text) {
    const t = document.createElement('div');
    t.textContent = text;
    t.style.cssText = 'position:fixed;left:50%;top:24px;transform:translateX(-50%);z-index:2147483647;background:#222;color:#fff;padding:14px 22px;border-radius:10px;font:18px Pretendard,sans-serif;box-shadow:0 6px 24px #0006';
    document.body.appendChild(t);
    setTimeout(() => t.remove(), 5000);
  }

  // target: a same-origin window to draw into (an iframe's contentWindow); default opens a popup.
  window.deckPresenter = function deckPresenter(target) {
    if (!target && pw && !pw.closed) { pw.focus(); return pw; }
    pw = target || window.open('', 'deck-presenter-' + (document.body.dataset.documentId || ''), 'width=1280,height=780');
    if (!pw) { toast('팝업이 막혀 발표자 화면을 열 수 없습니다. 주소창의 팝업 차단 표시에서 이 파일을 허용한 뒤 S를 다시 누르세요.'); return null; }
    const d = pw.document;
    d.open(); d.write(PRESENTER); d.close();
    const style = document.querySelector('style[data-bundle="slide"]');
    if (style) d.head.appendChild(d.importNode(style, true));
    timerStart = Date.now(); last = '';
    d.getElementById('p-prev').onclick = () => stage.prev();
    d.getElementById('p-next').onclick = () => stage.next();
    d.getElementById('p-reset').onclick = () => { timerStart = Date.now(); render(); };
    d.addEventListener('keydown', (e) => {
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      if (['ArrowRight', 'ArrowDown', 'PageDown', ' '].includes(e.key)) { stage.next(); e.preventDefault(); }
      else if (['ArrowLeft', 'ArrowUp', 'PageUp'].includes(e.key)) { stage.prev(); e.preventDefault(); }
    });
    pw.addEventListener('resize', () => render(true));
    const tick = setInterval(() => { if (!pw || pw.closed) clearInterval(tick); else render(); }, 250);
    render(true);
    return pw;
  };

  stage.addEventListener('slidechange', () => render());
  window.addEventListener('keydown', (e) => {
    if (e.key !== 's' && e.key !== 'S') return;
    if (e.ctrlKey || e.metaKey || e.altKey || document.body.classList.contains('is-editing')) return;
    const t = e.composedPath ? e.composedPath()[0] : e.target;
    if (t && (t.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName))) return;
    e.preventDefault();
    window.deckPresenter();
  });
})();
