(() => {
  const slider = document.querySelector('[data-events-slider]');
  if (!slider) return;
  const slides = [...slider.querySelectorAll('[data-event-slide]')];
  if (slides.length < 2) return;
  const controls = slider.querySelector('[data-slider-controls]');
  const status = slider.querySelector('[data-slider-status]');
  let current = 0;
  const show = index => {
    current = (index + slides.length) % slides.length;
    slides.forEach((slide, i) => { slide.hidden = i !== current; });
    status.textContent = (current + 1) + ' / ' + slides.length;
  };
  slider.querySelector('[data-slider-prev]').addEventListener('click', () => show(current - 1));
  slider.querySelector('[data-slider-next]').addEventListener('click', () => show(current + 1));
  show(0);
  controls.hidden = false;
})();
