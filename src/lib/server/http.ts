import { NextResponse } from "next/server";

export function json(data: unknown, status = 200, headers?: HeadersInit) {
  return NextResponse.json(data, { status, headers });
}

export function errorResponse(error: unknown) {
  const status = (error as { status?: number }).status || 500;
  const message =
    status === 500
      ? "Something went wrong. Please try again."
      : (error as Error).message || "Request failed";
  if (status === 500) console.error(error);
  return json({ error: message }, status);
}
