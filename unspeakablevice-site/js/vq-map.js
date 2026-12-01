/* Valley of the Queens: map + timeline.
   Data: /data/vq-map.json (built by vq-map-data/build_map.py from the Google Sheet and DataSF).
   One pin per address; a pin is lit when any business there is open in the chosen year,
   and leaves a faint ring once everything there has closed. */
(function () {
  const host = document.querySelector('[data-vq-map]');
  if (!host) return;
  const NS = 'http://www.w3.org/2000/svg';
  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const el = (tag, attrs = {}, parent) => {
    const n = document.createElementNS(NS, tag);
    for (const k in attrs) n.setAttribute(k, attrs[k]);
    if (parent) parent.append(n);
    return n;
  };
  const yrs = t => {
    const f = (t.fa ? 'c. ' : '') + t.f;
    const c = t.today ? 'today' : (t.ca ? 'c. ' : '') + t.c;
    return t.f === t.c && !t.today ? f : `${f}–${c}`;
  };
  const esc = s => s.replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

  fetch(host.dataset.vqMap).then(r => r.json()).then(build).catch(() => {
    host.querySelector('.vqmap__map').textContent = 'The map could not load.';
  });

  function build(D) {
    const mapBox = host.querySelector('.vqmap__map');
    // Desktop draws the tall view; phones draw a wider, square bird's-eye view of the same map
    const phone = matchMedia('(max-width: 820px)');
    let V = null, k = 1, cx = 0, cy = 0, zoom = null;
    const svg = el('svg', { class: 'vqmap__svg', role: 'img',
      'aria-label': host.dataset.vqLabel || 'Map of queer bars and businesses, by year' });
    mapBox.replaceChildren(svg);
    const world = el('g', {}, svg);
    el('path', { d: D.minor, class: 'vqmap__minor' }, world);
    el('path', { d: D.major, class: 'vqmap__major' }, world);
    const lab = el('g', { class: 'vqmap__labels', 'aria-hidden': 'true' }, world);
    // North arrow: the map is turned 9° so the street grid sits square
    const na = el('g', { class: 'vqmap__north', 'aria-hidden': 'true' }, svg);
    el('path', { d: 'M0,-18 L7,8 L0,3 L-7,8 Z' }, na);
    const nt = el('text', { y: 26 }, na); nt.textContent = 'N';

    const pinLayer = el('g', { class: 'vqmap__pins' }, world);
    const pins = D.places.map(p => {
      const g = el('g', { class: 'pin', tabindex: '0', role: 'button' }, pinLayer);
      el('circle', { r: 16, class: 'pin__hit' }, g);
      el('circle', { r: 13, class: 'pin__ring' }, g);
      el('circle', { r: 6, class: 'pin__dot' }, g);
      el('path', { d: 'M-7,-7 L9,0 L-7,7 Z', class: 'pin__arrow' }, g);   // shown when the place is off this view
      return { p, g };
    });

    function setView() {
      V = D.views[phone.matches ? 'square' : 'tall'];
      const [vx, vy, vw, vh] = V;
      host.style.setProperty('--map-ratio', vw / vh);
      lab.replaceChildren();
      D.hoods.forEach(h => { const t = el('text', { x: h.x, y: h.y, class: 'vqmap__hood', 'text-anchor': h.a || 'middle' }, lab); t.textContent = h.s; });
      D.labels[phone.matches ? 'square' : 'tall'].forEach(l => {
        const t = el('text', { x: l.x, y: l.y, class: 'vqmap__street', transform: l.r ? `rotate(${l.r} ${l.x} ${l.y})` : '' }, lab);
        t.textContent = l.s;
      });
      na.setAttribute('transform', `translate(${vx + vw - 40} ${vy + 44}) rotate(${-D.rot})`);
      // Places outside this view sit on its edge as an arrow pointing their way
      const m = 16, cxv = vx + vw / 2, cyv = vy + vh / 2;
      pins.forEach(({ p, g }) => {
        const out = p.x < vx || p.x > vx + vw || p.y < vy || p.y > vy + vh;
        let x = p.x, y = p.y;
        if (out) {
          x = Math.min(Math.max(x, vx + m), vx + vw - m); y = Math.min(Math.max(y, vy + m), vy + vh - m);
          if (y > vy + vh - 110 && x > vx + vw - 80) x = vx + vw - 80;   // keep clear of the zoom buttons
          g.querySelector('.pin__arrow').setAttribute('transform', `rotate(${Math.atan2(p.y - cyv, p.x - cxv) * 180 / Math.PI})`);
        }
        g.classList.toggle('pin--edge', out);
        g.setAttribute('transform', `translate(${x} ${y})`);
      });
      k = 1; cx = vx + vw / 2; cy = vy + vh / 2;
      if (typeof apply === 'function' && zoom) apply();
    }
    const evs = D.events.map(e => {
      const g = el('g', { class: 'pin pin--event', transform: `translate(${e.x} ${e.y})`, tabindex: '0', role: 'button' }, pinLayer);
      el('circle', { r: 16, class: 'pin__pulse' }, g);
      el('path', { d: 'M0,-9 L2.6,-2.6 L9,0 L2.6,2.6 L0,9 L-2.6,2.6 L-9,0 L-2.6,-2.6 Z', class: 'pin__dot' }, g);
      return { e, g };
    });

    /* ---- Panel ---- */
    const panel = host.querySelector('.vqmap__panel');
    panel.innerHTML = `
      <div class="vqmap__dock">
      <div class="vqmap__ctrl">
        <div class="vqmap__readout"><span class="vqmap__year">${D.start}</span><span class="vqmap__count" aria-live="polite"></span></div>
        <div class="vqmap__slide">
          <button class="vqmap__play" type="button" aria-label="Play through the years">Play</button>
          <div class="vqmap__track">
            <div class="vqmap__histwrap" aria-hidden="true">
              ${(D.marks || []).map(m => m.at
                ? `<span class="vqmap__mark vqmap__mark--line${m.side === 'right' ? ' vqmap__mark--right' : ''}" data-at="${m.at}"><span>${esc(m.label)}</span></span>`
                : `<span class="vqmap__mark vqmap__mark--band" data-from="${m.from}" data-to="${m.to}"><span>${esc(m.label)}</span></span>`).join('')}
              <svg class="vqmap__hist" preserveAspectRatio="none"></svg>
            </div>
            <input class="vqmap__range" type="range" min="${D.min}" max="${D.max}" step="1" value="${D.start}" aria-label="Year">
            <div class="vqmap__ticks" aria-hidden="true">${D.ticks.map(t => `<span>${t >= D.today ? 'Today' : t}</span>`).join('')}</div>
          </div>
        </div>
      </div>
      <div class="vqmap__detail" aria-live="polite"><p class="vqmap__hint">Tap or hover a pin to see who was there.</p></div>
      </div>
      <p class="vqmap__legend"><span class="lg lg--on"></span>Open that year <span class="lg lg--ghost"></span>Closed by then <span class="lg lg--event"></span>Event</p>
      <div class="vqmap__list"><button class="vqmap__toggle" type="button" aria-expanded="false" aria-controls="vqmap-open"></button><ul id="vqmap-open" hidden></ul></div>`;
    const $ = s => panel.querySelector(s);
    const range = $('.vqmap__range'), yearEl = $('.vqmap__year'), countEl = $('.vqmap__count');
    const play = $('.vqmap__play'), detail = $('.vqmap__detail'), list = $('.vqmap__list');

    // Ticks sit at their true position on the slider
    const tickPos = y => ((y - D.min) / (D.max - D.min) * 100) + '%';
    panel.querySelectorAll('.vqmap__ticks span').forEach((s, i) => { s.style.left = tickPos(D.ticks[i]); });
    // Context marks on the histogram: a moment (data-at) or a period (data-from/to)
    panel.querySelectorAll('.vqmap__mark').forEach(m => {
      if (m.dataset.at) { m.style.left = tickPos(+m.dataset.at); return; }
      const half = 50 / (D.max - D.min);  // half a year, in %
      m.style.left = `calc(${tickPos(+m.dataset.from)} - ${half}%)`;
      m.style.width = `${(+m.dataset.to - +m.dataset.from + 1) / (D.max - D.min) * 100}%`;
    });
    // Labels that would collide (narrow screens) get stacked: the later one rises a row
    const histwrap = panel.querySelector('.vqmap__histwrap'), ROW = 14;
    let stackedAt = 0;
    const stackMarks = () => {
      const w = histwrap.clientWidth; if (!w || w === stackedAt) return; stackedAt = w;
      const ms = [...panel.querySelectorAll('.vqmap__mark')];
      ms.forEach(m => { m.style.top = ''; }); histwrap.style.paddingTop = '';
      const placed = [], up = new Set();
      ms.map(m => ({ m, r: m.firstElementChild.getBoundingClientRect() }))
        .sort((a, b) => a.r.left - b.r.left)
        .forEach(({ m, r }) => {
          if (placed.some(o => r.left < o.right + 6 && o.left < r.right + 6)) up.add(m); else placed.push(r);
        });
      if (!up.size) return;
      histwrap.style.paddingTop = parseFloat(getComputedStyle(histwrap).paddingTop) + ROW + 'px';
      ms.forEach(m => { if (!up.has(m)) m.style.top = parseFloat(getComputedStyle(m).top) + ROW + 'px'; });
    };
    stackMarks();
    if (document.fonts) document.fonts.ready.then(() => { stackedAt = 0; stackMarks(); });
    if (window.ResizeObserver) new ResizeObserver(stackMarks).observe(histwrap);

    // Histogram: places open per year
    const counts = [];
    for (let y = D.min; y <= D.max; y++) counts.push(D.places.reduce((n, p) => n + p.t.filter(t => t.f <= y && y <= t.c).length, 0));
    const peak = Math.max(...counts), hist = $('.vqmap__hist');
    hist.setAttribute('viewBox', `0 0 ${counts.length - 1} ${peak}`);
    const bars = counts.map((c, i) => el('rect', { x: i - .38, y: peak - c, width: .76, height: c }, hist));

    let year = D.start, selected = null;
    const openAt = (p, y) => p.t.filter(t => t.f <= y && y <= t.c);
    const lastBefore = (p, y) => p.t.filter(t => t.c < y).sort((a, b) => a.c - b.c).pop();
    const firstAfter = (p, y) => p.t.filter(t => t.f > y).sort((a, b) => a.f - b.f)[0];

    function render() {
      yearEl.textContent = year >= D.today ? 'Today' : year;
      let n = 0; const names = [];
      pins.forEach(({ p, g }) => {
        const on = openAt(p, year);
        const ghost = !on.length && p.t.some(t => t.c < year);
        g.classList.toggle('is-on', on.length > 0);
        g.classList.toggle('is-ghost', ghost);
        g.classList.toggle('is-multi', on.length > 1);
        on.forEach(t => names.push([t.n, p.a, pins.findIndex(x => x.p === p)])); n += on.length;
        g.setAttribute('aria-label', `${p.a}: ${on.length ? on.map(t => t.n).join(' and ') + ' open in ' + year : ghost ? 'formerly ' + lastBefore(p, year).n + ', closed ' + yrs(lastBefore(p, year)).split('–').pop() : ''}`);
        g.setAttribute('aria-hidden', on.length || ghost ? 'false' : 'true');
        if (!on.length && !ghost) g.setAttribute('tabindex', '-1'); else g.setAttribute('tabindex', '0');
      });
      evs.forEach(({ e, g }) => {
        const on = Math.abs(year - e.year) <= 0;
        g.classList.toggle('is-on', on);
        g.setAttribute('tabindex', on ? '0' : '-1');
        g.setAttribute('aria-label', `${e.year}: ${e.note}, ${e.name}`);
      });
      bars.forEach((b, i) => b.classList.toggle('is-now', D.min + i === year));
      countEl.textContent = `${n} ${n === 1 ? 'place' : 'places'} open`;
      list.querySelector('.vqmap__toggle').textContent = `List all ${names.length} open in ${year >= D.today ? 'today' : year}`;
      list.querySelector('ul').innerHTML = names.sort((a, b) => a[0].localeCompare(b[0]))
        .map(([nm, a, i]) => `<li><button type="button" data-i="${i}"><span>${esc(nm)}</span><span>${esc(a)}</span></button></li>`).join('');
      if (selected) show(selected);
    }

    function show(item) {
      selected = item;
      pins.forEach(({ g }) => g.classList.toggle('is-sel', g === item.g));
      evs.forEach(({ g }) => g.classList.toggle('is-sel', g === item.g));
      if (item.e) {
        detail.innerHTML = `<p class="vqmap__addr">${esc(item.e.addr)} · ${item.e.year}</p><h3>${esc(item.e.name)}</h3><p>${esc(item.e.note)}.</p>`;
        return;
      }
      const p = item.p, on = openAt(p, year);
      detail.innerHTML = `<p class="vqmap__addr">${esc(p.a)} · ${esc(p.h)}</p>` +
        (on.length ? `<h3>${on.map(t => esc(t.n)).join(' <span>&amp;</span> ')}</h3>`
          : lastBefore(p, year) ? `<h3 class="is-closed">Formerly ${esc(lastBefore(p, year).n)}, ${yrs(lastBefore(p, year)).split('–').pop()}</h3>`
          : `<h3 class="is-closed">${esc(firstAfter(p, year).n)} opens ${firstAfter(p, year).fa ? 'c.\u00a0' : ''}${firstAfter(p, year).f}</h3>`) +
        `<ol class="vqmap__hist-list">${p.t.map(t => `<li class="${on.includes(t) ? 'is-now' : ''}"><span>${esc(t.n)}</span><span>${yrs(t)}</span></li>`).join('')}</ol>`;
    }

    [...pins, ...evs].forEach(item => {
      item.g.addEventListener('pointerenter', e => { if (e.pointerType === 'mouse') show(item); });
      item.g.addEventListener('click', () => show(item));
      item.g.addEventListener('focus', () => show(item));
      item.g.addEventListener('keydown', e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); show(item); } });
    });

    range.addEventListener('input', () => { year = +range.value; render(); });

    // List ↔ map: hovering or focusing a row lights its pin; choosing it shows the details
    const ul = list.querySelector('ul'), toggle = list.querySelector('.vqmap__toggle');
    toggle.addEventListener('click', () => {
      const open = toggle.getAttribute('aria-expanded') !== 'true';
      toggle.setAttribute('aria-expanded', open); ul.hidden = !open; list.classList.toggle('is-open', open);
    });
    const hl = (i, on) => pins[i] && pins[i].g.classList.toggle('is-hl', on);
    ul.addEventListener('pointerover', e => { const b = e.target.closest('button'); if (b) hl(+b.dataset.i, true); });
    ul.addEventListener('pointerout', e => { const b = e.target.closest('button'); if (b) hl(+b.dataset.i, false); });
    ul.addEventListener('focusin', e => { const b = e.target.closest('button'); if (b) hl(+b.dataset.i, true); });
    ul.addEventListener('focusout', e => { const b = e.target.closest('button'); if (b) hl(+b.dataset.i, false); });
    ul.addEventListener('click', e => { const b = e.target.closest('button'); if (b) show(pins[+b.dataset.i]); });

    let timer = null;
    function stop() { clearInterval(timer); timer = null; play.textContent = 'Play'; play.setAttribute('aria-label', 'Play through the years'); }
    play.addEventListener('click', () => {
      if (timer) return stop();
      if (year >= D.max) year = D.min;
      play.textContent = 'Pause'; play.setAttribute('aria-label', 'Pause');
      timer = setInterval(() => {
        year++; range.value = year; render();
        if (year >= D.max) stop();
      }, reduce ? 600 : 320);
    });
    range.addEventListener('pointerdown', stop);

    /* ---- Zoom + pan (buttons, pinch, drag when zoomed). Page scroll stays free at 1×. ---- */
    zoom = document.createElement('div');
    zoom.className = 'vqmap__zoom';
    zoom.innerHTML = '<button type="button" aria-label="Zoom in">+</button><button type="button" aria-label="Zoom out">−</button>';
    mapBox.append(zoom);
    function apply() {
      k = Math.min(Math.max(k, 1), 5);
      const [bx, by, bw, bh] = V, vw = bw / k, vh = bh / k;
      cx = Math.min(Math.max(cx, bx + vw / 2), bx + bw - vw / 2); cy = Math.min(Math.max(cy, by + vh / 2), by + bh - vh / 2);
      svg.setAttribute('viewBox', `${cx - vw / 2} ${cy - vh / 2} ${vw} ${vh}`);
      svg.style.setProperty('--k', k);
      svg.classList.toggle('is-zoomed', k > 1);
      zoom.children[1].disabled = k <= 1;
    }
    zoom.children[0].addEventListener('click', () => { k *= 1.6; apply(); });
    zoom.children[1].addEventListener('click', () => { k /= 1.6; apply(); });
    const pts = new Map(); let last = null;
    const toUnits = () => V[2] / k / svg.getBoundingClientRect().width;
    svg.addEventListener('pointerdown', e => { pts.set(e.pointerId, [e.clientX, e.clientY]); if (k > 1 || pts.size > 1) svg.setPointerCapture(e.pointerId); });
    svg.addEventListener('pointermove', e => {
      if (!pts.has(e.pointerId)) return;
      const prev = pts.get(e.pointerId); pts.set(e.pointerId, [e.clientX, e.clientY]);
      if (pts.size === 2) {
        const [a, b] = [...pts.values()], d = Math.hypot(a[0] - b[0], a[1] - b[1]);
        if (last) { k *= d / last; apply(); }
        last = d;
      } else if (k > 1) {
        const u = toUnits(); cx -= (e.clientX - prev[0]) * u; cy -= (e.clientY - prev[1]) * u; apply();
      }
    });
    const up = e => { pts.delete(e.pointerId); if (pts.size < 2) last = null; };
    svg.addEventListener('pointerup', up); svg.addEventListener('pointercancel', up);

    setView(); render();
    phone.addEventListener('change', setView);
  }
})();
