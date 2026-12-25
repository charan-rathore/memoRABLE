import { z } from "zod";

const exchange = z.object({
  code: z.string().min(1).max(2048),
  verifier: z.string().regex(/^[\w-]{43}$/),
}).strict();
const headers = { "Cache-Control": "no-store" };
const fail = (status: number) => new Response(null, { status, headers });

// Authentication only. The reviewed draft goes directly from browser to Gmail.
export async function POST(request: Request) {
  const origin = process.env.GMAIL_ORIGIN;
  const id = process.env.NEXT_PUBLIC_GMAIL_CLIENT_ID;
  const secret = process.env.GMAIL_CLIENT_SECRET;
  if (!origin || !id || !secret) return fail(503);
  if (request.headers.get("origin") !== origin || request.headers.get("content-type") !== "application/json") return fail(403);
  if (Number(request.headers.get("content-length")) > 4096) return fail(413);
  const input = exchange.safeParse(await request.json().catch(() => null));
  if (!input.success) return fail(400);
  try {
    const result = await fetch("https://oauth2.googleapis.com/token", {
      method: "POST", redirect: "error", cache: "no-store", signal: AbortSignal.timeout(15000),
      body: new URLSearchParams({
        client_id: id, client_secret: secret, grant_type: "authorization_code",
        redirect_uri: origin + "/gmail/callback", code: input.data.code, code_verifier: input.data.verifier,
      }),
    });
    if (!result.ok) return fail(401);
    const data = await result.json();
    if (!data.access_token || !data.scope?.split(" ").includes("https://www.googleapis.com/auth/gmail.compose")) return fail(403);
    return Response.json({ token: data.access_token }, { headers });
  } catch { return fail(502); }
}
