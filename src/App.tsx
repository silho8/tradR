import { lazy, Suspense, useEffect, useMemo, useRef, useState, type FormEvent } from 'react'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { createClient } from '@supabase/supabase-js'
import InstallGuide from './InstallGuide'
import CartCheckout from './CartCheckout'
import SellerOrders from './SellerOrders'
import SellerWithdrawals from './SellerWithdrawals'
import BuyerOrders from './BuyerOrders'
import OrderInbox from './OrderInbox'
import DeliveryAgentPortal from './DeliveryAgentPortal'
import SellerPaymentDetails from './SellerPaymentDetails'

const AdminPanel = lazy(() => import('./AdminPanel'))

const currentAppPath = () => window.location.pathname.replace(/\/+$/, '') || '/'
const isErrandAppRoute = () => window.location.hostname.toLowerCase() === 'errand.tradrr.store' || currentAppPath() === '/errand'
const isAdminAppRoute = () => window.location.hostname.toLowerCase() === 'admin.tradrr.store' || currentAppPath() === '/admin'
const authCallbackUrl = (path: '/auth/confirmed' | '/auth/reset-password') => `${window.location.origin}${path}`

const categories = [
  ['All finds', 'grid'], ['Food & Drinks', 'utensils'], ['Fashion & Thrift', 'shirt'], ['Electronics', 'headphones'],
  ['Beauty & Hair', 'sparkles'], ['Books & Study Materials', 'book'], ['Tech Services', 'laptop'],
  ['Laundry & Cleaning', 'washing'], ['Accommodation', 'home'], ['Other Services', 'layers']
]
type Listing = { id: string; title: string; description: string; category: string; price_ngn: number; stock_quantity?: number | null; image_urls: string[]; created_at: string; vendor?: { id?: string; profile_id?: string; shop_name: string; bio?: string | null; logo_url?: string | null } | null }
type VendorProfile = { id: string; shop_name: string; bio: string; logo_url: string | null; created_at?: string }
type ReportReason = 'non_delivery' | 'suspected_scam' | 'misleading_listing' | 'harassment' | 'other'
const allowedImageTypes = ['image/jpeg', 'image/png', 'image/webp', 'image/avif']
const maxImageBytes = 5 * 1024 * 1024
function imageExtension(file: File) { return ({ 'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp', 'image/avif': 'avif' } as Record<string, string>)[file.type] || 'jpg' }
const images = [
  'photo-1595476108010-b4d1f102b1b1','photo-1543076447-215ad9ba6923','photo-1505740420928-5e560c06d30e',
  'photo-1473093295043-cdd812d0e601','photo-1455390582262-044cdead277a','photo-1542291026-7eec264c27ff',
  'photo-1534528741775-53994a69daeb','photo-1496181133206-80ce9b88a853'
]
const demoListings: Listing[] = ([
  ['Clean girl knotless braids','Beauty & Hair',12000,'Tomi Hair Studio','Neat, lightweight braids with a clean finish. Book your slot before the weekend.'],
  ['Vintage denim jacket','Fashion & Thrift',8500,'Second Story','A really good thrift find. Size M, great condition, ready for pickup on campus.'],
  ['Your new everyday headphones','Electronics',18500,'Plug Point LCU','Wireless headphones with a full sound and long battery life. Test before you buy.'],
  ['Late-night pasta bowl','Food & Drinks',4500,'The Hungry Student','Creamy pasta, grilled chicken and a little heat. Made fresh and delivered around campus.'],
  ['BIO 201 study pack','Books & Study Materials',2500,'Study Plug','Well-organised study notes and practice questions for revision season.'],
  ['Clean sneakers, no stress','Laundry & Cleaning',3000,'FreshStep Care','Deep clean for your favourite kicks. Drop off in the morning, collect same day.'],
  ['Portraits that feel like you','Other Services',10000,'Frame by Feyi','Natural-light portraits for birthdays, graduation shoots and your next profile picture.'],
  ['Laptop setup & quick fixes','Tech Services',5000,'Byte Buddy','Windows setup, software installs and laptop troubleshooting without the runaround.']
] as const).map((item, i) => ({ id: 'demo-' + i, title: item[0], category: item[1], price_ngn: item[2], vendor: { shop_name: item[3] }, description: item[4], image_urls: ['https://images.unsplash.com/' + images[i] + '?auto=format&fit=crop&w=900&q=80'], created_at: new Date(Date.now() - i * 100000).toISOString() }))

const url = import.meta.env.VITE_SUPABASE_URL as string | undefined
const key = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY as string | undefined
const db = url && key ? createClient(url, key) : null
const money = (n: number) => new Intl.NumberFormat('en-NG', { style: 'currency', currency: 'NGN', maximumFractionDigits: 0 }).format(n)
const vapidPublicKey = import.meta.env.VITE_VAPID_PUBLIC_KEY as string | undefined
function decodeBase64Url(value: string) { const padded = value.replace(/-/g, '+').replace(/_/g, '/') + '='.repeat((4 - value.length % 4) % 4); return Uint8Array.from(atob(padded), char => char.charCodeAt(0)) }
type Confirmation = { kind: 'success' | 'info' | 'error'; eyebrow: string; title: string; message: string; detail?: string; primaryLabel: string; action: 'dismiss' | 'shop'; secondaryLabel?: string; shopSubmitted?: boolean; canResendConfirmation?: boolean }
type PaymentReturn = { txRef: string; state: 'checking' | 'pending' | 'succeeded' | 'failed' | 'cancelled' | 'error'; listingTitle?: string; expiresAt?: string; subscriptionType?: 'listing' | 'shop_monthly'; message?: string; checkoutCancelled?: boolean }
type AppNotification = { id: string; kind: string; title: string; message: string; entity_type: string | null; entity_id: string | null; read_at: string | null; created_at: string }

function Icon({ name, size = 19 }: { name: string; size?: number }) {
  const paths: Record<string, string> = {
    search: 'm20 20-4.4-4.4M17 10a7 7 0 1 1-14 0 7 7 0 0 1 14 0Z',
    cart: 'M3 3h2l2.2 11.2a2 2 0 0 0 2 1.6h8.9a2 2 0 0 0 1.9-1.4L22 8H6m4 12h.01M18 20h.01',
    home: 'm3 10 9-7 9 7v10a1 1 0 0 1-1 1h-5v-6H11v6H5a2 2 0 0 1-2-2Z',
    user: 'M20 21a8 8 0 0 0-16 0m8-10a4 4 0 1 0 0-8 4 4 0 0 0 0 8Z',
    shop: 'M3 10h18l-1.5-6h-15L3 10Zm2 0v10h14V10M9 20v-6h6v6M3 10a3 3 0 0 0 6 0 3 3 0 0 0 6 0 3 3 0 0 0 6 0',
    heart: 'M20.8 4.6a5.5 5.5 0 0 0-7.8 0L12 5.7l-1.1-1.1a5.5 5.5 0 0 0-7.8 7.8l1.1 1.1L12 21l7.8-7.5 1.1-1.1a5.5 5.5 0 0 0-.1-7.8Z',
    plus: 'M12 5v14m-7-7h14',
    pin: 'M20 10c0 5-8 11-8 11S4 15 4 10a8 8 0 1 1 16 0Zm-5 0a3 3 0 1 1-6 0 3 3 0 0 1 6 0Z',
    close: 'M18 6 6 18M6 6l12 12', check: 'm5 12 4 4L19 6',
    message: 'M21 11.5a8.4 8.4 0 0 1-.9 3.8 8.5 8.5 0 0 1-7.6 4.7 8.4 8.4 0 0 1-3.8-.9L3 21l1.9-5.7a8.4 8.4 0 0 1-.9-3.8 8.5 8.5 0 0 1 4.7-7.6 8.4 8.4 0 0 1 3.8-.9h.5a8.5 8.5 0 0 1 8 8v.5Z',
    orders: 'M9 4.5h-2A2.5 2.5 0 0 0 4.5 7v12A2.5 2.5 0 0 0 7 21.5h10a2.5 2.5 0 0 0 2.5-2.5V7A2.5 2.5 0 0 0 17 4.5h-2M9 3h6v4H9zM8.5 12h7M8.5 16h7',
    copy: 'M8 8h12v13H8zM4 16H3V3h12v2',
    edit: 'm16 4 4 4M4 20l4-.8L19 8a2.1 2.1 0 0 0-3-3L5 16z',
    banknote: 'M2 6h20v12H2zM6 10h.01M18 14h.01M12 9a3 3 0 1 0 0 6 3 3 0 0 0 0-6Z',
    sliders: 'M4 21v-7m0-4V3m8 18v-9m0-4V3m8 18v-5m0-4V3M2 14h4m4-6h4m4 8h4',
    grid: 'M3 3h7v7H3zM14 3h7v7h-7zM3 14h7v7H3zM14 14h7v7h-7z',
    utensils: 'M3 3v7a3 3 0 0 0 6 0V3M6 3v18M16 3v8a3 3 0 0 0 6 0V3M19 11v10',
    shirt: 'M16 4l4 2 2 5-4 2v8H6v-8l-4-2 2-5 4-2a4 4 0 0 0 8 0Z',
    headphones: 'M3 14v-3a9 9 0 0 1 18 0v3M3 14h4v7H6a3 3 0 0 1-3-3v-4Zm18 0h-4v7h1a3 3 0 0 0 3-3v-4Z',
    sparkles: 'm12 3 1.8 5.2L19 10l-5.2 1.8L12 17l-1.8-5.2L5 10l5.2-1.8L12 3Zm7 12 .9 2.1L22 18l-2.1.9L19 21l-.9-2.1L16 18l2.1-.9L19 15ZM5 2l.8 2.2L8 5l-2.2.8L5 8l-.8-2.2L2 5l2.2-.8L5 2Z',
    book: 'M4 4.5A2.5 2.5 0 0 1 6.5 2H20v17H6.5A2.5 2.5 0 0 0 4 21.5v-17Zm0 0V21m4-14h8m-8 4h8',
    laptop: 'M4 5h16v11H4zM2 20h20l-2-4H4l-2 4Z',
    washing: 'M4 3h16v18H4zM8 7h8m-4 3a4 4 0 1 0 0 8 4 4 0 0 0 0-8Zm6-4h.01',
    layers: 'm12 3 9 5-9 5-9-5 9-5Zm-9 9 9 5 9-5M3 16l9 5 9-5'
  }
  return <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={paths[name] ?? paths.search} /></svg>
}

export default function App() {
  const queryClient = useQueryClient()
  const [category, setCategory] = useState('All finds')
  const [search, setSearch] = useState('')
  const [searchOpen, setSearchOpen] = useState(false)
  const [searchPage, setSearchPage] = useState(0)
  const [debouncedSearch, setDebouncedSearch] = useState('')
  const [sort, setSort] = useState('latest')
  const [filtersOpen, setFiltersOpen] = useState(false)
  const [minPrice, setMinPrice] = useState('')
  const [maxPrice, setMaxPrice] = useState('')
  const [favorites, setFavorites] = useState<string[]>(() => { try { const saved = window.localStorage.getItem('tradr.saved-listings.v1'); return saved ? JSON.parse(saved) as string[] : [] } catch { return [] } })
  const [savedOnly, setSavedOnly] = useState(false)
  const [mobileTab, setMobileTab] = useState<'explore' | 'saved' | 'cart' | 'orders' | 'account'>('explore')
  const [authOpen, setAuthOpen] = useState(false)
  const [settingsOpen, setSettingsOpen] = useState(false)
  const [darkMode, setDarkMode] = useState(() => { try { return window.localStorage.getItem('tradr.theme.v1') == 'dark' } catch { return false } })
  const [listingOpen, setListingOpen] = useState(false)
  const [vendorOnboardingOpen, setVendorOnboardingOpen] = useState(false)
  const [payoutVerified, setPayoutVerified] = useState(false)
  const [payoutReminderOpen, setPayoutReminderOpen] = useState(false)
  const [payoutReminderChecked, setPayoutReminderChecked] = useState(false)
  const [payoutReminderCheckFailed, setPayoutReminderCheckFailed] = useState(false)
  const [focusPayoutOnDashboard, setFocusPayoutOnDashboard] = useState(false)
  const [dashboardOpen, setDashboardOpen] = useState(false)
  const [buyerOrdersOpen, setBuyerOrdersOpen] = useState(false)
  const [orderInboxOpen, setOrderInboxOpen] = useState(false)
  const [chatOrderId, setChatOrderId] = useState<string | null>(null)
  const [deliveryAgentOpen, setDeliveryAgentOpen] = useState(() => isErrandAppRoute())
  const isErrandRoute = isErrandAppRoute()
  const isAdminRoute = isAdminAppRoute()
  const pushPromptAudience = isAdminRoute ? 'admin' : isErrandRoute ? 'agent' : 'seller'
  const [activityOpen, setActivityOpen] = useState(false)
  const [adminOpen, setAdminOpen] = useState(() => isAdminAppRoute())
  const [myListings, setMyListings] = useState<Array<{ id: string; title: string; description: string; category: string; price_ngn: number; stock_quantity: number | null; image_urls: string[]; status: string; moderation_status: string; visible_until: string | null }>>([])
  const feedSeed = useRef(Math.random())
  const [transactions, setTransactions] = useState<Array<{ id: string; listing_id: string; buyer_id: string; seller_id: string; status: string; buyer_confirmed: boolean; seller_confirmed: boolean; created_at: string; listing?: { title?: string } | null; seller?: { shop_name?: string } | null }>>([])
  const [notifications, setNotifications] = useState<AppNotification[]>([])
  const [unreadChatCount, setUnreadChatCount] = useState(0)
  const [notificationBusyId, setNotificationBusyId] = useState('')
  const [pushBusy, setPushBusy] = useState(false)
  const [pushEnabled, setPushEnabled] = useState(false)
  const [pushPromptOpen, setPushPromptOpen] = useState(false)
  const [pushPromptDismissed, setPushPromptDismissed] = useState(false)
  const [deliveryAgentApproved, setDeliveryAgentApproved] = useState(false)
  const [notificationSoundEnabled, setNotificationSoundEnabled] = useState(() => {
    try { return window.localStorage.getItem('tradr.notification-sound.v1') !== 'off' } catch { return true }
  })
  const notificationAudio = useRef<HTMLAudioElement | null>(null)
  const [notificationFilter, setNotificationFilter] = useState<'all' | 'unread'>('all')
  const [reviewedTransactionIds, setReviewedTransactionIds] = useState<string[]>([])
  const [reviewTarget, setReviewTarget] = useState<string | null>(null)
  const [reviewRating, setReviewRating] = useState(5)
  const [reviewText, setReviewText] = useState('')
  const [reviewBusy, setReviewBusy] = useState(false)
  const [editingListingId, setEditingListingId] = useState<string | null>(null)
  const [existingListingImages, setExistingListingImages] = useState<string[]>([])
  const [deletingListingId, setDeletingListingId] = useState<string | null>(null)
  const [vendorStatus, setVendorStatus] = useState<string | null>(null)
  const [vendorProfile, setVendorProfile] = useState<VendorProfile | null>(null)
  const [logoFile, setLogoFile] = useState<File | null>(null)
  const [logoPreviewUrl, setLogoPreviewUrl] = useState('')
  const [logoBusy, setLogoBusy] = useState(false)
  const [listingFiles, setListingFiles] = useState<File[]>([])
  const [listingPreviewUrls, setListingPreviewUrls] = useState<string[]>([])
  const [reportTarget, setReportTarget] = useState<{ vendorId: string; vendorName: string; listingId?: string; listingTitle?: string } | null>(null)
  const [reportReason, setReportReason] = useState<ReportReason>('non_delivery')
  const [reportDetails, setReportDetails] = useState('')
  const [reportFiles, setReportFiles] = useState<File[]>([])
  const [reportPreviewUrls, setReportPreviewUrls] = useState<string[]>([])
  const [reportBusy, setReportBusy] = useState(false)
  const [shopName, setShopName] = useState('')
  const [shopNameEdit, setShopNameEdit] = useState('')
  const [shopNameBusy, setShopNameBusy] = useState(false)
  const [shopBioEdit, setShopBioEdit] = useState('')
  const [shopBioEditing, setShopBioEditing] = useState(false)
  const [shopBioBusy, setShopBioBusy] = useState(false)
  const [accountType, setAccountType] = useState<'buyer' | 'seller'>('buyer')
  const [shopBio, setShopBio] = useState('')
  const [selected, setSelected] = useState<Listing | null>(null)
  const [shopPreview, setShopPreview] = useState<NonNullable<Listing['vendor']> | null>(null)
  const [shopPageId, setShopPageId] = useState<string | null>(() => window.location.pathname.match(/^\/shop\/([a-zA-Z0-9-]+)\/?$/)?.[1] ?? null)
  const [shopCategory, setShopCategory] = useState('All')
  const [selectedImageIndex, setSelectedImageIndex] = useState(0)
  const galleryTouchStart = useRef<number | null>(null)
  const [toast, setToast] = useState('')
  const [confirmation, setConfirmation] = useState<Confirmation | null>(null)
  const [paymentReturn, setPaymentReturn] = useState<PaymentReturn | null>(null)
  const [paymentRetry, setPaymentRetry] = useState(0)
  const [authReady, setAuthReady] = useState(false)
  const [emailConfirmationLanding] = useState(() => window.location.pathname.replace(/\/+$/, '') === '/auth/confirmed')
  const [emailConfirmationVerified, setEmailConfirmationVerified] = useState(false)
  const [confirmationCheckComplete, setConfirmationCheckComplete] = useState(false)
  const [user, setUser] = useState<{ id: string; email?: string; role?: string; accountType?: string; created_at?: string; emailConfirmedAt?: string } | null>(null)
  const shouldShowPushPrompt = pushPromptAudience === 'admin' ? user?.role === 'admin' : pushPromptAudience === 'agent' ? deliveryAgentApproved : user?.accountType === 'seller'
  const [authMode, setAuthMode] = useState<'signup' | 'signin' | 'reset' | 'recovery'>(() => window.location.pathname.replace(/\/+$/, '') === '/auth/reset-password' ? 'recovery' : 'signup')
  const [name, setName] = useState('')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [whatsappPhone, setWhatsappPhone] = useState('')
  const [whatsappOptIn] = useState(true)
  const [accountWhatsappPhone, setAccountWhatsappPhone] = useState('')
  const [accountWhatsappBusy, setAccountWhatsappBusy] = useState(false)
  const [authNotice, setAuthNotice] = useState('')
  const [showResendConfirmation, setShowResendConfirmation] = useState(false)
  const [resendBusy, setResendBusy] = useState(false)
  const [resendCooldown, setResendCooldown] = useState(0)
  const [busy, setBusy] = useState(false)
  const [form, setForm] = useState({ title: '', description: '', category: '', price_ngn: '', stock_quantity: '1' })
  // Seller access is currently free for every account. Billing can be re-enabled deliberately later.
  const shopAccessActive = true

  useEffect(() => {
    // Keep the legacy /errand entry point on the dedicated origin before auth
    // starts, because browser sessions are scoped to each origin.
    if (window.location.hostname.toLowerCase() !== 'errand.tradrr.store' && currentAppPath() === '/errand') {
      window.location.replace('https://errand.tradrr.store/')
    }
  }, [])

  useEffect(() => {
    const timer = window.setTimeout(() => setDebouncedSearch(search), 250)
    return () => window.clearTimeout(timer)
  }, [search])

  const searchResultsQuery = useQuery({
    queryKey: ['marketplace-search', debouncedSearch, category, minPrice, maxPrice, sort, searchPage],
    enabled: searchOpen,
    queryFn: async () => {
      if (!db) {
        const term = debouncedSearch.trim().toLowerCase()
        const items = demoListings.filter(item =>
          (!term || [item.title, item.description, item.category, item.vendor?.shop_name ?? ''].some(value => value.toLowerCase().includes(term))) &&
          (category === 'All finds' || item.category === category) &&
          (!minPrice.trim() || item.price_ngn >= Number(minPrice)) &&
          (!maxPrice.trim() || item.price_ngn <= Number(maxPrice))
        )
        return { items: items.slice(searchPage * 20, searchPage * 20 + 20), totalCount: items.length }
      }
      const { data, error } = await db.rpc('search_marketplace_listings', {
        p_search: debouncedSearch.trim() || null,
        p_category: category === 'All finds' ? null : category,
        p_min_price: minPrice.trim() ? Math.max(0, Math.floor(Number(minPrice))) : null,
        p_max_price: maxPrice.trim() ? Math.max(0, Math.floor(Number(maxPrice))) : null,
        p_sort: sort,
        p_limit: 20,
        p_offset: searchPage * 20
      })
      if (error) throw error
      const items = (data ?? []) as unknown as Array<Listing & { total_count: number; relevance: number }>
      return { items, totalCount: Number(items[0]?.total_count ?? 0) }
    },
    staleTime: 15_000,
    refetchOnWindowFocus: false
  })

  const query = useQuery({
    queryKey: ['listings'],
    queryFn: async () => {
      if (!db) return demoListings
      const { data, error } = await db.from('listings').select('id,title,description,category,price_ngn,stock_quantity,image_urls,created_at,vendor:vendors(id,profile_id,shop_name,bio,logo_url)').eq('status', 'published').eq('moderation_status', 'approved').gt('visible_until', new Date().toISOString()).order('created_at', { ascending: false }).limit(60)
      if (error) throw error
      if (!data?.length && import.meta.env.DEV) return demoListings
      return (data ?? []) as unknown as Listing[]
    },
    staleTime: 0,
    refetchInterval: 10_000,
    refetchIntervalInBackground: false,
    refetchOnWindowFocus: true,
    refetchOnReconnect: true
  })

  useEffect(() => {
    if (!db) return
    const channel = db
      .channel('marketplace-listing-changes')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'listings' }, () => {
        void query.refetch()
        void queryClient.invalidateQueries({ queryKey: ['marketplace-search'] })
      })
      .subscribe((status) => {
        if (status === 'SUBSCRIBED') {
          void query.refetch()
          void queryClient.invalidateQueries({ queryKey: ['marketplace-search'] })
        }
      })

    return () => { void db.removeChannel(channel) }
  }, [query.refetch, queryClient])

  const ratingsQuery = useQuery({
    queryKey: ['seller-ratings'],
    queryFn: async () => {
      if (!db) return {} as Record<string, { average: number; count: number }>
      const { data, error } = await db.from('seller_reviews').select('vendor_id,rating')
      if (error) throw error
      const totals: Record<string, { sum: number; count: number }> = {}
      for (const review of data ?? []) {
        const entry = totals[review.vendor_id] ?? { sum: 0, count: 0 }
        entry.sum += Number(review.rating)
        entry.count += 1
        totals[review.vendor_id] = entry
      }
      return Object.fromEntries(Object.entries(totals).map(([id, value]) => [id, { average: value.sum / value.count, count: value.count }]))
    }
  })

  const shopPageQuery = useQuery({
    queryKey: ['public-shop-page', shopPageId],
    enabled: !!db && !!shopPageId,
    queryFn: async () => {
      if (!db || !shopPageId) return null
      const { data: vendor, error: vendorError } = await db.from('vendors').select('id,profile_id,shop_name,bio,logo_url,verification_status,created_at').eq('id', shopPageId).maybeSingle()
      if (vendorError) throw vendorError
      if (!vendor || vendor.verification_status !== 'approved') return null
      const [{ data, error }, { data: reviewData, error: reviewError }, { data: ratingData, error: ratingError }, { data: completedSalesData, error: completedSalesError }] = await Promise.all([
        db.from('listings').select('id,title,description,category,price_ngn,stock_quantity,image_urls,created_at,vendor:vendors(id,profile_id,shop_name,bio,logo_url)').eq('vendor_id', shopPageId).eq('status', 'published').eq('moderation_status', 'approved').gt('visible_until', new Date().toISOString()).order('created_at', { ascending: false }).limit(60),
        db.from('seller_reviews').select('id,rating,review_text,created_at').eq('vendor_id', shopPageId).order('created_at', { ascending: false }).limit(6),
        db.from('seller_reviews').select('rating').eq('vendor_id', shopPageId),
        db.rpc('get_public_shop_completed_sales', { p_vendor_id: shopPageId })
      ])
      if (error) throw error
      if (reviewError) throw reviewError
      if (ratingError) throw ratingError
      if (completedSalesError) throw completedSalesError
      const reviews = reviewData ?? []
      const allRatings = ratingData ?? []
      const rating = allRatings.length ? allRatings.reduce((sum, review) => sum + Number(review.rating), 0) / allRatings.length : null
      return { vendor: vendor as NonNullable<Listing['vendor']> & { created_at: string }, listings: (data ?? []) as unknown as Listing[], reviews, rating, reviewCount: allRatings.length, completedSales: Number(completedSalesData ?? 0) }
    },
    staleTime: 30_000
  })

  const reviewsQuery = useQuery({
    queryKey: ['seller-review-details', selected?.vendor?.id],
    enabled: !!db && !!selected?.vendor?.id,
    queryFn: async () => {
      const vendorId = selected?.vendor?.id
      if (!db || !vendorId) return []
      const { data, error } = await db.from('seller_reviews').select('id,rating,review_text,created_at').eq('vendor_id', vendorId).order('created_at', { ascending: false }).limit(5)
      if (error) throw error
      return data ?? []
    }
  })

  useEffect(() => {
    if (!db) { setAuthReady(true); return }
    // Subscribe before reading the session so the confirmation callback's SIGNED_IN
    // event cannot be missed while Supabase exchanges the one-time email token.
    const { data } = db.auth.onAuthStateChange((event, session) => {
      const authUser = session?.user
      setUser(authUser ? { id: authUser.id, email: authUser.email, created_at: authUser.created_at, emailConfirmedAt: authUser.email_confirmed_at ?? undefined, role: typeof authUser.app_metadata?.role === 'string' ? authUser.app_metadata.role : undefined, accountType: typeof authUser.user_metadata?.account_type === 'string' ? authUser.user_metadata.account_type : undefined } : null)
      if (emailConfirmationLanding && event === 'SIGNED_IN' && !!authUser?.email_confirmed_at) setEmailConfirmationVerified(true)
      if (event === 'PASSWORD_RECOVERY') {
        setAuthMode('recovery')
        setPassword('')
        setAuthNotice('Choose a new password for your tradR account.')
        setAuthOpen(true)
      }
      setAuthReady(true)
    })
    db.auth.getSession().then(({ data: sessionData }) => {
      const authUser = sessionData.session?.user
      if (authUser) setUser({ id: authUser.id, email: authUser.email, created_at: authUser.created_at, emailConfirmedAt: authUser.email_confirmed_at ?? undefined, role: typeof authUser.app_metadata?.role === 'string' ? authUser.app_metadata.role : undefined, accountType: typeof authUser.user_metadata?.account_type === 'string' ? authUser.user_metadata.account_type : undefined })
      setAuthReady(true)
      if (emailConfirmationLanding) setConfirmationCheckComplete(true)
    }).catch(() => { setAuthReady(true); if (emailConfirmationLanding) setConfirmationCheckComplete(true) })
    return () => data.subscription.unsubscribe()
  }, [])

  useEffect(() => {
    if (resendCooldown <= 0) return
    const timer = window.setTimeout(() => setResendCooldown(value => Math.max(0, value - 1)), 1000)
    return () => window.clearTimeout(timer)
  }, [resendCooldown])
  useEffect(() => {
    if (!db || !user || !settingsOpen) return
    let cancelled = false
    db.auth.getUser().then(({ data, error }) => {
      if (cancelled || error || !data.user) return
      const metadata = data.user.user_metadata ?? {}
      setAccountWhatsappPhone(String(metadata.whatsapp_phone ?? ''))
    })
    return () => { cancelled = true }
  }, [settingsOpen, user?.id])

  useEffect(() => {
    if (!authReady || !user) return
    const params = new URLSearchParams(window.location.search)
    const orderId = params.get('order_chat')
    if (!orderId) return
    setChatOrderId(orderId)
    setOrderInboxOpen(true)
    params.delete('order_chat')
    window.history.replaceState({}, '', window.location.pathname + (params.toString() ? '?' + params.toString() : '') + window.location.hash)
  }, [authReady, user?.id])

  useEffect(() => {
    if (!db || !authReady || !user) { setUnreadChatCount(0); return }
    let active = true
    const refreshUnreadChats = async () => {
      const [{ count: orderCount, error: orderError }, { count: supportCount, error: supportError }] = await Promise.all([
        db.from('order_chat_messages').select('id', { count: 'exact', head: true }).neq('sender_id', user.id).is('recipient_read_at', null),
        db.from('order_support_messages').select('id', { count: 'exact', head: true }).neq('sender_id', user.id).is('recipient_read_at', null)
      ])
      if (active && !orderError && !supportError) setUnreadChatCount((orderCount ?? 0) + (supportCount ?? 0))
    }
    void refreshUnreadChats()
    const channel = db.channel('tradr-global-chat-unread-' + user.id)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'order_chat_messages' }, () => { void refreshUnreadChats() })
      .on('postgres_changes', { event: '*', schema: 'public', table: 'order_support_messages' }, () => { void refreshUnreadChats() })
      .subscribe()
    return () => { active = false; void db.removeChannel(channel) }
  }, [db, authReady, user?.id])

  useEffect(() => {
    if (!db || !authReady || !user) { setNotifications([]); return }
    let cancelled = false
    const loadNotifications = async () => {
      const { data, error } = await db.from('notifications').select('id,kind,title,message,entity_type,entity_id,read_at,created_at').eq('user_id', user.id).order('created_at', { ascending: false }).limit(40)
      if (error) { console.warn('Could not load tradR notifications:', error.message); return }
      if (!cancelled) setNotifications((data ?? []) as AppNotification[])
    }
    void loadNotifications()
    const channel = db.channel('tradr-notifications-' + user.id)
      .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'notifications', filter: 'user_id=eq.' + user.id }, () => {
        void loadNotifications()
        if (notificationSoundEnabled && document.visibilityState === 'visible') {
          const audio = notificationAudio.current ?? new Audio('/sounds/tradr-notification.mp3')
          notificationAudio.current = audio
          audio.currentTime = 0
          void audio.play().catch(error => console.warn('Could not play tradR notification sound:', error))
        }
      })
      .on('postgres_changes', { event: 'UPDATE', schema: 'public', table: 'notifications', filter: 'user_id=eq.' + user.id }, () => { void loadNotifications() })
      .subscribe()
    return () => { cancelled = true; void db.removeChannel(channel) }
  }, [authReady, user?.id, notificationSoundEnabled])

  useEffect(() => {
    const listingId = new URLSearchParams(window.location.search).get('listing')
    if (!listingId || !query.data) return
    const target = query.data.find(item => item.id === listingId)
    if (target) {
      setSelectedImageIndex(0)
      setSelected(target)
      setActivityOpen(false)
      const params = new URLSearchParams(window.location.search)
      params.delete('listing')
      const rest = params.toString()
      window.history.replaceState({}, '', window.location.pathname + (rest ? '?' + rest : '') + window.location.hash)
    }
  }, [query.data])

  useEffect(() => {
    if (!db || !authReady || !user || !('Notification' in window) || Notification.permission !== 'granted' || !('serviceWorker' in navigator) || !('PushManager' in window) || !vapidPublicKey) return
    let cancelled = false
    void (async () => {
      const registration = await navigator.serviceWorker.ready
      let subscription = await registration.pushManager.getSubscription()
      if (!subscription) subscription = await registration.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: decodeBase64Url(vapidPublicKey) })
      if (cancelled) return
      const json = subscription.toJSON()
      const keys = json.keys
      if (!json.endpoint || !keys?.p256dh || !keys?.auth) throw new Error('Invalid browser push subscription.')
      const { error } = await db.from('push_subscriptions').upsert({ user_id: user.id, endpoint: json.endpoint, p256dh: keys.p256dh, auth: keys.auth, updated_at: new Date().toISOString() }, { onConflict: 'endpoint' })
      if (error) throw error
      if (!cancelled) setPushEnabled(true)
    })().catch(error => console.warn('Could not register tradR push notifications:', error))
    return () => { cancelled = true }
  }, [authReady, user?.id])
  useEffect(() => {
    setDeliveryAgentApproved(false)
    if (!authReady || !user || !db) return
    let cancelled = false
    void db.from('delivery_agents').select('status').eq('user_id', user.id).maybeSingle()
      .then(({ data, error }) => { if (!cancelled) setDeliveryAgentApproved(!error && data?.status === 'approved') })
    return () => { cancelled = true }
  }, [authReady, user?.id])

  useEffect(() => {
    setPayoutReminderOpen(false)
    setPayoutReminderChecked(false)
    setPayoutReminderCheckFailed(false)
    if (!db || !authReady || !user || isErrandRoute || isAdminRoute || emailConfirmationLanding || user.role === 'admin') {
      setPayoutReminderChecked(true)
      return
    }
    let cancelled = false
    void (async () => {
      let vendorConfirmed = false
      try {
        // A vendor record is the source of truth for seller status. Older seller
        // accounts may not have account_type metadata set to "seller".
        let vendor: { id: string } | null = null
        let vendorError: Error | null = null
        for (let attempt = 0; attempt < 2; attempt += 1) {
          const result = await db.from('vendors').select('id').eq('profile_id', user.id).maybeSingle()
          vendor = result.data
          vendorError = result.error
          if (!vendorError) break
          if (attempt === 0) await new Promise(resolve => window.setTimeout(resolve, 900))
        }
        if (vendorError) throw vendorError
        if (!vendor) return
        vendorConfirmed = true

        let payoutData: { account?: { status?: string; needs_manual_reverification?: boolean; can_complete_onboarding?: boolean } | null; error?: string } | null = null
        let payoutError: Error | null = null
        for (let attempt = 0; attempt < 2; attempt += 1) {
          const result = await db.functions.invoke('seller-payout-setup', { body: { action: 'get' } })
          payoutData = result.data
          payoutError = result.error ?? (result.data?.error ? new Error(result.data.error) : null)
          if (!payoutError) break
          if (attempt === 0) await new Promise(resolve => window.setTimeout(resolve, 1200))
        }
        if (payoutError) throw payoutError
        const account = payoutData?.account
        const needsSetup = !account || account.status !== 'verified' || account.needs_manual_reverification === true || account.can_complete_onboarding === false
        if (!cancelled) {
          setPayoutVerified(!needsSetup)
          setPayoutReminderCheckFailed(false)
          setPayoutReminderOpen(needsSetup)
        }
      } catch (error) {
        console.warn('Could not check seller payout setup:', error)
        // Do not silently skip onboarding when the seller is known but the
        // payout-status endpoint is temporarily unavailable.
        if (!cancelled && vendorConfirmed) {
          setPayoutReminderCheckFailed(true)
          setPayoutReminderOpen(true)
        }
      } finally {
        if (!cancelled) setPayoutReminderChecked(true)
      }
    })()
    return () => { cancelled = true }
  }, [authReady, user?.id, user?.role, isErrandRoute, isAdminRoute, emailConfirmationLanding])

  useEffect(() => {
    if (!dashboardOpen || !focusPayoutOnDashboard) return
    const timer = window.setTimeout(() => {
      document.getElementById('seller-payout-details')?.scrollIntoView({ behavior: 'smooth', block: 'start' })
      setFocusPayoutOnDashboard(false)
    }, 180)
    return () => window.clearTimeout(timer)
  }, [dashboardOpen, focusPayoutOnDashboard])

  useEffect(() => { setPushPromptDismissed(false) }, [user?.id, isAdminRoute, isErrandRoute])
  useEffect(() => {
    if (!authReady || !user || !payoutReminderChecked || payoutReminderOpen) { setPushPromptOpen(false); return }
    const supported = 'Notification' in window && 'serviceWorker' in navigator && 'PushManager' in window && !!vapidPublicKey
    const needsPush = isAdminRoute ? user.role === 'admin' : isErrandRoute ? deliveryAgentApproved : user.accountType === 'seller'
    setPushPromptOpen(supported && needsPush && Notification.permission !== 'granted' && !pushPromptDismissed)
  }, [authReady, user?.id, user?.role, user?.accountType, deliveryAgentApproved, isAdminRoute, isErrandRoute, pushPromptDismissed, payoutReminderChecked, payoutReminderOpen])
  useEffect(() => {
    if (!authReady || !isErrandAppRoute()) return
    setDeliveryAgentOpen(true)
    // The email callback has its own full-page state. Do not cover it with the
    // automatic Errand sign-in modal before the confirmation result is shown.
    if (!user && !emailConfirmationLanding) { setAuthMode('signin'); setAuthOpen(true) }
  }, [authReady, user?.id, emailConfirmationLanding])

  useEffect(() => {
    if (!authReady || !isAdminAppRoute()) return
    if (emailConfirmationLanding) { setAdminOpen(false); return }
    if (!user) {
      setAuthMode('signin')
      setAuthOpen(true)
      setAdminOpen(false)
      return
    }
    if (user.role !== 'admin') {
      window.location.href = 'https://tradrr.store/'
      setAdminOpen(false)
      setToast('This account does not have admin access.')
      return
    }
    setAdminOpen(true)
  }, [authReady, user?.id, user?.role, emailConfirmationLanding])

  useEffect(() => {
    const handleAdminHistory = () => {
      const isAdminPath = isAdminAppRoute()
      const isErrandPath = isErrandAppRoute()
      if (isAdminPath && authReady && user?.role === 'admin') setAdminOpen(true)
      else setAdminOpen(false)
      setDeliveryAgentOpen(isErrandPath)
      if (isErrandPath && authReady && !user) { setAuthMode('signin'); setAuthOpen(true) }
    }
    window.addEventListener('popstate', handleAdminHistory)
    return () => window.removeEventListener('popstate', handleAdminHistory)
  }, [authReady, user?.id, user?.role])

  useEffect(() => {
    if (!authReady || !user) return
    const params = new URLSearchParams(window.location.search)
    if (params.get('delivery') === '1') {
      params.delete('delivery')
      const queryString = params.toString()
      window.history.replaceState({}, '', window.location.pathname + (queryString ? '?' + queryString : '') + window.location.hash)
      setDeliveryAgentOpen(true)
      return
    }
    const openActivity = params.get('activity') === '1'
    const openShop = params.get('shop') === '1'
    if (!openActivity && !openShop) return
    params.delete('activity')
    params.delete('shop')
    const queryString = params.toString()
    window.history.replaceState({}, '', window.location.pathname + (queryString ? '?' + queryString : '') + window.location.hash)
    void openDashboard().then(() => { if (openActivity) setActivityOpen(true) })
  }, [authReady, user?.id])
  useEffect(() => {
    if (!db || !authReady || !user || user.accountType !== 'seller' || isErrandRoute) return
    let cancelled = false
    void db.from('vendors').select('id').eq('profile_id', user.id).maybeSingle().then(({ data, error }) => {
      if (cancelled || error || data) return
      setVendorOnboardingOpen(true)
    })
    return () => { cancelled = true }
  }, [authReady, user?.id, user?.accountType])
  useEffect(() => { if (!toast) return; const timer = window.setTimeout(() => setToast(''), 3200); return () => window.clearTimeout(timer) }, [toast])
  useEffect(() => { try { window.localStorage.setItem('tradr.theme.v1', darkMode ? 'dark' : 'light') } catch { /* Theme still applies for this session. */ } }, [darkMode])
  useEffect(() => { try { window.localStorage.setItem('tradr.notification-sound.v1', notificationSoundEnabled ? 'on' : 'off') } catch { /* Sound preference remains active for this session. */ } }, [notificationSoundEnabled])
  useEffect(() => { try { window.localStorage.setItem('tradr.saved-listings.v1', JSON.stringify(favorites)) } catch { /* Saved finds remain usable for this session if storage is unavailable. */ } }, [favorites])
  useEffect(() => {
    const urls = listingFiles.map(file => URL.createObjectURL(file))
    setListingPreviewUrls(urls)
    return () => urls.forEach(url => URL.revokeObjectURL(url))
  }, [listingFiles])
  useEffect(() => { setSelectedImageIndex(0) }, [selected?.id])
  useEffect(() => { const onPopState = () => setShopPageId(window.location.pathname.match(/^\/shop\/([a-zA-Z0-9-]+)\/?$/)?.[1] ?? null); window.addEventListener('popstate', onPopState); return () => window.removeEventListener('popstate', onPopState) }, [])
  useEffect(() => {
    if (!logoFile) { setLogoPreviewUrl(''); return }
    const preview = URL.createObjectURL(logoFile)
    setLogoPreviewUrl(preview)
    return () => URL.revokeObjectURL(preview)
  }, [logoFile])
  useEffect(() => {
    const urls = reportFiles.map(file => URL.createObjectURL(file))
    setReportPreviewUrls(urls)
    return () => urls.forEach(url => URL.revokeObjectURL(url))
  }, [reportFiles])
  useEffect(() => {
    const params = new URLSearchParams(window.location.search)
    const paymentKind = params.get('payment')
    if (paymentKind !== 'return' && paymentKind !== 'shop-return') return
    const subscriptionType = paymentKind === 'shop-return' ? 'shop_monthly' : 'listing'
    const txRef = params.get('tx_ref') ?? ''
    const providerStatus = (params.get('status') ?? '').toLowerCase()
    const cancelled = providerStatus === 'cancelled' || providerStatus === 'failed'
    setPaymentReturn({
      txRef,
      state: txRef ? 'checking' : 'error',
      subscriptionType,
      checkoutCancelled: cancelled,
      message: !txRef ? 'We could not find a payment reference in the checkout return.' : cancelled ? 'Checkout returned as cancelled. We are still checking the server record in case a payment was completed.' : undefined,
    })
    window.history.replaceState({}, '', window.location.pathname + window.location.hash)
  }, [])
  useEffect(() => {
    if (!paymentReturn || !authReady || !paymentReturn.txRef) return
    let cancelled = false
    const txRef = paymentReturn.txRef
    const wait = (ms: number) => new Promise(resolve => window.setTimeout(resolve, ms))
    async function checkPayment() {
      if (!user) {
        setPaymentReturn(current => current ? { ...current, state: 'error', message: 'Sign in with the same account you used to start checkout, then check this payment again.' } : current)
        return
      }
      if (!db) {
        setPaymentReturn(current => current ? { ...current, state: 'error', message: 'Payment status is unavailable because the marketplace is not connected.' } : current)
        return
      }
      setPaymentReturn(current => current ? { ...current, state: 'checking', message: undefined } : current)
      for (let attempt = 0; attempt < 6; attempt++) {
        const { data, error } = await db.functions.invoke('payment-status', { body: { tx_ref: txRef } })
        if (cancelled) return
        if (error || data?.error) {
          setPaymentReturn(current => current ? { ...current, state: 'error', message: data?.error || 'We could not check payment status. Please try again.' } : current)
          return
        }
        if (data?.status === 'succeeded') {
          setPaymentReturn(current => current ? { ...current, state: 'succeeded', listingTitle: data.listing_title, subscriptionType: data.subscription_type ?? current.subscriptionType, expiresAt: data.expires_at, message: undefined } : current)
          return
        }
        if (data?.status === 'failed') {
          setPaymentReturn(current => current ? { ...current, state: 'failed', listingTitle: data.listing_title, subscriptionType: data.subscription_type ?? current.subscriptionType, message: 'The payment was not completed successfully. You can return to My shop and try again.' } : current)
          return
        }
        setPaymentReturn(current => current ? { ...current, state: 'pending', listingTitle: data?.listing_title, subscriptionType: data?.subscription_type ?? current.subscriptionType, message: 'We have not received final confirmation yet. We are checking again automatically.' } : current)
        if (attempt < 5) await wait(1800)
      }
      if (!cancelled) setPaymentReturn(current => current ? { ...current, state: current.checkoutCancelled ? 'cancelled' : 'pending', message: current.checkoutCancelled ? 'We have not verified a payment for this checkout. If you completed payment despite the cancellation message, check again before trying to pay again.' : 'Your payment is still being confirmed by the payment provider. You do not need to pay again yet. Check again shortly or open My shop to review the status.' } : current)
    }
    void checkPayment()
    return () => { cancelled = true }
  }, [paymentReturn?.txRef, authReady, user?.id, paymentRetry])

  const listings = useMemo(() => {
    const term = search.toLowerCase().trim()
    const lowerPrice = minPrice.trim() ? Number(minPrice) : null
    const upperPrice = maxPrice.trim() ? Number(maxPrice) : null
    const filtered = [...(query.data ?? [])].filter((l) => (!savedOnly || favorites.includes(l.id)) && (category === 'All finds' || l.category === category) && (lowerPrice === null || l.price_ngn >= lowerPrice) && (upperPrice === null || l.price_ngn <= upperPrice) && (!term || [l.title, l.description, l.category, l.vendor?.shop_name ?? '', l.vendor?.bio ?? ''].some((v) => v.toLowerCase().includes(term))))
    if (sort === 'price-low') return filtered.sort((a, b) => a.price_ngn - b.price_ngn)
    if (sort === 'price-high') return filtered.sort((a, b) => b.price_ngn - a.price_ngn)

    // Randomise each fresh app session while interleaving sellers so one shop
    // cannot dominate the first screen. The seed stays stable while the user browses.
    const buckets = new Map<string, Listing[]>()
    for (const listing of filtered) {
      const sellerKey = listing.vendor?.id ?? listing.vendor?.shop_name ?? listing.id
      const bucket = buckets.get(sellerKey) ?? []
      bucket.push(listing)
      buckets.set(sellerKey, bucket)
    }
    const hash = (value: string) => { let h = 2166136261; for (let i = 0; i < value.length; i++) h = Math.imul(h ^ value.charCodeAt(i), 16777619); return h >>> 0 }
    const seed = Math.floor(feedSeed.current * 0xffffffff)
    const sellerOrder = [...buckets.keys()].sort((a, b) => hash(a + seed) - hash(b + seed))
    for (const bucket of buckets.values()) bucket.sort((a, b) => hash(a.id + seed) - hash(b.id + seed))
    const mixed: Listing[] = []
    let round = 0
    while (sellerOrder.some(key => (buckets.get(key)?.length ?? 0) > round)) {
      for (const key of sellerOrder) {
        const bucket = buckets.get(key)
        if (bucket?.[round]) mixed.push(bucket[round])
      }
      round++
    }
    return mixed
  }, [query.data, search, category, sort, savedOnly, favorites, minPrice, maxPrice])

  async function recordListingEvent(listingId: string, eventType: 'view') {
    if (!db || listingId.startsWith('demo-')) return
    try {
      let visitorId = window.localStorage.getItem('tradr.analytics-visitor.v1')
      if (!visitorId) { visitorId = crypto.randomUUID(); window.localStorage.setItem('tradr.analytics-visitor.v1', visitorId) }
      await db.rpc('record_listing_event', { p_listing_id: listingId, p_event_type: eventType, p_visitor_key: visitorId })
    } catch { /* Analytics must never interrupt marketplace browsing. */ }
  }

  async function resendSignupConfirmation(targetEmail = email) {
    const normalizedEmail = targetEmail.trim().toLowerCase()
    if (!db) { setAuthNotice('Account services are unavailable. Please try again shortly.'); return }
    if (!normalizedEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normalizedEmail)) {
      setAuthNotice('Enter the email address you used to create your account.')
      return
    }
    if (resendCooldown > 0 || resendBusy) return
    setResendBusy(true)
    setAuthNotice('')
    try {
      const { error } = await db.auth.resend({ type: 'signup', email: normalizedEmail, options: { emailRedirectTo: authCallbackUrl('/auth/confirmed') } })
      if (error) throw error
      setEmail(normalizedEmail)
      setResendCooldown(60)
      setAuthNotice(`A fresh confirmation link has been sent to ${normalizedEmail}. Check your inbox and spam folder.`)
      setShowResendConfirmation(false)
    } catch (err) {
      const message = err instanceof Error ? err.message : 'We could not send another confirmation email. Please try again later.'
      setAuthNotice(message)
    } finally {
      setResendBusy(false)
    }
  }

  async function authSubmit(e: FormEvent) {
    e.preventDefault()
    if (!db) { setToast('Supabase is not configured yet.'); return }
    if (authMode === 'signup') {
      const digits = whatsappPhone.replace(/\D/g, '')
      if (digits.length < 10 || digits.length > 13) { setAuthNotice('Enter a valid WhatsApp number, including your country code if needed.'); return }
    }
    setBusy(true)
    try {
      if (authMode === 'signup') {
        const { data, error } = await db.auth.signUp({ email, password, options: { data: { display_name: name.trim(), account_type: accountType, whatsapp_phone: whatsappPhone.trim(), whatsapp_opt_in: whatsappOptIn, whatsapp_opt_in_at: new Date().toISOString() }, emailRedirectTo: authCallbackUrl('/auth/confirmed') } })
        if (error) throw error
        if (data.session) {
          setAuthOpen(false)
          if (accountType === 'seller' && !isErrandAppRoute()) setVendorOnboardingOpen(true)
          else setConfirmation({ kind: 'success', eyebrow: isErrandAppRoute() ? 'ERRAND ACCOUNT READY' : 'ACCOUNT READY', title: isErrandAppRoute() ? 'You’re ready for Errand.' : 'You’re in.', message: isErrandAppRoute() ? 'Your account has been created. Continue to the Errand portal to complete your delivery-agent application.' : 'Your tradR account has been created. You can explore the marketplace and find what you need.', primaryLabel: isErrandAppRoute() ? 'Continue to Errand' : 'Explore tradR', action: 'dismiss' })
        } else {
          setAuthOpen(false)
          setPassword('')
          setConfirmation({ kind: 'info', eyebrow: 'CHECK YOUR INBOX', title: 'Confirm your email first.', message: isErrandAppRoute() ? `We sent a confirmation link to ${email}. Open that email and tap the link. After confirmation, you’ll return to Errand and can sign in to continue your agent application. Check Spam or Promotions if it is missing.` : `We sent a confirmation link to ${email}. Open that email and tap the link to verify your account. Check Spam or Promotions if it is missing.`, detail: email, primaryLabel: isAdminAppRoute() ? 'Return to Admin' : isErrandAppRoute() ? 'Return to Errand' : 'Return to tradR', secondaryLabel: 'Close', action: 'dismiss', canResendConfirmation: true })
        }
      } else if (authMode === 'reset') {
        const { error } = await db.auth.resetPasswordForEmail(email, { redirectTo: authCallbackUrl('/auth/reset-password') })
        if (error) throw error
        setAuthOpen(false)
        setConfirmation({ kind: 'info', eyebrow: 'CHECK YOUR INBOX', title: 'Password reset link sent.', message: `If an account exists for that email, a password reset link is on its way. Check your inbox and spam folder. It will return you to ${isAdminAppRoute() ? 'Admin' : isErrandAppRoute() ? 'Errand' : 'tradR'}.`, primaryLabel: isAdminAppRoute() ? 'Back to Admin' : isErrandAppRoute() ? 'Back to Errand' : 'Back to tradR', action: 'dismiss' })
      } else if (authMode === 'recovery') {
        const { error } = await db.auth.updateUser({ password })
        if (error) throw error
        setAuthOpen(false)
        setPassword('')
        setConfirmation({ kind: 'success', eyebrow: 'PASSWORD UPDATED', title: 'You’re back in control.', message: `Your password has been updated. You can now sign in to ${isAdminAppRoute() ? 'Admin' : isErrandAppRoute() ? 'Errand' : 'tradR'} with your new password.`, primaryLabel: isAdminAppRoute() ? 'Continue to Admin' : isErrandAppRoute() ? 'Continue to Errand' : 'Continue to tradR', action: 'dismiss' })
      } else {
        const { error } = await db.auth.signInWithPassword({ email, password })
        if (error) throw error
        setAuthOpen(false)
        setConfirmation({ kind: 'success', eyebrow: 'SIGNED IN', title: 'Welcome back.', message: isErrandAppRoute() ? 'You’re signed in. Your Errand portal is ready, so you can continue your application or check your agent status.' : 'You’re signed in and ready to continue where you left off.', primaryLabel: isErrandAppRoute() ? 'Continue to Errand' : 'Continue to tradR', action: 'dismiss' })
      }
    } catch (err) {
      const errorCode = typeof err === 'object' && err !== null && 'code' in err ? String(err.code) : ''
      if (authMode === 'signin' && errorCode === 'email_not_confirmed') {
        setShowResendConfirmation(true)
        setAuthNotice('This email address has not been confirmed yet. Resend the confirmation link to finish setting up your account.')
      } else {
        setAuthNotice(err instanceof Error ? err.message : 'Could not complete authentication. Please try again.')
      }
    } finally { setBusy(false) }
  }

  async function saveWhatsappPreferences() {
    if (!db || !user) return
    setAccountWhatsappBusy(true)
    try {
      const { data, error: userError } = await db.auth.getUser()
      if (userError || !data.user) throw userError ?? new Error('Please sign in again.')
      const existing = data.user.user_metadata ?? {}
      const phone = accountWhatsappPhone.trim() || String(existing.whatsapp_phone ?? '')
      if (phone.replace(/\D/g, '').length < 10 || phone.replace(/\D/g, '').length > 13) throw new Error('Enter a valid WhatsApp number, including your country code if needed.')
      const { error } = await db.auth.updateUser({ data: { whatsapp_phone: phone, whatsapp_opt_in: true, whatsapp_opt_in_at: existing.whatsapp_opt_in_at ?? new Date().toISOString() } })
      if (error) throw error
      setAccountWhatsappPhone(phone)
      setToast('WhatsApp number saved. Your tradR. service updates are enabled, and your introduction is queued if it has not already been sent.')
    } catch (error) {
      setToast(error instanceof Error ? error.message : 'Could not save WhatsApp preferences.')
    } finally { setAccountWhatsappBusy(false) }
  }

  async function uploadPublicImage(file: File, folder: string) {
    if (!db || !user) throw new Error('Sign in before uploading images.')
    const path = `${user.id}/${folder}/${crypto.randomUUID()}.${imageExtension(file)}`
    const { error } = await db.storage.from('listing-images').upload(path, file, { cacheControl: '3600', upsert: false, contentType: file.type })
    if (error) throw error
    return { path, url: db.storage.from('listing-images').getPublicUrl(path).data.publicUrl }
  }

  function validateImageFiles(files: File[], maxCount: number, label: string) {
    if (files.length > maxCount) { setToast(`Choose up to ${maxCount} ${label}.`); return false }
    const invalid = files.find(file => !allowedImageTypes.includes(file.type) || file.size > maxImageBytes)
    if (invalid) { setToast('Use JPG, PNG, WEBP or AVIF images up to 5 MB each.'); return false }
    return true
  }

  function beginReport(listing: Listing) {
    setSelected(null)
    if (!user) {
      setAuthMode('signin')
      setAuthOpen(true)
      setToast('Sign in to report a seller and attach evidence.')
      return
    }
    if (!listing.vendor?.id || listing.id.startsWith('demo-')) {
      setToast('Reports are available for live seller listings only.')
      return
    }
    setReportTarget({ vendorId: listing.vendor.id, vendorName: listing.vendor.shop_name, listingId: listing.id, listingTitle: listing.title })
    setReportReason('misleading_listing')
    setReportDetails('')
    setReportFiles([])
  }

  async function submitSellerReport(e: FormEvent) {
    e.preventDefault()
    if (!db || !user || !reportTarget) { setToast('Sign in to submit a report.'); return }
    if (reportDetails.trim().length < 20) { setToast('Please explain what happened in at least 20 characters.'); return }
    if (!validateImageFiles(reportFiles, 5, 'evidence images')) return
    setReportBusy(true)
    const uploadedPaths: string[] = []
    try {
      const evidencePaths: string[] = []
      for (const file of reportFiles) {
        const path = `${user.id}/${crypto.randomUUID()}.${imageExtension(file)}`
        const { error } = await db.storage.from('report-evidence').upload(path, file, { cacheControl: '3600', upsert: false, contentType: file.type })
        if (error) throw error
        uploadedPaths.push(path)
        evidencePaths.push(path)
      }
      const { data, error } = await db.from('seller_reports').insert({
        reporter_id: user.id,
        vendor_id: reportTarget.vendorId,
        listing_id: reportTarget.listingId ?? null,
        reason: reportReason,
        details: reportDetails.trim(),
        evidence_paths: evidencePaths,
      }).select('id').single()
      if (error) throw error
      setReportTarget(null)
      setReportFiles([])
      setReportDetails('')
      setConfirmation({ kind: 'success', eyebrow: 'REPORT RECEIVED', title: 'Thanks for speaking up.', message: 'Your report has been recorded for review. Keep any original chats, receipts and delivery details in case more information is needed.', detail: `Report reference ${data.id.slice(0, 8).toUpperCase()}`, primaryLabel: 'Back to marketplace', action: 'dismiss' })
    } catch (err) {
      if (uploadedPaths.length) await db.storage.from('report-evidence').remove(uploadedPaths)
      setToast(err instanceof Error ? err.message : 'Could not submit your report. Please try again.')
    } finally { setReportBusy(false) }
  }

  async function saveVendorShopName() {
    if (!db || !user || !vendorProfile) return
    const nextName = shopNameEdit.trim()
    if (nextName.length < 2 || nextName.length > 100) { setToast('Shop name must be between 2 and 100 characters.'); return }
    setShopNameBusy(true)
    try {
      const { error } = await db.from('vendors').update({ shop_name: nextName }).eq('id', vendorProfile.id)
      if (error) throw error
      setVendorProfile({ ...vendorProfile, shop_name: nextName })
      setToast('Shop name updated.')
      await query.refetch()
    } catch (err) { setToast(err instanceof Error ? err.message : 'Could not update shop name.') }
    finally { setShopNameBusy(false) }
  }

  async function saveVendorBio() {
    if (!db || !user || !vendorProfile) return
    const nextBio = shopBioEdit.trim()
    if (nextBio.length > 600) { setToast('Shop description must be 600 characters or fewer.'); return }
    setShopBioBusy(true)
    try {
      const { error } = await db.from('vendors').update({ bio: nextBio }).eq('id', vendorProfile.id)
      if (error) throw error
      setVendorProfile({ ...vendorProfile, bio: nextBio })
      void queryClient.invalidateQueries({ queryKey: ['public-shop-page', vendorProfile.id] })
      setShopBioEditing(false)
      setToast('Shop description updated.')
    } catch (err) { setToast(err instanceof Error ? err.message : 'Could not update shop description.') }
    finally { setShopBioBusy(false) }
  }

  async function saveVendorLogo() {
    if (!db || !user || !vendorProfile || !logoFile) return
    if (!validateImageFiles([logoFile], 1, 'shop logo')) return
    setLogoBusy(true)
    let uploadedPath = ''
    try {
      const uploaded = await uploadPublicImage(logoFile, 'shop-logo')
      uploadedPath = uploaded.path
      const { error } = await db.from('vendors').update({ logo_url: uploaded.url }).eq('id', vendorProfile.id)
      if (error) throw error
      setVendorProfile({ ...vendorProfile, logo_url: uploaded.url })
      setLogoFile(null)
      setToast('Shop picture or logo updated.')
      await query.refetch()
    } catch (err) {
      if (uploadedPath) await db.storage.from('listing-images').remove([uploadedPath])
      setToast(err instanceof Error ? err.message : 'Could not update shop logo.')
    } finally { setLogoBusy(false) }
  }

  async function createListing(e: FormEvent) {
    e.preventDefault()
    const { z } = await import('zod')
    const schema = z.object({ title: z.string().trim().min(3).max(120), description: z.string().trim().min(10).max(3000), category: z.string().min(1), price_ngn: z.coerce.number().int().min(0).max(100000000000) })
    const parsed = schema.safeParse({ ...form, price_ngn: form.price_ngn })
    if (!parsed.success) { setToast(parsed.error.issues[0]?.message ?? 'Check your listing details.'); return }
    const stockText = form.stock_quantity.trim()
    if (stockText && (!/^\d+$/.test(stockText) || Number(stockText) > 1000000)) { setToast('Available quantity must be a whole number between 0 and 1,000,000.'); return }
    if (!editingListingId && !stockText) { setToast('Enter how many units are available.'); return }
    const stockQuantity = stockText ? Number(stockText) : null
    if (!db || !user) { setListingOpen(false); setAuthOpen(true); setToast('Sign in first to create a listing.'); return }
    if (!validateImageFiles(listingFiles, 4, 'listing images')) return
    if (editingListingId && existingListingImages.length + listingFiles.length > 8) { setToast('A listing can have up to 8 photos total. Remove a current photo before adding more.'); return }
    setBusy(true)
    const uploadedPaths: string[] = []
    try {
      const { data: vendor, error: vendorError } = await db.from('vendors').select('id,verification_status').eq('profile_id', user.id).maybeSingle()
      if (vendorError) throw vendorError
      if (!vendor) { setListingOpen(false); setVendorOnboardingOpen(true); return }
      if (vendor.verification_status !== 'approved') { setToast('Your shop is not currently able to publish listings. Contact tradR support if you think this is a mistake.'); return }
      if (!shopAccessActive) { setToast('Seller access is currently free on tradR.'); return }
      const imageUrls: string[] = []
      for (const file of listingFiles) {
        const uploaded = await uploadPublicImage(file, 'listings')
        uploadedPaths.push(uploaded.path)
        imageUrls.push(uploaded.url)
      }
      if (editingListingId) {
        const { error } = await db.from('listings').update({ ...parsed.data, stock_quantity: stockQuantity, image_urls: [...existingListingImages, ...imageUrls] }).eq('id', editingListingId).eq('vendor_id', vendor.id)
        if (error) throw error
        setListingOpen(false)
        setEditingListingId(null)
        setExistingListingImages([])
        setForm({ title: '', description: '', category: '', price_ngn: '', stock_quantity: '1' })
        setListingFiles([])
        setToast('Listing updated. Your changes are now reflected on the marketplace.')
      } else {
        const { error } = await db.from('listings').insert({ ...parsed.data, stock_quantity: stockQuantity, vendor_id: vendor.id, status: 'published', moderation_status: 'approved', image_urls: imageUrls })
        if (error) throw error
        setListingOpen(false)
        setForm({ title: '', description: '', category: '', price_ngn: '', stock_quantity: '1' })
        setListingFiles([])
        setConfirmation({ kind: 'success', eyebrow: 'LISTING PUBLISHED', title: 'You’re live.', message: 'Your listing is now visible to the LCU community.', primaryLabel: 'Open My shop', action: 'shop', shopSubmitted: true })
      }
      await query.refetch()
    } catch (err) {
      if (uploadedPaths.length) await db.storage.from('listing-images').remove(uploadedPaths)
      setToast(err instanceof Error ? err.message : 'Could not save listing.')
    } finally { setBusy(false) }
  }

  async function openDashboard() {
    if (!db || !user) { setAuthOpen(true); return }
    setBusy(true)
    try {
      const { data: txData, error: txError } = await db.from('transactions').select('id,listing_id,buyer_id,seller_id,status,buyer_confirmed,seller_confirmed,created_at,listing:listings(title),seller:vendors(shop_name)').order('created_at', { ascending: false }).limit(30)
      if (txError) throw txError
      setTransactions((txData ?? []) as unknown as typeof transactions)
      const { data: reviewData, error: reviewError } = await db.from('seller_reviews').select('transaction_id').eq('reviewer_id', user.id)
      if (reviewError) throw reviewError
      setReviewedTransactionIds((reviewData ?? []).map((r: { transaction_id: string }) => r.transaction_id))
      const { data: notificationData, error: notificationError } = await db.from('notifications').select('id,kind,title,message,entity_type,entity_id,read_at,created_at').eq('user_id', user.id).order('created_at', { ascending: false }).limit(20)
      if (notificationError) throw notificationError
      setNotifications((notificationData ?? []) as AppNotification[])
      const { data: pushRows, error: pushError } = await db.from('push_subscriptions').select('id').eq('user_id', user.id).limit(1)
      if (pushError && !/push_subscriptions/i.test(pushError.message)) throw pushError
      setPushEnabled(!!pushRows?.length)
      const { data: vendor, error: vendorError } = await db.from('vendors').select('id,verification_status,shop_name,bio,logo_url').eq('profile_id', user.id).maybeSingle()
      if (vendorError) throw vendorError
      if (vendor) {
        setVendorStatus(vendor.verification_status)
        setVendorProfile(vendor as VendorProfile)
        setShopBioEdit(vendor.bio ?? '')
        const { data, error } = await db.from('listings').select('id,title,description,category,price_ngn,stock_quantity,image_urls,status,moderation_status,visible_until').eq('vendor_id', vendor.id).neq('status', 'archived').order('created_at', { ascending: false })
        if (error) throw error
        setMyListings(data ?? [])
      } else {
        setVendorStatus(null)
        setVendorProfile(null)
        setMyListings([])
        setActivityOpen(true)
        return
      }
      setDashboardOpen(true)
    } catch (err) { setToast(err instanceof Error ? err.message : 'Could not load your account.') } finally { setBusy(false) }
  }

  function toggleNotificationSound() {
    const next = !notificationSoundEnabled
    setNotificationSoundEnabled(next)
    if (next) {
      const audio = notificationAudio.current ?? new Audio('/sounds/tradr-notification.mp3')
      notificationAudio.current = audio
      audio.currentTime = 0
      void audio.play().catch(() => setToast('Tap Preview sound once to allow the tradR. whisper on this device.'))
    }
  }

  function previewNotificationSound() {
    const audio = notificationAudio.current ?? new Audio('/sounds/tradr-notification.mp3')
    notificationAudio.current = audio
    audio.currentTime = 0
    void audio.play().catch(() => setToast('Your browser blocked playback. Tap Preview sound again.'))
  }

  async function enablePushNotifications() {
    if (!db || !user || pushBusy) return
    if (!('serviceWorker' in navigator) || !('PushManager' in window) || !('Notification' in window)) { setToast('This browser does not support push notifications. Try installing tradR on a supported browser.'); return }
    if (!vapidPublicKey) { setToast('Push notifications are not configured yet. Please try again later.'); return }
    setPushBusy(true)
    try {
      const permission = Notification.permission === 'default' ? await Notification.requestPermission() : Notification.permission
      if (permission !== 'granted') {
        setPushPromptOpen(isAdminRoute ? user.role === 'admin' : isErrandRoute ? deliveryAgentApproved : user.accountType === 'seller')
        setToast(permission === 'denied'
          ? 'Your browser blocked notifications. tradR cannot override that choice. You can still use the marketplace, but push alerts will not arrive unless you re-allow them in the browser.'
          : 'The browser prompt was dismissed. Tap Continue to try again.')
        return
      }
      // Permission is already granted at this point. Dismiss onboarding immediately;
      // subscription persistence can take longer or fail independently.
      setPushPromptOpen(false)
      const registration = await navigator.serviceWorker.ready
      const subscription = await registration.pushManager.getSubscription() ?? await registration.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: decodeBase64Url(vapidPublicKey) })
      const json = subscription.toJSON()
      const keys = json.keys
      if (!json.endpoint || !keys?.p256dh || !keys?.auth) throw new Error('Your browser did not provide a valid push subscription.')
      const { error } = await db.from('push_subscriptions').upsert({ user_id: user.id, endpoint: json.endpoint, p256dh: keys.p256dh, auth: keys.auth, updated_at: new Date().toISOString() }, { onConflict: 'endpoint' })
      if (error) throw error
      setPushEnabled(true)
      setPushPromptOpen(false)
      setToast(pushPromptAudience === 'admin' ? 'Admin notifications are enabled on this device.' : pushPromptAudience === 'agent' ? 'Errand notifications are enabled on this device.' : 'Shop notifications are enabled on this device.')
    } catch (err) {
      const detail = err instanceof Error ? err.message : 'Could not finish registering this device.'
      setToast(Notification.permission === 'granted' ? `Browser permission is enabled, but tradR could not finish setting up alerts: ${detail}` : detail)
    }
    finally { setPushBusy(false) }
  }

  async function markNotificationRead(id: string) {
    if (!db || !user || notificationBusyId) return
    const readAt = new Date().toISOString()
    setNotificationBusyId(id)
    try {
      const { error } = await db.from('notifications').update({ read_at: readAt }).eq('id', id).eq('user_id', user.id).is('read_at', null)
      if (error) throw error
      setNotifications(current => current.map(item => item.id === id ? { ...item, read_at: item.read_at ?? readAt } : item))
    } catch (err) {
      setToast(err instanceof Error ? err.message : 'Could not update this notification.')
    } finally { setNotificationBusyId('') }
  }

  async function markAllNotificationsRead() {
    if (!db || !user || notificationBusyId || !notifications.some(item => !item.read_at)) return
    const readAt = new Date().toISOString()
    setNotificationBusyId('all')
    try {
      const { error } = await db.from('notifications').update({ read_at: readAt }).eq('user_id', user.id).is('read_at', null)
      if (error) throw error
      setNotifications(current => current.map(item => ({ ...item, read_at: item.read_at ?? readAt })))
    } catch (err) {
      setToast(err instanceof Error ? err.message : 'Could not update notifications.')
    } finally { setNotificationBusyId('') }
  }

  async function confirmTransaction(tx: typeof transactions[number]) {
    if (!db || !user) return
    setBusy(true)
    try {
      const patch = tx.buyer_id === user.id ? { buyer_confirmed: true } : { seller_confirmed: true }
      const { error } = await db.from('transactions').update(patch).eq('id', tx.id)
      if (error) throw error
      setToast('Your confirmation has been saved.')
      await openDashboard()
    } catch (err) { setToast(err instanceof Error ? err.message : 'Could not confirm this transaction.') } finally { setBusy(false) }
  }

  async function submitSellerReview(e: FormEvent) {
    e.preventDefault()
    if (!db || !user || !reviewTarget) return
    setReviewBusy(true)
    try {
      const tx = transactions.find(item => item.id === reviewTarget)
      if (!tx) throw new Error('Transaction not found. Refresh your account and try again.')
      const { error } = await db.from('seller_reviews').insert({ transaction_id: tx.id, reviewer_id: user.id, vendor_id: tx.seller_id, rating: reviewRating, review_text: reviewText.trim() })
      if (error) throw error
      setReviewedTransactionIds(old => [...old, tx.id])
      setReviewTarget(null)
      setReviewText('')
      setReviewRating(5)
      setToast('Thanks. Your verified seller review is now published.')
      void Promise.all([
        queryClient.invalidateQueries({ queryKey: ['seller-ratings'] }),
        queryClient.invalidateQueries({ queryKey: ['public-shop-page'] }),
        queryClient.invalidateQueries({ queryKey: ['seller-review-details'] })
      ])
    } catch (err) { setToast(err instanceof Error ? err.message : 'Could not submit your review.') } finally { setReviewBusy(false) }
  }

  function openNewListing() {
    setEditingListingId(null)
    setExistingListingImages([])
    setListingFiles([])
    setForm({ title: '', description: '', category: '', price_ngn: '', stock_quantity: '1' })
    setListingOpen(true)
  }

  async function requireShopBeforeListing() {
    if (!db || !user) { setAccountType('seller'); setAuthMode('signup'); setAuthOpen(true); return }
    try {
      const { data: vendor, error } = await db.from('vendors').select('id').eq('profile_id', user.id).maybeSingle()
      if (error) throw error
      if (!vendor) { setVendorOnboardingOpen(true); setToast('Set up your seller account to start listing on tradR.'); return }
      if (user.accountType !== 'seller') {
        const { error: accountTypeError } = await db.auth.updateUser({ data: { account_type: 'seller' } })
        if (accountTypeError) throw accountTypeError
        setUser(current => current ? { ...current, accountType: 'seller' } : current)
      }
      openNewListing()
    } catch (err) { setToast(err instanceof Error ? err.message : 'Could not open your seller space. Please try again.') }
  }

  async function beginEditListing(item: { id: string; title: string; description: string; category: string; price_ngn: number; stock_quantity: number | null; image_urls: string[] }) {
    setEditingListingId(item.id)
    setExistingListingImages(item.image_urls ?? [])
    setListingFiles([])
    setForm({ title: item.title, description: item.description, category: item.category, price_ngn: String(item.price_ngn), stock_quantity: item.stock_quantity === null ? '' : String(item.stock_quantity) })
    setDashboardOpen(false)
    setListingOpen(true)
  }

  async function deleteListing(item: { id: string; title: string }) {
    if (!db || !user) return
    const confirmed = window.confirm(`Delete “${item.title}” from your shop? It will disappear from the marketplace. Payment history is retained.`)
    if (!confirmed) return
    setDeletingListingId(item.id)
    try {
      const { data: listingToArchive, error: lookupError } = await db.from('listings').select('image_urls').eq('id', item.id).single()
      if (lookupError) throw lookupError
      const { error } = await db.from('listings').update({ status: 'archived', image_urls: [] }).eq('id', item.id)
      if (error) throw error
      const storagePaths = ((listingToArchive?.image_urls ?? []) as string[]).flatMap(photo => {
        try { const path = new URL(photo).pathname.split('/listing-images/')[1]; return path ? [decodeURIComponent(path)] : [] } catch { return [] }
      }).filter(path => path.startsWith(`${user.id}/`))
      if (storagePaths.length) await db.storage.from('listing-images').remove(storagePaths)
      setMyListings(current => current.filter(listing => listing.id !== item.id))
      await query.refetch()
      setToast('Listing deleted from your shop.')
    } catch (err) {
      setToast(err instanceof Error ? err.message : 'Could not delete listing. Please try again.')
    } finally { setDeletingListingId(null) }
  }


  const img = (l: Listing) => l.image_urls?.[0] || 'https://images.unsplash.com/photo-1523275335684-37898b6baf30?auto=format&fit=crop&w=900&q=80'
  async function copyShareLink(value: string, successMessage: string) {
    try {
      if (!navigator.clipboard?.writeText) throw new Error('Clipboard access is unavailable in this browser.')
      await navigator.clipboard.writeText(value)
      setToast(successMessage)
    } catch { setToast('Could not copy the link on this browser. You can copy it from the address bar instead.') }
  }
  const closeModal = () => { setAuthOpen(false); setAuthNotice(''); setShowResendConfirmation(false); setSettingsOpen(false); setListingOpen(false); setVendorOnboardingOpen(false); setSelected(null); setEditingListingId(null); setExistingListingImages([]); setListingFiles([]) }
  async function signOut() {
    if (!db) { setUser(null); setSettingsOpen(false); setToast('Signed out.'); return }
    const { error } = await db.auth.signOut()
    if (error) { setToast('Could not sign out. Please try again.'); return }
    setUser(null); setSettingsOpen(false); setDashboardOpen(false); setActivityOpen(false); setBuyerOrdersOpen(false); setToast('You have been signed out.')
  }

  async function createVendor(e: FormEvent) {
    e.preventDefault()
    if (!db || !user) { setVendorOnboardingOpen(false); setAuthOpen(true); return }
    if (shopName.trim().length < 2) { setToast('Your shop name needs at least 2 characters.'); return }
    if (!payoutVerified) { setToast('Verify your bank account before completing seller onboarding.'); return }
    if (logoFile && !validateImageFiles([logoFile], 1, 'shop logo')) return
    setBusy(true)
    let uploadedLogoPath = ''
    try {
      const { data: profile } = await db.from('profiles').select('id').eq('id', user.id).maybeSingle()
      if (!profile) {
        const { error: profileError } = await db.from('profiles').insert({ id: user.id, display_name: name.trim() || email.split('@')[0] || 'LCU Student' })
        if (profileError) throw profileError
      }
      const uploadedLogo = logoFile ? await uploadPublicImage(logoFile, 'shop-logo') : null
      uploadedLogoPath = uploadedLogo?.path ?? ''
      const { error: accountTypeError } = await db.auth.updateUser({ data: { account_type: 'seller' } })
      if (accountTypeError) throw accountTypeError
      const { error } = await db.from('vendors').insert({ profile_id: user.id, shop_name: shopName.trim(), bio: shopBio.trim(), logo_url: uploadedLogo?.url ?? null })
      if (error) throw error
      setUser(current => current ? { ...current, accountType: 'seller' } : current)
      setVendorOnboardingOpen(false)
      setLogoFile(null)
      setConfirmation({ kind: 'info', eyebrow: 'SHOP CREATED', title: 'Your shop is ready.', message: 'Your shop is now live on tradR. You can start adding products immediately. Listings are visible to buyers as soon as you publish them. Our moderation team can remove listings that break marketplace rules.', primaryLabel: 'Open My shop', action: 'shop' })
    } catch (err) {
      if (uploadedLogoPath) await db.storage.from('listing-images').remove([uploadedLogoPath])
      setToast(err instanceof Error ? err.message : 'Could not create your shop profile.')
    } finally { setBusy(false) }
  }

  const transactionCards = transactions.length ? transactions.map(tx => {
    const isBuyer = tx.buyer_id === user?.id
    const isSeller = vendorProfile?.id === tx.seller_id
    return <article className="transaction-card" key={tx.id}>
      <div className="transaction-card-head"><div><b>{tx.listing?.title || 'Campus purchase'}</b><small>{isBuyer ? 'You are the buyer' : 'You are the seller'} · {new Date(tx.created_at).toLocaleDateString('en-NG')}</small></div><span className={'transaction-status ' + tx.status}>{tx.status === 'completed' ? 'COMPLETED' : tx.status.toUpperCase()}</span></div>
      <p>{tx.seller?.shop_name ? `Seller: ${tx.seller.shop_name}. ` : ''}{tx.buyer_confirmed ? 'Buyer confirmed. ' : 'Waiting for buyer confirmation. '}{tx.seller_confirmed ? 'Seller confirmed.' : 'Waiting for seller confirmation.'}</p>
      {tx.status === 'pending' && ((isBuyer && !tx.buyer_confirmed) || (isSeller && !tx.seller_confirmed)) && <button className="outline-button transaction-action" disabled={busy} onClick={() => void confirmTransaction(tx)}>{busy ? 'Saving…' : isBuyer ? 'Confirm I received it' : 'Confirm handover'}</button>}
      {isBuyer && tx.status === 'completed' && !reviewedTransactionIds.includes(tx.id) && <button className="outline-button transaction-action" onClick={() => { setReviewTarget(reviewTarget === tx.id ? null : tx.id); setReviewText(''); setReviewRating(5) }}>{reviewTarget === tx.id ? 'Close review' : 'Rate this seller'}</button>}
      {isBuyer && tx.status === 'completed' && reviewedTransactionIds.includes(tx.id) && <small className="verified-review-note">✓ You’ve reviewed this seller.</small>}
      {reviewTarget === tx.id && <form className="transaction-review-form" onSubmit={submitSellerReview}><label>Rating<select value={reviewRating} onChange={e => setReviewRating(Number(e.target.value))}><option value={5}>★★★★★ · Loved it</option><option value={4}>★★★★☆ · Good</option><option value={3}>★★★☆☆ · Okay</option><option value={2}>★★☆☆☆ · Not great</option><option value={1}>★☆☆☆☆ · Poor</option></select></label><label>Review (optional)<textarea value={reviewText} onChange={e => setReviewText(e.target.value)} maxLength={1000} rows={3} placeholder="How was your experience with this seller?"/></label><button className="modal-primary" disabled={reviewBusy}>{reviewBusy ? 'Publishing…' : 'Publish verified review'}</button><small className="field-hint">Only available after both buyer and seller confirm the handover.</small></form>}
    </article>
  }) : <div className="dashboard-empty"><b>No legacy handover records yet.</b><span>New purchases are managed through tradR checkout and your order dashboard.</span></div>

  const closeMobileNavigationPanels = () => {
    window.dispatchEvent(new Event('tradr:close-cart'))
    setSearchOpen(false)
    setSettingsOpen(false)
    setBuyerOrdersOpen(false)
    setOrderInboxOpen(false)
    setChatOrderId(null)
    setDashboardOpen(false)
    setActivityOpen(false)
    setSelected(null)
    setShopPreview(null)
    setListingOpen(false)
    setVendorOnboardingOpen(false)
    setAuthOpen(false)
    setReportTarget(null)
  }

  if (shopPageId) {
    const publicShop = shopPageQuery.data
    const shareUrl = window.location.origin + '/shop/' + shopPageId
    const shopCategories = ['All', ...Array.from(new Set((publicShop?.listings ?? []).map(item => item.category))).sort()]
    const shopListings = (publicShop?.listings ?? []).filter(item => shopCategory === 'All' || item.category === shopCategory)
    return <div className={darkMode ? 'app-shell theme-dark public-shop-page' : 'app-shell public-shop-page'} data-theme={darkMode ? 'dark' : 'light'}>
      <div className="public-shop-topbar"><a className="brand" href="/"><span className="brand-mark">t<span>.</span></span><span className="brand-word">tradR<span>.</span></span></a><a className="public-shop-back" href="/"> <span>Back to marketplace</span></a></div>
      {shopPageQuery.isLoading ? <div className="public-shop-state"><span className="eyebrow">TRADR. SHOP</span><h1>Opening this shop…</h1><p>Just a moment while we fetch the latest listings.</p></div> : shopPageQuery.isError ? <div className="public-shop-state"><span className="eyebrow">A LITTLE HICCUP</span><h1>Couldn’t load this shop.</h1><p>Check your connection and try again.</p><button className="modal-primary" onClick={() => void shopPageQuery.refetch()}>Try again</button></div> : !publicShop ? <div className="public-shop-state"><span className="eyebrow">SHOP NOT AVAILABLE</span><h1>We can’t find this shop.</h1><p>It may be awaiting approval or the link may be incorrect.</p><a className="modal-primary" href="/">Explore tradR.</a></div> : <>
        <section className="public-shop-hero"><div className="public-shop-avatar">{publicShop.vendor.logo_url ? <img src={publicShop.vendor.logo_url} alt={publicShop.vendor.shop_name + ' logo'}/> : (publicShop.vendor.shop_name?.[0] ?? 'L').toUpperCase()}</div><span className="public-shop-verified"><Icon name="check" size={13}/> APPROVED LCU SHOP</span><h1>{publicShop.vendor.shop_name}</h1><p className="public-shop-location">Lead City University · Ibadan, Nigeria</p>{publicShop.vendor.bio?.trim() && <p className="public-shop-bio">{publicShop.vendor.bio}</p>}<div className="public-shop-proof">{publicShop.rating !== null && <span className="public-shop-rating">★ {publicShop.rating.toFixed(1)} <small>({publicShop.reviewCount} verified {publicShop.reviewCount === 1 ? 'review' : 'reviews'})</small></span>}<span><Icon name="check" size={13}/> {publicShop.completedSales} verified {publicShop.completedSales === 1 ? 'handover' : 'handovers'}</span><span><Icon name="calendar" size={13}/> On tradR. since {new Date(publicShop.vendor.created_at).toLocaleDateString('en-NG', { month: 'short', year: 'numeric' })}</span></div><div className="public-shop-actions"><button type="button" className="modal-primary" onClick={() => void copyShareLink(shareUrl, 'Shop link copied.')}>Share shop</button></div></section>
        <section className="public-shop-listings"><div className="public-shop-listings-heading"><div><span className="eyebrow">THE SHOP FLOOR</span><h2>What’s <em>available.</em></h2></div><span>{shopListings.length} of {publicShop.listings.length} {publicShop.listings.length === 1 ? 'listing' : 'listings'}</span></div>{shopCategories.length > 2 && <div className="public-shop-category-filter" aria-label="Filter shop listings by category">{shopCategories.map(value => <button type="button" key={value} className={shopCategory === value ? 'active' : ''} onClick={() => setShopCategory(value)}>{value}</button>)}</div>}{shopListings.length ? <div className="listing-grid">{shopListings.map((item, i) => <article className="listing-card" key={item.id}><div className="listing-card-media"><img className="listing-image" src={img(item)} alt={item.title} loading={i > 3 ? 'lazy' : 'eager'}/></div><div className="listing-card-content"><div className="listing-meta"><span>{item.category}</span>{item.stock_quantity !== null && item.stock_quantity !== undefined && <b className={item.stock_quantity === 0 ? 'stock-pill sold-out' : 'stock-pill'}>{item.stock_quantity === 0 ? 'SOLD OUT' : item.stock_quantity <= 5 ? `${item.stock_quantity} LEFT` : 'IN STOCK'}</b>}</div><h3 className="listing-title-static">{item.title}</h3><p className="public-shop-item-description">{item.description}</p><div className="listing-bottom"><strong>{money(Number(item.price_ngn))}</strong><button type="button" className="card-cart-button" disabled={item.stock_quantity === 0} onClick={() => window.dispatchEvent(new CustomEvent('tradr:add-to-cart', { detail: { ...item, vendor: { ...publicShop.vendor, id: publicShop.vendor.id } } }))}>{item.stock_quantity === 0 ? 'Sold out' : 'Add to cart'} <Icon name="cart" size={15}/></button></div></div></article>)}</div> : <div className="empty-state"><h3>{publicShop.listings.length ? 'Nothing in this category yet.' : 'No active listings yet.'}</h3><p>{publicShop.listings.length ? 'Choose another category to see more from this shop.' : 'Check back soon. This shop may add something new.'}</p></div>}</section>
        {publicShop.reviews.length > 0 && <section className="public-shop-reviews"><div className="public-shop-reviews-heading"><span className="eyebrow">FROM THE LCU COMMUNITY</span><h2>Good people say <em>good things.</em></h2><p>Reviews are only available after a completed, confirmed handover on tradR.</p></div><div className="public-shop-review-grid">{publicShop.reviews.map(review => <article key={review.id}><span className="public-shop-review-stars">{'★'.repeat(Number(review.rating))}{'☆'.repeat(5 - Number(review.rating))}</span>{review.review_text?.trim() ? <p>“{review.review_text}”</p> : <p>Verified purchase and handover.</p>}<small>{new Date(review.created_at).toLocaleDateString('en-NG', { day: 'numeric', month: 'short', year: 'numeric' })} · Verified review</small></article>)}</div></section>}
      </>}
      <footer className="public-shop-footer"><span>MADE FOR LEAD CITY</span><a href="/">Discover more on tradR. </a></footer>{toast && <div className="toast-message" role="status">{toast}<button onClick={() => setToast('')} aria-label="Dismiss"><Icon name="close" size={16}/></button></div>}
    </div>
  }

  return <div className={darkMode ? 'app-shell theme-dark' : 'app-shell'} data-theme={darkMode ? 'dark' : 'light'}>
    {!authReady && !emailConfirmationLanding && <div className="app-loading-screen" role="status" aria-live="polite"><div className="app-loading-brand"><span>t<span>.</span></span></div><div className="app-loading-spinner"/><b>Getting tradR. ready</b><small>Just a moment while we set things up.</small></div>}
    <InstallGuide appName={isErrandRoute ? 'Errand' : isAdminRoute ? 'Admin' : 'tradR'} />
    {!isErrandRoute && !isAdminRoute && <>
    <div className="announcement"><span className="announcement-dot" /> YOUR CAMPUS MARKETPLACE. <span>Browse, buy and track orders on tradR.</span><b></b></div>
    <header className="site-header">
      <a className="brand" href="#" onClick={() => { setCategory('All finds'); setSearch('') }}><img className="brand-mark-image" src="/tradr-logo.png" alt="tradR logo"/><span className="brand-word">tradR<span>.</span></span></a>
<button type="button" className="mobile-message-button" onClick={() => { if (user) setOrderInboxOpen(true); else { setAuthMode('signin'); setAuthOpen(true) } }} aria-label={user ? `Open messages${unreadChatCount ? ', '+unreadChatCount+' unread' : ''}` : 'Sign in to view messages'} title="Messages"><Icon name="message" size={19}/>{user && unreadChatCount > 0 && <sup className="message-unread-badge">{unreadChatCount > 9 ? '9+' : unreadChatCount}</sup>}</button>
<button type="button" className="mobile-profile-button" onClick={() => { if (user) setActivityOpen(true); else { setAuthMode('signin'); setAuthOpen(true) } }} aria-label={user ? 'Open notifications' : 'Log in'}><span>{user ? (user.email?.[0] ?? 'U').toUpperCase() : <Icon name="user" size={19}/>}</span><small>{user ? 'Updates' : 'Sign in'}</small>{user && notifications.some(item => !item.read_at) && <sup className="notification-badge">{notifications.filter(item => !item.read_at).length > 9 ? '9+' : notifications.filter(item => !item.read_at).length}</sup>}</button>
      <div className="header-location"><Icon name="pin" size={17}/><span><b>Lead City University</b><small>Ibadan, Nigeria</small></span></div>
      <button type="button" className="header-search search-launch" onClick={() => setSearchOpen(true)} aria-label="Open dedicated search"><Icon name="search" size={18}/><span>Search...</span><kbd>⌘ K</kbd></button>
      <button type="button" className="desktop-cart-button" onClick={() => window.dispatchEvent(new Event('tradr:open-cart'))}><Icon name="cart" size={17}/> Cart</button>
      <nav className="header-actions">{user && <button type="button" className="notification-bell" onClick={() => { setActivityOpen(true); void openDashboard() }} aria-label={notifications.some(item => !item.read_at) ? `Notifications, ${notifications.filter(item => !item.read_at).length} unread` : 'Notifications'}><Icon name="bell" size={18}/>{notifications.some(item => !item.read_at) && <sup>{notifications.filter(item => !item.read_at).length > 9 ? '9+' : notifications.filter(item => !item.read_at).length}</sup>}</button>}<button className="nav-link" onClick={() => document.getElementById('marketplace')?.scrollIntoView({ behavior: 'smooth' })}>Explore</button><button className="nav-link" onClick={() => setToast(favorites.length ? favorites.length + ' finds saved.' : 'Tap a heart to save a find.')}>Saved <sup>{favorites.length || ''}</sup></button>{user && <button className="nav-link" onClick={() => setOrderInboxOpen(true)}>Inbox {unreadChatCount > 0 && <sup>{unreadChatCount > 9 ? '9+' : unreadChatCount}</sup>}</button>}{user?.role === 'admin' && <button className="nav-link" onClick={() => { window.location.href = 'https://admin.tradrr.store/' }}>Admin</button>}<button className="nav-link settings-nav-link" onClick={() => { setOrderInboxOpen(false); setChatOrderId(null); setSettingsOpen(true) }}>Account</button><a className="nav-link" href="https://errand.tradrr.store/">Errand</a>{user ? <button className="login-button" onClick={() => void signOut()}>{(user.email?.[0] ?? 'U').toUpperCase()} · Sign out</button> : <button className="login-button" onClick={() => { setAuthMode('signin'); setAuthOpen(true) }}>Log in</button>}{user && <button className="nav-link buyer-orders-nav" onClick={() => setBuyerOrdersOpen(true)}>My orders</button>}<button className="sell-button" onClick={() => void requireShopBeforeListing()}><Icon name="plus" size={17}/> Sell something</button></nav>
    </header>
    </>}
    {!isErrandRoute && !isAdminRoute && db && <CartCheckout db={db} user={user ? { id: user.id, email: user.email } : null} onRequireSignIn={() => { setAuthMode('signin'); setAuthOpen(true) }} onToast={setToast} onOrderPaid={orderId => { setChatOrderId(orderId); setOrderInboxOpen(true) }} />}
    {!isErrandRoute && !isAdminRoute && db && <BuyerOrders db={db} user={user ? { id: user.id } : null} open={buyerOrdersOpen} onOpenChange={setBuyerOrdersOpen} onToast={setToast} onOpenChat={orderId => { setChatOrderId(orderId); setOrderInboxOpen(true); setBuyerOrdersOpen(false) }} sellerAction={user?.accountType === 'seller' ? () => { setBuyerOrdersOpen(false); void openDashboard() } : undefined} />}
    {!isErrandRoute && !isAdminRoute && db && <OrderInbox db={db} user={user ? { id: user.id } : null} open={orderInboxOpen} openOrderId={chatOrderId} onOpenChange={setOrderInboxOpen} onOpenOrderHandled={() => setChatOrderId(null)} onOpenAccount={() => { setMobileTab('account'); setSettingsOpen(true) }} onToast={setToast} />}
    {db && <DeliveryAgentPortal db={db} user={user ? { id: user.id } : null} open={deliveryAgentOpen} standalone={isErrandRoute} onRequestSignIn={() => { setAuthMode('signin'); setAuthOpen(true) }} onOpenChange={open => { setDeliveryAgentOpen(open); if (!open && isErrandRoute) window.location.href = 'https://tradrr.store/' }} onToast={setToast} />}

    {!isErrandRoute && !isAdminRoute && <main className="figcraft-marketplace-layout">
      <aside className="figcraft-desktop-sidebar" aria-label="Explore campus categories"><div><b>Explore LCU</b><small>Your campus community</small></div>{categories.map(([label, icon]) => <button type="button" key={label} className={category === label ? 'active' : ''} onClick={() => { setCategory(label); setSavedOnly(false); setSearch('') }}><span><Icon name={icon} size={17}/></span>{label}</button>)}</aside>
      <section className="mobile-home-panel" aria-label="Discover tradR">
        <div className="mobile-home-kicker">LCU COMMUNITY</div>
        <h1 className="mobile-home-title">Good finds.<br/>Closer than you think.</h1>
        <div className="mobile-home-search-wrap">
          <button type="button" className="mobile-home-search search-launch" onClick={() => setSearchOpen(true)} aria-label="Search products and shops"><Icon name="search" size={19}/><span>Search products, shops and more</span></button>
          <button type="button" className="mobile-home-filter-button" onClick={() => setSearchOpen(true)} aria-label="Open search filters"><Icon name="sliders" size={19}/></button>
        </div>
        <div className="figcraft-campus-banner"><div><span>MADE FOR CAMPUS</span><h2>Your campus.<br/>Your marketplace.</h2><small>Find it. Buy it. Get it.</small></div><div className="figcraft-campus-symbol" aria-hidden="true"><span>✦</span></div></div>
        <button type="button" className="mobile-home-sell-cta" onClick={() => void requireShopBeforeListing()}><span className="mobile-home-sell-icon"><Icon name="plus" size={18}/></span><span><b>Got something to sell?</b><small>Open your tradR. shop and reach LCU buyers</small></span></button>
        <div className="mobile-home-categories" role="group" aria-label="Browse categories. Swipe horizontally to see more.">
          {categories.map(([label, icon]) => <button type="button" key={label} className={category === label ? 'mobile-home-category active' : 'mobile-home-category'} aria-pressed={category === label} onClick={() => { setCategory(label); setSavedOnly(false); setMobileTab('explore'); document.getElementById('marketplace')?.scrollIntoView({ behavior: 'smooth', block: 'start' }) }}><span><Icon name={icon} size={19}/></span><small>{label}</small></button>)}
        </div>
      </section>
      <section className="hero">
        <div className="hero-copy"><div className="eyebrow"><span>✳</span> THE LCU MARKETPLACE</div><h1>Good finds.<br/>Right around <em>you.</em></h1><p className="hero-subtitle">Discover student shops, everyday essentials and useful campus services.</p>
          <div className="hero-search-wrap">
            <button type="button" className="hero-search search-launch" onClick={() => setSearchOpen(true)}><Icon name="search" size={20}/><span>What are you looking for?</span><span className="hero-search-action">Find it</span></button>
            <button type="button" className="hero-search-filter" onClick={() => setSearchOpen(true)} aria-label="Open search filters"><Icon name="sliders" size={19}/></button>
          </div>
          <div className="hero-footnote"><span className="avatar-stack"><i>O</i><i>T</i><i>A</i><i>+</i></span><span><b>LCU people,</b> real deals.</span><span className="footnote-divider"/><span className="trust-stars">★★★★★</span><span>Built for campus life</span></div>
        </div>
        <div className="hero-art"><div className="hero-art-bg"/><div className="hero-sticker">THE GOOD<br/>STUFF IS<br/><b>CLOSE BY.</b></div><div className="hero-photo hero-photo-main"><img src="/assets/seth-ebenezer-tetteh-DeqswsZEO3Y-unsplash.jpg" alt="Campus marketplace hero photo"/><span className="photo-label">STYLE FINDS</span></div><div className="hero-photo hero-photo-small"><img src="https://images.unsplash.com/photo-1495474472287-4d71bcdd2085?auto=format&fit=crop&w=600&q=85" alt="Coffee on a table"/></div><div className="hero-floating-card"><span>✳</span><div><b>Something good</b><small>is always nearby</small></div></div><div className="hero-art-caption">YOUR CAMPUS. YOUR PEOPLE. YOUR MARKET.</div></div>
        <div className="hero-bottomline"><span>01 / THE CAMPUS EDIT</span><i/><span>SCROLL TO EXPLORE </span></div>
      </section>

      <section className="category-section"><div className="section-topline"><span>YOUR NEXT FIND IS IN HERE</span><span>01 — 09</span></div><div className="category-row">{categories.map(([label, icon]) => <button key={label} className={category === label ? 'category-pill active' : 'category-pill'} onClick={() => { setCategory(label); document.getElementById('marketplace')?.scrollIntoView({ behavior: 'smooth', block: 'start' }) }}><span><Icon name={icon} size={17}/></span>{label}</button>)}</div></section>

      <section className="marketplace-section" id="marketplace">
        <div className="market-toolbar"><div className="toolbar-actions"><label htmlFor="sort">Sort by</label><select id="sort" value={sort} onChange={e => setSort(e.target.value)}><option value="latest">Latest finds</option><option value="price-low">Price: low to high</option><option value="price-high">Price: high to low</option></select><button type="button" className="filter-button" aria-expanded={filtersOpen} onClick={() => setFiltersOpen(open => !open)}><Icon name="sliders" size={17}/> Filters {(minPrice || maxPrice) ? '· Active' : ''}</button></div></div>
        {filtersOpen && <div className="market-filter-panel"><div className="market-filter-intro"><b>Set your budget</b><small>Filter listings by price in naira.</small></div><label>Minimum price (₦)<input type="number" min="0" inputMode="numeric" placeholder="No minimum" value={minPrice} onChange={e => setMinPrice(e.target.value)}/></label><label>Maximum price (₦)<input type="number" min="0" inputMode="numeric" placeholder="No maximum" value={maxPrice} onChange={e => setMaxPrice(e.target.value)}/></label><button type="button" className="filter-reset" onClick={() => { setMinPrice(''); setMaxPrice(''); setCategory('All finds'); setSavedOnly(false) }}>Clear filters</button></div>}
        {query.isError && <div className="inline-notice">We couldn’t reach the live marketplace. <button onClick={() => query.refetch()}>Try again</button></div>}
        {query.isLoading ? <div className="listing-grid">{[1,2,3,4].map(n => <div className="skeleton-card" key={n}><div/><span/><span/></div>)}</div> : listings.length ? <div className="listing-grid">{listings.map((l, i) => <article className="listing-card" key={l.id}><div className="listing-card-media"><button className="listing-image-button" onClick={() => { setSelected(l); setSelectedImageIndex(0); void recordListingEvent(l.id, 'view') }} aria-label={'View ' + l.title}><img className="listing-image" src={img(l)} alt={l.title} loading={i > 3 ? 'lazy' : 'eager'}/></button><button className={favorites.includes(l.id) ? 'favorite-button is-favorite' : 'favorite-button'} onClick={() => setFavorites(old => old.includes(l.id) ? old.filter(x => x !== l.id) : [...old, l.id])} aria-label={favorites.includes(l.id) ? 'Remove saved listing' : 'Save listing'} aria-pressed={favorites.includes(l.id)}><Icon name="heart"/></button></div><div className="listing-card-content"><div className="listing-meta"><span>{l.category}</span>{l.stock_quantity !== null && l.stock_quantity !== undefined && <b className={l.stock_quantity === 0 ? 'stock-pill sold-out' : 'stock-pill'}>{l.stock_quantity === 0 ? 'SOLD OUT' : l.stock_quantity <= 5 ? `${l.stock_quantity} LEFT` : 'IN STOCK'}</b>}</div><button className="listing-title" onClick={() => { setSelected(l); setSelectedImageIndex(0); void recordListingEvent(l.id, 'view') }}>{l.title}</button><div className="listing-vendor"><span className="vendor-avatar">{l.vendor?.logo_url ? <img src={l.vendor.logo_url} alt=""/> : (l.vendor?.shop_name?.[0] ?? 'L').toUpperCase()}</span><span>{l.vendor?.shop_name ?? 'LCU seller'}</span><i>·</i><span>LCU</span></div>{l.vendor?.id && ratingsQuery.data?.[l.vendor.id] && <div className="seller-rating" aria-label={`${ratingsQuery.data[l.vendor.id].average.toFixed(1)} out of 5 from ${ratingsQuery.data[l.vendor.id].count} verified reviews`}><span>★</span> {ratingsQuery.data[l.vendor.id].average.toFixed(1)} <small>({ratingsQuery.data[l.vendor.id].count})</small></div>}<div className="listing-bottom"><strong>{money(Number(l.price_ngn))}</strong><button type="button" className="card-cart-button" disabled={l.stock_quantity === 0 || l.vendor?.profile_id === user?.id || l.id.startsWith('demo-')} onClick={() => window.dispatchEvent(new CustomEvent('tradr:add-to-cart', { detail: l }))}>{l.stock_quantity === 0 ? 'Sold out' : l.id.startsWith('demo-') ? 'Preview only' : l.vendor?.profile_id === user?.id ? 'Your listing' : 'Add to cart'} <Icon name="cart" size={15}/></button></div></div></article>)}</div> : <div className="empty-state"><span className="empty-icon"><Icon name="search" size={25}/></span><h3>No finds just yet.</h3><p>Try another search or category. Your next favourite thing is out there.</p><button className="outline-button" onClick={() => { setSearch(''); setCategory('All finds') }}>Clear filters</button></div>}
        <div className="marketplace-end"><span>THAT'S THE CAMPUS EDIT, FOR NOW.</span><b>✳</b><span>MORE GOOD THINGS COMING.</span></div>
      </section>

      <section className="seller-banner"><div className="seller-banner-mark">t<span>.</span></div><div className="seller-banner-copy"><span className="eyebrow">GOT SOMETHING GOOD?</span><h2>Your side hustle<br/>looks good <em>here.</em></h2><p>Put your product or service in front of the people who need it. Your next customer might be two blocks away.</p><button onClick={() => void requireShopBeforeListing()}>Start selling</button></div><div className="seller-banner-art"><div className="seller-circle circle-one"/><div className="seller-circle circle-two"/><div className="seller-note note-one">YOUR<br/>THING.</div><div className="seller-note note-two">YOUR<br/>PEOPLE.</div><div className="seller-banner-grid"/></div><div className="seller-banner-foot"><span>MADE FOR THE MAKERS.</span><span>LCU / IBADAN / NIGERIA</span></div></section>
      <section className="trust-strip"><div><span className="trust-icon"></span><span><b>Secure campus shopping</b><small>Buy from verified campus shops.</small></span></div><div><span className="trust-icon">♡</span><span><b>Checkout on tradR.</b><small>Pay securely and track your order.</small></span></div><div><span className="trust-icon trust-lcu-icon"><img src="/assets/lead-city-university-logo.png" alt="Lead City University logo" /></span><span><b>Made for LCU</b><small>Your campus community, in one place.</small></span></div></section>
    </main>}

    {searchOpen && <div className="search-page" role="dialog" aria-modal="true" aria-label="Search the marketplace"><div className="search-page-inner"><header className="search-page-header"><button type="button" className="search-back-button" onClick={() => setSearchOpen(false)} aria-label="Close search"><Icon name="close"/></button><div><span className="eyebrow">DISCOVER TRADR.</span><h2>Find your <em>thing.</em></h2></div></header><label className="search-page-input"><Icon name="search" size={21}/><input autoFocus value={search} onChange={e => { setSearch(e.target.value); setSearchPage(0); setSavedOnly(false) }} placeholder="Search products, shops, categories..." aria-label="Search products and shops"/><button type="button" onClick={() => { setSearch(''); setSearchPage(0) }} aria-label="Clear search" disabled={!search}><Icon name="close"/></button></label><div className="search-page-categories"><span>QUICK CATEGORIES</span><div>{categories.map(([label, icon]) => <button type="button" key={label} className={category === label ? 'active' : ''} onClick={() => { setCategory(label); setSearchPage(0); setSavedOnly(false) }}><Icon name={icon} size={15}/> {label}</button>)}</div></div><div className="search-page-controls"><label>Min price (₦)<input type="number" min="0" inputMode="numeric" placeholder="Any" value={minPrice} onChange={e => { setMinPrice(e.target.value); setSearchPage(0) }}/></label><label>Max price (₦)<input type="number" min="0" inputMode="numeric" placeholder="Any" value={maxPrice} onChange={e => { setMaxPrice(e.target.value); setSearchPage(0) }}/></label><label>Sort<select value={sort} onChange={e => { setSort(e.target.value); setSearchPage(0) }}><option value="latest">{search.trim() ? 'Best match' : 'Latest'}</option><option value="price-low">Lowest price</option><option value="price-high">Highest price</option></select></label><button type="button" onClick={() => { setMinPrice(""); setMaxPrice(""); setSort("latest"); setSearchPage(0) }}>Reset</button></div><div className="search-page-results-head"><b>{search.trim() ? `Results for “${search.trim()}”` : category === 'All finds' ? 'Explore all finds' : category}</b><span>{searchResultsQuery.isFetching ? 'Searching…' : `${searchResultsQuery.data?.totalCount ?? 0} ${(searchResultsQuery.data?.totalCount ?? 0) === 1 ? 'result' : 'results'}`}</span></div>{searchResultsQuery.isLoading ? <div className="search-page-loading">Finding good things around campus…</div> : searchResultsQuery.isError ? <div className="search-page-empty"><span><Icon name="search" size={24}/></span><b>Search is temporarily unavailable.</b><p>Check your connection and try again.</p><button type="button" onClick={() => void searchResultsQuery.refetch()}>Try again</button></div> : (searchResultsQuery.data?.items.length ?? 0) ? <><div className="search-result-list">{searchResultsQuery.data!.items.map(item => <button type="button" className="search-result-item" key={item.id} onClick={() => { setSearchOpen(false); setSelected(item); setSelectedImageIndex(0); void recordListingEvent(item.id, 'view') }}><img src={img(item)} alt="" loading="lazy"/><span className="search-result-copy"><small>{item.category}</small><b>{item.title}</b><span>{item.vendor?.shop_name ?? 'LCU seller'}</span></span><strong>{money(Number(item.price_ngn))}</strong></button>)}</div><div className="search-pagination"><button type="button" disabled={searchPage === 0 || searchResultsQuery.isFetching} onClick={() => setSearchPage(page => Math.max(0, page - 1))}>Previous</button><span>Page {searchPage + 1} of {Math.max(1, Math.ceil((searchResultsQuery.data?.totalCount ?? 0) / 20))}</span><button type="button" disabled={(searchPage + 1) * 20 >= (searchResultsQuery.data?.totalCount ?? 0) || searchResultsQuery.isFetching} onClick={() => setSearchPage(page => page + 1)}>Next</button></div></> : <div className="search-page-empty"><span><Icon name="search" size={24}/></span><b>No matches yet.</b><p>Try a different word or browse another category.</p><button type="button" onClick={() => { setSearch(''); setCategory('All finds'); setSearchPage(0) }}>Clear search</button></div>}</div></div>}

    {!isErrandRoute && !isAdminRoute && <footer className="site-footer"><a className="brand" href="#"><span className="brand-mark">t<span>.</span></span><span className="brand-word">tradR<span>.</span></span></a><span className="footer-note">GOOD FINDS TRAVEL FAST.</span><span className="footer-copy">© 2026 tradR.</span><span className="footer-made-for"><span>Made for</span><img src="/assets/lead-city-university-logo.png" alt="Lead City University" /></span><button onClick={() => setToast('For safety concerns, please contact the tradR admin team.')}>Safety & support </button></footer>}
    {!isErrandRoute && !isAdminRoute && <nav className={orderInboxOpen ? "mobile-bottom-nav order-inbox-active" : "mobile-bottom-nav"} aria-label="Main navigation">
      <button className={mobileTab === 'explore' ? 'active' : ''} onClick={() => { closeMobileNavigationPanels(); setMobileTab('explore'); setSavedOnly(false); setCategory('All finds'); setSearch(''); document.getElementById('marketplace')?.scrollIntoView({ behavior: 'smooth' }) }}><Icon name="search" size={20}/>Explore</button>
      <button className={mobileTab === 'cart' ? 'active mobile-nav-cart' : 'mobile-nav-cart'} onClick={() => { closeMobileNavigationPanels(); setMobileTab('cart'); window.dispatchEvent(new Event('tradr:open-cart')) }}><Icon name="cart" size={20}/>Cart</button>
      <button className={mobileTab === 'saved' ? 'active' : ''} onClick={() => { closeMobileNavigationPanels(); setMobileTab('saved'); setSavedOnly(true); document.getElementById('marketplace')?.scrollIntoView({ behavior: 'smooth' }); if (!favorites.length) setToast('Save a find with the heart button and it will appear here.') }}><Icon name="heart" size={20}/>Saved{favorites.length > 0 && <sup>{favorites.length}</sup>}</button>
      <button className={mobileTab === 'orders' ? 'active' : ''} onClick={() => { closeMobileNavigationPanels(); setMobileTab('orders'); if (user) setBuyerOrdersOpen(true); else { setAuthMode('signin'); setAuthOpen(true) } }}><Icon name="orders" size={20}/>Orders</button>
      <button className={mobileTab === 'account' ? 'active' : ''} onClick={() => { closeMobileNavigationPanels(); setMobileTab('account'); if (user) setSettingsOpen(true); else { setAuthMode('signin'); setAuthOpen(true) } }}><Icon name="user" size={20}/>Account</button>
    </nav>}

    {shopPreview && <div className="modal-backdrop shop-preview-backdrop" onMouseDown={e => { if (e.target === e.currentTarget) setShopPreview(null) }}><section className="shop-preview-modal" role="dialog" aria-modal="true" aria-label={`${shopPreview.shop_name} shop`}><button type="button" className="modal-close" onClick={() => setShopPreview(null)} aria-label="Close shop profile"><Icon name="close"/></button><header className="shop-preview-header"><span className="shop-preview-avatar">{shopPreview.logo_url ? <img src={shopPreview.logo_url} alt=""/> : (shopPreview.shop_name?.[0] ?? 'L').toUpperCase()}</span><div><span className="eyebrow">MEET THE SELLER</span><h2>{shopPreview.shop_name}</h2><small>Lead City University · Ibadan</small>{shopPreview.id && ratingsQuery.data?.[shopPreview.id] && <b className="shop-preview-rating">★ {ratingsQuery.data[shopPreview.id].average.toFixed(1)} · {ratingsQuery.data[shopPreview.id].count} verified review{ratingsQuery.data[shopPreview.id].count === 1 ? '' : 's'}</b>}</div></header>{shopPreview.bio?.trim() && <p className="shop-preview-bio">{shopPreview.bio}</p>}<div className="shop-preview-listings-head"><span>FROM THIS SHOP</span><b>{(query.data ?? []).filter(item => item.vendor?.id === shopPreview.id).length} listings</b></div>{(query.data ?? []).filter(item => item.vendor?.id === shopPreview.id).length ? <div className="shop-preview-grid">{(query.data ?? []).filter(item => item.vendor?.id === shopPreview.id).map(item => <button type="button" className="shop-preview-product" key={item.id} onClick={() => { setShopPreview(null); setSelectedImageIndex(0); setSelected(item); void recordListingEvent(item.id, 'view') }}><img src={img(item)} alt="" loading="lazy"/><span><b>{item.title}</b><strong>{money(Number(item.price_ngn))}</strong></span></button>)}</div> : <p className="shop-preview-empty">This shop has no other active listings right now.</p>}<div className="shop-preview-actions"><button type="button" className="modal-primary" onClick={() => { if (shopPreview.id) { window.history.pushState({}, '', '/shop/' + shopPreview.id); setShopPageId(shopPreview.id); setShopPreview(null); void shopPageQuery.refetch() } }}>View full shop</button><button type="button" className="shop-preview-share" onClick={() => { if (shopPreview.id) void copyShareLink(window.location.origin + '/shop/' + shopPreview.id, 'Shop link copied.') }}>Copy shop link</button></div><small className="shop-preview-footnote">Listings shown are currently active on tradR.</small></section></div>}
    {selected && <div className="modal-backdrop" onMouseDown={e => { if (e.target === e.currentTarget) setSelected(null) }}><section className="detail-modal" role="dialog" aria-modal="true" aria-label="Listing details"><button className="modal-close modal-back-button" onClick={() => setSelected(null)} aria-label="Go back"></button><div className="detail-gallery"><div className="detail-image-stage" onTouchStart={e => { galleryTouchStart.current = e.touches[0]?.clientX ?? null }} onTouchEnd={e => { const start = galleryTouchStart.current; const end = e.changedTouches[0]?.clientX; galleryTouchStart.current = null; if (start !== null && end !== undefined && Math.abs(end - start) > 45) setSelectedImageIndex(index => Math.max(0, Math.min((selected.image_urls?.length ?? 1) - 1, index + (end < start ? 1 : -1)))) }}><img className="detail-image" src={selected.image_urls?.[selectedImageIndex] || img(selected)} alt={selected.title + (selected.image_urls?.length > 1 ? `, photo ${selectedImageIndex + 1}` : '')}/>{(selected.image_urls?.length ?? 0) > 1 && <><button type="button" className="gallery-arrow gallery-arrow-prev" onClick={() => setSelectedImageIndex(index => Math.max(0, index - 1))} disabled={selectedImageIndex === 0} aria-label="Previous photo">Previous</button><button type="button" className="gallery-arrow gallery-arrow-next" onClick={() => setSelectedImageIndex(index => Math.min((selected.image_urls?.length ?? 1) - 1, index + 1))} disabled={selectedImageIndex === (selected.image_urls?.length ?? 1) - 1} aria-label="Next photo">Next</button><span className="gallery-count">{selectedImageIndex + 1} / {selected.image_urls.length}</span></>}</div>{(selected.image_urls?.length ?? 0) > 1 && <div className="detail-thumbnails" aria-label="More listing photos">{selected.image_urls.map((url, index) => <button key={url} type="button" className={selectedImageIndex === index ? 'detail-thumbnail active' : 'detail-thumbnail'} onClick={() => setSelectedImageIndex(index)} aria-label={`Show photo ${index + 1}`} aria-pressed={selectedImageIndex === index}><img src={url} alt=""/></button>)}</div>}</div><div className="detail-content"><span className="detail-category">{selected.category}</span><h2>{selected.title}</h2><strong className="detail-price">{money(Number(selected.price_ngn))}</strong>{selected.stock_quantity !== null && selected.stock_quantity !== undefined && <span className={selected.stock_quantity === 0 ? 'detail-stock sold-out' : 'detail-stock'}>{selected.stock_quantity === 0 ? 'Currently sold out' : selected.stock_quantity <= 5 ? `Only ${selected.stock_quantity} left` : `${selected.stock_quantity} available`}</span>}<p>{selected.description}</p><div className="detail-seller"><span className="vendor-avatar large">{selected.vendor?.logo_url ? <img src={selected.vendor.logo_url} alt=""/> : (selected.vendor?.shop_name?.[0] ?? 'L').toUpperCase()}</span><span><button type="button" className="detail-shop-link" onClick={() => { if (selected.vendor?.id) { window.history.pushState({}, '', '/shop/' + selected.vendor.id); setShopPageId(selected.vendor.id); setShopPreview(null); setSelected(null); void shopPageQuery.refetch() } }} disabled={!selected.vendor?.id}>{selected.vendor?.shop_name ?? 'LCU seller'}</button><small>Lead City University · Ibadan</small>{selected.vendor?.id && ratingsQuery.data?.[selected.vendor.id] && <small className="seller-rating-detail">★ {ratingsQuery.data[selected.vendor.id].average.toFixed(1)} / 5 · {ratingsQuery.data[selected.vendor.id].count} verified review{ratingsQuery.data[selected.vendor.id].count === 1 ? '' : 's'}</small>}</span></div>{reviewsQuery.data && reviewsQuery.data.length > 0 && <section className="seller-reviews-preview"><h3>Recent buyer reviews</h3>{reviewsQuery.data.map(review => <article key={review.id}><span className="review-stars">{'★'.repeat(Number(review.rating))}{'☆'.repeat(5 - Number(review.rating))}</span><small>Verified handover · {new Date(review.created_at).toLocaleDateString('en-NG')}</small>{review.review_text && <p>{review.review_text}</p>}</article>)}</section>}{selected.vendor?.id && !selected.id.startsWith('demo-') && selected.vendor?.profile_id !== user?.id && <button type="button" className="add-to-cart-button" disabled={selected.stock_quantity === 0} onClick={() => window.dispatchEvent(new CustomEvent('tradr:add-to-cart', { detail: selected }))}><span>{selected.stock_quantity === 0 ? 'Sold out' : 'Add to cart'}</span><b>{selected.stock_quantity === 0 ? '×' : '+'}</b></button>}{selected.vendor?.profile_id === user?.id && <p className="direct-note">This is your listing. Buyers place orders through tradR checkout.</p>}{selected.vendor?.profile_id !== user?.id && <button className="report-seller-button" onClick={() => beginReport(selected)}>Report listing or seller</button>}</div>{(query.data ?? []).some(item => item.id !== selected.id && item.category === selected.category && item.vendor?.id !== selected.vendor?.id) && <section className="related-listings"><div className="related-heading"><span>KEEP EXPLORING</span><b>More like this</b></div><div className="related-listings-row">{(query.data ?? []).filter(item => item.id !== selected.id && item.category === selected.category && item.vendor?.id !== selected.vendor?.id).slice(0, 4).map(item => <button type="button" className="related-listing-card" key={item.id} onClick={() => { setSelectedImageIndex(0); setSelected(item) }}><img src={img(item)} alt="" loading="lazy"/><span><small>{item.category}</small><b>{item.title}</b><strong>{money(Number(item.price_ngn))}</strong></span></button>)}</div></section>}</section></div>}

    {activityOpen && <div className="modal-backdrop" onMouseDown={e => { if (e.target === e.currentTarget) setActivityOpen(false) }}><section className="form-modal activity-modal" role="dialog" aria-modal="true" aria-labelledby="activity-heading"><button className="modal-close modal-back-button" onClick={() => setActivityOpen(false)} aria-label="Go back"></button><div className="modal-brand-mark">t<span>.</span></div><span className="eyebrow">YOUR TRADR ACTIVITY</span><h2 id="activity-heading">Activity & updates.</h2><p>Confirm only after the real handover. A review unlocks once both sides confirm, and each transaction can receive one buyer review.</p><section className="notification-panel" aria-label="Notifications"><div className="dashboard-empty"><b>{pushEnabled ? 'Push alerts are enabled on this device.' : 'Push alerts are handled during sign-in.'}</b><span>Order updates, delivery opportunities and important account alerts appear here too.</span></div><div className="notification-sound-row"><div><b>tradR. whisper</b><small>{notificationSoundEnabled ? 'Plays for new updates while tradR. is open.' : 'Custom notification sound is off.'}</small></div><div><button type="button" aria-pressed={notificationSoundEnabled} onClick={toggleNotificationSound}>{notificationSoundEnabled ? 'Sound on' : 'Sound off'}</button><button type="button" onClick={previewNotificationSound}>Preview</button></div></div><div className="section-topline"><span>UPDATES{notifications.some(item => !item.read_at) ? ` · ${notifications.filter(item => !item.read_at).length} NEW` : ''}</span><div className="notification-tools"><button type="button" onClick={() => setNotificationFilter(value => value === 'all' ? 'unread' : 'all')}>{notificationFilter === 'all' ? 'Unread only' : 'Show all'}</button>{notifications.some(item => !item.read_at) && <button type="button" disabled={!!notificationBusyId} onClick={() => void markAllNotificationsRead()}>{notificationBusyId === 'all' ? 'Saving…' : 'Mark all read'}</button>}</div></div>{notifications.filter(item => notificationFilter === 'unread' ? !item.read_at : true).length ? <div className="notification-list">{notifications.filter(item => notificationFilter === 'unread' ? !item.read_at : true).map(item => <article className={item.read_at ? 'notification-item' : 'notification-item unread'} key={item.id}><div><b>{item.title}</b><p>{item.message}</p><small>{new Date(item.created_at).toLocaleString('en-NG', { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' })}</small></div>{item.entity_type === 'order' && item.entity_id && <button type="button" className="notification-open-chat" onClick={() => { void markNotificationRead(item.id); setActivityOpen(false); setChatOrderId(item.entity_id); setOrderInboxOpen(true) }}>Open chat </button>}{!item.read_at && <button type="button" disabled={!!notificationBusyId} onClick={() => void markNotificationRead(item.id)}>{notificationBusyId === item.id ? 'Saving…' : 'Mark read'}</button>}</article>)}</div> : <div className="dashboard-empty"><b>You’re all caught up.</b><span>Important shop, listing, payment and transaction updates will appear here.</span></div>}</section><div className="transaction-list">{Array.isArray(transactionCards) ? transactionCards : transactionCards}</div><button className="confirmation-secondary" onClick={() => { setNotificationFilter('all'); void openDashboard() }}>Refresh activity</button></section></div>}

    {settingsOpen && <div className="modal-backdrop settings-backdrop" onMouseDown={e => { if (e.target === e.currentTarget) setSettingsOpen(false) }}><section className="form-modal settings-modal" role="dialog" aria-modal="true" aria-labelledby="settings-heading"><button className="modal-close modal-back-button" onClick={() => setSettingsOpen(false)} aria-label="Back from settings"></button><span className="eyebrow">YOUR ACCOUNT</span><h2 id="settings-heading">Settings.</h2><p>Manage how tradR looks and keep your account secure.</p><div className="settings-section"><span className="settings-section-label">APPEARANCE</span><div className="settings-row"><span className="settings-row-icon">{darkMode ? '☾' : '☀'}</span><span className="settings-row-copy"><b>Dark mode</b><small>{darkMode ? 'A darker look, easier on the eyes.' : 'Use the light tradR look.'}</small></span><button type="button" className={darkMode ? 'theme-switch is-on' : 'theme-switch'} role="switch" aria-checked={darkMode} aria-label="Toggle dark mode" onClick={() => setDarkMode(value => !value)}><span/></button></div></div><div className="settings-section"><span className="settings-section-label">ACCOUNT & SECURITY</span>{user ? <><div className="settings-account"><span className="settings-avatar">{(user.email?.[0] ?? 'U').toUpperCase()}</span><span><b>{user.email}</b><small>Signed in to tradR</small></span></div><div className="settings-whatsapp-preferences"><b>WhatsApp notifications</b><small>Add or update the number where you want to receive automated tradR. messages.</small><label>WhatsApp number<input type="tel" value={accountWhatsappPhone} onChange={e => setAccountWhatsappPhone(e.target.value)} inputMode="tel" autoComplete="tel" placeholder="08012345678"/></label><small className="settings-whatsapp-disclosure">Continued use of tradR. constitutes your agreement to receive automated WhatsApp messages relating to your account, orders, deliveries and important marketplace updates. Please keep your WhatsApp number up to date.</small><button type="button" className="modal-primary" disabled={accountWhatsappBusy} onClick={() => void saveWhatsappPreferences()}>{accountWhatsappBusy ? 'Saving…' : 'Save WhatsApp number'} <Icon name="check"/></button></div><button type="button" className="settings-action" onClick={() => { setSettingsOpen(false); setEmail(user.email ?? ''); setAuthMode('reset'); setAuthNotice('We’ll send a secure password-reset link to your email address.'); setAuthOpen(true) }}><span><b>Reset password</b><small>Get a secure password-reset link by email.</small></span></button><button type="button" className="settings-action" onClick={() => { setSettingsOpen(false); setBuyerOrdersOpen(true) }}><span><b>My orders</b><small>Track purchases and order updates.</small></span></button><button type="button" className="settings-action" onClick={() => { window.location.href = 'https://errand.tradrr.store/' }}><span><b>Errand agent app</b><small>Open your separate delivery-agent application and dashboard.</small></span></button><button type="button" className="settings-signout" onClick={() => void signOut()}><Icon name="user" size={17}/> Sign out of tradR</button></> : <><div className="settings-account"><span className="settings-avatar"><Icon name="user" size={20}/></span><span><b>You’re browsing as a guest</b><small>Sign in to manage your shop and account.</small></span></div><button type="button" className="modal-primary" onClick={() => { setSettingsOpen(false); setAuthMode('signin'); setAuthOpen(true) }}>Log in to your account</button></>}</div><div className="settings-section"><span className="settings-section-label">HELP</span><button type="button" className="settings-action" onClick={() => setToast('For account or safety help, contact tradR support at support@tradrr.store.')}><span><b>Help & support</b><small>Account, safety and marketplace assistance.</small></span></button><p className="settings-version">tradR · Campus marketplace · Version 1.0</p></div></section></div>}

    {authOpen && <div className="modal-backdrop auth-backdrop" onMouseDown={e => { if (e.target === e.currentTarget) closeModal() }}><section className="form-modal" role="dialog" aria-modal="true" aria-labelledby="auth-heading"><button className="modal-close modal-back-button" onClick={closeModal} aria-label="Go back"><Icon name="close"/></button><div className="modal-brand-mark">t<span>.</span></div><span className="eyebrow">{authMode === 'reset' ? 'ACCOUNT RECOVERY' : authMode === 'recovery' ? 'SECURE YOUR ACCOUNT' : 'COME ON IN'}</span><h2 id="auth-heading">{authMode === 'signup' ? 'Your people are here.' : authMode === 'signin' ? 'Good to have you back.' : authMode === 'reset' ? 'Forgot your password?' : 'Choose a new password.'}</h2><p>{authMode === 'signup' ? 'Make an account and get closer to the good stuff. tradR will ask your browser to allow important order, delivery and account notifications.' : authMode === 'signin' ? 'Sign in to pick up where you left off. tradR will ask your browser to allow important order, delivery and account notifications.' : authMode === 'reset' ? 'We’ll email you a secure link to reset your password.' : 'Use a new password with at least 8 characters.'}</p>{authNotice && <div className="auth-notice" role="status">{authNotice}</div>}<form onSubmit={authSubmit}>{authMode === 'signup' && <label>I'm here to<select value={accountType} onChange={e => setAccountType(e.target.value as 'buyer' | 'seller')}><option value="buyer">Buy and explore</option><option value="seller">Sell on tradR</option></select></label>}{authMode === 'signup' && <label>Your name<input value={name} onChange={e => setName(e.target.value)} required minLength={2} placeholder="What should we call you?"/></label>}{authMode === 'signup' && <><label>WhatsApp number<input type="tel" value={whatsappPhone} onChange={e => setWhatsappPhone(e.target.value)} required inputMode="tel" autoComplete="tel" placeholder="08012345678"/><small className="field-hint">Use the number you want tradR. updates sent to. Nigerian numbers are accepted.</small></label><small className="field-hint auth-whatsapp-disclosure">By continuing and creating your account, you agree to receive automated WhatsApp messages from tradR. about your account, orders and important marketplace updates. You can opt out at any time.</small></>}<label>Email address<input type="email" value={email} onChange={e => setEmail(e.target.value)} required placeholder="you@example.com" autoComplete="email"/></label>{authMode !== 'reset' && <label>{authMode === 'recovery' ? 'New password' : 'Password'}<input type="password" value={password} onChange={e => setPassword(e.target.value)} required minLength={8} placeholder="At least 8 characters" autoComplete={authMode === 'signup' || authMode === 'recovery' ? 'new-password' : 'current-password'}/></label>}<button className="modal-primary" disabled={busy}>{busy ? 'One sec…' : authMode === 'signup' ? 'Create my account' : authMode === 'signin' ? 'Log in' : authMode === 'reset' ? 'Send reset link' : 'Update password'}</button></form>{authMode !== 'recovery' && <div className="modal-switch">{authMode === 'signup' ? 'Already part of the crew?' : authMode === 'signin' ? 'New around here?' : 'Remembered your password?'} <button onClick={() => { setAuthMode(authMode === 'signup' || authMode === 'reset' ? 'signin' : 'signup'); setAuthNotice(''); setShowResendConfirmation(false); setPassword('') }}>{authMode === 'signup' ? 'Log in' : authMode === 'signin' ? 'Create an account' : 'Log in'}</button></div>}{authMode === 'signin' && <div className="modal-switch"><button onClick={() => { setAuthMode('reset'); setAuthNotice(''); setShowResendConfirmation(false); setPassword('') }}>Forgot password?</button></div>}
      {authMode === 'signin' && showResendConfirmation && <button type="button" className="confirmation-secondary" disabled={resendBusy || resendCooldown > 0} onClick={() => void resendSignupConfirmation(email)}>{resendBusy ? 'Sending confirmation link…' : resendCooldown > 0 ? `Resend available in ${resendCooldown}s` : 'Resend confirmation email'}</button>}<small className="form-footnote">Use tradR responsibly and treat fellow students with respect.</small></section></div>}

    {vendorOnboardingOpen && <div className="modal-backdrop" onMouseDown={e => { if (e.target === e.currentTarget) setVendorOnboardingOpen(false) }}><section className="form-modal" role="dialog" aria-modal="true" aria-labelledby="vendor-heading"><button className="modal-close modal-back-button" onClick={closeModal} aria-label="Go back"><Icon name="close"/></button><div className="modal-brand-mark">t<span>.</span></div><span className="eyebrow">YOUR LITTLE CORNER OF LCU</span><h2 id="vendor-heading">Set up your shop.</h2><p>Set up your campus shop and start accepting orders directly through tradR.</p><div className="seller-onboarding-note"><b>Before your shop goes live</b><span>1. Add your shop name and details.</span><span>2. Verify the bank account where you want seller earnings paid.</span><span>3. Complete setup, then start listing products.</span><strong>Listings remain subject to tradR. marketplace rules and moderation.</strong></div>{db && <SellerPaymentDetails db={db} required onVerified={() => setPayoutVerified(true)} />}<form onSubmit={createVendor}><label>Shop or service name<input value={shopName} onChange={e => setShopName(e.target.value)} required minLength={2} maxLength={100} placeholder="e.g. Tomi Hair Studio"/></label><label>Short bio (optional)<textarea value={shopBio} onChange={e => setShopBio(e.target.value)} maxLength={600} rows={3} placeholder="What do you sell or help people with?"/></label><label>Shop picture or logo (optional)<input type="file" accept="image/jpeg,image/png,image/webp,image/avif" onChange={e => { const files = Array.from(e.target.files ?? []); if (validateImageFiles(files, 1, 'shop logo')) setLogoFile(files[0] ?? null); e.currentTarget.value = '' }}/><small className="field-hint">JPG, PNG, WEBP or AVIF. Maximum 5 MB.</small>{logoPreviewUrl && <img className="upload-logo-preview" src={logoPreviewUrl} alt="Shop logo preview"/>}</label><button className="modal-primary" disabled={busy || !payoutVerified}>{busy ? 'Setting up…' : !payoutVerified ? 'Verify bank details to continue' : 'Create my shop'}</button></form><small className="form-footnote">Your shop is created immediately. Listings may be removed by tradR. if they violate marketplace rules.</small></section></div>}

    {dashboardOpen && <div className="modal-backdrop" onMouseDown={e => { if (e.target === e.currentTarget) setDashboardOpen(false) }}><section className="form-modal dashboard-modal" role="dialog" aria-modal="true" aria-labelledby="dashboard-heading"><button className="modal-close modal-back-button" onClick={() => setDashboardOpen(false)} aria-label="Go back"></button><div className="modal-brand-mark">t<span>.</span></div><span className="eyebrow">YOUR CAMPUS BUSINESS</span><h2 id="dashboard-heading">Your shop, in motion.</h2>{vendorProfile?.id && <button className="shop-share-button" type="button" onClick={() => void copyShareLink(window.location.origin + '/shop/' + vendorProfile.id, 'Your shop link is copied. Share it anywhere.')}><Icon name="copy" size={13}/> Share shop</button>}<p>{vendorStatus === 'approved' ? 'Your shop is ready. Add products, manage incoming orders and track fulfilment here.' : 'This older shop is still awaiting review. Contact tradR support if you need help getting it activated.'}</p><section className="seller-studio-metrics" aria-label="Shop overview metrics"><article><b>{myListings.filter(item => item.status === 'published' && item.moderation_status === 'approved' && item.visible_until && Date.parse(item.visible_until) > Date.now()).length.toString().padStart(2, '0')}</b><span>Active listings</span></article><article><b>{vendorStatus === 'approved' ? 'LIVE' : 'REVIEW'}</b><span>Shop status</span></article><article><b>{transactions.length.toString().padStart(2, '0')}</b><span>Handover records</span></article></section><section className="seller-needs-attention"><div><b>Needs your attention</b><small>Your next best actions.</small></div>{!payoutVerified && <button type="button" onClick={() => document.getElementById('seller-payout-details')?.scrollIntoView({ behavior: 'smooth', block: 'start' })}><span><b>Add payment details</b><small>Set up where your earnings go.</small></span><em>Required</em></button>}{vendorStatus !== 'approved' && <div className="seller-attention-note"><b>Shop review pending</b><small>Your existing shop needs its review completed before publishing.</small></div>}</section><nav className="seller-studio-nav" aria-label="Seller Studio sections"><button type="button" className="active" onClick={() => document.getElementById('seller-overview')?.scrollIntoView({ behavior: 'smooth' })}>Overview</button><button type="button" onClick={() => document.getElementById('seller-listings')?.scrollIntoView({ behavior: 'smooth' })}>Listings</button><button type="button" onClick={() => document.getElementById('seller-orders')?.scrollIntoView({ behavior: 'smooth' })}>Orders</button><button type="button" onClick={() => document.getElementById('seller-earnings')?.scrollIntoView({ behavior: 'smooth' })}>Earnings</button><button type="button" onClick={() => document.getElementById('seller-payout-details')?.scrollIntoView({ behavior: 'smooth' })}>Payment details</button></nav><section className="seller-quick-actions" aria-label="Seller quick actions"><button type="button" onClick={() => { setDashboardOpen(false); openNewListing() }}><span>＋</span><b>Add listing</b></button><button type="button" onClick={() => document.getElementById('seller-orders')?.scrollIntoView({ behavior: 'smooth' })}><span>▤</span><b>Manage orders</b></button><button type="button" onClick={() => document.getElementById('seller-earnings')?.scrollIntoView({ behavior: 'smooth' })}><span></span><b>Withdraw</b></button></section><section className="seller-starter-guide" id="seller-overview"><div className="section-topline"><span>THE SELLER STARTER GUIDE</span><span>{vendorStatus === 'approved' ? 'SHOP APPROVED' : 'STEP 1 OF 3'}</span></div><h3>{vendorStatus === 'approved' ? 'Let’s get your first buyer.' : 'You’re closer than you think.'}</h3><div className="seller-guide-steps"><article className="seller-guide-step"><span className="seller-guide-number">01</span><div><b>{vendorStatus === 'approved' ? 'Your shop is approved' : 'Shop review pending'}</b><p>{vendorStatus === 'approved' ? 'Your shop can publish listings right away.' : 'This shop was created before automatic approval was introduced. Contact tradR support for a review.'}</p></div><span className="seller-guide-check">{vendorStatus === 'approved' ? '✓' : '…'}</span></article><article className="seller-guide-step"><span className="seller-guide-number">02</span><div><b>Post a clear first listing</b><p>Use bright, real photos. Give the item a specific name, fair price and honest description. Add up to four photos.</p></div></article><article className="seller-guide-step"><span className="seller-guide-number">03</span><div><b>Help buyers find you</b><p>Share your shop link with course mates and across your social channels. Reply promptly to order messages and arrange a safe campus handover.</p></div></article></div>{vendorStatus === 'approved' && <button type="button" className="seller-guide-primary" onClick={() => { setDashboardOpen(false); openNewListing() }}>Create your first listing</button>}</section>{db && vendorStatus === 'approved' && vendorProfile?.id && <><div id="seller-orders"><SellerOrders db={db} vendorId={vendorProfile.id} onToast={setToast} onOpenChat={orderId => { setDashboardOpen(false); setChatOrderId(orderId); setOrderInboxOpen(true) }} /></div><div id="seller-earnings"><SellerWithdrawals db={db} onToast={setToast} /></div></>}{vendorStatus === 'approved' && shopAccessActive && <button type="button" className="seller-guide-primary" onClick={() => { setDashboardOpen(false); openNewListing() }}>Create a listing</button>}{db && <div id="seller-payout-details"><SellerPaymentDetails db={db} onVerified={() => setPayoutVerified(true)} /></div>}<div className="shop-branding-editor" id="seller-settings"><label>Shop name<input value={shopNameEdit || vendorProfile?.shop_name || ''} onChange={e => setShopNameEdit(e.target.value)} minLength={2} maxLength={100}/></label><button className="modal-primary" type="button" disabled={shopNameBusy || !shopNameEdit.trim() || shopNameEdit.trim() === vendorProfile?.shop_name} onClick={() => void saveVendorShopName()}>{shopNameBusy ? 'Saving…' : 'Save shop name'}</button><section className="shop-description-card"><div className="shop-description-heading"><div><span className="shop-description-label">SHOP DESCRIPTION</span><b>{shopBioEditing ? 'Edit your shop details' : 'What buyers see'}</b></div>{!shopBioEditing && <button type="button" className="shop-description-edit" onClick={() => { setShopBioEdit(vendorProfile?.bio ?? ''); setShopBioEditing(true) }} aria-label="Edit shop description"><Icon name="edit" size={15}/> Edit</button>}</div>{shopBioEditing ? <><textarea className="shop-description-input" value={shopBioEdit} onChange={e => setShopBioEdit(e.target.value)} maxLength={600} rows={4} placeholder="Tell buyers what you offer and what makes your shop worth checking out."/><small className="field-hint">Up to 600 characters. This appears on your public shop page.</small><div className="shop-description-actions"><button type="button" className="shop-description-cancel" disabled={shopBioBusy} onClick={() => { setShopBioEdit(vendorProfile?.bio ?? ''); setShopBioEditing(false) }}>Cancel</button><button type="button" className="shop-description-save" disabled={shopBioBusy || shopBioEdit.trim() === (vendorProfile?.bio ?? '')} onClick={() => void saveVendorBio()}>{shopBioBusy ? 'Saving…' : 'Save description'} <Icon name="check" size={14}/></button></div></> : <p className={vendorProfile?.bio?.trim() ? 'shop-description-value' : 'shop-description-empty'}>{vendorProfile?.bio?.trim() || 'Add a short description so buyers know what your shop offers.'}</p>}</section><div className="shop-branding-current"><span className="vendor-avatar large">{vendorProfile?.logo_url ? <img src={vendorProfile.logo_url} alt="Current shop picture"/> : (vendorProfile?.shop_name?.[0] ?? 'S').toUpperCase()}</span><div><b>{vendorProfile?.shop_name}</b><small>Shop picture or logo</small></div></div><label>Change shop picture or logo<input type="file" accept="image/jpeg,image/png,image/webp,image/avif" onChange={e => { const files = Array.from(e.target.files ?? []); if (validateImageFiles(files, 1, 'shop logo')) setLogoFile(files[0] ?? null); e.currentTarget.value = '' }}/><small className="field-hint">JPG, PNG, WEBP or AVIF, maximum 5 MB.</small></label>{logoPreviewUrl && <img className="upload-logo-preview" src={logoPreviewUrl} alt="New shop picture preview"/>}{logoFile && <button className="modal-primary" type="button" disabled={logoBusy} onClick={() => void saveVendorLogo()}>{logoBusy ? 'Uploading…' : 'Save shop picture'}</button>}</div>{myListings.length ? <div className="dashboard-list" id="seller-listings">{myListings.map(item => { const active = item.status === 'published' && item.moderation_status === 'approved' && item.visible_until && Date.parse(item.visible_until) > Date.now(); const ready = vendorStatus === 'approved'; return <div className="dashboard-list-item" key={item.id}><div className="dashboard-list-copy"><b>{item.title}</b><small>{active ? 'Live on the marketplace' : vendorStatus === 'approved' ? 'Ready to publish' : 'Waiting for shop approval'} · {item.stock_quantity === null ? 'Stock not tracked' : `${item.stock_quantity} available`}</small><span className="dashboard-list-actions"><button type="button" onClick={() => void beginEditListing(item)}>Edit</button><button type="button" className="danger-link" disabled={deletingListingId === item.id} onClick={() => void deleteListing(item)}>{deletingListingId === item.id ? 'Deleting…' : 'Delete'}</button></span></div><div className="dashboard-list-side">{active ? <span className="dashboard-status">ACTIVE</span> : ready ? <span className="dashboard-status pending">READY</span> : <span className="dashboard-status pending">SHOP REVIEW</span>}</div></div> })}</div> : <div className="dashboard-empty"><b>No listings yet.</b><span>Once your shop is approved, new listings go live immediately.</span>{vendorStatus === 'approved' && shopAccessActive && <button className="modal-primary" onClick={() => { setDashboardOpen(false); openNewListing() }}>Create a listing</button>}</div>}</section></div>}

    {listingOpen && <div className="modal-backdrop" onMouseDown={e => { if (e.target === e.currentTarget) setListingOpen(false) }}><section className="form-modal listing-form-modal" role="dialog" aria-modal="true" aria-labelledby="listing-heading"><button className="modal-close modal-back-button" onClick={closeModal} aria-label="Go back"><Icon name="close"/></button><div className="modal-brand-mark">t<span>.</span></div><span className="eyebrow">{editingListingId ? 'KEEP IT UP TO DATE' : 'PUT IT OUT THERE'}</span><h2 id="listing-heading">{editingListingId ? 'Edit your listing.' : 'List something good.'}</h2><p>{editingListingId ? 'Update the details buyers see. Changes are reflected immediately.' : 'Publish directly to the LCU marketplace. Your shop is ready to list immediately.'}</p><form onSubmit={createListing}><label>What are you offering?<input value={form.title} onChange={e => setForm({ ...form, title: e.target.value })} required minLength={3} maxLength={120} placeholder="e.g. Freshly baked brownies"/></label><label>Category<select value={form.category} onChange={e => setForm({ ...form, category: e.target.value })} required><option value="">Choose a category</option>{categories.slice(1).map(([c]) => <option key={c} value={c}>{c}</option>)}</select></label><label>Price in naira<input type="number" min="0" value={form.price_ngn} onChange={e => setForm({ ...form, price_ngn: e.target.value })} required placeholder="e.g. 5000"/></label><label>Available quantity<input type="number" min="0" max="1000000" step="1" inputMode="numeric" value={form.stock_quantity} onChange={e => setForm({ ...form, stock_quantity: e.target.value })} placeholder="e.g. 12"/><small className="field-hint">How many units can buyers order? Set 0 to mark it sold out. Leave blank when editing an older listing to keep stock untracked.</small></label><label>Tell us a little more<textarea value={form.description} onChange={e => setForm({ ...form, description: e.target.value })} required minLength={10} maxLength={3000} rows={3} placeholder="What should a buyer know?"/></label>{editingListingId && existingListingImages.length > 0 && <div className="existing-listing-photos"><small>Current photos. Remove any you no longer want.</small><div className="upload-preview-grid">{existingListingImages.map((photo, index) => <div className="upload-preview-item" key={photo}><img src={photo} alt={`Current listing photo ${index + 1}`}/><button type="button" onClick={() => setExistingListingImages(current => current.filter(url => url !== photo))} aria-label={`Remove current photo ${index + 1}`}><Icon name="close" size={14}/></button></div>)}</div></div>}<label>{editingListingId ? 'Add more product photos (up to 4 new)' : 'Product photos (up to 4)'}<input type="file" accept="image/jpeg,image/png,image/webp,image/avif" multiple onChange={e => { const files = Array.from(e.target.files ?? []); if (validateImageFiles(files, 4, 'listing images')) setListingFiles(files); e.currentTarget.value = '' }}/><small className="field-hint">JPG, PNG, WEBP or AVIF. Up to 4 images, 5 MB each. Clear photos with the remove buttons before saving if you change your mind.</small></label>{listingPreviewUrls.length > 0 && <div className="upload-preview-grid">{listingPreviewUrls.map((url, index) => <div className="upload-preview-item" key={url}><img src={url} alt={`Listing photo ${index + 1} preview`}/><button type="button" onClick={() => setListingFiles(files => files.filter((_, fileIndex) => fileIndex !== index))} aria-label={`Remove photo ${index + 1}`}><Icon name="close" size={14}/></button></div>)}</div>}<button className="modal-primary" disabled={busy}>{busy ? 'Publishing…' : editingListingId ? 'Save changes' : 'Publish listing'}</button></form><small className="form-footnote">{editingListingId ? 'Editing does not restart your shop subscription or extend its expiry date.' : 'New shops can publish immediately, subject to marketplace rules.'}</small></section></div>}
    {isAdminRoute && !authOpen && (!authReady || user?.role !== 'admin') && <section className="admin-access-gate" role="dialog" aria-modal="true" aria-labelledby="admin-access-title"><div className="admin-access-card"><div className="modal-brand-mark">t<span>.</span></div><span className="eyebrow">TRADR OPERATIONS</span><h1 id="admin-access-title">{!authReady ? 'Checking admin access.' : user ? 'Admin access required.' : 'Sign in to continue.'}</h1><p>{!authReady ? 'Verifying your secure sign-in session before opening the admin workspace.' : user ? 'This account does not have permission to access the admin workspace. Sign in with an authorized admin account.' : 'The admin workspace is restricted to authorized tradR administrators.'}</p>{authReady && (!user ? <button type="button" className="modal-primary" onClick={() => { setAuthMode('signin'); setAuthOpen(true) }}>Sign in</button> : <button type="button" className="modal-primary" onClick={() => void signOut()}>Sign out</button>)}<a href="https://tradrr.store/">Back to tradR marketplace </a></div></section>}
    {adminOpen && authReady && user?.role === 'admin' && db && <Suspense fallback={<div className="toast-message" role="status">Loading admin tools…</div>}><AdminPanel db={db} standalone={isAdminRoute} onClose={() => { window.location.href = 'https://tradrr.store/' }} /></Suspense>}
    {reportTarget && <div className="modal-backdrop" onMouseDown={e => { if (e.target === e.currentTarget && !reportBusy) setReportTarget(null) }}><section className="form-modal report-form-modal" role="dialog" aria-modal="true" aria-labelledby="report-heading"><button className="modal-close modal-back-button" onClick={() => !reportBusy && setReportTarget(null)} aria-label="Go back"></button><div className="modal-brand-mark">t<span>.</span></div><span className="eyebrow">BUYER SAFETY</span><h2 id="report-heading">Report a listing or seller.</h2><p>Your report goes to the tradR review team, not the seller. Only you and authorized administrators can access your report and evidence.</p><div className="reporting-seller"><span className="vendor-avatar">{reportTarget.vendorName[0]?.toUpperCase() || 'S'}</span><div><b>{reportTarget.vendorName}</b><small>{reportTarget.listingTitle ? `Listing: ${reportTarget.listingTitle}` : 'Seller report'}</small></div></div><form onSubmit={submitSellerReport}><label>What happened?<select value={reportReason} onChange={e => setReportReason(e.target.value as ReportReason)} required><option value="non_delivery">Seller did not deliver</option><option value="suspected_scam">Suspected scam or fraud</option><option value="misleading_listing">Misleading product or listing</option><option value="harassment">Harassment or abusive behaviour</option><option value="other">Other concern</option></select></label><label>Explain the situation<textarea value={reportDetails} onChange={e => setReportDetails(e.target.value)} required minLength={20} maxLength={3000} rows={5} placeholder="Include dates, what was promised, what you paid, and any relevant order-chat history."/><small className="field-hint">At least 20 characters. Be factual and include only information relevant to this report.</small></label><label>Evidence screenshots (up to 5)<input type="file" accept="image/jpeg,image/png,image/webp,image/avif" multiple onChange={e => { const files = Array.from(e.target.files ?? []); if (validateImageFiles(files, 5, 'evidence images')) setReportFiles(files); e.currentTarget.value = '' }}/><small className="field-hint">Optional but helpful: order-chat screenshots, receipts, payment confirmations or other relevant evidence. JPG, PNG, WEBP or AVIF, up to 5 MB each. Evidence is stored privately.</small></label>{reportPreviewUrls.length > 0 && <div className="upload-preview-grid">{reportPreviewUrls.map((url, index) => <div className="upload-preview-item" key={url}><img src={url} alt={`Evidence screenshot ${index + 1} preview`}/><button type="button" onClick={() => setReportFiles(files => files.filter((_, fileIndex) => fileIndex !== index))} aria-label={`Remove evidence ${index + 1}`}><Icon name="close" size={14}/></button></div>)}</div>}<button className="modal-primary" disabled={reportBusy}>{reportBusy ? 'Submitting report…' : 'Submit report securely'}</button></form><small className="form-footnote">Submitting a report does not automatically suspend a seller. Keep original messages and receipts in case the review team needs to verify details.</small></section></div>}

    {emailConfirmationLanding && <div className="confirmation-page" role="status" aria-labelledby="email-confirmation-title">
      <div className="confirmation-brand"><span className="brand-mark">t<span>.</span></span><span className="brand-word">tradR<span>.</span></span></div>
      <div className={`confirmation-icon ${!authReady || !confirmationCheckComplete ? 'checking' : emailConfirmationVerified ? 'success' : 'error'}`}>{!authReady || !confirmationCheckComplete ? <span className="confirmation-spinner"/> : emailConfirmationVerified ? <Icon name="check" size={30}/> : <Icon name="close" size={28}/>}</div>
      <span className="eyebrow">{!authReady || !confirmationCheckComplete ? 'VERIFYING EMAIL' : emailConfirmationVerified ? 'EMAIL CONFIRMED' : 'CONFIRMATION NOT COMPLETED'}</span>
      <h1 id="email-confirmation-title">{!authReady || !confirmationCheckComplete ? 'Checking your confirmation.' : emailConfirmationVerified ? 'You’re verified!' : 'This link could not be verified.'}</h1>
      <p>{!authReady || !confirmationCheckComplete ? 'Please wait while we securely verify the link with your account.' : emailConfirmationVerified ? (isErrandAppRoute() ? 'Your email address has been confirmed. Your Errand account is ready.' : isAdminAppRoute() ? 'Your email address has been confirmed. You can now continue to Admin.' : 'Your email address has been confirmed and your tradR account is ready.') : 'The confirmation link may have expired, already been used, or failed to complete. Enter your account email below and we’ll send a fresh link.'}</p>
      <div className="confirmation-detail"><span>WHAT’S NEXT?</span><strong>{!authReady || !confirmationCheckComplete ? 'Keep this page open while verification finishes.' : emailConfirmationVerified ? (isErrandAppRoute() ? 'Continue to Errand to complete your delivery-agent application.' : isAdminAppRoute() ? 'Continue to the Admin workspace.' : 'Continue to tradR and explore your campus marketplace.') : 'Use the email address you registered with. The new link will return you to this app.'}</strong></div>
      {!confirmationCheckComplete ? <button type="button" className="modal-primary" disabled>Verifying email… <span className="confirmation-spinner small"/></button> : emailConfirmationVerified ? <a className="modal-primary" href={isAdminAppRoute() ? 'https://admin.tradrr.store/' : isErrandAppRoute() ? 'https://errand.tradrr.store/' : 'https://tradrr.store/'}>{isAdminAppRoute() ? 'Continue to Admin' : isErrandAppRoute() ? 'Continue to Errand' : 'Continue to tradR'}</a> : <div className="confirmation-resend"><label htmlFor="confirmation-email">Account email address</label><input id="confirmation-email" type="email" autoComplete="email" placeholder="you@example.com" value={email} onChange={event => setEmail(event.target.value)}/><button type="button" className="modal-primary" disabled={resendBusy || resendCooldown > 0} onClick={() => void resendSignupConfirmation(email)}>{resendBusy ? 'Sending fresh link…' : resendCooldown > 0 ? `Try again in ${resendCooldown}s` : 'Send a fresh confirmation link'}</button>{authNotice && <small role="status">{authNotice}</small>}</div>}
    </div>}

    {paymentReturn && !authOpen && <div className="confirmation-page" role="dialog" aria-modal="true" aria-labelledby="payment-confirmation-title">
      <div className="confirmation-brand"><span className="brand-mark">t<span>.</span></span><span className="brand-word">tradR<span>.</span></span></div>
      <div className={`confirmation-icon ${paymentReturn.state}`}>{paymentReturn.state === 'succeeded' ? <Icon name="check" size={30}/> : paymentReturn.state === 'checking' ? <span className="confirmation-spinner"/> : paymentReturn.state === 'pending' ? <span className="confirmation-wait">…</span> : <Icon name="close" size={28}/>}</div>
      <span className="eyebrow">{paymentReturn.state === 'succeeded' ? 'PAYMENT CONFIRMED' : paymentReturn.state === 'checking' ? 'SECURE CHECK IN PROGRESS' : paymentReturn.state === 'pending' ? 'AWAITING CONFIRMATION' : paymentReturn.state === 'cancelled' ? 'CHECKOUT CANCELLED' : paymentReturn.state === 'failed' ? 'PAYMENT NOT COMPLETED' : 'PAYMENT STATUS UNAVAILABLE'}</span>
      <h1 id="payment-confirmation-title">{paymentReturn.state === 'succeeded' ? 'You’re all set.' : paymentReturn.state === 'checking' ? 'Checking your payment.' : paymentReturn.state === 'pending' ? 'Almost there.' : paymentReturn.state === 'cancelled' ? 'No worries.' : paymentReturn.state === 'failed' ? 'Payment didn’t go through.' : 'We couldn’t confirm it yet.'}</h1>
      <p>{paymentReturn.message || (paymentReturn.state === 'succeeded' ? paymentReturn.subscriptionType === 'shop_monthly' ? 'Your ₦500 shop subscription has been verified. Your whole shop is covered for one calendar month.' : 'Your ₦500 listing subscription has been verified.' : paymentReturn.state === 'checking' ? 'We’re checking the payment directly against our server records. Please keep this page open for a moment.' : 'We’re checking the payment status.')}</p>
      {paymentReturn.listingTitle && <div className="confirmation-detail"><span>LISTING</span><strong>{paymentReturn.listingTitle}</strong></div>}
      {paymentReturn.state === 'succeeded' && paymentReturn.expiresAt && <div className="confirmation-detail"><span>ACTIVE UNTIL</span><strong>{new Date(paymentReturn.expiresAt).toLocaleString('en-NG', { dateStyle: 'medium', timeStyle: 'short' })}</strong></div>}
      {paymentReturn.txRef && <small className="confirmation-reference">Reference ending · {paymentReturn.txRef.slice(-8)}</small>}
      <div className="confirmation-actions">
        {paymentReturn.state === 'checking' ? <button className="modal-primary" disabled>Checking securely… <span className="confirmation-spinner small"/></button> : paymentReturn.state === 'pending' || paymentReturn.state === 'cancelled' ? <button className="modal-primary" onClick={() => setPaymentRetry(value => value + 1)}>Check payment again</button> : paymentReturn.state === 'error' && paymentReturn.txRef ? <button className="modal-primary" onClick={() => setPaymentRetry(value => value + 1)}>Try checking again</button> : <button className="modal-primary" onClick={() => { setPaymentReturn(null); void openDashboard() }}>{paymentReturn.state === 'succeeded' ? 'Open My shop' : 'Return to My shop'}</button>}
        {paymentReturn.state === 'pending' || paymentReturn.state === 'cancelled' || paymentReturn.state === 'error' ? <button className="confirmation-secondary" onClick={() => { if (!user) { setAuthMode('signin'); setAuthOpen(true) } else { setPaymentReturn(null); void openDashboard() } }}>{user ? 'Open My shop' : 'Sign in to check payment'}</button> : <button className="confirmation-secondary" onClick={() => setPaymentReturn(null)}>Back to marketplace</button>}
      </div>
      <small className="form-footnote">A checkout redirect alone does not count as payment. tradR activates subscriptions only after server-side verification.</small>
    </div>}

    {confirmation && !paymentReturn && <div className="confirmation-page" role="dialog" aria-modal="true" aria-labelledby="general-confirmation-title">
      <div className="confirmation-brand"><span className="brand-mark">t<span>.</span></span><span className="brand-word">tradR<span>.</span></span></div>
      <div className={`confirmation-icon ${confirmation.kind}`}>{confirmation.kind === 'success' ? <Icon name="check" size={30}/> : confirmation.kind === 'info' ? <span className="confirmation-wait">i</span> : <Icon name="close" size={28}/>}</div>
      <span className="eyebrow">{confirmation.eyebrow}</span>
      <h1 id="general-confirmation-title">{confirmation.title}</h1>
      <p>{confirmation.message}</p>
      {confirmation.detail && <div className="confirmation-detail"><span>DETAILS</span><strong>{confirmation.detail}</strong></div>}
      <div className="confirmation-actions">
        <button className="modal-primary" onClick={() => { setConfirmation(null); if (confirmation.action === 'shop') void openDashboard() }}>{confirmation.primaryLabel}</button>
        <button className="confirmation-secondary" onClick={() => setConfirmation(null)}>{confirmation.secondaryLabel || 'Back to marketplace'}</button>
        {confirmation.canResendConfirmation && authNotice && <div className="auth-notice" role="status">{authNotice}</div>}
        {confirmation.canResendConfirmation && <button className="confirmation-secondary" disabled={resendBusy || resendCooldown > 0} onClick={() => void resendSignupConfirmation(confirmation.detail || email)}>{resendBusy ? 'Sending confirmation link…' : resendCooldown > 0 ? `Resend available in ${resendCooldown}s` : 'Resend confirmation email'}</button>}
      </div>
      <small className="form-footnote">Keep your account details safe and contact tradR support if something does not look right.</small>
    </div>}

    {payoutReminderOpen && <div className="modal-backdrop seller-payout-reminder-backdrop"><section className="form-modal seller-payout-reminder-modal" role="dialog" aria-modal="true" aria-labelledby="seller-payout-reminder-heading"><div className="seller-payout-reminder-icon"><Icon name="banknote" size={25}/></div><span className="eyebrow">{payoutReminderCheckFailed ? 'PAYOUT STATUS NEEDS CHECKING' : 'ACTION NEEDED FOR YOUR SHOP'}</span><h2 id="seller-payout-reminder-heading">{payoutReminderCheckFailed ? 'Check your payout details.' : 'Add your bank details.'}</h2><p>{payoutReminderCheckFailed ? 'We could not confirm your payout status just now. Open your seller payout settings to check your bank details. Your shop and listings are safe.' : 'Your shop is on tradR, but we still need a verified bank account to send your seller earnings. Add or update your details before your next order.'}</p>{!payoutReminderCheckFailed && <div className="seller-payout-reminder-note"><b>It only takes a moment.</b><span>Choose your bank and enter your 10-digit account number. Paystack verifies the account name, and your details stay private.</span></div>}<button type="button" className="modal-primary" onClick={() => { setPayoutReminderOpen(false); setFocusPayoutOnDashboard(true); void openDashboard() }}>Open payout settings</button><button type="button" className="confirmation-secondary" onClick={() => setPayoutReminderOpen(false)}>I’ll do this later</button><small className="form-footnote">Your shop and existing listings will remain unchanged. Checkout may be unavailable until payout details are verified.</small></section></div>}

    {pushPromptOpen && shouldShowPushPrompt && <div className="modal-backdrop push-onboarding-backdrop"><section className="form-modal push-onboarding-modal" role="dialog" aria-modal="true" aria-labelledby="push-onboarding-heading"><div className="modal-brand-mark">t<span>.</span></div><span className="eyebrow">{pushPromptAudience === 'admin' ? 'IMPORTANT FOR ADMINS' : pushPromptAudience === 'agent' ? 'IMPORTANT FOR DELIVERY AGENTS' : 'IMPORTANT FOR SELLERS'}</span><h2 id="push-onboarding-heading">{pushPromptAudience === 'admin' ? 'Stay ahead of marketplace activity.' : pushPromptAudience === 'agent' ? 'Never miss a delivery job.' : 'Stay on top of your shop.'}</h2><p>{pushPromptAudience === 'admin' ? 'Enable notifications for new orders, seller and agent applications, reports, withdrawal requests and important platform activity, even when the Admin app is closed.' : pushPromptAudience === 'agent' ? 'Enable notifications to hear about new delivery opportunities, job updates and important Errand account activity, even when Errand is closed.' : 'Enable notifications for new orders, payment updates, buyer messages and important shop activity, even when tradR. is closed.'}</p><div className="push-onboarding-points">{pushPromptAudience === 'admin' ? <><span>New seller and agent applications</span><span>Withdrawal and payment tasks</span><span>Reports, orders and platform alerts</span></> : pushPromptAudience === 'agent' ? <><span>New delivery opportunities</span><span>Job acceptance and pickup updates</span><span>Important Errand account alerts</span></> : <><span>New orders and payment updates</span><span>Buyer messages and delivery updates</span><span>Important shop activity</span></>}</div>{'Notification' in window && Notification.permission === 'denied' ? <><p className="push-permission-help">Notifications are currently blocked by your browser. Open your browser’s site settings for {window.location.hostname}, change Notifications to Allow, then return here.</p><button type="button" className="modal-primary" disabled={pushBusy} onClick={() => void enablePushNotifications()}>{pushBusy ? 'Checking…' : 'I’ve allowed notifications, check again'}</button><small className="form-footnote">You can enable notifications later if you change your mind.</small></> : <><button type="button" className="modal-primary" disabled={pushBusy} onClick={() => void enablePushNotifications()}>{pushBusy ? 'Connecting this device…' : 'Enable notifications'}</button><small className="form-footnote">Your browser will ask for permission. Choose Allow. You can enable notifications later if you change your mind.</small></>}<button type="button" className="confirmation-secondary" onClick={() => { setPushPromptDismissed(true); setPushPromptOpen(false) }}>Not now</button></section></div>}

    {toast && !paymentReturn && !confirmation && <div className="toast-message" role="status"><span><Icon name="check" size={17}/></span>{toast}<button onClick={() => setToast('')} aria-label="Dismiss"><Icon name="close" size={16}/></button></div>}
  </div>
}
