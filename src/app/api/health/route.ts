import { pool } from "@/lib/server/postgres";

export async function GET() {
  try {
    const result = await pool.query(
      "SELECT EXISTS (SELECT 1 FROM app_state WHERE id = 1) AS ready"
    );
    const ready = result.rows[0]?.ready === true;
    return Response.json(
      { status: ready ? "ready" : "not_ready" },
      {
        status: ready ? 200 : 503,
        headers: { "Cache-Control": "no-store" },
      }
    );
  } catch {
    return Response.json(
      { status: "not_ready" },
      { status: 503, headers: { "Cache-Control": "no-store" } }
    );
  }
}
