from pathlib import Path
import json, zipfile, shutil, copy
root=Path('/home/okikiola/Projects/tradR/design/figcraft')
fig=root/'tradR-ecosystem-redesign.figcraft'
tmp=root/'tradR-ecosystem-redesign.mobile-admin.tmp.figcraft'
z=zipfile.ZipFile(fig)
doc=json.loads(z.read('document.json'))
nodes=doc['nodes']; page=nodes[str(doc['pages'][0])]
next_id=doc['next_id']
N='#102A43'; L='#C8F169'; P='#F7F8F4'; W='#FFFFFF'; M='#697A85'; B='#DCE4DB'; S='#EDF2E7'; I='#172B3A'; AM='#FFF0D1'; RED='#F8E8E5'
def rgba(h):
 h=h.lstrip('#'); return {'r':int(h[0:2],16)/255,'g':int(h[2:4],16)/255,'b':int(h[4:6],16)/255,'a':1.0}
def fill(h): return [{'type':'solid','color':rgba(h),'opacity':1.0,'visible':True,'blend':'normal'}]
def add(parent,name,typ,x,y,w,h,color,rad=0,text=None,size=12,weight='Regular',font='DM Sans'):
 global next_id
 i=next_id; next_id+=1
 n={'id':i,'name':name,'type':typ,'parent':parent,'blend':'normal','transform':[1.0,0.0,0.0,1.0,float(x),float(y)],'width':float(w),'height':float(h),'fills':fill(color)}
 if typ=='rectangle': n['corners']={'radii':[float(rad)]*4,'smoothing':0.0}
 if typ=='text':
  n['characters']=text or ''
  n['style']={'font_family':font,'font_style':weight,'font_size':float(size),'line_height':{'unit':'percent','value':120.0},'letter_spacing':{'unit':'percent','value':0.0},'decoration':'none','case':'original','fills':None,'link':None}
  n['auto_resize']='height'
  n['child_layout']={'sizing_h':'fixed','sizing_v':'hug','absolute':False,'min_w':None,'max_w':None,'min_h':None,'max_h':None,'grid_column':None,'grid_row':None,'grid_column_span':0,'grid_row_span':0}
 nodes[str(i)]=n; nodes[str(parent)]['children'].append(i)
 return i
def rect(p,n,x,y,w,h,c=W,r=12): return add(p,n,'rectangle',x,y,w,h,c,r)
def txt(p,n,s,x,y,w,h,z=12,c=N,weight='Regular',font='DM Sans'): return add(p,n,'text',x,y,w,h,c,0,s,z,weight,font)
def pill(p,s,x,y,w,c=S,tc=N):
 rect(p,s+' chip',x,y,w,28,c,14); txt(p,s,s,x+5,y+7,w-10,14,9,tc,'Bold')
def card(p,x,y,w,h,title,value,sub):
 rect(p,title+' card',x,y,w,h,W,14); rect(p,title+' accent',x,y,4,h,L,2)
 txt(p,title+' value',value,x+14,y+13,w-26,26,21,N,'Bold','Manrope')
 txt(p,title+' label',title,x+14,y+43,w-26,15,9,M,'Bold')
 if sub: txt(p,title+' sub',sub,x+14,y+60,w-26,13,8,M)
def base(key,title,subtitle,active):
 global next_id
 fid=next_id; next_id+=1
 nodes[str(fid)]={'id':fid,'name':'ADMIN MOBILE · '+title,'type':'frame','parent':page['id'],'children':[],'width':390.0,'height':844.0,'transform':[1.0,0.0,0.0,1.0,2200.0+(len(page['children'])-31)*430.0,9120.0],'fills':fill(P),'corners':{'radii':[22.0]*4,'smoothing':0.0},'clip':True}
 page['children'].append(fid)
 rect(fid,'brand tile',20,18,31,31,N,9); txt(fid,'brand monogram','t',28,18,16,27,22,W,'Bold','Manrope'); txt(fid,'brand word','tradR.',60,22,95,22,20,N,'Bold','Manrope')
 txt(fid,'admin kicker','ADMIN  /  OPERATIONS',20,62,250,14,9,M,'Bold')
 txt(fid,'screen title',title,20,84,350,30,23,N,'Bold','Manrope')
 txt(fid,'screen subtitle',subtitle,20,119,350,28,9,M)
 # 7 section nav chips, intentionally horizontally browsable
 tabs=[('Listings','▤'),('Shops','▣'),('Reports','⚑'),('Support','◉'),('Delivery','⇢'),('Finance','₦'),('Alerts','◌')]
 x=20
 for label,glyph in tabs:
  ww=80 if label not in ('Delivery','Finance') else 88
  if label==active: rect(fid,'nav '+label,x,155,ww,35,N,18); txt(fid,'nav '+label+' label',glyph+'  '+label,x+6,165,ww-12,15,9,W,'Bold')
  else: rect(fid,'nav '+label,x,155,ww,35,W,18); txt(fid,'nav '+label+' label',glyph+'  '+label,x+6,165,ww-12,15,9,M,'Bold')
  x+=ww+6
 return fid
screens=[
 ('overview','Operations overview','Today at a glance across the tradR. marketplace.','Listings'),
 ('listings','Active listings','Review published products and remove unsafe listings.','Listings'),
 ('shops','Shop approvals','Review legacy pending shops and seller records.','Shops'),
 ('reports','Safety reports','Investigate reports and review attached evidence.','Reports'),
 ('support','Order support','Read order conversations and resolve support cases.','Support'),
 ('delivery','Delivery operations','Manage agents, assignments and delivery incidents.','Delivery'),
 ('finance','Withdrawals & payouts','Manual bank transfers with an auditable payment trail.','Finance'),
 ('alerts','Notification schedule','Manage the daily campus message schedule.','Alerts')]
for key,title,sub,active in screens:
 f=base(key,title,sub,active)
 if key=='overview':
  rect(f,'attention banner',20,207,350,66,N,14); txt(f,'attention title','Needs your attention',34,219,260,17,11,W,'Bold'); txt(f,'attention text','Review pending agents, reports and withdrawals.',34,243,320,15,9,L)
  card(f,20,288,166,83,'Active listings','128','Published on tradR.')
  card(f,204,288,166,83,'Live shops','24','With active products')
  card(f,20,383,166,83,'Open cases','5','Reports + support')
  card(f,204,383,166,83,'Pending agents','3','Awaiting review')
  txt(f,'quick heading','Quick queues',20,488,300,20,14,N,'Bold','Manrope')
  for i,(a,b) in enumerate([('Agent applications','3 awaiting review'),('Unpaid withdrawals','2 requests to process'),('Support cases','1 open investigation')]):
   y=520+i*77; rect(f,'quick row '+str(i),20,y,350,65,W,12); txt(f,'quick title '+str(i),a,34,y+12,235,16,10,N,'Bold'); txt(f,'quick sub '+str(i),b,34,y+36,245,14,8,M); txt(f,'quick arrow '+str(i),'›',338,y+20,18,22,18,M)
 elif key=='listings':
  rect(f,'search listings',20,207,350,43,W,11); txt(f,'search placeholder','⌕  Search listings or shops',34,221,300,16,10,M)
  pill(f,'ACTIVE · 128',20,263,102,L,N); pill(f,'Recently added',130,263,118,W,M);
  for i,(name,shop,price,status) in enumerate([('Wireless earbuds','Mira Finds','₦18,000','ACTIVE'),('Vintage denim jacket','Tobi Stores','₦12,000','ACTIVE'),('Study bundle','Campus Notes','₦7,000','ACTIVE')]):
   y=307+i*143; rect(f,'listing '+str(i),20,y,350,128,W,13); rect(f,'listing image '+str(i),31,y+12,78,78,[S,'#DCEAF0','#F3E1D5'][i],10); txt(f,'listing glyph '+str(i),['◉','✦','▤'][i],54,y+34,32,32,20,N,'Bold','Manrope'); txt(f,'listing name '+str(i),name,121,y+15,230,17,10,N,'Bold'); txt(f,'listing shop '+str(i),shop,121,y+39,220,14,8,M); txt(f,'listing price '+str(i),price,121,y+61,150,18,12,N,'Bold','Manrope'); pill(f,status,121,y+89,66,S,L if False else N)
   txt(f,'listing remove '+str(i),'Remove listing  ·  ›',230,y+93,125,15,8,'#9A4B42','Bold')
 elif key=='shops':
  pill(f,'LEGACY REVIEW',20,207,120,AM,'#795B18')
  for i,(name,meta,status) in enumerate([('Northside Finds','Submitted 2 days ago · LCU seller','PENDING'),('Mira Finds','Submitted yesterday · Existing shop','PENDING'),('Campus Plug','Submitted 3 days ago · Legacy account','PENDING')]):
   y=250+i*150; rect(f,'shop '+str(i),20,y,350,135,W,13); txt(f,'shop name '+str(i),name,34,y+16,250,18,12,N,'Bold'); txt(f,'shop meta '+str(i),meta,34,y+43,300,15,8,M); pill(f,status,34,y+70,80,AM,'#795B18'); rect(f,'reject '+str(i),34,y+99,140,28,RED,8); txt(f,'reject label '+str(i),'Reject',34,y+107,140,14,9,'#9A4B42','Bold'); rect(f,'approve '+str(i),184,y+99,170,28,L,8); txt(f,'approve label '+str(i),'Approve shop',184,y+107,170,14,9,N,'Bold')
 elif key=='reports':
  for i,(reason,shop,detail) in enumerate([('Possible counterfeit','Tobi Stores','Branded item authenticity concern'),('Unsafe electrical item','Campus Plug','Potentially unsafe product'),('Misleading product photo','Mira Finds','Photo differs from description')]):
   y=207+i*180; rect(f,'report '+str(i),20,y,350,164,W,13); pill(f,'NEEDS REVIEW',34,y+14,110,AM,'#795B18'); txt(f,'report reason '+str(i),reason,34,y+52,290,18,12,N,'Bold'); txt(f,'report shop '+str(i),shop,34,y+78,290,14,9,M); txt(f,'report detail '+str(i),detail,34,y+100,310,26,8,M); txt(f,'report action '+str(i),'Mark reviewing     Dismiss     Resolve',34,y+136,310,14,8,N,'Bold')
 elif key=='support':
  for i,(order,issue,person) in enumerate([('TR-2048','Order not received','Ada · Mira Finds'),('TR-2042','Seller not responding','Femi · Tobi Stores'),('TR-2038','Handover issue','Moyo · Campus Plug')]):
   y=207+i*145; rect(f,'case '+str(i),20,y,350,128,W,13); txt(f,'case order '+str(i),order,34,y+14,100,18,12,N,'Bold','Manrope'); pill(f,'OPEN',268,y+12,76,AM,'#795B18'); txt(f,'case issue '+str(i),issue,34,y+45,280,17,11,N,'Bold'); txt(f,'case person '+str(i),person,34,y+71,290,15,8,M); txt(f,'case action '+str(i),'Review conversation  ·  ›',34,y+100,290,15,9,N,'Bold')
 elif key=='delivery':
  card(f,20,207,166,78,'Unassigned','4','Ready for an agent')
  card(f,204,207,166,78,'In progress','6','Live deliveries')
  txt(f,'delivery heading','Active delivery queue',20,303,300,20,14,N,'Bold','Manrope')
  for i,(order,shop,agent,state) in enumerate([('TR-2048','Mira Finds','Unassigned','READY'),('TR-2047','Tobi Stores','Tomi Ade','PICKED UP')]):
   y=336+i*151; rect(f,'delivery '+str(i),20,y,350,137,W,13); txt(f,'delivery order '+str(i),order,34,y+14,120,18,12,N,'Bold','Manrope'); pill(f,state,248,y+12,96,S,N); txt(f,'delivery shop '+str(i),shop,34,y+44,260,15,9,M); txt(f,'delivery agent '+str(i),'Agent · '+agent,34,y+68,260,15,9,N,'Bold'); rect(f,'assign '+str(i),34,y+96,310,29,L,8); txt(f,'assign label '+str(i),'Assign approved agent  ↓',34,y+104,310,14,9,N,'Bold')
  txt(f,'agent review heading','Agent applications',20,652,300,18,12,N,'Bold','Manrope'); txt(f,'agent review hint','Review LCU student proof and selfie before approval.',20,677,340,28,8,M)
 elif key=='finance':
  rect(f,'finance summary',20,207,350,104,N,15); txt(f,'finance total label','TOTAL AWAITING PAYOUT',35,222,250,14,8,L,'Bold'); txt(f,'finance total','₦146,400',35,245,260,30,25,W,'Bold','Manrope'); txt(f,'finance total sub','5 open requests · sellers and Errand agents',35,282,300,14,8,'#D9E5EA')
  for i,(person,kind,bank,amount) in enumerate([('Mira Finds','Seller withdrawal','Access Bank · •••• 4821','₦50,000'),('Tomi Ade','Errand agent withdrawal','GTBank · •••• 1004','₦24,000')]):
   y=328+i*174; rect(f,'withdrawal '+str(i),20,y,350,160,W,13); txt(f,'withdrawal person '+str(i),person,34,y+14,220,18,12,N,'Bold'); pill(f,'REQUESTED',258,y+12,88,AM,'#795B18'); txt(f,'withdrawal kind '+str(i),kind,34,y+41,280,14,8,M); txt(f,'withdrawal bank '+str(i),bank,34,y+63,300,15,9,N,'Bold'); txt(f,'withdrawal amount '+str(i),amount,34,y+89,170,23,17,N,'Bold','Manrope'); rect(f,'transfer '+str(i),34,y+121,310,29,L,8); txt(f,'transfer label '+str(i),'Record bank transfer  →',34,y+129,310,14,9,N,'Bold')
  txt(f,'reminder note','Unpaid requests trigger admin reminders every 5 minutes until resolved.',20,693,350,30,8,M)
 elif key=='alerts':
  for i,(day,title,body) in enumerate([('MONDAY','Campus picks are here','A short message for students.'),('TUESDAY','Fresh finds this week','Discover new campus listings.'),('WEDNESDAY','Student essentials','Useful finds, close to campus.')]):
   y=207+i*174; rect(f,'notification '+str(i),20,y,350,158,W,13); txt(f,'day '+str(i),day,34,y+13,260,14,8,M,'Bold'); txt(f,'message title '+str(i),title,34,y+39,300,18,12,N,'Bold'); txt(f,'message body '+str(i),body,34,y+66,300,28,9,M); pill(f,'ENABLED',34,y+111,76,L,N); txt(f,'edit message '+str(i),'Edit message  ·  ›',220,y+116,130,15,8,N,'Bold')
  txt(f,'schedule note','One featured message per day. Save changes to update the schedule.',20,744,350,30,8,M)
doc['next_id']=next_id
doc['name']='tradR. ecosystem redesign · mobile admin complete'
# Keep all previous document data and append the mobile admin section.
with zipfile.ZipFile(tmp,'w',zipfile.ZIP_DEFLATED) as out:
 out.writestr('document.json',json.dumps(doc,ensure_ascii=False,separators=(',',':')))
 out.writestr('thumbnail.png',z.read('thumbnail.png'))
z.close()
shutil.copy2(tmp,fig); tmp.unlink()
print('Updated editable FigCraft file with 8 complete mobile admin screens; next_id',next_id)
