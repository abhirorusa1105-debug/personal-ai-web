"use strict";
const $=s=>document.querySelector(s), view=$("#view");
const esc=s=>String(s??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"})[c]);
const uid=()=>globalThis.crypto?.randomUUID?.()??Date.now()+"-"+Math.random().toString(36).slice(2);
const KEY="personalai-web-data-v1";
const blank=()=>({tasks:[],notes:[],messages:[]});
let state=blank(), route="home", liveTab="weather", token="", busy=false, photo=null, toastTimer, clockTimer, liveRequest=0;
let cityQuery="", newsQuery="", timezone=Intl.DateTimeFormat().resolvedOptions().timeZone||"UTC";
let weatherResult="", newsResult="";
function clean(input){
  if(!input||!["tasks","notes","messages"].every(k=>Array.isArray(input[k]))) throw Error("Not a Personal AI backup.");
  const keep=(list,fn)=>list.slice(0,1500).map(fn);
  return {tasks:keep(input.tasks,x=>({id:uid(),text:String(x.text??"").slice(0,1000),done:!!x.done})),
    notes:keep(input.notes,x=>({id:uid(),title:String(x.title??"").slice(0,150),body:String(x.body??"").slice(0,12000)})),
    messages:keep(input.messages,x=>({role:x.role==="user"?"user":"assistant",text:String(x.text??"").slice(0,30000),model:String(x.model??"").slice(0,80)}))};
}
try{const raw=localStorage.getItem(KEY);if(raw)state=clean(JSON.parse(raw));}catch{setTimeout(()=>toast("Saved data could not be loaded."),100);}
function save(){try{localStorage.setItem(KEY,JSON.stringify(state));}catch{toast("Storage is full or unavailable. Export a backup in Settings.");}}
function toast(text){const t=$("#toast");t.textContent=text;t.classList.add("visible");clearTimeout(toastTimer);toastTimer=setTimeout(()=>t.classList.remove("visible"),4000);}
function setRoute(name){route=name;render();window.scrollTo(0,0);view.focus({preventScroll:true});}
function badge(){const el=$("#connectionBadge");el.textContent=token?"● Mac AI":"● Local";el.classList.toggle("online",!!token);}
function macAllowed(){return (location.protocol==="https:"&&location.hostname.endsWith(".ts.net"))||(["127.0.0.1","localhost"].includes(location.hostname)&&location.port==="8765");}
const tile=(name,symbol,title,sub)=>`<button class="tile" data-route="${name}"><span class="glyph" aria-hidden="true">${symbol}</span><strong>${title}</strong><small>${sub}</small></button>`;
function home(){
 const due=state.tasks.filter(t=>!t.done).length;
 return `<p class="date">${esc(new Intl.DateTimeFormat(undefined,{weekday:"long",month:"long",day:"numeric"}).format(new Date()))}</p>
 <h1>Good to see you.</h1><p class="muted">Your day, your ideas, your assistant.</p>
 <section class="hero"><h2>What’s on your mind?</h2><p>${token?"Your private Mac AI is connected.":"Keep track of what matters, or connect your Mac for AI conversations."}</p><button data-route="chat">Open assistant →</button></section>
 <h2>Your workspace</h2><div class="grid">${tile("tasks","✓","Tasks",due+" remaining")}${tile("memory","▤","Notes",state.notes.length+" saved")}${tile("live","◎","Live information","Weather, news & time")}${tile("chat","✧","Assistant",token?"Mac AI connected":"Local commands")}${tile("settings","⚙","Settings","Connection & backup")}</div>
 <section class="panel"><div class="spread"><h2>Next up</h2><button class="ghost tiny" data-route="tasks">View all</button></div>${state.tasks.filter(t=>!t.done).slice(0,3).map(t=>`<div class="item row"><input type="checkbox" data-toggle="${esc(t.id)}" aria-label="Complete ${esc(t.text)}"><span>${esc(t.text)}</span></div>`).join("")||'<p class="empty">No open tasks. Enjoy a little breathing room.</p>'}</section>`;
}
function tasks(){return `<h1>Tasks</h1><p class="muted">Make a plan and keep moving.</p><form id="taskForm" class="panel row"><label class="screen-reader" for="taskText">New task</label><input id="taskText" maxlength="1000" placeholder="Add a task…" required><button class="primary" type="submit">Add</button></form>
<section class="panel"><div class="spread"><h2>${state.tasks.filter(x=>!x.done).length} remaining</h2><span class="tag">${state.tasks.filter(x=>x.done).length} completed</span></div>
${state.tasks.map(t=>`<div class="item row"><input type="checkbox" data-toggle="${esc(t.id)}" ${t.done?"checked":""} aria-label="Complete ${esc(t.text)}"><div class="grow ${t.done?"done":""}">${esc(t.text)}</div><button class="ghost tiny" data-edit-task="${esc(t.id)}">Edit</button><button class="danger tiny" data-remove-task="${esc(t.id)}" aria-label="Delete task">×</button></div>`).join("")||'<p class="empty">Nothing on your list yet.</p>'}</section>`;}
function notes(){return `<h1>Notes</h1><p class="muted">Save ideas and things you want to remember on this browser.</p><form id="noteForm" class="panel fields"><input id="editNoteID" type="hidden"><div><label for="noteTitle">Title</label><input id="noteTitle" placeholder="A new idea" maxlength="150" required></div><div><label for="noteBody">Note</label><textarea id="noteBody" maxlength="12000" placeholder="Write your note…" required></textarea></div><button class="primary" type="submit" id="noteSubmit">Save note</button></form>
${state.notes.map(n=>`<article class="panel"><h2>${esc(n.title)}</h2><p style="white-space:pre-wrap;overflow-wrap:anywhere">${esc(n.body)}</p><div class="toolbar"><button data-edit-note="${esc(n.id)}">Edit</button><button class="danger" data-remove-note="${esc(n.id)}">Delete</button></div></article>`).join("")||'<p class="empty">Your saved notes will appear here.</p>'}`;}
function chat(){return `<div class="spread"><h1>Assistant</h1><button class="ghost tiny" data-action="clear-chat" ${busy?"disabled":""}>New chat</button></div>
<div class="warning">${token?"Mac AI mode: your prompt and selected context are sent to your private Mac when you approve.":"Local mode: handles simple commands, not general AI questions. <button class='tiny' data-route='settings'>Connect Mac AI</button>"}</div>
<div id="messages" aria-live="polite">${state.messages.map(m=>`<div class="message ${m.role}"><small>${m.role==="user"?"You":esc(m.model||"Local assistant")}</small>${esc(m.text)}</div>`).join("")||'<section class="panel"><h2>Try a command</h2><div class="toolbar"><button data-prompt="Add task: Buy groceries">Add a task</button><button data-prompt="Remember: Call Mom on Sunday">Save a note</button><button data-prompt="Weather in Indianapolis">Check weather</button><button data-prompt="What time is it?">Current time</button></div></section>'}</div>
${busy?'<p class="status" role="status">Your Mac is working… this may take a few minutes.</p>':""}
<form id="chatForm" class="composer fields"><label class="screen-reader" for="prompt">Message</label><textarea id="prompt" maxlength="8000" placeholder="Ask or type a command…" ${busy?"disabled":""} required></textarea>
${token?`<div><label for="photo" class="hint">Optional photo (JPEG/PNG)</label><input id="photo" type="file" accept="image/jpeg,image/png" ${busy?"disabled":""}><p class="status" id="photoStatus">${photo?"Photo attached.":"No photo attached."}</p>${photo?'<button type="button" class="ghost tiny" data-action="remove-photo">Remove photo</button>':""}</div><label class="row hint"><input type="checkbox" id="includeHistory"> Include the last 10 text messages</label>`:""}
<div class="spread"><span class="hint">${token?"Private Mac model":"On-device commands"}</span><button class="primary" ${busy?"disabled":""} type="submit">Send ↑</button></div></form>`;}
function settings(){return `<h1>Settings</h1><section class="panel"><h2>AI connection</h2><p>${token?"Connected to your Mac.":"No AI model connected."}</p>
${macAllowed()?`<form id="connectForm" class="fields"><label for="accessToken">Private Mac access token</label><input id="accessToken" type="password" maxlength="64" autocomplete="off" spellcheck="false" placeholder="64-character token from Terminal" required><button class="primary" type="submit">Connect to Mac AI</button><p class="status" id="connectStatus"></p></form>${token?'<button data-action="disconnect" class="ghost">Disconnect</button>':""}`:'<p class="hint">For real AI chat and photo analysis, open the private Mac-hosted version using the MacWeb instructions in the ZIP. The public website never accepts an API key or Mac token.</p>'}
<p class="hint">The Mac connection uses a locally installed model, not a paid OpenAI API. The Mac must be awake and connected. The token is kept only in this open app session.</p></section>
<section class="panel"><h2>Keep your data</h2><p class="hint">Chats, tasks and notes are stored on this browser. They do not sync automatically. Backups contain private text; keep them safe.</p><div class="toolbar"><button data-action="export" class="primary">Export backup</button><button data-action="import">Import backup</button></div><input type="file" id="backupInput" accept="application/json,.json" hidden><button data-action="erase" class="danger" ${busy?"disabled":""}>Erase local data</button></section>
<section class="panel"><h2>Install on iPhone</h2><p>Open this site in Safari. Tap Share → Add to Home Screen → Open as Web App → Add.</p><p class="hint">No Developer Mode required. An internet connection is needed for updates and live lookups. The app shell can work offline after its first successful load. Clearing Safari data can remove your records.</p></section>`;}
const zones=[["Your device",Intl.DateTimeFormat().resolvedOptions().timeZone||"UTC"],["New York","America/New_York"],["Chicago","America/Chicago"],["Los Angeles","America/Los_Angeles"],["London","Europe/London"],["India","Asia/Kolkata"],["Tokyo","Asia/Tokyo"],["UTC","UTC"]];
function live(){return `<h1>Live information</h1><p class="muted">Look up current information when you need it.</p><div class="toolbar live-tabs">${["weather","news","clock"].map(t=>`<button data-live="${t}" class="${liveTab===t?"active":""}" aria-pressed="${liveTab===t}">${t[0].toUpperCase()+t.slice(1)}</button>`).join("")}</div>
${liveTab==="weather"?`<form id="weatherForm" class="panel fields"><label for="city">City or town</label><div class="row"><input id="city" value="${esc(cityQuery)}" maxlength="100" placeholder="Indianapolis" required><button class="primary">Search</button></div><p class="hint">Searches Open-Meteo using the city you enter.</p></form><div id="weatherResult" aria-live="polite">${weatherResult}</div>`:liveTab==="news"?`<form id="newsForm" class="panel fields"><label for="newsQuery">News topic</label><div class="row"><input id="newsQuery" maxlength="120" value="${esc(newsQuery)}" placeholder="Technology" required><button class="primary">Search</button></div><p class="hint">Uses GDELT to search recent indexed articles. Only enter public search topics, not personal information.</p></form><div id="newsResult" aria-live="polite">${newsResult}</div>`:`<div class="panel fields"><label for="timezone">Time zone</label><select id="timezone">${zones.map(([label,z])=>`<option value="${esc(z)}" ${z===timezone?"selected":""}>${label}</option>`).join("")}</select><div id="clock" class="clock"></div><p id="clockDate" class="muted"></p><p class="hint">Uses your device clock and selected time zone.</p></div>`}`;}
function tick(){if(!$("#clock"))return;const d=new Date();$("#clock").textContent=new Intl.DateTimeFormat(undefined,{timeStyle:"medium",timeZone:timezone}).format(d);$("#clockDate").textContent=new Intl.DateTimeFormat(undefined,{dateStyle:"full",timeZone:timezone}).format(d);}
function render(){
 clearInterval(clockTimer);
 document.querySelectorAll(".tabbar button").forEach(b=>b.dataset.route===route?b.setAttribute("aria-current","page"):b.removeAttribute("aria-current"));badge();
 view.innerHTML=({home,tasks,chat,memory:notes,live,settings}[route]||home)();
 if(route==="live"&&liveTab==="clock"){tick();clockTimer=setInterval(tick,1000);}
}
function addTask(text){state.tasks.unshift({id:uid(),text:text.trim().slice(0,1000),done:false});save();}
function addNote(title,body){state.notes.unshift({id:uid(),title:title.slice(0,150),body:body.slice(0,12000)});save();}
function answer(text){
 let m;
 if((m=text.match(/^(?:add task|todo|to do)\s*:\s*(.+)/is))){addTask(m[1]);return "Added task: "+m[1];}
 if((m=text.match(/^(?:remember|save note)\s*:\s*(.+)/is))){addNote(m[1].split("\n")[0].slice(0,80),m[1]);return "Saved to Notes.";}
 if(/^(?:list |show )?(?:my )?tasks[?!.]*$/i.test(text)){return state.tasks.length?state.tasks.map(t=>(t.done?"✓ ":"○ ")+t.text).join("\n"):"You have no tasks yet.";}
 if(/^(?:list |show )?(?:my )?(?:notes|memories)[?!.]*$/i.test(text)){return state.notes.length?state.notes.map(n=>n.title+"\n"+n.body).join("\n\n"):"You have no notes yet.";}
 if(/^(?:what time is it|current time|time)[?!.]*$/i.test(text))return new Date().toLocaleString();
 if((m=text.match(/^weather in\s+(.+)/i))){cityQuery=m[1].trim().replace(/[?]$/,"");weatherResult="";return "Open Live → Weather and tap Search to look up "+cityQuery+".";}
 if((m=text.match(/^news about\s+(.+)/i))){newsQuery=m[1].trim().replace(/[?]$/,"");newsResult="";return "Open Live → News and tap Search to look up "+newsQuery+".";}
 return "I can handle local commands such as “Add task: …”, “Remember: …”, “List tasks”, “List notes”, “Weather in …”, and “What time is it?”. For general AI conversations, connect your private Mac in Settings.";
}
async function jsonFetch(url,options={},timeout=15000){
 const controller=new AbortController();const timer=setTimeout(()=>controller.abort(),timeout);
 try{const res=await fetch(url,{...options,signal:controller.signal,redirect:"error",cache:"no-store",credentials:"omit"});let data;try{data=await res.json();}catch{throw Error("The service did not return readable data.");}if(!res.ok)throw Error(data.error&&typeof data.error==="string"?data.error:"Service returned HTTP "+res.status+".");return data;}finally{clearTimeout(timer);}
}
async function sendChat(){
 if(busy)return;const text=$("#prompt").value.trim();if(!text)return;
 const include=$("#includeHistory")?.checked;const currentToken=token, currentPhoto=photo;
 if(currentToken&&!confirm("Send your message"+(currentPhoto?", selected photo":"")+(include&&!currentPhoto?", and recent chat context":"")+" to your private Mac?"))return;
 const history=include&&!currentPhoto?state.messages.slice(-10).map(m=>({role:m.role,text:m.text.slice(0,4800)})):[];
 state.messages.push({role:"user",text:text+(currentPhoto?"\n[Photo attached]":"")});photo=null;save();
 if(!currentToken){state.messages.push({role:"assistant",text:answer(text),model:"Local commands"});save();render();$("#prompt")?.focus();return;}
 if(!macAllowed()){token="";state.messages.push({role:"assistant",text:"Mac AI is available only on your private Mac address."});save();render();return;}
 busy=true;render();
 try{
 const body={task:currentPhoto?"vision":"chat",model:"balanced",prompt:text,history};if(currentPhoto)body.photo=currentPhoto;
 const data=await jsonFetch("./v1/local-assist",{method:"POST",headers:{"Authorization":"Bearer "+currentToken,"Content-Type":"application/json"},body:JSON.stringify(body)},285000);
 if(typeof data.text!=="string"||!data.text.trim())throw Error("The Mac returned no answer.");
 state.messages.push({role:"assistant",text:data.text.slice(0,30000),model:data.model||"Mac AI"});
 }catch(e){state.messages.push({role:"assistant",text:"Mac connection failed: "+(e.name==="AbortError"?"Request timed out.":e.message),model:"Connection status"});}
 finally{busy=false;save();if(route==="chat")render();else toast("Mac request finished.");}
}
function safeLink(raw){try{let u=new URL(raw);return u.protocol==="https:"?u.href:null;}catch{return null;}}
function weatherName(code){return ({0:"Clear",1:"Mostly clear",2:"Partly cloudy",3:"Overcast",45:"Fog",48:"Freezing fog",51:"Light drizzle",53:"Drizzle",55:"Heavy drizzle",61:"Light rain",63:"Rain",65:"Heavy rain",71:"Light snow",73:"Snow",75:"Heavy snow",80:"Rain showers",81:"Rain showers",82:"Heavy showers",95:"Thunderstorm",96:"Thunderstorm with hail",99:"Thunderstorm with hail"})[code]||"Weather conditions";}
function updateLive(kind,html,req){if(req!==liveRequest)return;if(kind==="weather"){weatherResult=html;if($("#weatherResult"))$("#weatherResult").innerHTML=html;}else{newsResult=html;if($("#newsResult"))$("#newsResult").innerHTML=html;}}
async function lookupCities(){
 cityQuery=$("#city").value.trim();if(!cityQuery)return;
 const req=++liveRequest;updateLive("weather",'<p class="status">Finding cities…</p>',req);
 try{
 const data=await jsonFetch("https://geocoding-api.open-meteo.com/v1/search?"+new URLSearchParams({name:cityQuery,count:"5",language:"en",format:"json"}));
 const list=(data.results||[]).filter(x=>Number.isFinite(x.latitude)&&Number.isFinite(x.longitude)).slice(0,5);
 updateLive("weather",list.length?`<section class="panel"><h2>Choose your location</h2>${list.map(x=>`<div class="item"><button class="ghost" data-lat="${x.latitude}" data-lon="${x.longitude}" data-place="${esc([x.name,x.admin1,x.country].filter(Boolean).join(", "))}">${esc([x.name,x.admin1,x.country].filter(Boolean).join(", "))}</button></div>`).join("")}</section>`:'<p class="empty">No matching cities. Try another spelling.</p>',req);
 }catch(e){updateLive("weather",'<p class="warning">Weather search is unavailable. Check your internet connection and try again.</p>',req);}
}
async function forecast(button){
 const place=button.dataset.place,req=++liveRequest;
 updateLive("weather",'<p class="status">Loading forecast…</p>',req);
 try{
 const query=new URLSearchParams({latitude:button.dataset.lat,longitude:button.dataset.lon,current:"temperature_2m,apparent_temperature,relative_humidity_2m,weather_code,wind_speed_10m",daily:"temperature_2m_max,temperature_2m_min,precipitation_probability_max",forecast_days:"3",temperature_unit:"fahrenheit",wind_speed_unit:"mph",timezone:"auto"});
 const d=await jsonFetch("https://api.open-meteo.com/v1/forecast?"+query);if(!d.current||!d.daily||!Array.isArray(d.daily.time))throw Error("Missing forecast");
 const c=d.current,dy=d.daily, fmt=x=>Number.isFinite(x)?Math.round(x):"—";
 updateLive("weather",`<section class="panel"><p class="muted">${esc(place)}</p><div class="weather-big">${fmt(c.temperature_2m)}°F</div><h2>${esc(weatherName(c.weather_code))}</h2><p>Feels like ${fmt(c.apparent_temperature)}°F · Wind ${fmt(c.wind_speed_10m)} mph · Humidity ${fmt(c.relative_humidity_2m)}%</p><p class="hint">Model estimate: ${esc(c.time)} (${esc(d.timezone)}). Retrieved ${esc(new Date().toLocaleTimeString())}.</p></section><section class="panel"><h2>3-day forecast</h2>${dy.time.map((x,i)=>`<div class="item spread"><div><strong>${esc(x)}</strong><br><span class="hint">Rain chance ${fmt(dy.precipitation_probability_max?.[i])}%</span></div><strong>${fmt(dy.temperature_2m_min?.[i])}° / ${fmt(dy.temperature_2m_max?.[i])}°F</strong></div>`).join("")}<p class="hint">Source: <a target="_blank" rel="noopener noreferrer" href="https://open-meteo.com/">Open-Meteo</a>. Forecasts are estimates, not emergency alerts.</p></section>`,req);
 }catch(e){updateLive("weather",'<p class="warning">Could not load the forecast. Search again when connected.</p>',req);}
}
async function lookupNews(){
 newsQuery=$("#newsQuery").value.trim();if(!newsQuery)return;const req=++liveRequest;
 const fallback=`<section class="panel"><a href="https://news.google.com/search?q=${encodeURIComponent(newsQuery)}" target="_blank" rel="noopener noreferrer">Open Google News results ↗</a><p class="hint">Opens an external site with your search topic.</p></section>`;
 updateLive("news",'<p class="status">Searching recent articles…</p>'+fallback,req);
 try{
 const d=await jsonFetch("https://api.gdeltproject.org/api/v2/doc/doc?"+new URLSearchParams({query:newsQuery,mode:"artlist",maxrecords:"12",format:"json",timespan:"24h",sort:"datedesc"}),{},12000);
 const list=(d.articles||[]).filter(a=>safeLink(a.url)&&a.title).slice(0,12);
 const html=list.length?`<section class="panel sources"><h2>Recent articles</h2>${list.map(a=>`<div class="item"><a href="${esc(safeLink(a.url))}" target="_blank" rel="noopener noreferrer">${esc(a.title)}</a><p class="hint">${esc(new URL(a.url).hostname)} · Indexed ${esc(a.seendate||"recently")} (UTC)</p></div>`).join("")}<p class="hint">Source: <a href="https://www.gdeltproject.org/" target="_blank" rel="noopener noreferrer">GDELT</a>. Index results are not independently verified.</p></section>`:'<p class="warning">No recent indexed articles found. Try another topic or the external search.</p>';
 updateLive("news",html+fallback,req);
 }catch{updateLive("news",'<p class="warning">The direct news service is unavailable or rate-limited. Use the external news search below.</p>'+fallback,req);}
}
async function preparePhoto(file,input){
 if(!file)return;
 if(!["image/jpeg","image/png"].includes(file.type)||file.size>20*1024*1024){input.value="";$("#photoStatus").textContent="Select a JPEG or PNG under 20 MB.";return;}
 try{
 const url=URL.createObjectURL(file);const img=new Image();try{img.src=url;await img.decode();}finally{URL.revokeObjectURL(url);}
 const scale=Math.min(1,1600/Math.max(img.width,img.height));const canvas=document.createElement("canvas");canvas.width=Math.max(1,Math.round(img.width*scale));canvas.height=Math.max(1,Math.round(img.height*scale));const ctx=canvas.getContext("2d");ctx.fillStyle="white";ctx.fillRect(0,0,canvas.width,canvas.height);ctx.drawImage(img,0,0,canvas.width,canvas.height);
 const data=canvas.toDataURL("image/jpeg",0.8).split(",")[1];if(data.length>5_400_000)throw Error("Photo too large.");photo=data;if($("#photoStatus"))$("#photoStatus").textContent="Photo ready. Sent only when you approve the message.";
 }catch{photo=null;if($("#photoStatus"))$("#photoStatus").textContent="Could not prepare this photo.";}
}
view.addEventListener("submit",async e=>{
 e.preventDefault();
 switch(e.target.id){
 case "taskForm":{const t=$("#taskText").value.trim();if(t){addTask(t);render();$("#taskText").focus();toast("Task added");}break;}
 case "noteForm":{const title=$("#noteTitle").value.trim(),body=$("#noteBody").value.trim();if(!title||!body)return;const existing=state.notes.find(n=>n.id===$("#editNoteID").value);if(existing){existing.title=title;existing.body=body;save();}else addNote(title,body);render();toast("Note saved");break;}
 case "chatForm":await sendChat();break;
 case "weatherForm":await lookupCities();break;
 case "newsForm":await lookupNews();break;
 case "connectForm":{
 if(!macAllowed())return;
 const key=$("#accessToken").value.trim();if(!/^[a-f0-9]{64}$/.test(key)){$("#connectStatus").textContent="Enter the 64-character token printed on your Mac.";return;}
 const status=$("#connectStatus");status.textContent="Checking private Mac…";const btn=e.target.querySelector("button");btn.disabled=true;
 try{const d=await jsonFetch("./v1/status",{headers:{Authorization:"Bearer "+key}});if(d.status!=="mac-local-ready-v31")throw Error("Unexpected gateway response.");token=key;photo=null;render();toast("Mac AI connected");}catch(err){status.textContent="Connection failed: "+err.message;btn.disabled=false;}break;}
 }
});
document.addEventListener("click",e=>{
 const b=e.target.closest("button");if(!b)return;const d=b.dataset;
 if(d.route){setRoute(d.route);return;}if(d.live){liveTab=d.live;render();return;}
 if(d.prompt){$("#prompt").value=d.prompt;$("#prompt").focus();return;}
 if(d.lat){forecast(b);return;}
 if(d.editTask){const t=state.tasks.find(x=>x.id===d.editTask);if(t){const v=prompt("Edit task",t.text);if(v?.trim()){t.text=v.trim().slice(0,1000);save();render();}}return;}
 if(d.removeTask){if(confirm("Delete this task?")){state.tasks=state.tasks.filter(x=>x.id!==d.removeTask);save();render();}return;}
 if(d.editNote){const n=state.notes.find(x=>x.id===d.editNote);if(n){$("#editNoteID").value=n.id;$("#noteTitle").value=n.title;$("#noteBody").value=n.body;$("#noteSubmit").textContent="Update note";$("#noteTitle").focus();}return;}
 if(d.removeNote){if(confirm("Delete this note?")){state.notes=state.notes.filter(x=>x.id!==d.removeNote);save();render();}return;}
 switch(d.action){
 case "clear-chat":if(!busy&&confirm("Clear your conversation history?")){photo=null;state.messages=[];save();render();}break;
 case "disconnect":token="";photo=null;render();toast("Disconnected");break;
 case "remove-photo":{photo=null;const p=$("#prompt").value;render();$("#prompt").value=p;break;}
 case "export":{const url=URL.createObjectURL(new Blob([JSON.stringify(state,null,2)],{type:"application/json"}));const a=document.createElement("a");a.href=url;a.download="PersonalAI-backup-"+new Date().toISOString().slice(0,10)+".json";a.click();setTimeout(()=>URL.revokeObjectURL(url),30000);break;}
 case "import":if(!busy)$("#backupInput").click();else toast("Wait for the Mac request to finish.");break;
 case "erase":if(!busy&&confirm("Erase all local chats, tasks and notes? This cannot be undone without a backup.")){state=blank();save();render();toast("Local data erased");}break;
 }
});
view.addEventListener("change",async e=>{
 const el=e.target;
 if(el.dataset.toggle){const t=state.tasks.find(x=>x.id===el.dataset.toggle);if(t){t.done=el.checked;save();render();}}
 if(el.id==="timezone"){timezone=el.value;tick();}
 if(el.id==="photo"){photo=null;await preparePhoto(el.files[0],el);}
 if(el.id==="backupInput"){try{const f=el.files[0];if(!f)return;if(f.size>15*1024*1024)throw Error("Backup is too large.");const obj=clean(JSON.parse(await f.text()));if(confirm("Replace all local chats, tasks and notes with this backup?")){state=obj;save();render();toast("Backup imported");}}catch(err){toast("Could not import backup: "+err.message);}finally{el.value="";}}
});
render();
if("serviceWorker" in navigator&&window.isSecureContext)navigator.serviceWorker.register("./sw.js").catch(()=>{});
