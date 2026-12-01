from pathlib import Path
import json
D=[]; N='#102A43'; L='#C8F169'; P='#F7F8F4'; W='#FFFFFF'; M='#697A85'; B='#DCE4DB'; S='#EDF2E7'; I='#172B3A'; PE='#F3E1D5'; BL='#DCEAF0'; LV='#EAE5F4'; GR='#DDECCF'
def frame(k,n,x,y,w=390,h=844,bg=P): D.append({'command':'frame.create','as':k,'params':{'name':n,'x':x,'y':y,'width':w,'height':h,'props':{'fill':bg,'cornerRadius':22,'clip':True}}})
def rect(p,n,x,y,w,h,fill=W,r=12,stroke=None):
 q={'fill':fill,'cornerRadius':r}
 if stroke:q.update({'stroke':stroke,'strokeWeight':1})
 D.append({'command':'node.create','params':{'type':'rectangle','name':n,'parent':{'$ref':p},'x':x,'y':y,'width':w,'height':h,'props':q}})
def ell(p,n,x,y,w,h,fill,stroke=None):
 q={'fill':fill,'cornerRadius':min(w,h)/2}
 if stroke:q.update({'stroke':stroke,'strokeWeight':1})
 D.append({'command':'node.create','params':{'type':'ellipse','name':n,'parent':{'$ref':p},'x':x,'y':y,'width':w,'height':h,'props':q}})
def txt(p,n,s,x,y,w,h,z=12,c=N,font='DM Sans',weight='Regular',align='left'):
 D.append({'command':'node.create','params':{'type':'text','name':n,'parent':{'$ref':p},'text':s,'x':x,'y':y,'width':w,'height':h,'props':{'fontFamily':font,'fontSize':z,'fontStyle':weight,'fill':c,'textAutoResize':'height','lineHeight':'120%','textAlign':align}}})
def pill(p,n,s,x,y,w,fill=S,c=N):
 rect(p,n+' bg',x,y,w,27,fill,14); txt(p,n,s,x+6,y+6,w-12,15,9,c,'DM Sans','Bold','center')
def btn(p,n,s,x,y,w,fill=L,c=N):
 rect(p,n+' bg',x,y,w,46,fill,12); txt(p,n,s,x+8,y+14,w-16,18,12,c,'DM Sans','Bold','center')
def brand(p):
 rect(p,'brand icon',20,20,30,30,N,9); txt(p,'brand t','t',28,21,15,27,23,W,'Manrope','Bold'); txt(p,'brand word','tradR.',60,24,95,22,20,N,'Manrope','Bold')
def field(p,n,label,value,y):
 txt(p,n+' label',label,20,y,350,15,9,M,'DM Sans','Bold'); rect(p,n+' field',20,y+20,350,44,W,10,B); txt(p,n+' value',value,33,y+33,320,17,11,M)
# Buyer auth
frame('buyer_auth','BUYER 07 · Sign in and create account',0,7000)
brand('buyer_auth'); pill('buyer_auth','community','LEAD CITY COMMUNITY',20,79,146,S,N)
txt('buyer_auth','auth title','Your campus,\none good find away.',20,126,350,68,25,N,'Manrope','Bold'); txt('buyer_auth','auth intro','Sign in to shop, save favourites and keep every order in one place.',20,207,340,36,11,M)
pill('buyer_auth','signin active','Sign in',20,273,82,N,W); pill('buyer_auth','signup tab','Create account',111,273,132,S,N)
field('buyer_auth','email','Email address','you@example.com',329); field('buyer_auth','password','Password','Enter your password',405)
txt('buyer_auth','forgot password','Forgot password?',230,486,140,16,9,N,'DM Sans','Bold','right'); btn('buyer_auth','sign in','Sign in securely',20,522,350,L,N)
rect('buyer_auth','auth divider',20,594,350,1,B,0); txt('buyer_auth','auth alternative','New to tradR.? Create your account with your LCU email and phone number.',20,620,350,38,10,M,'DM Sans','Regular','center'); btn('buyer_auth','create account','Create an account',20,681,350,N,W); txt('buyer_auth','auth privacy','By continuing, you agree to the tradR. community guidelines.',25,751,340,28,8,M,'DM Sans','Regular','center')
# Public shop
frame('buyer_shop','BUYER 08 · Public shop storefront',440,7000)
brand('buyer_shop'); rect('buyer_shop','shop cover',0,73,390,150,N,0); ell('buyer_shop','shop cover circle',267,89,105,105,L); txt('buyer_shop','shop cover glyph','✦',293,116,55,50,30,N,'Manrope','Bold','center')
ell('buyer_shop','shop avatar',20,183,72,72,PE,W); txt('buyer_shop','shop avatar letter','M',40,201,34,38,25,N,'Manrope','Bold','center')
txt('buyer_shop','shop title','Mira Finds',20,274,260,27,21,N,'Manrope','Bold'); pill('buyer_shop','shop verified','LCU SHOP',267,275,94,S,N); txt('buyer_shop','shop description','Everyday tech and useful finds for campus life.',20,310,350,17,10,M); txt('buyer_shop','shop stats','12 listings  ·  LCU seller',20,338,300,16,9,M)
rect('buyer_shop','shop search',20,373,350,42,W,11,B); txt('buyer_shop','shop search hint','⌕  Search this shop',34,386,310,16,10,M); pill('buyer_shop','shop all','All',20,432,54,N,W); pill('buyer_shop','shop tech','Tech',82,432,66); pill('buyer_shop','shop accessories','Accessories',156,432,112)
for i,(a,b,col,g) in enumerate([('Wireless earbuds','₦18,000',BL,'◉'),('Power bank','₦15,500',GR,'▰'),('Desk lamp','₦12,000',PE,'✦'),('USB-C hub','₦8,500',LV,'⌘')]):
 x=20+(i%2)*175; y=480+(i//2)*210; rect('buyer_shop','shop product '+str(i),x,y,165,195,W,13,B); rect('buyer_shop','shop product art '+str(i),x+7,y+7,151,110,col,10); txt('buyer_shop','shop product glyph '+str(i),g,x+53,y+38,60,45,27,N,'Manrope','Bold','center'); txt('buyer_shop','shop product name '+str(i),a,x+11,y+126,143,16,10,N,'DM Sans','Bold'); txt('buyer_shop','shop product price '+str(i),b,x+11,y+155,143,19,13,N,'Manrope','Bold')
# Saved and account
frame('buyer_saved','BUYER 09 · Saved items and account',880,7000)
brand('buyer_saved'); txt('buyer_saved','account title','Your space.',20,78,320,32,24,N,'Manrope','Bold'); txt('buyer_saved','account sub','Saved finds, orders and your details.',20,117,330,17,10,M)
rect('buyer_saved','profile card',20,160,350,78,N,14); ell('buyer_saved','profile avatar',34,176,46,46,L); txt('buyer_saved','profile initial','A',48,185,20,26,18,N,'Manrope','Bold','center'); txt('buyer_saved','profile name','Ada Oladipo',94,176,220,20,13,W,'DM Sans','Bold'); txt('buyer_saved','profile email','ada@leadcity.edu.ng',94,202,230,15,9,'#D9E5EA')
for i,(a,b,g) in enumerate([('My orders','Track purchases and handovers','▤'),('Saved items','Things you want to come back to','♡'),('My details','Name, phone and delivery addresses','◉'),('Notifications','Order and marketplace updates','◌'),('Help & support','Talk to the tradR. team','?')]):
 y=263+i*77; rect('buyer_saved','account row '+str(i),20,y,350,66,W,12,B); ell('buyer_saved','account icon bg '+str(i),32,y+16,34,34,S); txt('buyer_saved','account icon '+str(i),g,39,y+21,22,22,14,N,'DM Sans','Bold','center'); txt('buyer_saved','account row title '+str(i),a,80,y+13,240,17,11,N,'DM Sans','Bold'); txt('buyer_saved','account row detail '+str(i),b,80,y+36,255,15,9,M); txt('buyer_saved','account arrow '+str(i),'›',337,y+22,18,22,18,M,'DM Sans','Regular','center')
rect('buyer_saved','account logout',20,665,350,44,PE,11); txt('buyer_saved','account logout label','Sign out',20,679,350,17,10,'#9A4B42','DM Sans','Bold','center')
rect('buyer_saved','buyer nav',0,776,390,68,W,0,B)
for i,(g,a) in enumerate([('⌕','Explore'),('▢','Cart'),('♡','Saved'),('▤','Orders'),('◉','Account')]):
 x=10+i*76; txt('buyer_saved','nav icon '+str(i),g,x+19,785,35,23,17,N if a=='Account' else M,'DM Sans','Bold','center'); txt('buyer_saved','nav label '+str(i),a,x+3,812,68,14,9,N if a=='Account' else M,'DM Sans','Bold' if a=='Account' else 'Regular','center')
# Chat
frame('buyer_chat','BUYER 10 · Order chat',1320,7000)
brand('buyer_chat'); rect('buyer_chat','chat header',0,67,390,66,W,0,B); ell('buyer_chat','chat avatar',20,82,36,36,BL); txt('buyer_chat','chat avatar letter','M',30,91,18,20,13,N,'Manrope','Bold','center'); txt('buyer_chat','chat seller','Mira Finds',68,81,210,18,12,N,'DM Sans','Bold'); txt('buyer_chat','chat order','Order TR-2048',68,103,220,15,9,M)
pill('buyer_chat','chat order pill','ORDER CHAT',20,150,94,S,N); txt('buyer_chat','chat date','TODAY · 10:42 AM',130,156,200,15,8,M,'DM Sans','Bold','center')
rect('buyer_chat','system event',20,190,350,54,S,11); txt('buyer_chat','system event text','Mira Finds accepted your order.',34,208,320,17,10,N,'DM Sans','Bold','center')
rect('buyer_chat','seller bubble',20,269,275,67,W,14,B); txt('buyer_chat','seller message','Hi Ada! I’ve packed your earbuds. I’ll update you once they’re ready.',34,283,245,46,10,N)
txt('buyer_chat','seller time','10:48 AM',20,342,100,14,8,M)
rect('buyer_chat','buyer bubble',104,378,266,62,BL,14); txt('buyer_chat','buyer message','Thanks! I’m around Tedder Hall. Let me know when you’re close.',118,392,236,42,10,N)
txt('buyer_chat','buyer time','10:50 AM',288,445,82,14,8,M,'DM Sans','Regular','right')
rect('buyer_chat','delivery system event',20,477,350,68,S,11); txt('buyer_chat','delivery system title','Errand delivery assigned',34,489,320,17,10,N,'DM Sans','Bold'); txt('buyer_chat','delivery system sub','Tomi is on the way to your drop-off point.',34,512,320,15,9,M)
rect('buyer_chat','seller bubble 2',20,573,275,53,W,14,B); txt('buyer_chat','seller message 2','I’m nearby now. See you shortly!',34,589,245,20,10,N)
rect('buyer_chat','chat composer',20,680,350,50,W,15,B); txt('buyer_chat','chat placeholder','Message Mira Finds…',35,697,255,17,10,M); ell('buyer_chat','chat send',324,687,36,36,N); txt('buyer_chat','chat send arrow','↑',334,693,18,23,17,W,'DM Sans','Bold','center'); txt('buyer_chat','chat safety','Keep payments inside tradR. and never share passwords.',20,742,350,17,8,M,'DM Sans','Regular','center')
# Seller listing creation
frame('seller_create','SELLER 06 · Create or edit listing',1760,7000)
brand('seller_create'); txt('seller_create','listing eyebrow','SELLER STUDIO  /  NEW LISTING',20,75,300,15,9,M,'DM Sans','Bold'); txt('seller_create','listing title','Put something good\nout there.',20,102,350,58,23,N,'Manrope','Bold')
rect('seller_create','photo upload',20,181,350,130,S,14,B); ell('seller_create','photo plus',163,206,48,48,W); txt('seller_create','photo plus glyph','＋',174,212,26,31,23,N,'Manrope','Regular','center'); txt('seller_create','photo upload title','Add product photos',20,261,350,17,11,N,'DM Sans','Bold','center'); txt('seller_create','photo upload hint','Up to 4 clear photos · JPG, PNG or WEBP',20,284,350,15,8,M,'DM Sans','Regular','center')
field('seller_create','product name','Product name','e.g. Wireless earbuds',332); field('seller_create','product category','Category','Choose a category',408); field('seller_create','product price','Selling price (₦)','18000',484); field('seller_create','product reference','Original / reference price (optional)','24000',560); field('seller_create','product stock','Quantity available','8',636); btn('seller_create','publish listing','Save and publish listing',20,719,350,L,N)
# Seller payment setup
frame('seller_payment','SELLER 07 · Payout details setup',2200,7000)
brand('seller_payment'); pill('seller_payment','payment required','REQUIRED TO FINISH SHOP SETUP',20,75,210,'#FFF0D1','#795B18'); txt('seller_payment','payment title','Where should\nyour earnings go?',20,122,350,65,24,N,'Manrope','Bold'); txt('seller_payment','payment intro','Add your bank details once. They stay private and are only used for your withdrawals.',20,201,350,40,10,M)
field('seller_payment','bank','Bank','Select your bank',270); field('seller_payment','account number','Account number','10-digit account number',346); field('seller_payment','account name','Account name','Name on the account',422)
rect('seller_payment','bank privacy',20,506,350,74,S,12); txt('seller_payment','privacy title','Your payout details are protected.',34,520,320,17,11,N,'DM Sans','Bold'); txt('seller_payment','privacy detail','Only you and authorised admins can access these details.',34,544,320,15,9,M)
btn('seller_payment','save bank details','Save payment details',20,612,350,L,N); txt('seller_payment','payment hint','You can update these later in My Shop → Settings → Payment Details.',20,681,350,32,9,M,'DM Sans','Regular','center')
# Errand application status
frame('errand_status','ERRAND 05 · Application status',2640,7000)
brand('errand_status'); pill('errand_status','application badge','ERRAND APPLICATION',20,76,150,S,N); txt('errand_status','status title','You’re in the\nreview queue.',20,123,350,65,25,N,'Manrope','Bold'); txt('errand_status','status intro','We’ve received your details. The team will review your LCU proof and selfie before activating your agent account.',20,205,350,52,11,M)
rect('errand_status','status card',20,287,350,144,W,15,B); ell('errand_status','status icon',35,305,42,42,'#FFF0D1'); txt('errand_status','status icon glyph','◷',45,313,23,26,18,'#795B18','Manrope','Bold','center'); txt('errand_status','status label','PENDING REVIEW',91,306,240,18,11,N,'DM Sans','Bold'); txt('errand_status','status detail','Your application is waiting for an admin review.',91,333,245,34,10,M)
for i,(a,b) in enumerate([('Application submitted','Your details were received.'),('Documents checked','LCU ID and selfie are being reviewed.'),('Agent access','You’ll see available deliveries after approval.')]):
 y=470+i*68; ell('errand_status','status step dot '+str(i),24,y,22,22,L if i==0 else W,B); txt('errand_status','status step title '+str(i),a,62,y,270,18,11,N,'DM Sans','Bold'); txt('errand_status','status step desc '+str(i),b,62,y+23,290,16,9,M)
rect('errand_status','status help',20,694,350,52,S,11); txt('errand_status','status help text','Need help? Contact tradR. support.',34,711,320,17,10,N,'DM Sans','Bold','center')
# Admin orders and listing moderation
frame('admin_moderation','ADMIN 07 · Orders and listing moderation',0,8060,1440,1000,P)
rect('admin_moderation','sidebar',0,0,244,1000,N,0); txt('admin_moderation','brand text','tradR.',25,28,170,28,23,W,'Manrope','Bold'); txt('admin_moderation','sidebar label','OPERATIONS CONSOLE',25,78,190,15,9,'#B6C6CE','DM Sans','Bold')
for i,(lab,g) in enumerate([('Overview','◫'),('Orders','▤'),('Shops & listings','▦'),('Errand delivery','↗'),('Agent applications','◎'),('Finance & payouts','₦'),('Support cases','✉'),('Reports','◷')]):
 y=132+i*55
 if lab in ('Orders','Shops & listings'): rect('admin_moderation','active '+str(i),14,y-7,216,43,'#25445A',10); rect('admin_moderation','active bar '+str(i),14,y,3,29,L,2)
 txt('admin_moderation','nav glyph '+str(i),g,29,y,25,22,15,L if lab in ('Orders','Shops & listings') else '#C5D0D5','DM Sans','Bold'); txt('admin_moderation','nav label '+str(i),lab,64,y+3,158,18,11,W if lab in ('Orders','Shops & listings') else '#C5D0D5','DM Sans','Bold' if lab in ('Orders','Shops & listings') else 'Regular')
txt('admin_moderation','page eyebrow','MARKETPLACE  /  ORDERS & CONTENT',282,36,600,16,9,M,'DM Sans','Bold'); txt('admin_moderation','page title','Orders & listings',282,68,700,40,30,N,'Manrope','Bold'); txt('admin_moderation','page sub','Review marketplace activity and remove listings that breach community standards.',282,116,850,20,12,M)
for i,(v,l) in enumerate([('128','Orders this month'),('6','Open order issues'),('4','Listings flagged')]):
 x=282+i*272; rect('admin_moderation','stat '+str(i),x,165,248,84,W,14,B); txt('admin_moderation','stat value '+str(i),v,x+15,178,215,26,21,N,'Manrope','Bold'); txt('admin_moderation','stat label '+str(i),l,x+15,216,215,16,9,M)
rect('admin_moderation','moderation tabs',282,273,1118,54,W,12,B); pill('admin_moderation','orders tab','ORDERS',300,286,88,N,W); pill('admin_moderation','listings tab','LISTINGS',398,286,94,S,N); pill('admin_moderation','flagged tab','FLAGGED · 4',502,286,118,'#FFF0D1','#795B18')
rect('admin_moderation','moderation table',282,344,1118,570,W,14,B); txt('admin_moderation','table title','Flagged listings',304,364,300,22,16,N,'Manrope','Bold')
for i,(title,shop,reason) in enumerate([('Unverified branded bag','Tobi Stores','Possible counterfeit claim'),('Unsafe electrical item','Campus Plug','Restricted / unsafe listing'),('Misleading product photo','Mira Finds','Photo does not match description')]):
 y=412+i*145; rect('admin_moderation','listing row '+str(i),304,y,1070,125,P,12,B); rect('admin_moderation','listing thumb '+str(i),320,y+14,84,96,[PE,BL,LV][i],9); txt('admin_moderation','listing glyph '+str(i),['◈','⌁','✦'][i],345,y+39,35,35,23,N,'Manrope','Bold','center'); txt('admin_moderation','listing name '+str(i),title,425,y+17,400,18,12,N,'DM Sans','Bold'); txt('admin_moderation','listing shop '+str(i),shop+'  ·  '+reason,425,y+44,480,16,9,M); pill('admin_moderation','flag status '+str(i),'NEEDS REVIEW',1110,y+18,230,'#FFF0D1','#795B18'); txt('admin_moderation','listing actions '+str(i),'View listing     Remove listing',1020,y+81,330,17,9,N,'DM Sans','Bold','right')
# Admin support inbox
frame('admin_support','ADMIN 08 · Support inbox and case detail',1500,8060,1440,1000,P)
rect('admin_support','sidebar',0,0,244,1000,N,0); txt('admin_support','brand text','tradR.',25,28,170,28,23,W,'Manrope','Bold'); txt('admin_support','sidebar label','OPERATIONS CONSOLE',25,78,190,15,9,'#B6C6CE','DM Sans','Bold')
for i,(lab,g) in enumerate([('Overview','◫'),('Orders','▤'),('Shops & listings','▦'),('Errand delivery','↗'),('Agent applications','◎'),('Finance & payouts','₦'),('Support cases','✉'),('Reports','◷')]):
 y=132+i*55
 if lab=='Support cases': rect('admin_support','active nav',14,y-7,216,43,'#25445A',10); rect('admin_support','active bar',14,y,3,29,L,2)
 txt('admin_support','nav glyph '+str(i),g,29,y,25,22,15,L if lab=='Support cases' else '#C5D0D5','DM Sans','Bold'); txt('admin_support','nav label '+str(i),lab,64,y+3,158,18,11,W if lab=='Support cases' else '#C5D0D5','DM Sans','Bold' if lab=='Support cases' else 'Regular')
txt('admin_support','support eyebrow','CUSTOMER CARE  /  PRIVATE CASES',282,36,600,16,9,M,'DM Sans','Bold'); txt('admin_support','support title','Support inbox',282,68,700,40,30,N,'Manrope','Bold'); txt('admin_support','support sub','Review reported issues and order conversations with a complete audit trail.',282,116,850,20,12,M)
rect('admin_support','case list',282,165,410,755,W,15,B); txt('admin_support','case list title','Open cases  ·  4',302,185,340,22,16,N,'Manrope','Bold')
for i,(a,b,c) in enumerate([('Order not received','Ada · TR-2048','2 min ago'),('Seller not responding','Femi · TR-2042','24 min ago'),('Agent handover issue','Moyo · TR-2038','1 hr ago'),('Refund question','Tola · TR-2030','Yesterday')]):
 y=231+i*150
 if i==0: rect('admin_support','selected case',296,y-8,382,128,S,11)
 txt('admin_support','case subject '+str(i),a,312,y+4,340,18,11,N,'DM Sans','Bold'); txt('admin_support','case user '+str(i),b,312,y+32,340,16,9,M); txt('admin_support','case time '+str(i),c,312,y+58,340,15,8,M); pill('admin_support','case status '+str(i),'OPEN' if i<3 else 'WAITING',312,y+84,92,S,N)
rect('admin_support','case detail',716,165,684,755,W,15,B); pill('admin_support','case id','CASE #CS-1048',740,186,130,S,N); txt('admin_support','case heading','Order not received',740,228,500,26,19,N,'Manrope','Bold'); txt('admin_support','case meta','Ada Oladipo  ·  Order TR-2048  ·  Opened 10:42 AM',740,265,600,16,9,M)
rect('admin_support','case buyer msg',740,315,410,70,P,12); txt('admin_support','case buyer msg text','I have not received the order yet. The agent says they are nearby.',756,330,380,40,10,N); rect('admin_support','case seller msg',950,402,420,68,BL,12); txt('admin_support','case seller msg text','The item was handed to the delivery agent at 10:25 AM.',966,417,390,40,10,N)
rect('admin_support','case context',740,500,636,96,S,12); txt('admin_support','case context title','Order context',756,514,250,18,11,N,'DM Sans','Bold'); txt('admin_support','case context detail','Mira Finds · Wireless earbuds · Errand agent assigned\nCurrent status: Out for delivery',756,540,600,38,9,M)
txt('admin_support','reply label','INTERNAL NOTE / REPLY',740,627,350,15,9,N,'DM Sans','Bold'); rect('admin_support','reply input',740,651,636,100,P,11,B); txt('admin_support','reply placeholder','Write a reply or internal case note…',756,667,600,18,10,M); btn('admin_support','send reply','Send reply',740,777,150,L,N); btn('admin_support','resolve case','Resolve case',900,777,150,N,W)
Path('design/figcraft/tradR-ecosystem-flows.json').write_text(json.dumps(D,ensure_ascii=False,indent=2))
print('Added',sum(1 for c in D if c['command']=='frame.create'),'screens and',len(D),'commands')
