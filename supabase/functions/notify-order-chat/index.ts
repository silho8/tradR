import { createClient } from 'npm:@supabase/supabase-js@2';
import webpush from 'npm:web-push@3.6.7';
const corsHeaders = {'Access-Control-Allow-Origin':'*','Access-Control-Allow-Headers':'authorization, apikey, content-type, x-client-info','Access-Control-Allow-Methods':'POST, OPTIONS','Content-Type':'application/json'};
const respond=(body:unknown,status=200)=>new Response(JSON.stringify(body),{status,headers:corsHeaders});
const first=<T,>(value:T|T[]|null|undefined):T|null=>Array.isArray(value)?value[0]??null:value??null;
Deno.serve(async(req:Request)=>{
  if(req.method==='OPTIONS')return new Response('ok',{headers:corsHeaders});
  if(req.method!=='POST')return respond({error:'Method not allowed.'},405);
  const supabaseUrl=Deno.env.get('SUPABASE_URL'),serviceKey=Deno.env.get('SUPABASE_SERVICE_ROLE_KEY'),publicKey=Deno.env.get('VAPID_PUBLIC_KEY'),privateKey=Deno.env.get('VAPID_PRIVATE_KEY');
  if(!supabaseUrl||!serviceKey||!publicKey||!privateKey)return respond({error:'Push service is not configured.'},503);
  const authorization=req.headers.get('Authorization')??'',token=authorization.startsWith('Bearer ')?authorization.slice(7):'';
  if(!token)return respond({error:'Sign in to send an order notification.'},401);
  const admin=createClient(supabaseUrl,serviceKey,{auth:{autoRefreshToken:false,persistSession:false}});
  try{
    const {data:authData,error:authError}=await admin.auth.getUser(token),user=authData.user;
    if(authError||!user)return respond({error:'Your session is invalid. Sign in again.'},401);
    const body=await req.json().catch(()=>({}));
    const messageId=typeof body.message_id==='string'?body.message_id:'';
    const eventId=typeof body.event_id==='string'?body.event_id:'';
    const supportMessageId=typeof body.support_message_id==='string'?body.support_message_id:'';
    if([messageId,eventId,supportMessageId].filter(Boolean).length!==1)return respond({error:'A single order message, support message or order event is required.'},400);
    let orderId='',recipientIds:string[]=[],title='Order update',message='',tag='';
    if(eventId){
      const {data:event,error}=await admin.from('order_events').select('id,order_id,actor_user_id,actor_type,event_type,to_status,public_message').eq('id',eventId).maybeSingle();
      if(error)throw error;if(!event)return respond({error:'Order update not found.'},404);
      if(event.actor_user_id!==user.id)return respond({error:'You cannot notify from this order update.'},403);
      orderId=event.order_id;
      const {data:order,error:orderError}=await admin.from('orders').select('id,public_order_number,buyer_id,vendor_id,vendor:vendors(profile_id,shop_name)').eq('id',orderId).maybeSingle();
      if(orderError)throw orderError;if(!order)return respond({error:'Order not found.'},404);
      const vendor=first(order.vendor),sellerId=vendor?.profile_id??'';
      if(event.event_type==='payment_succeeded'&&order.buyer_id===user.id){recipientIds=[sellerId];title='New paid order';message='Order '+order.public_order_number+' has been paid. Open your shop to accept it.';}
      else if(event.actor_type==='seller'){recipientIds=[order.buyer_id];title='Your order has an update';message=event.public_message||(event.to_status==='accepted'?'The seller accepted your order.':event.to_status==='preparing'?'The seller is preparing your order.':event.to_status==='ready_for_handover'?'Your order is ready for handover.':event.to_status==='delivered'?'The seller marked your order as delivered.':'Order '+order.public_order_number+' was updated.');}
      else if(event.actor_type==='agent'&&['agent_accepted_delivery','delivery_dispatched','delivery_completed'].includes(event.event_type)){recipientIds=[order.buyer_id];title=event.event_type==='agent_accepted_delivery'?'A delivery agent accepted your order':event.event_type==='delivery_dispatched'?'Your order is on its way':'Your order has been delivered';message=event.public_message||'Your tradR delivery has an update for order '+order.public_order_number+'.';}
      else if(event.actor_type==='buyer'){recipientIds=[sellerId];title='Buyer confirmed receipt';message='The buyer confirmed receipt of order '+order.public_order_number+'.';}
      else return respond({error:'You cannot notify from this order update.'},403);
      tag='tradr-order-'+orderId+'-'+event.id;
    }else if(messageId){
      const {data:chatMessage,error}=await admin.from('order_chat_messages').select('id,order_id,sender_id,body').eq('id',messageId).maybeSingle();
      if(error)throw error;
      if(!chatMessage||chatMessage.sender_id!==user.id)return respond({error:'You cannot notify from this message.'},403);
      orderId=chatMessage.order_id;
      const {data:order,error:orderError}=await admin.from('orders').select('id,public_order_number,buyer_id,vendor_id,vendor:vendors(profile_id,shop_name),delivery:deliveries(assigned_agent_id,delivery_agents(user_id,display_name))').eq('id',orderId).maybeSingle();
      if(orderError)throw orderError;if(!order)return respond({error:'Order not found.'},404);
      const vendor=first(order.vendor),delivery=first(order.delivery),agent=first(delivery?.delivery_agents);
      const sellerId=vendor?.profile_id??'';
      recipientIds=[order.buyer_id,sellerId,agent?.user_id??''].filter(id=>!!id&&id!==user.id);
      title=user.id===agent?.user_id?'Message from your delivery agent':user.id===sellerId?'Message from the seller':'New message about your order';
      message=chatMessage.body.slice(0,120)+' · '+order.public_order_number;
      tag='tradr-chat-'+orderId;
    }else{
      const {data:supportMessage,error}=await admin.from('order_support_messages').select('id,order_id,report_id,sender_id,body').eq('id',supportMessageId).maybeSingle();
      if(error)throw error;
      if(!supportMessage||supportMessage.sender_id!==user.id)return respond({error:'You cannot notify from this support message.'},403);
      orderId=supportMessage.order_id;
      const {data:order,error:orderError}=await admin.from('orders').select('id,public_order_number,buyer_id,vendor_id,vendor:vendors(profile_id,shop_name)').eq('id',orderId).maybeSingle();
      if(orderError)throw orderError;if(!order)return respond({error:'Order not found.'},404);
      const vendor=first(order.vendor),sellerId=vendor?.profile_id??'';
      const isAdmin=user.app_metadata?.role==='admin';
      if(isAdmin)recipientIds=[order.buyer_id,sellerId].filter(id=>!!id&&id!==user.id);
      else{
        const {data:adminUsers,error:adminError}=await admin.auth.admin.listUsers({page:1,perPage:1000});
        if(adminError)throw adminError;
        recipientIds=[order.buyer_id,sellerId,...(adminUsers.users??[]).filter(item=>item.app_metadata?.role==='admin').map(item=>item.id)].filter(id=>!!id&&id!==user.id);
      }
      title=isAdmin?'New reply from tradR Support':'New message in your tradR Support case';
      message=supportMessage.body.slice(0,120)+' · '+order.public_order_number;
      tag='tradr-support-'+orderId;
    }
    recipientIds=[...new Set(recipientIds.filter(id=>!!id&&id!==user.id))];
    if(!recipientIds.length)return respond({success:true,sent:0});
    const {data:subscriptions,error:subscriptionError}=await admin.from('push_subscriptions').select('id,user_id,endpoint,p256dh,auth').in('user_id',recipientIds);
    if(subscriptionError)throw subscriptionError;
    webpush.setVapidDetails('mailto:support@tradrr.store',publicKey,privateKey);
    let sent=0,failed=0,removed=0;
    await Promise.all((subscriptions||[]).map(async subscription=>{
      try{
        await webpush.sendNotification({endpoint:subscription.endpoint,keys:{p256dh:subscription.p256dh,auth:subscription.auth}},JSON.stringify({title,body:message,url:'/?order_chat='+encodeURIComponent(orderId),tag,renotify:true}),{urgency:'high',TTL:3600});sent++;
      }catch(error){
        const statusCode=(error as {statusCode?:number}).statusCode;
        if(statusCode===404||statusCode===410){await admin.from('push_subscriptions').delete().eq('id',subscription.id);removed++;}
        else{failed++;console.error('Order push failed:',statusCode??'unknown');}
      }
    }));
    return respond({success:true,recipients:recipientIds.length,sent,failed,removed});
  }catch(error){console.error('notify-order-chat failed:',error instanceof Error?error.message:'unknown error');return respond({error:'Could not send the order notification.'},500);}
});
