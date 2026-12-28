// Private page for Dante: open /stats, enter ADMIN_KEY once, see the counts. Visitors never see this.
export const STATS_PAGE = `<!doctype html><html lang="en"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex">
<title>Interview me counts</title>
<style>
body{font:16px/1.45 system-ui,sans-serif;margin:0;padding:20px;background:#0f1115;color:#e8eaf0}
h1{font-size:20px;margin:0 0 12px}.box{max-width:640px;margin:auto}
input,button{font:inherit;padding:10px 12px;border-radius:8px;border:1px solid #333a48;background:#171b23;color:inherit}
button{background:#3b6cf6;border-color:#3b6cf6;cursor:pointer}.row{display:flex;gap:8px;flex-wrap:wrap}
.tiles{display:grid;grid-template-columns:repeat(3,1fr);gap:8px;margin:16px 0}
.tile{background:#171b23;border:1px solid #262c38;border-radius:10px;padding:12px}
.tile b{display:block;font-size:26px}.tile small,.muted{color:#9aa3b5}
table{width:100%;border-collapse:collapse;font-size:14px}td,th{padding:6px 4px;border-bottom:1px solid #262c38;text-align:right}
td:first-child,th:first-child{text-align:left}#err{color:#ff8a8a}
</style></head><body><div class="box">
<h1>Interview me counts</h1>
<form id="f" class="row"><input id="k" type="password" placeholder="Admin key" autocomplete="current-password" required>
<button>Show counts</button><button type="button" id="out" hidden>Forget key</button></form>
<p id="err"></p><div id="res"></div>
<p class="muted">Counts only. No names, numbers or IP addresses are kept. "People" counts each visitor once a day.</p>
</div><script>
const $=id=>document.getElementById(id);
const tile=(label,t)=>'<div class="tile"><small>'+label+'</small><b>'+t.count+'</b><small>'+t.people+' people</small></div>';
async function load(key){
  $('err').textContent='';
  const r=await fetch('stats.json?days=14',{headers:{Authorization:'Bearer '+key}});
  if(!r.ok){$('err').textContent=r.status===401?'That key is not right.':'Could not load the counts.';return}
  try{localStorage.setItem('ivkey',key)}catch(_){}
  $('out').hidden=false;const s=await r.json();
  let h='<p class="muted">Since '+(s.since||'today')+'</p><div class="tiles">'+tile('Page visits',s.total.visit)+tile('Interview me clicks',s.total.open)+tile('Questions asked',s.total.ask)+'</div>';
  h+='<table><tr><th>Day (UTC)</th><th>Visits</th><th>Clicks</th><th>Questions</th></tr>';
  for(const d of s.days)h+='<tr><td>'+d.day+'</td><td>'+d.visit.count+' ('+d.visit.people+')</td><td>'+d.open.count+' ('+d.open.people+')</td><td>'+d.ask.count+' ('+d.ask.people+')</td></tr>';
  $('res').innerHTML=h+'</table><p class="muted">Numbers in brackets are people.</p>';
}
$('f').onsubmit=e=>{e.preventDefault();load($('k').value)};
$('out').onclick=()=>{try{localStorage.removeItem('ivkey')}catch(_){}$('k').value='';$('res').innerHTML='';$('out').hidden=true};
let saved=null;try{saved=localStorage.getItem('ivkey')}catch(_){}
if(saved){$('k').value=saved;load(saved)}
</script></body></html>`;
