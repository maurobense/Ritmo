const preferenceKey = 'ritmo.visual-motion';
const reduced = matchMedia('(prefers-reduced-motion: reduce)');
const motion = new EventTarget();
let paused = false;
try { paused = localStorage.getItem(preferenceKey) === 'paused'; } catch { /* Optional setting. */ }

function syncControls(root) {
  for (const control of root.querySelectorAll('[data-action="motion"]')) {
    control.disabled = reduced.matches;
    control.setAttribute('aria-pressed', String(motion.matches));
  }
}

function updatePreference() {
  motion.matches = paused || reduced.matches;
  document.documentElement.dataset.motion = motion.matches ? 'off' : 'on';
  syncControls(document);
  motion.dispatchEvent(new Event('change'));
}

reduced.addEventListener('change', updatePreference);
updatePreference();

export function toggleMotion() {
  paused = !paused;
  try { localStorage.setItem(preferenceKey, paused ? 'paused' : 'active'); } catch { /* Session only. */ }
  updatePreference();
}

let clear = () => {};
const previous = new Map();
let previousDay;
const numberFormat = new Intl.NumberFormat('es-UY', { maximumFractionDigits: 0 });

export function animateView(content, day, pageChanged) {
  clear();
  syncControls(content);
  if (day !== previousDay) previous.clear();
  previousDay = day;

  const frames = new Set();
  const animations = [];
  const disposers = [];
  let alive = true;
  if (pageChanged && !motion.matches) {
    const heading = content.firstElementChild;
    if (heading) animations.push(heading.animate(
      [{ opacity: .72, transform: 'translateY(6px)' }, { opacity: 1, transform: 'none' }],
      { duration: 230, easing: 'ease-out' }));
  }
  for (const metric of content.querySelectorAll('[data-animated-metric]')) {
    const key = metric.dataset.animatedMetric;
    const number = Number(metric.dataset.value);
    const from = previous.get(key);
    previous.set(key, number);
    if (from == null || from === number || motion.matches) continue;
    if (metric.hasAttribute('data-animated-ring')) {
      animations.push(metric.animate([{ '--pct': `${from}%` }, { '--pct': `${number}%` }],
        { duration: 420, easing: 'ease-out' }));
      continue;
    }
    const start = performance.now();
    let frame;
    const update = time => {
      frames.delete(frame);
      const fraction = motion.matches ? 1 : Math.min(1, (time - start) / 320);
      metric.textContent = numberFormat.format(from + (number - from) * (1 - (1-fraction)**3));
      if (fraction < 1) {
        frame = requestAnimationFrame(update);
        frames.add(frame);
      }
    };
    frame = requestAnimationFrame(update);
    frames.add(frame);
  }
  for (const track of content.querySelectorAll('.track span[data-macro-key]')) {
    const key = track.dataset.macroKey;
    const value = track.style.getPropertyValue('--progress');
    const from = previous.get(key);
    previous.set(key, value);
    if (from && from !== value && !motion.matches) {
      animations.push(track.animate([{ width: from }, { width: value }], { duration: 380, easing: 'ease-out' }));
    }
  }

  const observer = new IntersectionObserver(entries => {
    for (const { target, isIntersecting } of entries) {
      target.classList.toggle('is-visible', isIntersecting);
      if (!isIntersecting || target.dataset.object !== 'apple' || target.dataset.appleStarted) continue;
      target.dataset.appleStarted = 'true';
      void import('./apple.js?v=54').then(({ animateApple }) => {
        if (alive && target.isConnected) disposers.push(animateApple(target, motion));
      }).catch(() => { /* Keep the static object. */ });
    }
  });
  for (const object of content.querySelectorAll('[data-object], .day-pulse')) observer.observe(object);
  clear = () => {
    alive = false;
    observer.disconnect();
    for (const frame of frames) cancelAnimationFrame(frame);
    for (const animation of animations) animation.cancel();
    for (const dispose of disposers) dispose();
  };
}
