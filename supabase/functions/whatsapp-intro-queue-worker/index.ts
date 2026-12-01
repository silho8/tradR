import { createClient } from "npm:@supabase/supabase-js@2";
const json=(body:unknown,status=200)=>new Response(JSON.stringify(body),{status,headers:{"Content-Type":"application/json"}});
function normalizePhone(value:string):string|null{let d=value.replace(/\D/g,"");if(d.startsWith("0"))d="234"+d.slice(1);else if(!d.startsWith("234")&&d.length===10)d="234"+d;return /^234[789]\d{9}$/.test(d)?"+"+d:null;}
Deno.serve(async(req:Request)=>{
 if(req.method!=="POST")return json({error:"Method not allowed."},405);
 const url=Deno.env.get("SUPABASE_URL"),serviceKey=Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
 const waToken=Deno.env.get("WHATSAPP_ACCESS_TOKEN"),phoneId=Deno.env.get("WHATSAPP_PHONE_NUMBER_ID");
 const version=Deno.env.get("WHATSAPP_API_VERSION")??"v22.0";
 const missing=[["SUPABASE_URL",url],["SUPABASE_SERVICE_ROLE_KEY",serviceKey],["WHATSAPP_ACCESS_TOKEN",waToken],["WHATSAPP_PHONE_NUMBER_ID",phoneId]].filter(([,v])=>!v).map(([k])=>k);
 if(missing.length)return json({success:false,error:"WhatsApp worker configuration is incomplete.",missing},503);
 const admin=createClient(url!,serviceKey!,{auth:{autoRefreshToken:false,persistSession:false}});
 try{
  const supplied=req.headers.get("x-cron-secret")??"";
  const {data:secretRow,error:secretError}=await admin.from("whatsapp_worker_secrets_internal").select("secret").eq("name","intro_queue_worker").maybeSingle();
  if(secretError||!secretRow?.secret||supplied!==secretRow.secret)return json({error:"Unauthorized worker invocation."},401);

  const {data:config,error:configError}=await admin.from("whatsapp_intro_worker_config").select("waba_id,template_name").eq("id",true).maybeSingle();
  if(configError)throw configError;
  const wabaId=String(config?.waba_id??Deno.env.get("WHATSAPP_BUSINESS_ACCOUNT_ID")??Deno.env.get("WHATSAPP_WABA_ID")??"").trim();
  const templateName=String(config?.template_name??Deno.env.get("WHATSAPP_INTRO_TEMPLATE_NAME")??Deno.env.get("WHATSAPP_WELCOME_TEMPLATE")??"tradr_welcome").trim();
  if(!wabaId)return json({success:true,paused:true,reason:"waba_id_required",template:templateName,sent:0,note:"The queue is safely paused until the WhatsApp Business Account ID is configured."});

  const statusUrl=new URL(`https://graph.facebook.com/${version}/${wabaId}/message_templates`);
  statusUrl.searchParams.set("name",templateName);statusUrl.searchParams.set("fields","name,status,language");
  const statusResponse=await fetch(statusUrl,{headers:{Authorization:`Bearer ${waToken}`}});
  const statusPayload=await statusResponse.json().catch(()=>({}));
  if(!statusResponse.ok||statusPayload?.error){console.error("Meta template status lookup failed:",statusPayload?.error?.code??statusResponse.status);return json({error:"Could not verify the introductory template status; queue remains untouched."},502);}
  const templates=Array.isArray(statusPayload?.data)?statusPayload.data:[];
  const template=templates.find((item:any)=>item.name===templateName);
  if(!template)return json({success:true,paused:true,template:templateName,template_status:"not_found",sent:0,note:"Queue retained until the configured template is visible in WhatsApp Manager."});
  if(template.status!=="APPROVED")return json({success:true,paused:true,template:templateName,template_status:template.status,sent:0,note:"No messages sent because Meta has not approved the template."});
  const language=String(template.language||"en");
  await admin.from("whatsapp_intro_queue").update({status:"pending",next_attempt_at:new Date().toISOString(),updated_at:new Date().toISOString()}).eq("status","processing").lt("updated_at",new Date(Date.now()-15*60*1000).toISOString());
  const {data:rows,error:queueError}=await admin.from("whatsapp_intro_queue").select("id,phone_e164,user_id,attempt_count").in("status",["pending","failed"]).lte("next_attempt_at",new Date().toISOString()).lt("attempt_count",12).order("created_at",{ascending:true}).limit(10);
  if(queueError)throw queueError;
  let sent=0,failed=0,skipped=0;const results:Array<{id:string;result:string}>=[];
  for(const row of rows??[]){
   const phone=normalizePhone(row.phone_e164);
   if(!phone){await admin.from("whatsapp_intro_queue").update({status:"blocked",last_error:"invalid_phone",updated_at:new Date().toISOString()}).eq("id",row.id);skipped++;continue;}
   const {data:prior}=await admin.from("whatsapp_contact_introductions").select("phone_e164").eq("phone_e164",phone).maybeSingle();
   if(prior){await admin.from("whatsapp_intro_queue").update({status:"sent",sent_at:new Date().toISOString(),last_error:null,updated_at:new Date().toISOString()}).eq("id",row.id);skipped++;results.push({id:row.id,result:"already_introduced"});continue;}
   const now=new Date().toISOString();
   const {data:claimed,error:claimError}=await admin.from("whatsapp_intro_queue").update({status:"processing",attempt_count:row.attempt_count+1,updated_at:now}).eq("id",row.id).in("status",["pending","failed"]).select("id").maybeSingle();
   if(claimError||!claimed)continue;
   try{
    const response=await fetch(`https://graph.facebook.com/${version}/${phoneId}/messages`,{method:"POST",headers:{Authorization:`Bearer ${waToken}`,"Content-Type":"application/json"},body:JSON.stringify({messaging_product:"whatsapp",recipient_type:"individual",to:phone.slice(1),type:"template",template:{name:templateName,language:{code:language}}})});
    const payload=await response.json().catch(()=>({}));const messageId=payload?.messages?.[0]?.id??null;
    if(!response.ok||payload?.error||!messageId){
     const err=String(payload?.error?.code??response.status),attempts=row.attempt_count+1,terminal=attempts>=12,delay=Math.min(1440,5*Math.pow(2,Math.min(attempts-1,8)));
     await admin.from("whatsapp_intro_queue").update({status:terminal?"blocked":"failed",next_attempt_at:new Date(Date.now()+delay*60000).toISOString(),last_error:"meta_"+err,updated_at:new Date().toISOString()}).eq("id",row.id);
     failed++;results.push({id:row.id,result:"meta_error_"+err});continue;
    }
    const sentAt=new Date().toISOString();
    const {error:logError}=await admin.from("whatsapp_contact_introductions").upsert({phone_e164:phone,intro_sent_at:sentAt,intro_template_name:templateName},{onConflict:"phone_e164"});
    if(logError)throw logError;
    await admin.from("whatsapp_intro_queue").update({status:"sent",provider_message_id:messageId,sent_at:sentAt,last_error:null,updated_at:sentAt}).eq("id",row.id);
    sent++;results.push({id:row.id,result:"accepted_by_meta"});
   }catch(error){
    const attempts=row.attempt_count+1,delay=Math.min(1440,5*Math.pow(2,Math.min(attempts-1,8)));
    await admin.from("whatsapp_intro_queue").update({status:attempts>=12?"blocked":"failed",next_attempt_at:new Date(Date.now()+delay*60000).toISOString(),last_error:"worker_error",updated_at:new Date().toISOString()}).eq("id",row.id);
    failed++;results.push({id:row.id,result:"worker_error"});
   }
  }
  return json({success:true,template:templateName,template_status:template.status,language,queued:rows?.length??0,sent,failed,skipped,results});
 }catch(error){console.error("whatsapp-intro-queue-worker failed:",error instanceof Error?error.message:"unknown");return json({error:"WhatsApp introduction queue processing failed."},500);}
});