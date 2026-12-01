/* Cycle Count sync adapter: plain HTTPS (REST) to Firebase. No SDK, no streams. */
(function(){
var cfg=null,cred=null,AK="cc_auth_v1";
function err(code,msg){var e=new Error(msg||code);e.code=code;return e}
function load(){try{cred=JSON.parse(localStorage.getItem(AK)||"null")}catch(e){cred=null}}
function store(){try{localStorage.setItem(AK,JSON.stringify(cred))}catch(e){}}
function fs(){return"https://firestore.googleapis.com/v1/projects/"+cfg.projectId+"/databases/(default)/documents"}
async function jf(url,opt){var r;try{r=await fetch(url,opt)}catch(e){throw err("unavailable","network")}
  var j=null;try{j=await r.json()}catch(e){}
  if(!r.ok){var st=(j&&(j.error&&(j.error.status||j.error.message)))||"";
    var c=r.status===403||/PERMISSION/.test(st)?"permission-denied":r.status===401?"unauthenticated":r.status===404?"not-found":r.status===400?"invalid-argument":"unavailable";
    var e=err(c,"HTTP "+r.status+" "+st);e.status=r.status;throw e}
  return j}
async function signUp(){var j=await jf("https://identitytoolkit.googleapis.com/v1/accounts:signUp?key="+cfg.apiKey,{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({returnSecureToken:true})});
  cred={uid:j.localId,id:j.idToken,ref:j.refreshToken,exp:Date.now()+(+j.expiresIn||3600)*1000};store()}
async function refresh(){var j=await jf("https://securetoken.googleapis.com/v1/token?key="+cfg.apiKey,{method:"POST",headers:{"Content-Type":"application/x-www-form-urlencoded"},body:"grant_type=refresh_token&refresh_token="+encodeURIComponent(cred.ref)});
  cred={uid:j.user_id||cred.uid,id:j.id_token,ref:j.refresh_token||cred.ref,exp:Date.now()+(+j.expires_in||3600)*1000};store()}
async function token(){if(!cred)await signUp();else if(cred.exp-Date.now()<300000){try{await refresh()}catch(e){if(e.code==="unavailable"&&cred.exp>Date.now())return cred.id;await signUp()}}return cred.id}
async function hdr(){return{"Authorization":"Bearer "+await token(),"Content-Type":"application/json"}}
function enc(o){var f={};Object.keys(o).forEach(function(k){var v=o[k];
  if(typeof v==="number")f[k]=Number.isInteger(v)?{integerValue:String(v)}:{doubleValue:v};
  else if(typeof v==="boolean")f[k]={booleanValue:v};
  else f[k]={stringValue:String(v==null?"":v)}});return f}
function dec(f){var o={};Object.keys(f||{}).forEach(function(k){var v=f[k];
  if("stringValue" in v)o[k]=v.stringValue;else if("integerValue" in v)o[k]=+v.integerValue;else if("doubleValue" in v)o[k]=v.doubleValue;
  else if("booleanValue" in v)o[k]=v.booleanValue;else if("timestampValue" in v)o[k]=v.timestampValue});return o}
window.FB={
  init:async function(c){cfg=c;load()},
  auth:async function(){await token();return cred.uid},
  join:async function(code,name){var h=await hdr(),url=fs()+"/members/"+cred.uid;
    try{await jf(url,{headers:h});return}catch(e){if(e.code!=="not-found")throw e}
    await jf(url,{method:"PATCH",headers:h,body:JSON.stringify({fields:enc({code:String(code),name:String(name||"")})})})},
  put:async function(id,data){var h=await hdr();var d=Object.assign({},data,{uid:cred.uid});
    var name="projects/"+cfg.projectId+"/databases/(default)/documents/counts/"+id;
    await jf("https://firestore.googleapis.com/v1/projects/"+cfg.projectId+"/databases/(default)/documents:commit",{method:"POST",headers:h,
      body:JSON.stringify({writes:[{update:{name:name,fields:enc(d)},updateTransforms:[{fieldPath:"srvTs",setToServerValue:"REQUEST_TIME"}]}]})})},
  listen:function(sinceMs,cb,onErr){var stop=false,last=new Date(Math.max(0,sinceMs||0)).toISOString(),busy=false,fails=0;
    async function poll(){if(stop||busy||document.hidden)return;busy=true;
      try{var more=true;while(more&&!stop){var h=await hdr();
        var r=await jf(fs()+":runQuery",{method:"POST",headers:h,body:JSON.stringify({structuredQuery:{from:[{collectionId:"counts"}],
          where:{fieldFilter:{field:{fieldPath:"srvTs"},op:"GREATER_THAN",value:{timestampValue:last}}},orderBy:[{field:{fieldPath:"srvTs"}}],limit:300}})});
        var out=[];(r||[]).forEach(function(x){if(!x.document)return;var d=dec(x.document.fields);if(!d.srvTs)return;
          var id=x.document.name.split("/").pop();out.push({id:id,data:d,ms:Date.parse(d.srvTs)});if(d.srvTs>last)last=d.srvTs});
        if(out.length)cb(out);more=(r||[]).filter(function(x){return x.document}).length>=300;fails=0}}
      catch(e){fails++;if(onErr&&(e.code==="permission-denied"||fails===3))onErr(e)}
      busy=false}
    var iv=setInterval(poll,4000);document.addEventListener("visibilitychange",poll);window.addEventListener("online",poll);poll();
    return function(){stop=true;clearInterval(iv);document.removeEventListener("visibilitychange",poll);window.removeEventListener("online",poll)}}
};
})();
