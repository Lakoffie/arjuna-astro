/**
 * @typedef {Object} MenuItem
 * @property {number} id
 * @property {string} name
 * @property {string} category
 * @property {number} price
 * @property {string} desc
 */

/* =========================================
   1. NAVBAR SCROLL EFFECT
   ========================================= */
const navbar = document.getElementById('navbar');
window.addEventListener('scroll', () => {
  if (!navbar) return;
  if (window.scrollY > 40) {
    navbar.classList.add('scrolled');
  } else {
    navbar.classList.remove('scrolled');
  }
});

/* =========================================
   HAMBURGER DROPDOWN MENU
   ========================================= */
const menuToggle = document.getElementById('menuToggle');
const navDropdown = document.getElementById('navDropdown');

/**
 * @param {boolean} isOpen
 */
function setMenuState(isOpen) {
  if (!menuToggle || !navDropdown) return;
  menuToggle.classList.toggle('is-open', isOpen);
  navDropdown.classList.toggle('is-open', isOpen);
  menuToggle.setAttribute('aria-expanded', String(isOpen));
}

if (menuToggle && navDropdown) {
  menuToggle.addEventListener('click', (e) => {
    e.stopPropagation();
    const isOpen = !navDropdown.classList.contains('is-open');
    setMenuState(isOpen);
  });

  // Tutup dropdown saat item menu diklik
  navDropdown.querySelectorAll('a').forEach((link) => {
    link.addEventListener('click', () => setMenuState(false));
  });

  // Tutup saat klik di luar header
  document.addEventListener('click', (e) => {
    const target = /** @type {HTMLElement | null} */ (e.target);
    if (!target || !target.closest('#navbar')) {
      setMenuState(false);
    }
  });

  // Tutup saat tekan Escape
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') setMenuState(false);
  });
}

/* =========================================
   2. SMOOTH SCROLL REVEAL (INTERSECTION OBSERVER)
   ========================================= */
const revealElements = document.querySelectorAll('.reveal');
const revealObserver = new IntersectionObserver(
  (entries, observer) => {
    entries.forEach((entry) => {
      if (entry.isIntersecting) {
        entry.target.classList.add('active');
        observer.unobserve(entry.target);
      }
    });
  },
  {
    threshold: 0.12,
    rootMargin: '0px 0px -40px 0px',
  }
);

revealElements.forEach((el) => revealObserver.observe(el));
