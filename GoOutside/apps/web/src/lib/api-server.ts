import { NextRequest, NextResponse } from 'next/server';
import { createClient } from './supabase/server';
import { createClient as createSupabaseClient } from "@supabase/supabase-js";

// Extract bearer token from mobile API requests.
function getBearerToken(req?: NextRequest): string | undefined {
  const authorization = req?.headers.get("authorization");

  return authorization?.match(/^Bearer\s+(\S+)$/i)?.[1];
}

// Supports both mobile bearer tokens and web session cookies.
export async function db(req?: NextRequest) {
  const token = getBearerToken(req);

  if (token) {
    const url = process.env.NEXT_PUBLIC_SUPABASE_URL;

    const key =
      process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ||
      process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;

    if (!url || !key) {
      throw new Error(
        "Missing Supabase URL or public API key."
      );
    }

    return createSupabaseClient(url, key, {
      global: {
        headers: {
          Authorization: `Bearer ${token}`,
        },
      },
      auth: {
        persistSession: false,
        autoRefreshToken: false,
        detectSessionInUrl: false,
      },
    });
  }

  return createClient();
}

export async function identity(req: NextRequest): Promise<string | null> {
  const token = getBearerToken(req);
  const client = await db(req);

  const { data, error } = token
    ? await client.auth.getUser(token)
    : await client.auth.getUser();

  return error ? null : (data.user?.id ?? null);
}

export const jsonError = (message: string, status = 400) =>
  NextResponse.json({ error: message }, { status });


export async function bodyObject(req: NextRequest): Promise<Record<string, unknown> | null> {
  try {
    const value: unknown = await req.json();
    return value !== null && typeof value === 'object' && !Array.isArray(value)
      ? value as Record<string, unknown> : null;
  } catch { return null; }
}
export function pick(value: Record<string, unknown>, fields: readonly string[]) {
  return Object.fromEntries(Object.entries(value).filter(([key]) => fields.includes(key)));
}
export const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
export function validUUID(id: string) { return UUID.test(id); }
export function safeLimit(req: NextRequest, fallback = 50, maximum = 100) {
  const raw = Number(new URL(req.url).searchParams.get('limit') ?? fallback);
  return Number.isInteger(raw) && raw > 0 ? Math.min(raw, maximum) : fallback;
}
export async function failSafe(fn: () => Promise<Response>): Promise<Response> {
  try { return await fn(); }
  catch (error) { console.error('API error:', error); return jsonError('Internal server error', 500); }
}
export type Ctx<T extends string> = { params: Promise<Record<T, string>> };
