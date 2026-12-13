/* Unspeakable Vice — shared behavior (v4: grid + motion foundation)
   - Mobile menu
   - Compact header bar that slides in on scroll-up (never changes layout)
   - Reveal system: line-masked headings, grouped lists, image unveils
   - Gentle parallax (±4%) composed with the unveil via separate CSS props
   Everything degrades to fully visible content without JS or with
   prefers-reduced-motion. */
(function () {
  const root = document.documentElement;
  const reduceMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;

  /* ---------- Mobile menu sheet ----------
     Built from the page's own nav links, so the menu stays in one place in the HTML. */
  const TOURS = {
    '/tours/north-beach/':          ['01 · North Beach', '1770–1961'],
    '/tours/valley-of-the-queens/': ['02 · Tenderloin & Polk', '1945–1983'],
    '/tours/castro-on-fire/':       ['03 · The Castro', '1979–1989'],
  };
  const navLinks = [...document.querySelectorAll('.site-header .site-nav a')];
  const sheet = document.createElement('div');
  sheet.className = 'mnav'; sheet.id = 'mnav';
  sheet.setAttribute('role', 'dialog'); sheet.setAttribute('aria-modal', 'true'); sheet.setAttribute('aria-label', 'Menu');
  const titles = ['Unspeakable Vice', 'Valley of the Queens', 'Castro on Fire'];
  const tourItems = Object.entries(TOURS).map(([href, [meta, years]], index) => {
    const cur = location.pathname === href ? ' aria-current="page"' : '';
    return `<li><a href="${href}"${cur}><span class="mnav__meta"><span>${meta}</span><span>${years}</span></span><span class="mnav__name">${titles[index]}</span><span class="mnav__go" aria-hidden="true">→</span></a></li>`;
  }).join('');
  const logo = document.querySelector('.site-header .logo-lockup');
  sheet.innerHTML = `<div class="mnav__top">${logo ? logo.outerHTML : ''}<button class="mnav__close" type="button">Close</button></div>
    <nav class="mnav__primary" aria-label="Main"></nav>
    <p class="mnav__label">The walking tour trilogy</p>
    <ul class="mnav__list">${tourItems}</ul>
    <p class="mnav__foot">Questions? <a href="mailto:shawn@unspeakablevice.tours">shawn@unspeakablevice.tours</a></p>`;
  sheet.querySelector('.mnav__primary').replaceChildren(...navLinks.map(link => link.cloneNode(true)));
  document.body.append(sheet);
  let opener = null;
  function openMenu(btn) {
    opener = btn;
    sheet.classList.add('is-open'); document.body.classList.add('mnav-open');
    document.querySelectorAll('.menu-toggle, .hdr-menu').forEach(b => b.setAttribute('aria-expanded', 'true'));
    sheet.querySelector('.mnav__close').focus();
  }
  function closeMenu() {
    sheet.classList.remove('is-open'); document.body.classList.remove('mnav-open');
    document.querySelectorAll('.menu-toggle, .hdr-menu').forEach(b => b.setAttribute('aria-expanded', 'false'));
    opener?.focus();
  }
  sheet.querySelector('.mnav__close').addEventListener('click', closeMenu);
  sheet.querySelector('.mnav__primary a[href="/#tours"]')?.addEventListener('click', () => {
    if (location.pathname === '/') closeMenu();
  });
  sheet.addEventListener('keydown', e => {
    if (e.key === 'Escape') closeMenu();
    if (e.key === 'Tab') {   // keep focus inside the sheet while it's open
      const f = [...sheet.querySelectorAll('a, button')];
      if (e.shiftKey && document.activeElement === f[0]) { e.preventDefault(); f[f.length - 1].focus(); }
      else if (!e.shiftKey && document.activeElement === f[f.length - 1]) { e.preventDefault(); f[0].focus(); }
    }
  });
  document.querySelectorAll('.menu-toggle').forEach(b => {
    b.setAttribute('aria-controls', 'mnav');
    b.addEventListener('click', () => openMenu(b));
  });

  /* ---------- Tour songs ----------
     Each tour page has an <audio id="tour-song"> (an Apple Music preview clip).
     It plays when (a) the visitor arrives by choosing a tour, or (b) they turn sound on
     with the button in the lower left. Turning it off is remembered across pages.
     Browsers only allow sound after a tap or key press, so if playback is blocked on
     arrival it starts on the visitor's first tap instead. */
  const SOUND_KEY = 'uv-sound';          // 'on' | 'off' (localStorage)
  const ARRIVE_KEY = 'uv-sound-arrive';  // set when a tour link is chosen (sessionStorage)
  const store = {
    get: (k, ses) => { try { return (ses ? sessionStorage : localStorage).getItem(k); } catch (e) { return null; } },
    set: (k, v, ses) => { try { (ses ? sessionStorage : localStorage).setItem(k, v); } catch (e) {} },
    del: (k, ses) => { try { (ses ? sessionStorage : localStorage).removeItem(k); } catch (e) {} },
  };
  // Any click on a link to a tour page counts as "choosing a tour"
  document.addEventListener('click', e => {
    const a = e.target.closest('a[href^="/tours/"]');
    if (a && store.get(SOUND_KEY) !== 'off') store.set(ARRIVE_KEY, '1', true);
  });

  const song = document.getElementById('tour-song');
  if (song) {
    root.classList.add('has-sound');
    const START = parseFloat(song.dataset.start) || 0;
    const LEN = parseFloat(song.dataset.length) || 29;
    const FADE = Math.min(parseFloat(song.dataset.fade) || 3, LEN - 0.6);
    const ui = document.createElement('div');
    ui.className = 'sound';
    ui.innerHTML = `<a class="sound__credit" href="${song.dataset.link}" target="_blank" rel="noopener">${song.dataset.credit} <span aria-hidden="true">↗</span></a>
      <button class="sound__btn" type="button" aria-pressed="false" aria-label="Play the tour song">
        <svg class="sound__off" viewBox="0 0 24 24" aria-hidden="true"><path d="M4 9v6h4l5 4V5L8 9H4z" fill="currentColor"/><path d="M16.5 9.5l5 5m0-5l-5 5" stroke="currentColor" stroke-width="1.6" fill="none"/></svg>
        <span class="sound__bars" aria-hidden="true"><i></i><i></i><i></i><i></i></span>
      </button>`;
    document.body.append(ui);
    const btn = ui.querySelector('.sound__btn');

    let ctx, gain, timer, playing = false, armed = false;
    function setPlaying(on) {
      playing = on;
      ui.classList.toggle('is-playing', on);
      btn.setAttribute('aria-pressed', on);
      btn.setAttribute('aria-label', on ? 'Stop the tour song' : 'Play the tour song');
    }
    function stopSong(fadeSec = 0.6) {
      clearTimeout(timer);
      if (gain) {
        const t = ctx.currentTime;
        gain.gain.cancelScheduledValues(t); gain.gain.setValueAtTime(gain.gain.value, t); gain.gain.linearRampToValueAtTime(0, t + fadeSec);
      }
      timer = setTimeout(() => { song.pause(); setPlaying(false); }, fadeSec * 1000 + 50);
    }
    function playSong() {
      try {
        if (!ctx) {
          const AC = window.AudioContext || window.webkitAudioContext;
          ctx = new AC(); gain = ctx.createGain();
          ctx.createMediaElementSource(song).connect(gain).connect(ctx.destination);
        }
        ctx.resume();
        const t = ctx.currentTime;
        gain.gain.cancelScheduledValues(t);
        gain.gain.setValueAtTime(0, t);
        gain.gain.linearRampToValueAtTime(1, t + 0.8);
        gain.gain.setValueAtTime(1, t + LEN - FADE);
        gain.gain.exponentialRampToValueAtTime(0.001, t + LEN);   // a natural taper at the end
        gain.gain.setValueAtTime(0, t + LEN);
      } catch (e) { gain = null; }   // no Web Audio: plays without fades
      song.currentTime = START;
      setPlaying(true);
      clearTimeout(timer);
      timer = setTimeout(() => { song.pause(); setPlaying(false); }, LEN * 1000 + 100);
      const p = song.play();
      return p && p.catch ? p.catch(err => { clearTimeout(timer); setPlaying(false); throw err; }) : Promise.resolve();
    }
    song.addEventListener('ended', () => setPlaying(false));

    btn.addEventListener('click', () => {
      armed = false;   // the button takes over from the first-tap fallback
      if (playing) { stopSong(); store.set(SOUND_KEY, 'off'); }
      else { store.set(SOUND_KEY, 'on'); playSong().catch(() => {}); }
    });

    // Arrival: play if the visitor chose this tour or has sound on (and hasn't turned it off)
    const pref = store.get(SOUND_KEY);
    const arrived = store.get(ARRIVE_KEY, true) === '1';
    store.del(ARRIVE_KEY, true);
    if (pref !== 'off' && (arrived || pref === 'on')) {
      playSong().catch(() => {
        // Blocked by the browser's autoplay rules: start on the first tap or key press
        armed = true;
        const go = e => {
          if (!armed) return;
          if (e.target.closest && e.target.closest('.sound, .mnav, .menu-toggle, .hdr-menu')) return;
          ['pointerdown', 'keydown'].forEach(t => removeEventListener(t, go, true));
          armed = false;
          if (store.get(SOUND_KEY) !== 'off' && !playing) playSong().catch(() => {});
        };
        ['pointerdown', 'keydown'].forEach(t => addEventListener(t, go, true));
      });
    }
  }

  /* ---------- Compact header bar ----------
     Cloned from the page header so markup stays in one place.
     Hidden from assistive tech: the real header is still in the DOM. */
  const header = document.querySelector('.site-header');
  let bar = null;
  if (header) {
    bar = document.createElement('div');
    bar.className = 'hdr-bar';
    bar.setAttribute('aria-hidden', 'true');
    const logo = header.querySelector('.logo-lockup').cloneNode(true);
    const list = header.querySelector('.site-nav ul')?.cloneNode(true);
    bar.append(logo);
    if (list) bar.append(list);
    bar.querySelectorAll('a').forEach(a => a.setAttribute('tabindex', '-1'));
    const barMenu = document.createElement('button');
    barMenu.type = 'button'; barMenu.className = 'hdr-menu'; barMenu.textContent = 'Menu';
    barMenu.tabIndex = -1;
    barMenu.addEventListener('click', () => openMenu(barMenu));
    bar.append(barMenu);
    document.body.append(bar);
  }
  let lastY = scrollY;
  function updateBar() {
    if (!bar) return;
    const y = scrollY;
    const pastHeader = y > header.offsetHeight + 80;
    if (Math.abs(y - lastY) < 8) return;          // ignore micro-scrolls
    bar.classList.toggle('is-on', pastHeader && y < lastY);
    lastY = y;
  }

  /* ---------- Booking bar: shows once the facts-strip CTA has scrolled away ---------- */
  const bookbar = document.querySelector('.bookbar');
  const heroCta = document.querySelector('[data-hero-cta]');
  if (bookbar && heroCta && 'IntersectionObserver' in window) {
    root.classList.add('has-bookbar');
    new IntersectionObserver(([e]) => {
      bookbar.classList.toggle('is-on', !e.isIntersecting && e.boundingClientRect.top < 0);
    }).observe(heroCta);
  }

  if (reduceMotion) {
    addEventListener('scroll', updateBar, { passive: true });
    return; // everything below is decorative motion
  }

  root.classList.add('js');

  /* ---------- Line-masked headings ---------- */
  const headings = [...document.querySelectorAll('main .display, main .hook')]
    .filter(h => !h.closest('.statement--tour'));   // tour hooks use the word scrub instead
  const esc = s => s.replace(/&/g, '&amp;').replace(/</g, '&lt;');
  function splitLines(el) {
    if (!el.dataset.text) el.dataset.text = el.textContent.trim().replace(/[ \t\n\r\f]+/g, ' ');
    const words = el.dataset.text.split(' ').map(esc);
    // 1. measure: wrap each word, group by offsetTop
    el.innerHTML = words.map(w => `<span style="display:inline-block">${w}</span>`).join(' ');
    const lines = [];
    let top = null;
    [...el.children].forEach(w => {
      if (w.offsetTop !== top) { lines.push([]); top = w.offsetTop; }
      lines[lines.length - 1].push(esc(w.textContent));
    });
    // 2. rebuild as masked lines (aria-label keeps the sentence intact for screen readers)
    el.innerHTML = lines.map((l, i) =>
      `<span class="split-line" aria-hidden="true"><span style="transition-delay:${i * 80}ms">${l.join(' ')}</span></span>`
    ).join('');
    el.setAttribute('aria-label', el.dataset.text);
  }

  /* ---------- Groups ---------- */
  const groups = [...document.querySelectorAll(
    'main .def-list, main .stops, main .people, main .facts-list, main .ticket-cols, main .tour-cards, main .partner-logos, main .trilogy-nav, main .timeline, main .statement, main .section > p:not(.hook), main .intro-row'
  )];
  // .statement: its heading animates on its own, so cascade only the other children
  groups.forEach(g => {
    g.classList.add('reveal-group');
    [...g.children].forEach((c, i) => c.style.setProperty('--i', i));
  });
  document.querySelectorAll('main .statement > .hook').forEach(h => {
    h.style.opacity = 1; h.style.transform = 'none';   // statement hook uses line masks instead
  });
  // Single paragraphs are their own group; wrap their content so the cascade has a child
  document.querySelectorAll('main .section > p.reveal-group:not(.hook)').forEach(p => {
    p.innerHTML = `<span style="display:block">${p.innerHTML}</span>`;
  });

  /* ---------- Images ---------- */
  const frames = [...document.querySelectorAll('.full-photo, .hero-photo, .tour-hero__photo, .stop-fig, .pair > *, .photo-band > *, .photo-strip > *')];
  frames.forEach(f => f.classList.add('reveal-img'));

  /* ---------- Observe ---------- */
  const io = new IntersectionObserver(entries => {
    entries.forEach(e => {
      if (e.isIntersecting) { e.target.classList.add('is-in'); io.unobserve(e.target); }
    });
  }, { rootMargin: '0px 0px -10% 0px' });

  // Wait for the display faces themselves: document.fonts.ready can resolve
  // before a lazily-loaded face starts, which would measure lines in the fallback font.
  const faces = ['800 1em "American Grotesk Condensed"', '800 1em "American Grotesk Compressed"', '400 1em "American Grotesk"'];
  const fontsLoaded = Promise.all(faces.map(f => document.fonts.load(f))).catch(() => {});
  fontsLoaded.then(() => {
    headings.forEach(splitLines);
    [...headings, ...groups, ...frames].forEach(el => io.observe(el));
  });

  // Re-measure heading lines on resize (line breaks change)
  let rt;
  addEventListener('resize', () => {
    clearTimeout(rt);
    rt = setTimeout(() => headings.forEach(splitLines), 150);
  });

  /* ---------- Tour hooks: words light up as you scroll ----------
     The reader sets the pace; the sentence stays readable to screen readers via aria-label. */
  const scrubs = [...document.querySelectorAll('.statement--tour .hook')].map(el => {
    const text = el.textContent.trim().replace(/[ \t\n\r\f]+/g, ' ');
    el.setAttribute('aria-label', text);
    el.innerHTML = text.split(' ').map(w => `<span class="scrub-word" aria-hidden="true">${esc(w)}</span>`).join(' ');
    return { el, words: [...el.children] };
  });
  function scrub() {
    const vh = innerHeight;
    scrubs.forEach(({ el, words }) => {
      const r = el.getBoundingClientRect();
      // 0 when the block's top reaches 85% of the viewport; 1 when its bottom reaches 45%
      const p = Math.min(1, Math.max(0, (vh * .85 - r.top) / (r.height + vh * .4)));
      const lit = p * words.length;
      words.forEach((w, i) => { w.style.opacity = Math.max(.2, Math.min(1, lit - i + .2)); });
    });
  }

  /* ---------- Parallax: ±4% translate inside a 1.1 scale ---------- */
  const plx = frames.map(f => f.querySelector('img')).filter(Boolean);
  function parallax() {
    const vh = innerHeight;
    plx.forEach(img => {
      const r = img.parentElement.getBoundingClientRect();
      if (r.bottom < 0 || r.top > vh) return;
      const progress = (r.top + r.height / 2 - vh / 2) / vh;   // ≈ -1 … 1
      img.style.translate = `0 ${(progress * -4).toFixed(2)}%`;
    });
  }

  let ticking = false;
  addEventListener('scroll', () => {
    if (ticking) return;
    ticking = true;
    requestAnimationFrame(() => { parallax(); scrub(); updateBar(); ticking = false; });
  }, { passive: true });
  parallax();
  scrub();
})();
