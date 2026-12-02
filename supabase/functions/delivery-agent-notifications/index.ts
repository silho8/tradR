import { createClient } from "npm:@supabase/supabase-js@2";

const headers = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, apikey, content-type, x-client-info",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Content-Type": "application/json",
};
const respond = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers });
const esc = (value: string) => value.replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c] ?? c));

function normalizePhone(value: string | null | undefined): string | null {
  if (!value) return null;
  let digits = value.replace(/\D/g, "");
  if (digits.startsWith("0")) digits = "234" + digits.slice(1);
  else if (!digits.startsWith("234") && digits.length === 10) digits = "234" + digits;
  return /^234[789]\d{9}$/.test(digits) ? "+" + digits : null;
}

async function sendEmail(key: string, to: string, subject: string, html: string): Promise<{ ok: boolean; error: string | null }> {
  const response = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
    body: JSON.stringify({ from: "tradR. <support@tradrr.store>", to: [to], subject, html }),
  });
  if (!response.ok) {
    const providerBody = (await response.text()).slice(0, 400);
    console.error("Agent email failed:", response.status, providerBody);
    return { ok: false, error: `Resend returned HTTP ${response.status}: ${providerBody}` };
  }
  return { ok: true, error: null };
}

async function sendMetaTemplate(token: string, phoneId: string, version: string, to: string, templateName: string, parameters: string[] = []) {
  const components = parameters.length ? [{ type: "body", parameters: parameters.map(text => ({ type: "text", text })) }] : [];
  const response = await fetch(`https://graph.facebook.com/${version}/${phoneId}/messages`, {
    method: "POST",
    headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
    body: JSON.stringify({
      messaging_product: "whatsapp", to, type: "template",
      template: { name: templateName, language: { code: "en" }, ...(components.length ? { components } : {}) },
    }),
  });
  const result = await response.json().catch(() => ({}));
  if (!response.ok) return { ok: false, error: String(result?.error?.code ?? response.status), messageId: null as string | null };
  return { ok: true, error: null, messageId: result?.messages?.[0]?.id ?? null };
}

async function sendApplicantWhatsApp(admin: ReturnType<typeof createClient>, agent: {
  id: string; phone: string; display_name: string; whatsapp_consent_at: string | null;
}, approved: boolean) {
  if (!agent.whatsapp_consent_at) return { sent: false, reason: "consent_not_recorded" };
  const phone = normalizePhone(agent.phone);
  const token = Deno.env.get("WHATSAPP_ACCESS_TOKEN");
  const phoneId = Deno.env.get("WHATSAPP_PHONE_NUMBER_ID");
  const version = Deno.env.get("WHATSAPP_API_VERSION");
  const introTemplate = Deno.env.get("WHATSAPP_INTRO_TEMPLATE_NAME");
  const statusTemplate = Deno.env.get("WHATSAPP_AGENT_STATUS_TEMPLATE_NAME") ?? "tradr_agent_application_status";
  if (!phone || !token || !phoneId || !version || !introTemplate || !statusTemplate) {
    return { sent: false, reason: !phone ? "invalid_whatsapp_number" : "whatsapp_template_or_credentials_not_configured" };
  }

  const { data: intro, error: introError } = await admin.from("whatsapp_contact_introductions")
    .select("phone_e164").eq("phone_e164", phone).maybeSingle();
  if (introError) throw introError;
  if (!intro) {
    const welcome = await sendMetaTemplate(token, phoneId, version, phone, introTemplate);
    if (!welcome.ok) return { sent: false, reason: "intro_template_" + welcome.error };
    const { error: saveIntroError } = await admin.from("whatsapp_contact_introductions").upsert({
      phone_e164: phone, intro_sent_at: new Date().toISOString(), intro_template_name: introTemplate,
    }, { onConflict: "phone_e164" });
    if (saveIntroError) throw saveIntroError;
  }

  const statusText = approved
    ? "approved. You can now open Errand and accept available delivery jobs."
    : "not approved. Contact tradR. support if you need clarification.";
  const result = await sendMetaTemplate(token, phoneId, version, phone, statusTemplate, [statusText]);
  return { sent: result.ok, reason: result.error ? "status_template_" + result.error : null, messageId: result.messageId };
}

Deno.serve(async req => {
  if (req.method === "OPTIONS") return new Response("ok", { headers });
  if (req.method !== "POST") return respond({ error: "Method not allowed." }, 405);
  const url = Deno.env.get("SUPABASE_URL");
  const service = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  const emailKey = Deno.env.get("RESEND_API_KEY");
  if (!url || !service) return respond({ error: "Agent notification service is not configured." }, 503);
  const bearer = req.headers.get("Authorization") ?? "";
  const token = bearer.startsWith("Bearer ") ? bearer.slice(7) : "";
  if (!token) return respond({ error: "Sign in to continue." }, 401);
  const admin = createClient(url, service, { auth: { autoRefreshToken: false, persistSession: false } });

  try {
    const { data: auth, error: authError } = await admin.auth.getUser(token);
    const actor = auth.user;
    if (authError || !actor) return respond({ error: "Your session is invalid. Sign in again." }, 401);
    const body = await req.json().catch(() => ({}));

    if (body.action === "application_submitted") {
      const { data: agent, error } = await admin.from("delivery_agents")
        .select("id,user_id,display_name,phone,status,created_at").eq("user_id", actor.id).maybeSingle();
      if (error) throw error;
      if (!agent || agent.status !== "pending") return respond({ error: "No pending delivery-agent application was found." }, 404);
      if (!actor.email) return respond({ error: "No email address is attached to this applicant account." }, 422);
      if (!emailKey) return respond({ error: "Resend is not configured: RESEND_API_KEY is missing from the Edge Function secrets." }, 503);
      const name = esc(agent.display_name);
      const date = new Date(agent.created_at).toLocaleString("en-NG", { timeZone: "Africa/Lagos" }) + " WAT";
      const applicantHtml = `<div style="font-family:Arial,sans-serif;max-width:580px;margin:auto;color:#172b3a"><div style="background:#102a43;color:#c6e28b;padding:22px;font-size:24px;font-weight:bold">tradR.</div><div style="padding:28px 22px"><p style="color:#718096;font-size:12px;font-weight:bold;letter-spacing:1.5px">ERRAND · DELIVERY NETWORK</p><h1>We’ve received your application.</h1><p>Hi ${name},</p><p>Your application to become a tradR. Errand delivery agent has been submitted successfully. Our team will review your LCU student proof and selfie before making a decision.</p><div style="background:#f3f6f2;padding:16px;border-radius:8px"><p><strong>Application status:</strong> Pending review</p><p><strong>Submitted:</strong> ${date}</p></div><p>We’ll notify you in Errand, by email and on WhatsApp when a decision is made.</p><p><a href="https://errand.tradrr.store/" style="display:inline-block;background:#c6e28b;color:#102a43;padding:13px 18px;text-decoration:none;font-weight:bold">Open tradR. Errand</a></p><p style="color:#687782;font-size:13px">Need help? Reply to this email or contact support@tradrr.store.</p></div></div>`;
      const adminHtml = `<div style="font-family:Arial,sans-serif;max-width:580px;margin:auto;color:#172b3a"><div style="background:#102a43;color:#c6e28b;padding:22px;font-size:24px;font-weight:bold">tradR. Admin</div><div style="padding:28px 22px"><h1>New delivery-agent application</h1><p>A new Errand application is waiting for review.</p><p><strong>Name:</strong> ${name}<br/><strong>WhatsApp:</strong> ${esc(agent.phone)}<br/><strong>Status:</strong> Pending review<br/><strong>Submitted:</strong> ${date}</p><p>Open Admin and review the applicant’s LCU student proof and selfie.</p><p><a href="https://admin.tradrr.store/" style="display:inline-block;background:#c6e28b;color:#102a43;padding:13px 18px;text-decoration:none;font-weight:bold">Open Admin dashboard</a></p></div></div>`;
      const [applicantResult, adminResult] = await Promise.all([
        sendEmail(emailKey, actor.email, "We received your tradR. Errand agent application", applicantHtml),
        sendEmail(emailKey, "support@tradrr.store", `New delivery-agent application: ${agent.display_name}`, adminHtml),
      ]);
      return respond({
        success: applicantResult.ok,
        applicant_email_sent: applicantResult.ok,
        applicant_email_error: applicantResult.error,
        admin_email_sent: adminResult.ok,
        admin_email_error: adminResult.error,
      });
    }

    if (body.action === "status_updated") {
      if (actor.app_metadata?.role !== "admin") return respond({ error: "Admin access is required." }, 403);
      const id = typeof body.agent_id === "string" ? body.agent_id : "";
      const status = body.status;
      if (!/^[0-9a-f-]{36}$/i.test(id) || !["approved", "suspended"].includes(status)) {
        return respond({ error: "A valid agent and review status are required." }, 400);
      }
      const { data: agent, error } = await admin.from("delivery_agents")
        .select("id,user_id,display_name,phone,status,whatsapp_consent_at,identity_verified_at").eq("id", id).maybeSingle();
      if (error) throw error;
      if (!agent || agent.status !== status) return respond({ error: "The agent review status could not be verified." }, 409);
      const { data: account, error: accountError } = await admin.auth.admin.getUserById(agent.user_id);
      if (accountError) throw accountError;
      const recipient = account.user?.email;
      if (!recipient) return respond({ error: "The applicant account has no email address." }, 404);
      if (!emailKey) return respond({ error: "Resend is not configured: RESEND_API_KEY is missing from the Edge Function secrets." }, 503);

      const approved = status === "approved";
      const rejected = !approved && !agent.identity_verified_at;
      const subject = approved ? "Your tradR. Errand application is approved" : rejected ? "Your tradR. Errand application was not approved" : "An update about your tradR. Errand agent access";
      const heading = approved ? "You’re approved!" : rejected ? "Your application was not approved" : "Your agent access has changed";
      const message = approved
        ? "Your LCU student proof has been verified. You can now open Errand and accept available delivery jobs."
        : rejected
          ? "The review team could not approve your delivery-agent application at this time. Contact tradR. support if you need clarification."
          : "Your tradR. Errand delivery-agent access is currently suspended. Please contact the tradR. team if you need clarification.";
      const html = `<div style="font-family:Arial,sans-serif;max-width:580px;margin:auto;color:#172b3a"><div style="background:#102a43;color:#c6e28b;padding:22px;font-size:24px;font-weight:bold">tradR.</div><div style="padding:28px 22px"><p style="color:#718096;font-size:12px;font-weight:bold;letter-spacing:1.5px">ERRAND · APPLICATION UPDATE</p><h1>${heading}</h1><p>Hi ${esc(agent.display_name)},</p><p>${message}</p><p><a href="https://errand.tradrr.store/" style="display:inline-block;background:#c6e28b;color:#102a43;padding:13px 18px;text-decoration:none;font-weight:bold">Open tradR. Errand</a></p><p style="color:#687782;font-size:13px">Need help? Reply to this email or contact support@tradrr.store.</p></div></div>`;
      const emailResult = await sendEmail(emailKey, recipient, subject, html);
      const whatsapp = { sent: false, reason: "queued_by_database_trigger" };
      return respond({
        success: emailResult.ok,
        applicant_email_sent: emailResult.ok,
        applicant_email_error: emailResult.error,
        applicant_whatsapp_sent: whatsapp.sent,
        whatsapp_reason: whatsapp.reason ?? null,
      });
    }
    return respond({ error: "Unknown notification action." }, 400);
  } catch (error) {
    console.error("delivery-agent-notifications failed:", error instanceof Error ? error.message : "unknown");
    return respond({ error: "Could not send the delivery-agent notification." }, 500);
  }
});
