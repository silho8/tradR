import { useCallback, useEffect, useState } from 'react'
import type { SupabaseClient } from '@supabase/supabase-js'

type OrderItem = {
  id: string
  title_snapshot: string
  image_snapshot: string | null
  quantity: number
  unit_price_kobo: number
  line_subtotal_kobo: number
}
type SellerOrder = {
  id: string
  public_order_number: string
  order_status: string
  payment_status: string
  delivery_method: 'seller' | 'tradr'
  items_subtotal_kobo: number
  delivery_fee_kobo: number
  marketplace_commission_kobo: number
  seller_net_kobo: number
  buyer_contact_snapshot: { name?: string; phone?: string; email?: string; delivery_address?: string }
  delivery_address_snapshot: { address?: string } | null
  buyer_note: string | null
  created_at: string
  order_items: OrderItem[]
}

const money = (amount: number) => new Intl.NumberFormat('en-NG', { style: 'currency', currency: 'NGN', maximumFractionDigits: 0 }).format(amount / 100)
const statusLabels: Record<string, string> = {
  pending_seller_confirmation: 'New order', accepted: 'Accepted', preparing: 'Preparing',
  ready_for_handover: 'Ready for handover', dispatched: 'Out for delivery',
  delivered: 'Delivered', completed: 'Completed', cancelled: 'Cancelled',
  refund_pending: 'Refund pending', refunded: 'Refunded', disputed: 'Under review',
}

function nextAction(order: SellerOrder) {
  if (order.order_status === 'pending_seller_confirmation') return { status: 'accepted', label: 'Accept order' }
  if (order.order_status === 'accepted') return { status: 'preparing', label: 'Start preparing' }
  if (order.order_status === 'preparing') return { status: 'ready_for_handover', label: 'Mark ready' }
  if (order.order_status === 'ready_for_handover' && order.delivery_method === 'seller') return { status: 'dispatched', label: 'Mark out for delivery' }
  return null
}

export default function SellerOrders({ db, vendorId, onToast, onOpenChat }: { db: SupabaseClient; vendorId: string; onToast: (message: string) => void; onOpenChat: (orderId: string) => void }) {
  const [orders, setOrders] = useState<SellerOrder[]>([])
  const [loading, setLoading] = useState(true)
  const [busyId, setBusyId] = useState('')
  const [filter, setFilter] = useState<'all' | 'new' | 'active' | 'done'>('all')
  const [acceptsTradrDelivery, setAcceptsTradrDelivery] = useState(true)
  const [deliveryPreferenceBusy, setDeliveryPreferenceBusy] = useState(false)
  const [handoverCodes, setHandoverCodes] = useState<Record<string, string>>({})
  const [deliveryChoices, setDeliveryChoices] = useState<Record<string, 'seller' | 'tradr'>>({})

  const loadOrders = useCallback(async () => {
    setLoading(true)
    try {
      const { data, error } = await db.from('orders')
        .select('id,public_order_number,order_status,payment_status,delivery_method,items_subtotal_kobo,delivery_fee_kobo,marketplace_commission_kobo,seller_net_kobo,buyer_contact_snapshot,delivery_address_snapshot,buyer_note,created_at,order_items(id,title_snapshot,image_snapshot,quantity,unit_price_kobo,line_subtotal_kobo)')
        .eq('vendor_id', vendorId)
        .in('payment_status', ['succeeded', 'refund_pending', 'partially_refunded', 'refunded', 'disputed'])
        .order('created_at', { ascending: false })
        .limit(50)
      if (error) throw error
      setOrders((data ?? []) as unknown as SellerOrder[])
    } catch (error) {
      onToast(error instanceof Error ? error.message : 'Could not load your orders.')
    } finally {
      setLoading(false)
    }
  }, [db, onToast, vendorId])

  useEffect(() => { void loadOrders() }, [loadOrders])
  useEffect(() => {
    const channel = db.channel('tradr-seller-orders-' + vendorId)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'orders', filter: 'vendor_id=eq.' + vendorId }, () => { void loadOrders() })
      .on('postgres_changes', { event: '*', schema: 'public', table: 'deliveries' }, () => { void loadOrders() })
      .subscribe()
    return () => { void db.removeChannel(channel) }
  }, [db, loadOrders, vendorId])
  useEffect(() => {
    let active = true
    void db.from('vendors').select('accepts_tradr_delivery').eq('id', vendorId).maybeSingle().then(({ data, error }) => {
      if (active && !error && data) setAcceptsTradrDelivery(data.accepts_tradr_delivery)
    })
    return () => { active = false }
  }, [db, vendorId])

  async function updateDeliveryPreference(value: boolean) {
    if (deliveryPreferenceBusy) return
    setDeliveryPreferenceBusy(true)
    const { error } = await db.rpc('set_shop_delivery_preference', { p_accepts_tradr_delivery: value })
    if (error) onToast(error.message)
    else { setAcceptsTradrDelivery(value); onToast(value ? 'tradR agent delivery is now available for new orders.' : 'New orders will use seller-managed delivery.') }
    setDeliveryPreferenceBusy(false)
  }

  async function resendAgentAlert(order: SellerOrder) {
    if (order.delivery_method !== 'tradr' || order.order_status !== 'ready_for_handover' || busyId) return
    setBusyId(order.id)
    try {
      const { data, error } = await db.functions.invoke('notify-delivery-agents', { body: { order_id: order.id } })
      if (error || data?.error) throw new Error(error?.message || data?.error || 'Could not resend the delivery alert.')
      onToast(data?.sent
        ? 'Delivery alert resent to ' + data.sent + ' agent device(s). First to accept gets it.'
        : 'The delivery queue is open, but no agent devices received a push alert. In-app alerts remain available.')
    } catch (error) {
      onToast(error instanceof Error ? error.message : 'Could not resend the delivery alert.')
    } finally {
      setBusyId('')
    }
  }

  async function verifySellerHandover(order: SellerOrder) {
    if (busyId) return
    const code = (handoverCodes[order.id] || '').trim().toUpperCase()
    if (code.length !== 8) { onToast('Enter the buyer’s 8-character handover code.'); return }
    setBusyId(order.id)
    try {
      const { data, error } = await db.rpc('seller_verify_delivery_code', { p_order_id: order.id, p_code: code })
      if (error) throw error
      if (!data?.success) { onToast(data?.message || 'Could not verify this handover.'); return }
      setHandoverCodes(current => ({ ...current, [order.id]: '' }))
      const { data: event } = await db.from('order_events').select('id').eq('order_id', order.id).eq('event_type', 'delivery_completed').order('created_at', { ascending: false }).limit(1).maybeSingle()
      if (event?.id) {
        const { error: pushError } = await db.functions.invoke('notify-order-chat', { body: { event_id: event.id } })
        if (pushError) console.warn('Handover verified, but buyer push alert could not be sent:', pushError.message)
      }
      onToast(data.message || 'Handover verified.')
      await loadOrders()
    } catch (error) {
      onToast(error instanceof Error ? error.message : 'Could not verify this handover.')
    } finally { setBusyId('') }
  }

  async function updateStatus(order: SellerOrder) {
    const action = nextAction(order)
    if (!action || busyId) return
    const canChooseTradr = acceptsTradrDelivery && (order.buyer_contact_snapshot?.delivery_address || '').trim().length >= 5
    const selectedDeliveryMethod = deliveryChoices[order.id] === 'tradr' && canChooseTradr ? 'tradr' : 'seller'
    const confirmText = action.status === 'dispatched'
      ? 'Confirm that this seller-managed order is leaving your shop. The buyer will generate a one-time handover code for the delivery person to verify at handover.'
      : action.status === 'accepted'
        ? selectedDeliveryMethod === 'tradr'
          ? 'Accept this order with tradR. Errand delivery? ₦1,000 will be deducted from your seller proceeds. The buyer will not be charged a delivery fee.'
          : 'Accept this order with seller-managed delivery? You will arrange delivery or collection directly with the buyer.'
        : action.status === 'preparing'
          ? 'Mark this order as being prepared?'
          : 'Mark this order as ready for handover?'
    if (!window.confirm(confirmText)) return
    setBusyId(order.id)
    try {
      const { error } = action.status === 'accepted'
        ? await db.rpc('seller_accept_order', { p_order_id: order.id, p_delivery_method: selectedDeliveryMethod })
        : await db.rpc('seller_update_order_status', {
            p_order_id: order.id,
            p_next_status: action.status,
            p_public_message: null,
          })
      if (error) throw error
      const { data: statusEvent } = await db.from('order_events').select('id').eq('order_id', order.id).eq('actor_user_id', (await db.auth.getUser()).data.user?.id ?? '').eq('event_type', 'seller_order_status_updated').order('created_at', { ascending: false }).limit(1).maybeSingle()
      if (statusEvent?.id) {
        const { error: pushError } = await db.functions.invoke('notify-order-chat', { body: { event_id: statusEvent.id } })
        if (pushError) console.warn('Order update saved, but buyer push alert could not be sent:', pushError.message)
      }
      if (action.status === 'ready_for_handover' && order.delivery_method === 'tradr') {
        const { data: pushResult, error: pushError } = await db.functions.invoke('notify-delivery-agents', { body: { order_id: order.id } })
        if (pushError || pushResult?.error) {
          console.warn('Delivery job was opened, but the push alert could not be sent:', pushError?.message || pushResult?.error)
          onToast(`Order ${order.public_order_number} is open to agents. Their in-app alerts are saved, but push delivery needs attention.`)
        } else {
          onToast(`Order ${order.public_order_number} is open. ${pushResult?.sent ?? 0} agent device(s) notified. First to accept gets it.`)
        }
      } else onToast(`Order ${order.public_order_number} updated.`)
      await loadOrders()
    } catch (error) {
      onToast(error instanceof Error ? error.message : 'Could not update this order.')
    } finally {
      setBusyId('')
    }
  }

  const visibleOrders = orders.filter(order => {
    if (filter === 'new') return order.order_status === 'pending_seller_confirmation'
    if (filter === 'active') return ['accepted', 'preparing', 'ready_for_handover', 'dispatched'].includes(order.order_status)
    if (filter === 'done') return ['delivered', 'completed', 'cancelled', 'refunded'].includes(order.order_status)
    return true
  })
  const newCount = orders.filter(order => order.order_status === 'pending_seller_confirmation').length

  return <section className="seller-orders-section">
    <div className="seller-orders-heading"><div><span className="eyebrow">PAID ORDERS</span><h3>Orders from your shop.</h3><p>Only successfully paid orders appear here.</p></div><button type="button" className="seller-orders-refresh" onClick={() => void loadOrders()} disabled={loading}>↻ Refresh</button></div>
    <section className="seller-delivery-preference"><div><b>tradR. agent delivery</b><small>{acceptsTradrDelivery ? 'You can choose tradR. Errand or seller-managed delivery separately when accepting each order.' : 'Only seller-managed delivery is available when accepting orders.'} This setting controls whether Errand can be offered.</small></div><button type="button" role="switch" aria-checked={acceptsTradrDelivery} disabled={deliveryPreferenceBusy} className={acceptsTradrDelivery ? 'theme-switch is-on' : 'theme-switch'} onClick={() => void updateDeliveryPreference(!acceptsTradrDelivery)} aria-label="Allow tradR agent delivery"><span/></button></section>
    <div className="seller-orders-summary"><article><span>ALL ORDERS</span><b>{orders.length}</b></article><article><span>NEED YOUR ATTENTION</span><b>{newCount}</b></article><article><span>SELLER PROCEEDS</span><b>{money(orders.filter(order => !['cancelled', 'refunded'].includes(order.order_status)).reduce((sum, order) => sum + Number(order.seller_net_kobo), 0))}</b></article></div>
    <div className="seller-orders-filters" aria-label="Filter orders">{(['all', 'new', 'active', 'done'] as const).map(value => <button type="button" key={value} className={filter === value ? 'active' : ''} onClick={() => setFilter(value)}>{value === 'all' ? 'All' : value === 'new' ? `New${newCount ? ` · ${newCount}` : ''}` : value === 'active' ? 'In progress' : 'Completed'}</button>)}</div>
    {loading ? <div className="seller-orders-empty">Loading your paid orders…</div> : visibleOrders.length ? <div className="seller-orders-list">{visibleOrders.map(order => {
      const action = nextAction(order)
      const buyer = order.buyer_contact_snapshot ?? {}
      return <article className="seller-order-card" key={order.id}>
        <div className="seller-order-top"><div><span className="seller-order-number">{order.public_order_number}</span><small>{new Date(order.created_at).toLocaleString('en-NG', { dateStyle: 'medium', timeStyle: 'short' })}</small></div><span className={'seller-order-status status-' + order.order_status}>{statusLabels[order.order_status] ?? order.order_status}</span></div>
        <button type="button" className="seller-order-chat-button" onClick={() => onOpenChat(order.id)}>Message buyer <span>↗</span></button>
        <div className="seller-order-items">{order.order_items.map(item => <div className="seller-order-item" key={item.id}>{item.image_snapshot ? <img src={item.image_snapshot} alt=""/> : <span className="seller-order-item-placeholder">t.</span>}<span><b>{item.title_snapshot}</b><small>Qty {item.quantity} · {money(Number(item.unit_price_kobo))} each</small></span><strong>{money(Number(item.line_subtotal_kobo))}</strong></div>)}</div>
        <div className="seller-order-buyer"><b>{buyer.name || 'Buyer'}</b>{buyer.phone && <a href={`tel:${buyer.phone}`}>{buyer.phone}</a>}{buyer.email && <small>{buyer.email}</small>}</div>
        {order.order_status === 'pending_seller_confirmation' && <div className="seller-order-delivery-choice"><b>Choose delivery for this order</b><label><input type="radio" name={'delivery-' + order.id} checked={(deliveryChoices[order.id] ?? 'seller') === 'seller'} onChange={() => setDeliveryChoices(current => ({ ...current, [order.id]: 'seller' }))}/> Seller-managed delivery <small>Arrange delivery or collection directly with the buyer.</small></label>{acceptsTradrDelivery && <label className={!buyer.delivery_address?.trim() ? 'is-disabled' : ''}><input type="radio" name={'delivery-' + order.id} checked={deliveryChoices[order.id] === 'tradr' && !!buyer.delivery_address?.trim()} disabled={!buyer.delivery_address?.trim()} onChange={() => setDeliveryChoices(current => ({ ...current, [order.id]: 'tradr' }))}/> tradR. Errand delivery <small>₦1,000 deducted from your seller proceeds. Buyer pays no delivery fee.</small></label>}{buyer.delivery_address?.trim() && <small className="field-hint">Buyer’s delivery address: {buyer.delivery_address}</small>}{acceptsTradrDelivery && !buyer.delivery_address?.trim() && <small className="field-hint">The buyer did not provide a delivery address, so Errand cannot be selected for this order.</small>}{!acceptsTradrDelivery && <small className="field-hint">Enable tradR. Errand delivery above if you want it available as an option.</small>}</div>}
        {order.order_status !== 'pending_seller_confirmation' && (order.delivery_method === 'tradr' ? <div className="seller-order-delivery"><b>tradR. Errand delivery · ₦1,000 deducted from your proceeds</b><span>{order.delivery_address_snapshot?.address || 'Delivery address saved with order'}</span>{order.order_status === 'ready_for_handover' && <small>Open to approved delivery agents. The first one to accept gets the job.</small>}</div> : <div className="seller-order-delivery"><b>Seller-managed delivery</b><span>{order.delivery_address_snapshot?.address || 'Arrange delivery or collection directly with the buyer.'}</span><small>No tradR Errand fee was deducted.</small></div>)}
        {order.buyer_note && <div className="seller-order-note"><b>Buyer’s note</b><span>{order.buyer_note}</span></div>}
        <div className="seller-order-finance"><span>Items total <b>{money(Number(order.items_subtotal_kobo))}</b></span><span>tradR commission (5%) <b>−{money(Number(order.marketplace_commission_kobo))}</b></span>{order.delivery_method === 'tradr' && <span>tradR Errand fee (seller-paid) <b>−{money(Number(order.delivery_fee_kobo))}</b></span>}<span className="seller-order-net">Your sale proceeds <b>{money(Number(order.seller_net_kobo))}</b></span></div>
        {action && <button type="button" className="seller-order-action" disabled={busyId === order.id} onClick={() => void updateStatus(order)}>{busyId === order.id ? 'Updating…' : action.label} <span>↗</span></button>}
        {order.delivery_method === 'seller' && order.order_status === 'dispatched' && <div className="delivery-agent-verify seller-handover-verify"><label>Buyer’s 8-character handover code<input value={handoverCodes[order.id] || ''} onChange={event => setHandoverCodes(current => ({ ...current, [order.id]: event.target.value.toUpperCase().slice(0, 8) }))} autoComplete="off" maxLength={8} placeholder="Enter code" /></label><button type="button" className="seller-order-action" disabled={!!busyId || (handoverCodes[order.id] || '').length !== 8} onClick={() => void verifySellerHandover(order)}>{busyId === order.id ? 'Verifying…' : 'Verify handover'} <span>↗</span></button></div>}
        {order.delivery_method === 'tradr' && order.order_status === 'ready_for_handover' && <><p className="seller-order-agent-note">Your part is done. The delivery is open to approved agents. The first one to accept gets it.</p><button type="button" className="seller-order-action seller-order-alert-retry" disabled={!!busyId} onClick={() => void resendAgentAlert(order)}>{busyId === order.id ? 'Sending alert…' : 'Resend agent alert'} <span>↗</span></button></>}
      </article>
    })}</div> : <div className="seller-orders-empty"><b>{filter === 'new' ? 'No new orders.' : filter === 'active' ? 'Nothing being processed.' : filter === 'done' ? 'No completed orders yet.' : 'Your first order will appear here.'}</b><p>When a buyer completes payment, their order and the items they purchased will show up here.</p></div>}
    <small className="seller-orders-footnote">Sale proceeds are recorded in your tradR. seller balance. They are not automatically transferred to your bank yet. If you select tradR. Errand when accepting an order, its ₦1,000 fee is deducted from your seller proceeds. Buyers are not charged this fee.</small>
  </section>
}
