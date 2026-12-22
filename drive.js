// ============================================================================
// drive.js — optional "Sign in with Google": files a student's work into one
// Google Drive folder for them.
//
// This is a BONUS, never a requirement. Every tool works exactly as before
// without it: downloads still download, drafts still autosave to the browser.
// Signing in adds a copy of each in Drive, in the right folder, with the right
// name. If the district hasn't approved the app, or sign-in fails for any
// reason, students are back to the normal flow and nothing breaks.
//
// The only permission asked for is drive.file: access to files THIS SITE
// created, and nothing else in the student's Drive. That is also why folders
// are found by an appProperties tag rather than by name — the app can't see a
// folder it didn't make, and a student is free to rename or move ours.
//
//   DPEA Portfolio Data/
//     Drafts/                one autosaved draft per tool, photos included
//     Rotation Posts/        every downloaded post, filed by tool
//     Unit Posts/
//     Performance Reviews/
//     One-Pagers/
//     Photos/
//       ALove_COMP_Grade10_Unit4/   one folder per post, named like the post
//         01 - Soldering the motor mount.jpg    numbered in post order,
//         02 - Testing the gear ratio.jpg       named for their captions
//
// There's no server, so no refresh token: Google hands the page an access token
// that lasts about an hour. It's kept in sessionStorage so moving between the
// hub and a tool doesn't ask again, and when it runs out the toolbar chip turns
// into a Reconnect button. Pending saves wait for that rather than failing.
//
// Pages: load after shared.js. The hub calls driveHub(); a generator calls
// driveTool({...}) at the END of its script, after its own draft has loaded.
// ============================================================================

const DRIVE_CLIENT_ID="735779264961-v8d8vurft4js0raujfbj21fpl32pr5vn.apps.googleusercontent.com";
const DRIVE_SCOPE="https://www.googleapis.com/auth/drive.file";
const DRIVE_API="https://www.googleapis.com/drive/v3";
const DRIVE_UPLOAD="https://www.googleapis.com/upload/drive/v3";
const DRIVE_FOLDER_MIME="application/vnd.google-apps.folder";
const DRIVE_ROOT_NAME="DPEA Portfolio Data";
// key -> folder name. The key is what's stored in each folder's appProperties,
// so these names can change without losing anyone's folders.
const DRIVE_FOLDERS={drafts:"Drafts",photos:"Photos",
  rotation:"Rotation Posts",unit:"Unit Posts",                                 // grades 9-11
  weekly:"Weekly Posts",monthly:"Monthly Posts",perf:"Performance Reviews",   // grade 12
  onepager:"One-Pagers",
  review:"Review Docs"};                                                       // Google Docs copies for peer comments
// Made at sign-in: the folders this student's grade uses. Any other folder is
// made the first time something is saved to it -- a senior's first one-pager,
// or a post from an earlier grade added with Add earlier work -- so nobody sees
// empty folders for work they don't do.
function driveStartFolders(){
  return ["drafts","photos",...(isSenior(getProfile().grade)?["weekly","monthly","perf"]:["rotation","unit"])];
}
// The folder a post belongs in, by the grade it was written in (from the post
// itself, not the profile, so a junior-year post a senior adds still lands in
// Rotation Posts). kind is the tool: "rotation", "unit", "perf" or "onepager".
function drivePostFolder(kind,meta){
  const senior=isSenior((meta||{}).grade);
  if(kind==="rotation")return senior?"weekly":"rotation";
  if(kind==="unit")return senior?"monthly":"unit";
  return kind;
}
const DRIVE_STATE_KEY="dpea.drive.v1";      // localStorage: {email, folders:{root, drafts, ...}}
const DRIVE_TOKEN_KEY="dpea.drive.token";   // sessionStorage: {token, exp}
const DRIVE_MULTIPART_MAX=4*1024*1024;      // above this, upload in two steps (resumable)
// While the OAuth consent screen was in Testing, only listed test users could
// sign in, and the hub card said so up front. Published and approved by
// district IT in Nov 2026; flip back to true only if it's ever pulled again.
const DRIVE_TESTING=false;

// ---- availability -----------------------------------------------------------
// Google sign-in needs a real https origin registered on the OAuth client
// (portfolio.dpeacl.org, localhost:8000). A file:// page or the Google Sites
// embed (an iframe, where the sign-in popup is unreliable) just doesn't offer it.
function driveAvailable(){
  if(location.protocol==="file:")return false;
  try{if(window.top!==window.self)return false;}catch(e){return false;}
  return true;
}

// ---- remembered state --------------------------------------------------------
function driveState(){
  try{return JSON.parse(localStorage.getItem(DRIVE_STATE_KEY))||null;}catch(e){return null;}
}
function driveSaveState(s){
  try{
    if(s)localStorage.setItem(DRIVE_STATE_KEY,JSON.stringify(s));
    else localStorage.removeItem(DRIVE_STATE_KEY);
  }catch(e){}
}
// "Connected" means the student chose to sign in on this device. It stays true
// while the token is expired; that's a reconnect, not a sign-out.
function driveConnected(){return driveAvailable()&&!!driveState();}

function driveToken(){
  try{
    const t=JSON.parse(sessionStorage.getItem(DRIVE_TOKEN_KEY));
    if(t&&t.token&&t.exp>Date.now())return t.token;
  }catch(e){}
  return null;
}
function driveSetToken(token,expiresIn){
  try{
    if(!token){sessionStorage.removeItem(DRIVE_TOKEN_KEY);return;}
    // a minute's margin, so a save never starts on a token about to lapse
    sessionStorage.setItem(DRIVE_TOKEN_KEY,JSON.stringify({token,exp:Date.now()+((+expiresIn||3600)-60)*1000}));
  }catch(e){}
}

// ---- Google Identity Services ------------------------------------------------
// The sign-in popup must open inside the click that asked for it, or the
// browser blocks it. So the library is loaded up front on any page that might
// need it, and the click handler only ever calls requestAccessToken.
let driveGsiReady=null, driveClient=null, drivePending=null;
function driveLoadGsi(){
  if(driveGsiReady)return driveGsiReady;
  driveGsiReady=new Promise((res,rej)=>{
    const s=document.createElement("script");
    s.src="https://accounts.google.com/gsi/client";
    s.async=true;
    s.onload=()=>{
      driveClient=google.accounts.oauth2.initTokenClient({
        client_id:DRIVE_CLIENT_ID,
        scope:DRIVE_SCOPE,
        callback:resp=>{
          const p=drivePending;drivePending=null;
          if(!p)return;
          if(resp.error||!google.accounts.oauth2.hasGrantedAllScopes(resp,DRIVE_SCOPE)){
            p.rej(new Error(resp.error||"no_drive_scope"));
            return;
          }
          driveSetToken(resp.access_token,resp.expires_in);
          p.res(resp.access_token);
        },
        error_callback:err=>{
          const p=drivePending;drivePending=null;
          if(p)p.rej(new Error((err&&err.type)||"popup_failed"));
        }
      });
      res();
    };
    s.onerror=()=>rej(new Error("gsi_load_failed"));
    document.head.appendChild(s);
  });
  return driveGsiReady;
}
// Call straight from a click handler. Resolves with an access token.
function driveRequestToken(){
  if(!driveClient)return Promise.reject(new Error("gsi_not_ready"));
  return new Promise((res,rej)=>{
    if(drivePending)drivePending.rej(new Error("superseded"));
    drivePending={res,rej};
    const st=driveState();
    // A returning student: hint their account so the popup is one tap.
    driveClient.requestAccessToken(st&&st.email?{prompt:"",hint:st.email,login_hint:st.email}:{});
  });
}
// What a student sees when sign-in doesn't work. The likeliest cause at a
// district school is that IT hasn't approved the app, so say that plainly and
// remind them nothing is lost.
function driveSignInMessage(e){
  const m=(e&&e.message)||"";
  if(m==="popup_closed")return "";
  if(m==="popup_failed_to_open")return "Your browser blocked the Google sign-in window. Allow pop-ups for this site and try again.";
  if(m==="no_drive_scope")return "Google Drive access wasn't allowed, so there's nowhere to save. Sign in again and leave the Drive box checked.";
  if(m==="gsi_not_ready"||m==="gsi_load_failed")return "Google sign-in couldn't load. Check your connection and try again.";
  return DRIVE_TESTING
    ?"Google didn't allow sign-in. Right now only test accounts can sign in. Everything still works without it."
    :"Google didn't allow sign-in. Your school may not have approved this yet. Everything still works without it.";
}

// ---- Drive REST --------------------------------------------------------------
class DriveAuthError extends Error{}
async function driveFetch(url,opts){
  const token=driveToken();
  if(!token)throw new DriveAuthError("signed_out");
  const o=opts||{};
  const r=await fetch(url,{...o,headers:{...(o.headers||{}),Authorization:"Bearer "+token}});
  if(r.status===401){driveSetToken(null);throw new DriveAuthError("expired");}
  if(!r.ok){
    let reason="";
    try{const j=await r.json();reason=(j.error&&j.error.errors&&j.error.errors[0]&&j.error.errors[0].reason)||(j.error&&j.error.message)||"";}catch(e){}
    const err=new Error(reason||("HTTP "+r.status));
    err.status=r.status;err.reason=reason;
    throw err;
  }
  return r;
}
async function driveJSON(url,opts){return (await driveFetch(url,opts)).json();}
// Drive query strings are single-quoted; escape backslashes and quotes.
const driveQ=s=>String(s).replace(/\\/g,"\\\\").replace(/'/g,"\\'");

async function driveAbout(){
  return driveJSON(DRIVE_API+"/about?fields=user(emailAddress,displayName),storageQuota(limit,usage)");
}

// Creates or updates one file. meta: {name, parents?, mimeType?, appProperties?}.
// Small files go up in one multipart request; big ones (a draft full of
// photos) take the two-step resumable route, which has no size ceiling.
async function driveUpload(fileId,meta,content,mime){
  const blob=content instanceof Blob?content:new Blob([content],{type:mime});
  const base=DRIVE_UPLOAD+"/files"+(fileId?"/"+fileId:"");
  const method=fileId?"PATCH":"POST";
  const fields="fields=id,name,modifiedTime,webViewLink";
  // An update can't re-send parents (that's a move), only the rest.
  const m={...meta};if(fileId)delete m.parents;
  if(blob.size<=DRIVE_MULTIPART_MAX){
    const b="dpea"+Math.random().toString(36).slice(2);
    const body=new Blob([
      `--${b}\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n${JSON.stringify(m)}\r\n`,
      `--${b}\r\nContent-Type: ${mime}\r\n\r\n`,blob,`\r\n--${b}--`
    ]);
    return driveJSON(`${base}?uploadType=multipart&${fields}`,{method,body,headers:{"Content-Type":"multipart/related; boundary="+b}});
  }
  const start=await driveFetch(`${base}?uploadType=resumable&${fields}`,{method,body:JSON.stringify(m),
    headers:{"Content-Type":"application/json; charset=UTF-8","X-Upload-Content-Type":mime}});
  const loc=start.headers.get("Location");
  if(!loc)throw new Error("no upload session");
  return driveJSON(loc,{method:"PUT",body:blob,headers:{"Content-Type":mime}});
}

// ---- the folder ----------------------------------------------------------------
// Finds the app's folders (or makes them) and caches their ids. Verified once
// per browser session, so a folder the student trashed gets recreated rather
// than silently swallowing saves.
let driveFoldersReady=null;
function driveFolders(){
  if(!driveFoldersReady)driveFoldersReady=driveFindOrMakeFolders().catch(e=>{driveFoldersReady=null;throw e;});
  return driveFoldersReady;
}
function driveMakeFolder(name,key,parent){
  return driveJSON(DRIVE_API+"/files?fields=id,name,parents",{method:"POST",
    headers:{"Content-Type":"application/json"},
    body:JSON.stringify({name,mimeType:DRIVE_FOLDER_MIME,appProperties:{dpea:key},...(parent?{parents:[parent]}:{})})});
}
async function driveFindOrMakeFolders(){
  const st=driveState()||{}, start=driveStartFolders();
  try{
    const ok=JSON.parse(sessionStorage.getItem(DRIVE_STATE_KEY+".checked")||"null");
    if(ok&&st.folders&&ok===st.folders.root&&start.every(k=>st.folders[k]))return st.folders;
  }catch(e){}
  // drive.file only ever lists folders this app made; of those, ask only for
  // the tagged top-level ones, not the (many) per-post photo folders.
  const tags=["root",...Object.keys(DRIVE_FOLDERS)].map(k=>`appProperties has { key='dpea' and value='${k}' }`).join(" or ");
  const q=`mimeType='${DRIVE_FOLDER_MIME}' and trashed=false and (${tags})`;
  const r=await driveJSON(DRIVE_API+"/files?pageSize=100&fields=files(id,name,parents,appProperties)&q="+encodeURIComponent(q));
  const folders={};
  (r.files||[]).forEach(f=>{const k=f.appProperties&&f.appProperties.dpea;if(k&&!folders[k])folders[k]=f.id;});
  if(!folders.root)folders.root=(await driveMakeFolder(DRIVE_ROOT_NAME,"root",null)).id;
  for(const k of start){
    if(!folders[k])folders[k]=(await driveMakeFolder(DRIVE_FOLDERS[k],k,folders.root)).id;
  }
  driveSaveState({...st,folders});
  try{sessionStorage.setItem(DRIVE_STATE_KEY+".checked",JSON.stringify(folders.root));}catch(e){}
  return folders;
}
// One folder's id, making it on first use. Saves only ever go through here, so
// a folder appears the first time it has something in it.
const driveMaking={};
async function driveFolder(key){
  const folders=await driveFolders();
  if(folders[key])return folders[key];
  if(!driveMaking[key])driveMaking[key]=driveMakeFolder(DRIVE_FOLDERS[key],key,folders.root).then(f=>{
    folders[key]=f.id;
    driveSaveState({...(driveState()||{}),folders});
    return f.id;
  }).finally(()=>{delete driveMaking[key];});
  return driveMaking[key];
}
async function driveFindFile(folderId,name){
  const q=`name='${driveQ(name)}' and '${folderId}' in parents and trashed=false`;
  const r=await driveJSON(DRIVE_API+"/files?pageSize=1&orderBy=modifiedTime desc&fields=files(id,name,modifiedTime)&q="+encodeURIComponent(q));
  return (r.files||[])[0]||null;
}
// Save into one of our folders, replacing a file of the same name. Re-downloading
// a fixed post updates it in place instead of piling up copies; Drive's own
// version history keeps the earlier one if it's ever needed.
async function driveSaveFile(folderKey,name,content,mime,props){
  const folderId=await driveFolder(folderKey);
  const existing=await driveFindFile(folderId,name);
  return driveUpload(existing&&existing.id,{name,mimeType:mime,parents:[folderId],
    appProperties:{dpea:folderKey,...(props||{})}},content,mime);
}
async function driveReadText(fileId){
  return (await driveFetch(DRIVE_API+"/files/"+fileId+"?alt=media")).text();
}
function driveFolderUrl(id){return "https://drive.google.com/drive/folders/"+id;}

// ---- photos ------------------------------------------------------------------
// A post's photos, in page order, with their captions. Read from the finished
// post's HTML rather than any one tool's data, so it works the same for every
// tool and for posts made before Drive existed: each renders a photo as
// <figure><img alt="caption">. The cover is included only when the caller knows
// it's the student's own photo, not one of the stock reference covers.
function drivePostPhotos(html,withCover){
  const doc=new DOMParser().parseFromString(html,"text/html");
  const isData=s=>/^data:image\//.test(s||"");
  const out=[];
  if(withCover){
    const c=doc.querySelector(".cover img:not(.cover-logo)");
    if(c&&isData(c.getAttribute("src")))out.push({src:c.getAttribute("src"),caption:"Cover",cover:true});
  }
  doc.querySelectorAll("figure img").forEach(img=>{
    const src=img.getAttribute("src");
    if(!isData(src))return;
    let cap=(img.getAttribute("alt")||"").trim();
    if(/^Figure \d+$/.test(cap)||cap==="File management screenshot")cap="";   // the alt text's stand-ins for "no caption"
    out.push({src,caption:cap});
  });
  return out;
}
// "03 - Testing the gear ratio.jpg". Characters Drive and the desktop sync
// apps choke on are dropped, and long captions are cut at a word.
function drivePhotoName(i,photo){
  const ext=({"image/jpeg":"jpg","image/png":"png","image/gif":"gif","image/webp":"webp"})[(photo.src.match(/^data:([^;,]+)/)||[])[1]]||"jpg";
  let cap=(photo.caption||"").replace(/[\\/:*?"<>|\u0000-\u001f]+/g," ").replace(/\s+/g," ").trim().replace(/[. ]+$/,"");
  if(cap.length>80)cap=cap.slice(0,80).replace(/\s+\S*$/,"");
  const num=photo.cover?"00":String(i).padStart(2,"0");
  return `${num} - ${cap||"Photo"}.${ext}`;
}
// A cheap fingerprint of a photo's data, so re-saving a post skips the photos
// that haven't changed instead of uploading them all again.
function drivePhotoSig(src){
  let h=0x811c9dc5;
  for(let i=0;i<src.length;i+=7)h=Math.imul(h^src.charCodeAt(i),0x01000193)>>>0;
  return h.toString(36)+"."+src.length.toString(36);
}
// Mirror a post's photos into Photos/<post name>/: upload new and changed ones,
// leave unchanged ones alone, and trash any the post no longer has (a photo
// removed, or renamed because its caption changed). Returns how many there are.
async function driveSavePhotos(postName,html,withCover,onProgress){
  const photos=drivePostPhotos(html,withCover);
  const photosId=await driveFolder("photos");
  const setName=postName.replace(/\.html?$/i,"");
  let set=await driveFindFile(photosId,setName);
  if(!set&&!photos.length)return 0;
  if(!set)set=await driveJSON(DRIVE_API+"/files?fields=id,name",{method:"POST",headers:{"Content-Type":"application/json"},
    body:JSON.stringify({name:setName,mimeType:DRIVE_FOLDER_MIME,parents:[photosId],appProperties:{dpeaPhotos:setName}})});
  const r=await driveJSON(DRIVE_API+"/files?pageSize=200&fields=files(id,name,appProperties)&q="+
    encodeURIComponent(`'${set.id}' in parents and trashed=false`));
  const have={};(r.files||[]).forEach(f=>{have[f.name]=f;});
  const keep=new Set();
  let n=0;
  for(const ph of photos){
    if(!ph.cover)n++;
    const name=drivePhotoName(n,ph), sig=drivePhotoSig(ph.src);
    keep.add(name);
    const old=have[name];
    if(old&&old.appProperties&&old.appProperties.sig===sig)continue;
    if(onProgress)onProgress(keep.size,photos.length);
    const blob=await (await fetch(ph.src)).blob();
    await driveUpload(old&&old.id,{name,mimeType:blob.type,parents:[set.id],appProperties:{dpea:"photo",sig}},blob,blob.type);
  }
  for(const name of Object.keys(have)){
    if(!keep.has(name))await driveFetch(DRIVE_API+"/files/"+have[name].id,{method:"PATCH",
      headers:{"Content-Type":"application/json"},body:JSON.stringify({trashed:true})});
  }
  return photos.length;
}

// ---- shared styles -----------------------------------------------------------
function driveStyles(){
  if($("drive-styles"))return;
  const st=document.createElement("style");st.id="drive-styles";
  st.textContent=
`.drive-chip{display:inline-flex;align-items:center;gap:.3rem;font:600 .78rem/1.2 system-ui,-apple-system,sans-serif;color:#475569;
  background:#fff;border:1px solid #e2e8f0;border-radius:999px;padding:.3rem .65rem;white-space:nowrap;
  min-width:13.5em;justify-content:center}
.drive-chip.ok{color:#15803d;border-color:#bbf7d0;background:#f0fdf4}
.drive-chip.busy{color:#1d4ed8;border-color:#bfdbfe;background:#eff6ff}
button.drive-chip{cursor:pointer}
.drive-live .save-warn{display:none}
button.drive-chip.warn{color:#9a3412;border-color:#fed7aa;background:#fff7ed}
.topbar~.drive-banner,.topbar~.drive-list{margin:.5rem .9rem;flex:none}
.topbar~.drive-list{max-height:55vh;overflow-y:auto}
.drive-banner{display:flex;align-items:center;gap:.6rem;flex-wrap:wrap;margin:.75rem 0;padding:.7rem .9rem;border-radius:10px;
  background:#eff6ff;border:1px solid #bfdbfe;color:#1e3a8a;font-size:.86rem}
.drive-banner button{font:inherit;font-weight:600;font-size:.8rem;border-radius:8px;padding:.35rem .7rem;cursor:pointer;border:1px solid #93c5fd;background:#fff;color:#1d4ed8}
.drive-banner button.primary{background:#2563eb;border-color:#2563eb;color:#fff}
.drive-banner .grow{flex:1;min-width:12rem}
.drive-list{margin:.75rem 0;border:1px solid #e2e8f0;border-radius:10px;background:#fff;font-size:.86rem;overflow:hidden}
.drive-list .dl-head{display:flex;align-items:center;gap:.5rem;padding:.6rem .8rem;background:#f8fafc;border-bottom:1px solid #e2e8f0;font-weight:700}
.drive-list .dl-head button{margin-left:auto;font:inherit;font-size:.78rem;border:1px solid #e2e8f0;background:#fff;border-radius:8px;padding:.25rem .6rem;cursor:pointer}
.drive-list .dl-group{padding:.45rem .8rem .2rem;font-size:.72rem;font-weight:700;text-transform:uppercase;letter-spacing:.04em;color:#64748b}
.drive-list button.dl-item{display:flex;width:100%;gap:.6rem;align-items:baseline;text-align:left;font:inherit;background:none;border:0;
  border-top:1px solid #f1f5f9;padding:.55rem .8rem;cursor:pointer;color:#1e293b;border-radius:0}
.drive-list button.dl-item:hover{background:#f8fafc}
.drive-list .dl-name{flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;font-weight:600}
.drive-list .dl-when{flex:none;color:#64748b;font-size:.78rem}
.drive-list .dl-empty{padding:.7rem .8rem;color:#64748b}`;
  document.head.appendChild(st);
}
function driveWhen(iso){
  const d=new Date(iso);if(isNaN(d))return "";
  const same=d.toDateString()===new Date().toDateString();
  return same?d.toLocaleTimeString([],{hour:"numeric",minute:"2-digit"})
    :d.toLocaleDateString([],{weekday:"short",month:"short",day:"numeric"})+", "+d.toLocaleTimeString([],{hour:"numeric",minute:"2-digit"});
}

// ============================================================================
// Generators
// ============================================================================
// cfg: {
//   tool:      "rotation" | "unit" | "onepager" — names the draft file
//   label:     "Rotation post" — shown to the student, and the draft's file name
//   draftKey:  the page's DRAFT_KEY (to tell whether this device has a draft)
//   posts:     the folder keys this tool's downloads can land in (by grade), listed by Open from Drive
//   collect:   () => draft object (the page's collect())
//   openText:  (text) => opens a .json draft or a downloaded .html post; throws if it can't
//   ownCover:  () => true when the post's cover is the student's own photo (optional)
//   reviewDoc: () => ({name, html}) — the post as it stands, for a Google Doc
//              peers can comment on (optional; adds a "Google Doc for review" button)
// }
let driveCfg=null, driveChip=null;
let draftDirty=false, draftTimer=null, draftBusy=false, draftLastPush=0;
let draftHold=false;          // a newer Drive draft is on offer — don't overwrite it yet
let draftQuietUntil=0;        // just opened from Drive; the autosave that follows isn't an edit
const drivePendingPosts=[];   // posts downloaded while the token had lapsed

function driveDraftName(){return driveCfg.label+" draft.json";}
const driveLocalAtKey=()=>"dpea.drive.localAt."+driveCfg.tool;
function driveLocalAt(){try{return +localStorage.getItem(driveLocalAtKey())||0;}catch(e){return 0;}}
function driveSetLocalAt(t){try{localStorage.setItem(driveLocalAtKey(),String(t));}catch(e){}}

function driveTool(cfg){
  if(!driveConnected())return;
  driveCfg=cfg;
  driveStyles();
  driveLoadGsi().catch(()=>{});
  const bar=document.querySelector(".toolbar");
  if(bar){
    const open=document.createElement("button");
    open.className="btn alt";open.type="button";open.id="driveOpen";open.textContent="Open from Drive";
    open.onclick=driveToggleList;
    // Right after Load, wherever that lives: the toolbar itself (onepager) or
    // the ⋯ menu inside it (weekly, unit).
    const load=$("loadBtn");
    if(load)load.after(open);else bar.appendChild(open);
    driveChip=document.createElement("span");
    bar.insertBefore(driveChip,$("autonote")||null);
    if(cfg.reviewDoc){
      const rd=document.createElement("button");
      rd.className="btn alt";rd.type="button";rd.id="reviewDoc";rd.textContent="📝 Review Doc";
      rd.title="Make a Google Doc of this post in Drive › Review Docs. Share it with a classmate so they can comment and suggest edits.";
      rd.onclick=()=>driveMakeReviewDoc(rd);
      const dl=$("download");
      if(dl)dl.before(rd);else bar.appendChild(rd);
    }
  }
  document.addEventListener("visibilitychange",()=>{
    if(document.visibilityState==="hidden"&&draftDirty&&!draftHold){clearTimeout(draftTimer);drivePushDraft();}
  });
  if(!driveToken()){driveChipState("reconnect");return;}
  driveChipState("ok","☁️ Drive");
  driveCheckNewerDraft();
}

// The chip in the toolbar: what Drive is doing, or a Reconnect button.
function driveChipState(kind,text){
  if(!driveChip)return;
  // Signed in, drafts go to Drive as they type, so the page's "Your work isn't
  // saved automatically" caution (.save-warn) is hidden. It comes back while
  // the sign-in has lapsed, because then it's true again.
  document.body.classList.toggle("drive-live",kind!=="reconnect");
  if(kind==="reconnect"){
    const b=document.createElement("button");
    b.type="button";b.className="drive-chip warn";b.textContent="☁️ Reconnect Drive";
    b.title="Your Google sign-in timed out. Tap to keep saving to Drive.";
    b.onclick=driveReconnect;
    driveChip.replaceWith(b);driveChip=b;
    return;
  }
  if(driveChip.tagName==="BUTTON"){const s=document.createElement("span");driveChip.replaceWith(s);driveChip=s;}
  driveChip.className="drive-chip "+kind;
  driveChip.textContent=text;
}
async function driveReconnect(){
  try{
    await driveRequestToken();
  }catch(e){
    const m=driveSignInMessage(e);if(m)notify(m,"error");
    return;
  }
  driveChipState("ok","☁️ Drive");
  while(drivePendingPosts.length){const p=drivePendingPosts.shift();await driveSavePost(p.kind,p.name,p.html);}
  if(draftDirty)drivePushDraft();
  else driveCheckNewerDraft();
}
function driveLapsed(e){
  if(e instanceof DriveAuthError){driveChipState("reconnect");return true;}
  return false;
}

// Called by shared.js autosave() after every local save.
function driveDraftChanged(){
  if(!driveCfg)return;
  driveSetLocalAt(Date.now());
  if(Date.now()<draftQuietUntil)return;
  draftDirty=true;
  if(draftHold)return;
  // Wait for a pause in typing, and never push more than every 15s: a draft
  // with photos can be several MB, and school wifi is shared.
  clearTimeout(draftTimer);
  draftTimer=setTimeout(drivePushDraft,Math.max(4000,15000-(Date.now()-draftLastPush)));
}
async function drivePushDraft(){
  if(!driveCfg||!draftDirty||draftHold)return;
  if(draftBusy){clearTimeout(draftTimer);draftTimer=setTimeout(drivePushDraft,2000);return;}
  if(!driveToken()){driveChipState("reconnect");return;}
  draftBusy=true;draftDirty=false;
  // No "Saving…" flash for background saves: it fires every pause in typing,
  // and a chip changing colour and text mid-sentence is a distraction.
  try{
    const f=await driveSaveFile("drafts",driveDraftName(),JSON.stringify(driveCfg.collect()),"application/json",{tool:driveCfg.tool});
    draftLastPush=Date.now();
    driveForgetCleared();
    driveSetLocalAt(Date.parse(f.modifiedTime)||Date.now());
    driveChipState("ok","☁️ Draft saved "+driveWhen(f.modifiedTime||new Date().toISOString()));
  }catch(e){
    draftDirty=true;
    if(!driveLapsed(e))driveChipState("busy","☁️ Drive save failed — retrying");
    if(!(e instanceof DriveAuthError)){clearTimeout(draftTimer);draftTimer=setTimeout(drivePushDraft,30000);}
    if(e.reason==="storageQuotaExceeded")notify("Your Google Drive is full, so your draft can't be saved there. It's still saved in this browser.","warn");
  }finally{
    draftBusy=false;
  }
}

// Called by a page's Clear button. Clear means "start a new post", so the Drive
// draft goes to the Drive trash (restorable for 30 days) — otherwise a reload
// would find no draft here and helpfully reopen the one just cleared. The time
// is remembered, so a clear made while signed out is honored after Reconnect.
const driveClearedAtKey=()=>"dpea.drive.clearedAt."+driveCfg.tool;
function driveClearedAt(){try{return +localStorage.getItem(driveClearedAtKey())||0;}catch(e){return 0;}}
// Forgotten as soon as it's handled — by the trash, or by a newer save — so a
// device clock running fast can never make it outrank real work.
function driveForgetCleared(){try{localStorage.removeItem(driveClearedAtKey());}catch(e){}}
async function driveDraftCleared(){
  if(!driveCfg)return;
  clearTimeout(draftTimer);draftDirty=false;draftHold=false;
  const banner=$("driveBanner");if(banner)banner.remove();
  const now=Date.now();
  try{localStorage.setItem(driveClearedAtKey(),String(now));}catch(e){}
  driveSetLocalAt(now);
  if(!driveToken())return;
  while(draftBusy)await new Promise(r=>setTimeout(r,300));   // let an in-flight save land first
  try{await driveTrashDraft();}catch(e){driveLapsed(e);}
}
async function driveTrashDraft(){
  const folders=await driveFolders();
  const f=await driveFindFile(folders.drafts,driveDraftName());
  if(f)await driveFetch(DRIVE_API+"/files/"+f.id,{method:"PATCH",
    headers:{"Content-Type":"application/json"},body:JSON.stringify({trashed:true})});
  driveForgetCleared();
  driveChipState("ok","☁️ Drive draft cleared");
}

// On load: is there a newer draft in Drive than on this device? On a device
// with no draft at all, just open it. Otherwise ask, and hold off saving over
// it until the student decides — or a stale draft here would overwrite the
// newer one there the moment they typed.
async function driveCheckNewerDraft(){
  try{
    const folders=await driveFolders();
    const f=await driveFindFile(folders.drafts,driveDraftName());
    if(!f)return;
    const remoteAt=Date.parse(f.modifiedTime)||0;
    // Cleared since this draft was saved (e.g. while signed out): finish the job.
    if(remoteAt<=driveClearedAt()){await driveTrashDraft();return;}
    let hasLocal=false;try{hasLocal=!!localStorage.getItem(driveCfg.draftKey);}catch(e){}
    if(hasLocal&&remoteAt<=driveLocalAt()+5000)return;
    if(!hasLocal){await driveOpenFile(f,true);return;}
    draftHold=true;
    driveBanner(`Your Drive has a newer draft of this ${driveCfg.label.toLowerCase()}, saved ${driveWhen(f.modifiedTime)}.`,[
      {label:"Open it",primary:true,run:async()=>{draftHold=false;draftDirty=false;await driveOpenFile(f,true);}},
      {label:"Keep this one",run:()=>{draftHold=false;driveSetLocalAt(Date.now());if(draftDirty)drivePushDraft();}}
    ]);
  }catch(e){
    if(!driveLapsed(e))console.warn("Drive draft check failed",e);
  }
}
function driveBanner(text,actions){
  const old=$("driveBanner");if(old)old.remove();
  const b=document.createElement("div");b.className="drive-banner";b.id="driveBanner";
  const t=document.createElement("span");t.className="grow";t.textContent="☁️ "+text;b.appendChild(t);
  actions.forEach(a=>{
    const btn=document.createElement("button");btn.type="button";btn.textContent=a.label;
    if(a.primary)btn.className="primary";
    btn.onclick=async()=>{b.remove();await a.run();};
    b.appendChild(btn);
  });
  const bar=document.querySelector(".toolbar");
  if(bar)bar.after(b);else document.body.prepend(b);
}
async function driveOpenFile(f,isDraft){
  try{
    const txt=await driveReadText(f.id);
    draftQuietUntil=Date.now()+2500;
    driveCfg.openText(txt);
    // Keep the browser's copy in step, so a reload shows what was just opened.
    if(typeof autosave==="function")autosave();
    driveSetLocalAt(Date.parse(f.modifiedTime)||Date.now());
    notify(isDraft?`Opened your draft from Drive (saved ${driveWhen(f.modifiedTime)}).`:`Opened ${f.name} from Drive.`,"info");
  }catch(e){
    if(driveLapsed(e))notify("Your Google sign-in timed out. Tap ☁️ Reconnect Drive, then try again.","warn");
    else notify("Couldn't open that file from Drive.","error");
  }
}

// "Open from Drive": this tool's draft and its downloaded posts, newest first.
async function driveToggleList(){
  const old=$("driveList");if(old){old.remove();return;}
  if(!driveToken()){driveChipState("reconnect");notify("Your Google sign-in timed out. Tap ☁️ Reconnect Drive first.","warn");return;}
  const box=document.createElement("div");box.className="drive-list";box.id="driveList";
  box.innerHTML=`<div class="dl-head">☁️ Open from your DPEA Portfolio Data folder<button type="button">Close</button></div><div class="dl-empty">Loading…</div>`;
  box.querySelector(".dl-head button").onclick=()=>box.remove();
  const bar=document.querySelector(".toolbar");
  if(bar)bar.after(box);else document.body.prepend(box);
  try{
    const folders=await driveFolders();
    const list=async id=>(await driveJSON(DRIVE_API+"/files?pageSize=50&orderBy=modifiedTime desc&fields=files(id,name,modifiedTime)&q="+
      encodeURIComponent(`'${id}' in parents and trashed=false`))).files||[];
    const postKeys=driveCfg.posts.filter(k=>folders[k]);   // only folders that exist; listing never makes one
    const [drafts,...posts]=await Promise.all([list(folders.drafts),...postKeys.map(k=>list(folders[k]))]);
    const mine=drafts.filter(f=>f.name===driveDraftName());
    box.querySelector(".dl-empty").remove();
    const group=(title,files,isDraft)=>{
      const g=document.createElement("div");g.className="dl-group";g.textContent=title;box.appendChild(g);
      if(!files.length){const e=document.createElement("div");e.className="dl-empty";e.textContent="Nothing here yet.";box.appendChild(e);return;}
      files.forEach(f=>{
        const b=document.createElement("button");b.type="button";b.className="dl-item";
        b.innerHTML=`<span class="dl-name"></span><span class="dl-when"></span>`;
        b.querySelector(".dl-name").textContent=f.name;
        b.querySelector(".dl-when").textContent=driveWhen(f.modifiedTime);
        b.onclick=async()=>{box.remove();draftHold=false;const banner=$("driveBanner");if(banner)banner.remove();await driveOpenFile(f,isDraft);};
        box.appendChild(b);
      });
    };
    group("Draft",mine,true);
    if(!postKeys.length)group(DRIVE_FOLDERS[driveCfg.posts[0]],[],false);
    postKeys.forEach((k,i)=>group(DRIVE_FOLDERS[k],posts[i],false));
  }catch(e){
    box.remove();
    if(driveLapsed(e))notify("Your Google sign-in timed out. Tap ☁️ Reconnect Drive first.","warn");
    else notify("Couldn't list your Drive folder.","error");
  }
}

// True on a generator page for a student who signed in to Drive.
function driveOn(){return !!driveCfg;}
// Call right after downloadBlob() with the same name and contents. kind is the
// tool ("rotation", "unit", "perf", "onepager"); the folder follows from it and
// the post's grade. Does nothing for a student who never signed in.
async function driveSavePost(kind,name,html){
  if(!driveCfg)return;
  const c=driveClassify(html);
  const folderKey=drivePostFolder(kind,c&&c.meta);
  if(!driveToken()){
    drivePendingPosts.push({kind,name,html});
    driveChipState("reconnect");
    notify("Downloaded. To also save it to Drive, tap ☁️ Reconnect Drive.","warn");
    return;
  }
  driveChipState("busy","☁️ Saving…");
  try{
    await driveSaveFile(folderKey,name,html,"text/html",{tool:driveCfg.tool});
    // The performance review embeds a shrunken copy of the post, so its photos
    // are the post's photos again; they're filed with the post, not twice.
    let count=0;
    if(folderKey!=="perf"){
      const own=typeof driveCfg.ownCover==="function"&&driveCfg.ownCover();
      count=await driveSavePhotos(name,html,own,(i,total)=>driveChipState("busy",`☁️ Saving photos ${i}/${total}…`));
    }
    driveChipState("ok","☁️ Saved to Drive");
    notify(`Saved a copy to Drive › ${DRIVE_FOLDERS[folderKey]}`+
      (count?`, and ${count} photo${count>1?"s":""} to Photos › ${name.replace(/\.html?$/i,"")}.`:"."),"info");
  }catch(e){
    if(driveLapsed(e)){drivePendingPosts.push({kind,name,html});return;}
    driveChipState("busy","☁️ Drive save failed");
    notify(e.reason==="storageQuotaExceeded"
      ?"Your Google Drive is full, so this post wasn't saved there. Your download worked."
      :"Couldn't save this post to Drive. Your download worked.","warn");
  }
}

// ---- review docs -----------------------------------------------------------------
// Peer review the way students already know it: a Google Doc they share, where a
// classmate comments and suggests edits. The Doc is a copy for feedback only.
// The student makes the changes in the generator, which stays the one place the
// post lives. So every tap makes a NEW Doc rather than overwriting the last one,
// which would orphan the comments already on it.
//
// Drive turns the upload into a Doc itself (an HTML upload with a Google Docs
// mimeType is converted), and drive.file covers it because this site made it.
// What goes in is a plain version of the post: headings, paragraphs, key terms in
// bold, photos with their captions. The rubric, File Management and mentor link
// stay out: they aren't what a peer is reviewing.
const DRIVE_DOC_MIME="application/vnd.google-apps.document";
const DOCS_API="https://docs.googleapis.com/v1/documents/";
const DRIVE_DOC_IMG_MAX=1000, DRIVE_DOC_IMG_WIDTH=440;   // px: re-encoded size; size shown in the Doc

// Smaller JPEG (at most 1000px) and its size, so a post with ten phone photos
// converts quickly and the Doc stays light. GIFs and anything else pass through.
function driveDocImage(src){
  return new Promise(res=>{
    const img=new Image();
    img.onload=()=>{
      const w=img.naturalWidth,h=img.naturalHeight,scale=Math.min(1,DRIVE_DOC_IMG_MAX/Math.max(w,h)||1);
      let out=src;
      if(/^data:image\/(jpe?g|png|webp)/i.test(src)&&(scale<1||src.length>200000)){
        try{
          const c=document.createElement("canvas");
          c.width=Math.round(w*scale);c.height=Math.round(h*scale);
          const g=c.getContext("2d");g.fillStyle="#fff";g.fillRect(0,0,c.width,c.height);   // PNG transparency -> white, not black
          g.drawImage(img,0,0,c.width,c.height);
          out=c.toDataURL("image/jpeg",0.75);
        }catch(e){}
      }
      res({src:out,w,h});
    };
    img.onerror=()=>res({src,w:0,h:0});
    img.src=src;
  });
}

// The post's HTML -> simple HTML that Google Docs imports cleanly. Built from the
// finished post (like drivePostPhotos) so it works for any tool's posts.
async function driveReviewHTML(postHtml,toolLabel){
  const doc=new DOMParser().parseFromString(postHtml,"text/html");
  const title=(doc.querySelector(".cover-text h1")||{}).textContent||"";
  const sub=(doc.querySelector(".cover-text .subtitle")||{}).textContent||"";
  const main=doc.querySelector("main")||doc.body;
  main.querySelectorAll("details,.mentorbox,script,style").forEach(e=>e.remove());
  // Key terms: Docs drops class-based styles, so bold them, with the post's blue as an inline highlight.
  main.querySelectorAll("span.key").forEach(k=>{
    const b=doc.createElement("b");b.setAttribute("style","background-color:#dbeafe");
    b.textContent=k.textContent;k.replaceWith(b);
  });
  for(const fig of [...main.querySelectorAll("figure")]){
    const img=fig.querySelector("img"), cap=fig.querySelector("figcaption");
    const frag=doc.createDocumentFragment();
    if(img&&img.getAttribute("src")){
      const d=await driveDocImage(img.getAttribute("src"));
      const p=doc.createElement("p"), im=doc.createElement("img");
      im.setAttribute("src",d.src);
      if(d.w&&d.h){
        const w=Math.min(DRIVE_DOC_IMG_WIDTH,d.w), h=Math.round(d.h*w/d.w);
        im.setAttribute("width",w);im.setAttribute("height",h);
        im.setAttribute("style",`width:${w}px;height:${h}px`);
      }
      im.setAttribute("alt",img.getAttribute("alt")||"");
      p.appendChild(im);frag.appendChild(p);
    }
    if(cap&&cap.textContent.trim()){
      const p=doc.createElement("p"), i=doc.createElement("i");
      i.textContent=cap.textContent.trim();p.appendChild(i);frag.appendChild(p);
    }
    fig.replaceWith(frag);
  }
  // Unwrap the layout-only wrappers (gallery grids, the Overview's lead box) so
  // Docs doesn't turn them into tables.
  main.querySelectorAll(".gallery,.lead,section").forEach(e=>e.replaceWith(...e.childNodes));
  const when=new Date().toLocaleString("en-US",{month:"short",day:"numeric",hour:"numeric",minute:"2-digit"});
  return `<!doctype html><html><head><meta charset="utf-8"><title>${esc(title)}</title></head><body>
<p style="color:#64748b;font-size:9pt"><i>Review copy of a ${esc(toolLabel.toLowerCase())}, made ${esc(when)}. Reviewers: comment or suggest edits right here. Author: make your changes in the ${esc(toolLabel.toLowerCase())} generator, then resolve each comment. This Doc isn't your post.</i></p>
<h1>${esc(title)}</h1>
${sub?`<p><b>${esc(sub)}</b></p>`:""}
${main.innerHTML}
</body></html>`;
}

let driveReviewBusy=false;
async function driveMakeReviewDoc(btn){
  if(driveReviewBusy||!driveCfg||!driveCfg.reviewDoc)return;
  if(!driveToken()){
    driveChipState("reconnect");
    notify("Your Google sign-in timed out. Tap ☁️ Reconnect Drive, then try again.","warn");
    return;
  }
  // Open the tab now, inside the tap: a tab opened after the upload finishes
  // counts as a pop-up and gets blocked (always on iPad Safari).
  let win=null;
  try{win=window.open("","_blank");if(win)win.document.write('<p style="font:16px system-ui;padding:2rem">Making your Google Doc…</p>');}catch(e){}
  driveReviewBusy=true;btn.disabled=true;const label=btn.textContent;btn.textContent="📝 Making Doc…";
  try{
    const {name,html}=driveCfg.reviewDoc();
    const docHtml=await driveReviewHTML(html,driveCfg.label);
    const when=new Date().toLocaleDateString("en-US",{month:"short",day:"numeric"});
    const docName=`${name.replace(/\.html?$/i,"")} (review ${when})`;
    const folderId=await driveFolder("review");
    const f=await driveUpload(null,{name:docName,mimeType:DRIVE_DOC_MIME,parents:[folderId],
      appProperties:{dpea:"review",tool:driveCfg.tool}},docHtml,"text/html");
    await driveDocPageless(f.id);
    const link=f.webViewLink||("https://docs.google.com/document/d/"+f.id+"/edit");
    if(win&&!win.closed)win.location.href=link;
    else driveReviewLinkToast(link);
    notify("Made a Google Doc in Drive › Review Docs. Tap Share in the Doc to add a classmate.","info");
  }catch(e){
    if(win&&!win.closed)win.close();
    if(driveLapsed(e))notify("Your Google sign-in timed out. Tap ☁️ Reconnect Drive, then try again.","warn");
    else notify(e.reason==="storageQuotaExceeded"?"Your Google Drive is full, so the Doc wasn't made."
      :"Couldn't make the Google Doc. Try again in a minute.","error");
  }finally{
    driveReviewBusy=false;btn.disabled=false;btn.textContent=label;
  }
}
// Pageless reads like the web post (wide photos, no page breaks mid-figure), and
// printing still lays it out on pages. Best effort: drive.file covers the Docs
// API for files this site made, but the Docs API has to be enabled on the
// Cloud project. If it isn't, or the call fails, the Doc just stays paged.
async function driveDocPageless(id){
  try{
    await driveFetch(DOCS_API+id+":batchUpdate",{method:"POST",headers:{"Content-Type":"application/json"},
      body:JSON.stringify({requests:[{updateDocumentStyle:{
        documentStyle:{documentFormat:{documentMode:"PAGELESS"}},fields:"documentFormat.documentMode"}}]})});
  }catch(e){
    if(e instanceof DriveAuthError)throw e;
    console.warn("Review Doc left paged:",e.reason||e.message);
  }
}
// When the tab couldn't be opened ahead of time: a link the student taps.
function driveReviewLinkToast(link){
  const t=notify("Your review Doc is ready.","info");
  if(!t)return;
  const a=document.createElement("a");a.href=link;a.target="_blank";a.rel="noopener";
  a.textContent="Open it";a.style.marginLeft=".4rem";
  t.firstChild.appendChild(a);
}

// ============================================================================
// Hub
// ============================================================================
// The sign-in button follows Google's branding guidelines
// (developers.google.com/identity/branding-guidelines): the four-colour "G"
// exactly as published, Roboto Medium, and their light-theme colours. That's
// what students are taught to trust, so it's worth not improvising.
const DRIVE_G_LOGO=`<svg viewBox="0 0 48 48" aria-hidden="true" style="display:block">
<path fill="#EA4335" d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z"/>
<path fill="#4285F4" d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z"/>
<path fill="#FBBC05" d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z"/>
<path fill="#34A853" d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z"/>
<path fill="none" d="M0 0h48v48H0z"/></svg>`;
function driveGoogleButton(id,label){
  return `<button type="button" class="gsi-btn" id="${id}"><span class="gsi-state"></span>`+
    `<span class="gsi-wrap"><span class="gsi-icon">${DRIVE_G_LOGO}</span><span class="gsi-text">${label}</span></span></button>`;
}
function driveLoadRoboto(){
  if($("drive-roboto"))return;
  const l=document.createElement("link");l.id="drive-roboto";l.rel="stylesheet";
  l.href="https://fonts.googleapis.com/css2?family=Roboto:wght@500&display=swap";
  document.head.appendChild(l);
}
// A card under the tiles: a sign-in button, or who's signed in with a link to
// the folder. Lives in #driveCard, which the hub shows alongside the tiles.
function driveHub(){
  const card=$("driveCard");
  if(!card)return;
  if(!driveAvailable()){card.remove();return;}
  driveStyles();
  driveLoadRoboto();
  driveLoadGsi().then(()=>driveHubPaint()).catch(()=>{});
  driveHubPaint();
  if(driveConnected()&&driveToken())driveHubRefresh();
}
function driveHubPaint(msg){
  const card=$("driveCard"), st=driveState();
  if(!card)return;
  const btn=(id,label,cls)=>`<button type="button" class="${cls||"btn"}" id="${id}">${label}</button>`;
  const testChip=DRIVE_TESTING?`<span class="dc-test">In testing</span>`:"";
  if(!st){
    const top=`<span class="dc-title">☁️ Keep your work organized in Google Drive</span><span class="dc-opt">Optional</span>${testChip}`;
    const body=`${DRIVE_TESTING?`<p class="dc-testnote">🚧 <strong>Still being tested.</strong> Right now sign-in only works for a few test accounts. If Google says access is blocked, that's expected. Keep using the tools as normal, and save and download your work like always.</p>`:""}
      <p>Sign in with your school Google account and we'll make one folder, <strong>${DRIVE_ROOT_NAME}</strong>, and file your drafts and downloaded posts into it for you, named and sorted. This site can only see the files it creates. Nothing else in your Drive.</p>
      <div class="dc-actions">${driveGoogleButton("driveSignIn","Sign in with Google")}</div>`;
    // While it's in testing, keep it folded shut so students aren't tempted
    // into a sign-in that will be blocked. Test users open it; once they've
    // signed in, the signed-in card below is never folded. A message (a
    // sign-in error, "signed out") opens it so it isn't hidden.
    card.innerHTML=DRIVE_TESTING
      ?`<details class="dc-fold"${msg?" open":""}><summary class="dc-top">${top}</summary>${body}</details>`
      :`<div class="dc-top">${top}</div>${body}`;
  }else{
    const live=!!driveToken(), f=st.folders||{};
    card.innerHTML=`<div class="dc-top"><span class="dc-title">☁️ Saving to Google Drive</span>${testChip}</div>
      <p>Signed in as <strong></strong>. Drafts save to your <strong>${DRIVE_ROOT_NAME}</strong> folder as you work, and each download is filed there too, with its photos named to match their captions.</p>
      <div class="dc-actions">
        ${live?"":driveGoogleButton("driveSignIn","Continue with Google")}
        ${f.root?`<a class="dc-link" href="${driveFolderUrl(f.root)}" target="_blank" rel="noopener">Open my folder ↗</a>`:""}
        ${live?btn("driveImport","📥 Add earlier work","dc-ghost"):""}
        ${btn("driveSignOut","Sign out","dc-ghost")}
      </div>
      ${live?`<input type="file" id="driveImportFile" accept=".html,.htm,text/html" multiple hidden>
      <p class="dc-hint">Made posts before you signed in? Add them here: pick the <strong>.html</strong> files you downloaded (or download them again from your Canvas submissions) and each one is renamed and filed in the right folder, photos too.</p>`:""}`;
    card.querySelector("p strong").textContent=st.email||"your Google account";
  }
  if(msg){const p=document.createElement("p");p.className="dc-msg "+(msg.type||"");p.textContent=msg.text;(card.querySelector(".dc-fold")||card).appendChild(p);}
  const si=$("driveSignIn");
  if(si){
    si.disabled=!driveClient;
    si.onclick=async()=>{
      try{await driveRequestToken();}
      catch(e){const m=driveSignInMessage(e);driveHubPaint(m?{type:"error",text:m}:null);return;}
      await driveHubRefresh(true);
    };
  }
  const imp=$("driveImport");
  if(imp){
    imp.onclick=()=>$("driveImportFile").click();
    $("driveImportFile").onchange=e=>{const files=[...e.target.files];e.target.value="";if(files.length)driveImport(files);};
  }
  const so=$("driveSignOut");
  if(so)so.onclick=()=>{
    const t=driveToken();
    if(t&&window.google&&google.accounts)google.accounts.oauth2.revoke(t,()=>{});
    driveSetToken(null);driveSaveState(null);driveFoldersReady=null;
    try{sessionStorage.removeItem(DRIVE_STATE_KEY+".checked");}catch(e){}
    driveHubPaint({type:"",text:"Signed out. Your folder and everything in it stay in your Drive."});
  };
}
// After sign-in (or on a visit with a live token): who is this, make sure the
// folder exists, and warn if their Drive is nearly full.
async function driveHubRefresh(justSignedIn){
  try{
    const about=await driveAbout();
    driveSaveState({...(driveState()||{}),email:about.user&&about.user.emailAddress});
    await driveFolders();
    let msg=justSignedIn?{type:"ok",text:"You're set. Your drafts and posts will save to Drive from now on."}:null;
    const q=about.storageQuota||{}, lim=+q.limit, used=+q.usage;
    if(lim&&used/lim>=0.9){
      msg={type:"error",text:`Your Google Drive is ${Math.floor(used/lim*100)}% full. Photos take a lot of room, so saves may start failing. Clear out space or talk to your teacher.`};
    }
    driveHubPaint(msg);
  }catch(e){
    if(e instanceof DriveAuthError){driveHubPaint();return;}
    driveHubPaint({type:"error",text:"Signed in, but couldn't reach Google Drive. Try again in a minute."});
  }
}

// ---- adding earlier work ---------------------------------------------------------
// Posts made before a student signed in can't just be dragged into the folder:
// drive.file only lets this site see files it created itself. So the student
// picks their old downloads here, and the site saves its own copy of each,
// under the standard name, in the right folder, with its photos. Anything
// it doesn't recognize is listed as skipped, never guessed at.

// What kind of file this is and what it should be called, from the data every
// tool embeds in its posts. null if it isn't one of ours.
function driveClassify(html){
  const doc=new DOMParser().parseFromString(html,"text/html");
  const read=id=>{const el=doc.getElementById(id);if(!el)return null;try{return JSON.parse(el.textContent);}catch(e){return null;}};
  const pr=read("pr-data");
  if(pr)return {folder:"perf",meta:pr.meta||{},name:perfReviewName(pr.meta||{})};
  const d=read("portfolio-data");
  if(!d)return null;
  const m=d.meta||{};
  if(d.concept||d.exhibit)return {folder:"onepager",meta:m,name:projectSlug(m.project)+".html"};
  if(d.rubric)return {folder:drivePostFolder("unit",m),meta:m,name:unitPostName(m)};
  if(d.weeks)return {folder:drivePostFolder("rotation",m),meta:m,name:rotationPostName(m,(d.weeks[0]||{}).title)};
  return null;
}
async function driveImport(files){
  const card=$("driveCard");
  const old=$("driveImportLog");if(old)old.remove();
  const log=document.createElement("div");log.id="driveImportLog";log.className="dc-log";
  card.appendChild(log);
  const status=document.createElement("p");status.className="dc-msg";log.appendChild(status);
  const btn=$("driveImport");if(btn)btn.disabled=true;
  // Peer reviewers download a classmate's post from Canvas, so one of those
  // could easily be in the pile. A one-pager carries no name, so it can't be checked.
  const me=getProfile(), myTag=(me.first||me.last)?fileWho(me):"";
  const added=[], skipped=[];
  let lapsed=false;
  for(let i=0;i<files.length;i++){
    const f=files[i];
    status.textContent=`Adding ${i+1} of ${files.length}: ${f.name}…`;
    try{
      const html=await f.text();
      const c=driveClassify(html);
      if(!c){skipped.push([f.name,"not a post made with these tools"]);continue;}
      if(myTag&&c.folder!=="onepager"&&fileWho(c.meta)!==myTag){
        skipped.push([f.name,`looks like ${c.meta.student||[c.meta.first,c.meta.last].filter(Boolean).join(" ")||"someone else"}'s, not yours`]);continue;
      }
      await driveSaveFile(c.folder,c.name,html,"text/html",{tool:c.folder,imported:"1"});
      const n=c.folder==="perf"?0:await driveSavePhotos(c.name,html,false,
        (k,total)=>{status.textContent=`Adding ${i+1} of ${files.length}: ${f.name} (photo ${k} of ${total})…`;});
      added.push([f.name,`${DRIVE_FOLDERS[c.folder]} › ${c.name}`+(n?` + ${n} photo${n>1?"s":""}`:"")]);
    }catch(e){
      if(e instanceof DriveAuthError){lapsed=true;skipped.push(...files.slice(i).map(x=>[x.name,"not added: your Google sign-in timed out"]));break;}
      skipped.push([f.name,e.reason==="storageQuotaExceeded"?"your Google Drive is full":"couldn't save it to Drive"]);
    }
  }
  status.className="dc-msg "+(added.length?"ok":"error");
  status.textContent=`Added ${added.length} file${added.length===1?"":"s"}`+(skipped.length?`, skipped ${skipped.length}.`:".")+
    (lapsed?" Sign in again to add the rest.":"");
  const list=(rows,cls)=>{
    if(!rows.length)return;
    const ul=document.createElement("ul");ul.className=cls;
    rows.forEach(([file,what])=>{const li=document.createElement("li");const b=document.createElement("strong");b.textContent=file;li.append(b," → "+what);ul.appendChild(li);});
    log.appendChild(ul);
  };
  list(added,"dc-added");
  list(skipped,"dc-skipped");
  if(lapsed){driveSetToken(null);driveHubPaint();card.appendChild(log);}
  else if(btn)btn.disabled=false;
}
