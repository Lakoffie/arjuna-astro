import { isAdmin } from "../lib/admin-access.js";
import { auth } from "../lib/firebase";
import { onAuthStateChanged } from "firebase/auth";
import {
  getCategories,
  addCategory,
  updateCategory,
  getProducts,
  addProduct,
  getVariants,
  addVariant,
  updateVariant
} from "../lib/master";

const form = document.querySelector("#categoryForm");
const input = document.querySelector("#categoryName");
const addButton = document.querySelector("#addButton");
const list = document.querySelector("#categoryList");
const message = document.querySelector("#message");
const count = document.querySelector("#categoryCount");

const editDialog = document.querySelector("#editDialog");
const editForm = document.querySelector("#editForm");
const editInput = document.querySelector("#editCategoryName");

let categories = [];
let products = [];
let expandedCategories = new Set();

function showMessage(text, isError = false) {
  message.textContent = text;
  message.style.color = isError ? "#a33b32" : "#54734e";
}

function rupiah(value) {
  return new Intl.NumberFormat("id-ID", {
    style: "currency",
    currency: "IDR",
    maximumFractionDigits: 0
  }).format(value || 0);
}

async function loadCategories() {
  list.innerHTML = '<p class="empty">Memuat kategori...</p>';

  try {
    categories = await getCategories();
    products = await getProducts();
    renderCategories();
  } catch (error) {
    console.error(error);
    list.innerHTML =
      '<p class="empty">Gagal memuat kategori dan produk.</p>';
  }
}

function renderCategories() {
  count.textContent = `${categories.length} kategori`;

  if (!categories.length) {
    list.innerHTML =
      '<p class="empty">Belum ada kategori. Silakan tambahkan kategori pertama.</p>';
    return;
  }

  list.innerHTML = "";

  categories.forEach(category => {
    const item = document.createElement("div");
    item.className = "category-item";

    const info = document.createElement("div");
    info.className = "category-info";

    const name = document.createElement("strong");
    name.textContent = category.name;

    const status = document.createElement("span");
    status.className = category.isActive
      ? "status-badge status-active"
      : "status-badge status-inactive";
    status.textContent = category.isActive ? "Aktif" : "Nonaktif";

    info.append(name, status);

    const actions = document.createElement("div");
    actions.className = "actions";

    const manageButton = document.createElement("button");
    manageButton.className = "manage-button";
    manageButton.textContent = expandedCategories.has(category.id)
      ? "Tutup Menu"
      : "Kelola Menu";

    manageButton.addEventListener("click", () => {
      if (expandedCategories.has(category.id)) {
        expandedCategories.delete(category.id);
      } else {
        expandedCategories.add(category.id);
      }
      renderCategories();
    });

    const editButton = document.createElement("button");
    editButton.className = "secondary icon-button";
    editButton.textContent = "✎";
    editButton.title = "Edit kategori";

    editButton.addEventListener("click", () => {
      editInput.value = category.name;
      editDialog.dataset.categoryId = category.id;
      editDialog.showModal();
    });

    const toggleButton = document.createElement("button");
    toggleButton.className = category.isActive
      ? "toggle-button deactivate-button"
      : "toggle-button activate-button";
    toggleButton.textContent = category.isActive
      ? "Nonaktifkan"
      : "Aktifkan";

    toggleButton.addEventListener("click", async () => {
      const nextStatus = !category.isActive;

      if (!confirm(
        `${nextStatus ? "Aktifkan" : "Nonaktifkan"} kategori "${category.name}"?`
      )) return;

      try {
        await updateCategory(category.id, { isActive: nextStatus });
        showMessage("Status kategori berhasil diperbarui.");
        await loadCategories();
      } catch (error) {
        console.error(error);
        showMessage("Gagal mengubah status kategori.", true);
      }
    });

    actions.append(manageButton, editButton, toggleButton);
    item.append(info, actions);
    list.append(item);

    if (expandedCategories.has(category.id)) {
      renderCategoryProducts(category, list);
    }
  });
}

function renderCategoryProducts(category, parent) {
  const section = document.createElement("div");
  section.className = "category-products";

  const heading = document.createElement("h3");
  heading.textContent = `Produk dalam ${category.name}`;
  section.append(heading);

  const categoryProducts = products.filter(
    product => product.categoryId === category.id
  );

  if (!categoryProducts.length) {
    const empty = document.createElement("p");
    empty.className = "empty";
    empty.textContent = "Belum ada produk dalam kategori ini.";
    section.append(empty);
  }

  categoryProducts.forEach(product => {
    const productBox = document.createElement("div");
    productBox.className = "category-product";

    const productHeading = document.createElement("strong");
    productHeading.textContent = product.name;
    productBox.append(productHeading);

    const variantList = document.createElement("div");
    variantList.className = "category-variant-list";
    variantList.textContent = "Memuat varian...";

    productBox.append(variantList);

    loadProductVariants(product, variantList);

    const variantForm = document.createElement("form");
    variantForm.className = "inline-variant-form";

    const variantName = document.createElement("input");
    variantName.type = "text";
    variantName.placeholder = "Nama varian";
    variantName.maxLength = 60;
    variantName.required = true;

    const variantPrice = document.createElement("input");
    variantPrice.type = "number";
    variantPrice.placeholder = "Harga jual (Rp)";
    variantPrice.min = "0";
    variantPrice.step = "500";
    variantPrice.required = true;

    const saveVariant = document.createElement("button");
    saveVariant.type = "submit";
    saveVariant.textContent = "+ Tambah Varian";

    variantForm.append(variantName, variantPrice, saveVariant);

    variantForm.addEventListener("submit", async event => {
      event.preventDefault();

      const name = variantName.value.trim();
      const price = Number(variantPrice.value);

      if (!name || variantPrice.value === "" || !Number.isFinite(price) || price < 0) {
        alert("Nama varian dan harga harus diisi dengan benar.");
        return;
      }

      saveVariant.disabled = true;
      saveVariant.textContent = "Menyimpan...";

      try {
        const currentVariants = await getVariants(product.id);

        if (currentVariants.some(v =>
          v.name.toLowerCase() === name.toLowerCase()
        )) {
          alert("Varian tersebut sudah ada.");
          return;
        }

        await addVariant(product.id, {
          name,
          sellingPrice: price
        });

        variantName.value = "";
        variantPrice.value = "";
        showMessage(`Varian ${name} berhasil ditambahkan.`);
        await loadProductVariants(product, variantList);
      } catch (error) {
        console.error(error);
        alert("Gagal menambahkan varian.");
      } finally {
        saveVariant.disabled = false;
        saveVariant.textContent = "+ Tambah Varian";
      }
    });

    productBox.append(variantForm);
    section.append(productBox);
  });

  const productForm = document.createElement("form");
  productForm.className = "inline-product-form";

  const productInput = document.createElement("input");
  productInput.type = "text";
  productInput.placeholder = "Nama produk baru";
  productInput.maxLength = 60;
  productInput.required = true;

  const addProductButton = document.createElement("button");
  addProductButton.type = "submit";
  addProductButton.textContent = "+ Tambah Produk";

  productForm.append(productInput, addProductButton);

  productForm.addEventListener("submit", async event => {
    event.preventDefault();

    const name = productInput.value.trim();

    if (products.some(p =>
      p.categoryId === category.id &&
      p.name.toLowerCase() === name.toLowerCase()
    )) {
      alert("Produk tersebut sudah ada.");
      return;
    }

    addProductButton.disabled = true;

    try {
      await addProduct({
        categoryId: category.id,
        name
      });

      showMessage("Produk berhasil ditambahkan.");
      await loadCategories();
    } catch (error) {
      console.error(error);
      showMessage("Gagal menambahkan produk.", true);
    } finally {
      addProductButton.disabled = false;
    }
  });

  section.append(productForm);
  parent.append(section);
}

async function loadProductVariants(product, container) {
  try {
    const variants = await getVariants(product.id);
    container.innerHTML = "";

    if (!variants.length) {
      container.textContent = "Belum ada varian.";
      return;
    }

    variants.forEach(variant => {
      const row = document.createElement("div");
      row.className = "category-variant-row";

      const info = document.createElement("span");
      info.textContent =
        `${variant.name} · ${rupiah(variant.sellingPrice)} · ` +
        (variant.isActive ? "Aktif" : "Nonaktif");

      const editButton = document.createElement("button");
      editButton.type = "button";
      editButton.className = "variant-edit-button";
      editButton.textContent = "Edit";

      editButton.addEventListener("click", async () => {
        const name = prompt("Nama varian:", variant.name);
        if (name === null) return;

        const priceInput = prompt(
          "Harga jual (Rp):",
          String(variant.sellingPrice || 0)
        );
        if (priceInput === null) return;

        const nextName = name.trim();
        const nextPrice = Number(priceInput);

        if (!nextName || priceInput.trim() === "" ||
            !Number.isFinite(nextPrice) || nextPrice < 0) {
          alert("Nama varian dan harga tidak valid.");
          return;
        }

        try {
          const currentVariants = await getVariants(product.id);

          if (currentVariants.some(v =>
            v.id !== variant.id &&
            v.name.toLowerCase() === nextName.toLowerCase()
          )) {
            alert("Nama varian tersebut sudah ada.");
            return;
          }

          await updateVariant(product.id, variant.id, {
            name: nextName,
            sellingPrice: nextPrice
          });

          showMessage("Varian berhasil diperbarui.");
          await loadProductVariants(product, container);
        } catch (error) {
          console.error(error);
          alert("Gagal memperbarui varian.");
        }
      });

      const toggleButton = document.createElement("button");
      toggleButton.type = "button";
      toggleButton.className = "variant-toggle-button";
      toggleButton.textContent = variant.isActive
        ? "Nonaktifkan"
        : "Aktifkan";

      toggleButton.addEventListener("click", async () => {
        const nextStatus = !variant.isActive;

        if (!confirm(
          `${nextStatus ? "Aktifkan" : "Nonaktifkan"} varian "${variant.name}"?`
        )) return;

        try {
          await updateVariant(product.id, variant.id, {
            isActive: nextStatus
          });

          showMessage("Status varian berhasil diperbarui.");
          await loadProductVariants(product, container);
        } catch (error) {
          console.error(error);
          alert("Gagal mengubah status varian.");
        }
      });

      row.append(info, editButton, toggleButton);
      container.append(row);
    });
  } catch (error) {
    console.error(error);
    container.textContent = "Gagal memuat varian.";
  }
}

form.addEventListener("submit", async event => {
  event.preventDefault();

  const name = input.value.trim();
  if (!name) return;

  if (categories.some(item =>
    item.name.toLowerCase() === name.toLowerCase()
  )) {
    showMessage("Kategori tersebut sudah ada.", true);
    return;
  }

  addButton.disabled = true;
  addButton.textContent = "Menyimpan...";

  try {
    await addCategory(name);
    input.value = "";
    showMessage("Kategori berhasil ditambahkan.");
    await loadCategories();
  } catch (error) {
    console.error(error);
    showMessage("Gagal menyimpan kategori.", true);
  } finally {
    addButton.disabled = false;
    addButton.textContent = "Tambah";
  }
});

document.querySelector("#closeDialog").addEventListener("click", () => {
  editDialog.close();
});

document.querySelector("#cancelEdit").addEventListener("click", () => {
  editDialog.close();
});

editForm.addEventListener("submit", async event => {
  event.preventDefault();

  const id = editDialog.dataset.categoryId;
  const name = editInput.value.trim();
  const saveButton = document.querySelector("#saveEdit");

  if (!name) return;

  if (categories.some(item =>
    item.id !== id &&
    item.name.toLowerCase() === name.toLowerCase()
  )) {
    alert("Kategori dengan nama tersebut sudah ada.");
    return;
  }

  saveButton.disabled = true;
  saveButton.textContent = "Menyimpan...";

  try {
    await updateCategory(id, { name });
    editDialog.close();
    showMessage("Kategori berhasil diperbarui.");
    await loadCategories();
  } catch (error) {
    console.error(error);
    showMessage("Gagal mengubah kategori.", true);
  } finally {
    saveButton.disabled = false;
    saveButton.textContent = "Simpan Perubahan";
  }
});

onAuthStateChanged(auth, async user => {
  if (!user || !isAdmin(user)) {
    window.location.href = "/admin/";
    return;
  }

  await loadCategories();
});
