interface Env {
  ASSETS: Fetcher;
  DB?: D1Database;
}

const JSON_HEADERS = {
  "Content-Type": "application/json; charset=utf-8",
  "Cache-Control": "no-store",
};

function json(data: unknown, status = 200): Response {
  return new Response(JSON.stringify(data), { status, headers: JSON_HEADERS });
}

function cleanText(input: unknown, maxLen: number): string {
  if (typeof input !== "string") return "";
  return input.replace(/\s+/g, " ").trim().slice(0, maxLen);
}

async function ensureTables(db: D1Database): Promise<void> {
  await db.batch([
    db.prepare(
      "CREATE TABLE IF NOT EXISTS likes (obra_id TEXT PRIMARY KEY, count INTEGER NOT NULL DEFAULT 0, updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP)"
    ),
    db.prepare(
      "CREATE TABLE IF NOT EXISTS guestbook (id INTEGER PRIMARY KEY AUTOINCREMENT, nombre TEXT NOT NULL, ubicacion TEXT NOT NULL DEFAULT '', mensaje TEXT NOT NULL, created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP)"
    ),
  ]);
}

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    const url = new URL(request.url);

    if (url.pathname === "/api/health") {
      return json({ ok: true, hasDb: Boolean(env.DB) });
    }

    if (url.pathname === "/api/likes") {
      if (!env.DB) {
        return json({ ok: true, mode: "static", likes: {} });
      }
      try {
        await ensureTables(env.DB);
        if (request.method === "GET") {
          const rows = await env.DB.prepare("SELECT obra_id, count FROM likes").all<{
            obra_id: string;
            count: number;
          }>();
          const likes: Record<string, number> = {};
          for (const r of rows.results ?? []) {
            likes[r.obra_id] = r.count;
          }
          return json({ ok: true, mode: "d1", likes });
        }

        if (request.method === "POST") {
          const body = (await request.json().catch(() => null)) as { obraId?: unknown } | null;
          const obraId = cleanText(body?.obraId, 80);
          if (!obraId || !/^[a-z0-9_-]+$/i.test(obraId)) {
            return json({ ok: false, error: "Identificador de obra no válido." }, 400);
          }
          await env.DB.prepare(
            "INSERT INTO likes (obra_id, count, updated_at) VALUES (?, 1, CURRENT_TIMESTAMP) ON CONFLICT(obra_id) DO UPDATE SET count = count + 1, updated_at = CURRENT_TIMESTAMP"
          )
            .bind(obraId)
            .run();
          const row = await env.DB.prepare("SELECT count FROM likes WHERE obra_id = ?")
            .bind(obraId)
            .first<{ count: number }>();
          return json({ ok: true, obraId, count: row?.count ?? 1 });
        }

        return json({ ok: false, error: "Método no permitido" }, 405);
      } catch (err) {
        console.error(JSON.stringify({ event: "likes_error", message: String(err) }));
        return json({ ok: false, error: "Error al gestionar los me gusta." }, 500);
      }
    }

    if (url.pathname === "/api/guestbook") {
      if (!env.DB) {
        return json({ ok: true, mode: "static", entries: [] });
      }
      try {
        await ensureTables(env.DB);
        if (request.method === "GET") {
          const rows = await env.DB.prepare(
            "SELECT id, nombre, ubicacion, mensaje, created_at FROM guestbook ORDER BY id DESC LIMIT 100"
          ).all<{
            id: number;
            nombre: string;
            ubicacion: string;
            mensaje: string;
            created_at: string;
          }>();
          return json({ ok: true, mode: "d1", entries: rows.results ?? [] });
        }

        if (request.method === "POST") {
          const body = (await request.json().catch(() => null)) as {
            nombre?: unknown;
            ubicacion?: unknown;
            mensaje?: unknown;
            website?: unknown;
          } | null;

          // Honeypot anti-spam check
          if (typeof body?.website === "string" && body.website.trim().length > 0) {
            return json({ ok: true, ignored: true }, 200);
          }

          const nombre = cleanText(body?.nombre, 60);
          const ubicacion = cleanText(body?.ubicacion, 60);
          const mensaje = cleanText(body?.mensaje, 500);

          if (nombre.length < 2) {
            return json({ ok: false, error: "Por favor, escribe tu nombre." }, 400);
          }
          if (mensaje.length < 3) {
            return json({ ok: false, error: "Por favor, escribe un mensaje para Pepi." }, 400);
          }

          const res = await env.DB.prepare(
            "INSERT INTO guestbook (nombre, ubicacion, mensaje) VALUES (?, ?, ?) RETURNING id, nombre, ubicacion, mensaje, created_at"
          )
            .bind(nombre, ubicacion, mensaje)
            .first<{
              id: number;
              nombre: string;
              ubicacion: string;
              mensaje: string;
              created_at: string;
            }>();

          return json({ ok: true, entry: res }, 201);
        }

        return json({ ok: false, error: "Método no permitido" }, 405);
      } catch (err) {
        console.error(JSON.stringify({ event: "guestbook_error", message: String(err) }));
        return json({ ok: false, error: "No se pudo guardar el mensaje." }, 500);
      }
    }

    return env.ASSETS.fetch(request);
  },
} satisfies ExportedHandler<Env>;
