/** Scroll-snap feature carousel: buttons, keyboard, drag (mouse), horizontal wheel and progress bar. */
export function initSliders() {
  document.querySelectorAll('[data-slider]').forEach((slider) => {
    const track = slider.querySelector('[data-slider-track]');
    const section = slider.closest('section') || slider;
    const prev = section.querySelector('[data-slider-prev]');
    const next = section.querySelector('[data-slider-next]');
    const progress = section.querySelector('.features__progress');
    if (!track) return;

    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const behavior = reduced ? 'auto' : 'smooth';

    /** Scroll offsets of each slide, clamped to the track's max scroll. */
    const stops = () => {
      const slides = [...track.children];
      const max = track.scrollWidth - track.clientWidth;
      return slides.map((slide) => Math.min(slide.offsetLeft - slides[0].offsetLeft, max));
    };

    const step = (direction) => {
      const x = track.scrollLeft;
      const all = stops();
      const target = direction > 0 ? all.find((s) => s > x + 4) : [...all].reverse().find((s) => s < x - 4);
      if (target !== undefined) track.scrollTo({ left: target, behavior });
    };

    const update = () => {
      const max = track.scrollWidth - track.clientWidth;
      const position = max > 0 ? track.scrollLeft / max : 0;
      const visible = Math.min(1, track.clientWidth / track.scrollWidth);
      if (progress) {
        progress.style.setProperty('--fp', position.toFixed(4));
        progress.style.setProperty('--fw', `${(visible * 100).toFixed(2)}%`);
        progress.style.setProperty('--fw-ratio', visible.toFixed(4));
      }
      if (prev) prev.disabled = track.scrollLeft <= 2;
      if (next) next.disabled = track.scrollLeft >= max - 2;
    };

    prev?.addEventListener('click', () => step(-1));
    next?.addEventListener('click', () => step(1));
    track.addEventListener('keydown', (event) => {
      if (event.key === 'ArrowRight') {
        event.preventDefault();
        step(1);
      }
      if (event.key === 'ArrowLeft') {
        event.preventDefault();
        step(-1);
      }
    });
    track.addEventListener('scroll', update, { passive: true });
    new ResizeObserver(update).observe(track);

    // Horizontal trackpad swipes advance one slide at a time.
    let wheelLocked = false;
    let wheelTimer = 0;
    track.addEventListener(
      'wheel',
      (event) => {
        if (Math.abs(event.deltaX) <= Math.abs(event.deltaY)) return;
        event.preventDefault();
        clearTimeout(wheelTimer);
        wheelTimer = setTimeout(() => {
          wheelLocked = false;
        }, 240);
        if (wheelLocked || Math.abs(event.deltaX) < 4) return;
        wheelLocked = true;
        step(event.deltaX > 0 ? 1 : -1);
      },
      { passive: false },
    );

    // Mouse drag.
    let dragging = false;
    let moved = false;
    let startX = 0;
    let startScroll = 0;
    let startIndex = 0;
    let lastDelta = 0;

    const nearest = (x) => {
      const all = stops();
      return all.reduce((best, stop, i) => (Math.abs(stop - x) < Math.abs(all[best] - x) ? i : best), 0);
    };

    track.addEventListener('pointerdown', (event) => {
      if (event.pointerType !== 'mouse' || event.button !== 0) return;
      dragging = true;
      moved = false;
      startX = event.clientX;
      startScroll = track.scrollLeft;
      startIndex = nearest(startScroll);
      lastDelta = 0;
    });
    window.addEventListener('pointermove', (event) => {
      if (!dragging) return;
      const delta = event.clientX - startX;
      lastDelta = delta;
      if (Math.abs(delta) > 4) {
        moved = true;
        track.classList.add('is-dragging');
      }
      track.scrollLeft = startScroll - delta;
    });
    window.addEventListener('pointerup', () => {
      if (!dragging) return;
      dragging = false;
      if (!moved) return;
      const all = stops();
      let index = startIndex;
      if (lastDelta < -40) index = Math.min(startIndex + 1, all.length - 1);
      else if (lastDelta > 40) index = Math.max(startIndex - 1, 0);
      track.scrollTo({ left: all[index], behavior });
      const release = () => track.classList.remove('is-dragging');
      if ('onscrollend' in window) track.addEventListener('scrollend', release, { once: true });
      else setTimeout(release, 600);
      setTimeout(release, 1200);
    });
    // Swallow the click that ends a drag.
    track.addEventListener(
      'click',
      (event) => {
        if (moved) {
          event.preventDefault();
          event.stopPropagation();
          moved = false;
        }
      },
      true,
    );

    update();
  });
}
