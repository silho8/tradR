import json
from pathlib import Path
C={'navy':'#102A43','lime':'#C8F169','paper':'#F7F8F4','white':'#FFFFFF','muted':'#697A85','line':'#DCE4DB','soft':'#EDF2E7','pale':'#E8EFE4','ink':'#172B3A','amber':'#F4C66A','red':'#D86C60','blue':'#DCEAF0','lav':'#EAE5F4','peach':'#F3E1D5','green':'#DDECCF'}
D=[]
def frame(key,name,x,y,w=390,h=844,bg=None):
    D.append({'command':'frame.create','as':key,'params':{'name':name,'x':x,'y':y,'width':w,'height':h,'props':{'fill':bg or C['paper'],'cornerRadius':24 if w<500 else 20,'clip':True}}})
def rect(p,n,x,y,w,h,fill=None,r=12,stroke=None,sw=1):
    props={'fill':fill or C['white'],'cornerRadius':r}
    if stroke: props.update({'stroke':stroke,'strokeWeight':sw})
    D.append({'command':'node.create','params':{'type':'rectangle','name':n,'parent':{'$ref':p},'x':x,'y':y,'width':w,'height':h,'props':props}})
def ellipse(p,n,x,y,w,h,fill,stroke=None):
    props={'fill':fill,'cornerRadius':min(w,h)/2}
    if stroke: props.update({'stroke':stroke,'strokeWeight':1})
    D.append({'command':'node.create','params':{'type':'ellipse','name':n,'parent':{'$ref':p},'x':x,'y':y,'width':w,'height':h,'props':props}})
def txt(p,n,s,x,y,w,h,size=12,color=None,font='DM Sans',weight='Regular',align='left'):
    D.append({'command':'node.create','params':{'type':'text','name':n,'parent':{'$ref':p},'text':s,'x':x,'y':y,'width':w,'height':h,'props':{'fontFamily':font,'fontSize':size,'fontStyle':weight,'fill':color or C['navy'],'textAutoResize':'height','lineHeight':'120%','textAlign':align}}})
def pill(p,n,s,x,y,w,fill=None,color=None):
    rect(p,n+' bg',x,y,w,28,fill or C['soft'],14)
    txt(p,n,s,x+9,y+7,w-18,15,9,color or C['navy'],'DM Sans','Bold','center')
def brand(p,x=20,y=22,dark=False):
    rect(p,'tradR mark',x,y,30,30,C['navy'],9)
    txt(p,'tradR monogram','t',x+7,y+1,17,27,24,C['white'],'Manrope','Bold')
    ellipse(p,'lime brand dot',x+20,y+20,5,5,C['lime'])
    txt(p,'tradR wordmark','tradR',x+39,y+2,70,24,20,C['navy'] if not dark else C['white'],'Manrope','Bold')
    txt(p,'tradR period','.',x+82,y+1,12,25,23,C['lime'],'Manrope','Bold')
def header(p,label='LEAD CITY UNIVERSITY',right='♡'):
    brand(p)
    txt(p,'campus label',label,145,31,170,14,8,C['muted'],'DM Sans','Bold','right')
    ellipse(p,'header action bg',340,22,32,32,C['white'],C['line'])
    txt(p,'header action',right,347,29,18,18,15,C['navy'],'DM Sans','Bold','center')
def bottom_nav(p,active='Explore',items=('Explore','Cart','Saved','Orders','Account')):
    rect(p,'bottom navigation',0,776,390,68,C['white'],0,C['line'])
    for i,item in enumerate(items):
        x=10+i*76
        col=C['navy'] if item==active else C['muted']
        if item==active: rect(p,'active nav marker',x+21,776,24,3,C['lime'],2)
        glyph={'Explore':'⌕','Cart':'▢','Saved':'♡','Orders':'▤','Account':'◉','Shop':'▦'} .get(item,'•')
        txt(p,item+' icon',glyph,x+20,785,34,24,18,col,'DM Sans','Bold','center')
        txt(p,item+' label',item,x+3,811,68,14,9,col,'DM Sans','Bold' if item==active else 'Regular','center')
def section(p,title,sub=None,y=0):
    txt(p,title+' heading',title,20,y,300,24,16,C['navy'],'Manrope','Bold')
    if sub: txt(p,title+' sub',sub,20,y+25,350,16,10,C['muted'])
def stat(p,name,value,caption,x,y,w=160,accent=None):
    rect(p,name+' card',x,y,w,83,C['white'],14,C['line'])
    if accent: rect(p,name+' accent',x,y,4,83,accent,2)
    txt(p,name+' value',value,x+13,y+13,w-24,28,21,C['navy'],'Manrope','Bold')
    txt(p,name+' label',caption,x+13,y+49,w-24,16,9,C['muted'])
def item(p,name,title,meta,price,x,y,w=165,color=None,glyph='✦'):
    rect(p,name+' card',x,y,w,206,C['white'],15,C['line'])
    rect(p,name+' visual',x+7,y+7,w-14,119,color or C['pale'],11)
    ellipse(p,name+' visual orbit',x+w/2-30,y+26,60,60,C['white'])
    txt(p,name+' product glyph',glyph,x+w/2-22,y+38,44,36,26,C['navy'],'DM Sans','Bold','center')
    txt(p,name+' title',title,x+11,y+135,w-22,18,11,C['navy'],'DM Sans','Bold')
    txt(p,name+' meta',meta,x+11,y+155,w-22,15,8,C['muted'])
    txt(p,name+' price',price,x+11,y+176,w-22,19,13,C['navy'],'Manrope','Bold')
    ellipse(p,name+' heart',x+w-30,y+13,20,20,C['white'])
    txt(p,name+' heart glyph','♡',x+w-28,y+13,16,18,12,C['navy'],'DM Sans','Bold','center')
def button(p,name,label,x,y,w,fill=None,color=None):
    rect(p,name+' button',x,y,w,46,fill or C['navy'],13)
    txt(p,name+' label',label,x+10,y+14,w-20,18,12,color or C['white'],'DM Sans','Bold','center')
def field(p,name,label,value,x,y,w=350):
    txt(p,name+' label',label,x,y,w,15,9,C['muted'],'DM Sans','Bold')
    rect(p,name+' input',x,y+19,w,42,C['white'],10,C['line'])
    txt(p,name+' value',value,x+12,y+31,w-24,17,11,C['navy'])
def row(p,name,title,detail,value,x,y,w=350,tag=None):
    rect(p,name+' row',x,y,w,64,C['white'],12,C['line'])
    txt(p,name+' title',title,x+13,y+11,w-130,17,11,C['navy'],'DM Sans','Bold')
    txt(p,name+' detail',detail,x+13,y+34,w-125,15,9,C['muted'])
    txt(p,name+' value',value,x+w-108,y+15,94,18,11,C['navy'],'DM Sans','Bold','right')
    if tag: pill(p,name+' tag',tag,x+w-103,y+38,90,C['soft'],C['navy'])

# BUYER APP: mobile-first, compact editorial discovery, campus-native cues
frame('buyer_home','BUYER 01 · Explore / home',0,0)
header('buyer_home')
pill('buyer_home','campus only','LCU COMMUNITY',20,68,112,C['soft'])
txt('buyer_home','home headline','Good finds.\nCloser than you think.',20,110,330,67,25,C['navy'],'Manrope','Bold')
rect('buyer_home','search bar',20,194,350,48,C['white'],14,C['line'])
txt('buyer_home','search icon','⌕',34,203,25,28,22,C['muted'],'DM Sans','Regular')
txt('buyer_home','search placeholder','Search finds, shops and services',65,211,270,18,11,C['muted'])
rect('buyer_home','campus feature',20,260,350,150,C['navy'],18)
pill('buyer_home','feature chip','MADE FOR CAMPUS',36,278,120,C['lime'],C['navy'])
txt('buyer_home','feature title','Your campus.\nYour marketplace.',36,316,190,54,21,C['white'],'Manrope','Bold')
rect('buyer_home','feature art panel',246,275,108,118,C['lime'],16)
ellipse('buyer_home','feature art circle',264,291,72,72,C['white'])
txt('buyer_home','feature art','✦',278,306,46,42,30,C['navy'],'Manrope','Bold','center')
txt('buyer_home','feature foot','Find it. Buy it. Get it.',36,382,190,15,9,'#D9E5EA')
section('buyer_home','Browse campus','The things people around you are selling.',432)
for i,(label,glyph,col) in enumerate([('Food','🥘',C['peach']),('Fashion','◈',C['lav']),('Tech','⌘',C['blue']),('Books','▤',C['green']),('Services','✳',C['soft'])]):
    x=20+i*72; rect('buyer_home',label+' category',x,487,62,67,col,14); txt('buyer_home',label+' glyph',glyph,x+14,497,34,30,20,C['navy'],'DM Sans','Bold','center'); txt('buyer_home',label+' label',label,x+1,531,60,15,9,C['navy'],'DM Sans','Bold','center')
section('buyer_home','Picked around LCU','Fresh listings from campus shops.',575)
item('buyer_home','product headphones','Wireless earbuds','Tech · Mira Finds','₦18,000',20,613,165,C['blue'],'◉')
item('buyer_home','product sneakers','Everyday sneakers','Fashion · Tobi Stores','₦24,500',195,613,165,C['peach'],'⌁')
bottom_nav('buyer_home')

frame('buyer_search','BUYER 02 · Search & categories',440,0)
header('buyer_search','DISCOVER AROUND LCU','⚙')
rect('buyer_search','search input',20,72,350,48,C['white'],14,C['line']); txt('buyer_search','search text','⌕  Search products, shops, services',34,86,310,20,11,C['muted'])
pill('buyer_search','all filter','All',20,136,54,C['navy'],C['white']); pill('buyer_search','food filter','Food',82,136,60); pill('buyer_search','fashion filter','Fashion',150,136,82); pill('buyer_search','services filter','Services',240,136,84)
section('buyer_search','Search results','24 finds matching “headphones”',187)
for i,(title,meta,price,col,glyph) in enumerate([('Wireless earbuds','Mira Finds · Tech','₦18,000',C['blue'],'◉'),('Studio headphones','Kola Gadgets · Tech','₦42,000',C['lav'],'◉'),('Bluetooth speaker','Campus Plug · Tech','₦26,500',C['green'],'◉'),('USB-C adapter','Mira Finds · Tech','₦6,500',C['peach'],'⌁')]):
    x=20+(i%2)*175; y=226+(i//2)*218; item('buyer_search','search item '+str(i),title,meta,price,x,y,165,col,glyph)
bottom_nav('buyer_search','Explore')

frame('buyer_detail','BUYER 03 · Product detail',880,0)
rect('buyer_detail','product image canvas',0,0,390,380,C['pale'],0)
brand('buyer_detail',20,22)
ellipse('buyer_detail','detail image halo',74,88,242,242,'#E0E9D9')
ellipse('buyer_detail','detail product body',126,142,138,138,C['navy'])
ellipse('buyer_detail','detail product highlight',160,171,70,70,C['lime'])
txt('buyer_detail','detail product glyph','◉',164,182,60,52,35,C['navy'],'Manrope','Bold','center')
rect('buyer_detail','detail info sheet',0,350,390,494,C['paper'],22)
pill('buyer_detail','detail category','TECH · MIRA FINDS',20,375,132,C['soft'])
txt('buyer_detail','detail title','Wireless earbuds',20,418,300,31,24,C['navy'],'Manrope','Bold')
txt('buyer_detail','detail seller','Sold by Mira Finds  ·  LCU verified shop',20,458,340,17,10,C['muted'])
txt('buyer_detail','detail price','₦18,000',20,492,170,34,25,C['navy'],'Manrope','Bold')
pill('buyer_detail','detail stock','IN STOCK',260,497,90,C['lime'],C['navy'])
section('buyer_detail','A little more about it','Clear product details and seller information.',550)
txt('buyer_detail','detail description','Comfortable everyday audio with a compact charging case. Message the seller after ordering if you need help with your purchase.',20,600,350,57,11,C['muted'])
rect('buyer_detail','seller trust row',20,672,350,47,C['white'],12,C['line']); txt('buyer_detail','seller trust','✓  LCU seller · Order support available',34,688,320,17,10,C['navy'],'DM Sans','Bold')
button('buyer_detail','add cart','Add to cart  ·  ₦18,000',20,735,350,C['lime'],C['navy'])

frame('buyer_cart','BUYER 04 · Cart & checkout',1320,0)
brand('buyer_cart',20,22)
txt('buyer_cart','cart kicker','YOUR PICKS',20,75,200,15,9,C['muted'],'DM Sans','Bold')
txt('buyer_cart','cart title','Ready when you are.',20,100,340,33,24,C['navy'],'Manrope','Bold')
rect('buyer_cart','shop group',20,150,350,48,C['navy'],12)
txt('buyer_cart','shop group name','MIRA FINDS',34,166,200,16,10,C['white'],'DM Sans','Bold')
txt('buyer_cart','shop group count','1 item',292,166,62,16,9,C['lime'],'DM Sans','Bold','right')
rect('buyer_cart','cart item',20,208,350,112,C['white'],14,C['line']); rect('buyer_cart','cart visual',32,220,82,88,C['blue'],10); txt('buyer_cart','cart visual glyph','◉',52,244,42,42,25,C['navy'],'Manrope','Bold','center'); txt('buyer_cart','cart item title','Wireless earbuds',126,223,210,18,12,C['navy'],'DM Sans','Bold'); txt('buyer_cart','cart item price','₦18,000',126,249,130,22,15,C['navy'],'Manrope','Bold'); txt('buyer_cart','cart quantity','−     1     +',126,282,120,17,10,C['muted'],'DM Sans','Bold')
section('buyer_cart','Delivery details','The seller chooses the delivery method when accepting.',344)
field('buyer_cart','buyer name','Your full name','Your name',20,388,350)
field('buyer_cart','buyer phone','Phone number','08012345678',20,464,350)
field('buyer_cart','buyer location','Delivery address (optional)','Hostel, block, room or campus landmark',20,540,350)
rect('buyer_cart','summary card',20,616,350,102,C['white'],14,C['line']); txt('buyer_cart','subtotal','Subtotal',34,631,180,16,10,C['muted']); txt('buyer_cart','subtotal value','₦18,000',270,631,85,16,10,C['navy'],'DM Sans','Bold','right'); txt('buyer_cart','delivery note','Delivery fee confirmed by seller',34,657,230,16,9,C['muted']); txt('buyer_cart','total','Order total',34,684,150,17,12,C['navy'],'DM Sans','Bold'); txt('buyer_cart','total value','₦18,000 + delivery',180,684,175,17,11,C['navy'],'DM Sans','Bold','right')
button('buyer_cart','checkout','Continue to secure payment',20,738,350,C['lime'],C['navy'])

frame('buyer_orders','BUYER 05 · Orders, tracking & handover',1760,0)
brand('buyer_orders',20,22)
txt('buyer_orders','orders kicker','YOUR ACTIVITY',20,73,220,15,9,C['muted'],'DM Sans','Bold')
txt('buyer_orders','orders title','Orders, in one place.',20,98,350,32,23,C['navy'],'Manrope','Bold')
pill('buyer_orders','active tab','Active · 1',20,147,88,C['navy'],C['white']); pill('buyer_orders','completed tab','Completed',116,147,96)
rect('buyer_orders','order status card',20,194,350,124,C['navy'],16)
pill('buyer_orders','order status','OUT FOR DELIVERY',36,210,126,C['lime'],C['navy'])
txt('buyer_orders','order product','Wireless earbuds',36,250,230,22,17,C['white'],'Manrope','Bold')
txt('buyer_orders','order number','TR-2048  ·  Mira Finds',36,279,240,17,10,'#D9E5EA')
txt('buyer_orders','order eta','On its way to your campus',36,299,260,15,9,C['lime'])
section('buyer_orders','Delivery progress','A clear timeline, without a verification code.',344)
for i,(t,s) in enumerate([('Order confirmed','Payment received'),('Seller packed your order','Ready for collection'),('Agent picked it up','Errand delivery in progress'),('Meet to hand over','Confirm names and order number')]):
    y=391+i*67; ellipse('buyer_orders','timeline dot '+str(i),25,y,18,18,C['lime'] if i<3 else C['white'],C['lime']); txt('buyer_orders','timeline title '+str(i),t,56,y,260,18,11,C['navy'],'DM Sans','Bold'); txt('buyer_orders','timeline sub '+str(i),s,56,y+22,290,15,9,C['muted'])
rect('buyer_orders','handover card',20,666,350,65,C['soft'],12); txt('buyer_orders','handover title','At handover',34,677,160,17,11,C['navy'],'DM Sans','Bold'); txt('buyer_orders','handover detail','Check each other’s name and order number.',34,700,310,16,9,C['muted'])
button('buyer_orders','confirm received','Confirm I received my order',20,742,350,C['lime'],C['navy'])

# SELLER APP: focused workspace with orders and money visible
frame('seller_home','SELLER 01 · My shop overview',0,930)
brand('seller_home',20,22)
txt('seller_home','seller eyebrow','SELLER STUDIO  /  MY SHOP',20,75,250,15,9,C['muted'],'DM Sans','Bold')
txt('seller_home','seller title','Your shop, in motion.',20,100,350,33,23,C['navy'],'Manrope','Bold')
rect('seller_home','shop identity',20,151,350,80,C['navy'],15); ellipse('seller_home','shop avatar',35,169,44,44,C['lime']); txt('seller_home','shop avatar glyph','M',47,179,22,23,17,C['navy'],'Manrope','Bold','center'); txt('seller_home','shop name','Mira Finds',91,168,190,19,13,C['white'],'DM Sans','Bold'); txt('seller_home','shop status','Your campus shop · Open',91,192,220,15,9,'#DCE8E7'); pill('seller_home','shop status pill','LIVE',300,178,54,C['lime'],C['navy'])
stat('seller_home','sales today','₦42,500','Sales this month',20,251,165,C['lime']); stat('seller_home','orders pending','04','Orders to review',195,251,175,C['amber'])
section('seller_home','Needs your attention','Your next best actions.',355)
row('seller_home','new order','New order · TR-2048','Wireless earbuds · 2 mins ago','₦18,000',20,394,350,'NEW')
row('seller_home','payout reminder','Add payment details','Set up where your earnings go','Required',20,469,350,'SET UP')
section('seller_home','Quick actions',None,560)
for i,(lab,glyph) in enumerate([('Add listing','＋'),('Manage orders','▤'),('Withdraw','↗')]):
    x=20+i*118; rect('seller_home',lab+' action',x,596,108,82,C['white'],13,C['line']); txt('seller_home',lab+' glyph',glyph,x+12,607,84,30,20,C['navy'],'DM Sans','Bold','center'); txt('seller_home',lab+' label',lab,x+6,646,96,17,9,C['navy'],'DM Sans','Bold','center')
section('seller_home','Recent orders','See what needs to move next.',704)
row('seller_home','recent order','TR-2047 · Wireless earbuds','Buyer: Ada · Awaiting handover','₦18,000',20,737,350,'ACTIVE')

frame('seller_listings','SELLER 02 · Listings management',440,930)
brand('seller_listings',20,22)
txt('seller_listings','listing eyebrow','SELLER STUDIO',20,75,200,15,9,C['muted'],'DM Sans','Bold')
txt('seller_listings','listing title','Your listings.',20,100,340,33,24,C['navy'],'Manrope','Bold')
rect('seller_listings','listing search',20,151,350,42,C['white'],12,C['line']); txt('seller_listings','listing search placeholder','⌕  Find a listing',34,163,290,17,10,C['muted'])
pill('seller_listings','all listing','All · 12',20,208,78,C['navy'],C['white']); pill('seller_listings','active listing','Active',105,208,70); pill('seller_listings','draft listing','Drafts',183,208,72)
for i,(t,m,price,col,st) in enumerate([('Wireless earbuds','Tech · 8 in stock','₦18,000',C['blue'],'LIVE'),('Vintage denim jacket','Fashion · 2 in stock','₦12,000',C['peach'],'LIVE'),('Lecture note bundle','Books · 0 in stock','₦3,500',C['lav'],'SOLD OUT')]):
    y=257+i*135; rect('seller_listings','listing row '+str(i),20,y,350,118,C['white'],14,C['line']); rect('seller_listings','listing image '+str(i),32,y+12,84,94,col,11); txt('seller_listings','listing glyph '+str(i),['◉','⌁','▤'][i],52,y+39,45,38,26,C['navy'],'Manrope','Bold','center'); txt('seller_listings','listing name '+str(i),t,129,y+16,215,18,12,C['navy'],'DM Sans','Bold'); txt('seller_listings','listing meta '+str(i),m,129,y+42,215,15,9,C['muted']); txt('seller_listings','listing price '+str(i),price,129,y+68,120,18,12,C['navy'],'Manrope','Bold'); pill('seller_listings','listing status '+str(i),st,270,y+78,72,C['soft'])
button('seller_listings','add listing','＋  Add a new listing',20,681,350,C['lime'],C['navy'])
txt('seller_listings','listing hint','Keep your stock and photos up to date.',20,741,350,16,9,C['muted'],'DM Sans','Regular','center')

frame('seller_order','SELLER 03 · Order acceptance & delivery choice',880,930)
brand('seller_order',20,22)
txt('seller_order','order eyebrow','NEW ORDER  /  TR-2048',20,76,250,15,9,C['muted'],'DM Sans','Bold')
txt('seller_order','order title','A new order came in.',20,102,350,33,23,C['navy'],'Manrope','Bold')
rect('seller_order','buyer card',20,153,350,75,C['white'],13,C['line']); ellipse('seller_order','buyer avatar',34,168,44,44,C['peach']); txt('seller_order','buyer avatar letter','A',47,179,18,22,15,C['navy'],'Manrope','Bold','center'); txt('seller_order','buyer name','Ada · Buyer',91,166,220,18,12,C['navy'],'DM Sans','Bold'); txt('seller_order','buyer meta','Placed 2 minutes ago · 1 item',91,190,230,16,9,C['muted'])
row('seller_order','ordered item','Wireless earbuds','Quantity 1 · In stock','₦18,000',20,245,350,'PAID')
section('seller_order','Choose how to deliver','This choice belongs to you, the seller.',333)
rect('seller_order','self delivery option',20,382,350,76,C['white'],14,C['line']); ellipse('seller_order','self radio',34,403,20,20,C['white'],C['navy']); txt('seller_order','self radio dot','',0,0,0,0,1); txt('seller_order','self title','I’ll deliver it myself',68,395,250,19,12,C['navy'],'DM Sans','Bold'); txt('seller_order','self detail','Arrange a handover directly with the buyer.',68,420,280,17,9,C['muted'])
rect('seller_order','errand option',20,469,350,88,C['soft'],14,C['lime'],2); ellipse('seller_order','errand radio',34,491,20,20,C['lime'],C['navy']); txt('seller_order','errand radio check','✓',38,493,12,14,10,C['navy'],'DM Sans','Bold','center'); txt('seller_order','errand title','Request tradR. Errand',68,482,250,19,12,C['navy'],'DM Sans','Bold'); txt('seller_order','errand detail','We’ll assign an approved campus delivery agent.\n₦1,000 delivery fee paid by seller.',68,507,280,33,9,C['muted'])
rect('seller_order','delivery note',20,573,350,50,C['white'],11,C['line']); txt('seller_order','delivery note text','The buyer does not choose the delivery method.',34,590,320,17,10,C['navy'],'DM Sans','Bold')
button('seller_order','accept order','Accept order & continue',20,648,350,C['lime'],C['navy'])
txt('seller_order','order decline','Need to decline? Contact tradR. Support.',20,711,350,16,9,C['muted'],'DM Sans','Regular','center')

frame('seller_money','SELLER 04 · Earnings & withdrawals',1320,930)
brand('seller_money',20,22)
txt('seller_money','money eyebrow','SELLER STUDIO  /  FINANCE',20,75,270,15,9,C['muted'],'DM Sans','Bold')
txt('seller_money','money title','Your earnings.',20,100,330,32,24,C['navy'],'Manrope','Bold')
rect('seller_money','available balance',20,151,350,132,C['navy'],16); txt('seller_money','available label','AVAILABLE TO WITHDRAW',37,170,250,15,9,C['lime'],'DM Sans','Bold'); txt('seller_money','available amount','₦126,400',37,199,280,39,30,C['white'],'Manrope','Bold'); txt('seller_money','available note','After completed orders and commission',37,247,290,16,9,'#D9E5EA')
stat('seller_money','pending balance','₦24,000','Pending withdrawals',20,302,165,C['amber']); stat('seller_money','paid total','₦382k','Paid to date',195,302,175,C['lime'])
button('seller_money','request withdrawal','Request a withdrawal',20,402,350,C['lime'],C['navy'])
section('seller_money','Payout destination','Your bank details stay private.',474)
rect('seller_money','bank card',20,515,350,78,C['white'],13,C['line']); txt('seller_money','bank name','Access Bank',36,531,180,18,12,C['navy'],'DM Sans','Bold'); txt('seller_money','bank details','Okikiola Y.  ·  •••• 4821',36,557,260,16,9,C['muted']); pill('seller_money','bank verified','VERIFIED',278,541,76,C['soft'])
section('seller_money','Withdrawal history','Every transfer is recorded.',616)
row('seller_money','withdrawal one','Bank transfer · 29 Nov','Ref: TR-88420','₦50,000',20,655,350,'PAID')
row('seller_money','withdrawal two','Withdrawal requested · Today','Awaiting admin review','₦24,000',20,728,350,'PENDING')

# ERRAND APP: dedicated agent workflow
frame('errand_apply','ERRAND 01 · Agent application',1760,930)
brand('errand_apply',20,22)
pill('errand_apply','errand badge','ERRAND · DELIVERY CREW',20,74,158,C['soft'])
txt('errand_apply','errand title','Move campus.\nEarn on your time.',20,118,340,66,25,C['navy'],'Manrope','Bold')
txt('errand_apply','errand intro','Join the approved LCU delivery network. Accept nearby jobs, deliver safely and track every naira you earn.',20,196,340,52,11,C['muted'])
rect('errand_apply','benefit strip',20,265,350,78,C['navy'],14); txt('errand_apply','benefit amount','₦1,000',35,278,110,28,22,C['lime'],'Manrope','Bold'); txt('errand_apply','benefit caption','Per completed campus delivery',35,309,220,16,9,C['white']); txt('errand_apply','benefit icon','↗',306,283,40,35,24,C['lime'],'Manrope','Bold','center')
section('errand_apply','Apply in a few steps','You’ll need your LCU student ID and a clear selfie.',371)
for i,(a,b) in enumerate([('Your details','Name and Nigerian WhatsApp number'),('Student proof','Upload your LCU ID card or portal screenshot'),('Selfie','A clear photo so we can verify it’s you')]):
    y=421+i*72; ellipse('errand_apply','step '+str(i),24,y,28,28,C['lime']); txt('errand_apply','step number '+str(i),str(i+1),32,y+6,12,16,11,C['navy'],'DM Sans','Bold','center'); txt('errand_apply','step title '+str(i),a,65,y,260,18,12,C['navy'],'DM Sans','Bold'); txt('errand_apply','step desc '+str(i),b,65,y+23,290,17,9,C['muted'])
rect('errand_apply','trust card',20,649,350,56,C['soft'],12); txt('errand_apply','trust title','Your documents are private.',34,661,300,17,11,C['navy'],'DM Sans','Bold'); txt('errand_apply','trust detail','Only the tradR. review team can access them.',34,683,300,14,9,C['muted'])
button('errand_apply','start application','Start my application',20,727,350,C['lime'],C['navy'])

frame('errand_jobs','ERRAND 02 · Agent dashboard & deliveries',0,1860)
brand('errand_jobs',20,22)
txt('errand_jobs','agent greeting','GOOD AFTERNOON, OKIK',20,76,250,14,9,C['muted'],'DM Sans','Bold')
txt('errand_jobs','agent title','Ready for the next run?',20,100,350,30,22,C['navy'],'Manrope','Bold')
rect('errand_jobs','online status',20,151,350,52,C['soft'],13); ellipse('errand_jobs','online dot',34,168,16,16,C['lime']); txt('errand_jobs','online text','You’re online for campus deliveries',60,167,260,18,11,C['navy'],'DM Sans','Bold'); txt('errand_jobs','online toggle','ON',320,168,30,15,9,C['navy'],'DM Sans','Bold','right')
stat('errand_jobs','today earnings','₦6,000','Earned today',20,219,165,C['lime']); stat('errand_jobs','available earnings','₦18,500','Available balance',195,219,175,C['blue'])
section('errand_jobs','Your next delivery','Accept a job when you’re ready.',326)
rect('errand_jobs','job card',20,365,350,171,C['white'],15,C['line']); pill('errand_jobs','job status','NEW JOB',34,379,72,C['lime']); txt('errand_jobs','job amount','₦1,000',262,379,92,24,17,C['navy'],'Manrope','Bold','right'); txt('errand_jobs','job order','Order TR-2048',34,419,220,20,14,C['navy'],'Manrope','Bold'); txt('errand_jobs','job pickup','PICK UP  ·  Mira Finds, LCU',34,451,290,16,9,C['muted'],'DM Sans','Bold'); txt('errand_jobs','job drop','DROP OFF  ·  Tedder Hall, Block B',34,475,300,16,9,C['muted'],'DM Sans','Bold'); button('errand_jobs','accept job','Accept delivery',34,498,150,C['navy'],C['white']); txt('errand_jobs','decline job','Not now',210,512,100,16,9,C['muted'],'DM Sans','Bold','center')
section('errand_jobs','Active deliveries','Keep each handover clear and simple.',562)
row('errand_jobs','active delivery','TR-2047 · Picked up','Deliver to Queens Hall','₦1,000',20,600,350,'IN PROGRESS')
row('errand_jobs','completed delivery','TR-2045 · Completed','Buyer confirmed handover','₦1,000',20,674,350,'DONE')
button('errand_jobs','earnings shortcut','View earnings & withdrawals',20,752,350,C['lime'],C['navy'])

frame('errand_task','ERRAND 03 · Delivery task & handover',440,1860)
brand('errand_task',20,22)
txt('errand_task','task eyebrow','ACTIVE DELIVERY  /  TR-2048',20,76,260,15,9,C['muted'],'DM Sans','Bold')
txt('errand_task','task title','One smooth handover.',20,102,350,32,23,C['navy'],'Manrope','Bold')
rect('errand_task','route card',20,153,350,170,C['navy'],16); txt('errand_task','pickup label','PICK UP FROM',36,170,200,15,9,C['lime'],'DM Sans','Bold'); txt('errand_task','pickup place','Mira Finds',36,192,280,22,16,C['white'],'Manrope','Bold'); txt('errand_task','pickup detail','Student Centre · Shop 04',36,218,280,16,9,'#D9E5EA'); rect('errand_task','route divider',36,246,318,1,'#536A7C',0); txt('errand_task','drop label','DELIVER TO',36,262,200,15,9,C['lime'],'DM Sans','Bold'); txt('errand_task','drop place','Tedder Hall · Block B',36,284,280,21,15,C['white'],'Manrope','Bold'); txt('errand_task','drop detail','Buyer: Ada · +234 90•• ••• 812',36,309,280,15,9,'#D9E5EA')
section('errand_task','Delivery checklist','Follow the steps in order.',348)
for i,(a,b) in enumerate([('Confirm pickup','Check the order number with the seller.'),('On your way','Keep the buyer updated in the order chat.'),('Meet the buyer','Confirm each other’s name and order number.')]):
    y=391+i*70; rect('errand_task','task step '+str(i),20,y,350,60,C['white'],12,C['line']); ellipse('errand_task','task step dot '+str(i),33,y+17,25,25,C['lime'] if i<2 else C['soft']); txt('errand_task','task step check '+str(i),'✓' if i<2 else '3',39,y+22,14,16,10,C['navy'],'DM Sans','Bold','center'); txt('errand_task','task step title '+str(i),a,72,y+10,270,17,11,C['navy'],'DM Sans','Bold'); txt('errand_task','task step detail '+str(i),b,72,y+33,280,15,9,C['muted'])
rect('errand_task','handover confirmation',20,617,350,76,C['soft'],12); txt('errand_task','handover heading','Handover confirmation',34,630,280,17,11,C['navy'],'DM Sans','Bold'); txt('errand_task','handover text','No codes. Match names and order number together.',34,654,315,16,9,C['muted'])
button('errand_task','mark delivered','Confirm handover complete',20,711,350,C['lime'],C['navy'])

frame('errand_money','ERRAND 04 · Agent earnings & withdrawals',880,1860)
brand('errand_money',20,22)
txt('errand_money','earnings eyebrow','ERRAND  /  YOUR MONEY',20,76,250,15,9,C['muted'],'DM Sans','Bold')
txt('errand_money','earnings title','Your work adds up.',20,102,340,32,23,C['navy'],'Manrope','Bold')
rect('errand_money','agent balance card',20,153,350,132,C['navy'],16); txt('errand_money','agent available label','AVAILABLE TO WITHDRAW',36,171,250,15,9,C['lime'],'DM Sans','Bold'); txt('errand_money','agent available value','₦18,500',36,199,260,38,30,C['white'],'Manrope','Bold'); txt('errand_money','agent available caption','From completed campus deliveries',36,247,290,16,9,'#D9E5EA')
stat('errand_money','agent pending','₦2,000','Pending withdrawal',20,302,165,C['amber']); stat('errand_money','agent total','₦36,000','Lifetime earnings',195,302,175,C['lime'])
button('errand_money','agent withdraw','Request withdrawal',20,402,350,C['lime'],C['navy'])
section('errand_money','Payout account','Change bank details securely.',473)
rect('errand_money','agent bank',20,514,350,74,C['white'],13,C['line']); txt('errand_money','agent bank name','Access Bank',35,529,190,18,12,C['navy'],'DM Sans','Bold'); txt('errand_money','agent bank account','•••• 4821  ·  Okikiola Y.',35,554,260,16,9,C['muted']); pill('errand_money','agent bank verified','SAVED',289,537,65,C['soft'])
section('errand_money','Recent activity','Payouts and earnings, all traceable.',611)
row('errand_money','agent activity 1','Delivery · TR-2048','Completed today','+₦1,000',20,650,350,'EARNED')
row('errand_money','agent activity 2','Withdrawal request','Awaiting admin transfer','₦2,000',20,724,350,'PENDING')

# ADMIN: operational command centre, dense but clear
frame('admin_overview','ADMIN 01 · Operations overview',0,2790,1440,1000,C['paper'])
rect('admin_overview','admin sidebar',0,0,244,1000,C['navy'],0)
brand('admin_overview',25,24,True)
txt('admin_overview','admin sidebar label','OPERATIONS CONSOLE',25,78,190,15,9,'#B6C6CE','DM Sans','Bold')
for i,(lab,g) in enumerate([('Overview','◫'),('Orders','▤'),('Shops & listings','▦'),('Errand delivery','↗'),('Agent applications','◎'),('Finance & payouts','₦'),('Support cases','✉'),('Reports','◷')]):
    y=132+i*55
    if lab=='Overview': rect('admin_overview','admin active nav',14,y-7,216,43,'#25445A',10); rect('admin_overview','admin active bar',14,y,3,29,C['lime'],2)
    txt('admin_overview','admin nav glyph '+str(i),g,29,y,25,22,15,C['lime'] if lab=='Overview' else '#C5D0D5','DM Sans','Bold')
    txt('admin_overview','admin nav label '+str(i),lab,64,y+3,158,18,11,C['white'] if lab=='Overview' else '#C5D0D5','DM Sans','Bold' if lab=='Overview' else 'Regular')
rect('admin_overview','admin sidebar footer',16,905,212,70,'#19374F',12); txt('admin_overview','admin profile','Admin workspace',30,921,175,18,11,C['white'],'DM Sans','Bold'); txt('admin_overview','admin profile meta','tradR. · Lead City',30,945,175,15,9,'#B6C6CE')
txt('admin_overview','admin page eyebrow','TUESDAY, 01 DECEMBER 2026  /  LEAD CITY',282,36,600,16,9,C['muted'],'DM Sans','Bold')
txt('admin_overview','admin page title','Operations overview',282,68,700,40,30,C['navy'],'Manrope','Bold')
txt('admin_overview','admin page sub','A live view of marketplace activity, delivery and money movement.',282,116,800,20,12,C['muted'])
rect('admin_overview','admin top action',1240,34,160,42,C['lime'],11); txt('admin_overview','admin top action label','Export report  ↓',1250,47,140,18,11,C['navy'],'DM Sans','Bold','center')
for i,(v,l) in enumerate([('₦2.84m','Gross order value'),('128','Orders this month'),('24','Active shops'),('7','Agent applications')]):
    x=282+i*272; stat('admin_overview','admin stat '+str(i),v,l,x,165,248,C['lime'] if i in (0,2) else C['blue'])
rect('admin_overview','admin activity panel',282,273,740,300,C['white'],16,C['line']); txt('admin_overview','admin activity title','Marketplace activity',304,294,330,22,16,C['navy'],'Manrope','Bold'); txt('admin_overview','admin activity sub','Orders and completed sales · Last 30 days',304,322,430,16,10,C['muted'])
# chart bars
for i,h in enumerate([74,96,82,124,104,148,135,174,158,193,166,218]):
    x=314+i*53; rect('admin_overview','chart bar '+str(i),x,536-h,25,h,C['lime'] if i==11 else C['soft'],6); txt('admin_overview','chart month '+str(i),['1','3','5','7','9','11','13','15','17','19','21','23'][i],x-4,544,34,14,8,C['muted'],'DM Sans','Regular','center')
rect('admin_overview','admin queue panel',1040,273,360,300,C['white'],16,C['line']); txt('admin_overview','admin queue title','Needs attention',1060,294,260,22,16,C['navy'],'Manrope','Bold')
for i,(a,b,c) in enumerate([('Agent applications','3 waiting','Review'),('Unpaid withdrawals','2 requests','Open'),('Open support cases','1 case','View'),('Unassigned deliveries','4 orders','Assign')]):
    y=340+i*54; txt('admin_overview','queue title '+str(i),a,1060,y,205,16,10,C['navy'],'DM Sans','Bold'); txt('admin_overview','queue detail '+str(i),b,1060,y+20,150,14,9,C['muted']); pill('admin_overview','queue action '+str(i),c,1300,y+6,76,C['soft'])
rect('admin_overview','admin recent panel',282,594,1118,348,C['white'],16,C['line']); txt('admin_overview','recent heading','Recent orders',304,616,300,22,16,C['navy'],'Manrope','Bold'); txt('admin_overview','recent see','View all orders  →',1220,619,155,16,10,C['navy'],'DM Sans','Bold','right')
for i,(a,b,c,d) in enumerate([('TR-2051','Wireless earbuds · Mira Finds','Ada · 10:42','PAID'),('TR-2050','Denim jacket · Tobi Stores','Femi · 10:31','IN DELIVERY'),('TR-2049','Study bundle · Campus Notes','Moyo · 09:58','COMPLETED'),('TR-2048','Wireless earbuds · Mira Finds','Ada · 09:41','OUT FOR DELIVERY')]):
    y=662+i*65; txt('admin_overview','recent order '+str(i),a,304,y,100,17,11,C['navy'],'DM Sans','Bold'); txt('admin_overview','recent product '+str(i),b,430,y,430,17,10,C['navy']); txt('admin_overview','recent buyer '+str(i),c,875,y,200,17,9,C['muted']); pill('admin_overview','recent status '+str(i),d,1194,y-3,180,C['soft'])

frame('admin_agents','ADMIN 02 · Delivery agents & applications',0,3830,1440,1000,C['paper'])
rect('admin_agents','agent sidebar',0,0,244,1000,C['navy'],0); brand('admin_agents',25,24,True); txt('admin_agents','agent sidebar label','OPERATIONS CONSOLE',25,78,190,15,9,'#B6C6CE','DM Sans','Bold')
for i,(lab,g) in enumerate([('Overview','◫'),('Orders','▤'),('Shops & listings','▦'),('Errand delivery','↗'),('Agent applications','◎'),('Finance & payouts','₦'),('Support cases','✉'),('Reports','◷')]):
    y=132+i*55
    if lab=='Agent applications': rect('admin_agents','active nav',14,y-7,216,43,'#25445A',10); rect('admin_agents','active bar',14,y,3,29,C['lime'],2)
    txt('admin_agents','nav glyph '+str(i),g,29,y,25,22,15,C['lime'] if lab=='Agent applications' else '#C5D0D5','DM Sans','Bold'); txt('admin_agents','nav label '+str(i),lab,64,y+3,158,18,11,C['white'] if lab=='Agent applications' else '#C5D0D5','DM Sans','Bold' if lab=='Agent applications' else 'Regular')
txt('admin_agents','agent eyebrow','ERRAND OPERATIONS  /  VERIFICATION',282,36,600,16,9,C['muted'],'DM Sans','Bold'); txt('admin_agents','agent title','Delivery agents',282,68,700,40,30,C['navy'],'Manrope','Bold'); txt('admin_agents','agent sub','Review LCU student proof, approve access and manage the delivery network.',282,116,850,20,12,C['muted'])
for i,(v,l) in enumerate([('3','Pending applications'),('12','Approved agents'),('2','On active deliveries')]): stat('admin_agents','agent stat '+str(i),v,l,282+i*272,165,248,C['lime'])
rect('admin_agents','applications panel',282,273,1118,650,C['white'],16,C['line']); txt('admin_agents','applications heading','Applications awaiting review',304,295,480,24,17,C['navy'],'Manrope','Bold'); pill('admin_agents','pending filter','PENDING · 3',1240,292,136,C['soft'])
for i,(nm,mat,phone) in enumerate([('Tomi Ade','LCU / 300 Level · Biology','+234 80•• ••• 219'),('David Ojo','LCU / 200 Level · Computer Science','+234 81•• ••• 842'),('Mary Akin','LCU / 400 Level · Microbiology','+234 90•• ••• 107')]):
    y=348+i*184; rect('admin_agents','applicant row '+str(i),304,y,1070,164,C['paper'],13,C['line']); ellipse('admin_agents','applicant avatar '+str(i),322,y+18,48,48,[C['peach'],C['blue'],C['lav']][i]); txt('admin_agents','applicant initial '+str(i),nm[0],336,y+29,20,22,15,C['navy'],'Manrope','Bold','center'); txt('admin_agents','applicant name '+str(i),nm,386,y+19,300,20,13,C['navy'],'DM Sans','Bold'); txt('admin_agents','applicant meta '+str(i),mat,386,y+46,360,16,9,C['muted']); txt('admin_agents','applicant phone '+str(i),phone,386,y+72,250,16,9,C['muted']);
    rect('admin_agents','student id proof '+str(i),700,y+16,170,82,C['white'],10,C['line']); txt('admin_agents','id proof label '+str(i),'LCU STUDENT ID',712,y+28,145,14,8,C['muted'],'DM Sans','Bold'); rect('admin_agents','id proof art '+str(i),712,y+50,145,36,[C['blue'],C['peach'],C['green']][i],5); rect('admin_agents','selfie proof '+str(i),884,y+16,72,82,[C['peach'],C['blue'],C['lav']][i],10); ellipse('admin_agents','selfie face '+str(i),906,y+30,28,28,C['white']);
    pill('admin_agents','application status '+str(i),'AWAITING REVIEW',1130,y+20,220,C['soft']); button('admin_agents','approve '+str(i),'Approve',1000,y+94,100,C['lime'],C['navy']); button('admin_agents','reject '+str(i),'Reject',1110,y+94,90,C['white'],C['red']); txt('admin_agents','documents hint '+str(i),'View both documents before approval',1210,y+109,150,28,8,C['muted'])

frame('admin_delivery','ADMIN 03 · Delivery operations',440,3830,1440,1000,C['paper'])
rect('admin_delivery','delivery sidebar',0,0,244,1000,C['navy'],0); brand('admin_delivery',25,24,True); txt('admin_delivery','delivery sidebar label','OPERATIONS CONSOLE',25,78,190,15,9,'#B6C6CE','DM Sans','Bold')
for i,(lab,g) in enumerate([('Overview','◫'),('Orders','▤'),('Shops & listings','▦'),('Errand delivery','↗'),('Agent applications','◎'),('Finance & payouts','₦'),('Support cases','✉'),('Reports','◷')]):
    y=132+i*55
    if lab=='Errand delivery': rect('admin_delivery','active nav',14,y-7,216,43,'#25445A',10); rect('admin_delivery','active bar',14,y,3,29,C['lime'],2)
    txt('admin_delivery','nav glyph '+str(i),g,29,y,25,22,15,C['lime'] if lab=='Errand delivery' else '#C5D0D5','DM Sans','Bold'); txt('admin_delivery','nav label '+str(i),lab,64,y+3,158,18,11,C['white'] if lab=='Errand delivery' else '#C5D0D5','DM Sans','Bold' if lab=='Errand delivery' else 'Regular')
txt('admin_delivery','delivery eyebrow','ERRAND OPERATIONS  /  LIVE QUEUE',282,36,600,16,9,C['muted'],'DM Sans','Bold'); txt('admin_delivery','delivery title','Delivery operations',282,68,700,40,30,C['navy'],'Manrope','Bold'); txt('admin_delivery','delivery sub','See every handoff, assignment and delivery exception in one workspace.',282,116,850,20,12,C['muted'])
for i,(v,l) in enumerate([('4','Awaiting assignment'),('6','In progress'),('18','Completed today')]): stat('admin_delivery','delivery stat '+str(i),v,l,282+i*272,165,248,C['lime'])
rect('admin_delivery','delivery queue panel',282,273,1118,650,C['white'],16,C['line']); txt('admin_delivery','delivery queue title','Active delivery queue',304,294,400,24,17,C['navy'],'Manrope','Bold'); pill('admin_delivery','delivery filter','ALL ACTIVE',1240,292,136,C['soft'])
for i,(ordr,shop,buyer,agent,status) in enumerate([('TR-2048','Mira Finds','Ada · Tedder Hall','Unassigned','NEEDS ASSIGNMENT'),('TR-2047','Tobi Stores','Femi · Queens Hall','Tomi Ade','PICKED UP'),('TR-2046','Campus Notes','Moyo · SUB','David Ojo','ON THE WAY')]):
    y=347+i*174; rect('admin_delivery','delivery row '+str(i),304,y,1070,151,C['paper'],13,C['line']); txt('admin_delivery','delivery order '+str(i),ordr,322,y+17,110,19,13,C['navy'],'Manrope','Bold'); txt('admin_delivery','delivery shop '+str(i),shop+'  ·  '+buyer,322,y+45,390,16,10,C['muted']); txt('admin_delivery','delivery agent '+str(i),'AGENT  ·  '+agent,322,y+76,330,16,9,C['navy'],'DM Sans','Bold'); pill('admin_delivery','delivery status '+str(i),status,1030,y+17,320,C['soft']);
    if i==0: rect('admin_delivery','assign select',720,y+68,245,39,C['white'],9,C['line']); txt('admin_delivery','assign placeholder','Choose approved agent  ▾',733,y+80,215,16,10,C['muted']); button('admin_delivery','assign button','Assign agent',980,y+65,120,C['lime'],C['navy'])
    else: txt('admin_delivery','delivery note '+str(i),'Updated '+['','10:32 AM','10:18 AM'][i],720,y+79,260,16,9,C['muted'])

frame('admin_finance','ADMIN 04 · Finance & withdrawal control',880,3830,1440,1000,C['paper'])
rect('admin_finance','finance sidebar',0,0,244,1000,C['navy'],0); brand('admin_finance',25,24,True); txt('admin_finance','finance sidebar label','OPERATIONS CONSOLE',25,78,190,15,9,'#B6C6CE','DM Sans','Bold')
for i,(lab,g) in enumerate([('Overview','◫'),('Orders','▤'),('Shops & listings','▦'),('Errand delivery','↗'),('Agent applications','◎'),('Finance & payouts','₦'),('Support cases','✉'),('Reports','◷')]):
    y=132+i*55
    if lab=='Finance & payouts': rect('admin_finance','active nav',14,y-7,216,43,'#25445A',10); rect('admin_finance','active bar',14,y,3,29,C['lime'],2)
    txt('admin_finance','nav glyph '+str(i),g,29,y,25,22,15,C['lime'] if lab=='Finance & payouts' else '#C5D0D5','DM Sans','Bold'); txt('admin_finance','nav label '+str(i),lab,64,y+3,158,18,11,C['white'] if lab=='Finance & payouts' else '#C5D0D5','DM Sans','Bold' if lab=='Finance & payouts' else 'Regular')
txt('admin_finance','finance eyebrow','FINANCE  /  MANUAL PAYOUTS',282,36,600,16,9,C['muted'],'DM Sans','Bold'); txt('admin_finance','finance title','Money, reconciled.',282,68,700,40,30,C['navy'],'Manrope','Bold'); txt('admin_finance','finance sub','Review seller and agent requests, transfer manually and record every reference.',282,116,900,20,12,C['muted'])
for i,(v,l) in enumerate([('₦146,400','Awaiting payout'),('5','Open requests'),('₦820k','Paid this month')]): stat('admin_finance','finance stat '+str(i),v,l,282+i*272,165,248,C['lime'])
rect('admin_finance','withdrawals panel',282,273,1118,650,C['white'],16,C['line']); txt('admin_finance','withdrawals title','Withdrawal requests',304,295,400,24,17,C['navy'],'Manrope','Bold'); pill('admin_finance','withdrawals filter','UNPAID · 5',1240,292,136,C['soft'])
for i,(name,kind,bank,amount,status) in enumerate([('Mira Finds','Seller withdrawal','Access Bank · •••• 4821','₦50,000','REQUESTED'),('Tomi Ade','Errand agent withdrawal','GTBank · •••• 1004','₦24,000','APPROVED'),('Tobi Stores','Seller withdrawal','UBA · •••• 2240','₦72,400','REQUESTED')]):
    y=348+i*166; rect('admin_finance','withdrawal row '+str(i),304,y,1070,145,C['paper'],13,C['line']); txt('admin_finance','withdrawal person '+str(i),name,322,y+15,280,19,13,C['navy'],'DM Sans','Bold'); txt('admin_finance','withdrawal type '+str(i),kind+'  ·  '+bank,322,y+42,520,16,9,C['muted']); txt('admin_finance','withdrawal amount '+str(i),amount,322,y+77,200,25,18,C['navy'],'Manrope','Bold'); pill('admin_finance','withdrawal status '+str(i),status,1060,y+16,286,C['soft']); button('admin_finance','record transfer '+str(i),'Record bank transfer',900,y+86,180,C['lime'],C['navy']); txt('admin_finance','reminder count '+str(i),'Reminder every 5 minutes until resolved',1090,y+101,260,15,8,C['muted'])

frame('admin_mobile','ADMIN 05 · Mobile admin quick view',1320,3830)
brand('admin_mobile',20,22)
txt('admin_mobile','mobile admin kicker','ADMIN / OPERATIONS',20,76,260,15,9,C['muted'],'DM Sans','Bold')
txt('admin_mobile','mobile admin title','Your console.',20,101,340,32,24,C['navy'],'Manrope','Bold')
rect('admin_mobile','mobile admin alert',20,151,350,64,C['navy'],13); txt('admin_mobile','mobile alert title','5 items need attention',34,164,250,18,12,C['white'],'DM Sans','Bold'); txt('admin_mobile','mobile alert detail','3 applications · 2 withdrawals',34,188,270,15,9,C['lime'])
for i,(v,l) in enumerate([('128','Orders'),('24','Shops'),('12','Agents'),('5','Payouts')]):
    x=20+(i%2)*178; y=234+(i//2)*95; stat('admin_mobile','mobile stat '+str(i),v,l,x,y,166,C['lime'])
section('admin_mobile','Quick queues','Jump straight into the work.',445)
for i,(a,b) in enumerate([('Agent applications','3 awaiting review'),('Delivery assignments','4 unassigned orders'),('Unpaid withdrawals','2 requests to process'),('Support cases','1 open investigation')]): row('admin_mobile','mobile queue '+str(i),a,b,'Open',20,486+i*67,350)
rect('admin_mobile','mobile admin nav',0,776,390,68,C['white'],0,C['line']);
for i,(a,g) in enumerate([('Home','◫'),('Delivery','↗'),('Finance','₦'),('More','•••')]):
    x=18+i*94; txt('admin_mobile','admin nav icon '+str(i),g,x+20,785,40,23,17,C['navy'],'DM Sans','Bold','center'); txt('admin_mobile','admin nav text '+str(i),a,x+3,812,80,14,9,C['muted'],'DM Sans','Bold','center')

out=Path('design/figcraft/tradR-ecosystem-redesign.json')
out.write_text(json.dumps(D,ensure_ascii=False,indent=2))
print(f'Wrote {len(D)} FigCraft commands across {sum(1 for c in D if c["command"]=="frame.create")} screens to {out}')
