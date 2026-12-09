/* Cycle Count sync adapter: plain HTTPS (REST) to Firebase. No SDK, no streams. */
(function(){
var cfg=null,cred=null,AK="cc_auth_v1";
function err(code,msg){var e=new Error(msg||code);e.code=code;return e}
function load(){try{cred=JSON.parse(localStorage.getItem(AK)||"null")}catch(e){cred=null}}
function store(){try{localStorage.setItem(AK,JSON.stringify(cred))}catch(e){}}
function host(){return cfg.host||"https://firestore.googleapis.com"}
function authHost(){return cfg.authHost||"https://identitytoolkit.googleapis.com"}
function tokenHost(){return cfg.tokenHost||"https://securetoken.googleapis.com"}
function fs(){return host()+"/v1/projects/"+cfg.projectId+"/databases/(default)/documents"}
async function jf(url,opt){var r,ac=null,tm=null;opt=opt||{};
  try{if(typeof AbortController!=="undefined"){ac=new AbortController();opt=Object.assign({},opt,{signal:ac.signal});tm=setTimeout(function(){try{ac.abort()}catch(e){}},/:commit/.test(url)?25000:15000)}}catch(e){}
  try{r=await fetch(url,opt)}catch(e){if(tm)clearTimeout(tm);throw err("unavailable",ac&&ac.signal.aborted?"timeout":"network")}
  var j=null;try{j=await r.json()}catch(e){}
  if(tm)clearTimeout(tm);
  if(!r.ok){var st=(j&&(j.error&&(j.error.status||j.error.message)))||"";
    var c=r.status===403||/PERMISSION/.test(st)?"permission-denied":r.status===401?"unauthenticated":r.status===404?"not-found":r.status===400?"invalid-argument":"unavailable";
    var e=err(c,"HTTP "+r.status+" "+st);e.status=r.status;throw e}
  return j}
async function signUp(){var j=await jf(authHost()+"/v1/accounts:signUp?key="+cfg.apiKey,{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({returnSecureToken:true})});
  cred={uid:j.localId,id:j.idToken,ref:j.refreshToken,exp:Date.now()+(+j.expiresIn||3600)*1000};store()}
async function lookup(){var j=await jf(authHost()+"/v1/accounts:lookup?key="+cfg.apiKey,{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({idToken:cred.id})});
  if(!j||!j.users||!j.users.length)throw err("unauthenticated","no user");
  var u=j.users[0];if(u.localId&&u.localId!==cred.uid){cred.uid=u.localId;store()}
  return j}
async function refresh(){var j=await jf(tokenHost()+"/v1/token?key="+cfg.apiKey,{method:"POST",headers:{"Content-Type":"application/x-www-form-urlencoded"},body:"grant_type=refresh_token&refresh_token="+encodeURIComponent(cred.ref)});
  cred={uid:j.user_id||cred.uid,id:j.id_token,ref:j.refresh_token||cred.ref,exp:Date.now()+(+j.expires_in||3600)*1000};store()}
async function token(){if(!cred)await signUp();else if(cred.exp-Date.now()<300000){try{await refresh()}catch(e){if(e.code==="unavailable"&&cred.exp>Date.now())return cred.id;await signUp()}}return cred.id}
async function hdr(){return{"Authorization":"Bearer "+await token(),"Content-Type":"application/json"}}
function enc(o){var f={};Object.keys(o).forEach(function(k){var v=o[k];
  if(typeof v==="number")f[k]=isFinite(v)?(Number.isInteger(v)?{integerValue:String(v)}:{doubleValue:v}):{nullValue:null};
  else if(typeof v==="boolean")f[k]={booleanValue:v};
  else if(v===null||v===undefined)f[k]={nullValue:null};
  else f[k]={stringValue:String(v)}});return f}
function dec(f){var o={};Object.keys(f||{}).forEach(function(k){var v=f[k];
  if("stringValue" in v)o[k]=v.stringValue;else if("integerValue" in v)o[k]=+v.integerValue;else if("doubleValue" in v)o[k]=v.doubleValue;
  else if("booleanValue" in v)o[k]=v.booleanValue;else if("timestampValue" in v)o[k]=v.timestampValue;
  else if("nullValue" in v)o[k]=null});return o}
function name(coll,id){return"projects/"+cfg.projectId+"/databases/(default)/documents/"+coll+"/"+id}
function w(coll,id,data){return{update:{name:name(coll,id),fields:enc(data)},updateTransforms:[{fieldPath:"srvTs",setToServerValue:"REQUEST_TIME"}]}}
async function commit(writes){var h=await hdr();
  await jf(fs()+":commit",{method:"POST",headers:h,body:JSON.stringify({writes:writes})})}
async function pull(coll,sinceMs,limit){var h=await hdr();
  var last=new Date(Math.max(0,sinceMs||0)).toISOString();
  var r=await jf(fs()+":runQuery",{method:"POST",headers:h,body:JSON.stringify({structuredQuery:{from:[{collectionId:coll}],
    where:{fieldFilter:{field:{fieldPath:"srvTs"},op:"GREATER_THAN",value:{timestampValue:last}}},
    orderBy:[{field:{fieldPath:"srvTs"}}],limit:limit||300}})});
  var out=[];(r||[]).forEach(function(x){if(!x.document)return;var d=dec(x.document.fields);if(!d.srvTs)return;
    out.push({id:x.document.name.split("/").pop(),data:d,ms:Date.parse(d.srvTs)})});
  return out}
window.FB={
  init:async function(c){cfg=c;load()},
  auth:async function(){await token();return cred.uid},
  uid:function(){return cred?cred.uid:""},
  join:async function(code,nm){var h=await hdr(),url=fs()+"/members/"+cred.uid;
    try{await jf(url,{headers:h});return}catch(e){if(e.code!=="not-found")throw e}
    await jf(url,{method:"PATCH",headers:h,body:JSON.stringify({fields:enc({code:String(code),name:String(nm||"")})})})},
  /* one count document (kept for compatibility with the first sync version) */
  put:async function(id,data){await commit([w("counts",id,Object.assign({},data,{uid:cred.uid}))])},
  /* batch write: list of {coll,id,data} - up to 300 per commit, uid + srvTs added here */
  write:async function(list){if(!list||!list.length)return;
    for(var i=0;i<list.length;i+=300){var part=list.slice(i,i+300);
      await commit(part.map(function(x){return w(x.coll,x.id,Object.assign({},x.data,{uid:cred.uid}))}))}},
  /* incremental read: documents whose server timestamp is newer than sinceMs */
  query:async function(coll,sinceMs,limit){return pull(coll,sinceMs,limit)},
  /* permanent delete of every document in items/counts/tasks only (never members or secret) */
  purge:async function(coll,prog){
    if(coll!=="items"&&coll!=="counts"&&coll!=="tasks")throw err("invalid-argument","collection");
    var total=0,guard=0,pre=name(coll,"");
    while(guard++<400){
      var h=await hdr();
      var r=await jf(fs()+":runQuery",{method:"POST",headers:h,body:JSON.stringify({structuredQuery:{from:[{collectionId:coll}],select:{fields:[{fieldPath:"__name__"}]},limit:300}})});
      var names=[];(r||[]).forEach(function(x){var n=x.document&&x.document.name;if(n&&n.indexOf(pre)===0&&n.slice(pre.length).indexOf("/")<0)names.push(n)});
      if(!names.length)break;
      await commit(names.map(function(n){return{"delete":n}}));
      total+=names.length;if(prog)prog(coll,total)}
    return total},
  /* connectivity + permission check, no data written */
  probe:async function(){var r={auth:0,refresh:0,db:0,ok:false,denied:false,reach:false,tok:false,renewed:false,err:""};
    var t0=Date.now();
    try{
      if(!cred){await signUp()}else{await lookup()}
      r.reach=true;r.tok=true;r.auth=Math.max(Date.now()-t0,1);
    }catch(e){
      if(!e||!e.status){r.auth=Date.now()-t0;r.err="auth:network";return r}
      r.reach=true;
      try{await signUp();r.tok=true;r.renewed=true;r.auth=Math.max(Date.now()-t0,1)}
      catch(e2){r.auth=Date.now()-t0;r.err="auth:"+((e2&&(e2.code||e2.message))||"err");return r}
    }
    var t2=Date.now();
    if(cred&&cred.ref){
      try{await refresh();r.refresh=Math.max(Date.now()-t2,1)}
      catch(e){
        if(!e||!e.status){r.refresh=-1;r.err="refresh:network"}
        else{try{await signUp();r.refresh=-2;r.renewed=true}
             catch(e2){r.refresh=-1;r.err="refresh:"+((e&&(e.code||e.message))||"err")}}
      }
    }else r.refresh=-2;
    var t1=Date.now();
    try{await jf(fs()+"/counts?pageSize=1",{headers:await hdr()});r.db=Date.now()-t1;r.ok=true}
    catch(e){r.db=Date.now()-t1;
      if(e&&(e.code==="permission-denied"||e.code==="not-found")){r.ok=true;r.denied=true}
      else if(e&&e.code==="unauthenticated"){
        try{await signUp();await jf(fs()+"/counts?pageSize=1",{headers:await hdr()});r.db=Date.now()-t1;r.ok=true;r.renewed=true}
        catch(e2){if(e2&&e2.code==="permission-denied"){r.ok=true;r.denied=true}else if(!r.err)r.err="db:"+((e2&&(e2.code||e2.message))||"err")}
      }
      else if(!r.err)r.err="db:"+((e&&(e.code||e.message))||"err")}
    return r}
};
})();
