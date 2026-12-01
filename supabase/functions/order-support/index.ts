import { createClient } from "npm:@supabase/supabase-js@2";
const corsHeaders = { "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Headers": "authorization, apikey, content-type, x-client-info", "Access-Control-Allow-Methods": "POST, OPTIONS", "Content-Type": "application/json" };
const respond = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: corsHeaders });
const uuid = (value: unknown) => typeof value === "string" && /^[0-9a-f-]{36}$/i.test(value);
Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  if (req.method !== "POST") return respond({ error: "Method not allowed." }, 405);
  const url = Deno.env.get("SUPABASE_URL"), serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  if (!url || !serviceKey) return respond({ error: "Support is temporarily unavailable." }, 503);
  const authorization = req.headers.get("Authorization") ?? "", token = authorization.startsWith("Bearer ") ? authorization.slice(7) : "";
  if (!token) return respond({ error: "Sign in to contact tradR Support." }, 401);
  const admin = createClient(url, serviceKey, { auth: { autoRefreshToken: false, persistSession: false } });
  try {
    const { data: authData, error: authError } = await admin.auth.getUser(token), user = authData.user;
    if (authError || !user) return respond({ error: "Your session is invalid. Sign in again." }, 401);
    const body = await req.json().catch(() => ({}));
    const action = typeof body.action === "string" ? body.action : "create";
    const orderId = typeof body.order_id === "string" ? body.order_id : "";
    if (!uuid(orderId)) return respond({ error: "A valid order is required." }, 400);
    const { data: order, error: orderError } = await admin.from("orders")
      .select("id,public_order_number,buyer_id,vendor_id,payment_status,vendor:vendors(id,profile_id,shop_name)")
      .eq("id", orderId).maybeSingle();
    if (orderError) throw orderError;
    if (!order) return respond({ error: "That order could not be found." }, 404);
    const vendor = Array.isArray(order.vendor) ? order.vendor[0] : order.vendor;
    const isParticipant = order.buyer_id === user.id || vendor?.profile_id === user.id;
    if (!isParticipant) return respond({ error: "Only the buyer or seller on this order can access its support conversation." }, 403);

    const { data: supportCase, error: caseError } = await admin.from("seller_reports")
      .select("id,status,created_at,details,reporter_id")
      .eq("order_id", orderId).eq("reason", "order_support")
      .order("created_at", { ascending: false }).limit(1).maybeSingle();
    if (caseError) throw caseError;

    if (action === "load") {
      if (!supportCase) return respond({ support_case: null, messages: [] });
      const { data: messages, error } = await admin.from("order_support_messages")
        .select("id,report_id,order_id,sender_id,body,recipient_read_at,created_at")
        .eq("report_id", supportCase.id).order("created_at", { ascending: true }).limit(300);
      if (error) throw error;
      await admin.from("order_support_messages").update({ recipient_read_at: new Date().toISOString() })
        .eq("report_id", supportCase.id).neq("sender_id", user.id).is("recipient_read_at", null);
      return respond({ support_case: supportCase, messages: messages ?? [] });
    }

    if (action === "reply") {
      const message = typeof body.message === "string" ? body.message.trim() : "";
      if (!supportCase || !["pending", "reviewing"].includes(supportCase.status)) return respond({ error: "This support case is closed. You can still read its history." }, 409);
      if (!message || message.length > 3000) return respond({ error: "Write a message between 1 and 3,000 characters." }, 400);
      const { data, error } = await admin.from("order_support_messages").insert({
        report_id: supportCase.id, order_id: orderId, sender_id: user.id, body: message,
      }).select("id,report_id,order_id,sender_id,body,recipient_read_at,created_at").single();
      if (error) throw error;
      return respond({ success: true, message: data });
    }

    if (action !== "create") return respond({ error: "Unknown support action." }, 400);
    const details = typeof body.details === "string" ? body.details.trim() : "";
    if (details.length < 20 || details.length > 3000) return respond({ error: "Tell us what happened in at least 20 characters." }, 400);
    if (supportCase && ["pending", "reviewing"].includes(supportCase.status)) {
      const { data: messages, error } = await admin.from("order_support_messages")
        .select("id,report_id,order_id,sender_id,body,recipient_read_at,created_at")
        .eq("report_id", supportCase.id).order("created_at", { ascending: true }).limit(300);
      if (error) throw error;
      return respond({ success: true, case_id: supportCase.id, already_open: true, support_case: supportCase, messages: messages ?? [] });
    }
    if (order.payment_status !== "succeeded") return respond({ error: "This order is not eligible for a new support case." }, 409);

    const { data: report, error: reportError } = await admin.from("seller_reports").insert({
      reporter_id: user.id, vendor_id: order.vendor_id, listing_id: null, order_id: orderId,
      reason: "order_support", details, evidence_paths: [], status: "pending",
    }).select("id,status,created_at,details,reporter_id").single();
    if (reportError) {
      if (reportError.code === "23505") return respond({ error: "A support case is already open for this order. Refresh the conversation." }, 409);
      throw reportError;
    }
    const { error: freezeError } = await admin.from("orders").update({ payment_status: "disputed", updated_at: new Date().toISOString() })
      .eq("id", orderId).eq("payment_status", "succeeded");
    if (freezeError) {
      await admin.from("seller_reports").delete().eq("id", report.id);
      throw freezeError;
    }
    const { data: firstMessage, error: messageError } = await admin.from("order_support_messages").insert({
      report_id: report.id, order_id: orderId, sender_id: user.id, body: details,
    }).select("id,report_id,order_id,sender_id,body,recipient_read_at,created_at").single();
    if (messageError) throw messageError;
    const recipientIds = [...new Set([order.buyer_id, vendor?.profile_id].filter((id): id is string => typeof id === "string" && id !== user.id))];
    if (recipientIds.length) await admin.from("notifications").insert(recipientIds.map(userId => ({
      user_id: userId, kind: "report_status", title: "Order sent to tradR Support",
      message: `A support case has been opened for order ${order.public_order_number}. You can now exchange messages with the tradR. review team here.`,
      entity_type: "report", entity_id: report.id,
    })));
    return respond({ success: true, case_id: report.id, already_open: false, support_case: report, messages: firstMessage ? [firstMessage] : [] });
  } catch (error) {
    console.error("order-support failed:", error instanceof Error ? error.message : "unknown");
    return respond({ error: error instanceof Error ? error.message.slice(0, 220) : "Could not update the support conversation." }, 400);
  }
});
