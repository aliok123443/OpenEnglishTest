import { createSession, passwordMatches, readCookie, verifySession } from "./auth.js";

const SESSION_COOKIE = "vocab_admin";
const JSON_HEADERS = { "content-type": "application/json; charset=utf-8", "cache-control": "no-store" };
const loginAttempts = new Map();
const SECURITY_HEADERS = {
  "content-security-policy": "default-src 'self'; img-src 'self' blob: data:; style-src 'self' 'unsafe-inline'; script-src 'self' 'unsafe-inline'; connect-src 'self'; base-uri 'none'; frame-ancestors 'none'; form-action 'self'",
  "permissions-policy": "camera=(), microphone=(), geolocation=()",
  "referrer-policy": "strict-origin-when-cross-origin",
  "x-content-type-options": "nosniff",
  "x-frame-options": "DENY"
};

function json(data, status = 200, headers = {}) {
  return new Response(JSON.stringify(data), { status, headers: { ...JSON_HEADERS, ...headers } });
}

function cleanText(value, maximum = 160) {
  return String(value ?? "").trim().replace(/\s+/g, " ").slice(0, maximum);
}

function integer(value, minimum = 1, maximum = 5000) {
  const parsed = Number(value);
  return Number.isInteger(parsed) && parsed >= minimum && parsed <= maximum ? parsed : null;
}

export function normalizeExtractedWords(extracted, pageStart, pageEnd) {
  if (!Array.isArray(extracted)) return [];
  return extracted.map((word) => ({
    english: cleanText(word.english), russian: cleanText(word.russian), kazakh: cleanText(word.kazakh),
    pageStart: integer(word.pageStart) || pageStart, pageEnd: integer(word.pageEnd) || integer(word.pageStart) || pageEnd
  })).filter((word) => (
    word.english && /[A-Za-z]/.test(word.english) && !/[\u0400-\u04FF]/.test(word.english)
    && word.russian && word.kazakh && word.pageStart >= pageStart && word.pageEnd <= pageEnd
  ));
}

async function isAdmin(request, env) {
  return verifySession(readCookie(request, SESSION_COOKIE), env.SESSION_SECRET || "");
}

async function login(request, env) {
  const client = request.headers.get("CF-Connecting-IP") || "unknown";
  const now = Date.now();
  const recent = (loginAttempts.get(client) || []).filter((timestamp) => now - timestamp < 15 * 60 * 1000);
  if (recent.length >= 8) return json({ error: "Слишком много попыток. Подождите 15 минут." }, 429);
  const { password = "" } = await request.json();
  if (!passwordMatches(password, env.ADMIN_PASSWORD || "")) {
    recent.push(now);
    loginAttempts.set(client, recent);
    return json({ error: "Неверный пароль." }, 401);
  }
  loginAttempts.delete(client);
  const token = await createSession(env.SESSION_SECRET);
  return json({ authenticated: true }, 200, {
    "set-cookie": `${SESSION_COOKIE}=${encodeURIComponent(token)}; Path=/; HttpOnly; Secure; SameSite=Strict; Max-Age=28800`
  });
}

async function listBooks(env) {
  const result = await env.DB.prepare(`
    SELECT id, name, COUNT(DISTINCT r.page_start || ':' || r.page_end) AS rangeCount
    FROM books b LEFT JOIN page_ranges r ON r.book_id = b.id
    GROUP BY b.id, b.name ORDER BY b.name COLLATE NOCASE
  `).all();
  return json({ books: result.results });
}

async function createBook(request, env) {
  if (!(await isAdmin(request, env))) return json({ error: "Сессия администратора истекла." }, 401);
  const body = await request.json();
  const name = cleanText(body.name, 80);
  if (name.length < 2) return json({ error: "Название книги должно содержать хотя бы 2 символа." }, 400);
  try {
    const result = await env.DB.prepare("INSERT INTO books (name) VALUES (?) RETURNING id, name").bind(name).first();
    return json({ book: result }, 201);
  } catch (error) {
    if (String(error).includes("UNIQUE")) return json({ error: "Книга с таким названием уже существует." }, 409);
    throw error;
  }
}

async function listRanges(request, env) {
  const bookId = integer(new URL(request.url).searchParams.get("bookId"));
  if (!bookId) return json({ error: "Выберите книгу." }, 400);
  const result = await env.DB.prepare(`
    SELECT r.page_start AS pageStart, r.page_end AS pageEnd, COUNT(w.id) AS wordCount
    FROM page_ranges r
    LEFT JOIN words w ON w.book_id = r.book_id AND w.page_start >= r.page_start AND w.page_end <= r.page_end
    WHERE r.book_id = ?
    GROUP BY r.page_start, r.page_end HAVING COUNT(w.id) > 0
    ORDER BY r.page_start, r.page_end
  `).bind(bookId).all();
  return json({ ranges: result.results });
}

async function listWords(request, env) {
  const url = new URL(request.url);
  const start = integer(url.searchParams.get("start"));
  const end = integer(url.searchParams.get("end"));
  const bookId = integer(url.searchParams.get("bookId"));
  const limit = integer(url.searchParams.get("limit"), 1, 200) || 200;
  if (!bookId || !start || !end || end < start) return json({ error: "Выберите книгу и корректный диапазон страниц." }, 400);
  const result = await env.DB.prepare(`
    SELECT id, english AS en, russian AS ru, kazakh AS kk, page_start AS pageStart, page_end AS pageEnd
    FROM words WHERE book_id = ? AND page_start >= ? AND page_end <= ? ORDER BY page_start, english LIMIT ?
  `).bind(bookId, start, end, limit).all();
  return json({ words: result.results });
}

async function extractWords(request, env) {
  if (!(await isAdmin(request, env))) return json({ error: "Сессия администратора истекла." }, 401);
  const form = await request.formData();
  const pageStart = integer(form.get("pageStart"));
  const pageEnd = integer(form.get("pageEnd"));
  const images = form.getAll("images").filter((value) => value instanceof File && value.size > 0);
  if (!pageStart || !pageEnd || pageEnd < pageStart) return json({ error: "Укажите корректные страницы." }, 400);
  if (!images.length || images.length > 8) return json({ error: "Добавьте от 1 до 8 изображений." }, 400);
  if (images.some((file) => file.size > 10 * 1024 * 1024 || !file.type.startsWith("image/"))) {
    return json({ error: "Каждое изображение должно быть JPG, PNG или WebP размером до 10 МБ." }, 400);
  }

  const imageParts = await Promise.all(images.map(async (file) => ({
    type: "image_url",
    image_url: { url: `data:${file.type};base64,${arrayBufferToBase64(await file.arrayBuffer())}` }
  })));
  const schema = {
    type: "array",
    items: {
      type: "object",
      properties: {
        english: { type: "string" }, russian: { type: "string" }, kazakh: { type: "string" },
        pageStart: { type: "integer" }, pageEnd: { type: "integer" }
      },
      required: ["english", "russian", "kazakh", "pageStart", "pageEnd"]
    }
  };
  const prompt = `Read these textbook page photos. Extract only English vocabulary entries that are explicitly visible. Translate each entry into natural Russian and Kazakh. The uploaded range is pages ${pageStart}-${pageEnd}. Set the exact page when visible; otherwise use the supplied range. Do not invent words, sentences, headings, names, or page furniture. Remove duplicates. Return only the requested JSON array.`;
  const model = env.AI_MODEL || "@cf/meta/llama-4-scout-17b-16e-instruct";
  let data;
  try {
    data = await env.AI.run(model, {
      messages: [{ role: "user", content: [{ type: "text", text: prompt }, ...imageParts] }],
      guided_json: schema,
      temperature: 0.1,
      max_tokens: 4096
    });
  } catch (error) {
    console.error("Workers AI extraction failed", error);
    return json({ error: "Cloudflare AI не смог прочитать изображение. Проверьте формат фото и повторите попытку." }, 502);
  }
  const text = typeof data?.response === "string" ? data.response : JSON.stringify(data?.response ?? data);
  let extracted;
  try { extracted = JSON.parse(text || "[]"); } catch { return json({ error: "Cloudflare AI вернул ответ в неизвестном формате. Попробуйте более чёткое фото." }, 502); }
  if (!Array.isArray(extracted)) return json({ error: "Cloudflare AI не нашёл список слов на изображении." }, 422);
  const words = normalizeExtractedWords(extracted, pageStart, pageEnd);
  return json({ words, model, provider: "Cloudflare Workers AI" });
}

async function saveWords(request, env) {
  if (!(await isAdmin(request, env))) return json({ error: "Сессия администратора истекла." }, 401);
  const body = await request.json();
  const bookId = integer(body.bookId);
  const rangeStart = integer(body.rangeStart);
  const rangeEnd = integer(body.rangeEnd);
  if (!bookId || !rangeStart || !rangeEnd || rangeEnd < rangeStart) return json({ error: "Выберите книгу и корректный диапазон подборки." }, 400);
  if (!Array.isArray(body.words) || !body.words.length || body.words.length > 200) return json({ error: "Нет слов для сохранения." }, 400);
  const words = body.words.map((word) => ({
    english: cleanText(word.english), russian: cleanText(word.russian), kazakh: cleanText(word.kazakh),
    pageStart: integer(word.pageStart), pageEnd: integer(word.pageEnd)
  }));
  if (words.some((word) => !word.english || !word.russian || !word.kazakh || !word.pageStart || !word.pageEnd || word.pageEnd < word.pageStart)) {
    return json({ error: "Проверьте пустые поля и номера страниц." }, 400);
  }
  const statements = [env.DB.prepare(`
    INSERT INTO page_ranges (book_id, page_start, page_end) VALUES (?, ?, ?)
    ON CONFLICT(book_id, page_start, page_end) DO NOTHING
  `).bind(bookId, rangeStart, rangeEnd), ...words.map((word) => env.DB.prepare(`
    INSERT INTO words (english, russian, kazakh, page_start, page_end, book_id)
    VALUES (?, ?, ?, ?, ?, ?)
    ON CONFLICT(book_id, english, page_start, page_end) DO UPDATE SET
      russian = excluded.russian, kazakh = excluded.kazakh, updated_at = datetime('now')
  `).bind(word.english, word.russian, word.kazakh, word.pageStart, word.pageEnd, bookId))];
  await env.DB.batch(statements);
  return json({ saved: words.length });
}

async function api(request, env) {
  const { pathname } = new URL(request.url);
  if (pathname === "/api/books" && request.method === "GET") return listBooks(env);
  if (pathname === "/api/ranges" && request.method === "GET") return listRanges(request, env);
  if (pathname === "/api/words" && request.method === "GET") return listWords(request, env);
  if (pathname === "/api/admin/login" && request.method === "POST") return login(request, env);
  if (pathname === "/api/admin/session" && request.method === "GET") return json({ authenticated: await isAdmin(request, env) });
  if (pathname === "/api/admin/extract" && request.method === "POST") return extractWords(request, env);
  if (pathname === "/api/admin/books" && request.method === "POST") return createBook(request, env);
  if (pathname === "/api/admin/words" && request.method === "POST") return saveWords(request, env);
  return json({ error: "Маршрут не найден." }, 404);
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    try {
      const response = url.pathname.startsWith("/api/") ? await api(request, env) : await env.ASSETS.fetch(request);
      const secured = new Response(response.body, response);
      for (const [name, value] of Object.entries(SECURITY_HEADERS)) secured.headers.set(name, value);
      return secured;
    } catch (error) {
      console.error(error);
      return json({ error: "Внутренняя ошибка сервера." }, 500);
    }
  }
};

function arrayBufferToBase64(buffer) {
  const bytes = new Uint8Array(buffer);
  let binary = "";
  const chunkSize = 0x8000;
  for (let index = 0; index < bytes.length; index += chunkSize) binary += String.fromCharCode(...bytes.subarray(index, index + chunkSize));
  return btoa(binary);
}
