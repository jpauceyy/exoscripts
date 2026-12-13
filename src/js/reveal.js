/** Text splitting, scroll reveals and parallax chips. */
import { gsap } from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';

const EASE = 'expo.out';

/** Wrap each word in a masked span; returns the inner spans to animate. */
function splitWords(el) {
  if (el.dataset.splitDone) return [];
  el.dataset.splitDone = '1';
  el.setAttribute('aria-label', el.textContent.replace(/\s+/g, ' ').trim());

  const inners = [];
  const walk = (node, parent) => {
    if (node.nodeType === Node.TEXT_NODE) {
      const fragment = document.createDocumentFragment();
      node.textContent.split(/(\s+)/).forEach((part) => {
        if (!part) return;
        if (/^\s+$/.test(part)) {
          fragment.append(document.createTextNode(' '));
          return;
        }
        const word = document.createElement('span');
        word.className = 'split-word';
        word.setAttribute('aria-hidden', 'true');
        const inner = document.createElement('span');
        inner.className = 'split-word__inner';
        inner.textContent = part;
        word.append(inner);
        fragment.append(word);
        inners.push(inner);
      });
      parent.replaceChild(fragment, node);
    } else if (node.nodeType === Node.ELEMENT_NODE) {
      [...node.childNodes].forEach((child) => walk(child, node));
      node.setAttribute('aria-hidden', 'true');
    }
  };
  [...el.childNodes].forEach((child) => walk(child, el));
  return inners;
}

export function initReveals({ motion }) {
  if (!motion) return;

  document.querySelectorAll('[data-split]:not([data-split="intro"])').forEach((el) => {
    if (el.closest('[data-exp-panel]') || el.closest('.hero')) return;
    const words = splitWords(el);
    gsap.set(words, { yPercent: 110 });
    ScrollTrigger.create({
      trigger: el,
      start: 'top 85%',
      once: true,
      onEnter: () => gsap.to(words, { yPercent: 0, duration: 1.1, ease: EASE, stagger: 0.05 }),
    });
  });

  const reveals = gsap.utils.toArray('[data-reveal]');
  gsap.set(reveals, { opacity: 0, y: 28 });
  ScrollTrigger.batch(reveals, {
    start: 'top 88%',
    once: true,
    onEnter: (batch) =>
      gsap.to(batch, { opacity: 1, y: 0, duration: 1, ease: EASE, stagger: 0.08, overwrite: true }),
  });

  // Never leave keyboard users on an invisible element.
  document.addEventListener('focusin', (event) => {
    const el = event.target.closest?.('[data-reveal]');
    if (el && Number(gsap.getProperty(el, 'opacity')) < 1) {
      gsap.to(el, { opacity: 1, y: 0, duration: 0.3, overwrite: true });
    }
  });

  const observer = new IntersectionObserver(
    (entries) =>
      entries.forEach((entry) => {
        if (!entry.isIntersecting) return;
        entry.target.classList.add('is-in');
        observer.unobserve(entry.target);
      }),
    { rootMargin: '0px 0px -20% 0px' },
  );
  document.querySelectorAll('[data-script-row], [data-feature]').forEach((el) => observer.observe(el));

  document.querySelectorAll('[data-parallax-chips] .chip').forEach((chip, i) => {
    gsap.fromTo(
      chip,
      { y: 40 + i * 12 },
      {
        y: -40 - i * 16,
        ease: 'none',
        scrollTrigger: { trigger: chip.closest('section'), start: 'top bottom', end: 'bottom top', scrub: true },
      },
    );
  });
}
