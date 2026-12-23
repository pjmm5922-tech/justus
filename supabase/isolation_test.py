import json,urllib.request,urllib.error,secrets,sys,os
U='https://axkkjxqxrlyxdaczwylf.supabase.co';K='sb_publishable_gGJFgEstF200EXkj_Qp4wg_zBsyqBju'
def call(m,path,tok=None,body=None,raw=None,ct='application/json',hdr=None):
    h={'apikey':K,'Content-Type':ct}
    if tok:h['Authorization']='Bearer '+tok
    if hdr:h.update(hdr)
    d=raw if raw is not None else (json.dumps(body).encode() if body is not None else None)
    r=urllib.request.Request(U+path,data=d,method=m,headers=h)
    try:
        with urllib.request.urlopen(r,timeout=20) as x: t=x.read();c=x.status
    except urllib.error.HTTPError as e: t=e.read();c=e.code
    try:j=json.loads(t) if t else None
    except Exception:j=t[:80]
    return c,j
CRED=os.path.join(os.path.dirname(os.path.abspath(__file__)),'.test-accounts.json')  # 시험 계정 정보. 저장소에는 올리지 않는다.
if os.path.exists(CRED): P=json.load(open(CRED))
else:
    tag=secrets.token_hex(4);P={}
    for n in ['a1','a2','b1','b2']:
        em=f'uri-test-{tag}-{n}@example.com';pw=secrets.token_urlsafe(18)
        c,j=call('POST','/auth/v1/signup',body={'email':em,'password':pw})
        if c!=200 or not j.get('access_token'): print('signup fail',n,c,str(j)[:200]);sys.exit(1)
        P[n]={'email':em,'pw':pw,'id':j['user']['id']}
    json.dump(P,open(CRED,'w'))
T={}
for n,p in P.items():
    c,j=call('POST','/auth/v1/token?grant_type=password',body={'email':p['email'],'pw':None,'password':p['pw']})
    assert c==200,(n,c,j);T[n]=j['access_token']
print('accounts ok',len(T))
R=[]
def chk(name,ok,info=''): R.append((name,ok));print(('PASS ' if ok else 'FAIL ')+name,str(info)[:150])
rest=lambda m,p,t,b=None,h=None:call(m,'/rest/v1/'+p,t,b,hdr=h)
def space(n):
    c,j=rest('GET','spaces?select=id,code',T[n]);return j[0] if c==200 and j else None
# 방 없는 사람(b2)이 볼 수 있는 것
c,j=rest('GET','items?select=id',T['b2']);chk('방 없는 사람: 글 0건',c==200 and j==[],(c,j))
c,j=rest('GET','spaces?select=id',T['b2']);chk('방 없는 사람: 방 0개',c==200 and j==[],(c,j))
c,j=rest('GET','members?select=user_id',T['b2']);chk('방 없는 사람: 사람 0명',c==200 and j==[],(c,j))
# 방 만들기
for a,b in [('a1','a2')]:
    if not space(a): c,j=rest('POST','rpc/create_space',T[a],{'p_name':'시험A','p_start':'2026-01-01'});assert c==200,(c,j)
    if not space(b): c,j=rest('POST','rpc/join_space',T[b],{'p_code':space(a)['code'],'p_name':'시험A2'});assert c in(200,204),(c,j)
SA=space('a1')
c,j=rest('POST','rpc/join_space',T['b2'],{'p_code':SA['code'],'p_name':'침입'});chk('꽉 찬 방에 세 번째 사람 못 들어옴',c>=400 and 'URI_FULL' in str(j),(c,j))
c,j=rest('POST','rpc/join_space',T['b2'],{'p_code':'ZZZZZZZZZZ','p_name':'침입'});chk('틀린 초대 코드 거절',c>=400 and 'URI_BAD_CODE' in str(j),(c,j))
c,j=rest('POST','items',T['b2'],{'id':'t-noroom','space_id':SA['id'],'data':{'x':1}});chk('방 없는 사람이 남의 방에 글 못 넣음',c>=400,(c,j))
if not space('b1'): c,j=rest('POST','rpc/create_space',T['b1'],{'p_name':'시험B','p_start':'2026-01-01'});assert c==200,(c,j)
if not space('b2'): c,j=rest('POST','rpc/join_space',T['b2'],{'p_code':space('b1')['code'],'p_name':'시험B2'});assert c in(200,204),(c,j)
SB=space('b1');assert SA['id']!=SB['id']
up={'Prefer':'resolution=merge-duplicates'}
def seed(n,S,x):
    for i,d in [(f't-item-{x}',{'id':f't-item-{x}','title':f'{x} 비밀 기록','status':'bucket'}),(f'msg-t-{x}',{'id':f'msg-t-{x}','by':P[n]['id'],'text':f'{x} 비밀 대화','at':1})]:
        c,j=rest('POST','items',T[n],{'id':i,'space_id':S['id'],'data':d},up);assert c in(200,201),(c,j)
    if call('GET',f"/storage/v1/object/authenticated/photos/{S['id']}/t-photo-{x}.jpg",T[n])[0]==200: return
    c,j=call('POST',f"/storage/v1/object/photos/{S['id']}/t-photo-{x}.jpg",T[n],raw=b'\xff\xd8\xff\xe0'+b'0'*64+b'\xff\xd9',ct='image/jpeg',hdr={'x-upsert':'true'});assert c==200,(c,j)
seed('a1',SA,'A');seed('b1',SB,'B')
c,j=rest('GET','items?select=id',T['a2']);chk('같은 커플은 서로 글이 보임',c==200 and {'t-item-A','msg-t-A'}<= {r['id'] for r in j},(c,len(j)))
B=T['b1']
c,j=rest('GET','items?select=id,space_id',B);chk('B가 전체 글을 달라고 해도 자기 방 것만',c==200 and all(r['space_id']==SB['id'] for r in j) and len(j)==2,(c,j))
c,j=rest('GET','items?select=id&id=eq.t-item-A',B);chk('B가 A 기록을 번호로 직접 요청 → 없음',j==[],(c,j))
c,j=rest('GET','items?select=id&id=like.msg-*',B);chk('B가 대화 전체 요청 → 자기 것만',[r['id'] for r in j]==['msg-t-B'],(c,j))
c,j=rest('GET',f"items?select=id&space_id=eq.{SA['id']}",B);chk('B가 A 방 번호로 요청 → 없음',j==[],(c,j))
c,j=rest('GET','spaces?select=id,code',B);chk('B는 자기 방만 보임(남의 초대 코드 안 보임)',[r['id'] for r in j]==[SB['id']],(c,len(j)))
c,j=rest('GET','members?select=user_id',B);chk('B는 자기 커플 두 명만 보임',{r['user_id'] for r in j}=={P['b1']['id'],P['b2']['id']},(c,len(j)))
rep={'Prefer':'return=representation'}
c,j=rest('PATCH','items?id=eq.t-item-A',B,{'data':{'hacked':1}},rep);chk('B가 A 기록 고치기 → 0건',j==[],(c,j))
c,j=rest('DELETE','items?id=eq.t-item-A',B,None,rep);chk('B가 A 기록 지우기 → 0건',j==[],(c,j))
c,j=rest('DELETE',f"items?space_id=eq.{SA['id']}",B,None,rep);chk('B가 A 방 통째로 지우기 → 0건',j==[],(c,j))
c,j=rest('POST','items',B,{'id':'t-evil','space_id':SA['id'],'data':{'x':1}});chk('B가 A 방에 글 넣기 → 거절',c>=400,(c,j))
c,j=rest('POST','items',B,{'id':'t-item-A','space_id':SB['id'],'data':{'hacked':1}},up);chk('B가 A 기록 번호로 덮어쓰기 → 거절',c>=400,(c,j))
c,j=rest('PATCH','items?id=eq.t-item-B',B,{'space_id':SA['id']},rep);chk('B가 자기 글을 A 방으로 옮기기 → 거절',c>=400 or j==[],(c,j))
c,j=rest('PATCH',f"spaces?id=eq.{SA['id']}",B,{'data':{'hacked':1}},rep);chk('B가 A 방 설정 바꾸기 → 0건',j==[],(c,j))
c,j=rest('PATCH',f"members?user_id=eq.{P['a1']['id']}",B,{'name':'해킹'},rep);chk('B가 A 이름 바꾸기 → 0건',j==[],(c,j))
c,j=rest('PATCH',f"members?user_id=eq.{P['b1']['id']}",B,{'space_id':SA['id']},rep);chk('B가 자기를 A 방 사람으로 바꾸기 → 거절',c>=400 or j==[],(c,j))
c,j=rest('POST','members',B,{'space_id':SA['id'],'user_id':P['b1']['id'],'name':'x'});chk('B가 A 방 명단에 자기 넣기 → 거절',c>=400,(c,j))
c,j=rest('POST','rpc/join_space',B,{'p_code':SA['code'],'p_name':'x'});chk('이미 방 있는 B가 A 방 들어가기 → 거절',c>=400,(c,j))
for t in ['push_subs','push_config']:
    c,j=rest('GET',t+'?select=*',B);chk(f'로그인한 사람도 {t} 못 봄',c>=400 or j==[],(c,j))
# 확인: A 자료 멀쩡한가
c,j=rest('GET','items?select=data&id=eq.t-item-A',T['a1']);chk('공격 뒤 A 기록 그대로',j and j[0]['data'].get('title')=='A 비밀 기록' and 'hacked' not in j[0]['data'],(c,j))
c,j=rest('GET','spaces?select=data',T['a1']);chk('공격 뒤 A 방 설정 그대로',j and 'hacked' not in j[0]['data'],(c,j))
c,j=rest('GET','members?select=space_id&user_id=eq.'+P['b1']['id'],B);chk('B는 여전히 B 방 소속',j and j[0]['space_id']==SB['id'],(c,j))
# 사진
pa=f"photos/{SA['id']}/t-photo-A.jpg"
c,j=call('GET','/storage/v1/object/authenticated/'+pa,B);chk('B가 A 사진 내려받기 → 거절',c>=400,(c,j))
c,j=call('GET','/storage/v1/object/public/'+pa);chk('로그인 없이 A 사진 주소로 열기 → 거절',c>=400,(c,j))
c,j=call('POST','/storage/v1/object/list/photos',B,{'prefix':SA['id']+'/','limit':10});chk('B가 A 사진 목록 보기 → 없음',j==[],(c,j))
c,j=call('POST','/storage/v1/object/list/photos',B,{'prefix':'','limit':100});chk('B가 전체 폴더 목록 → 자기 것만',c==200 and all(r['name']==SB['id'] for r in j),(c,[r['name'][:8] for r in j] if isinstance(j,list) else j))
c,j=call('POST',f"/storage/v1/object/photos/{SA['id']}/t-evil.jpg",B,raw=b'\xff\xd8\xff\xd9',ct='image/jpeg');chk('B가 A 폴더에 사진 올리기 → 거절',c>=400,(c,j))
c,j=call('POST',f"/storage/v1/object/sign/{pa}",B,{'expiresIn':60});chk('B가 A 사진 공유 주소 만들기 → 거절',c>=400,(c,j))
c,j=call('DELETE','/storage/v1/object/photos',B,{'prefixes':[f"{SA['id']}/t-photo-A.jpg"]});
c2,j2=call('GET','/storage/v1/object/authenticated/'+pa,T['a1']);chk('B가 A 사진 지우기 시도 뒤에도 사진 남아 있음',c2==200,(c,j,c2))
c,j=call('GET','/storage/v1/object/authenticated/'+pa,T['a2']);chk('같은 커플은 사진이 보임',c==200,c)
# 알림: B가 보내도 A에게 안 감(구독 0이라 sent 0)
c,j=call('POST','/functions/v1/notify',B,{'action':'send','kind':'chat','text':'x'});chk('알림은 자기 커플에게만(받는 폰 0대)',c==200 and j.get('sent')==0,(c,j))
if '--clean' in sys.argv:
    for n,S,x in [('a1',SA,'A'),('b1',SB,'B')]:
        print('clean',x,rest('DELETE','items?id=like.*t-*',T[n],None,rep)[1],call('DELETE','/storage/v1/object/photos',T[n],{'prefixes':[f"{S['id']}/t-photo-{x}.jpg"]})[0])
        print(' left',rest('GET','items?select=id',T[n])[1],call('POST','/storage/v1/object/list/photos',T[n],{'prefix':S['id']+'/','limit':10})[1])
f=[n for n,o in R if not o];print(f'\n{len(R)-len(f)}/{len(R)} pass; FAIL:',f)
