"""Ephemeral synthetic Hide/Ready member-profile browser smoke.
No paid endpoints, real family data, Netlify changes, or production token.
Launches one bounded Chrome, tests original HTML+JS under mock same-origin
central APIs, captures 390px/1280px UI evidence, then kills process tree.
"""
import asyncio,base64,datetime,http.server,json,pathlib,re,shutil,subprocess,tempfile,threading,time,urllib.parse,urllib.request
import websockets
from functools import partial

ROOT=pathlib.Path(__file__).resolve().parents[1]
RECEIPTS=pathlib.Path(r'D:\YKH Dropbox\YKH_PERSONAL\YKH_1본부\Archi Grow\WORKBENCH\RECEIPTS')
BROWSER=pathlib.Path(r'C:\Program Files\Google\Chrome\Application\chrome.exe')
if not BROWSER.is_file():raise RuntimeError('CHROME_BINARY_NOT_INSTALLED')
TOKEN='BROWSER_SYNTHETIC_FIXTURE_ONLY_12345'
FAMILY='FAMILY_SYNTHETIC_BROWSER'
CHILD='CHILD_BROWSER_A'
DATE='2026-11-24'
PROFILE={'member_id':CHILD,'profile_version':2,'display_name':'SYNTHETIC_CHILD',
  'legal_name':'SYNTHETIC_CHILD','nickname':'SYNTHETIC_CHILD',
  'family_role':'CHILD','birth_date':'2015-03-01','school_stage':'E5',
  'share_name_mode':'NAME_NICKNAME','status':'CONFIRMED',
  'updated_at':'2026-11-24T08:00:00Z'}
SNAPSHOT={'family_id':FAMILY,'member_id':CHILD,
  'record_type':'PLANNER_SNAPSHOT','record_id':'ready-planner-current-v1',
  'status':'CONFIRMED','source_app':'ready-set',
  'payload':{'planner':{'days':{DATE:{'tasks':[{
    'id':'p1','title':'SYNTHETIC_ENGLISH_12',
    'volume':'word 1-12','subject':'ENGLISH','status':'PLANNED'
  }]}}},'foundation':{}}}
class Handler(http.server.SimpleHTTPRequestHandler):
  def __init__(self,*a,**kw):super().__init__(*a,directory=str(ROOT),**kw)
  def log_message(self,*a):pass
  def json_reply(self,status,body):
    blob=json.dumps(body,ensure_ascii=False).encode('utf-8')
    self.send_response(status);self.send_header('content-type','application/json; charset=utf-8')
    self.send_header('cache-control','no-store')
    self.send_header('content-length',str(len(blob)));self.end_headers();self.wfile.write(blob)
  def do_GET(self):
    p=urllib.parse.urlsplit(self.path)
    if p.path in ['/','/index.html']:
      doc=(ROOT/'index.html').read_text('utf-8')
      target='<script src="./taky-google-account-auth-v1.js?v=20260930-accountauth2"></script>'
      assert target in doc
      # Browser fixture uses the real app/auth/adapter JS, but synthetic
      # family runtime instead of starting actual Google sign-in.
      fixture=("window.TAKY_FAMILY_RUNTIME={apiBaseUrl:location.origin,"
      "getToken:async()=>"+json.dumps(TOKEN)+","
      "getFamilyId:async()=>"+json.dumps(FAMILY)+","
      "currentSession:async()=>({family_id:"+json.dumps(FAMILY)+","
      "self_member_id:'PARENT_BROWSER',"
      "authorized_member_ids:['PARENT_BROWSER',"+json.dumps(CHILD)+"]}),"
      "fetchImpl:fetch};")
      doc=doc.replace(target,'<script>'+fixture+'</script>',1)
      payload=doc.encode('utf-8')
      self.send_response(200);self.send_header('content-type','text/html; charset=utf-8')
      self.send_header('content-length',str(len(payload)));self.end_headers();self.wfile.write(payload);return
    if p.path=='/api/family/user-data':
      query=urllib.parse.parse_qs(p.query)
      if query.get('member_id')==[CHILD] and query.get('family_id')==[FAMILY] and \
        self.headers.get('authorization')=='Bearer '+TOKEN:
        return self.json_reply(200,{'ok':True,'record':SNAPSHOT,'etag':'TEST_SYNTHETIC_ETAG_1'})
      return self.json_reply(403,{'ok':False,'reason':'SYNTHETIC_SCOPE_MISMATCH'})
    return super().do_GET()
  def do_POST(self):
    path=urllib.parse.urlsplit(self.path).path
    if self.headers.get('authorization')!='Bearer '+TOKEN:
      return self.json_reply(401,{'ok':False,'reason':'SYNTHETIC_BEARER_REQUIRED'})
    amount=int(self.headers.get('content-length') or 0)
    if amount>100000:return self.json_reply(413,{'ok':False})
    data=json.loads(self.rfile.read(amount).decode('utf-8') or '{}')
    if path=='/api/family/member-profile':
      if data.get('family_id')==FAMILY and data.get('member_id')==CHILD and data.get('action')=='GET':
        return self.json_reply(200,{'ok':True,'found':True,'etag':'TEST_PROFILE_ETAG_1','projection':PROFILE})
      return self.json_reply(403,{'ok':False,'reason':'SCOPE_MISMATCH'})
    if path=='/api/family/character-profile':
      return self.json_reply(200,{'ok':True,'found':False})
    if path=='/api/learning/term-recommendations':
      return self.json_reply(404,{'ok':False,'reason':'MOCK_NOT_DEPLOYED'})
    return self.json_reply(404,{'ok':False,'reason':'FIXTURE_ROUTE_NOT_AVAILABLE'})
def chrome_page():
  with urllib.request.urlopen('http://127.0.0.1:49297/json',timeout=2) as r:
    items=json.load(r)
  pages=[item for item in items if item.get('type')=='page' and item.get('webSocketDebuggerUrl')]
  if not pages:raise RuntimeError('CDP_PAGE_NOT_READY')
  return pages[0]['webSocketDebuggerUrl']
async def test(wsurl,site):
  exceptions=[]
  async with websockets.connect(wsurl,max_size=9*1024*1024,origin='http://127.0.0.1') as websocket:
    counter=0
    async def call(method,params=None):
      nonlocal counter
      counter+=1;i=counter
      await websocket.send(json.dumps({'id':i,'method':method,'params':params or {}}))
      while True:
        msg=json.loads(await asyncio.wait_for(websocket.recv(),12))
        if msg.get('method')=='Runtime.exceptionThrown':
          desc=msg.get('params',{}).get('exceptionDetails',{}).get('text','')
          exceptions.append(desc)
        if msg.get('id')==i:
          if 'error' in msg:raise RuntimeError(method+': '+str(msg['error']))
          return msg.get('result',{})
    await call('Page.enable')
    await call('Runtime.enable')
    output=[]
    query=urllib.parse.urlencode({'from_app':'ready-set','session_id':'session_browser',
      'task_id':'task_browser','child_id':CHILD,'school_stage':'E1',
      'ready_planner_id':'p1','ready_planner_date':DATE,
      'ready_input_contract':'PLANNER_SNAPSHOT_V1','subject':'SCIENCE'})
    for width,height,mobile in [(375,812,True),(390,844,True),(402,874,True),(1280,800,False)]:
      await call('Emulation.setDeviceMetricsOverride',{
        'width':width,'height':height,'deviceScaleFactor':1,'mobile':mobile})
      await call('Page.navigate',{'url':site+'/?'+query})
      await asyncio.sleep(2.7)
      js="""(() => {
        const m=window.HideMemberProfileConsumerV1?.status?.();
        const p=window.HideReadyPlannerConsumerV1?.status?.();
        const profile=document.getElementById('hideCentralProfileStatus');
        const planner=document.getElementById('readyAssignmentHandoff');
        return {
          profile_state:m?.state||'MISSING',member:m?.member_id||null,
          user_name:typeof S==='undefined'?null:S.profile?.displayName,
          grade:typeof S==='undefined'?null:S.profile?.school_grade,
          planner_state:p?.state||'MISSING',planner_title:p?.task?.title||null,
          profile_visible:!!profile&&getComputedStyle(profile).display!=='none',
          planner_visible:!!planner&&getComputedStyle(planner).display!=='none',
          scrolled_width:document.documentElement.scrollWidth,
          viewport:window.innerWidth,body_scroll_width:document.body.scrollWidth,
          app_loaded:!!document.getElementById('app'),
          onboarding_done:typeof S!=='undefined'&&S.onboardingDone,
          profile_text:profile?.innerText?.slice(0,85)||null,
          ready_text:planner?.innerText?.slice(0,85)||null
        };
      })()"""
      evaluated=await call('Runtime.evaluate',{'expression':js,
        'returnByValue':True,'awaitPromise':True})
      detail=evaluated.get('result',{}).get('value')
      if not isinstance(detail,dict):raise RuntimeError('JS_BROWSER_RESULT_INVALID: '+str(evaluated)[:1000])
      detail['expected_width']=width
      detail['viewport_overflow']=detail['scrolled_width']>detail['viewport']+1
      shot=await call('Page.captureScreenshot',{'format':'png','captureBeyondViewport':False})
      image=base64.b64decode(shot['data'])
      dest=RECEIPTS/('TAKY_HIDE_PROFILE_LOCAL_BROWSER_'+str(width)+'_20261124.png')
      dest.write_bytes(image)
      detail['screenshot_file']=str(dest)
      output.append(detail)
      print('BROWSER_REAL_DOM',json.dumps(detail,ensure_ascii=False),flush=True)
    return output,exceptions
def main():
  server=http.server.ThreadingHTTPServer(('127.0.0.1',0),Handler)
  runner=threading.Thread(target=server.serve_forever,daemon=True);runner.start()
  address='http://127.0.0.1:'+str(server.server_address[1])
  userdir=pathlib.Path(tempfile.mkdtemp(prefix='TAKY_HIDE_QA_CHROME_'))
  proc=None
  try:
    args=[str(BROWSER),'--headless=new','--no-first-run',
      '--no-default-browser-check','--disable-extensions',
      '--disable-background-networking','--disable-gpu',
      '--remote-debugging-port=49297','--remote-allow-origins=*',
      '--user-data-dir='+str(userdir),'about:blank']
    proc=subprocess.Popen(args,stdout=subprocess.DEVNULL,stderr=subprocess.DEVNULL)
    url=None
    for _ in range(50):
      try:url=chrome_page();break
      except Exception:time.sleep(0.16)
    if not url:raise RuntimeError('CHROME_CDP_UNAVAILABLE')
    views,exceptions=asyncio.run(test(url,address))
    passing=all(v['profile_state']=='BOUND' and v['planner_state']=='BOUND'
      and v['user_name']=='SYNTHETIC_CHILD' and v['grade']==5
      and v['planner_title']=='SYNTHETIC_ENGLISH_12' and
      v['profile_visible'] and v['planner_visible'] and
      not v['viewport_overflow'] and v['onboarding_done'] for v in views)
    print('SYNTHETIC_BROWSER_RESULT',json.dumps({
      'result':'PASS' if passing else 'HOLD',
      'viewports':[v['expected_width'] for v in views],
      'script_exceptions':exceptions[-5:],
      'real_account':False,'real_deployment':False,'photos_shared':False
    },ensure_ascii=False),flush=True)
    if not passing:raise RuntimeError('DOM_ACCEPTANCE_FAILED')
  finally:
    server.shutdown();server.server_close()
    if proc is not None:
      subprocess.run(['taskkill','/PID',str(proc.pid),'/T','/F'],
        stdout=subprocess.DEVNULL,stderr=subprocess.DEVNULL,timeout=6)
    shutil.rmtree(userdir,ignore_errors=True)
if __name__=='__main__':main()
