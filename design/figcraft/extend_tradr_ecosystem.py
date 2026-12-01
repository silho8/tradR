from pathlib import Path
import json
D=[]
N='#102A43'; L='#C8F169'; P='#F7F8F4'; W='#FFFFFF'; M='#697A85'; B='#DCE4DB'; S='#EDF2E7'; I='#172B3A';
def frame(k,n,x,y,w,h,bg=P): D.append({'command':'frame.create','as':k,'params':{'name':n,'x':x,'y':y,'width':w,'height':h,'props':{'fill':bg,'cornerRadius':20,'clip':True}}})
def rect(p,n,x,y,w,h,fill=W,r=12,stroke=None):
 q={'fill':fill,'cornerRadius':r}
 if stroke:q.update({'stroke':stroke,'strokeWeight':1})
 D.append({'command':'node.create','params':{'type':'rectangle','name':n,'parent':{'$ref':p},'x':x,'y':y,'width':w,'height':h,'props':q}})
def txt(p,n,s,x,y,w,h,z=12,c=N,font='DM Sans',weight='Regular',align='left'):
 D.append({'command':'node.create','params':{'type':'text','name':n,'parent':{'$ref':p},'text':s,'x':x,'y':y,'width':w,'height':h,'props':{'fontFamily':font,'fontSize':z,'fontStyle':weight,'fill':c,'textAutoResize':'height','lineHeight':'120%','textAlign':align}}})
def pill(p,n,s,x,y,w,fill=S,c=N):
 rect(p,n+' bg',x,y,w,28,fill,14); txt(p,n,s,x+7,y+7,w-14,14,9,c,'DM Sans','Bold','center')
def button(p,n,s,x,y,w,fill=L,c=N):
 rect(p,n+' bg',x,y,w,46,fill,12); txt(p,n,s,x+8,y+14,w-16,18,12,c,'DM Sans','Bold','center')
def logo(p,x,y,dark=False):
 rect(p,'tradR icon',x,y,31,31,N,9); txt(p,'tradR t','t',x+8,y+1,15,27,23,W,'Manrope','Bold'); txt(p,'tradR word','tradR.',x+42,y+4,100,24,21,W if dark else N,'Manrope','Bold')
def stat(p,n,v,l,x,y,w):
 rect(p,n+' card',x,y,w,84,W,14,B); rect(p,n+' bar',x,y,4,84,L,2); txt(p,n+' value',v,x+15,y+13,w-28,27,21,N,'Manrope','Bold'); txt(p,n+' label',l,x+15,y+49,w-28,16,9,M)
# Desktop buyer
frame('buyer_desktop','BUYER 06 · Desktop marketplace',0,4880,1440,1000)
rect('buyer_desktop','top nav',0,0,1440,88,W,0,B); logo('buyer_desktop',44,26)
txt('buyer_desktop','campus label','LEAD CITY UNIVERSITY',205,37,190,16,9,M,'DM Sans','Bold')
rect('buyer_desktop','desktop search',430,21,500,46,P,12,B); txt('buyer_desktop','desktop search placeholder','⌕  Search products, shops and campus services',448,35,460,18,11,M)
txt('buyer_desktop','nav explore','Explore',1000,36,70,18,11,N,'DM Sans','Bold'); txt('buyer_desktop','nav orders','My orders',1085,36,90,18,11,M); txt('buyer_desktop','nav account','Account',1190,36,70,18,11,M); button('buyer_desktop','desktop cart','Cart  ·  2',1282,20,112,N,L)
rect('buyer_desktop','left filter panel',44,118,220,820,W,15,B); txt('buyer_desktop','filter title','Explore LCU',62,139,180,24,16,N,'Manrope','Bold'); txt('buyer_desktop','filter campus','Your campus community',62,170,180,16,9,M)
for i,(lab,g) in enumerate([('All finds','✳'),('Food & drinks','◉'),('Fashion & thrift','◈'),('Electronics','⌘'),('Books & study','▤'),('Beauty & hair','✦'),('Tech services','⌁'),('Other services','＋')]):
 y=214+i*49
 if i==0: rect('buyer_desktop','active filter',54,y-6,200,39,S,9)
 txt('buyer_desktop','filter icon '+str(i),g,67,y,23,18,13,L if i==0 else M,'DM Sans','Bold'); txt('buyer_desktop','filter label '+str(i),lab,100,y+2,140,16,10,N if i==0 else M,'DM Sans','Bold' if i==0 else 'Regular')
rect('buyer_desktop','hero banner',290,118,1104,232,N,20); pill('buyer_desktop','hero tag','MADE FOR THE LEAD CITY COMMUNITY',318,145,260,L,N); txt('buyer_desktop','hero title','Good finds.\nRight around you.',318,192,470,76,34,W,'Manrope','Bold'); txt('buyer_desktop','hero body','Discover student shops, everyday essentials and useful campus services.',318,285,560,20,12,'#D9E5EA'); rect('buyer_desktop','hero artwork',1060,140,300,188,L,16); rect('buyer_desktop','hero art tile one',1080,159,110,150,'#E6EFE0',12); txt('buyer_desktop','hero art glyph one','◉',1108,202,55,48,35,N,'Manrope','Bold','center'); rect('buyer_desktop','hero art tile two',1204,159,135,150,W,12); txt('buyer_desktop','hero art glyph two','✦',1244,202,55,48,35,N,'Manrope','Bold','center')
txt('buyer_desktop','category heading','Browse categories',290,382,350,26,18,N,'Manrope','Bold'); txt('buyer_desktop','category link','View all  →',1295,387,95,16,10,N,'DM Sans','Bold','right')
for i,(lab,col,g) in enumerate([('Food','#F3E1D5','🥘'),('Fashion','#EAE5F4','◈'),('Tech','#DCEAF0','⌘'),('Books','#DDECCF','▤'),('Beauty','#F2E8E1','✦'),('Services','#EDF2E7','＋')]):
 x=290+i*184; rect('buyer_desktop',lab+' category',x,421,166,66,col,13); txt('buyer_desktop',lab+' glyph',g,x+12,438,35,30,20,N,'DM Sans','Bold'); txt('buyer_desktop',lab+' label',lab,x+55,444,100,18,11,N,'DM Sans','Bold')
txt('buyer_desktop','products heading','Picked around LCU',290,527,350,26,18,N,'Manrope','Bold'); txt('buyer_desktop','products sub','Fresh listings from active campus shops.',290,557,500,17,10,M)
for i,(t,m,price,col,g) in enumerate([('Wireless earbuds','Mira Finds · Tech','₦18,000','#DCEAF0','◉'),('Everyday sneakers','Tobi Stores · Fashion','₦24,500','#F3E1D5','⌁'),('Study bundle','Campus Notes · Books','₦3,500','#EAE5F4','▤'),('Desk lamp','Hostel Finds · Home','₦12,000','#DDECCF','✦')]):
 x=290+i*280; rect('buyer_desktop','product card '+str(i),x,592,260,328,W,15,B); rect('buyer_desktop','product visual '+str(i),x+9,601,242,160,col,11); txt('buyer_desktop','product glyph '+str(i),g,x+95,660,70,50,34,N,'Manrope','Bold','center'); txt('buyer_desktop','product title '+str(i),t,x+15,778,230,19,12,N,'DM Sans','Bold'); txt('buyer_desktop','product meta '+str(i),m,x+15,805,230,15,9,M); txt('buyer_desktop','product price '+str(i),price,x+15,839,230,22,15,N,'Manrope','Bold'); pill('buyer_desktop','product seller '+str(i),'LCU SHOP',x+15,878,82,S,N)
# Desktop seller
frame('seller_desktop','SELLER 05 · Desktop studio',1500,4880,1440,1000)
rect('seller_desktop','seller sidebar',0,0,245,1000,N,0); logo('seller_desktop',26,26,True); txt('seller_desktop','studio label','SELLER STUDIO',27,82,190,15,9,'#B8C8D0','DM Sans','Bold')
for i,(lab,g) in enumerate([('Overview','◫'),('Orders','▤'),('Listings','▦'),('Earnings','₦'),('Payment details','⌁'),('Shop settings','⚙')]):
 y=145+i*58
 if i==0: rect('seller_desktop','active sidebar',14,y-8,216,43,'#25445A',10); rect('seller_desktop','active marker',14,y,3,28,L,2)
 txt('seller_desktop','seller nav icon '+str(i),g,29,y,24,22,15,L if i==0 else '#C5D0D5','DM Sans','Bold'); txt('seller_desktop','seller nav label '+str(i),lab,65,y+3,150,18,11,W if i==0 else '#C5D0D5','DM Sans','Bold' if i==0 else 'Regular')
rect('seller_desktop','seller sidebar shop',16,890,212,82,'#19374F',12); txt('seller_desktop','seller shop name','Mira Finds',30,907,170,18,12,W,'DM Sans','Bold'); txt('seller_desktop','seller shop status','Your shop is live',30,933,170,15,9,'#B8C8D0')
txt('seller_desktop','seller eyebrow','MY SHOP  /  OVERVIEW',282,38,420,16,9,M,'DM Sans','Bold'); txt('seller_desktop','seller title','Good morning, Mira.',282,70,650,40,30,N,'Manrope','Bold'); txt('seller_desktop','seller subtitle','Here’s what’s happening in your shop today.',282,119,650,19,12,M); button('seller_desktop','add listing desktop','＋  Add listing',1240,34,154,L,N)
for i,(v,l) in enumerate([('₦126,400','Available to withdraw'),('₦42,500','Sales this month'),('04','Orders to review'),('12','Active listings')]): stat('seller_desktop','seller stat '+str(i),v,l,282+i*272,170,248)
rect('seller_desktop','seller order panel',282,282,720,420,W,15,B); txt('seller_desktop','seller orders heading','Orders to review',304,303,320,22,16,N,'Manrope','Bold'); txt('seller_desktop','seller view orders','View all  →',900,306,78,16,10,N,'DM Sans','Bold','right')
for i,(o,t,b,a) in enumerate([('TR-2048','Wireless earbuds','Ada · 1 item','₦18,000'),('TR-2047','Vintage denim jacket','Femi · 1 item','₦12,000'),('TR-2046','Study bundle','Moyo · 2 items','₦7,000')]):
 y=353+i*96; txt('seller_desktop','seller order number '+str(i),o,304,y,100,18,12,N,'DM Sans','Bold'); txt('seller_desktop','seller order product '+str(i),t,430,y,230,18,11,N,'DM Sans','Bold'); txt('seller_desktop','seller order buyer '+str(i),b,430,y+25,230,15,9,M); txt('seller_desktop','seller order price '+str(i),a,720,y+5,110,18,12,N,'Manrope','Bold'); pill('seller_desktop','seller order state '+str(i),'NEW',870,y-2,90,S,N)
rect('seller_desktop','seller quick panel',1020,282,374,420,W,15,B); txt('seller_desktop','quick panel title','Quick actions',1042,303,300,22,16,N,'Manrope','Bold')
for i,(a,b) in enumerate([('Create a listing','Add something new to campus'),('Manage your stock','Update quantities and photos'),('Withdraw earnings','Request a manual payout')]):
 y=354+i*101; rect('seller_desktop','quick row '+str(i),1042,y,330,84,P,11); txt('seller_desktop','quick title '+str(i),a,1058,y+13,290,18,11,N,'DM Sans','Bold'); txt('seller_desktop','quick detail '+str(i),b,1058,y+40,290,16,9,M)
rect('seller_desktop','seller insight panel',282,722,1112,220,W,15,B); txt('seller_desktop','seller insight title','Shop performance',304,743,300,22,16,N,'Manrope','Bold'); txt('seller_desktop','seller insight subtitle','A quick read on listing views and order conversion.',304,773,500,16,10,M)
for i,h in enumerate([44,68,57,91,75,111,96,132,118,145]): rect('seller_desktop','seller chart '+str(i),330+i*75,907-h,32,h,L if i==9 else S,5)
# Admin transfer detail overlay
frame('admin_transfer','ADMIN 06 · Record bank transfer confirmation',0,5960,1440,1000,'#E8ECE8')
rect('admin_transfer','admin app backdrop',0,0,1440,1000,'#E8ECE8',0); rect('admin_transfer','dim overlay',0,0,1440,1000,'#102A43',0)
rect('admin_transfer','transfer modal',430,105,580,790,W,20,B); txt('admin_transfer','transfer eyebrow','FINANCE  /  MANUAL PAYOUT',466,139,350,16,9,M,'DM Sans','Bold'); txt('admin_transfer','transfer title','Confirm bank transfer',466,170,470,34,25,N,'Manrope','Bold'); txt('admin_transfer','transfer subtitle','Review the destination before recording payment.',466,214,470,18,11,M)
rect('admin_transfer','recipient card',466,258,508,134,P,14,B); txt('admin_transfer','recipient name','Tomi Ade',484,275,270,20,14,N,'DM Sans','Bold'); pill('admin_transfer','recipient type','ERRAND AGENT',822,273,132,S,N); txt('admin_transfer','recipient bank','GTBank  ·  0123456789',484,309,340,18,11,N,'DM Sans','Bold'); txt('admin_transfer','recipient account','Account name: Tomi Ade',484,337,340,16,9,M); txt('admin_transfer','recipient amount label','TRANSFER AMOUNT',484,365,160,14,8,M,'DM Sans','Bold'); txt('admin_transfer','recipient amount','₦24,000',805,358,150,24,17,N,'Manrope','Bold','right')
txt('admin_transfer','reference label','BANK TRANSFER REFERENCE',466,425,430,15,9,N,'DM Sans','Bold'); rect('admin_transfer','reference input',466,449,508,48,P,10,B); txt('admin_transfer','reference placeholder','Enter the bank transaction reference',482,465,470,17,10,M)
rect('admin_transfer','audit note',466,519,508,66,S,11); txt('admin_transfer','audit note title','This action is recorded permanently.',482,531,470,17,11,N,'DM Sans','Bold'); txt('admin_transfer','audit note detail','The agent’s reserved earnings will be marked paid and the reference saved.',482,554,470,18,9,M)
button('admin_transfer','confirm paid','Confirm transfer & mark paid',466,621,508,L,N); rect('admin_transfer','cancel transfer',466,680,508,44,W,11,B); txt('admin_transfer','cancel label','Cancel',466,693,508,17,10,M,'DM Sans','Bold','center'); txt('admin_transfer','transfer warning','Only continue after the bank transfer has actually succeeded.',466,752,508,18,9,M,'DM Sans','Regular','center')
# Design system frame
frame('design_system','SYSTEM 01 · tradR visual language & components',1500,5960,1440,1000,P)
logo('design_system',48,38)
pill('design_system','system label','DESIGN SYSTEM  /  V1',48,92,160,S,N)
txt('design_system','system title','A campus marketplace,\nwith its own visual rhythm.',48,145,650,82,34,N,'Manrope','Bold'); txt('design_system','system intro','Warm, confident, functional. A shared language across buyer, seller, Errand and admin.',48,244,650,40,13,M)
txt('design_system','colors title','01  /  Core colours',48,330,360,22,16,N,'Manrope','Bold')
for i,(n,h,c) in enumerate([('Campus navy','#102A43',N),('TradR lime','#C8F169',L),('Warm paper','#F7F8F4',P),('Muted slate','#697A85',M),('Soft border','#DCE4DB',B)]):
 x=48+i*176; rect('design_system','swatch '+str(i),x,370,156,80,c,12,B if i in (2,4) else None); txt('design_system','swatch name '+str(i),n,x,462,156,17,10,N,'DM Sans','Bold'); txt('design_system','swatch hex '+str(i),h,x,484,156,15,9,M,'DM Sans','Regular')
txt('design_system','type title','02  /  Type system',48,535,350,22,16,N,'Manrope','Bold'); txt('design_system','type display','Manrope  /  Display',48,580,440,36,27,N,'Manrope','Bold'); txt('design_system','type body','DM Sans  /  Interface',48,627,420,25,18,N,'DM Sans','Bold'); txt('design_system','type caption','Small labels · 9–10 px · medium weight · tracked',48,665,480,17,10,M)
txt('design_system','components title','03  /  Core components',740,92,420,22,16,N,'Manrope','Bold')
button('design_system','primary button','Primary action',740,139,190,L,N); button('design_system','secondary button','Secondary action',946,139,190,N,W); pill('design_system','status active','ACTIVE',740,210,82,L,N); pill('design_system','status pending','PENDING',834,210,92,'#FFF0D1','#795B18'); pill('design_system','status done','COMPLETED',938,210,116,S,N)
rect('design_system','component card',740,270,590,122,W,14,B); txt('design_system','component card title','Card surface',760,288,260,19,12,N,'DM Sans','Bold'); txt('design_system','component card detail','White surface · 1 px soft border · 12–16 px radius',760,316,520,16,10,M); txt('design_system','component card action','View details  →',760,354,190,16,10,N,'DM Sans','Bold')
rect('design_system','input component',740,425,590,48,W,10,B); txt('design_system','input placeholder','Search or enter details',756,441,550,17,10,M)
rect('design_system','stat component',740,505,280,100,W,14,B); rect('design_system','stat accent',740,505,4,100,L,2); txt('design_system','stat sample value','₦126,400',758,523,230,30,23,N,'Manrope','Bold'); txt('design_system','stat sample label','Available balance',758,562,230,17,10,M)
rect('design_system','nav component',740,636,590,62,W,12,B)
for i,(lab,g) in enumerate([('Explore','⌕'),('Cart','▢'),('Orders','▤'),('Account','◉')]):
 x=754+i*142; txt('design_system','nav icon '+str(i),g,x+38,643,36,20,15,N,'DM Sans','Bold','center'); txt('design_system','nav label '+str(i),lab,x+8,670,95,14,9,M,'DM Sans','Regular','center')
txt('design_system','spacing note','04  /  Layout rules',48,735,300,20,15,N,'Manrope','Bold'); txt('design_system','spacing detail','8 px rhythm · 20 px mobile gutters · 12–16 px cards · 44–48 px primary actions · safe-area-aware bottom navigation.',48,772,620,40,11,M)
txt('design_system','brand rule','Brand rule',740,750,200,18,12,N,'DM Sans','Bold'); txt('design_system','brand rule detail','Navy anchors the experience. Lime is reserved for active states and primary actions, never used as decoration everywhere.',740,780,590,42,10,M)
Path('design/figcraft/tradR-ecosystem-extension.json').write_text(json.dumps(D,ensure_ascii=False,indent=2))
print('Extension commands:',len(D),'new screens:',sum(1 for x in D if x['command']=='frame.create'))
