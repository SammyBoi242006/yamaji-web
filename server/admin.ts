export const adminPage = String.raw`<!doctype html><html lang="en"><meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Yamaji · Waitlist</title>
<link rel="stylesheet" href="/style.css">
<style>
body{padding:4vw}main{max-width:1200px;margin:auto}button,input,select{padding:10px;margin:4px;font:inherit}
table{border-collapse:collapse;width:100%;margin:12px 0}td,th{padding:8px;border-bottom:1px solid #ccc;text-align:left}
section{overflow:auto;padding:20px 0}h2{font-size:26px}#status{color:#972311}pre{white-space:pre-wrap}
</style><main>
<h1>Yamaji · Waitlist</h1>
<p id="status" role="status"></p>
<section><h2>Overview</h2><button id="refresh">Refresh dashboard</button><div id="metrics"></div>
<details><summary>Daily growth and verified totals</summary><div id="daily"></div></details>
<details><summary>Audience and acquisition</summary><div id="groups"></div></details></section>
<section><h2>Members</h2>
<p>Only verified members appear by default. Select Unsubscribed to review addresses excluded from future emails.</p>
<form id="filters">
<input name="q" placeholder="Search email"><input name="source" placeholder="Source">
<select name="platform"><option value="">All platforms</option><option>iOS</option><option>Android</option></select>
<select name="status" aria-label="Member status">
<option value="verified">Verified members</option><option value="pending">Pending</option>
<option value="unsubscribed">Unsubscribed</option><option value="blocked">Blocked</option>
<option value="all">All statuses</option></select>
<label>Since <input type="date" name="since"></label><button>Search</button></form>
<button id="export">Export page as CSV</button><div id="members"></div></section>
<section><h2>Launch notifications</h2>
<button id="preview">Dry run and preview</button><pre id="message"></pre>
<button id="test">Send admin test</button><button id="draft">Create draft</button>
<div id="campaigns"></div><h3>Delivery status</h3><div id="delivery"></div>
<h3>Failures and reconciliation</h3><div id="jobs"></div></section></main>
<script>
const el=id=>document.getElementById(id)
async function call(action,p={}){
 const r=await fetch('/admin/actions',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({action,...p})})
 const data=await r.json()
 if(!r.ok) throw Error(data.error)
 return data
}
window.onunhandledrejection=e=>el('status').textContent='Operation failed · '+e.reason.message
function button(parent,label,fn){
 const b=document.createElement('button');b.textContent=label;b.onclick=fn;parent.append(b)
}
async function mutate(action,p){
 if(['block','delete','start','test','retry','resume'].includes(action)){
  p.confirm=prompt('Type '+action.toUpperCase()+' to confirm '+action+' '+(p.name||p.to||p.id))
  if(p.confirm!==action.toUpperCase())return
 }
 await call(action,p);el('status').textContent='Completed · '+action
 await refresh()
}
function table(id,rows,actions=()=>[]){
 const host=el(id);host.replaceChildren()
 if(!rows?.length){host.textContent='No records';return}
 const t=document.createElement('table');host.append(t)
 const keys=Object.keys(rows[0]).filter(k=>k!=='id')
 const head=t.insertRow()
 for(const k of keys)head.insertCell().textContent=k
 for(const r of rows){
  const tr=t.insertRow()
  for(const k of keys)tr.insertCell().textContent=r[k]??'—'
  const td=tr.insertCell()
  for(const op of actions(r)) button(td,op,()=>mutate(op,{id:r.id}))
 }
}
const pages={members:0,jobs:0}
const listVersion={members:0,jobs:0}
let filters={status:el('filters').elements.status.value}
async function list(id){
 const version=++listVersion[id]
 const {rows}=await call(id,{...(id==='members'?filters:{}),page:pages[id]})
 if(version!==listVersion[id])return
 table(id,rows,r=>id==='members'?['block','delete']:r.status==='failed'?['retry']:[])
 if(pages[id])button(el(id),'Previous',()=>{pages[id]--;list(id)})
 if(rows?.length===50)button(el(id),'Next',()=>{pages[id]++;list(id)})
}
async function refresh(){
 const {daily,groups,campaigns,delivery,...stats}=await call('overview')
 stats.conversion=(100*stats.verified/(stats.total||1)).toFixed(1)+'%'
 const labels={verified:'Current verified members',eligible:'Eligible for launch email',total:'All records including opt-outs',unsubscribed:'Unsubscribed',today:'Signups today',week:'Signups this week',month:'Signups this month'}
 const metrics=['verified','eligible',...Object.keys(stats).filter(k=>k!=='verified'&&k!=='eligible')]
 table('metrics',metrics.map(key=>({metric:labels[key]||key,value:stats[key]})))
 table('daily',daily)
 if(daily)for(const [i,d] of daily.entries()){
  const bar=document.createElement('meter');bar.max=Math.max(...daily.map(x=>x.signups));bar.value=d.signups
  el('daily').querySelectorAll('tr')[i+1].lastChild.append(bar)
 }
 table('groups',groups);table('delivery',delivery)
 table('campaigns',campaigns,r=>({draft:['start'],running:['pause'],paused:['resume']}[r.status]||[]))
 await list('members');await list('jobs')
 return stats
}
el('refresh').onclick=refresh
el('filters').onsubmit=e=>{
 e.preventDefault()
 filters=Object.fromEntries([...new FormData(e.target)].filter(([,v])=>v))
 pages.members=0
 list('members')
}
el('filters').elements.status.onchange=()=>el('filters').requestSubmit()
// Recheck membership when returning from another tab or window.
let refreshTimer
function scheduleRefresh(){
 clearTimeout(refreshTimer)
 refreshTimer=setTimeout(refresh,150)
}
window.addEventListener('focus',scheduleRefresh)
document.addEventListener('visibilitychange',()=>{if(!document.hidden)scheduleRefresh()})
if('BroadcastChannel' in window){
 const changes=new BroadcastChannel('yamaji-membership')
 changes.onmessage=scheduleRefresh
}
el('preview').onclick=async()=>{el('message').textContent=(await call('preview')).preview+'\nEligible · '+(await refresh()).eligible}
el('draft').onclick=()=>{const name=prompt('Campaign name');if(name)mutate('draft',{name})}
el('test').onclick=()=>{const to=prompt('Configured admin address');if(to)mutate('test',{to})}
el('export').onclick=async()=>{
 const {rows}=await call('export',{...filters,page:pages.members})
 const fields=['email','status','platform','created_at']
 const cell=v=>'"'+String(v??'').replace(/^([\s=+@-])/,"'$1").replaceAll('"','""')+'"'
 const csv=[fields.join(','),...(rows||[]).map(r=>fields.map(k=>cell(r[k])).join(','))].join('\r\n')
 const a=document.createElement('a');a.href=URL.createObjectURL(new Blob([csv],{type:'text/csv'}));a.download='waitlist.csv';a.click();URL.revokeObjectURL(a.href)
}
refresh()
</script></html>`
