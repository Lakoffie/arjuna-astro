const PROJECT_ID = 'arjuna-kas';
const FIRESTORE = `https://firestore.googleapis.com/v1/projects/${PROJECT_ID}/databases/(default)/documents`;
const TOKEN_URL = 'https://oauth2.googleapis.com/token';
const ALLOWED_ORIGIN = 'https://arjunacoffee.biz.id';
const ALLOWED_ORIGINS = new Set([
  ALLOWED_ORIGIN,
  'http://localhost:4321'
]);

let cachedToken = null;
let tokenExpiresAt = 0;

function response(data, status = 200, origin = ALLOWED_ORIGIN) {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      'Cache-Control': 'no-store',
      'Access-Control-Allow-Origin': origin,
      'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
      'Access-Control-Allow-Headers': 'Content-Type, Idempotency-Key',
      'Vary': 'Origin'
    }
  });
}

function base64url(value) {
  const bytes = typeof value === 'string'
    ? new TextEncoder().encode(value)
    : new Uint8Array(value);

  let binary = '';
  for (const byte of bytes) binary += String.fromCharCode(byte);

  return btoa(binary)
    .replace(/\+/g, '-')
    .replace(/\//g, '_')
    .replace(/=+$/g, '');
}

function decodeFields(fields = {}) {
  const result = {};

  for (const [key, value] of Object.entries(fields)) {
    if ('stringValue' in value) result[key] = value.stringValue;
    else if ('integerValue' in value) result[key] = Number(value.integerValue);
    else if ('doubleValue' in value) result[key] = value.doubleValue;
    else if ('booleanValue' in value) result[key] = value.booleanValue;
    else if ('timestampValue' in value) result[key] = value.timestampValue;
    else if ('nullValue' in value) result[key] = null;
    else if ('mapValue' in value) result[key] = decodeFields(value.mapValue.fields);
    else if ('arrayValue' in value) {
      result[key] = (value.arrayValue.values || []).map(decodeValue);
    }
  }

  return result;
}

function decodeValue(value) {
  if ('stringValue' in value) return value.stringValue;
  if ('integerValue' in value) return Number(value.integerValue);
  if ('doubleValue' in value) return value.doubleValue;
  if ('booleanValue' in value) return value.booleanValue;
  if ('timestampValue' in value) return value.timestampValue;
  if ('nullValue' in value) return null;
  if ('mapValue' in value) return decodeFields(value.mapValue.fields);
  if ('arrayValue' in value) {
    return (value.arrayValue.values || []).map(decodeValue);
  }
  return null;
}

function encodeValue(value) {
  if (value === null || value === undefined) return { nullValue: null };
  if (value instanceof Date) {
    return { timestampValue: value.toISOString() };
  }
  if (typeof value === 'string') return { stringValue: value };
  if (typeof value === 'boolean') return { booleanValue: value };
  if (typeof value === 'number') {
    return Number.isInteger(value)
      ? { integerValue: String(value) }
      : { doubleValue: value };
  }
  if (Array.isArray(value)) {
    return { arrayValue: { values: value.map(encodeValue) } };
  }
  if (typeof value === 'object') {
    return { mapValue: { fields: encodeFields(value) } };
  }
  return { nullValue: null };
}

function encodeFields(data) {
  return Object.fromEntries(
    Object.entries(data).map(([key, value]) => [key, encodeValue(value)])
  );
}

function documentData(document) {
  const id = document.name.split('/').pop();
  return { id, ...decodeFields(document.fields) };
}

async function getAccessToken(env) {
  if (cachedToken && Date.now() < tokenExpiresAt - 60000) {
    return cachedToken;
  }

  if (!env.FIREBASE_SERVICE_ACCOUNT_JSON) {
    throw new Error('Service Account belum dikonfigurasi.');
  }

  const account = JSON.parse(env.FIREBASE_SERVICE_ACCOUNT_JSON);

  if (!account.client_email || !account.private_key) {
    throw new Error('Konfigurasi Service Account tidak lengkap.');
  }

  const now = Math.floor(Date.now() / 1000);

  const header = base64url(JSON.stringify({
    alg: 'RS256',
    typ: 'JWT'
  }));

  const claim = base64url(JSON.stringify({
    iss: account.client_email,
    scope: 'https://www.googleapis.com/auth/datastore',
    aud: TOKEN_URL,
    iat: now,
    exp: now + 3600
  }));

  const unsigned = `${header}.${claim}`;

  const pem = account.private_key
    .replace(/-----BEGIN PRIVATE KEY-----/g, '')
    .replace(/-----END PRIVATE KEY-----/g, '')
    .replace(/\s/g, '');

  const binary = atob(pem);
  const keyBytes = Uint8Array.from(binary, char => char.charCodeAt(0));

  const privateKey = await crypto.subtle.importKey(
    'pkcs8',
    keyBytes,
    { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' },
    false,
    ['sign']
  );

  const signature = await crypto.subtle.sign(
    'RSASSA-PKCS1-v1_5',
    privateKey,
    new TextEncoder().encode(unsigned)
  );

  const assertion = `${unsigned}.${base64url(signature)}`;

  const tokenResponse = await fetch(TOKEN_URL, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/x-www-form-urlencoded'
    },
    body: new URLSearchParams({
      grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer',
      assertion
    })
  });

  const tokenData = await tokenResponse.json();

  if (!tokenResponse.ok || !tokenData.access_token) {
    throw new Error('Autentikasi Google gagal.');
  }

  cachedToken = tokenData.access_token;
  tokenExpiresAt = Date.now() + Number(tokenData.expires_in || 3600) * 1000;

  return cachedToken;
}

async function firestoreRequest(env, path, options = {}) {
  const token = await getAccessToken(env);

  const result = await fetch(`${FIRESTORE}/${path}`, {
    ...options,
    headers: {
      Authorization: `Bearer ${token}`,
      'Content-Type': 'application/json',
      ...(options.headers || {})
    }
  });

  if (!result.ok) {
    const detail = await result.text();
    console.error('Firestore error:', result.status, detail);
    const error = new Error(`Firestore gagal (${result.status}).`);
    error.status = result.status;
    throw error;
  }

  if (result.status === 204) return null;
  return result.json();
}

async function listDocuments(env, path) {
  const documents = [];
  let pageToken = '';

  do {
    const params = new URLSearchParams({ pageSize: '1000' });
    if (pageToken) params.set('pageToken', pageToken);

    const result = await firestoreRequest(
      env,
      `${path}?${params.toString()}`
    );

    documents.push(...(result.documents || []));
    pageToken = result.nextPageToken || '';
  } while (pageToken);

  return documents.map(documentData);
}

async function getMenu(env) {
  const [categories, products] = await Promise.all([
    listDocuments(env, 'categories'),
    listDocuments(env, 'products')
  ]);

  const activeCategories = categories
    .filter(item => item.isActive !== false)
    .sort((a, b) => (a.sortOrder || 0) - (b.sortOrder || 0));

  const activeProducts = products.filter(item =>
    item.isActive !== false &&
    activeCategories.some(category => category.id === item.categoryId)
  );

  const productsWithVariants = await Promise.all(
    activeProducts.map(async product => {
      const variants = await listDocuments(
        env,
        `products/${encodeURIComponent(product.id)}/variants`
      );

      return {
        ...product,
        variants: variants
          .filter(variant => variant.isActive !== false)
          .sort((a, b) => (a.sortOrder || 0) - (b.sortOrder || 0))
      };
    })
  );

  const availableProducts = productsWithVariants.filter(
    product => product.variants.length > 0
  );

  const availableCategories = activeCategories.filter(category =>
    availableProducts.some(product => product.categoryId === category.id)
  );

  return {
    status: 'connected',
    categories: availableCategories,
    products: availableProducts
  };
}

async function sha256Hex(value) {
  const bytes = new TextEncoder().encode(value);
  const digest = await crypto.subtle.digest('SHA-256', bytes);
  return [...new Uint8Array(digest)]
    .map(byte => byte.toString(16).padStart(2, '0'))
    .join('');
}

async function createOrder(request, env) {
  const idempotencyKey = request.headers.get('Idempotency-Key') || '';

  if (!/^[A-Za-z0-9._:-]{16,128}$/.test(idempotencyKey)) {
    return { error: 'Kunci pengiriman pesanan tidak valid.', status: 400 };
  }

  const contentLength = Number(request.headers.get('Content-Length') || 0);

  if (contentLength > 32768) {
    return { error: 'Data pesanan terlalu besar.', status: 413 };
  }

  const rawBody = await request.text();

  if (new TextEncoder().encode(rawBody).length > 32768) {
    return { error: 'Data pesanan terlalu besar.', status: 413 };
  }

  let body;
  try {
    body = JSON.parse(rawBody);
  } catch {
    return { error: 'Format data pesanan tidak valid.', status: 400 };
  }

  if (!body || typeof body !== 'object' || Array.isArray(body)) {
    return { error: 'Format data pesanan tidak valid.', status: 400 };
  }

  const customerName = String(body.customerName || '').trim();
  const paymentMethod = body.paymentMethod || 'cash';
  const note = String(body.note || '').trim();
  const items = body.items;

  if (!customerName || customerName.length > 60) {
    return { error: 'Nama pelanggan wajib diisi (maksimal 60 karakter).', status: 400 };
  }

  if (!Array.isArray(items) || items.length < 1 || items.length > 30) {
    return { error: 'Jumlah item pesanan tidak valid.', status: 400 };
  }

  if (!['cash', 'qris'].includes(paymentMethod)) {
    return { error: 'Metode pembayaran tidak valid.', status: 400 };
  }

  if (note.length > 1000) {
    return { error: 'Catatan pesanan terlalu panjang.', status: 400 };
  }

  const requestHash = await sha256Hex(JSON.stringify({
    customerName,
    paymentMethod,
    note,
    items: items.map(item => ({
      categoryId: item.categoryId,
      productId: item.productId,
      variantId: item.variantId,
      quantity: Number(item.quantity)
    }))
  }));

  const categories = await listDocuments(env, 'categories');
  const products = await listDocuments(env, 'products');

  const orderItems = [];

  for (const item of items) {
    const quantity = Number(item.quantity);

    if (!Number.isInteger(quantity) || quantity < 1 || quantity > 50) {
      return { error: 'Jumlah produk tidak valid.', status: 400 };
    }

    const category = categories.find(
      value => value.id === item.categoryId && value.isActive !== false
    );

    const product = products.find(
      value =>
        value.id === item.productId &&
        value.categoryId === item.categoryId &&
        value.isActive !== false
    );

    if (!category || !product) {
      return { error: 'Produk tidak tersedia atau sudah dinonaktifkan.', status: 400 };
    }

    const variants = await listDocuments(
      env,
      `products/${encodeURIComponent(product.id)}/variants`
    );

    const variant = variants.find(
      value => value.id === item.variantId && value.isActive !== false
    );

    if (!variant) {
      return { error: 'Varian produk tidak tersedia.', status: 400 };
    }

    const unitPrice = Number(variant.sellingPrice);

    if (!Number.isFinite(unitPrice) || unitPrice < 0) {
      return { error: 'Harga produk tidak valid.', status: 400 };
    }

    orderItems.push({
      categoryId: category.id,
      categoryName: category.name,
      productId: product.id,
      productName: product.name,
      variantId: variant.id,
      variantName: variant.name,
      quantity,
      unitPrice,
      subtotal: quantity * unitPrice
    });
  }

  const total = orderItems.reduce(
    (sum, item) => sum + item.subtotal,
    0
  );

  const documentId = await sha256Hex(idempotencyKey);
  const timestamp = new Date();

  const fields = encodeFields({
    customerName,
    items: orderItems,
    total,
    paymentMethod,
    note,
    status: 'pending',
    createdAt: timestamp,
    updatedAt: timestamp,
    requestHash
  });

  try {
    const saved = await firestoreRequest(
      env,
      `orders?documentId=${documentId}`,
      {
        method: 'POST',
        body: JSON.stringify({ fields })
      }
    );

    return {
      success: true,
      orderId: saved.name.split('/').pop(),
      total,
      status: 'pending'
    };
  } catch (error) {
    if (error.status !== 409) throw error;

    const existing = await firestoreRequest(
      env,
      `orders/${documentId}`
    );

    const existingOrder = documentData(existing);

    if (existingOrder.requestHash !== requestHash) {
      return {
        error: 'Kunci pengiriman sudah digunakan untuk pesanan berbeda.',
        status: 409
      };
    }

    return {
      success: true,
      orderId: existingOrder.id,
      total: existingOrder.total,
      status: existingOrder.status,
      duplicate: true
    };
  }
}

export default {
  async fetch(request, env) {
    const origin = request.headers.get('Origin') || '';

    if (origin && !ALLOWED_ORIGINS.has(origin)) {
      return response({ error: 'Origin tidak diizinkan.' }, 403);
    }

    if (request.method === 'OPTIONS') {
      return new Response(null, {
        status: 204,
        headers: {
          'Access-Control-Allow-Origin': origin || ALLOWED_ORIGIN,
          'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
          'Access-Control-Allow-Headers': 'Content-Type, Idempotency-Key',
          'Access-Control-Max-Age': '86400',
          'Vary': 'Origin'
        }
      });
    }

    const url = new URL(request.url);

    try {
      if (request.method === 'GET' && url.pathname === '/api/health') {
        return response({ status: 'ok', service: 'arjuna-public-order-api' });
      }

      if (request.method === 'GET' && url.pathname === '/api/menu') {
        return response(await getMenu(env), 200, origin || ALLOWED_ORIGIN);
      }

      if (request.method === 'POST' && url.pathname === '/api/orders') {
        const result = await createOrder(request, env);
        return response(result, Number.isInteger(result.status) ? result.status : 201, origin || ALLOWED_ORIGIN);
      }

      return response({ error: 'Endpoint tidak ditemukan.' }, 404, origin || ALLOWED_ORIGIN);

    } catch (error) {
      console.error('API error message:', error?.message || String(error));
      console.error('API error status:', error?.status ?? 'n/a');
      console.error('API error stack:', error?.stack || 'n/a');

      return response({
        error: 'Layanan sedang mengalami gangguan. Silakan coba lagi.'
      }, 500, origin || ALLOWED_ORIGIN);
    }
  }
};
