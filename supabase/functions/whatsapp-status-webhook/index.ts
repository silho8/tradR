import { createClient } from "npm:@supabase/supabase-js@2";

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });

function toHex(bytes: Uint8Array) {
  return Array.from(bytes, (byte) => byte.toString(16).padStart(2, "0")).join("");
}

async function validSignature(secret: string, body: string, signature: string) {
  if (!signature.startsWith("sha256=")) return false;
  const key = await crypto.subtle.importKey("raw", new TextEncoder().encode(secret), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  const digest = toHex(new Uint8Array(await crypto.subtle.sign("HMAC", key, new TextEncoder().encode(body))));
  const supplied = signature.slice(7).toLowerCase();
  if (digest.length !== supplied.length) return false;
  let diff = 0;
  for (let i = 0; i < digest.length; i++) diff |= digest.charCodeAt(i) ^ supplied.charCodeAt(i);
  return diff === 0;
}

Deno.serve(async (req: Request) => {
  const verifyToken = Deno.env.get("WHATSAPP_WEBHOOK_VERIFY_TOKEN");
  const appSecret = Deno.env.get("WHATSAPP_APP_SECRET");
  if (req.method === "GET") {
    const url = new URL(req.url);
    if (!verifyToken || url.searchParams.get("hub.mode") !== "subscribe" ||
        url.searchParams.get("hub.verify_token") !== verifyToken || !url.searchParams.get("hub.challenge")) {
      return new Response("Forbidden", { status: 403 });
    }
    return new Response(url.searchParams.get("hub.challenge"), { status: 200, headers: { "Content-Type": "text/plain" } });
  }
  if (req.method !== "POST") return json({ error: "Method not allowed." }, 405);
  const supabaseUrl = Deno.env.get("SUPABASE_URL");
  const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  if (!verifyToken || !appSecret || !supabaseUrl || !serviceKey) return json({ error: "WhatsApp status webhook is not configured." }, 503);
  try {
    const rawBody = await req.text();
    if (!await validSignature(appSecret, rawBody, req.headers.get("x-hub-signature-256") ?? "")) return json({ error: "Invalid webhook signature." }, 401);
    const payload = JSON.parse(rawBody);
    const admin = createClient(supabaseUrl, serviceKey, { auth: { autoRefreshToken: false, persistSession: false } });
    let updated = 0;
    for (const entry of payload?.entry ?? []) for (const change of entry?.changes ?? []) for (const status of change?.value?.statuses ?? []) {
      const messageId = String(status?.id ?? "");
      const state = String(status?.status ?? "");
      if (!messageId || !["sent", "delivered", "read", "failed"].includes(state)) continue;
      const timestamp = status?.timestamp ? new Date(Number(status.timestamp) * 1000).toISOString() : new Date().toISOString();
      const providerError = status?.errors?.[0];
      const patch: Record<string, unknown> = { provider_status: state, updated_at: new Date().toISOString() };
      if (state === "delivered") patch.delivered_at = timestamp;
      if (state === "read") patch.read_at = timestamp;
      if (state === "failed") {
        patch.failed_at = timestamp;
        patch.provider_error_code = providerError?.code != null ? String(providerError.code) : "unknown";
        patch.provider_error_message = String(providerError?.title ?? providerError?.message ?? "WhatsApp delivery failed").slice(0, 500);
      }
      const intro = await admin.from("whatsapp_intro_queue").update(patch).eq("provider_message_id", messageId).or("provider_status.is.null,provider_status.neq.read").select("id");
      if (intro.error) throw intro.error;
      updated += intro.data?.length ?? 0;
      const transactional = await admin.from("whatsapp_transactional_queue").update(patch).eq("provider_message_id", messageId).or("provider_status.is.null,provider_status.neq.read").select("id");
      if (transactional.error) throw transactional.error;
      updated += transactional.data?.length ?? 0;
    }
    return json({ received: true, updated });
  } catch (error) {
    console.error("whatsapp-status-webhook failed:", error instanceof Error ? error.message : "unknown");
    return json({ error: "Webhook processing failed." }, 500);
  }
});