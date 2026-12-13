/** Scroll-pinned sections: the XIM MATRIX experience, stacking script rows, and the footer bar. */
import { gsap } from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import { TIMING } from './scenes.js';

function initExperience(section) {
  const panels = [...section.querySelectorAll('[data-exp-panel]')];
  const fill = section.querySelector('.exp-progress__fill');
  const mm = gsap.matchMedia();

  mm.add(
    {
      portrait: '(max-width: 767px), (max-aspect-ratio: 9/10)',
      landscape: '(min-width: 768px) and (min-aspect-ratio: 9/10)',
    },
    (context) => {
      const pinVh = context.conditions.portrait ? TIMING.pinVh.mobile : TIMING.pinVh.desktop;
      const timeline = gsap.timeline({
        defaults: { ease: 'none' },
        scrollTrigger: {
          id: 'exo-experience',
          trigger: section,
          start: 'top top',
          end: () => `+=${window.innerHeight * pinVh}`,
          pin: true,
          scrub: true,
          anticipatePin: 1,
          invalidateOnRefresh: true,
          onUpdate: (self) => {
            const progress = self.progress.toFixed(3);
            fill?.style.setProperty('--exp-p', progress);
            section.style.setProperty('--exp-p', progress);
          },
        },
      });

      panels.forEach((panel, index) => {
        const [inStart, inEnd, outStart, outEnd] = TIMING.text[index] || [];
        const copy = panel.querySelectorAll('.exp-panel__index, .exp-panel__title, .exp-panel__caption');

        timeline.set(panel, { autoAlpha: 1 }, inStart);
        timeline.fromTo(
          copy,
          { autoAlpha: 0, y: 36 },
          { autoAlpha: 1, y: 0, duration: inEnd - inStart, stagger: (inEnd - inStart) * 0.25, ease: 'power2.out' },
          inStart,
        );
        if (outStart != null) {
          timeline.to(
            copy,
            { autoAlpha: 0, y: -28, duration: outEnd - outStart, stagger: (outEnd - outStart) * 0.15, ease: 'power2.in' },
            outStart,
          );
          timeline.set(panel, { autoAlpha: 0 }, outEnd);
        }
      });
      timeline.set({}, {}, 1); // pad timeline to a full 0–1 range
    },
  );

  return mm;
}

function initScriptStack(list) {
  const items = [...list.children];
  items.forEach((item, index) => {
    const next = items[index + 1];
    const row = item.querySelector('.script-row');
    if (!next || !row) return;
    ScrollTrigger.create({
      trigger: next,
      start: 'top bottom',
      end: () => `top ${parseFloat(getComputedStyle(next).top) || 0}px`,
      invalidateOnRefresh: true,
      onUpdate: (self) => row.style.setProperty('--stack', self.progress.toFixed(3)),
      onLeaveBack: () => row.style.setProperty('--stack', '0'),
    });
  });
}

function initFooterBar(footer, bar) {
  const [from, to] = TIMING.footer.bar;
  const range = () => {
    const vh = window.innerHeight;
    const start = footer.getBoundingClientRect().top + window.scrollY - TIMING.footer.startVh * vh;
    const end = Math.max(start + 1, document.documentElement.scrollHeight - vh);
    return [start + (end - start) * from, start + (end - start) * to];
  };

  ScrollTrigger.create({
    trigger: footer,
    start: () => range()[0],
    end: () => range()[1],
    invalidateOnRefresh: true,
    onUpdate: (self) => footer.style.setProperty('--footer-bar', self.progress.toFixed(3)),
    onLeave: () => footer.style.setProperty('--footer-bar', '1'),
    onLeaveBack: () => footer.style.setProperty('--footer-bar', '0'),
  });

  // Keyboard users tabbing into the footer must be able to reach it.
  bar.addEventListener('focusin', () => {
    footer.style.setProperty('--footer-bar', '1');
    const max = document.documentElement.scrollHeight - window.innerHeight;
    if (window.scrollY < max - 2) {
      if (window.__exo?.lenis) window.__exo.lenis.scrollTo(max);
      else window.scrollTo(0, max);
    }
  });
}

export function initPins({ motion }) {
  const html = document.documentElement;
  const is3d = () => html.classList.contains('exo-3d');
  let experienceMatchMedia = null;

  const experience = document.querySelector('.experience');
  if (experience && motion && is3d()) experienceMatchMedia = initExperience(experience);

  const stack = document.querySelector('[data-script-stack]');
  if (stack && motion) initScriptStack(stack);

  const footer = document.querySelector('.site-footer--3d');
  const bar = footer?.querySelector('[data-footer-bar]');
  if (footer && bar && motion && is3d()) initFooterBar(footer, bar);

  return {
    revertExperience() {
      experienceMatchMedia?.revert();
      experienceMatchMedia = null;
    },
  };
}
