import { useCallback, useEffect, useState, type FormEvent } from 'react'
import type { SupabaseClient } from '@supabase/supabase-js'
import OrderInbox from './OrderInbox'

type Agent = { id: string; status: 'pending' | 'approved' | 'suspended'; display_name: string; phone: string; identity_verified_at?: string | null }

function normalizeNigerianPhone(value: string): string | null {
  const compact = value.trim().replace(/[\s()-]/g, '')
  let national = ''
  if (/^0[789]\d{9}$/.test(compact)) national = compact.slice(1)
  else if (/^\+234[789]\d{9}$/.test(compact)) national = compact.slice(4)
  else if (/^234[789]\d{9}$/.test(compact)) national = compact.slice(3)
  else return null
  return '+234' + national
}
type AgentEarnings = { total_earned_kobo: number; available_kobo: number; pending_withdrawal_kobo: number; paid_kobo: number; account: { bank_name: string; account_name: string; account_last4: string } | null; requests: Array<{ id: string; amount_kobo: number; status: string; requested_at: string; transfer_reference: string | null; admin_note: string | null; reminder_count: number }>; payouts: Array<{ id: string; amount_kobo: number; status: string; requested_at: string; processed_at: string | null; payout_reference: string | null }> }
type DeliveryTask = {
  delivery_id: string
  order_id: string
  order_number: string
  delivery_status: string
  order_status: string
  is_available: boolean
  destination: { address?: string; instructions?: string } | null
  buyer_name: string | null
  buyer_phone: string | null
  seller_name: string
  seller_phone: string | null
  assigned_at: string
  dispatch_at: string | null
  created_at: string
  items: Array<{ title: string; quantity: number }>
}

export default function DeliveryAgentPortal({ db, user, open, onOpenChange, onToast, standalone = false, vapidPublicKey, onRequestSignIn }: {
  db: SupabaseClient
  user: { id: string } | null
  open: boolean
  onOpenChange: (open: boolean) => void
  onToast: (message: string) => void
  standalone?: boolean
  vapidPublicKey?: string
  onRequestSignIn?: () => void
}) {
  const [agent, setAgent] = useState<Agent | null>(null)
  const [name, setName] = useState('')
  const [phone, setPhone] = useState('')
  const whatsappConsent = true
  const [governmentId, setGovernmentId] = useState<File | null>(null)
  const [selfie, setSelfie] = useState<File | null>(null)
  const [issueReasons, setIssueReasons] = useState<Record<string, string>>({})
  const [issueDetails, setIssueDetails] = useState<Record<string, string>>({})
  const [tasks, setTasks] = useState<DeliveryTask[]>([])
  const [loading, setLoading] = useState(false)
  const [busy, setBusy] = useState('')
  const [earnings, setEarnings] = useState<AgentEarnings | null>(null)
  const [bankName, setBankName] = useState('')
  const [accountName, setAccountName] = useState('')
  const [accountNumber, setAccountNumber] = useState('')
  const [accountBusy, setAccountBusy] = useState(false)
  const [applicationEmailState, setApplicationEmailState] = useState<'idle' | 'sending' | 'sent' | 'failed'>('idle')
  const [applicationEmailError, setApplicationEmailError] = useState('')
  const [applicationSubmitted, setApplicationSubmitted] = useState(false)
  const [loadError, setLoadError] = useState('')
  const [agentChatOpen, setAgentChatOpen] = useState(false)
  const [agentChatOrderId, setAgentChatOrderId] = useState<string | null>(null)

  async function sendApplicationEmail() {
    setApplicationEmailState('sending')
    try {
      const { data, error } = await db.functions.invoke('delivery-agent-notifications', { body: { action: 'application_submitted' } })
      if (error || data?.error || !data?.applicant_email_sent) {
        setApplicationEmailError(data?.applicant_email_error || data?.error || error?.message || 'The email service did not confirm delivery. Please try again.')
        setApplicationEmailState('failed')
        return
      }
      setApplicationEmailError('')
      setApplicationEmailState('sent')
    } catch (sendError) {
      setApplicationEmailError(sendError instanceof Error ? sendError.message : 'The email service could not be reached. Please try again.')
      setApplicationEmailState('failed')
    }
  }

  const load = useCallback(async () => {
    if (!user) { setAgent(null); setTasks([]); return }
    setLoading(true)
    setLoadError('')
    try {
      const { data, error } = await db.from('delivery_agents')
        .select('id,status,display_name,phone,identity_verified_at').eq('user_id', user.id).maybeSingle()
      if (error) throw error
      setAgent(data as Agent | null)
      if (data?.status === 'approved') {
        const [{ data: taskData, error: taskError }, { data: earningsData, error: earningsError }] = await Promise.all([
          db.rpc('agent_list_my_deliveries'), db.rpc('agent_list_my_earnings'),
        ])
        if (taskError) throw taskError
        if (earningsError) throw earningsError
        setTasks(Array.isArray(taskData) ? taskData as DeliveryTask[] : [])
        setEarnings(earningsData as AgentEarnings)
        setBankName((earningsData as AgentEarnings)?.account?.bank_name ?? '')
        setAccountName((earningsData as AgentEarnings)?.account?.account_name ?? '')
      } else { setTasks([]); setEarnings(null) }
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Could not load your Errand account.'
      setLoadError(message)
      onToast(message)
    } finally { setLoading(false) }
  }, [db, onToast, user?.id])

  async function notifyOrderEvent(orderId: string, eventType: string) {
    if (!user) return
    const { data: event, error } = await db.from('order_events').select('id')
      .eq('order_id', orderId).eq('actor_user_id', user.id).eq('event_type', eventType)
      .order('created_at', { ascending: false }).limit(1).maybeSingle()
    if (error) { console.warn('Delivery update was saved, but its notification event could not be loaded:', error.message); return }
    if (event?.id) {
      const { error: pushError } = await db.functions.invoke('notify-order-chat', { body: { event_id: event.id } })
      if (pushError) console.warn('Delivery update was saved, but buyer push notification could not be sent:', pushError.message)
    }
  }

  useEffect(() => { if (open && user) void load() }, [open, user?.id, load])

  useEffect(() => {
    if (!open || !user) return
    const channel = db.channel('tradr-agent-jobs-' + user.id)
      .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'notifications', filter: 'user_id=eq.' + user.id }, () => { void load() })
      .subscribe()
    return () => { void db.removeChannel(channel) }
  }, [db, load, open, user?.id])

  async function apply(event: FormEvent) {
    event.preventDefault()
    if (busy) return
    const normalizedPhone = normalizeNigerianPhone(phone)
    if (!normalizedPhone) { onToast('Enter a valid Nigerian WhatsApp number, e.g. 09012345678 or +2349012345678.'); return }
    if (name.trim().length < 2) { onToast('Enter your full name.'); return }
    if (!governmentId || !selfie) { onToast('Upload your Lead City University ID card or a student-portal screenshot, plus a clear selfie.'); return }
    if (!['image/jpeg', 'image/png', 'application/pdf'].includes(governmentId.type) || !['image/jpeg', 'image/png'].includes(selfie.type)) {
      onToast('Use JPG, PNG or PDF for your LCU ID card or portal proof, and JPG or PNG for your selfie.'); return
    }
    if (governmentId.size > 5 * 1024 * 1024 || selfie.size > 5 * 1024 * 1024) {
      onToast('Each verification file must be 5 MB or smaller.'); return
    }
    setBusy('apply')
    try {
      if (!vapidPublicKey || !('Notification' in window) || !('serviceWorker' in navigator) || !('PushManager' in window)) {
        throw new Error('Push notifications are required for Errand agents, but this browser does not support the required setup.')
      }
      if (Notification.permission !== 'granted') {
        const permission = Notification.permission === 'denied' ? 'denied' : await Notification.requestPermission()
        if (permission !== 'granted') throw new Error('Allow notifications to continue with your Errand application. You can enable them in your browser site settings.')
      }
      if (!user) throw new Error('Your sign-in session expired. Sign in again to submit your application.')
      const idExt = governmentId.type === 'application/pdf' ? 'pdf' : governmentId.type === 'image/png' ? 'png' : 'jpg'
      const selfieExt = selfie.type === 'image/png' ? 'png' : 'jpg'
      const idPath = user.id + '/lcu-student-proof-' + crypto.randomUUID() + '.' + idExt
      const selfiePath = user.id + '/selfie-' + crypto.randomUUID() + '.' + selfieExt
      const registration = await navigator.serviceWorker.ready
      const subscription = await registration.pushManager.getSubscription() ?? await registration.pushManager.subscribe({
        userVisibleOnly: true,
        applicationServerKey: Uint8Array.from(atob(vapidPublicKey.replace(/-/g, '+').replace(/_/g, '/') + '='.repeat((4 - vapidPublicKey.length % 4) % 4)), char => char.charCodeAt(0)),
      })
      const pushJson = subscription.toJSON()
      if (!pushJson.endpoint || !pushJson.keys?.p256dh || !pushJson.keys?.auth) throw new Error('Could not complete secure push-notification setup.')
      const { error: pushError } = await db.from('push_subscriptions').upsert({
        user_id: user.id, endpoint: pushJson.endpoint, p256dh: pushJson.keys.p256dh, auth: pushJson.keys.auth, updated_at: new Date().toISOString(),
      }, { onConflict: 'endpoint' })
      if (pushError) throw pushError
      const { error: idError } = await db.storage.from('delivery-agent-verification').upload(idPath, governmentId, { contentType: governmentId.type, upsert: false })
      if (idError) throw idError
      const { error: selfieError } = await db.storage.from('delivery-agent-verification').upload(selfiePath, selfie, { contentType: selfie.type, upsert: false })
      if (selfieError) throw selfieError
      const { data: application, error } = await db.rpc('apply_as_delivery_agent', {
        p_display_name: name.trim(), p_phone: normalizedPhone,
        p_government_id_path: idPath, p_selfie_path: selfiePath, p_whatsapp_updates_consent: whatsappConsent,
      })
      if (error) throw error
      if (!application?.id) throw new Error('The application could not be confirmed by the server. Please refresh and check your application status before submitting again.')
      setAgent({ id: application.id, status: application.status === 'approved' ? 'approved' : 'pending', display_name: name.trim(), phone: normalizedPhone })
      setApplicationSubmitted(true)
      setApplicationEmailState('idle')
      setApplicationEmailError('')
      setPhone(normalizedPhone)
      setGovernmentId(null)
      setSelfie(null)
      void sendApplicationEmail()
      onToast('Your delivery-agent application has been received and is awaiting review.')
    } catch (error) {
      onToast(error instanceof Error ? error.message : 'Could not submit your application.')
    } finally { setBusy('') }
  }

  async function accept(task: DeliveryTask) {
    if (busy) return
    setBusy(task.delivery_id)
    const { data, error } = await db.rpc('agent_accept_delivery', { p_delivery_id: task.delivery_id })
    if (error) onToast(error.message.includes('already accepted') ? 'Another agent got there first. The job is no longer available.' : error.message)
    else { await notifyOrderEvent(task.order_id, 'agent_accepted_delivery'); onToast(`You got order ${data?.order_number || task.order_number}. The pickup and drop-off details are now available.`); await load() }
    setBusy('')
  }

  async function markPickedUp(task: DeliveryTask) {
    if (busy) return
    if (!window.confirm(`Confirm that you have collected order ${task.order_number} from ${task.seller_name}?`)) return
    setBusy(task.delivery_id)
    const { error } = await db.rpc('agent_mark_delivery_picked_up', { p_delivery_id: task.delivery_id })
    if (error) onToast(error.message)
    else { await notifyOrderEvent(task.order_id, 'delivery_dispatched'); onToast('Pickup recorded. At handover, confirm the buyer’s name and order number in person.'); await load() }
    setBusy('')
  }

  async function reportIssue(task: DeliveryTask) {
    if (busy) return
    const reason = issueReasons[task.delivery_id] || 'other'
    const details = (issueDetails[task.delivery_id] || '').trim()
    if (details.length < 10) { onToast('Describe the delivery issue in at least 10 characters.'); return }
    if (!window.confirm('Report this delivery issue to tradR. support? The order will be paused for investigation.')) return
    setBusy('issue-' + task.delivery_id)
    const { error } = await db.rpc('agent_report_delivery_issue', {
      p_delivery_id: task.delivery_id, p_reason: reason, p_details: details,
    })
    if (error) onToast(error.message)
    else {
      onToast('Issue reported. The order is paused while tradR. investigates.')
      setIssueDetails(current => ({ ...current, [task.delivery_id]: '' }))
      await load()
    }
    setBusy('')
  }

  async function confirmHandover(task: DeliveryTask) {
    if (busy) return
    if (!window.confirm(`Confirm you are physically with the buyer and have checked their name against order ${task.order_number}?`)) return
    setBusy(task.delivery_id)
    const { data, error } = await db.rpc('agent_confirm_delivery_handover', { p_delivery_id: task.delivery_id })
    if (error) onToast(error.message)
    else if (data?.success) { await notifyOrderEvent(task.order_id, 'delivery_completed'); onToast(data.message || 'Handover recorded.'); await load() }
    else onToast(data?.message || 'Could not record handover.')
    setBusy('')
  }

  async function savePayoutAccount() {
    if (accountBusy) return
    setAccountBusy(true)
    const { error } = await db.rpc('agent_save_payout_account', {
      p_bank_name: bankName, p_account_name: accountName, p_account_number: accountNumber,
    })
    if (error) onToast(error.message)
    else { setAccountNumber(''); onToast('Bank details saved securely.'); await load() }
    setAccountBusy(false)
  }

  async function requestWithdrawal() {
    if (busy || !earnings?.available_kobo) return
    if (!earnings.account) { onToast('Add your bank details before requesting a withdrawal.'); return }
    if (!window.confirm(`Request withdrawal of ${new Intl.NumberFormat('en-NG',{style:'currency',currency:'NGN',maximumFractionDigits:0}).format(earnings.available_kobo/100)}?`)) return
    setBusy('withdrawal')
    const { data, error } = await db.rpc('agent_request_withdrawal')
    if (error) onToast(error.message)
    else {
      const requestId = typeof data?.id === 'string' ? data.id : ''
      let whatsappFailed = false
      if (requestId) {
        const { error: notifyError } = await db.functions.invoke('notify-agent-withdrawal-admins', { body: { request_id: requestId } })
        if (notifyError) { whatsappFailed = true; console.warn('Withdrawal saved, but WhatsApp admin alert could not be sent:', notifyError.message) }
      }
      onToast(whatsappFailed ? 'Withdrawal submitted. The admin dashboard has been notified, but the WhatsApp alert could not be sent.' : 'Withdrawal request submitted. Admins have been notified.')
      await load()
    }
    setBusy('')
  }

  async function cancelWithdrawal(requestId: string) {
    if (busy) return
    if (!window.confirm('Cancel this withdrawal request? The earnings will become available again.')) return
    setBusy('withdrawal')
    const { error } = await db.rpc('agent_cancel_withdrawal', { p_request_id: requestId })
    if (error) onToast(error.message)
    else { onToast('Withdrawal request cancelled.'); await load() }
    setBusy('')
  }

  if (!open) return null
  const availableTasks = tasks.filter(task => task.is_available)
  const assignedTasks = tasks.filter(task => !task.is_available)

  return <div className={standalone ? 'delivery-agent-standalone' : 'modal-backdrop delivery-agent-backdrop'} onMouseDown={event => { if (!standalone && event.target === event.currentTarget && !busy) onOpenChange(false) }}>
    {standalone && <header className="errand-app-header"><a className="errand-app-brand" href="https://errand.tradrr.store/" aria-label="Errand home"><span className="errand-app-mark">e.</span><span><b>Errand</b><small>BY TRADR.</small></span></a><nav className="errand-app-nav" aria-label="Errand navigation"><button type="button" onClick={() => document.getElementById('errand-overview')?.scrollIntoView({behavior:'smooth',block:'start'})}>Overview</button><button type="button" onClick={() => document.getElementById('errand-deliveries')?.scrollIntoView({behavior:'smooth',block:'start'})}>Deliveries</button><button type="button" onClick={() => document.getElementById('errand-earnings')?.scrollIntoView({behavior:'smooth',block:'start'})}>Earnings</button></nav><a className="errand-marketplace-link" href="https://tradrr.store/">tradR. marketplace ↗</a></header>}
    <section id="errand-overview" className={standalone ? 'delivery-agent-modal delivery-agent-page' : 'form-modal delivery-agent-modal'} role="dialog" aria-modal="true" aria-labelledby="delivery-agent-heading">
      <button type="button" className="modal-close modal-back-button" onClick={() => onOpenChange(false)} aria-label={standalone ? 'Return to marketplace' : 'Close delivery portal'}>←</button>
      <div className="modal-brand-mark">t<span>.</span></div>
      <span className="eyebrow">TRADR. ERRAND · DELIVERY NETWORK</span>
      <h2 id="delivery-agent-heading">{agent?.status === 'approved' ? 'Ready for the next run?' : agent?.status === 'pending' ? 'Your application is in motion.' : 'Start your campus delivery journey.'}</h2>
      <p>{agent?.status === 'approved' ? 'You’re online for campus deliveries. Review your earnings, accept available jobs and keep each handover clear and simple.' : 'Apply to become a delivery agent, manage your approval, and accept nearby campus deliveries. The first approved agent to accept an open job secures it.'}</p>
      {(loading || busy === 'apply') && <div className="delivery-agent-floating-loader" role="status" aria-live="polite"><span className="delivery-agent-loader-orb"/><span>{busy === 'apply' ? 'Submitting your application securely…' : 'Loading your Errand account…'}</span></div>}
      {!user ? <div className="dashboard-empty delivery-agent-signin"><b>Sign in to continue.</b><span>Sign in or create an account to submit your separate Errand agent application. Marketplace seller approval does not grant delivery-agent access.</span><button type="button" className="modal-primary" onClick={onRequestSignIn}>Sign in or create account <span>↗</span></button></div> : loading ? <div className="delivery-agent-loading-state"><span className="delivery-agent-loader-orb"/><b>Loading your Errand account</b><span>Checking your application and delivery access…</span></div> : loadError && !agent ? <div className="delivery-agent-load-error" role="alert"><b>We couldn’t load your Errand account.</b><span>{loadError}</span><button type="button" className="confirmation-secondary" onClick={() => void load()}>Try again</button></div> : agent?.status === 'suspended' ? <div className="delivery-agent-confirmation" role="status"><div className="delivery-agent-confirmation-icon">×</div><span className="eyebrow">APPLICATION UPDATE</span><h3>{agent.identity_verified_at ? 'Your agent access is suspended.' : 'Your application was not approved.'}</h3><p>{agent.identity_verified_at ? 'Your Errand agent access is currently unavailable. Contact tradR. support if you need clarification.' : 'The review team could not approve your application at this time. Contact tradR. support if you would like clarification.'}</p><div className="delivery-agent-confirmation-details"><span>Applicant</span><b>{agent.display_name}</b><span>WhatsApp number</span><b>{agent.phone}</b><span>Current status</span><b>Not approved</b></div></div> : agent?.status === 'pending' ? <div className="delivery-agent-confirmation" role="status" aria-live="polite"><div className="delivery-agent-confirmation-icon">✓</div><span className="eyebrow">APPLICATION SUBMITTED</span><h3>{applicationSubmitted ? 'You’re officially in the review queue.' : 'Your application is with us.'}</h3><p>Thanks, {agent.display_name}. We’ve securely received your LCU student proof and selfie. The tradR. team will review your details. We’ll notify you in this portal, by email, and on WhatsApp when the team makes a decision.</p><div className="delivery-agent-confirmation-details"><span>Applicant</span><b>{agent.display_name}</b><span>WhatsApp number</span><b>{agent.phone}</b><span>Current status</span><b className="delivery-agent-pending-status">Pending review</b></div><div className="delivery-agent-email-status">{applicationEmailState === 'sending' ? 'Sending your confirmation email…' : applicationEmailState === 'sent' ? '✓ Confirmation email sent. Check your inbox.' : applicationEmailState === 'failed' ? 'Your application is saved, but the email could not be sent yet.' : 'Your application is saved securely.'}</div>{applicationEmailState === 'failed' && <small className="delivery-agent-email-error" role="alert">{applicationEmailError}</small>}{applicationEmailState !== 'sent' && <button type="button" className="confirmation-secondary" disabled={applicationEmailState === 'sending'} onClick={() => void sendApplicationEmail()}>{applicationEmailState === 'sending' ? 'Sending…' : 'Send confirmation email'}</button>}<button type="button" className="confirmation-secondary" onClick={() => void load()}>Refresh application status</button></div> : agent?.status === 'approved' ? <>
        <section id="errand-earnings" className="delivery-agent-finance">
          <div className="section-topline"><span>YOUR EARNINGS</span><button type="button" onClick={() => void load()} disabled={loading}>Refresh</button></div>
          <div className="delivery-agent-finance-grid">
            <article><span>TOTAL EARNED</span><b>{new Intl.NumberFormat('en-NG',{style:'currency',currency:'NGN',maximumFractionDigits:0}).format((earnings?.total_earned_kobo ?? 0)/100)}</b></article>
            <article><span>AVAILABLE</span><b>{new Intl.NumberFormat('en-NG',{style:'currency',currency:'NGN',maximumFractionDigits:0}).format((earnings?.available_kobo ?? 0)/100)}</b></article>
            <article><span>PENDING WITHDRAWAL</span><b>{new Intl.NumberFormat('en-NG',{style:'currency',currency:'NGN',maximumFractionDigits:0}).format((earnings?.pending_withdrawal_kobo ?? 0)/100)}</b></article>
            <article><span>PAID OUT</span><b>{new Intl.NumberFormat('en-NG',{style:'currency',currency:'NGN',maximumFractionDigits:0}).format((earnings?.paid_kobo ?? 0)/100)}</b></article>
          </div>
          <div className="delivery-agent-bank-card">
            <b>Bank details for withdrawals</b>
            {earnings?.account && <small>{earnings.account.account_name} · {earnings.account.bank_name} · •••• {earnings.account.account_last4}</small>}
            <div className="delivery-agent-bank-fields">
              <label>Bank name<input value={bankName} onChange={event => setBankName(event.target.value)} placeholder="e.g. Access Bank" maxLength={100}/></label>
              <label>Account name<input value={accountName} onChange={event => setAccountName(event.target.value)} placeholder="Name on bank account" maxLength={120}/></label>
              <label>10-digit account number<input value={accountNumber} onChange={event => setAccountNumber(event.target.value.replace(/\D/g,'').slice(0,10))} inputMode="numeric" placeholder={earnings?.account ? 'Enter to update account number' : '0123456789'} maxLength={10}/></label>
            </div>
            <button type="button" className="confirmation-secondary" disabled={accountBusy || bankName.trim().length<2 || accountName.trim().length<2 || accountNumber.length!==10} onClick={() => void savePayoutAccount()}>{accountBusy ? 'Saving…' : earnings?.account ? 'Update bank details' : 'Save bank details'}</button>
          </div>
          <button type="button" className="seller-order-action" disabled={!!busy || loading || !earnings?.available_kobo || !earnings.account || earnings.requests.some(item => ['requested','approved'].includes(item.status))} onClick={() => void requestWithdrawal()}>{busy === 'withdrawal' ? 'Please wait…' : 'Request withdrawal'} <span>↗</span></button>
          <div className="delivery-agent-withdrawal-history">
            <div className="section-topline"><span>WITHDRAWAL HISTORY</span></div>
            {earnings?.requests?.length ? earnings.requests.map(item => <article key={item.id}><div><b>{new Intl.NumberFormat('en-NG',{style:'currency',currency:'NGN',maximumFractionDigits:0}).format(item.amount_kobo/100)}</b><small>{new Date(item.requested_at).toLocaleString('en-NG',{dateStyle:'medium',timeStyle:'short'})} · {item.transfer_reference ? 'Transfer: '+item.transfer_reference : 'Request '+item.id.slice(0,8).toUpperCase()}</small>{item.admin_note && <small>Admin note: {item.admin_note}</small>}</div><span className={'dashboard-status '+(item.status==='paid'?'':'pending')}>{item.status.toUpperCase()}</span>{item.status==='requested' && <button type="button" className="danger-link" disabled={!!busy} onClick={() => void cancelWithdrawal(item.id)}>Cancel</button>}</article>) : <div className="dashboard-empty">No withdrawal requests yet.</div>}
          </div>
        </section>
        <div className="seller-orders-summary"><article><span>OPEN JOBS</span><b>{availableTasks.length}</b></article><article><span>YOUR ACTIVE TASKS</span><b>{assignedTasks.filter(task => !['delivered', 'failed', 'cancelled'].includes(task.delivery_status)).length}</b></article></div>
        <section id="errand-deliveries" className="delivery-agent-jobs">
          <div className="section-topline"><span>AVAILABLE NOW</span><span>FIRST ACCEPTANCE WINS</span></div>
          {availableTasks.length ? <div className="delivery-agent-task-list">{availableTasks.map(task => <article className="seller-order-card delivery-open-job" key={task.delivery_id}>
            <div className="seller-order-top"><div><span className="seller-order-number">{task.order_number}</span><small>{task.seller_name} · {new Date(task.created_at).toLocaleDateString('en-NG')}</small></div><span className="seller-order-status">OPEN JOB</span></div>
            <div className="seller-order-items">{task.items.map((item, index) => <div className="seller-order-item" key={task.delivery_id + '-' + index}><span className="seller-order-item-placeholder">t.</span><span><b>{item.title}</b><small>Quantity {item.quantity}</small></span></div>)}</div>
            <p className="seller-order-agent-note">Accept this job to reveal the pickup and buyer drop-off details. Another agent may accept it first.</p>
            <button type="button" className="seller-order-action" disabled={!!busy} onClick={() => void accept(task)}>{busy === task.delivery_id ? 'Claiming job…' : 'Accept delivery'} <span>↗</span></button>
          </article>)}</div> : <div className="dashboard-empty"><b>No open delivery jobs right now.</b><span>Keep notifications on. New paid orders will appear here as soon as sellers mark them ready.</span></div>}
        </section>
        <section className="delivery-agent-jobs">
          <div className="section-topline"><span>YOUR ACCEPTED JOBS</span><button type="button" onClick={() => void load()} disabled={loading}>Refresh</button></div>
          {assignedTasks.length ? <div className="delivery-agent-task-list">{assignedTasks.map(task => <article className="seller-order-card" key={task.delivery_id}>
            <div className="seller-order-top"><div><span className="seller-order-number">{task.order_number}</span><small>{task.seller_name} · {new Date(task.created_at).toLocaleDateString('en-NG')}</small></div><span className="seller-order-status">{task.delivery_status.replaceAll('_', ' ')}</span></div>
            <div className="seller-order-delivery"><b>Drop-off address</b><span>{task.destination?.address || 'Address not supplied'}</span>{task.destination?.instructions && <small>Instructions: {task.destination.instructions}</small>}</div>
            {['assigned', 'picked_up'].includes(task.delivery_status) && <div className="delivery-agent-contact-list">
              <div className="seller-order-buyer"><span><small>BUYER</small><b>{task.buyer_name || 'Buyer'}</b>{task.buyer_phone && <a href={`tel:${task.buyer_phone}`}>{task.buyer_phone}</a>}</span>{task.buyer_phone && <a className="delivery-agent-call-button" href={`tel:${task.buyer_phone}`} aria-label={`Call buyer ${task.buyer_name || ''}`}>Call buyer</a>}</div>
              <div className="seller-order-buyer"><span><small>SELLER</small><b>{task.seller_name || 'Seller'}</b>{task.seller_phone && <a href={`tel:${task.seller_phone}`}>{task.seller_phone}</a>}</span>{task.seller_phone && <a className="delivery-agent-call-button" href={`tel:${task.seller_phone}`} aria-label={`Call seller ${task.seller_name || ''}`}>Call seller</a>}</div>
              {!task.buyer_phone && !task.seller_phone && <small>Contact numbers have not been provided for this order.</small>}
            </div>}
            <button type="button" className="seller-order-chat-button" onClick={() => { setAgentChatOrderId(task.order_id); setAgentChatOpen(true) }}>Message buyer <span>↗</span></button>
            {task.delivery_status === 'assigned' && <button type="button" className="seller-order-action" disabled={!!busy} onClick={() => void markPickedUp(task)}>{busy === task.delivery_id ? 'Updating…' : 'Confirm pickup'} <span>↗</span></button>}
            {task.delivery_status === 'picked_up' && <div className="delivery-agent-manual-check"><b>Before handover, check in person</b><span>Ask the buyer’s name and compare it with <strong>{task.buyer_name || 'the order details'}</strong>. Ask the buyer to confirm order number <strong>{task.order_number}</strong>.</span><button type="button" className="seller-order-action" disabled={!!busy} onClick={() => void confirmHandover(task)}>{busy === task.delivery_id ? 'Recording…' : 'Confirm handover'} <span>↗</span></button></div>}
            {task.delivery_status === 'delivered' && <div className="buyer-order-complete">✓ Handover recorded · awaiting buyer receipt confirmation</div>}
            {['assigned', 'picked_up'].includes(task.delivery_status) && <details className="delivery-agent-issue">
              <summary>Report a delivery problem</summary>
              <label>Issue type<select value={issueReasons[task.delivery_id] || 'other'} onChange={event => setIssueReasons(current => ({ ...current, [task.delivery_id]: event.target.value }))}>
                <option value="buyer_unavailable">Buyer unavailable</option><option value="address_issue">Address issue</option><option value="item_issue">Item or package issue</option><option value="safety_concern">Safety concern</option><option value="vehicle_issue">Vehicle issue</option><option value="other">Other</option>
              </select></label>
              <label>What happened?<textarea value={issueDetails[task.delivery_id] || ''} onChange={event => setIssueDetails(current => ({ ...current, [task.delivery_id]: event.target.value.slice(0, 2000) }))} rows={3} maxLength={2000} placeholder="Explain the issue so the team can investigate." /></label>
              <button type="button" className="seller-order-action" disabled={!!busy || (issueDetails[task.delivery_id] || '').trim().length < 10} onClick={() => void reportIssue(task)}>{busy === 'issue-' + task.delivery_id ? 'Reporting…' : 'Submit issue report'}</button>
            </details>}
          </article>)}</div> : <div className="dashboard-empty"><b>No accepted jobs yet.</b><span>Accept an open job above when you are ready to handle it.</span></div>}
        </section>
      </> : <form onSubmit={apply} className="delivery-agent-application">
        <div className="dashboard-empty"><b>Become a tradR delivery agent.</b><span>Submit your name, WhatsApp number, Lead City University ID card or a screenshot of your student portal, and a clear selfie. Your documents are stored privately and reviewed by the tradR. team before you can accept jobs.</span></div>
        <label>Full name<input value={name} onChange={event => setName(event.target.value)} minLength={2} maxLength={100} required placeholder="Your name as shown on your LCU profile"/></label>
        <label>WhatsApp number (Nigeria only)<input type="tel" value={phone} onChange={event => setPhone(event.target.value)} onBlur={() => { const normalized = normalizeNigerianPhone(phone); if (normalized) setPhone(normalized) }} inputMode="tel" autoComplete="tel" maxLength={18} required placeholder="09012345678 or +2349012345678"/><small>Use an 11-digit Nigerian WhatsApp number or its +234 international format. We’ll save it in +234 format.</small></label>
        <small className="field-hint delivery-agent-whatsapp-disclosure">By continuing and submitting your application, you agree to receive automated WhatsApp messages from tradR. Errand about your application status and delivery-agent account updates at this number. You can opt out at any time.</small>
        <label>Lead City University student proof <small>Upload your LCU ID card or a screenshot of your student portal · JPG, PNG or PDF · max 5 MB</small><input type="file" accept="image/jpeg,image/png,application/pdf" required onChange={event => setGovernmentId(event.target.files?.[0] || null)}/></label>
        <label>Clear selfie <small>JPG or PNG · max 5 MB</small><input type="file" accept="image/jpeg,image/png" required onChange={event => setSelfie(event.target.files?.[0] || null)}/></label>
        <button className="modal-primary" disabled={busy === 'apply'}>{busy === 'apply' ? 'Submitting…' : 'Submit application'} <span>↗</span></button>
        <small className="form-footnote">Only current Lead City University students should apply. Your LCU student proof and selfie are reviewed privately before agent approval.</small>
      </form>}
    </section>
    {agent && <OrderInbox db={db} user={user ? { id: user.id } : null} open={agentChatOpen} openOrderId={agentChatOrderId} onOpenChange={setAgentChatOpen} onOpenOrderHandled={() => setAgentChatOrderId(null)} onToast={onToast} />}
  </div>
}
