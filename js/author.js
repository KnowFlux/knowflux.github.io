document.addEventListener('DOMContentLoaded', () => {
  const page = document.body;
  if (!page || !page.classList.contains('author-page')) return;

  page.classList.add('author-ready');

  const revealTargets = page.querySelectorAll(
    '.author-intro, .author-bio, .author-work, .author-interview, .author-quote'
  );

  if ('IntersectionObserver' in window) {
    const revealObserver = new IntersectionObserver((entries, observer) => {
      entries.forEach((entry) => {
        if (!entry.isIntersecting) return;
        entry.target.classList.add('author-visible');
        observer.unobserve(entry.target);
      });
    }, { threshold: 0.12, rootMargin: '0px 0px -40px' });

    revealTargets.forEach((target) => revealObserver.observe(target));
  } else {
    revealTargets.forEach((target) => target.classList.add('author-visible'));
  }

  const portrait = page.querySelector('.author-portrait-frame');
  const portraitImage = portrait ? portrait.querySelector('img') : null;

  if (portrait && portraitImage && window.matchMedia('(pointer: fine)').matches) {
    portrait.addEventListener('pointermove', (event) => {
      const rect = portrait.getBoundingClientRect();
      const x = (event.clientX - rect.left) / rect.width - 0.5;
      const y = (event.clientY - rect.top) / rect.height - 0.5;
      portrait.style.transform = `perspective(900px) rotateY(${x * 3}deg) rotateX(${y * -3}deg)`;
      portraitImage.style.transform = `scale(1.025) translate(${x * -3}px, ${y * -3}px)`;
    });

    portrait.addEventListener('pointerleave', () => {
      portrait.style.transform = '';
      portraitImage.style.transform = '';
    });
  }

  const interviewItems = page.querySelectorAll('.author-interview-item');
  interviewItems.forEach((item) => {
    item.addEventListener('toggle', () => {
      if (!item.open) return;
      interviewItems.forEach((otherItem) => {
        if (otherItem !== item) otherItem.open = false;
      });
    });
  });
});
