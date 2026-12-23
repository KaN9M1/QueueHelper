'use strict'
// Runs in the extension's isolated world. Read the page as text, never evaluate it.
function offer(before){
 if(location.origin!=='https://one.google.com'||location.pathname!=='/ai-student')return {error:'优惠页面已变化'}
 if(before!==undefined&&performance.timeOrigin===before)return {reason:'正在等待刷新后的新页面'}
 const code='g1.play.2tb.ai.student:monthly-transit'
 let offerPath=null
 const found=new Set()
 for(const script of document.scripts){
  const raw=script.textContent||''
  if(!raw.includes('services.sheerid.com'))continue
  const source=raw.replace(/\\u(0026|002f|003a|003d|003f)/gi,(_,n)=>String.fromCharCode(Number.parseInt(n,16)))
                  .replace(/\\\//g,'/').replace(/&amp;/g,'&')
  const pattern=/https:\/\/services\.sheerid\.com\/verify\/[0-9a-fA-F]{24}[^\s"'<>\\\x60]*/g
  for(const m of source.matchAll(pattern)){
   const value=/["'\x60]/.test(source[m.index-1]||'')?m[0]:m[0].split(/[),;\]}]/,1)[0]
   try{
    const u=new URL(value)
    if(!/^\/verify\/[0-9a-fA-F]{24}\/?$/.test(u.pathname))continue
    const currentPath=u.pathname.replace(/\/$/,'')
    if(offerPath&&offerPath!==currentPath)return {error:'检测到多个不同的验证项目，已停止'}
    offerPath=currentPath
    found.add(u.href)
   }catch{}
  }
 }
 if(found.size<2)return {reason:'Google One 页面中找到 '+found.size+' 条不同的验证链接，需要至少两条'}
 try{
  const u=new URL([...found][1]),q=u.searchParams
  if(u.origin!=='https://services.sheerid.com'||u.username||u.password||u.hash||
     [...q].length!==2||!/^[0-9a-f]{24}$/i.test(q.get('verificationId')||''))throw Error()
  const back=new URL(q.get('redirectUrl'))
  if(back.origin!=='https://one.google.com'||!/^\/u\/\d+\/ai-student$/.test(back.pathname)||
     back.username||back.password||back.hash||back.searchParams.getAll('sc').length!==1)throw Error()
  const sc=back.searchParams.get('sc').replace(/-/g,'+').replace(/_/g,'/')
  const sku=atob(sc.padEnd(Math.ceil(sc.length/4)*4,'=')).match(/g1\.play\.[a-z0-9._-]+(?::[a-z0-9._-]+)+/i)?.[0]
  if(sku!==code)return {error:'第二项不是指定的 2TB 学生套餐，未发送'}
  return {url:u.href}
 }catch{return {error:'第二项的验证编号或 Google One 返回地址不符合预期，未发送'}}
}
function chat(mode,previous,url,receipt=null,expectedSeconds=undefined){
 const fail=error=>({error})
 if(location.origin!=='https://web.telegram.org'||location.pathname!=='/k/'||location.hash!=='#@sheeridvn_bot')return fail('机器人地址不匹配')
 const visible=e=>e&&e.getClientRects().length&&getComputedStyle(e).visibility!=='hidden'
 const center=document.querySelector('#column-center')
 if(!center)return fail('请打开 Telegram Web K')
 const find=(root,sel)=>[...root.querySelectorAll(sel)].filter(visible)
 const onscreen=e=>{
  const r=e.getBoundingClientRect()
  return r.bottom>0&&r.top<innerHeight&&r.right>0&&r.left<innerWidth
 }
 const peer='8045138039'
 const selector='.bubble[data-mid], [data-mid][data-peer-id]:not(.reply):not(.reply-content)'
 const candidates=find(center,selector).filter(e=>!e.closest('.pinned-message,.topbar,.reply,.reply-content,.chat-input')&&!e.parentElement.closest(selector))
 const groups=new Map()
 for(const e of candidates){
  const group=e.closest('.bubbles-inner')||e.closest('.bubbles, [role="log"], [aria-label="Message history"]')||e.closest('.scrollable')
  if(!group)continue
  if(!groups.has(group))groups.set(group,[])
  groups.get(group).push(e)
 }
 // During Telegram transitions a second rendered history or a preview can overlap the chat.
 const active=[...groups].filter(([g,rows])=>rows.some(onscreen))
 const diag='（消息 '+candidates.length+'，消息区 '+groups.size+'，可见区 '+active.length+'）'
 let choices=active
 if(active.length>1){
  const eligible=active.filter(([g,rows])=>{
   if(g.closest?.('[inert],[aria-hidden="true"]'))return false
   return !rows.some(e=>e.dataset.peerId&&e.dataset.peerId!==peer)
  })
  // Prefer a real message list over unrelated data-mid elements. Never choose by size or order.
  const histories=eligible.filter(([g,rows])=>rows.some(e=>e.matches?.('.bubble[data-mid]')))
  choices=histories.length?histories:eligible
  if(choices.length>1&&mode==='wait'&&receipt?.sent){
   const exact=choices.filter(([g,rows])=>rows.some(e=>e.dataset.mid===receipt.sent&&e.classList.contains('is-out')&&
    (e.querySelector('.message')||e).innerText.replace(/\s/g,'').includes(url)))
   if(exact.length===1&&exact[0][1].some(e=>e.dataset.peerId===peer))choices=exact
  }
  if(choices.length>1&&document.elementsFromPoint){
   // Only consider topmost bubbles; a hidden duplicate can still have a nonzero bounding box.
   const front=choices.filter(([g,rows])=>rows.some(e=>{
    if(!onscreen(e))return false
    const r=e.getBoundingClientRect()
    const x=(Math.max(0,r.left)+Math.min(innerWidth,r.right))/2
    const y=(Math.max(0,r.top)+Math.min(innerHeight,r.bottom))/2
    const hit=document.elementsFromPoint(x,y)[0]
    return hit&&(hit===e||e.contains(hit))
   }))
   if(front.length===1&&front[0][1].some(e=>e.dataset.peerId===peer))choices=front
  }
 }
 if(choices.length!==1)return {layoutPending:true,diag}
 const [pane,rows]=choices[0]
 const scope=pane.closest('.chat')||center
 const list=rows.filter(e=>!e.classList.contains('service'))
 const ids=new Set(list.map(e=>e.dataset.peerId).filter(Boolean))
 if(ids.size&&([...ids].some(id=>id!==peer)))return fail('当前会话编号与目标机器人不一致，已停止')
 const norm=s=>(s||'').normalize('NFKC').replace(/[\s\u200b-\u200f\ufeff]/g,'').toLowerCase()
 const heads=find(scope,'.chat-info, .topbar, .chat-info-container, .chat-topbar, header, [role="banner"], .user-title, .peer-title').filter(e=>onscreen(e)&&!pane.contains(e)&&!e.closest('.bubble,.pinned-message,.reply,.chat-input'))
 const titleOK=heads.some(h=>[h,...h.querySelectorAll('span,div,b,strong,bdi,peer-title')].some(e=>visible(e)&&onscreen(e)&&norm(e.innerText||e.textContent)==='sheeridvn'))
 const peerOK=list.length>0&&list.at(-1).dataset.peerId===peer&&ids.size===1
 if(!titleOK&&!peerOK)return fail('未匹配机器人标题或会话编号（标题元素 '+heads.length+'）'+diag)
 const scroll=pane.closest('.scrollable')||pane.parentElement
 if(!onscreen(list.at(-1)||pane)||scroll.scrollHeight-scroll.scrollTop-scroll.clientHeight>50){
  // Return before any draft, send or confirmation action. Re-query the live chat after layout settles.
  scroll.scrollTop=scroll.scrollHeight
  return {scrollPending:true}
 }
 const last=list.at(-1)
 if(!last)return fail('找不到最近消息')
 const mid=e=>e.dataset.mid
 const out=e=>e.classList.contains('is-out')
 const body=e=>(e.querySelector('.message')||e).innerText.replace(/\s/g,'')
 const content=e=>body(e).normalize('NFKC').replace(/[\u200b-\u200f\ufeff]/g,'')
 const accepted=e=>!out(e)&&/(?:已成功|已)(?:入队|加入(?:验证|审核|排队)?队列|进入(?:验证|审核|排队)?队列|排上队)|(?:排队|入队|加入队列)成功|正在排队|当前排队位置[:为]?\d+|验证已成功完成|^✅?验证成功[!。]/.test(content(e))&&!/未能|尚未|没有|并未|未成功|不代表|如果|是否|失败|已满|取消/.test(content(e))
 const full=e=>!out(e)&&/(?:当前)?(?:验证|审核)?队列(?:已满|已爆满|满了)/.test(content(e))&&!/已入队|加入队列|进入队列|排队成功|已提交|处理中|已受理|扣费|限制|频繁|封禁|如果|若队列|可能已满|并未|是否|充值|余额不足|已扣/.test(content(e))
 const queueText=content(last)
 const incoming=!out(last)
 let tracking=mode==='queueRead'||mode==='queueClick'
 // Handle the bot's inline Continue button before classifying the card body.
 const inlineButtons=()=>[...(last.querySelectorAll?.('.reply-markup-button, .reply-markup button, .reply-markup [role="button"], .inline-keyboard button, .reply-markup-row > button')||[])].filter(visible)
 const label=b=>b.innerText.normalize('NFKC').replace(/[\s✅✔☑️👍\u200b-\u200f\ufeff]/gu,'')
 const targetButton=incoming&&inlineButtons().find(b=>label(b)==='继续验证')
 if(targetButton){
  if(mode==='inspect')return {continuePreview:true}
  const sent=list.findLast(out)
  const token={sent:sent?mid(sent):null,card:mid(last)}
  const result={card:mid(last),task:null,hold:'已点击继续验证，等待机器人回复',continued:true}
  const duplicate=last.dataset.queueHelperClicked||sent?.dataset?.continueClicked===token.sent||
   (mode==='wait'&&receipt)||(tracking&&previous?.continued)
  if(!duplicate){
   if(targetButton.disabled||targetButton.closest('a,[href],[data-url],[aria-disabled="true"],.disabled')||targetButton.querySelector('a,[href]'))return fail('继续验证按钮不可用或为外部链接')
   last.dataset.queueHelperClicked='1'
   if(sent)sent.dataset.continueClicked=token.sent
   targetButton.click()
   if(mode==='wait')return {clicked:true,token}
  }
  return mode==='wait'?{pending:true}:result
 }
 if(mode==='inspect')mode='resume'
 // A full-queue reply after a delayed confirmation resumes the normal retry timer.
 if(tracking&&(previous?.continued||previous?.hold==='已收到链接，等待明确排队状态')&&full(last)){mode='check';tracking=false}
 const writing=mode==='send'||mode==='submit'
 const task=queueText.match(/任务(?:编号|ID)?[:#]?([a-z0-9_-]{4,64})/i)?.[1]||null
 const rank=queueText.match(/排队中[:(]*#?(\d+)/)?.[1]||null
 const received=incoming&&/^[^\p{L}\p{N}]*Bot已收到SheerID链接/iu.test(queueText)
 const processing=incoming&&queueText.match(/后台检查中|正在处理/)?.[0]
 const inQueue=incoming&&queueText.includes('排队中')&&!/不在排队中|未在排队中|已取消|排队中断/.test(queueText)
 const expired=incoming&&queueText.includes('验证链接已过期')&&!/如果|假如|若验证|是否|可能|已扣费|已扣款|验证成功|已取消|余额不足/.test(queueText)
 const finished=incoming&&/验证成功|验证失败|已完成|已取消|任务取消成功|已终止|已过期|任务不存在|已失效/.test(queueText)
 if(tracking&&previous?.task&&task&&task!==previous.task)return fail('任务编号已改变，未操作其他任务')
 if(tracking&&!incoming)return fail('聊天中出现新的发送记录，停止刷新')
 if(mode==='wait'&&mid(last)===previous)return {pending:true}
 if(expired&&mode==='wait'){
  const i=list.findLastIndex(out)
  if(i<1||mid(list[i-1])!==previous||!body(list[i]).includes(url)||(receipt&&mid(list[i])!==receipt.sent))return fail('过期提示与本轮链接无法对应，未重新提交')
 }
 if(!expired&&(tracking||received||processing||inQueue||mode==='monitor'||(finished&&!full(last)&&mode!=='wait'))){
  if(writing)return fail('任务状态已改变，停止发送')
  if(finished&&!processing)return {done:true,accepted:true}
  const info={card:mid(last),task:task||(tracking?previous?.task:null),rank,continued:!!((tracking&&previous?.continued)||(mode==='wait'&&receipt))}
  if(processing)return {...info,hold:processing}
  if(!inQueue){
   if(received||tracking)return {...info,hold:tracking&&previous?.hold||'已收到链接，等待明确排队状态'}
   return fail('未找到排队任务，未提交链接')
  }
  info.queued=true
  info.accepted=true
  const sameCard=tracking&&previous?.card===mid(last)
  const buttons=[...(last.querySelectorAll?.('.reply-markup-button, .reply-markup button, .reply-markup [role="button"], .inline-keyboard button, .reply-markup-row > button')||[])].filter(visible)
  const refresh=buttons.filter(b=>/^(?:🔄|🔃|↻)?刷新排队$/u.test(b.innerText.normalize('NFKC').replace(/[\s\u200b-\u200f\ufeff\ufe0f]/gu,'')))
  if(refresh.length>1)return fail('发现多个刷新排队按钮，已暂停')
  const b=refresh[0]
  info.ready=!!(b&&!b.disabled&&!b.closest('a,[href],[data-url],[aria-disabled="true"],.disabled')&&!b.querySelector('a,[href]'))
  if(mode==='queueClick'&&info.ready&&(sameCard||(task&&task===previous?.task))){
   b.click()
   info.refreshed=true
  }
  return info
 }
 if(!expired&&mode==='wait'){
  if(mid(last)===previous||out(last))return {pending:true}
  const i=list.findLastIndex(out)
  if(i<1||!body(list[i]).includes(url)||mid(list[i-1])!==previous)return fail('无法确认本轮链接与回复，已停止')
  if(receipt&&mid(list[i])!==receipt.sent)return fail('确认后有新的发送记录，已停止')
  const replies=list.slice(i+1)
  if(replies.some(accepted))return {accepted:true}
  if(replies.some(e=>/余额不足|已扣款|已扣费|操作频繁|访问受限|封禁|链接失效|验证失败/.test(content(e))))return fail('收到费用、限制或失败提示，请查看聊天')
  if(!full(last)){
   if(receipt)return {pending:true}
   const text=content(last)
   const buttons=[...(last.querySelectorAll?.('.reply-markup-button, .reply-markup button, .reply-markup [role="button"], .inline-keyboard button, .reply-markup-row > button')||[])].filter(visible)
   if(!buttons.length)return {pending:true}
   const checked=text
   if(/充值|续费|订阅|转账|加速|购买|升级|套餐变更|验证码|登录|余额不足|已满|超时|失效|失败|频繁|限制|封禁|[¥$€£₫]|人民币|美元|VND|USD/i.test(checked))return fail('回复涉及其他操作或异常，未确认')
   const matches=buttons.filter(b=>/^(?:确认|确定|确认验证|确认入队|确认排队|确认提交|确认开始验证|确认提交验证|确认加入队列|开始验证|Confirm|Confirmverification|Xácnhận)(?:\(?50(?:xu|cash)\)?)?$/iu.test(label(b)))
   if(matches.length!==1)return fail('未找到唯一的验证确认按钮，请查看聊天')
   const b=matches[0]
   if(b.disabled||b.closest('a,[href],[data-url],[aria-disabled="true"],.disabled')||b.querySelector('a,[href]'))return fail('按钮不可用或为外部链接')
   const request=text+' '+label(b)
   if(!/验证|入队|排队|加入队列|SheerID|GoogleOne|verification|xácminh/i.test(request))return fail('无法确认请求用途')
   const prices=[...request.matchAll(/(\d+(?:[.,]\d+)?)(?:xu|cash|积分|金币|点数|元)/gi)]
   if(prices.some(m=>m[1]!=='50'||!/(xu|cash)$/i.test(m[0]))||
      /(?:费用|价格|扣除|扣费|消耗|支付|收费|cost|price)[:为]?(?!50(?:xu|cash))(?=\d)/i.test(request)||
      (/费用|价格|扣除|扣费|消耗|支付|收费|cost|price/i.test(request)&&!prices.length))return fail('费用与授权不符或无法核对，未确认')
   const ids=[...request.matchAll(/verificationId=([a-f0-9]+)/gi)]
   if(ids.some(m=>m[1]!==new URL(url).searchParams.get('verificationId')))return fail('验证编号不匹配')
   if(last.dataset.queueHelperClicked)return fail('已点击，禁止重复确认')
   last.dataset.queueHelperClicked='1'
   const token={sent:mid(list[i]),card:mid(last)}
   b.click()
   return {clicked:true,token}
  }
 }
 if(mode==='resume'){
  if(accepted(last))return {accepted:true}
  if(out(last)&&/https:\/\/services\.sheerid\.com\/verify\/[0-9a-fA-F]{24}\//.test(body(last)))return {awaiting:mid(last)}
 }
 if(!expired&&!full(last))return fail(out(last)?'上一条仍在等待回复，未重复提交':'最新回复不是满队提示，可能已入队，请查看 Telegram')
 const boxes=find(scope,'.input-message-input[contenteditable="true"], .chat-input [contenteditable="true"][role="textbox"], [contenteditable="true"][aria-label="Message"]').filter(onscreen)
 if(boxes.length!==1)return fail('已识别机器人，但可见输入框数量为 '+boxes.length)
 const box=boxes[0]
 // Parse only a retry instruction on a verified queue-full reply.
 const hints=[...content(last).matchAll(/(?:请在|请等待|请稍候|等待|请于|请稍等|请|[，,。!！:⏳]|^)(?:大约|约)?(?=\d)(?:(\d{1,4}(?:\.\d+)?)小时)?(?:(\d{1,5}(?:\.\d+)?)分(?:钟)?)?(?:(\d{1,6}(?:\.\d+)?)秒(?:钟)?)?(?:之后|后|再试|再提交|重试)/gu)]
 const hint=hints.length===1?hints[0]:null
 const seconds=hint?Math.ceil(Number(hint[1]||0)*3600+Number(hint[2]||0)*60+Number(hint[3]||0)):0
 const retrySeconds=seconds>0?seconds:null
 if((mode==='send'||mode==='submit')&&expectedSeconds!==undefined&&expectedSeconds!==retrySeconds)return fail('重试时间已变，未发送，请查看最新回复')
 if(mode==='submit'){
  if(previous!==mid(last)||box.innerText.trim()!==url)return fail('消息或草稿已变化，已停止')
  const buttons=find(scope,'.btn-send.send,button.btn-send[aria-label="Send"],button.btn-send[title="Send"],button.btn-send[aria-label="Send Message"]').filter(onscreen)
  if(buttons.length!==1||buttons[0].disabled)return fail('发送按钮不可用，请查看草稿')
  buttons[0].click()
  return true
 }
 if(box.innerText.trim())return fail('消息框已有草稿，未覆盖')
 if(mode!=='send'){
  const date=Number(last.dataset.timestamp||last.dataset.date)
  const stamp=date>1e12?date:date*1000
  const posted=stamp>=1.6e12&&stamp<=Date.now()&&!last.querySelector('.time-edited,.edited')?stamp:null
  return {id:mid(last),retrySeconds,posted,expired}
 }
 if(previous!==mid(last))return fail('聊天状态已改变')
 box.focus()
 if(document.activeElement!==box||!document.execCommand('insertText',false,url)||box.innerText.trim()!==url)return fail('写入失败，请检查草稿')
 return {draft:true}
}
const $=id=>document.getElementById(id)
let stopped=true
function log(s){
 $('state').textContent=s
 $('log').textContent=[new Date().toLocaleTimeString()+'  '+s,...$('log').textContent.split('\n')].slice(0,60).join('\n')
}
function guard(){if(stopped)throw Error('已停止')}
async function delay(ms){await new Promise(r=>setTimeout(r,ms));guard()}
async function call(tabId,func,...args){
 guard()
 for(let attempt=0;;attempt++){
  const [r]=await chrome.scripting.executeScript({target:{tabId},func,args})
  guard()
  if(r.result?.error)throw Error(r.result.error)
  if(r.result===undefined)throw Error('页面无法读取')
  if(func===chat&&r.result?.layoutPending){
   if(attempt===0||attempt===8)log('正在重新定位 Telegram 消息区'+r.result.diag+'，保留本轮进度，不重复操作')
   await delay(attempt<8?350:2000)
   continue
  }
  if(func!==chat||r.result?.scrollPending!==true)return r.result
  if(attempt===0)log('正在自动滚动到 Telegram 聊天底部，重新检查最新消息')
  if(attempt===5)log('聊天仍未到底，继续自动滚动和检查，暂不提交')
  await delay(attempt<5?350:2000)
 }
}
async function fresh(tabId){
 guard()
 const before=await call(tabId,()=>performance.timeOrigin)
 await chrome.tabs.reload(tabId)
 let reason='Google One 尚未完成加载'
 for(let i=0;i<45;i++){
  await delay(800)
  const tab=await chrome.tabs.get(tabId)
  if(tab.status!=='complete')continue
  const data=await call(tabId,offer,before)
  if(data?.url)return data.url
  if(data?.reason)reason=data.reason
  if(i===10||i===25)log(reason+'，仍在等待')
 }
 throw Error(reason+'。请查看 Google One 学生优惠页面')
}
async function until(deadline){
 guard()
 for(let left=deadline-Date.now();left>0;left=deadline-Date.now())await delay(Math.min(left,1000))
}
async function monitorQueue(tab,info){
 const refreshInterval=5*60*1000
 let next=Date.now()+refreshInterval,shown='',wasQueued=!!info.queued
 while(info.queued||info.hold){
  guard()
  if(info.queued&&!wasQueued)next=Date.now()+refreshInterval
  wasQueued=!!info.queued
  const summary='已入队'+(info.task?' · 任务 '+info.task:'')+(info.rank?' · 排队 #'+info.rank:'')
  const active=info.queued&&info.ready
  const status=info.hold?info.hold+'，仅监听回复，不刷新、不提交':summary+(active?' · 下次刷新 '+new Date(next).toLocaleTimeString():' · 等待刷新按钮')
  if(status!==shown){log(status);shown=status}
  await delay(active?Math.max(0,Math.min(5000,next-Date.now())):3000)
  const click=active&&Date.now()>=next
  info=await call(tab,chat,click?'queueClick':'queueRead',{task:info.task,card:info.card,hold:info.hold||null,continued:!!info.continued})
  if(info.refreshed){
   next=Date.now()+refreshInterval
   log('已点击「刷新排队」，等待更新')
   await delay(1000)
   info=await call(tab,chat,'queueRead',{task:info.task,card:info.card})
  }
 }
 return info
}
async function run(test,onlyQueue=false){
 if(!stopped)return
 stopped=false
 $('monitor').disabled=$('start').disabled=$('check').disabled=true
 $('stop').disabled=false
 try{
  const tabs=await chrome.tabs.query({currentWindow:true})
  function unique(prefix){
   const a=tabs.filter(t=>t.url?.split('?')[0]===prefix)
   if(a.length!==1)throw Error('请在本窗口各保留一个指定的 Google One 和机器人标签页')
   return a[0].id
  }
  const google='https://one.google.com/ai-student',bot='https://web.telegram.org/k/#@sheeridvn_bot'
  const t=unique(bot)
  if(test){
   const preview=await call(t,chat,'inspect')
   if(preview.continuePreview){log('检测到继续验证，只检查模式未点击');return}
   if(preview.hold||preview.expired||preview.done){log((preview.hold||(preview.expired?'验证链接已过期':'任务已结束'))+'，检查未发送或刷新');return}
   if(preview.queued){log('已入队，'+(preview.ready?'可刷新排队':'等待任务编号和刷新按钮')+'。检查未点击任何按钮。');return}
   const g=unique(google)
   log('正在刷新 Google One，直接读取第二项')
   await fresh(g)
   log('已从 Google One 读取并核对第二项学生套餐，未发送。')
   await call(unique(bot),chat,'inspect')
   log('链接和机器人会话检查通过，未发送。')
   return
  }
  let latest=await call(t,chat,onlyQueue?'monitor':'resume')
  if(latest.awaiting){
   const pendingId=latest.awaiting
   log('最近一条是已发送的验证链接，等待机器人回复，不重复提交')
   while(latest.awaiting){
    await delay(1500)
    latest=await call(t,chat,'resume')
    if(latest.awaiting&&latest.awaiting!==pendingId)throw Error('新的发送记录，已停止')
   }
  }
  const handled=new Set()
  let round=0
  cycle: for(;;){
   if(latest.queued||latest.hold)latest=await monitorQueue(t,latest)
   if(latest.done){log('机器人已返回任务结束状态，停止运行。请查看 Telegram 结果。');return}
   if(latest.accepted){log('机器人已明确回复已排队或验证成功，未重复提交');return}
   if(latest.expired){
    if(handled.has(latest.id))throw Error('已处理过这条过期通知，未重复提交')
    log('验证链接已过期，重新获取第二项链接')
   }
   const g=unique(google)
   let prev,seconds,due
   for(;;){
    prev=latest.id
    seconds=latest.retrySeconds
    if(latest.expired&&!seconds){due=0;break}
    const start=latest.posted||Date.now()
    due=seconds?start+seconds*1000:null
    if(seconds){
     const duration=[Math.floor(seconds/3600)+' 小时',Math.floor(seconds%3600/60)+' 分钟',seconds%60+' 秒'].filter(x=>!x.startsWith('0 ')).join(' ')
     log('机器人提示等待 '+duration+(due>Date.now()?'，预计 '+new Date(due).toLocaleTimeString()+' 提交':'，已到重试时间'))
    }else log('满队回复没有明确的重试时间，等待新提示，不自动重发')
    let changed=false
    while(!due||Date.now()<due-4500){
     await delay(due?Math.min(2000,due-4500-Date.now()):2000)
     const check=await call(t,chat,'check')
     if(check.queued||check.hold||check.done||!!check.expired!==!!latest.expired){latest=check;continue cycle}
     if(check.id!==prev||check.retrySeconds!==seconds){
      latest=check
      changed=true
      break
     }
    }
    if(!changed)break
   }
   round++
   log('第 '+round+' 轮，正在刷新并核对第二项')
   const url=await fresh(g)
   if(due)await until(due-750)
   const current=await call(t,chat,'check')
   if(current.queued||current.hold||current.done||current.id!==prev||current.retrySeconds!==seconds||!!current.expired!==!!latest.expired){latest=current;continue}
   const draft=await call(t,chat,'send',prev,url,null,seconds)
   if(draft?.continued){latest=draft;continue cycle}
   await delay(500)
   if(due)await until(due)
   const submitted=await call(t,chat,'submit',prev,url,null,seconds)
   if(submitted?.continued){latest=submitted;continue cycle}
   if(!submitted)throw Error('未确认发送按钮或聊天状态有变化，请检查草稿')
   if(latest.expired)handled.add(prev)
   const sent=Date.now()
   log('第 '+round+' 轮，已点击发送，等待新回复')
   let next,receipt=null,notice=false,waitingSince=sent
   for(;;){
    await delay(notice?2000:500)
    const reply=await call(t,chat,'wait',prev,url,receipt)
    if(reply.queued||reply.hold||reply.expired){latest=reply;continue cycle}
    if(reply.done){log('任务已结束，停止提交');return}
    if(reply.clicked){
     receipt=reply.token
     waitingSince=Date.now()
     notice=false
     log('第 '+round+' 轮，已点击一次继续验证，正在等机器人确认是否入队')
     continue
    }
    if(reply.accepted){log('机器人明确回复已排队或验证成功，已停止提交。');return}
    if(reply.id){next=reply;break}
    if(!notice&&Date.now()-waitingSince>=120000){
     notice=true
     log('尚未收到明确结果，继续查看回复，不重复点击或提交。')
    }
   }
   latest=next
   if(receipt)log('点击继续验证后仍然满队')
  }
 }catch(e){log('停止 · '+(e.message.includes('://')?'标签页不可用，请检查页面':e.message))}
 finally{stopped=true;$('monitor').disabled=$('start').disabled=$('check').disabled=false;$('stop').disabled=true}
}
$('stop').onclick=()=>{stopped=true;log('已停止后续提交')}
$('start').onclick=()=>navigator.locks.request('queue-helper',{ifAvailable:true},lock=>lock?run(false):log('另一个助手页面正在运行'))
$('check').onclick=()=>navigator.locks.request('queue-helper',{ifAvailable:true},lock=>lock?run(true):log('另一个助手页面正在运行'))


$('monitor').onclick=()=>navigator.locks.request('queue-helper',{ifAvailable:true},lock=>lock?run(false,true):log('另一个助手页面正在运行'))
