// ============================================================================
// shared.js — infrastructure shared by the hub and every generator
//
// Loaded via <script src="shared.js?v=N"> BEFORE each page's own inline script,
// so these top-level declarations are visible to the page code that follows.
// Bump the ?v= number in EVERY html file that loads it whenever this file changes, so that
// district iPads (Safari) fetch the new version without needing a hard refresh.
//
// NOTE: nothing here ends up in a *downloaded* portfolio — buildHTML() still
// inlines every string/image into the self-contained output. This file only
// runs inside the generator.
// ============================================================================

// DPEA logo (base64 PNG) for the post cover overlay — injected at build time.
const DPEA_LOGO="data:image/png;base64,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";
const $=id=>document.getElementById(id);
const val=id=>$(id).value.trim();
let weekCount=0;

const esc=s=>(s||"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;","\"":"&quot;","'":"&#39;"}[c]));
// *word* (or *a phrase*) becomes a light-blue key term. Runs after esc, so the
// term text is already HTML-safe; requires non-space just inside the asterisks
// so stray "*" (bullets, "3 * 5") don't accidentally match.
const keyTerms=h=>h.replace(/\*(\S(?:[^*\n]*\S)?)\*/g,'<span class="key">$1</span>');
const paras=t=>keyTerms(esc(t)).trim().split(/\n\s*\n/).filter(Boolean).map(p=>"<p>"+p.replace(/\n/g,"<br>")+"</p>").join("\n");

function uid(){weekCount++;return "w"+weekCount+"_"+(performance.now()|0);}

function countWords(t){const m=(t||"").trim().match(/[A-Za-z0-9][A-Za-z0-9'-]*/g);return m?m.length:0;}

// ---- inline, non-modal notifications --------------------------------------
// Native alert()/confirm() are silently suppressed inside a sandboxed iframe
// (e.g. the Google Sites embed used on the district network), so surface every
// message in-page instead. type: "error" | "warn" | "info". Styles are injected
// once so this stays self-contained (both generators).
function notify(msg,type){
  let host=$("app-toasts");
  if(!host){
    const st=document.createElement("style");
    st.textContent=
`#app-toasts{position:fixed;left:50%;bottom:1rem;transform:translateX(-50%);z-index:9999;display:flex;flex-direction:column;gap:.5rem;width:min(92%,440px)}
#app-toasts .toast{font:600 .85rem/1.45 system-ui,-apple-system,sans-serif;padding:.6rem .8rem;border-radius:10px;box-shadow:0 4px 14px rgba(0,0,0,.18);display:flex;gap:.5rem;align-items:flex-start;animation:toastin .2s ease}
#app-toasts .toast .x{margin-left:auto;flex:none;cursor:pointer;opacity:.6;font-weight:700;line-height:1}
#app-toasts .toast.error{background:#fef2f2;border:1px solid #fecaca;color:#b91c1c}
#app-toasts .toast.warn{background:#fff7ed;border:1px solid #fed7aa;color:#9a3412}
#app-toasts .toast.info{background:#eff6ff;border:1px solid #bfdbfe;color:#1d4ed8}
@keyframes toastin{from{opacity:0;transform:translateY(6px)}to{opacity:1;transform:none}}`;
    document.head.appendChild(st);
    host=document.createElement("div");host.id="app-toasts";document.body.appendChild(host);
  }
  const t=document.createElement("div");t.className="toast "+(type||"info");
  t.innerHTML=`<span>${esc(msg)}</span><span class="x" title="Dismiss">×</span>`;
  const kill=()=>{t.style.opacity="0";setTimeout(()=>t.remove(),200);};
  t.querySelector(".x").onclick=kill;
  host.appendChild(t);
  setTimeout(kill,type==="error"?9000:7000);
  return t;
}

// ---- image handling (downscale to keep file sizes sane; convert HEIC) ----
const HEIC_RE=/\.(heic|heif)$/i;
function isHeic(file){
  const t=(file.type||"").toLowerCase();
  return t==="image/heic"||t==="image/heif"||HEIC_RE.test(file.name||"");
}
function isGif(file){return (file.type||"").toLowerCase()==="image/gif"||/\.gif$/i.test(file.name||"");}
// An animated GIF has more than one Graphic Control Extension block (21 F9 04).
function isAnimatedGif(buffer){
  const a=new Uint8Array(buffer);let n=0;
  for(let i=0;i<a.length-3;i++){
    if(a[i]===0x21&&a[i+1]===0xF9&&a[i+2]===0x04){if(++n>1)return true;}
  }
  return false;
}
function blobToDataURL(blob){
  return new Promise((res,rej)=>{const fr=new FileReader();fr.onload=()=>res(fr.result);fr.onerror=rej;fr.readAsDataURL(blob);});
}
// iPhone/iPad photos are often HEIC. Safari can decode them natively; other
// browsers can't, so convert to JPEG first with the bundled heic2any.
async function toRenderable(file){
  if(isHeic(file)&&typeof window.heic2any==="function"){
    const out=await window.heic2any({blob:file,toType:"image/jpeg",quality:0.9});
    return Array.isArray(out)?out[0]:out;   // a JPEG Blob
  }
  return file;
}
const GIF_WARN_MB=5;
// Returns an image object (throws on decode failure; the caller shows a message).
async function readImage(file){
  const blob=await toRenderable(file);      // may throw → caller shows a message
  // Animated GIFs must skip the canvas re-encode (it keeps only the first
  // frame). Embed the original bytes so the animation survives in the page.
  if(isGif(file)&&isAnimatedGif(await blob.arrayBuffer())){
    const mb=blob.size/1048576;
    // A native confirm() is suppressed in the sandboxed embed, so rather than
    // silently drop a big GIF we keep it and warn — the student can remove it
    // from the thumbnails if the file gets too large.
    if(mb>GIF_WARN_MB)
      notify(`Added a ${mb.toFixed(1)} MB animated GIF — it's embedded at full size, so your portfolio will be large and slow to open. Remove it and use a smaller GIF if you can.`,"warn");
    return {name:file.name,caption:"",dataUrl:await blobToDataURL(blob)};
  }
  return await new Promise((res,rej)=>{
    const fr=new FileReader();
    fr.onload=()=>{
      const img=new Image();
      img.onload=()=>{
        const max=1400;let{width:w,height:h}=img;
        if(w>max||h>max){const s=Math.min(max/w,max/h);w=Math.round(w*s);h=Math.round(h*s);}
        const c=document.createElement("canvas");c.width=w;c.height=h;
        // JPEG has no alpha, so transparent pixels would encode as black --
        // which wipes out a transparent PNG diagram or CAD render. Paint white first.
        const ctx=c.getContext("2d");ctx.fillStyle="#fff";ctx.fillRect(0,0,w,h);
        ctx.drawImage(img,0,0,w,h);
        res({name:file.name,caption:"",dataUrl:c.toDataURL("image/jpeg",0.82)});
      };
      img.onerror=()=>rej(new Error("decode failed"));img.src=fr.result;
    };
    fr.onerror=rej;fr.readAsDataURL(blob);
  });
}
function imgError(file){
  const n=file&&file.name?` "${file.name}"`:"";
  notify(`Sorry, that image${n} couldn't be added. If it's an iPhone/iPad HEIC photo, try once more — otherwise export it as a JPG or PNG and re-upload.`,"error");
}

function wireDrop(el,onFiles){
  const run=async files=>{
    if(!files||!files.length)return;
    const prev=el.textContent;el.classList.add("busy");
    el.textContent="Adding photos… (HEIC may take a few seconds)";
    try{await onFiles(files);}finally{el.classList.remove("busy");el.textContent=prev;}
  };
  el.addEventListener("click",()=>{
    // The input must stay in the document until the student picks: iOS Safari
    // can garbage-collect a detached input while Photos/Files/Camera is open,
    // and then change never fires (the upload silently does nothing).
    document.querySelectorAll("input.wdrop-picker").forEach(n=>n.remove());
    const inp=document.createElement("input");inp.type="file";inp.accept="image/*,.heic,.heif";inp.multiple=true;
    inp.className="wdrop-picker";inp.hidden=true;
    document.body.appendChild(inp);
    inp.addEventListener("change",()=>{const files=[...inp.files];inp.remove();run(files);});
    inp.addEventListener("cancel",()=>inp.remove());
    inp.click();
  });
  el.addEventListener("dragover",e=>{e.preventDefault();el.classList.add("over");});
  el.addEventListener("dragleave",()=>el.classList.remove("over"));
  el.addEventListener("drop",e=>{e.preventDefault();el.classList.remove("over");
    run([...e.dataTransfer.files].filter(f=>f.type.startsWith("image/")||isHeic(f)));});
}

// ---- sentence-starter engine (the STARTERS phrase lists stay per-page) ----
// Each writing box gets a small "💡 Ideas" button that opens a bar with one
// suggestion and ‹ › 🎲 to step through them. Closed by default (open when the
// student has tips on, see wireChrome), and it no longer rotates on its own:
// students know the format, and a line that changed every few seconds under
// the box they were typing in was a distraction. The box's word counter is
// pulled onto the same row, so a closed bar costs no extra line.
// A list item is either a sentence starter (a string, tapped to insert it) or a
// guiding question ({q:"..."}), which is only something to think about: tapping
// it inserts nothing. Questions are styled by .starter.is-question per page.
const FADE_MS=250;
const isQuestion=item=>!!(item&&item.q);
function showStarter(bar,fade){
  const el=bar.querySelector(".starter-text"), item=bar._list[+bar.dataset.idx];
  const paint=()=>{
    const q=isQuestion(item);
    bar.classList.toggle("is-question",q);
    bar.querySelector(".starter-label").textContent=q?"Think about:":"Try:";
    el.title=q?"A question to think about as you write":"Click to insert this starter";
    el.textContent=q?item.q:item;el.style.opacity="1";
  };
  if(fade){el.style.opacity="0";setTimeout(paint,FADE_MS);}else paint();
}
// Swap a wired bar's list (e.g. the grade changed). Keeps the item on show if
// it's still in the new list, so this never flickers when nothing changed.
function setStarterList(bar,list){
  if(!bar||!bar._list||!list||!list.length)return;
  const cur=bar._list[+bar.dataset.idx];
  if(bar._list===list)return;
  bar._list=list;
  const i=list.findIndex(it=>it===cur||(isQuestion(it)&&isQuestion(cur)&&it.q===cur.q));
  bar.dataset.idx=i>=0?i:Math.floor(Math.random()*list.length);
  if(i<0)showStarter(bar,false);
}
function advanceStarter(bar,dir){const n=bar._list.length;bar.dataset.idx=((+bar.dataset.idx)+(dir||1)+n)%n;showStarter(bar,true);}
function randomStarter(bar){const n=bar._list.length;if(n>1){let j;do{j=Math.floor(Math.random()*n);}while(j===(+bar.dataset.idx));bar.dataset.idx=j;}showStarter(bar,true);}
function insertAtCaret(ta,text){
  const s=ta.selectionStart??ta.value.length, e=ta.selectionEnd??ta.value.length;
  ta.value=ta.value.slice(0,s)+text+ta.value.slice(e);
  ta.selectionStart=ta.selectionEnd=s+text.length;
  ta.focus();ta.dispatchEvent(new Event("input",{bubbles:true}));
}
function wireStarter(ta,bar,list,seed){
  if(!ta||!bar||!list||!list.length)return;
  chromeStyles();
  bar.innerHTML='<button type="button" class="starter-toggle" title="Sentence starters and questions" aria-expanded="false">💡 Ideas</button>'+
    '<span class="starter-label">Try:</span>'+
    '<button type="button" class="starter-text" title="Click to insert this starter"></button>'+
    '<button type="button" class="starter-nav starter-prev" title="Previous suggestion" aria-label="Previous suggestion">‹</button>'+
    '<button type="button" class="starter-nav starter-next" title="Next suggestion" aria-label="Next suggestion">›</button>'+
    '<button type="button" class="starter-nav starter-rand" title="Random suggestion" aria-label="Random suggestion">🎲</button>';
  // The box's word counter sits right after the bar in every page's markup;
  // move it onto the bar's row. Its id/classes are unchanged, so the page
  // still finds it.
  const ctr=bar.nextElementSibling;
  if(ctr&&ctr.classList.contains("counter"))bar.appendChild(ctr);
  bar._ta=ta;bar._list=list;
  bar.dataset.idx=((seed%list.length)+list.length)%list.length;
  showStarter(bar,false);
  // Closed by default only on the minimal pages (wireChrome); the one-pager has
  // no tips switch, so its starters stay open as before.
  const bc=document.body.classList;
  setStarterOpen(bar,!bc.contains("chrome")||bc.contains("tips"));
  bar.querySelector(".starter-toggle").onclick=()=>setStarterOpen(bar,!bar.classList.contains("open"));
  bar.querySelector(".starter-text").onclick=()=>{
    const item=bar._list[+bar.dataset.idx];
    if(isQuestion(item))ta.focus();else insertAtCaret(ta,item);
  };
  bar.querySelector(".starter-prev").onclick=()=>advanceStarter(bar,-1);
  bar.querySelector(".starter-next").onclick=()=>advanceStarter(bar,1);
  bar.querySelector(".starter-rand").onclick=()=>randomStarter(bar);
}
function setStarterOpen(bar,open){
  bar.classList.toggle("open",open);
  const t=bar.querySelector(".starter-toggle");if(t)t.setAttribute("aria-expanded",open?"true":"false");
}

// ---- key term word bank (grades 9–11) --------------------------------------
// keyterms.json maps grade -> unit -> rotation -> {terms, notes}. It's built from
// the Google Sites key terms pages by tools/scrape_keyterms.py, because the
// browser can't read Sites directly (no CORS header). The bank sits right under
// the page's key terms panel and borrows its .help look; when there's no list
// for the student's grade/unit/classroom it stays hidden and the panel looks as
// it always did. Tapping a chip types *term* into the writing box used last.
const KT_ROTATIONS=["Art","Computer Lab","Physics","Machine Shop"];
const KT_RE=/\*(\S(?:[^*\n]*\S)?)\*/g;          // the same rule as keyTerms()
const KT_HIDE_KEY="dpea.kt.hidden";
let _ktData=null, _ktLoading=null, _ktKeep=new Set();
function loadKeyTerms(){
  if(!_ktLoading)_ktLoading=fetch("keyterms.json")
    .then(r=>{if(!r.ok)throw new Error(r.status);return r.json();})
    .then(d=>{_ktData=d.grades||{};_ktKeep=new Set(d.keepCase||[]);})
    .catch(()=>{_ktData={};});                    // offline or missing: no bank, nothing breaks
  return _ktLoading;
}
// Lower case, punctuation to spaces, and a plural -s dropped, padded with spaces
// so includes() only matches whole words: "Calipers" matches "caliper".
const ktNorm=s=>" "+(s||"").toLowerCase().replace(/[^a-z0-9]+/g," ").trim().split(" ")
  .map(w=>w.length>3&&!/ss$/.test(w)?w.replace(/s$/,""):w).join(" ")+" ";
// "Vertical Mill or Mill", "Chamfer(s), Chamfer mill, or Chamfering" and
// "Light Emitting Diode (LED)" each name one idea several ways; any of them
// counts as using the term. The first is what a tap inserts.
function ktVariants(term){
  const m=term.match(/\s*\(([^()]*)\)\s*$/);
  const base=(m?term.slice(0,m.index):term).trim()||term;
  const out=base.split(/\s*,\s*(?:or\s+|and\s+|&\s+)?|\s+(?:and\/)?or\s+/i).map(s=>s.trim()).filter(Boolean);
  if(m&&/^[A-Z0-9]{2,}$/.test(m[1].trim()))out.push(m[1].trim());
  return out.length?out:[term];
}
// Students asked for chips to match where they land: capitalized to start a
// sentence, lower case inside one. The bank is mostly Title Case ("Balanced
// Force", "Angle of Reflection"), so mid-sentence every Title Case word is
// lowered except names (keepCase in keyterms.json, from
// tools/keyterms-names.json: "Arduino", "Ohm" for "Ohm's"). All-caps words,
// single letters and anything with a digit or symbol stay as written: BOM, C++,
// X, 3D. At a sentence start the first letter is capitalized, unless the term
// opens with a number ("#25 drill", "3D printed").
// A sentence starts at the top of the box, after a line break, or after
// . ! ? (past any closing quote, bracket or key term asterisk) -- but not after
// e.g. / i.e. / vs.
function ktSentenceStart(before){
  if(!before.trim()||/\n\s*$/.test(before))return true;
  if(/\b(?:e\.g|i\.e|vs)\.\s*$/i.test(before))return false;
  return /[.!?]["'\u201d\u2019)\]*]*\s*$/.test(before);
}
function ktCase(term,before){
  let t=term.replace(/[A-Za-z][A-Za-z']*/g,(w,i)=>{
    if(/[A-Za-z0-9]/.test(term[i-1]||"")||/[0-9]/.test(term[i+w.length]||""))return w;  // part of 3D, P95
    if(!/^[A-Z][a-z]+(?:'s?)?$/.test(w)||_ktKeep.has(w.replace(/'s?$/,"")))return w;
    return w.toLowerCase();
  });
  if(ktSentenceStart(before))t=t.replace(/^([^A-Za-z0-9]*)([a-z])/,(m,p,c)=>p+c.toUpperCase());
  return t;
}
// Insert at the caret like insertAtCaret, with a space either side where the
// term would otherwise run into a word (or after it at the very end, so the
// student can keep typing). The caret stays put on screen
// (preventScroll) since the student is already looking at that box.
// The term arrives bare; it's cased for its spot (ktCase) and wrapped in *...*.
function ktInsert(ta,term){
  const s=ta.selectionStart??ta.value.length, e=ta.selectionEnd??ta.value.length;
  const before=ta.value.slice(0,s), after=ta.value.slice(e);
  const text="*"+ktCase(term,before)+"*";
  const ins=(before&&!/\s$/.test(before)?" ":"")+text+(!after||/^[A-Za-z0-9*]/.test(after)?" ":"");
  ta.value=before+ins+after;
  ta.selectionStart=ta.selectionEnd=s+ins.length;
  ta.focus({preventScroll:true});ta.dispatchEvent(new Event("input",{bubbles:true}));
}
// The bank pins to the top of the form while the student scrolls down to a
// writing box. -1.25rem cancels the form's own padding so it sits flush with
// the top edge; on phones the page itself scrolls, so it pins at 0.
let _ktStyled=false;
function ktStyle(){
  if(_ktStyled)return;_ktStyled=true;
  const st=document.createElement("style");
  st.textContent=
`.kt{position:sticky;top:-1.25rem;z-index:5;box-shadow:0 4px 10px rgba(15,23,42,.08)}
@media (max-width:820px){.kt{top:0}}
.kt-head{display:flex;align-items:baseline;gap:.5rem;flex-wrap:wrap}
.kt-head .kt-sub{opacity:.8}
.kt-head .kt-used{margin-left:auto;font-weight:600}
.kt-toggle{background:transparent;color:inherit;border:1px solid currentColor;opacity:.7;border-radius:999px;padding:.05rem .55rem;font-size:.72rem}
.kt-toggle:hover{opacity:1}
.kt.kt-collapsed .kt-body,.kt.kt-collapsed .kt-tabs{display:none}
.kt-tabs{display:flex;gap:.3rem;flex-wrap:wrap;margin:.45rem 0 0}
.kt-tab{background:#fff;color:inherit;border:1px solid rgba(15,23,42,.15);border-radius:999px;padding:.15rem .6rem;font-size:.75rem}
.kt-tab.on{background:currentColor}
.kt-tab.on span{color:#fff}
.kt-tab .kt-n{font-weight:700;margin-left:.25rem}
.kt-notes{margin:.45rem 0 0;font-size:.78rem}
.kt-notes p{margin:.15rem 0}
.kt-notes a{color:inherit;font-weight:600}
.kt-chips{display:flex;flex-wrap:wrap;gap:.3rem;margin:.45rem 0 0;max-height:4.6rem;overflow-y:auto;padding:1px}
.kt-chip{background:#fff;color:var(--ink,#1e293b);border:1px solid rgba(15,23,42,.15);border-radius:999px;padding:.18rem .6rem;font-size:.78rem;font-weight:500;line-height:1.3;text-align:left}
.kt-chip:hover{border-color:currentColor}
.kt-chip.said{border-style:dashed;border-color:#b45309}
.kt-chip.used{background:#f0fdf4;border-color:#86efac;color:#166534}
.kt-chip.used::before{content:"✓ ";font-weight:700}
.kt-tip{margin:.35rem 0 0;font-size:.72rem;opacity:.8}`;
  document.head.appendChild(st);
}
// The word bank was a student request: thanks, IK.
// opts: {panel: the page's key terms .help element, grade(), unit(),
//        rotation(): the classroom, or omit it to show all four as tabs,
//        boxes(): the writing textareas a chip can type into}
// Returns {update()}; call update() whenever the post changes (validate() is a
// good spot -- it already runs on every edit and after every load).
function wireKeyTermBank(opts){
  ktStyle();
  const el=document.createElement("div");
  el.className=opts.panel.className.replace(/\btips-only\b/,"").trim()+" kt";el.hidden=true;   // same look as the panel (but shown even when tips are off)
  opts.panel.after(el);
  let last=null, shown="", tab=null;
  document.addEventListener("focusin",e=>{if(opts.boxes().includes(e.target))last=e.target;});
  let hidden=false;try{hidden=sessionStorage.getItem(KT_HIDE_KEY)==="1";}catch(e){}

  const usage=()=>{
    const texts=opts.boxes().map(t=>t.value);
    const keys=texts.flatMap(t=>[...t.matchAll(KT_RE)].map(m=>ktNorm(m[1])));
    return {keys,plain:ktNorm(texts.join(" "))};
  };
  const isUsed=(term,u)=>ktVariants(term).some(v=>{const n=ktNorm(v);return u.keys.some(k=>k.includes(n));});
  const isSaid=(term,u)=>ktVariants(term).some(v=>u.plain.includes(ktNorm(v)));

  function hint(msg){
    el.classList.remove("kt-collapsed");
    el.innerHTML=`<div class="kt-head"><strong>📚 Word bank</strong><span class="kt-sub">${esc(msg)}</span></div>`;
  }
  function render(g,u,rots,bank){
    const multi=!opts.rotation;
    if(!rots.includes(tab))tab=rots[0];
    const list=bank[tab];
    el.classList.toggle("kt-collapsed",hidden);
    el.innerHTML=
      `<div class="kt-head"><strong>📚 Word bank</strong>`+
      `<span class="kt-sub">Grade ${esc(g)} · Unit ${esc(u)}${multi?"":" · "+esc(tab)}</span>`+
      `<span class="kt-used"></span><button type="button" class="kt-toggle">${hidden?"Show":"Hide"}</button></div>`+
      (multi?`<div class="kt-tabs" role="tablist">${rots.map(r=>
        `<button type="button" class="kt-tab${r===tab?" on":""}" role="tab" data-rot="${esc(r)}"><span>${esc(r)}<span class="kt-n"></span></span></button>`).join("")}</div>`:"")+
      `<div class="kt-body">`+
      ((list.notes||[]).length?`<div class="kt-notes">${list.notes.map(n=>{
        const t=esc(n.text.replace(/^\((.*)\)$/s,"$1"));
        return `<p>📝 ${t}${n.link?` <a href="${esc(n.link)}" target="_blank" rel="noopener">(open)</a>`:""}</p>`;}).join("")}</div>`:"")+
      `<div class="kt-chips">${(list.terms||[]).map((t,i)=>
        `<button type="button" class="kt-chip" data-i="${i}" title="Add *${esc(ktVariants(t)[0])}* where you're typing">${esc(t)}</button>`).join("")}</div>`+
      `<div class="kt-tip">Tap a term to add it, highlighted, where you're typing. ✓ = in your post as a key term.</div>`+
      `</div>`;
    el.querySelector(".kt-toggle").onclick=()=>{
      hidden=!hidden;try{sessionStorage.setItem(KT_HIDE_KEY,hidden?"1":"0");}catch(e){}
      el.classList.toggle("kt-collapsed",hidden);el.querySelector(".kt-toggle").textContent=hidden?"Show":"Hide";
    };
    el.querySelectorAll(".kt-tab").forEach(b=>b.onclick=()=>{tab=b.dataset.rot;shown="";update();});
    el.querySelectorAll(".kt-chip").forEach(b=>{
      // Keep the caret in the writing box: without this, pressing the chip
      // moves focus to it and the textarea forgets where the student was.
      b.addEventListener("pointerdown",e=>e.preventDefault());
      b.addEventListener("mousedown",e=>e.preventDefault());
      b.onclick=()=>{
        const ta=last&&document.contains(last)&&!last.readOnly?last:null;
        if(!ta){notify("Tap in the box you're writing in first, then tap a term.","info");return;}
        ktInsert(ta,ktVariants(list.terms[+b.dataset.i])[0]);
      };
    });
  }
  function marks(bank,rots){
    const u=usage(), list=bank[tab].terms||[];
    let n=0;
    el.querySelectorAll(".kt-chip").forEach(b=>{
      const t=list[+b.dataset.i], used=isUsed(t,u), said=!used&&isSaid(t,u);
      if(used)n++;
      b.classList.toggle("used",used);b.classList.toggle("said",said);
      b.setAttribute("aria-pressed",used?"true":"false");
      if(said)b.title="In your writing but not highlighted yet: wrap it in *asterisks*";
      else b.title=`Add *${ktVariants(t)[0]}* where you're typing`;
    });
    const usedEl=el.querySelector(".kt-used");
    if(usedEl)usedEl.textContent=list.length?`${n} of ${list.length} used`:"";
    el.querySelectorAll(".kt-tab").forEach(b=>{
      const c=(bank[b.dataset.rot].terms||[]).filter(t=>isUsed(t,u)).length;
      b.querySelector(".kt-n").textContent=c?`✓${c}`:"";
    });
  }
  function update(){
    if(!_ktData){loadKeyTerms().then(update);return;}
    const g=opts.grade(), u=opts.unit(), byGrade=_ktData[g];
    const off=()=>{el.hidden=true;shown="";};
    if(!byGrade)return off();
    const rot=opts.rotation?opts.rotation():null;
    if(!u||(opts.rotation&&!rot)){
      shown="";el.hidden=false;
      return hint(`Pick your unit${opts.rotation?" and classroom":""} in the Title Card to see its key terms.`);
    }
    const bank=byGrade[u]||{};
    const rots=(opts.rotation?[rot]:KT_ROTATIONS).filter(r=>bank[r]);
    if(!rots.length)return off();
    if(opts.rotation)tab=rot;
    const key=[g,u,tab,rots.join()].join("|");
    if(key!==shown||!rots.includes(tab)){render(g,u,rots,bank);shown=[g,u,tab,rots.join()].join("|");}
    el.hidden=false;
    marks(bank,rots);
  }
  return {update};
}

// ---- downloaded-post stylesheet (shared base + per-page theme) ----
// t = {accent, gradFrom, gradTo, overlay}; extra = optional page-specific CSS
// (e.g. the unit generator's rubric / file-management rules) inserted before
// the footer. This string is inlined into every self-contained post.
function postCSS(t, extra){
  return `
:root{--accent:${t.accent};--ink:#1e293b;--muted:#64748b;--bg:#fff;--border:#e2e8f0}
*{box-sizing:border-box}body{margin:0;background:var(--bg);color:var(--ink);font-family:Georgia,"Times New Roman",serif;font-size:18px;line-height:1.65}
.cover{position:relative;margin-bottom:2.5rem}
.cover .banner{height:300px;background:linear-gradient(120deg,${t.gradFrom},${t.gradTo})}
.cover img{display:block;width:100%;max-height:460px;object-fit:cover}
.cover-text{position:absolute;left:0;bottom:0;width:100%;z-index:3;padding:2rem 1.5rem 1.25rem;background:linear-gradient(to top,${t.overlay},transparent);color:#fff;font-family:system-ui,sans-serif}
.cover-text h1{font-size:clamp(1.8rem,5vw,3rem);margin:0}
.subtitle{margin:.3rem 0 0;font-size:1.05rem;opacity:.92}
.cover-logo{position:absolute;z-index:2;display:block;height:auto}
.cover-logo.hero{top:46%;left:50%;transform:translate(-50%,-50%);width:168px}
.cover-logo.badge{top:1rem;right:1rem;width:78px;filter:drop-shadow(0 1px 3px rgba(0,0,0,.55))}
main{max-width:860px;margin:0 auto;padding:0 1.25rem}
section{margin-bottom:3.5rem}
h2{font-family:system-ui,sans-serif;font-size:1.5rem;color:rgb(25,25,25);border-bottom:2px solid var(--border);padding-bottom:.4rem;margin-bottom:1rem}
p{margin:0 0 1.25rem}
.key{color:rgb(0,67,250);font-weight:600}
.gallery{display:grid;gap:1rem;margin:1.5rem 0;grid-template-columns:repeat(2,1fr)}
figure{margin:0}
figure img{display:block;width:100%;height:auto;border-radius:10px;border:1px solid var(--border)}
figcaption{font-family:system-ui,sans-serif;font-size:.85rem;color:var(--muted);margin-top:.5rem;font-style:italic}
pre{background:#0f172a;color:#e2e8f0;padding:1.1rem 1.25rem;border-radius:10px;overflow-x:auto;font-size:.9rem;line-height:1.5}
code{font-family:"SF Mono",Consolas,monospace}
${extra||""}footer{max-width:860px;margin:2rem auto 3rem;padding:1.25rem;border-top:1px solid var(--border);font-family:system-ui,sans-serif;font-size:.9rem;color:var(--muted);text-align:center}
@media (max-width:640px){body{font-size:16px}.gallery{grid-template-columns:1fr}.cover-logo.hero{width:132px}.cover-logo.badge{width:62px}}
`;
}

// ---- cover header for the downloaded post (banner-or-photo + DPEA logo + text) ----
// The logo sits centered on the gradient ("hero") or as a small corner badge over
// an uploaded cover ("badge"). It is omitted entirely for personal projects.
function coverHeader(d, name, sub){
  const cover=d.cover?`<img src="${d.cover}" alt="Cover image">`:`<div class="banner"${d.gradient?` style="background:${gradCss(d.gradient)}"`:""}></div>`;
  const logo=(d.meta&&d.meta.personal)?"":`<img class="cover-logo ${d.cover?"badge":"hero"}" src="${DPEA_LOGO}" alt="DPEA logo">`;
  return `<header class="cover">
${cover}${logo?"\n"+logo:""}
<div class="cover-text">
<h1>${esc(name)}</h1>
<p class="subtitle">${sub}</p>
</div>
</header>`;
}

// ---- cover gradient picker (banner color used when there is no cover photo) ----
const COVER_GRADIENTS={
  blue:{from:"#0ea5e9",to:"#1e293b"},
  orange:{from:"#f97316",to:"#7c2d12"},
  green:{from:"#22c55e",to:"#14532d"},
  red:{from:"#ef4444",to:"#450a0a"},
  gray:{from:"#94a3b8",to:"#1e293b"},
};
const gradCss=g=>`linear-gradient(120deg,${g.from},${g.to})`;
let coverGradient=null;                 // {from,to} currently selected
function currentGrad(){return coverGradient;}
function markGrad(key){document.querySelectorAll("#gradPick .grad-sw").forEach(b=>b.classList.toggle("sel",b.dataset.grad===key));}
function selectPreset(key,onChange){coverGradient={...COVER_GRADIENTS[key]};markGrad(key);$("gradCustom").hidden=true;if(onChange)onChange();}
function selectCustom(onChange){coverGradient={from:$("gradFrom").value,to:$("gradTo").value};markGrad("custom");$("gradCustom").hidden=false;if(onChange)onChange();}
// Builds the swatch row into #gradPick and wires #gradFrom/#gradTo/#gradCustom.
function initGradPicker(defaultKey,onChange){
  const pick=$("gradPick");if(!pick)return;
  pick.innerHTML=Object.keys(COVER_GRADIENTS).map(k=>`<button type="button" class="grad-sw" data-grad="${k}" title="${k}" style="background:${gradCss(COVER_GRADIENTS[k])}"></button>`).join("")+
    `<button type="button" class="grad-sw grad-custom" data-grad="custom" title="Custom colors">🎨</button>`;
  pick.querySelectorAll(".grad-sw").forEach(b=>b.onclick=()=>b.dataset.grad==="custom"?selectCustom(onChange):selectPreset(b.dataset.grad,onChange));
  $("gradFrom").oninput=$("gradTo").oninput=()=>selectCustom(onChange);
  selectPreset(defaultKey);             // default selection (no onChange on init)
}
// Restore a saved selection: match a preset, else treat as custom.
function setGrad(g){
  if(!g)return;
  const key=Object.keys(COVER_GRADIENTS).find(k=>COVER_GRADIENTS[k].from===g.from&&COVER_GRADIENTS[k].to===g.to);
  if(key){selectPreset(key);}
  else{$("gradFrom").value=g.from;$("gradTo").value=g.to;selectCustom();}
}

// ---- grade defaults: project name + reference cover photos ----
// Grades 9-11 each build one set project, so picking a grade fills in its name.
// 12th graders choose their own project and type it in.
const GRADE_PROJECTS={"9":"Luminism Shadow Box (LSB)","10":"Light Sculpture (LS)","11":"Kinetic Sculpture (KS)"};
// Fill the project for this grade, but only over a blank or another grade's
// default -- never over a name the student typed themselves.
function fillGradeProject(grade){
  const el=$("project");if(!el)return;
  const v=el.value.trim();
  if(v&&!Object.values(GRADE_PROJECTS).includes(v))return;
  el.value=GRADE_PROJECTS[grade]||"";
}

// Stock photos of each grade's project, for students who don't have a good
// banner shot yet. Converted to JPEG from ref_imgs/ (browsers outside Safari
// can't show HEIC). A grade with no photos here doesn't offer the toggle.
const REF_COVERS={
  "9":[],
  "10":["assets/covers/ls/ls_base_and_knob.jpg","assets/covers/ls/ls_isometric.jpg","assets/covers/ls/ls_pcb.jpg"],
  "11":[],
};
// The page's state.cover holds the photo as a data: URL (the downloaded post is
// one self-contained file); state.coverRef records which reference it came from,
// so the toggle survives a reload and a grade change can swap it.
// opts: {grade:()=>grade or "" when refs don't apply, onChange:()=>re-render+save}
let refOpts=null, refToken=0;
const refList=()=>(refOpts&&REF_COVERS[refOpts.grade()])||[];
function syncRefToggle(){
  const has=refList().length>0;
  $("refCoverWrap").hidden=!has;
  $("refCover").checked=!!state.coverRef;
  $("refNav").hidden=!state.coverRef||refList().length<2;
}
// Load a reference photo: the given path, or a random one other than the current.
async function pickRefCover(path){
  const list=refList();
  if(!path){
    const pool=list.length>1?list.filter(p=>p!==state.coverRef):list;
    path=pool[Math.floor(Math.random()*pool.length)];
  }
  if(!path)return;
  const token=++refToken;
  try{
    const res=await fetch(path);if(!res.ok)throw new Error(res.status);
    const blob=await res.blob();
    const r=await readImage(new File([blob],path.split("/").pop(),{type:blob.type||"image/jpeg"}));
    if(token!==refToken)return;               // a newer pick/clear won the race
    state.cover=r.dataUrl;state.coverRef=path;
  }catch(e){
    if(token!==refToken)return;
    notify("Sorry, the reference photo couldn't be loaded. Check your connection, or add your own cover image.","error");
    state.coverRef=null;
  }
  syncRefToggle();refOpts.onChange();
}
// Step through the grade's photos in order, wrapping at either end (the same
// ‹ › 🎲 controls as the sentence starters).
function stepRefCover(dir){
  const list=refList();if(!list.length)return;
  const i=list.indexOf(state.coverRef);
  pickRefCover(list[(i+dir+list.length)%list.length]);
}
function clearRefCover(){
  refToken++;
  if(state.coverRef){state.cover=null;state.coverRef=null;}
  syncRefToggle();
}
// Grade (or personal mode) changed: a reference cover follows to the new
// project's photos, or goes away if that grade has none.
function refGradeChanged(){
  if(state.coverRef){
    if(refList().length){pickRefCover();return;}
    clearRefCover();refOpts.onChange();return;
  }
  syncRefToggle();
}
function wireRefCover(opts){
  refOpts=opts;
  $("refCover").onchange=()=>{
    if($("refCover").checked)pickRefCover();
    else{clearRefCover();opts.onChange();}
  };
  $("refPrev").onclick=()=>stepRefCover(-1);
  $("refNext").onclick=()=>stepRefCover(1);
  $("refRand").onclick=()=>pickRefCover();
  syncRefToggle();
}

// ---- standard file names ---------------------------------------------------
// One naming scheme for each kind of file, used by the generators when a post
// downloads and by drive.js when it files a student's earlier work, so both
// end up with the same name. Each takes a post's meta, which is the same
// whether it comes from collect() or from a downloaded post's embedded
// #portfolio-data.
const CLASS_SHORT={"Art":"ART","Physics":"PHYS","Machine Shop":"SHOP","Computer Lab":"COMP"};
const fileAlnum=s=>((s||"").replace(/[^A-Za-z0-9]/g,""));
// CamelCase, letters only: "Solar Tracker 2" -> "SolarTracker"
function camelLetters(s){return ((s||"").split(/[^A-Za-z]+/).filter(Boolean).map(w=>w[0].toUpperCase()+w.slice(1)).join(""));}
// <first-initial><last-name-first-4>: Ada Lovelace -> ALove. Very old posts only
// have a single `student` name, so fall back to splitting that.
function fileWho(meta){
  let first=meta.first, last=meta.last;
  if(!first&&!last&&meta.student){const parts=meta.student.trim().split(/\s+/);first=parts.shift()||"";last=parts.join(" ");}
  const fi=(fileAlnum(first)[0]||"").toUpperCase();
  const ln=fileAlnum(last).slice(0,4);
  const lnCased=ln?ln[0].toUpperCase()+ln.slice(1).toLowerCase():"";
  return (fi+lnCased)||"XX";
}
// Rotation post. School posts: <who>_<classroom>_Grade<N>_Unit<N>.html
//   e.g. Ada Lovelace, Computer Lab, Grade 10, Unit 4 -> ALove_COMP_Grade10_Unit4.html
// Personal posts, and every 12th-grade post: <who>_<CamelProject>_<CamelFocus>.html
//   e.g. ALove_SolarTracker_MotorMount.html. focus is the week's title.
function rotationPostName(meta,focus){
  const who=fileWho(meta);
  if(meta.personal||meta.grade==="12"){
    return `${who}_${camelLetters(meta.project)||"Project"}_${camelLetters(focus)||"Focus"}.html`;
  }
  const cls=CLASS_SHORT[meta.classroom]||"CLASS";
  return `${who}_${cls}_Grade${fileAlnum(meta.grade)||"X"}_Unit${fileAlnum(meta.unit)||"X"}.html`;
}
// Unit post. Grades 9-11: <who>_UnitPost_Grade<N>_Unit<N>.html
//   e.g. ALove_UnitPost_Grade10_Unit4.html
// Grade 12 posts monthly: <who>_MonthlyPost_Grade12_<Month>.html
//   e.g. ALove_MonthlyPost_Grade12_September.html
function unitPostName(meta){
  const monthly=meta.grade==="12";
  const period=monthly?(fileAlnum(meta.unit)||"X"):`Unit${fileAlnum(meta.unit)||"X"}`;
  return `${fileWho(meta)}_${monthly?"MonthlyPost":"UnitPost"}_Grade${fileAlnum(meta.grade)||"X"}_${period}.html`;
}
// One-pagers are hosted, so they're named for the project, URL-style:
// "Schlieren Effect" -> schlieren-effect
function projectSlug(project){
  return (project||"one-pager").toLowerCase().replace(/[^a-z0-9]+/g,"-").replace(/^-|-$/g,"")||"one-pager";
}
// Performance review: <who>_PerfReview_<week date>.html
function perfReviewName(meta){return fileWho(meta)+"_PerfReview_"+(meta.week||"draft")+".html";}

// ---- draft persistence ----
// downloadBlob triggers a file download. autosave persists collect() to
// localStorage; each page sets its own DRAFT_KEY and provides collect().
function downloadBlob(filename,content,type){
  const blob=new Blob([content],{type});
  const url=URL.createObjectURL(blob);
  const a=document.createElement("a");a.href=url;a.download=filename;document.body.appendChild(a);a.click();a.remove();
  setTimeout(()=>URL.revokeObjectURL(url),1500);
}
// Autosave keeps as much as will fit. localStorage is ~5MB and a post full of
// photos can blow past that, so on a quota error we fall back to a text-only
// draft rather than losing the draft outright — and say so, once, instead of
// silently keeping a draft the student believes includes their photos. A page
// opts into the fallback by defining collectLight().
let autoTimer=null, quotaWarned=false;
function tryStore(data){
  try{localStorage.setItem(DRAFT_KEY,JSON.stringify(data));return true;}catch(e){return false;}
}
// Fades out rather than emptying: the note lives in a wrapping toolbar, and
// text coming and going reflowed the whole page on every pause in typing.
function savedNote(msg){
  const n=$("autonote");if(!n)return;
  n.textContent=msg;n.style.opacity="1";
  clearTimeout(n._fade);
  n._fade=setTimeout(()=>{n.style.opacity="0";},1500);
}
function warnOnce(msg){
  if(quotaWarned)return;
  quotaWarned=true;
  notify(msg,"warn");
}
function autosave(){
  // At once, not in the timer: a Save or Download pressed within the debounce
  // clears the dot, and a timer firing after it mustn't bring it back.
  markUnsaved(true);
  clearTimeout(autoTimer);
  autoTimer=setTimeout(()=>{
    // Signed in to Google Drive (drive.js)? Queue a copy there too. Drive has no
    // 5MB ceiling, so it gets the full draft even when the browser can't hold it.
    if(typeof driveDraftChanged==="function")driveDraftChanged();
    if(tryStore(collect())){savedNote("✓ saved in this browser");return;}
    const light=(typeof collectLight==="function")?collectLight():null;
    if(light&&tryStore(light)){
      savedNote("✓ saved — text only");
      warnOnce("This draft is too big to keep your photos in the browser. Your writing is saved, but you'll need to re-add photos if you reload. Use Save draft in the ⋯ menu to keep everything in a file.");
      return;
    }
    warnOnce("Couldn't save a draft in this browser. Use Save draft in the ⋯ menu to keep your work in a file.");
  },600);
}

// ---- minimal page chrome (weekly.html, unit.html) ------------------------------
// One slim top bar: a back link, the page name, the save note, the Download
// button(s) and a ⋯ menu for everything else (save, open, tips, clear). The
// download requirements live in a checklist that opens from the Download
// button instead of sitting on the page, and each section's heading says how
// many of its requirements are left. Long explanations are kept, marked
// .tips-only, and shown only with "Show tips" on (saved in the profile).
// Students know the format by now; a transfer or anyone who wants a refresher
// turns tips on from the menu.
const TIPS_DEFAULT=false;
let _chromeStyled=false;
function chromeStyles(){
  if(_chromeStyled)return;_chromeStyled=true;
  const st=document.createElement("style");
  st.textContent=
`body.chrome [hidden]{display:none!important}
body.chrome{display:flex;flex-direction:column;height:100vh}
body.chrome .form label>select{display:block;width:100%;margin-top:.25rem;padding:.5rem .6rem;border:1px solid var(--border);border-radius:8px;font:inherit;font-size:.9rem;background:#fff;color:var(--ink)}
body.chrome>.wrap{flex:1;min-height:0;height:auto}
.topbar{position:relative;z-index:20;display:flex;align-items:center;gap:.5rem;padding:.5rem .9rem;background:#fff;border-bottom:1px solid var(--border)}
.topbar .back{color:var(--muted);text-decoration:none;font-size:1.05rem;line-height:1;padding:.35rem .5rem;border-radius:8px}
.topbar .back:hover{background:#f1f5f9;color:var(--ink)}
.topbar h1{margin:0;font-size:1rem;font-weight:700;color:var(--ink);white-space:nowrap}
.topbar .spacer{flex:1}
.topbar .savednote{min-width:0;text-align:right}
.topbar .drive-chip{min-width:0}
.topbar .btn{padding:.45rem .9rem;font-size:.88rem}
.btn.incomplete{background:#fff;color:var(--accent);box-shadow:inset 0 0 0 1.5px var(--accent)}
.menu-btn{position:relative;background:transparent;color:var(--muted);border:1px solid var(--border);padding:.38rem .65rem;font-size:1rem;line-height:1}
.menu-btn:hover{background:#f8fafc;color:var(--ink)}
body.unsaved:not(.drive-live) .menu-btn::after{content:"";position:absolute;top:3px;right:3px;width:7px;height:7px;border-radius:50%;background:#f59e0b}
body.unsaved:not(.drive-live) #save::after{content:" •";color:#f59e0b}
.pop{position:absolute;top:calc(100% + 4px);right:.9rem;background:#fff;border:1px solid var(--border);border-radius:10px;box-shadow:0 10px 30px rgba(15,23,42,.15);z-index:30}
.menu-pop{min-width:13rem;padding:.3rem;display:flex;flex-direction:column}
.menu-pop button{display:block;width:100%;text-align:left;background:none!important;color:var(--ink)!important;border:0!important;border-radius:6px;padding:.5rem .7rem;font-size:.86rem;font-weight:500}
.menu-pop button:hover{background:#f1f5f9!important}
.menu-pop button.danger{color:#b91c1c!important}
.menu-pop button.armed{background:#b91c1c!important;color:#fff!important}
.menu-pop hr{border:0;border-top:1px solid var(--border);margin:.25rem 0;width:100%}
.menu-pop .menu-note{font-size:.72rem;color:var(--muted);padding:.1rem .7rem .4rem}
.gate.pop{width:min(26rem,calc(100vw - 2rem));padding:.5rem;max-height:70vh;overflow:auto;font-size:.84rem;margin:0}
.gate.pop .ghead{font-weight:700;margin:.25rem .35rem .3rem}
.gate.pop .req{display:flex;align-items:baseline;gap:.5rem;width:100%;text-align:left;background:none;border:0;border-radius:6px;padding:.3rem .35rem;font-weight:500;font-size:.84rem;cursor:default}
.gate.pop .req[data-fold]{cursor:pointer}
.gate.pop .req[data-fold]:hover{background:#f8fafc}
.gate.pop .req.ok{color:var(--ok)}
.gate.pop .req.no{color:#b91c1c}
.gate.pop .req .mark{font-weight:700;flex:none}
.gate.pop .gdone{padding:.4rem .35rem;color:var(--ok);font-weight:600}
details.fold>summary .fold-note.ok{color:var(--ok)}
details.fold>summary .fold-note.todo{color:#b45309}
body:not(.tips) .tips-only{display:none!important}
.notice{display:flex;align-items:center;gap:.6rem;flex-wrap:wrap;margin:.5rem .9rem 0;padding:.6rem .85rem;border-radius:10px;background:#fffbeb;border:1px solid #fde68a;color:#78350f;font-size:.84rem;line-height:1.45}
.notice .grow{flex:1;min-width:14rem}
.notice button{font:inherit;font-weight:600;font-size:.8rem;border-radius:8px;padding:.35rem .75rem;cursor:pointer;border:1px solid #fcd34d;background:#fff;color:#92400e}
.notice button.n-ok{background:#92400e;border-color:#92400e;color:#fff}
.idline{display:flex;align-items:center;gap:.4rem;font-size:.9rem;font-weight:600;margin:.1rem 0 .2rem}
.idline .id-edit{background:none;border:0;color:var(--muted);padding:.15rem .4rem;font-size:.78rem;font-weight:600;text-decoration:underline}
.idline .id-edit:hover{color:var(--ink)}
.drop-links{font-size:.76rem;color:var(--muted);margin:.8rem 0 0}
.drop-links a{color:var(--accent);font-weight:600}
.coverrow{display:flex;align-items:center;gap:.5rem;flex-wrap:wrap;margin:.2rem 0 0}
.coverrow .gradpick{margin:0}
.coverrow .drop.cover-tile{padding:.28rem .75rem;border-width:1px;border-radius:999px;font-size:.78rem;background:#fff;white-space:nowrap}
.coverrow .refrow{margin:0}
.coverrow .reftoggle{font-weight:500;align-items:center;border:1px solid var(--border);border-radius:999px;padding:.24rem .65rem;background:#fff}
.coverrow .reftoggle input{margin:0}
.starter .starter-toggle{background:transparent;border:1px solid var(--border);color:var(--muted);border-radius:999px;padding:.14rem .6rem;font-size:.74rem;font-weight:600;line-height:1.3;flex:none}
.starter .starter-toggle:hover{background:#fff;color:var(--ink)}
.starter.open .starter-toggle{color:var(--accent);border-color:currentColor}
.starter:not(.open) .starter-label,.starter:not(.open) .starter-text,.starter:not(.open) .starter-nav{display:none}
.starter>.counter{margin:0 0 0 auto}
body.chrome .counter.lo{color:var(--muted)!important;font-weight:500}
@media (max-width:820px){body.chrome{display:block;height:auto}.topbar{flex-wrap:wrap}.topbar .savednote{display:none}}`;
  document.head.appendChild(st);
}
// Call once, first thing in the page script, so starters and sections wired
// afterwards already know whether tips are on.
function wireChrome(){
  chromeStyles();
  document.body.classList.add("chrome");
  applyTips(tipsOn(),false);
  const btn=$("menuBtn"), pop=$("menuPop");
  if(btn&&pop){
    btn.onclick=e=>{e.stopPropagation();const g=$("gate");if(g)g.hidden=true;pop.hidden=!pop.hidden;};
    // Most items close the menu; Clear keeps it open for its confirming click.
    pop.addEventListener("click",e=>{const b=e.target.closest("button");if(b&&!b.hasAttribute("data-keep"))pop.hidden=true;});
  }
  const tb=$("tipsBtn");if(tb)tb.onclick=()=>applyTips(!document.body.classList.contains("tips"),true);
  document.addEventListener("click",e=>{
    if(pop&&!pop.hidden&&!pop.contains(e.target))pop.hidden=true;
    const g=$("gate");
    if(g&&!g.hidden&&!g.contains(e.target)&&!e.target.closest(".gate-btn"))g.hidden=true;
  });
  document.addEventListener("keydown",e=>{
    if(e.key!=="Escape")return;
    if(pop)pop.hidden=true;const g=$("gate");if(g)g.hidden=true;
  });
  showNotice();
  // After the page script has run, so its DRAFT_KEY exists.
  setTimeout(()=>{try{if(localStorage.getItem(unsavedKey()))markUnsaved(true);}catch(e){}},0);
}
// A one-time "what's new" note under the top bar, dismissed once per device
// (the profile remembers NOTICE.id). For the next announcement, change the id
// and the text; set NOTICE to null to show nothing.
const NOTICE={id:"2026-12-minimal-ui",
  html:"<strong>New look.</strong> <strong>Download</strong> now shows what's left. Tap it to see the list. "+
    "<strong>Save draft</strong>, <strong>Open</strong> and <strong>Clear</strong> are in the <strong>⋯</strong> menu, and an amber dot on ⋯ means you have changes you haven't saved yet. "+
    "The old instructions are still there under ⋯ → Show tips."};
function showNotice(){
  const bar=document.querySelector(".topbar");
  if(!NOTICE||!bar||storedProfile().notice===NOTICE.id)return;
  const n=document.createElement("div");n.className="notice";n.setAttribute("role","status");
  n.innerHTML=`<span class="grow">${NOTICE.html}</span>`+
    `<button type="button" class="n-tips">Show tips</button><button type="button" class="n-ok">Got it</button>`;
  const done=()=>{saveProfile({notice:NOTICE.id});n.remove();};
  n.querySelector(".n-ok").onclick=done;
  n.querySelector(".n-tips").onclick=()=>{applyTips(true,true);done();};
  bar.after(n);
}
function tipsOn(){const p=storedProfile();return p.tips===undefined?TIPS_DEFAULT:!!p.tips;}
function applyTips(on,save){
  document.body.classList.toggle("tips",on);
  const tb=$("tipsBtn");if(tb)tb.textContent=on?"Hide tips":"Show tips";
  if(save){
    saveProfile({tips:on});
    document.querySelectorAll(".starter").forEach(b=>setStarterOpen(b,on));
  }
}
// The amber dot on ⋯: there are edits since the last Save draft, download or
// open. Only shown when not signed in to Drive (Drive keeps the draft itself).
// Kept in localStorage per tool, so a reload doesn't hide that the restored
// draft was never saved to a file.
const unsavedKey=()=>"dpea.unsaved."+DRAFT_KEY;
function markUnsaved(on){
  if(document.body)document.body.classList.toggle("unsaved",!!on);
  try{if(on)localStorage.setItem(unsavedKey(),"1");else localStorage.removeItem(unsavedKey());}catch(e){}
}

// The download checklist. groups: [{head, rows:[{ok, label, fold}]}], where
// fold names the section (details.fold[data-fold]) a row belongs to. Rows with
// a fold are clickable (they open and scroll to that section) and count toward
// that section's "N left" / ✓. Labels are the page's own text, not student
// input. Returns the number of rows still missing, per group.
const _gateFolds=new Set();   // sections renderGate has put a status on
function renderGate(groups){
  const g=$("gate");if(!g)return groups.map(()=>0);
  const missing=groups.map(gr=>gr.rows.filter(r=>!r.ok).length);
  g.innerHTML=groups.map((gr,i)=>`<div class="ghead">${gr.head}</div>`+
    (missing[i]?gr.rows.map(r=>`<button type="button" class="req ${r.ok?"ok":"no"}"${r.fold?` data-fold="${r.fold}"`:""}><span class="mark">${r.ok?"✓":"○"}</span><span>${r.label}</span></button>`).join("")
      :`<div class="gdone">✓ All done — ready to download</div>`)).join("");
  g.querySelectorAll(".req[data-fold]").forEach(b=>b.onclick=()=>{g.hidden=true;jumpToFold(b.dataset.fold);});
  const per={};
  groups.forEach(gr=>gr.rows.forEach(r=>{if(r.fold)per[r.fold]=(per[r.fold]||0)+(r.ok?0:1);}));
  Object.keys(per).forEach(f=>{_gateFolds.add(f);foldStatus(document.querySelector(`details.fold[data-fold="${f}"]`),per[f]);});
  // A section no row points at any more loses its old ✓ / "N left".
  _gateFolds.forEach(f=>{if(!(f in per))foldStatus(document.querySelector(`details.fold[data-fold="${f}"]`),null);});
  return missing;
}
function toggleGate(){const g=$("gate");if(g){const m=$("menuPop");if(m)m.hidden=true;g.hidden=!g.hidden;}}
// A Download button reads "Download · 3 left" until its requirements are met;
// pressing it then opens the checklist (the page's click handler calls
// toggleGate() when validate() fails) instead of being greyed out.
function gateButton(btn,label,missing){
  if(!btn||btn.dataset.busy)return;   // mid-build (Download review): left alone until it's done
  btn.disabled=false;
  btn.classList.add("gate-btn");
  btn.classList.toggle("incomplete",missing>0);
  btn.textContent=missing?`${label} · ${missing} left`:label;
  btn.title=missing?"See what's left before you can download":"";
}
function jumpToFold(name){
  const d=document.querySelector(`details.fold[data-fold="${name}"]`);if(!d)return;
  if(document.body.classList.contains("pane-preview"))setPane("both");   // can't jump into a hidden form
  d.open=true;
  d.scrollIntoView({behavior:"smooth",block:"start"});
}
function foldStatus(d,missing){
  if(!d)return;
  const n=d.querySelector(":scope > summary > .fold-note");if(!n)return;
  // null: no requirement points here any more, so show nothing.
  n.textContent=missing===null?"":missing?`${missing} left`:"✓";
  n.classList.toggle("ok",missing===0);n.classList.toggle("todo",!!missing);
}
// Name and grade come from the hub profile, so the Title Card shows them as one
// line with an Edit link instead of three fields. The fields open by
// themselves while anything is missing, and once the student has been in them
// they stay open for the visit, so they never fold away mid-typing.
// opts.personal(): grade not needed. Returns sync(); the page calls it from
// validate().
function wireIdLine(opts){
  const line=$("idLine"), fields=$("idFields");
  if(!line||!fields)return ()=>{};
  let editing=false;
  line.querySelector(".id-edit").onclick=()=>{editing=true;sync();$("firstName").focus();};
  fields.addEventListener("focusin",()=>{editing=true;});
  function sync(){
    const f=val("firstName"), l=val("lastName"), g=$("grade").value;
    const personal=!!(opts&&opts.personal&&opts.personal());
    const open=editing||!(f&&l&&(personal||g));
    fields.hidden=!open;line.hidden=open;
    line.querySelector(".id-text").textContent=[`${f} ${l}`.trim(),personal?"":`Grade ${g}`].filter(Boolean).join(" · ");
  }
  sync();
  return sync;
}

// ---- collapsible sections --------------------------------------------------
// Every top-level section of a generator is a <details class="fold">, so a
// student can hide the parts they aren't working on. Open/closed is remembered
// for the SESSION only: it survives moving between tools and reloading, but a
// new visit starts fully expanded, so nobody loses track of a section they
// haven't filled in. Colour comes from --accent, so a page (or a nested block
// like the purple performance review) themes its own folds for free.
function foldStateKey(ns){return "dpea.folds."+ns;}
function readFolds(ns){
  try{return JSON.parse(sessionStorage.getItem(foldStateKey(ns)))||{};}catch(e){return {};}
}
function saveFold(ns,name,open){
  try{
    const f=readFolds(ns);f[name]=open;
    sessionStorage.setItem(foldStateKey(ns),JSON.stringify(f));
  }catch(e){}          // private mode / blocked storage: folding just stops persisting
}
// Call again freely — sections built later (a week card, the review) get wired
// on the next pass and already-wired ones are left alone.
function wireFolds(ns,root){
  const saved=readFolds(ns);
  (root||document).querySelectorAll("details.fold").forEach(d=>{
    const name=d.dataset.fold;
    if(!name)return;
    if(name in saved)d.open=saved[name];
    if(d.dataset.foldWired)return;
    d.dataset.foldWired="1";
    d.addEventListener("toggle",()=>saveFold(ns,name,d.open));
  });
}
// Open or close every visible fold at once, persisting each. Hidden folds (the
// performance review on a non-senior's page) are left alone so toggling doesn't
// write state for sections that aren't there.
function foldAll(ns,open){
  document.querySelectorAll("details.fold").forEach(d=>{
    if(d.closest("[hidden]"))return;
    d.open=open;
    if(d.dataset.fold)saveFold(ns,d.dataset.fold,open);
  });
}
function visibleFolds(){
  return [...document.querySelectorAll("details.fold")].filter(d=>!d.closest("[hidden]"));
}
// Wires a button that collapses everything, then expands everything. Its label
// reflects what the next press will do.
function wireFoldAll(ns,btnId){
  const btn=$(btnId);
  if(!btn)return;
  const sync=()=>{
    const folds=visibleFolds();
    const anyOpen=folds.some(d=>d.open);
    btn.textContent=anyOpen?"⊟ Collapse all":"⊞ Expand all";
    btn.disabled=!folds.length;
  };
  if(!btn.dataset.wired){
    btn.dataset.wired="1";
    btn.addEventListener("click",()=>{foldAll(ns,!visibleFolds().some(d=>d.open));sync();});
    document.addEventListener("toggle",e=>{
      if(e.target&&e.target.classList&&e.target.classList.contains("fold"))sync();
    },true);   // capture: toggle doesn't bubble
  }
  sync();
}

// Short status shown on a summary, so a collapsed section still says where it
// stands. Pass "" to clear.
function foldNote(d,text){
  if(!d)return;
  const n=d.querySelector(":scope > summary > .fold-note");
  if(n)n.textContent=text||"";
}

// ---- student profile (grade + name, remembered across tools) ---------------
// The hub asks for these once and every tool pre-fills from them, so students
// stop retyping their name and grade every week. Grade lives here rather than
// only in each tool's draft because it is what routes a student to — or away
// from — the performance review.
//
// ?grade=12 overrides the stored value for one page load and is never
// persisted: it's there for demos, mid-year transfers, and a senior sitting in
// a junior's section. This is UX scoping, not access control; everything here
// runs client-side and a student can set whatever they like.
const PROFILE_KEY="dpea.profile.v1";
const GRADES=["9","10","11","12"];

// Where a student sits in the schedule. Grades 9-11 rotate through one of four
// rotations; grade 12 is enrolled in one or more periods. This is what lets a
// week's submissions be bulk-downloaded from Canvas and paired up for peer
// review: 9-11 match on the same rotation, 12 on their FIRST selected period
// (so the order they pick them in matters and is preserved).
const ROTATIONS=["A","B","C","D"];
// A student's 6-digit Canvas ID. Posts carry it so peer-review pairing can be
// matched to Canvas accounts exactly, instead of guessing at typed-in names --
// which also keeps names out of the pairing files entirely.
function validSid(s){return /^\d{6}$/.test((s||"").trim());}
const PERIODS=["1","2","3","4"];
function isSenior(grade){return grade==="12";}
// Fill a <select> with MENTORS, keeping its placeholder option. A saved value
// that's no longer on the list is dropped, so the student has to pick again.
function fillMentorSelect(sel,value){
  MENTORS.forEach(n=>sel.add(new Option(n,n)));
  sel.value=MENTORS.includes(value)?value:"";
}
// A senior's mentor. Picked on each 12th-grade post (weekly and monthly), not
// in the hub profile, because a student's mentor can change during the year.
// Posts carry it as meta.mentor so peer reviews can be handed to each mentor
// sorted by student (tools/peer_review_sheet.py). A fixed list rather than free
// text, so "Mr. Woods" and "woods" don't become two mentors.
// Edit this list when the mentor roster changes.
const MENTORS=["Abo-Shaeer","Buchanan","Gibson","Hapaz","Harlow","Ringer","Rogers","Shelton","Woods"];
// More than one mentor on a 12th-grade post: a student request, thanks JM.
// The page's own #mentor select stays the first (primary) mentor; this adds
// "+ Add another mentor" under it, each extra one a select with a ✕.
// On the post: meta.mentor is the primary, as before, so everything that reads
// one mentor (the peer review sheet's tabs, older tools) keeps working, and
// meta.mentors lists them all when there's more than one.
// Returns {list(), set(names)}; onChange runs after any change.
function wireMentors(sel,onChange){
  mentorStyles();
  const host=sel.closest("label").parentNode;
  const box=document.createElement("div");box.className="mentor-more";
  const add=document.createElement("button");add.type="button";add.className="mentor-add";add.textContent="+ Add another mentor";
  host.appendChild(box);host.appendChild(add);
  const extras=()=>[...box.querySelectorAll("select")];
  const list=()=>[...new Set([sel,...extras()].map(s=>s.value).filter(Boolean))];
  const sync=()=>{add.hidden=!sel.value||extras().length>=MENTORS.length-1;};
  function row(value){
    const r=document.createElement("div");r.className="mentor-row";
    const s2=document.createElement("select");s2.setAttribute("aria-label","Another mentor");
    s2.add(new Option("Select another mentor...",""));fillMentorSelect(s2,value);
    const x=document.createElement("button");x.type="button";x.className="mentor-x";x.textContent="✕";
    x.title="Remove this mentor";x.setAttribute("aria-label","Remove this mentor");
    s2.addEventListener("change",onChange);
    x.onclick=()=>{r.remove();sync();onChange();};
    r.append(s2,x);box.appendChild(r);
    return s2;
  }
  add.onclick=()=>{row("").focus();sync();};
  sel.addEventListener("change",sync);
  function set(names){
    const ok=(names||[]).filter(n=>MENTORS.includes(n));
    sel.value=ok[0]||"";box.innerHTML="";
    ok.slice(1).forEach(n=>row(n));
    sync();
  }
  sync();
  return {list,set};
}
// What a post's meta says about its mentors, for collect().
function mentorMeta(list){
  return list.length?{mentor:list[0],...(list.length>1?{mentors:list}:{})}:{};
}
// A loaded post's mentors, newest field first: meta.mentors, then meta.mentor.
// fallback is an older draft's free-text review mentor ("Woods, Gibson" since
// the review shows them all).
function mentorsOf(meta,fallback){
  if(meta&&Array.isArray(meta.mentors)&&meta.mentors.length)return meta.mentors;
  const one=(meta&&meta.mentor)||fallback||"";
  return one?one.split(/\s*,\s*/).filter(Boolean):[];
}
let _mentorStyled=false;
function mentorStyles(){
  if(_mentorStyled)return;_mentorStyled=true;
  const st=document.createElement("style");
  st.textContent=
`.mentor-row{display:flex;gap:.4rem;align-items:center;margin:.35rem 0 0}
.mentor-row select{flex:1;min-width:0;padding:.5rem .6rem;border:1px solid var(--border,#e2e8f0);border-radius:8px;font:inherit;font-size:.9rem;background:#fff;color:var(--ink,#1e293b)}
.mentor-x{background:transparent;border:1px solid var(--border,#e2e8f0);border-radius:8px;color:#b91c1c;padding:.3rem .55rem;cursor:pointer;font-size:.8rem}
.mentor-add{background:transparent;border:0;color:var(--accent,#2563eb);font-weight:600;font-size:.78rem;padding:.35rem 0 0;cursor:pointer}
.mentor-add[hidden]{display:none}`;
  document.head.appendChild(st);
}

// ---- figure order ------------------------------------------------------------
// Moving a photo without deleting and re-uploading it: a student request, thanks
// JK. ◀ ▶ swap a photo with its neighbour. Arrows rather than drag-and-drop,
// which doesn't work with touch in iPad Safari.
// lists: the arrays the photos live in, in page order (Part 1, then Part 2), so
// a photo can cross into the next part; swapping keeps each part's count.
// done(): re-render, save, preview.
function addFigMoves(thumb,lists,i,done){
  const n=lists.reduce((a,l)=>a+l.length,0);
  if(n<2)return;
  figMoveStyles();
  const at=k=>{for(const l of lists){if(k<l.length)return [l,k];k-=l.length;}return [null,-1];};
  const swap=(a,b)=>{
    const [la,ia]=at(a),[lb,ib]=at(b);if(!la||!lb)return;
    [la[ia],lb[ib]]=[lb[ib],la[ia]];done();
  };
  const row=document.createElement("div");row.className="fig-mv";
  row.innerHTML=`<button type="button" title="Move earlier" aria-label="Move earlier"${i===0?" disabled":""}>◀</button>`+
    `<button type="button" title="Move later" aria-label="Move later"${i===n-1?" disabled":""}>▶</button>`;
  const [prev,next]=row.querySelectorAll("button");
  prev.onclick=()=>swap(i,i-1);next.onclick=()=>swap(i,i+1);
  thumb.querySelector("img").after(row);
}
let _figMoveStyled=false;
function figMoveStyles(){
  if(_figMoveStyled)return;_figMoveStyled=true;
  const st=document.createElement("style");
  st.textContent=
`.fig-mv{display:flex;border-top:1px solid var(--border,#e2e8f0)}
.fig-mv button{flex:1;background:#f8fafc;border:0;color:#475569;font-size:.7rem;padding:.25rem;cursor:pointer}
.fig-mv button+button{border-left:1px solid var(--border,#e2e8f0)}
.fig-mv button:hover:not(:disabled){background:#e2e8f0;color:#0f172a}
.fig-mv button:disabled{opacity:.35;cursor:default}`;
  document.head.appendChild(st);
}

// ---- writing / preview panes ---------------------------------------------------------------
// Focus on writing, or on the preview, one pane at a time: a student request,
// thanks RC. A three-way switch in the top bar (Write · Both · Preview),
// remembered on the device. The preview keeps updating while it's hidden, so
// it's current the moment it comes back.
const PANE_KEY="dpea.pane.v1", PANES=["write","both","preview"];
function setPane(mode,save){
  if(!PANES.includes(mode))mode="both";
  PANES.forEach(m=>document.body.classList.toggle("pane-"+m,m===mode&&m!=="both"));
  document.querySelectorAll(".pane-sw button").forEach(b=>{
    const on=b.dataset.pane===mode;b.classList.toggle("on",on);b.setAttribute("aria-pressed",on?"true":"false");
  });
  if(save)try{localStorage.setItem(PANE_KEY,mode);}catch(e){}
  window.dispatchEvent(new Event("resize"));      // anything sized to its pane re-measures
}
function wirePaneSwitch(){
  const bar=document.querySelector(".toolbar");if(!bar||!document.querySelector(".wrap"))return;
  const st=document.createElement("style");
  st.textContent=
`.pane-sw{display:inline-flex;border:1px solid var(--border,#e2e8f0);border-radius:999px;overflow:hidden;background:#fff;flex:none}
.pane-sw button{background:transparent;border:0;color:var(--muted,#64748b);font:600 .74rem/1.2 system-ui,-apple-system,sans-serif;padding:.32rem .65rem;cursor:pointer}
.pane-sw button+button{border-left:1px solid var(--border,#e2e8f0)}
.pane-sw button.on{background:var(--accent,#2563eb);color:#fff}
body.pane-write .wrap,body.pane-preview .wrap{grid-template-columns:1fr}
body.pane-write .preview,body.pane-preview .form{display:none}
body.pane-write .form{border-right:0;padding-left:max(1.25rem,calc((100% - 780px)/2));padding-right:max(1.25rem,calc((100% - 780px)/2))}
@media (max-width:560px){.pane-sw button{padding:.3rem .45rem}}`;
  document.head.appendChild(st);
  const sw=document.createElement("span");sw.className="pane-sw";sw.setAttribute("role","group");sw.setAttribute("aria-label","Show");
  sw.innerHTML=[["write","✍️ Write","Just the form"],["both","Both","Form and preview side by side"],["preview","👁 Preview","Just the preview"]]
    .map(([m,t,tip])=>`<button type="button" data-pane="${m}" title="${tip}">${t}</button>`).join("");
  sw.querySelectorAll("button").forEach(b=>b.onclick=()=>setPane(b.dataset.pane,true));
  const spacer=bar.querySelector(".spacer");
  if(spacer)spacer.before(sw);else bar.appendChild(sw);
  let mode="both";try{mode=localStorage.getItem(PANE_KEY)||"both";}catch(e){}
  setPane(mode,false);
}
// A senior's home period is simply the earliest one they're present for, so
// periods are kept in ascending order and the lowest is the match key.
function sortPeriods(list){
  return (list||[]).slice().sort((a,b)=>(+a)-(+b));
}
// The single value two students must share to be eligible peer-review partners.
// Returns "" when we don't know enough to match them.
function peerGroupKey(p){
  if(!p||!p.grade)return "";
  if(isSenior(p.grade)){
    const ps=sortPeriods(p.periods);
    return ps.length?("P"+ps[0]):"";
  }
  return p.rotation?("R"+p.rotation):"";
}
// The schedule fields a post carries in its metadata, so a bulk peer-review
// matcher can read them straight out of the downloaded file's embedded JSON
// without needing a roster. Grades 9-11 carry `rotation`; grade 12 carries
// `periods` in ascending order. `peerKey` is the derived value two students
// must share to be paired -- for a senior, their lowest (home) period.
function scheduleMeta(){
  const p=getProfile();
  const m={peerKey:peerGroupKey(p)};
  if(validSid(p.sid))m.sid=p.sid.trim();
  if(isSenior(p.grade)){const ps=sortPeriods(p.periods);if(ps.length)m.periods=ps;}
  else if(p.rotation)m.rotation=p.rotation;
  return m;
}
// A human label for the same thing, for UI and for the post's metadata.
function scheduleLabel(p){
  if(!p||!p.grade)return "";
  if(isSenior(p.grade))return (p.periods&&p.periods.length)?("Period "+sortPeriods(p.periods).join(", ")):"";
  return p.rotation?("Rotation "+p.rotation):"";
}
function storedProfile(){
  try{return JSON.parse(localStorage.getItem(PROFILE_KEY))||{};}catch(e){return {};}
}
function gradeOverride(){
  const q=new URLSearchParams(location.search).get("grade");
  return GRADES.includes(q)?q:null;
}
function getProfile(){
  const p=storedProfile(), o=gradeOverride();
  return o?{...p,grade:o}:p;
}
function saveProfile(patch){
  const next={...storedProfile(),...patch};
  try{localStorage.setItem(PROFILE_KEY,JSON.stringify(next));}catch(e){}
  return next;
}
// Fill fields from the profile without clobbering anything already there, so a
// loaded draft always wins over the remembered profile. map: {elementId: key}.
function applyProfile(map){
  const p=getProfile();
  Object.keys(map).forEach(id=>{
    const el=$(id), v=p[map[id]];
    if(el&&!el.value&&v)el.value=v;
  });
  return p;
}
// Mirror a tool's own fields back into the profile as the student edits them.
function trackProfile(map){
  Object.keys(map).forEach(id=>{
    const el=$(id);
    if(!el)return;
    const ev=el.tagName==="SELECT"?"change":"input";
    el.addEventListener(ev,()=>{
      if(el.value)saveProfile({[map[id]]:el.value});
    });
  });
}

// Swap the live preview's HTML without losing the student's place in it.
// Setting srcdoc reloads the frame at the top, so remember where it was
// scrolled and go back there once the new page (and its images) has loaded.
// If an update lands while the previous one is still loading, keep the
// position from before that one rather than the half-loaded page's 0.
function setPreviewHTML(frame,html){
  if(!frame._pvPending){try{frame._pvY=frame.contentWindow.scrollY||0;}catch(e){frame._pvY=0;}}
  frame._pvPending=true;
  frame.onload=()=>{
    frame._pvPending=false;
    try{if(frame._pvY)frame.contentWindow.scrollTo(0,frame._pvY);}catch(e){}
  };
  frame.srcdoc=html;
}

// Two-click confirm for small destructive buttons (photo "remove"), the same
// way Clear works: native confirm() is suppressed inside a sandboxed iframe
// (the Google Sites embed). The first click arms the button — relabels it and
// adds .armed — for a few seconds; only a second click inside that window acts.
function armedClick(btn,armedLabel,action,ms=4000){
  const label=btn.textContent;let timer=null;
  const disarm=()=>{clearTimeout(timer);timer=null;btn.textContent=label;btn.classList.remove("armed");};
  btn.addEventListener("click",e=>{
    if(!timer){btn.textContent=armedLabel;btn.classList.add("armed");timer=setTimeout(disarm,ms);return;}
    disarm();action(e);
  });
}
