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
    rootMargin: '0px 0px -40px 0px'
  }
);

revealElements.forEach((el) => revealObserver.observe(el));

/* =========================================
   3. MANAJEMEN MENU MANDIRI (LOCAL STORAGE)
   ========================================= */
const STORAGE_KEY = 'arjuna_coffee_menu_v1';

/** @type {MenuItem[]} */
const defaultMenu = [
  {
    id: 1,
    name: 'Arjuna Classic Tubruk',
    category: 'Kopi Klasik',
    price: 22000,
    desc: 'Kopi hitam klasik dari sangrai drum manual. Karakter smoky tegas dengan aftertaste cokelat hitam yang panjang.'
  },
  {
    id: 2,
    name: 'Arjuna Susu Klasik',
    category: 'Signature',
    price: 26000,
    desc: 'Perpaduan espresso sangrai manual, susu segar creamy, dan gula aren organik tanpa menghilangkan aroma smoky.'
  },
  {
    id: 3,
    name: 'Jasa Roasting – Medium to Dark',
    category: 'Jasa Roasting',
    price: 35000,
    desc: 'Harga per kg green bean. Menggunakan mesin drum manual untuk menghasilkan profil rasa klasik dan berkarakter.'
  }
];

/**
 * @returns {MenuItem[]}
 */
function getMenuItems() {
  const saved = localStorage.getItem(STORAGE_KEY);
  return saved ? /** @type {MenuItem[]} */ (JSON.parse(saved)) : defaultMenu;
}

/**
 * @param {MenuItem[]} items
 */
function saveMenuItems(items) {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(items));
}

/**
 * @param {number | string} angka
 * @returns {string}
 */
function formatRupiah(angka) {
  return 'Rp ' + Number(angka).toLocaleString('id-ID');
}

let activeCategory = 'Semua';
let isManageMode = false;

const menuGrid = document.getElementById('menuGrid');

function renderMenu() {
  if (!menuGrid) return;
  const items = getMenuItems();
  const filtered = activeCategory === 'Semua'
    ? items
    : items.filter((item) => item.category === activeCategory);

  if (filtered.length === 0) {
    menuGrid.innerHTML = `<p style="color: var(--text-muted); grid-column: 1/-1; text-align:center;">Belum ada menu di kategori ini.</p>`;
    return;
  }

  menuGrid.innerHTML = filtered.map((item) => `
    <div class="menu-item reveal active">
      <div>
        <span class="menu-badge">${item.category}</span>
        <div class="menu-item-header">
          <h4>${item.name}</h4>
          <span class="menu-price">${formatRupiah(item.price)}</span>
        </div>
        <p class="menu-desc">${item.desc}</p>
      </div>
      ${isManageMode ? `
        <div class="menu-actions">
          <button class="btn-danger" onclick="deleteMenuItem(${item.id})">Hapus Menu</button>
        </div>
      ` : ''}
    </div>
  `).join('');
}

/**
 * @param {number} id
 */
window.deleteMenuItem = function (id) {
  if (!confirm('Hapus menu ini?')) return;
  const updated = getMenuItems().filter((item) => item.id !== id);
  saveMenuItems(updated);
  renderMenu();
};

/* Filter Kategori */
document.querySelectorAll('.tab-btn').forEach((btn) => {
  btn.addEventListener('click', () => {
    document.querySelectorAll('.tab-btn').forEach((b) => b.classList.remove('active'));
    btn.classList.add('active');
    activeCategory = /** @type {HTMLElement} */ (btn).dataset.category || 'Semua';
    renderMenu();
  });
});

/* Toggle Mode Kelola */
const toggleManageBtn = document.getElementById('toggleManageBtn');
if (toggleManageBtn) {
  toggleManageBtn.addEventListener('click', () => {
    isManageMode = !isManageMode;
    toggleManageBtn.textContent = isManageMode ? 'Selesai Kelola' : 'Mode Kelola';
    renderMenu();
  });
}

/* Modal Tambah Menu */
const modal = document.getElementById('menuModal');
const openModalBtn = document.getElementById('openModalBtn');
const closeModalBtn = document.getElementById('closeModalBtn');
const menuForm = /** @type {HTMLFormElement | null} */ (document.getElementById('menuForm'));

if (openModalBtn && modal) {
  openModalBtn.addEventListener('click', () => modal.classList.add('open'));
}
if (closeModalBtn && modal) {
  closeModalBtn.addEventListener('click', () => modal.classList.remove('open'));
}

if (menuForm) {
  menuForm.addEventListener('submit', (e) => {
    e.preventDefault();
    const nameInput = /** @type {HTMLInputElement | null} */ (document.getElementById('itemName'));
    const categorySelect = /** @type {HTMLSelectElement | null} */ (document.getElementById('itemCategory'));
    const priceInput = /** @type {HTMLInputElement | null} */ (document.getElementById('itemPrice'));
    const descInput = /** @type {HTMLTextAreaElement | null} */ (document.getElementById('itemDesc'));

    if (!nameInput || !categorySelect || !priceInput || !descInput) return;

    /** @type {MenuItem} */
    const newItem = {
      id: Date.now(),
      name: nameInput.value.trim(),
      category: categorySelect.value,
      price: Number(priceInput.value),
      desc: descInput.value.trim()
    };

    const items = getMenuItems();
    items.push(newItem);
    saveMenuItems(items);
    menuForm.reset();
    if (modal) modal.classList.remove('open');
    renderMenu();
  });
}

// Render awal saat halaman dibuka
renderMenu();
