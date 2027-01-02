
      const money = (value) =>
        'Rp' + Number(value || 0).toLocaleString('id-ID');

      const quantities = new Map();
      let menuProducts = [];
      let menuCategories = [];

      const categoryNav = document.querySelector('#categoryNav');
      const menuContainer = document.querySelector('#menuContainer');
      const cartModal = document.querySelector('#cartModal');
      const cartSummaryList = document.querySelector('#cartSummaryList');
      const checkoutPanel = document.querySelector('#checkoutPanel');
      const paymentInstruction = document.querySelector('#paymentInstruction');
      const orderSuccess = document.querySelector('#orderSuccess');
      const noticeHost = document.querySelector('#orderNotice');

      function showNotice(message, type = 'error') {
        noticeHost.textContent = message;
        noticeHost.className = `order-notice ${type}`;
        noticeHost.hidden = false;
        clearTimeout(showNotice.timer);
        showNotice.timer = setTimeout(() => {
          noticeHost.hidden = true;
        }, 3500);
      }


      function escapeHTML(value) {
        return String(value ?? '').replace(/[&<>"']/g, (char) => ({
          '&': '&amp;',
          '<': '&lt;',
          '>': '&gt;',
          '"': '&quot;',
          "'": '&#039;'
        })[char]);
      }

      const API_BASE_URL = import.meta.env.PUBLIC_ORDER_API_URL || '';

      const ORDER_KEY_STORAGE = 'arjuna_pending_order_v1';
      let pendingOrderFingerprint = '';
      let pendingOrderKey = '';

      function getIdempotencyKey(payload) {
        const fingerprint = JSON.stringify(payload);

        if (fingerprint === pendingOrderFingerprint && pendingOrderKey) {
          return pendingOrderKey;
        }

        let key = '';

        try {
          const saved = JSON.parse(
            sessionStorage.getItem(ORDER_KEY_STORAGE) || 'null'
          );

          if (saved?.fingerprint === fingerprint &&
              typeof saved.key === 'string') {
            key = saved.key;
          }
        } catch {}

        if (!key) {
          key = crypto.randomUUID();
        }

        pendingOrderFingerprint = fingerprint;
        pendingOrderKey = key;

        try {
          sessionStorage.setItem(
            ORDER_KEY_STORAGE,
            JSON.stringify({ fingerprint, key })
          );
        } catch {}

        return key;
      }

      function clearIdempotencyKey() {
        pendingOrderFingerprint = '';
        pendingOrderKey = '';

        try {
          sessionStorage.removeItem(ORDER_KEY_STORAGE);
        } catch {}
      }


      async function loadMenu() {
        try {
          if (!API_BASE_URL) {
            throw new Error('Alamat API menu belum dikonfigurasi.');
          }

          const response = await fetch(`${API_BASE_URL}/api/menu`, {
            method: 'GET',
            headers: { Accept: 'application/json' },
            cache: 'no-store'
          });

          if (!response.ok) {
            throw new Error(`HTTP ${response.status}`);
          }

          const result = await response.json();

          if (result.status !== 'connected') {
            throw new Error('Koneksi data menu tidak berhasil.');
          }

          menuCategories = result.categories || [];
          menuProducts = result.products || [];

          renderMenu();

        } catch (error) {
          console.error('Gagal mengambil menu:', error);

          menuContainer.innerHTML = `
            <div class="cart-empty">
              <strong>Menu belum dapat dimuat.</strong>
              <p>Periksa koneksi internet, lalu coba muat ulang halaman.</p>
              <button type="button" class="checkout-button" id="retryMenu">
                Coba lagi
              </button>
            </div>
          `;
        }
      }

      function renderMenu() {
        const activeProducts = menuProducts.filter(
          (product) =>
            product.isActive !== false &&
            Array.isArray(product.variants) &&
            product.variants.some((variant) => variant.isActive !== false)
        );

        const availableCategories = menuCategories.filter(
          (category) =>
            category.isActive !== false &&
            activeProducts.some(
              (product) => product.categoryId === category.id
            )
        );

        if (activeProducts.length === 0) {
          menuContainer.innerHTML = `
            <div class="cart-empty">
              <strong>Menu belum tersedia.</strong>
              <p>Silakan hubungi kasir Arjuna Coffee.</p>
            </div>
          `;
          return;
        }

        categoryNav.innerHTML = availableCategories.map((category, index) => `
          <button
            class="category-button ${index === 0 ? 'active' : ''}"
            data-category="${escapeHTML(category.id)}"
            type="button"
          >
            ${escapeHTML(category.name)}
          </button>
        `).join('');

        menuContainer.innerHTML = availableCategories.map((category, index) => {
          const products = activeProducts.filter(
            (product) => product.categoryId === category.id
          );

          return `
            <section
              class="menu-section"
              data-section="${escapeHTML(category.id)}"
              ${index !== 0 ? 'hidden' : ''}
            >
              <div class="section-heading">
                <div>
                  <p class="eyebrow">PILIHAN MENU</p>
                  <h2>${escapeHTML(category.name)}</h2>
                </div>
                <span>${products.length} menu</span>
              </div>

              <div class="menu-grid">
                ${products.map((product) => {
                  const variants = product.variants.filter(
                    (variant) => variant.isActive !== false
                  );

                  return `
                    <article class="menu-card" data-product="${escapeHTML(product.id)}">
                      <div class="menu-photo" data-photo>
                        <div class="photo-placeholder">
                          <span>☕</span>
                          <small>Foto menu</small>
                        </div>
                        <img
                          src="/images/menu/${encodeURIComponent(product.id)}.jpg"
                          alt="${escapeHTML(product.name)}"
                          loading="lazy"
                          onerror="this.style.display='none'"
                        />
                      </div>

                      <div class="menu-info">
                        <h3>${escapeHTML(product.name)}</h3>
                        <p>${escapeHTML(product.description || 'Pilihan menu Arjuna Coffee.')}</p>

                        <button
                          class="variant-toggle"
                          type="button"
                          aria-expanded="false"
                        >
                          <span>Lihat varian</span>
                          <span class="toggle-icon">⌄</span>
                        </button>

                        <div class="variant-list" hidden>
                          ${variants.map((variant) => `
                            <div
                              class="variant-row"
                              data-variant="${escapeHTML(variant.id)}"
                              data-name="${escapeHTML(product.name)} - ${escapeHTML(variant.name)}"
                              data-price="${Number(variant.sellingPrice) || 0}"
                            >
                              <div class="variant-details">
                                <strong>${escapeHTML(variant.name)}</strong>
                                <small>${money(variant.sellingPrice)}</small>
                              </div>

                              <div class="quantity-control">
                                <button
                                  type="button"
                                  class="quantity-button minus"
                                  aria-label="Kurangi ${escapeHTML(variant.name)}"
                                >−</button>

                                <span class="quantity-value">0</span>

                                <button
                                  type="button"
                                  class="quantity-button plus"
                                  aria-label="Tambah ${escapeHTML(variant.name)}"
                                >+</button>
                              </div>
                            </div>
                          `).join('')}
                        </div>

                        <div class="menu-note">
                          <label>Catatan pesanan</label>
                          <textarea
                            rows="2"
                            maxlength="200"
                            placeholder="Contoh: less sugar, tanpa es, dll."
                            aria-label="Catatan untuk ${escapeHTML(product.name)}"
                            data-menu-note
                          ></textarea>
                        </div>
                      </div>
                    </article>
                  `;
                }).join('')}
              </div>
            </section>
          `;
        }).join('');

        updateCart();
      }

      function updateCart() {
        let count = 0;
        let total = 0;

        document.querySelectorAll('.variant-row').forEach((row) => {
          const id = row.dataset.variant;
          const quantity = quantities.get(id) || 0;
          const price = Number(row.dataset.price);

          count += quantity;
          total += quantity * price;

          const value = row.querySelector('.quantity-value');
          if (value) value.textContent = quantity;
        });

        document.querySelector('#cartCount').textContent = count;
        document.querySelector('#cartItems').textContent =
          count === 0 ? 'Belum ada pesanan' : `${count} item dipilih`;

        document.querySelector('#cartTotal').textContent = money(total);

        if (!cartModal.hidden) {
          renderCartSummary();
        }
      }

      function getSelectedItems() {
        return [...document.querySelectorAll('.variant-row')]
          .filter((row) => (quantities.get(row.dataset.variant) || 0) > 0);
      }

      function renderCartSummary() {
        const selected = getSelectedItems();

        if (selected.length === 0) {
          cartSummaryList.innerHTML = `
            <div class="cart-empty">
              <span>🛒</span>
              <strong>Keranjang masih kosong</strong>
              <p>Silakan pilih menu terlebih dahulu.</p>
            </div>
          `;
        } else {
          cartSummaryList.innerHTML = selected.map((row) => {
            const quantity = quantities.get(row.dataset.variant) || 0;
            const price = Number(row.dataset.price);
            const note = row.closest('.menu-card')
              .querySelector('[data-menu-note]')?.value.trim() || '';

            return `
              <article class="cart-summary-item">
                <div class="cart-summary-item-main">
                  <div>
                    <strong>${escapeHTML(row.dataset.name)}</strong>
                    <small>${money(price)} × ${quantity}</small>
                  </div>
                  <strong>${money(price * quantity)}</strong>
                </div>
                ${note ? `<p class="cart-summary-note">Catatan: ${escapeHTML(note)}</p>` : ''}
              </article>
            `;
          }).join('');
        }

        const total = selected.reduce((sum, row) => {
          return sum + Number(row.dataset.price) *
            (quantities.get(row.dataset.variant) || 0);
        }, 0);

        document.querySelector('#cartSummaryTotal').textContent = money(total);
      }

      categoryNav.addEventListener('click', (event) => {
        const button = event.target.closest('.category-button');
        if (!button) return;

        const category = button.dataset.category;

        document.querySelectorAll('.category-button').forEach((item) => {
          item.classList.toggle('active', item === button);
        });

        document.querySelectorAll('.menu-section').forEach((section) => {
          section.hidden = section.dataset.section !== category;
        });

        window.scrollTo({ top: 0, behavior: 'smooth' });
      });

      menuContainer.addEventListener('click', (event) => {
        if (event.target.closest('#retryMenu')) {

      loadMenu();
          return;
        }

        const toggle = event.target.closest('.variant-toggle');

        if (toggle) {
          const currentList = toggle.nextElementSibling;
          const willOpen = currentList.hidden;

          document.querySelectorAll('.variant-list').forEach((list) => {
            list.hidden = true;
            list.closest('.menu-card')
              .querySelector('.variant-toggle')
              .setAttribute('aria-expanded', 'false');
          });

          if (willOpen) {
            currentList.hidden = false;
            toggle.setAttribute('aria-expanded', 'true');
          }
          return;
        }

        const plus = event.target.closest('.plus');
        const minus = event.target.closest('.minus');
        const row = event.target.closest('.variant-row');

        if (!row || (!plus && !minus)) return;

        const id = row.dataset.variant;
        const current = quantities.get(id) || 0;

        const next = plus
          ? current + 1
          : Math.max(0, current - 1);

        quantities.set(id, next);
        row.querySelector('.quantity-value').textContent = next;

        updateCart();
      });

      document.querySelector('#cartButton').addEventListener('click', () => {
        renderCartSummary();
        cartModal.hidden = false;
        document.body.classList.add('cart-open');
      });

      function closeCart() {
        cartModal.hidden = true;
        document.body.classList.remove('cart-open');

        checkoutPanel.hidden = true;
        cartSummaryList.hidden = false;
        document.querySelector('.cart-summary-footer').hidden = false;

        document.querySelector('#customerName').value = '';
        document.querySelector('[name=paymentMethod][value=cash]').checked = true;

        paymentInstruction.textContent =
          'Silakan lakukan pembayaran tunai langsung di kasir Arjuna Coffee.';
      }

      cartModal.querySelectorAll('[data-close-cart]').forEach((button) => {
        button.addEventListener('click', closeCart);
      });

      document.addEventListener('keydown', (event) => {
        if (event.key === 'Escape' && !cartModal.hidden) closeCart();
      });

      document.querySelector('#checkoutButton').addEventListener('click', () => {
        if (getSelectedItems().length === 0) {
          showNotice('Pilih kopi yang ingin kamu nikmati terlebih dahulu.');
          return;
        }

        renderCartSummary();
        cartSummaryList.hidden = true;
        document.querySelector('.cart-summary-footer').hidden = true;
        checkoutPanel.hidden = false;
      });

      document.querySelector('#backToCart').addEventListener('click', () => {
        checkoutPanel.hidden = true;
        cartSummaryList.hidden = false;
        document.querySelector('.cart-summary-footer').hidden = false;
      });

      document.querySelectorAll('[name=paymentMethod]').forEach((radio) => {
        radio.addEventListener('change', () => {
          paymentInstruction.textContent = radio.value === 'cash'
            ? 'Silakan lakukan pembayaran tunai di kasir Arjuna Coffee.'
            : 'Silakan menuju kasir untuk meminta kode QRIS. Setelah membayar, konfirmasikan kepada kasir.';
        });
      });

      const paymentButton = document.querySelector('#paymentInstructionButton');

      paymentButton.addEventListener('click', async () => {
        const customerName = document.querySelector('#customerName').value.trim();
        const selected = getSelectedItems();

        if (!customerName) {
          showNotice('Nama kamu belum diisi. Yuk, isi dulu.');
          document.querySelector('#customerName').focus();
          return;
        }

        if (selected.length === 0) {
          showNotice('Keranjangmu masih kosong.');
          return;
        }

        const paymentMethod = document.querySelector(
          '[name=paymentMethod]:checked'
        ).value;

        const items = selected.map((row) => {
          const card = row.closest('.menu-card');
          const section = row.closest('[data-section]');
          const quantity = quantities.get(row.dataset.variant) || 0;

          return {
            categoryId: section.dataset.section,
            productId: card.dataset.product,
            variantId: row.dataset.variant,
            quantity
          };
        });

        const notes = selected.map((row) => {
          const card = row.closest('.menu-card');
          const note = card.querySelector('[data-menu-note]')?.value.trim();

          return note ? row.dataset.name + ': ' + note : '';
        }).filter(Boolean);

        const note = notes.join(' | ').slice(0, 500);

        paymentButton.disabled = true;
        paymentButton.textContent = 'Mengirim pesanan...';

        try {
          if (!API_BASE_URL) {
            throw new Error('Alamat API pesanan belum dikonfigurasi.');
          }

          const payload = {
            customerName,
            paymentMethod,
            items,
            note
          };

          const idempotencyKey = getIdempotencyKey(payload);

          const response = await fetch(`${API_BASE_URL}/api/orders`, {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              'Idempotency-Key': idempotencyKey
            },
            body: JSON.stringify(payload)
          });

          const result = await response.json();

          if (!response.ok || !result.success) {
            throw new Error(
              result.error || 'Pesanan gagal dikirim. Silakan coba lagi.'
            );
          }

          clearIdempotencyKey();
          quantities.clear();
          updateCart();

          paymentButton.textContent = 'Kirim pesanan ke kasir';
          paymentButton.disabled = false;

          closeCart();

          document.querySelector('#successOrderId').textContent = result.orderId;
          document.querySelector('#successOrderTotal').textContent = money(result.total);
          document.querySelector('#successPaymentMethod').textContent =
            paymentMethod === 'cash' ? 'Tunai di kasir' : 'QRIS di kasir';
          orderSuccess.hidden = false;
          document.body.classList.add('success-open');

        } catch (error) {
          console.error('Pengiriman pesanan:', error);
          showNotice(error.message || 'Pesanan belum berhasil dikirim. Silakan coba lagi.');
          paymentButton.textContent = 'Kirim pesanan ke kasir';
          paymentButton.disabled = false;
        }
      });

      function closeSuccess() {
        orderSuccess.hidden = true;
        document.body.classList.remove('success-open');
      }

      orderSuccess.querySelectorAll('[data-close-success]').forEach((button) => {
        button.addEventListener('click', closeSuccess);
      });

      document.addEventListener('keydown', (event) => {
        if (event.key === 'Escape' && !orderSuccess.hidden) closeSuccess();
      });

      loadMenu();
