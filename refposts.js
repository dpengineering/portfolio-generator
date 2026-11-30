// "My posts" reference panel for the unit post (unit.html). The preview pane
// switches between the live preview and up to four of the student's own
// rotation/weekly posts, so they can look back while they write. Text can only be
// copied to the clipboard (and copying reminds them to rewrite it). Photos can be
// added to the unit post's slots with their captions.
// See docs/PLAN-reference-panel.md.
//
// Loaded posts live in memory for this visit only. They're never in the draft,
// autosave, Drive draft or download, so nothing is stored twice. A photo the
// student adds becomes an ordinary unit-post image.
//
// refPanel(cfg), called once at boot (after driveTool), with:
//   slots:    [{label, max, list:()=>live image array, render:()=>redraw thumbs}]
//   changed:  () => after a photo is added (autosave + preview)
//   monthly:  () => true for a senior's monthly post
//   me:       () => {first, last} from the form, for the "someone else's post" warning
// Call refSync() after the unit post's images change, so ✓ marks stay true.

const REF_MAX=4;
let refCfg=null;
let refPosts=[];          // [{meta, weeks:[{title,text1,text2,images1,images2}], reflection, src, when, key, notMine}]
let refActive=-1;         // index into refPosts, or -1 for the "add posts" page
let refImgs=[];           // photos in the current view, indexed by data-i
let refTexts=[];          // raw text (with *key terms*) behind each Copy button
let refDrive=null;        // cached Drive listing for this visit: {files} | {error}
let refCopyQuiet=0;

function refPanel(cfg){
  refCfg=cfg;
  refStyles();
  const pane=document.querySelector(".preview"), bar=pane&&pane.querySelector(".bar");
  if(!bar)return;
  const sw=document.createElement("span");sw.className="ref-switch";
  sw.innerHTML=`<button type="button" data-mode="preview" class="on">Live preview</button>`+
    `<button type="button" data-mode="posts">My posts<span class="ref-count"></span></button>`;
  bar.firstElementChild.replaceWith(sw);            // was the plain "Live preview" label
  sw.querySelectorAll("button").forEach(b=>b.onclick=()=>refSetMode(b.dataset.mode));
  const view=document.createElement("div");view.id="refView";view.className="ref-view";view.hidden=true;
  // Ordinary selection copies count too, not just the Copy buttons.
  view.addEventListener("copy",refCopied);
  pane.appendChild(view);
  const input=document.createElement("input");
  input.type="file";input.id="refFile";input.multiple=true;input.hidden=true;input.accept=".html,.htm,text/html";
  input.onchange=async e=>{const files=[...e.target.files];e.target.value="";await refAddFiles(files);};
  pane.appendChild(input);
  refRender();
}

function refSetMode(mode){
  const posts=mode==="posts";
  document.querySelectorAll(".ref-switch button").forEach(b=>b.classList.toggle("on",b.dataset.mode===mode));
  $("refView").hidden=!posts;
  $("frame").hidden=posts;
  const right=document.querySelector(".preview .bar-right");if(right)right.hidden=posts;
  if(posts){refRender();if(refActive<0)refLoadDrive();}
}

// ---- reading a post ------------------------------------------------------------
// Rotation and weekly posts embed their text and captions in #portfolio-data, and
// their photos are the <img>s of .gallery[data-group="1|2"], in order (the same
// format weekly.html re-opens). Anything else is skipped with a reason.
function refParse(html){
  const doc=new DOMParser().parseFromString(html,"text/html");
  const read=id=>{const el=doc.getElementById(id);if(!el)return null;try{return JSON.parse(el.textContent);}catch(e){return null;}};
  if(read("pr-data"))return {skip:"that's a performance review. Choose the weekly post itself"};
  const d=read("portfolio-data");
  if(!d)return {skip:"it isn't a post made with these tools"};
  if(d.rubric)return {skip:"that's a unit post, not a rotation post"};
  if(d.concept||d.exhibit)return {skip:"that's a one-pager"};
  if(!Array.isArray(d.weeks))return {skip:"it isn't a rotation or weekly post"};
  if(d.meta&&d.meta.personal)return {skip:"personal-project posts aren't part of a unit"};
  const srcs=g=>[...doc.querySelectorAll(`.gallery[data-group="${g}"] figure img`)].map(i=>i.getAttribute("src"));
  const pool={1:srcs(1),2:srcs(2)}, used={1:0,2:0};
  // Very old posts held several weeks, each with its own galleries; their photos
  // come out in page order, so each week takes the next ones.
  const take=(arr,g)=>(arr||[]).map(im=>({name:im.name||"",caption:im.caption||"",dataUrl:pool[g][used[g]++]}))
    .filter(im=>/^data:image\//.test(im.dataUrl||""));
  const weeks=d.weeks.map(w=>({title:w.title||"",text1:w.text1||w.text||"",text2:w.text2||"",
    images1:take(w.images1||w.images,1),images2:take(w.images2,2)}));
  return {post:{meta:d.meta||{},weeks,reflection:d.reflection||""}};
}

// Two copies of the same post (a download and its Drive copy) open once.
function refKey(p){
  return JSON.stringify([fileWho(p.meta),p.meta.classroom||"",p.meta.unit||"",p.weeks.map(w=>[w.title,w.text1.slice(0,80)])]);
}

// Adds a parsed post. Returns a reason string if it couldn't, else "".
function refAdd(post,src,when){
  if(refPosts.length>=REF_MAX)return `you can open ${REF_MAX} posts at a time`;
  post.key=refKey(post);
  if(refPosts.some(p=>p.key===post.key))return "it's already open";
  const me=refCfg.me()||{};
  if((me.first||me.last)&&fileWho(post.meta)!==fileWho(me))
    post.notMine=post.meta.student||[post.meta.first,post.meta.last].filter(Boolean).join(" ")||"someone else";
  post.src=src;post.when=when||0;
  refPosts.push(post);
  refActive=refPosts.length-1;
  return "";
}

async function refAddFiles(files){
  const skipped=[];
  let added=0;
  for(const f of files){
    let r;
    try{r=refParse(await f.text());}catch(e){r={skip:"it couldn't be read"};}
    const why=r.skip||refAdd(r.post,f.name,f.lastModified);
    if(why)skipped.push(`${f.name}: ${why}`);else added++;
  }
  refAfterAdd(added,skipped);
}

function refAfterAdd(added,skipped){
  refRender();
  if(skipped.length)notify(`Skipped ${skipped.join("; ")}.`,"warn");
  const p=added&&refPosts[refActive];
  if(p&&p.notMine)notify(`That looks like ${p.notMine}'s post, not yours. It's open, but make sure you're writing about your own work.`,"warn");
}

// ---- Drive ---------------------------------------------------------------------
// The student's Rotation Posts (grades 9-11) or Weekly Posts (grade 12), newest
// first. Listing never makes a folder.
const refDriveKey=()=>refCfg.monthly()?"weekly":"rotation";
async function refLoadDrive(force){
  if(typeof driveOn!=="function"||!driveOn())return;
  if(refDrive&&!force&&!refDrive.error&&(refDrive.loading||refDrive.key===refDriveKey()))return;
  if(!driveToken()){refDrive={error:"lapsed"};refRender();return;}
  refDrive={loading:true};refRender();
  try{
    const folders=await driveFolders(), id=folders[refDriveKey()];
    const files=id?((await driveJSON(DRIVE_API+"/files?pageSize=30&orderBy=modifiedTime desc&fields=files(id,name,modifiedTime)&q="+
      encodeURIComponent(`'${id}' in parents and trashed=false`))).files||[]):[];
    refDrive={files,key:refDriveKey()};
  }catch(e){
    refDrive={error:driveLapsed(e)?"lapsed":"failed"};
  }
  refRender();
}
async function refOpenDrive(f,btn){
  btn.disabled=true;btn.querySelector(".ref-dwhen").textContent="Opening…";
  let why;
  try{
    const r=refParse(await driveReadText(f.id));
    why=r.skip||refAdd(r.post,f.name,Date.parse(f.modifiedTime));
  }catch(e){
    why=driveLapsed(e)?"your Google sign-in timed out. Tap ☁️ Reconnect Drive, then try again":"it couldn't be opened";
  }
  refAfterAdd(why?0:1,why?[`${f.name}: ${why}`]:[]);
}

// ---- view ----------------------------------------------------------------------
const refWhen=t=>t?new Date(t).toLocaleDateString("en-US",{month:"short",day:"numeric"}):"";
function refLabel(p){
  const w=p.weeks[0]||{}, senior=isSenior(p.meta.grade);
  return (senior?(w.title||"Weekly post"):(p.meta.classroom||w.title||"Rotation post"));
}
function refSubline(p){
  const m=p.meta, senior=isSenior(m.grade);
  return (senior?[m.project,refWhen(p.when)]:[m.unit&&`Unit ${m.unit}`,m.grade&&`Grade ${m.grade}`,(p.weeks[0]||{}).title])
    .filter(Boolean).join(" · ");
}

function refRender(){
  const view=$("refView");if(!view)return;
  const n=refPosts.length;
  const count=document.querySelector(".ref-count");if(count)count.textContent=n?` (${n})`:"";
  if(refActive>=n)refActive=n-1;
  const keep=view.scrollTop;
  refImgs=[];refTexts=[];
  const tabs=refPosts.map((p,i)=>`<button type="button" class="ref-tab${i===refActive?" on":""}" data-tab="${i}">${esc(refLabel(p))}</button>`).join("")+
    (n<REF_MAX?`<button type="button" class="ref-tab add${refActive<0?" on":""}" data-tab="-1">＋ Add posts</button>`:"");
  view.innerHTML=(n?`<div class="ref-tabs">${tabs}</div>`:"")+
    `<div class="ref-body">${refActive<0?refAddPage():refPostPage(refPosts[refActive])}</div>`;
  view.querySelectorAll("[data-tab]").forEach(b=>b.onclick=()=>{
    refActive=+b.dataset.tab;view.scrollTop=0;refRender();if(refActive<0)refLoadDrive();
  });
  const pick=view.querySelector(".ref-pick");if(pick)pick.onclick=()=>$("refFile").click();
  const retry=view.querySelector(".ref-retry");if(retry)retry.onclick=()=>refLoadDrive(true);
  view.querySelectorAll(".ref-ditem").forEach(b=>b.onclick=()=>refOpenDrive(refDrive.files[+b.dataset.f],b));
  const close=view.querySelector(".ref-close");
  if(close)close.onclick=()=>{refPosts.splice(refActive,1);refActive=refPosts.length?Math.min(refActive,refPosts.length-1):-1;refRender();if(refActive<0)refLoadDrive();};
  view.querySelectorAll(".ref-copy").forEach(b=>b.onclick=()=>refCopy(refTexts[+b.dataset.t],b));
  refSync();
  view.scrollTop=keep;
}

function refAddPage(){
  const senior=refCfg.monthly(), kind=senior?"weekly":"rotation";
  const space=REF_MAX-refPosts.length;
  let drive="";
  if(typeof driveOn==="function"&&driveOn()){
    const folder=DRIVE_FOLDERS[refDriveKey()];
    let body;
    if(!refDrive||refDrive.loading)body=`<p class="ref-note">Loading…</p>`;
    else if(refDrive.error==="lapsed")body=`<p class="ref-note">Your Google sign-in timed out. Tap <strong>☁️ Reconnect Drive</strong> in the toolbar, then <button type="button" class="btn-mini ref-retry">try again</button></p>`;
    else if(refDrive.error)body=`<p class="ref-note">Couldn't list your Drive folder. <button type="button" class="btn-mini ref-retry">Try again</button></p>`;
    else if(!refDrive.files.length)body=`<p class="ref-note">Nothing in ${esc(folder)} yet. Posts you download while signed in land there, and so do older ones you add with <em>Add earlier work</em> on the home page.</p>`;
    else body=`<div class="ref-dlist">`+refDrive.files.map((f,i)=>{
      const open=refPosts.some(p=>p.src===f.name);
      return `<button type="button" class="ref-ditem" data-f="${i}"${open||!space?" disabled":""}><span class="ref-dname">${esc(f.name)}</span><span class="ref-dwhen">${open?"✓ Open":esc(refWhen(Date.parse(f.modifiedTime)))}</span></button>`;
    }).join("")+`</div>`;
    drive=`<h3>From your Google Drive <span class="ref-hint">› ${esc(folder)}</span></h3>${body}`;
  }
  return `<div class="ref-intro">
    <h2>Look back at your ${kind} posts</h2>
    <p>Open up to ${REF_MAX} of your own ${kind} posts here while you write ${senior?"this month's post":"your unit post"}. Your writing stays on the left. Switch back to <strong>Live preview</strong> any time.</p>
    <ul>
      <li><strong>Photos:</strong> add any of them to Part 1, Part 2 or your reflection. The caption comes too.</li>
      <li><strong>Writing:</strong> you can copy it, but rewrite it in your own words and connect it to ${senior?"the whole month":"the whole unit"}.</li>
    </ul>
    <p class="ref-hint">These posts are only open for this visit. They aren't saved in your draft or your download.</p>
  </div>
  ${space?`<h3>From this device</h3><button type="button" class="btn alt ref-pick">📎 Choose ${kind} post files</button>
  <p class="ref-hint">The <code>.html</code> files you downloaded. You can pick several at once.</p>`:
  `<p class="ref-note">You have ${REF_MAX} posts open. Close one to open another.</p>`}
  ${drive}`;
}

function refPostPage(p){
  const sec=(title,text)=>{
    if(!text||!text.trim())return "";
    const t=refTexts.push(text)-1;
    return `<div class="ref-block"><div class="ref-bhead"><span>${esc(title)}</span><button type="button" class="btn-mini ref-copy" data-t="${t}">Copy</button></div>${paras(text)}</div>`;
  };
  const figs=imgs=>imgs.length?`<div class="ref-figs">`+imgs.map(im=>{
    const i=refImgs.push(im)-1;
    return `<figure class="ref-fig"><img src="${im.dataUrl}" alt="${esc(im.caption)}"><figcaption>${esc(im.caption)||"<em>No caption</em>"}</figcaption><div class="ref-use" data-i="${i}"></div></figure>`;
  }).join("")+`</div>`:"";
  const weeks=p.weeks.map(w=>`<h3>${esc(w.title)||"This week"}</h3>`+
    sec("Learning Moment 1",w.text1)+figs(w.images1)+sec("Learning Moment 2",w.text2)+figs(w.images2)).join("");
  return `<div class="ref-phead"><div><div class="ref-ptitle">${esc(refLabel(p))}</div><div class="ref-hint">${esc(refSubline(p))}</div></div>
    <button type="button" class="btn-mini ref-close" title="Close this post">Close</button></div>
    ${p.notMine?`<p class="ref-warn">⚠️ This looks like ${esc(p.notMine)}'s post, not yours.</p>`:""}
    ${weeks}${p.reflection.trim()?`<h3>Looking Back</h3>`+sec("Reflection",p.reflection):""}`;
}

// ---- photos --------------------------------------------------------------------
function refUsedIn(im){
  const s=refCfg.slots.find(s=>(s.list()||[]).some(x=>x.dataUrl===im.dataUrl));
  return s?s.label:"";
}
// Redraws each photo's "Add to" row from the unit post's current images.
function refSync(){
  document.querySelectorAll("#refView .ref-use").forEach(row=>{
    const im=refImgs[+row.dataset.i];if(!im)return;
    const used=refUsedIn(im);
    if(used){row.innerHTML=`<span class="ref-used">✓ In ${esc(used)}</span>`;return;}
    row.innerHTML=`<span class="ref-hint">Add to:</span>`+refCfg.slots.map((s,k)=>{
      const full=(s.list()||[]).length>=s.max;
      return `<button type="button" class="btn-mini" data-s="${k}"${full?` disabled title="${esc(s.label)} already has ${s.max} photos"`:""}>${esc(s.label)}${full?" (full)":""}</button>`;
    }).join("");
    row.querySelectorAll("[data-s]").forEach(b=>b.onclick=()=>refUse(im,refCfg.slots[+b.dataset.s]));
  });
}
function refUse(im,slot){
  const list=slot.list();
  if(!list)return;
  if(list.length>=slot.max){notify(`${slot.label} already has ${slot.max} photos. Remove one first.`,"warn");return;}
  list.push({name:im.name,caption:im.caption,dataUrl:im.dataUrl});
  slot.render();
  refCfg.changed();
  refSync();
  notify(`Added to ${slot.label}. Check that its caption still fits your unit post.`,"info");
}

// ---- copying -------------------------------------------------------------------
function refCopied(){
  if(Date.now()<refCopyQuiet)return;           // one reminder at a time, not a stack
  refCopyQuiet=Date.now()+7000;
  notify(`Copied. Rewrite it in your own words and connect it to ${refCfg.monthly()?"your progress this month":"the whole unit, not just this rotation"}.`,"info");
}
async function refCopy(text,btn){
  let ok=false;
  try{await navigator.clipboard.writeText(text);ok=true;}catch(e){
    const ta=document.createElement("textarea");ta.value=text;ta.style.position="fixed";ta.style.opacity="0";
    document.body.appendChild(ta);ta.select();
    try{ok=document.execCommand("copy");}catch(e2){}
    ta.remove();
  }
  if(!ok){notify("Couldn't copy. Select the text and copy it yourself.","warn");return;}
  refCopied();
  btn.textContent="✓ Copied";setTimeout(()=>{btn.textContent="Copy";},1500);
}

function refStyles(){
  const st=document.createElement("style");
  st.textContent=`
.preview .bar .bar-right[hidden]{display:none}
.ref-switch{display:inline-flex;border:1px solid var(--border);border-radius:999px;overflow:hidden}
.ref-switch button{background:transparent;color:var(--muted);border:0;border-radius:0;padding:.2rem .7rem;font-size:.76rem;font-weight:600}
.ref-switch button.on{background:var(--accent);color:#fff}
.ref-view{flex:1;overflow-y:auto;background:#fff;font-size:.9rem;line-height:1.55}
.ref-view[hidden]{display:none}
.ref-tabs{position:sticky;top:0;z-index:2;display:flex;gap:.35rem;flex-wrap:wrap;padding:.5rem .75rem;background:#fff;border-bottom:1px solid var(--border)}
.ref-tab{background:#fff;color:var(--ink);border:1px solid var(--border);border-radius:999px;padding:.2rem .7rem;font-size:.78rem}
.ref-tab.on{background:var(--panel);border-color:var(--accent);color:var(--accent)}
.ref-tab.add{color:var(--muted);border-style:dashed}
.ref-body{padding:1rem 1.1rem 2rem;max-width:760px}
.ref-body h2{font-size:1.1rem;margin:0 0 .4rem}
.ref-body h3{font-size:.95rem;color:var(--accent);margin:1.2rem 0 .4rem}
.ref-body ul{padding-left:1.2rem;margin:.4rem 0}
.ref-hint{color:var(--muted);font-size:.78rem;font-weight:400}
.ref-note{color:var(--muted);font-size:.84rem}
.ref-warn{background:#fff7ed;border:1px solid #fed7aa;color:#9a3412;border-radius:8px;padding:.45rem .6rem;font-size:.82rem}
.ref-dlist{display:flex;flex-direction:column;gap:.3rem}
.ref-ditem{display:flex;justify-content:space-between;gap:.6rem;text-align:left;background:#fff;border:1px solid var(--border);color:var(--ink);font-size:.82rem;font-weight:500}
.ref-ditem:hover:not(:disabled){border-color:var(--accent)}
.ref-dname{overflow-wrap:anywhere}
.ref-dwhen{flex:none;color:var(--muted)}
.ref-phead{display:flex;justify-content:space-between;align-items:flex-start;gap:.6rem}
.ref-ptitle{font-weight:700;font-size:1.05rem}
.ref-block{border-left:3px solid var(--border);padding-left:.7rem;margin:.5rem 0}
.ref-bhead{display:flex;justify-content:space-between;align-items:center;font-size:.74rem;font-weight:700;text-transform:uppercase;letter-spacing:.03em;color:var(--muted)}
.ref-block p{margin:.35rem 0}
.ref-view .key{background:#e0f2fe;color:#075985;border-radius:3px;padding:0 .2em}
.ref-figs{display:grid;grid-template-columns:repeat(auto-fill,minmax(200px,1fr));gap:.7rem;margin:.6rem 0}
.ref-fig{margin:0;border:1px solid var(--border);border-radius:8px;overflow:hidden;display:flex;flex-direction:column}
.ref-fig img{display:block;width:100%;max-height:220px;object-fit:contain;background:#f8fafc}
.ref-fig figcaption{font-size:.78rem;padding:.35rem .5rem;flex:1}
.ref-use{display:flex;flex-wrap:wrap;align-items:center;gap:.3rem;padding:.4rem .5rem;border-top:1px solid var(--border);background:var(--panel)}
.ref-use .btn-mini{background:#fff;color:var(--accent);border-color:#fed7aa}
.ref-use .btn-mini:disabled{color:var(--muted);border-color:var(--border)}
.ref-used{font-size:.76rem;font-weight:700;color:var(--ok)}`;
  document.head.appendChild(st);
}
