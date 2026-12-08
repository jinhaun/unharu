(function () {
  const banner = document.querySelector('.topbar');
  const fontMenu = document.getElementById('font-menu');
  const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
  const storageKey = 'unharu-canal-motion' + (typeof IS_TEST_MODE !== 'undefined' && IS_TEST_MODE ? '-test' : '');
  let enabled = true;
  try { enabled = localStorage.getItem(storageKey) !== 'off'; } catch {}

  const overlay = document.createElement('div');
  overlay.className = 'canal-motion';
  overlay.setAttribute('aria-hidden', 'true');
  const rain = document.createElement('div');
  rain.className = 'canal-rain';
  for (let index = 0; index < 17; index++) {
    const drop = document.createElement('span');
    drop.className = 'canal-rain-drop';
    drop.style.setProperty('--rain-x', `${28 + index * 4.4}%`);
    drop.style.setProperty('--rain-speed', `${0.72 + (index % 5) * 0.11}s`);
    drop.style.setProperty('--rain-delay', `${-((index * 7) % 19) / 19}s`);
    rain.append(drop);
  }
  const particles = [
    [49, 1.15, 9, -1, '42px', 14], [70, .72, 12, -8, '-31px', 22], [85, 1, 10, -4, '29px', 11],
    [39, .8, 13, -9, '53px', 7], [59, .66, 11, -3, '-36px', 17], [94, 1.24, 8, -5, '-46px', 9],
    [76, .9, 14, -11, '38px', 6], [53, .62, 16, -5, '32px', 21], [91, .84, 12, -7, '-26px', 12],
  ];
  for (const [x, scale, tempo, delay, drift, waterline] of particles) {
    const particle = document.createElement('span');
    particle.className = 'canal-particle';
    particle.style.setProperty('--x', `${x}%`);
    particle.style.setProperty('--scale', scale);
    particle.style.setProperty('--tempo', `${tempo}s`);
    particle.style.setProperty('--delay', `${delay}s`);
    particle.style.setProperty('--drift', drift);
    particle.style.setProperty('--waterline', `${waterline}%`);
    overlay.append(particle);
  }
  overlay.append(rain);
  banner.prepend(overlay);

  const toggle = document.createElement('button');
  toggle.type = 'button';
  toggle.id = 'canal-motion-toggle';
  fontMenu.after(toggle);

  function refresh() {
    overlay.hidden = !enabled || reducedMotion.matches;
    toggle.hidden = reducedMotion.matches;
    toggle.textContent = enabled ? '배경 움직임 끄기' : '배경 움직임 켜기';
  }

  toggle.addEventListener('click', () => {
    enabled = !enabled;
    try { localStorage.setItem(storageKey, enabled ? 'on' : 'off'); } catch {}
    refresh();
  });
  reducedMotion.addEventListener('change', refresh);
  refresh();

  if ('IntersectionObserver' in window) {
    const observer = new IntersectionObserver(([entry]) => {
      overlay.classList.toggle('canal-motion-away', !entry.isIntersecting);
    });
    observer.observe(banner);
  }
})();
