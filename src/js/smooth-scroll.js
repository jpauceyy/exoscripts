/** Lenis smooth scrolling (fine-pointer devices only), header state and in-page anchors. */
import Lenis from 'lenis';
import { gsap } from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';

export function createSmoothScroll() {
  if (!window.matchMedia('(hover: hover) and (pointer: fine)').matches) return null;
  const lenis = new Lenis({ lerp: 0.11, smoothWheel: true, wheelMultiplier: 0.9, autoRaf: false });
  lenis.on('scroll', ScrollTrigger.update);
  gsap.ticker.add((time) => lenis.raf(time * 1000));
  gsap.ticker.lagSmoothing(0);
  return lenis;
}

/** Scroll position for an element, honouring pinned ScrollTriggers. */
function scrollTargetFor(el) {
  const trigger = ScrollTrigger.getAll().find((t) => t.trigger === el || t.pin === el);
  return trigger ? trigger.start : el.getBoundingClientRect().top + window.scrollY;
}

export function initHeaderAndAnchors({ lenis }) {
  const header = document.querySelector('[data-header]');
  if (header) {
    ScrollTrigger.create({
      start: 24,
      end: 'max',
      onToggle: (self) => header.classList.toggle('is-scrolled', self.isActive),
    });
  }

  document.addEventListener('click', (event) => {
    const link = event.target.closest('a[href*="#"]');
    if (!link) return;
    const url = new URL(link.href, location.href);
    if (url.pathname !== location.pathname || url.hash.length < 2) return;
    const target = document.getElementById(decodeURIComponent(url.hash.slice(1)));
    if (!target) return;

    event.preventDefault();
    const top = scrollTargetFor(target);
    if (lenis) lenis.scrollTo(top, { duration: 1.4 });
    else window.scrollTo({ top, behavior: 'auto' });
    history.replaceState(null, '', url.hash);
    if (!target.hasAttribute('tabindex')) target.setAttribute('tabindex', '-1');
    target.focus({ preventScroll: true });
  });
}
