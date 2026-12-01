from PIL import Image, ImageDraw, ImageFont
from pathlib import Path
out=Path('/home/okikiola/Projects/tradR/design/figcraft/tradR-ecosystem-exports')
out.mkdir(exist_ok=True)
S=2; W,H=390*S,844*S
N='#102A43'; L='#C8F169'; P='#F7F8F4'; WHITE='#FFFFFF'; M='#697A85'; B='#DCE4DB'; SOFT='#EDF2E7'; AM='#FFF0D1'; RED='#F8E8E5'
font_paths={'regular':'/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf','bold':'/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf'}
try:
 import subprocess
 for key,pattern in [('regular','DM Sans:style=Regular'),('bold','DM Sans:style=Bold'),('display','Manrope:style=Bold')]:
  p=subprocess.check_output(['fc-match','-f','%{file}',pattern],text=True).strip()
  if p: font_paths[key]=p
except Exception: pass
def font(size,bold=False,display=False): return ImageFont.truetype(font_paths['display' if display else 'bold' if bold else 'regular'],int(size*S))
def rect(d,xy,fill,rad=12,outline=None,width=1): d.rounded_rectangle(tuple(int(v*S) for v in xy),radius=int(rad*S),fill=fill,outline=outline,width=int(width*S))
def text(d,xy,s,size=10,color=N,bold=False,display=False,anchor=None): d.text((int(xy[0]*S),int(xy[1]*S)),s,font=font(size,bold,display),fill=color,anchor=anchor)
def pill(d,x,y,w,label,active=False):
 rect(d,(x,y,x+w,y+28),N if active else WHITE,14)
 text(d,(x+w/2,y+8),label,8,WHITE if active else M,True,anchor='mm')
def base(title,sub,active):
 im=Image.new('RGB',(W,H),P); d=ImageDraw.Draw(im)
 rect(d,(20,18,51,49),N,9); text(d,(35,33),'t',21,WHITE,True,True,'mm'); text(d,(60,22),'tradR.',20,N,True,True)
 text(d,(20,62),'ADMIN  /  OPERATIONS',9,M,True)
 text(d,(20,82),title,23,N,True,True); text(d,(20,119),sub,8,M)
 labels=['Listings','Shops','Reports','Support','Delivery','Finance','Alerts']
 x=20
 for lab in labels:
  w=88 if lab in ('Delivery','Finance') else 80
  pill(d,x,155,w,lab,lab==active); x+=w+6
 return im,d
def card(d,x,y,w,h,title,value,sub=''):
 rect(d,(x,y,x+w,y+h),WHITE,14); rect(d,(x,y,x+4,y+h),L,2)
 text(d,(x+14,y+12),value,21,N,True,True); text(d,(x+14,y+43),title,9,M,True)
 if sub:text(d,(x+14,y+61),sub,7,M)
def line_card(d,y,title,sub,action='Open'):
 rect(d,(20,y,370,y+65),WHITE,12, B); text(d,(34,y+12),title,10,N,True); text(d,(34,y+36),sub,8,M); text(d,(335,y+26),'›',18,M,anchor='mm')
# overview
im,d=base('Operations overview','Today at a glance across the tradR. marketplace.','Listings')
rect(d,(20,207,370,273),N,14); text(d,(34,219),'Needs your attention',11,WHITE,True); text(d,(34,244),'Review pending agents, reports and withdrawals.',8,L)
for args in [(20,288,166,83,'Active listings','128','Published on tradR.'),(204,288,166,83,'Live shops','24','With active products'),(20,383,166,83,'Open cases','5','Reports + support'),(204,383,166,83,'Pending agents','3','Awaiting review')]:card(d,*args)
text(d,(20,488),'Quick queues',14,N,True,True)
for i,(a,b) in enumerate([('Agent applications','3 awaiting review'),('Unpaid withdrawals','2 requests to process'),('Support cases','1 open investigation')]):line_card(d,520+i*77,a,b)
im.save(out/'ADMIN MOBILE 01 - Operations overview.png')
# listings
im,d=base('Active listings','Review published products and remove unsafe listings.','Listings')
rect(d,(20,207,370,250),WHITE,11,B); text(d,(34,221),'⌕  Search listings or shops',9,M)
pill(d,20,263,102,'ACTIVE · 128',True); pill(d,130,263,118,'Recently added')
for i,(name,shop,price) in enumerate([('Wireless earbuds','Mira Finds','₦18,000'),('Vintage denim jacket','Tobi Stores','₦12,000'),('Study bundle','Campus Notes','₦7,000')]):
 y=307+i*143; rect(d,(20,y,370,y+128),WHITE,13,B); rect(d,(31,y+12,109,y+90),[SOFT,'#DCEAF0','#F3E1D5'][i],10); text(d,(70,y+51),['◉','✦','▤'][i],20,N,True,True,'mm'); text(d,(121,y+15),name,9,N,True); text(d,(121,y+39),shop,8,M); text(d,(121,y+61),price,12,N,True,True); pill(d,121,y+89,66,'ACTIVE',True); text(d,(230,y+96),'Remove listing',8,'#9A4B42',True)
im.save(out/'ADMIN MOBILE 02 - Active listings.png')
# shops
im,d=base('Shop approvals','Review legacy pending shops and seller records.','Shops')
pill(d,'20' if False else 20,207,120,'LEGACY REVIEW')
for i,(name,meta) in enumerate([('Northside Finds','Submitted 2 days ago · LCU seller'),('Mira Finds','Submitted yesterday · Existing shop'),('Campus Plug','Submitted 3 days ago · Legacy account')]):
 y=250+i*150; rect(d,(20,y,370,y+135),WHITE,13,B); text(d,(34,y+16),name,12,N,True); text(d,(34,y+43),meta,7,M); pill(d,34,y+70,80,'PENDING'); rect(d,(34,y+99,174,y+127),RED,8); text(d,(104,y+113),'Reject',8,'#9A4B42',True,anchor='mm'); rect(d,(184,y+99,354,y+127),L,8); text(d,(269,y+113),'Approve shop',8,N,True,anchor='mm')
im.save(out/'ADMIN MOBILE 03 - Shop approvals.png')
# reports
im,d=base('Safety reports','Investigate reports and review attached evidence.','Reports')
for i,(reason,shop,detail) in enumerate([('Possible counterfeit','Tobi Stores','Branded item authenticity concern'),('Unsafe electrical item','Campus Plug','Potentially unsafe product'),('Misleading product photo','Mira Finds','Photo differs from description')]):
 y=207+i*180; rect(d,(20,y,370,y+164),WHITE,13,B); pill(d,34,y+14,110,'NEEDS REVIEW'); text(d,(34,y+52),reason,12,N,True); text(d,(34,y+78),shop,9,M); text(d,(34,y+100),detail,8,M); text(d,(34,y+138),'Mark reviewing     Dismiss     Resolve',8,N,True)
im.save(out/'ADMIN MOBILE 04 - Safety reports.png')
# support
im,d=base('Order support','Read order conversations and resolve support cases.','Support')
for i,(order,issue,person) in enumerate([('TR-2048','Order not received','Ada · Mira Finds'),('TR-2042','Seller not responding','Femi · Tobi Stores'),('TR-2038','Handover issue','Moyo · Campus Plug')]):
 y=207+i*145; rect(d,(20,y,370,y+128),WHITE,13,B); text(d,(34,y+14),order,12,N,True,True); pill(d,268,y+12,76,'OPEN'); text(d,(34,y+45),issue,11,N,True); text(d,(34,y+71),person,8,M); text(d,(34,y+101),'Review conversation  ·  ›',9,N,True)
im.save(out/'ADMIN MOBILE 05 - Order support.png')
# delivery
im,d=base('Delivery operations','Manage agents, assignments and delivery incidents.','Delivery')
card(d,20,207,166,78,'Unassigned','4','Ready for an agent'); card(d,204,207,166,78,'In progress','6','Live deliveries'); text(d,(20,303),'Active delivery queue',14,N,True,True)
for i,(order,shop,agent,state) in enumerate([('TR-2048','Mira Finds','Unassigned','READY'),('TR-2047','Tobi Stores','Tomi Ade','PICKED UP')]):
 y=336+i*151; rect(d,(20,y,370,y+137),WHITE,13,B); text(d,(34,y+14),order,12,N,True,True); pill(d,248,y+12,96,state); text(d,(34,y+44),shop,9,M); text(d,(34,y+68),'Agent · '+agent,9,N,True); rect(d,(34,y+96,344,y+125),L,8); text(d,(189,y+111),'Assign approved agent  ↓',9,N,True,anchor='mm')
text(d,(20,652),'Agent applications',12,N,True,True); text(d,(20,677),'Review LCU student proof and selfie before approval.',8,M)
im.save(out/'ADMIN MOBILE 06 - Delivery operations.png')
# finance
im,d=base('Withdrawals & payouts','Manual bank transfers with an auditable payment trail.','Finance')
rect(d,(20,207,370,311),N,15); text(d,(35,222),'TOTAL AWAITING PAYOUT',8,L,True); text(d,(35,245),'₦146,400',25,WHITE,True,True); text(d,(35,282),'5 open requests · sellers and Errand agents',8,'#D9E5EA')
for i,(person,kind,bank,amount) in enumerate([('Mira Finds','Seller withdrawal','Access Bank · •••• 4821','₦50,000'),('Tomi Ade','Errand agent withdrawal','GTBank · •••• 1004','₦24,000')]):
 y=328+i*174; rect(d,(20,y,370,y+160),WHITE,13,B); text(d,(34,y+14),person,12,N,True); pill(d,258,y+12,88,'REQUESTED'); text(d,(34,y+41),kind,8,M); text(d,(34,y+63),bank,9,N,True); text(d,(34,y+89),amount,17,N,True,True); rect(d,(34,y+121,344,y+150),L,8); text(d,(189,y+136),'Record bank transfer  →',9,N,True,anchor='mm')
text(d,(20,693),'Unpaid requests trigger admin reminders every 5 minutes until resolved.',8,M)
im.save(out/'ADMIN MOBILE 07 - Withdrawals and payouts.png')
# alerts
im,d=base('Notification schedule','Manage the daily campus message schedule.','Alerts')
for i,(day,title,body) in enumerate([('MONDAY','Campus picks are here','A short message for students.'),('TUESDAY','Fresh finds this week','Discover new campus listings.'),('WEDNESDAY','Student essentials','Useful finds, close to campus.')]):
 y=207+i*174; rect(d,(20,y,370,y+158),WHITE,13,B); text(d,(34,y+13),day,8,M,True); text(d,(34,y+39),title,12,N,True); text(d,(34,y+66),body,9,M); pill(d,34,y+111,76,'ENABLED',True); text(d,(220,y+116),'Edit message  ·  ›',8,N,True)
text(d,(20,744),'One featured message per day. Save changes to update the schedule.',8,M)
im.save(out/'ADMIN MOBILE 08 - Notification schedule.png')
# contact sheet
files=sorted(out.glob('ADMIN MOBILE 0*.png'))
thumbs=[]
for p in files:
 im=Image.open(p).convert('RGB'); im.thumbnail((195,422)); thumbs.append((p.name,im.copy()))
sheet=Image.new('RGB',(195*4,450*2),'#E7ECE7'); sd=ImageDraw.Draw(sheet)
for i,(name,im) in enumerate(thumbs):
 x=(i%4)*195; y=(i//4)*450; sheet.paste(im,(x,y)); sd.text((x+5,y+426),name,fill=N,font=font(7,True))
sheet.save(out/'ADMIN MOBILE - Contact sheet.png')
print('Exported',len(files),'mobile admin PNG screens and contact sheet to',out)
