import { createClient } from "npm:@supabase/supabase-js@2";

const headers = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, apikey, content-type, x-client-info",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Content-Type": "application/json",
};
const respond = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers });
const esc = (value: string) =>
  value.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c] ?? c));

function normalizePhone(value: string | null | undefined): string | null {
  if (!value) return null;
  let digits = value.replace(/\D/g, "");
  if (digits.startsWith("0")) digits = "234" + digits.slice(1);
  else if (!digits.startsWith("234") && digits.length === 10) digits = "234" + digits;
  return /^234[789]\d{9}$/.test(digits) ? "+" + digits : null;
}

async function logAttempt(admin: ReturnType<typeof createClient>, data: {
  delivery_id: string; order_id: string; recipient_user_id: string;
  channel: "email" | "whatsapp"; status: "sent" | "failed" | "skipped";
  provider_message_id?: string | null; error_code?: string | null;
}) {
  const { error } = await admin.from("delivery_notification_logs").insert({
    ...data,
    sent_at: data.status === "sent" ? new Date().toISOString() : null,
  });
  if (error) console.error("Could not write delivery notification audit record.");
}

async function sendMetaTemplate(
  token: string, phoneId: string, version: string, to: string,
  templateName: string, parameters: Array<{ type: string; text: string }> = [],
) {
  const components = parameters.length
    ? [{ type: "body", parameters: parameters.map((parameter) => ({ type: parameter.type, text: parameter.text })) }]
    : [];
  const response = await fetch(`https://graph.facebook.com/${version}/${phoneId}/messages`, {
    method: "POST",
    headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
    body: JSON.stringify({
      messaging_product: "whatsapp", to, type: "template",
      template: { name: templateName, language: { code: "en" }, ...(components.length ? { components } : {}) },
    }),
  });
  const result = await response.json().catch(() => ({}));
  if (!response.ok) {
    const error = result?.error;
    return { ok: false, errorCode: String(error?.code ?? response.status), messageId: null as string | null };
  }
  return { ok: true, errorCode: null, messageId: result?.messages?.[0]?.id ?? null };
}

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers });
  if (req.method !== "POST") return respond({ error: "Method not allowed." }, 405);

  const url = Deno.env.get("SUPABASE_URL");
  const service = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  if (!url || !service) return respond({ error: "Notification service is not configured." }, 503);
  const authorization = req.headers.get("Authorization") ?? "";
  const token = authorization.startsWith("Bearer ") ? authorization.slice(7) : "";
  if (!token) return respond({ error: "Sign in to send your handover code." }, 401);

  const admin = createClient(url, service, { auth: { autoRefreshToken: false, persistSession: false } });
  try {
    const { data: authData, error: authError } = await admin.auth.getUser(token);
    const user = authData.user;
    if (authError || !user) return respond({ error: "Your session is invalid. Sign in again." }, 401);
    const body = await req.json().catch(() => ({}));
    const deliveryId = typeof body.delivery_id === "string" ? body.delivery_id : "";
    const code = typeof body.code === "string" ? body.code.trim().toUpperCase() : "";
    if (!/^[0-9a-f-]{36}$/i.test(deliveryId) || !/^[A-Z0-9]{8}$/.test(code)) {
      return respond({ error: "A valid delivery and handover code are required." }, 400);
    }

    const { data: valid, error: validationError } = await admin.rpc("delivery_code_matches_for_notification", {
      p_delivery_id: deliveryId, p_code: code, p_buyer_id: user.id,
    });
    if (validationError) throw validationError;
    if (valid !== true) return respond({ error: "This code is no longer valid. Generate a fresh code and try again." }, 403);

    const { data: delivery, error: deliveryError } = await admin.from("deliveries")
      .select("id,order_id,orders(id,public_order_number,buyer_contact_snapshot)")
      .eq("id", deliveryId).maybeSingle();
    if (deliveryError) throw deliveryError;
    if (!delivery) return respond({ error: "Delivery not found." }, 404);
    const order = Array.isArray(delivery.orders) ? delivery.orders[0] : delivery.orders;
    if (!order) return respond({ error: "Order not found." }, 404);

    const outcomes: Record<string, string> = {};
    const emailKey = Deno.env.get("RESEND_API_KEY");
    if (emailKey && user.email) {
      const html = `<div style="font-family:Arial,sans-serif;max-width:560px;margin:auto;color:#172b3a"><div style="background:#102a43;color:#c6e28b;padding:20px;font-size:24px;font-weight:bold">tradR.</div><div style="padding:24px"><p style="font-size:12px;letter-spacing:1px;color:#718096">SECURE ORDER HANDOVER</p><h1>Your one-time handover code</h1><p>Use this code only when the delivery person is physically with you.</p><div style="background:#f2f5f0;padding:20px;text-align:center;border-radius:10px;font-size:32px;font-weight:bold;letter-spacing:6px">${esc(code)}</div><p>Order: <strong>${esc(order.public_order_number)}</strong></p><p>This code expires in 24 hours. Generating a new code immediately invalidates this one. Never share it early or with anyone claiming to be support.</p><p style="color:#718096;font-size:12px">This is an automated message from tradR. Notification.</p></div></div>`;
      const response = await fetch("https://api.resend.com/emails", {
        method: "POST",
        headers: { Authorization: `Bearer ${emailKey}`, "Content-Type": "application/json" },
        body: JSON.stringify({ from: "tradR. Notification <support@tradrr.store>", to: [user.email], subject: `Your tradR. handover code · ${order.public_order_number}`, html }),
      });
      const result = await response.json().catch(() => ({}));
      if (response.ok) {
        outcomes.email = "sent";
        await logAttempt(admin, { delivery_id: deliveryId, order_id: order.id, recipient_user_id: user.id, channel: "email", status: "sent", provider_message_id: result?.id ?? null });
      } else {
        outcomes.email = "failed";
        await logAttempt(admin, { delivery_id: deliveryId, order_id: order.id, recipient_user_id: user.id, channel: "email", status: "failed", error_code: String(response.status) });
      }
    } else {
      outcomes.email = "skipped";
      await logAttempt(admin, { delivery_id: deliveryId, order_id: order.id, recipient_user_id: user.id, channel: "email", status: "skipped", error_code: user.email ? "resend_not_configured" : "no_account_email" });
    }

    const phone = normalizePhone(order.buyer_contact_snapshot?.phone);
    const waToken = Deno.env.get("WHATSAPP_ACCESS_TOKEN");
    const phoneId = Deno.env.get("WHATSAPP_PHONE_NUMBER_ID");
    const apiVersion = Deno.env.get("WHATSAPP_API_VERSION");
    const introTemplate = Deno.env.get("WHATSAPP_INTRO_TEMPLATE_NAME");
    const codeTemplate = Deno.env.get("WHATSAPP_DELIVERY_CODE_TEMPLATE_NAME");
    if (!phone || !waToken || !phoneId || !apiVersion || !introTemplate || !codeTemplate) {
      outcomes.whatsapp = "skipped";
      await logAttempt(admin, { delivery_id: deliveryId, order_id: order.id, recipient_user_id: user.id, channel: "whatsapp", status: "skipped", error_code: !phone ? "invalid_buyer_phone" : "whatsapp_template_or_credentials_not_configured" });
    } else {
      const { data: introduction, error: introLookupError } = await admin.from("whatsapp_contact_introductions")
        .select("phone_e164").eq("phone_e164", phone).maybeSingle();
      if (introLookupError) throw introLookupError;
      let introSent = !!introduction;
      if (!introSent) {
        const introResult = await sendMetaTemplate(waToken, phoneId, apiVersion, phone, introTemplate);
        if (introResult.ok) {
          introSent = true;
          await admin.from("whatsapp_contact_introductions").upsert({
            phone_e164: phone, intro_sent_at: new Date().toISOString(), intro_template_name: introTemplate,
          }, { onConflict: "phone_e164" });
        } else {
          outcomes.whatsapp = "failed";
          await logAttempt(admin, { delivery_id: deliveryId, order_id: order.id, recipient_user_id: user.id, channel: "whatsapp", status: "failed", error_code: "intro_template_" + introResult.errorCode });
        }
      }
      if (introSent) {
        const waResult = await sendMetaTemplate(waToken, phoneId, apiVersion, phone, codeTemplate, [{ type: "text", text: code }]);
        outcomes.whatsapp = waResult.ok ? "sent" : "failed";
        await logAttempt(admin, {
          delivery_id: deliveryId, order_id: order.id, recipient_user_id: user.id, channel: "whatsapp",
          status: waResult.ok ? "sent" : "failed",
          provider_message_id: waResult.messageId,
          error_code: waResult.errorCode ? "delivery_template_" + waResult.errorCode : null,
        });
      }
    }

    return respond({ success: true, channels: outcomes });
  } catch (error) {
    console.error("send-delivery-code-notifications failed:", error instanceof Error ? error.message : "unknown error");
    return respond({ error: "Could not send handover notifications." }, 500);
  }
});