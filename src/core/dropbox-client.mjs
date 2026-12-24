// The small part of the Dropbox API the library sync needs: sign-in without a server (PKCE),
// and reading and writing one file. `fetch` and `crypto` can be swapped for tests.

export const DROPBOX_AUTHORIZE_URL='https://www.dropbox.com/oauth2/authorize';
export const DROPBOX_TOKEN_URL='https://api.dropboxapi.com/oauth2/token';
export const DROPBOX_REVOKE_URL='https://api.dropboxapi.com/2/auth/token/revoke';
export const DROPBOX_METADATA_URL='https://api.dropboxapi.com/2/files/get_metadata';
export const DROPBOX_DOWNLOAD_URL='https://content.dropboxapi.com/2/files/download';
export const DROPBOX_UPLOAD_URL='https://content.dropboxapi.com/2/files/upload';

// kind: 'auth' (sign in again), 'scope' (the Dropbox app lacks a permission), 'conflict' (the file changed first), 'offline', 'busy' (try later),
// 'full' (no space left in the Dropbox), 'other'.
export class DropboxError extends Error{
  constructor(kind,message,status=0){super(message||kind);this.name='DropboxError';this.kind=kind;this.status=status;}
}

function base64Url(bytes){
  let text='';bytes.forEach(byte=>{text+=String.fromCharCode(byte);});
  return btoa(text).replace(/\+/g,'-').replace(/\//g,'_').replace(/=+$/,'');
}
export function randomToken(byteCount=48,cryptoImpl=globalThis.crypto){
  const bytes=new Uint8Array(byteCount);cryptoImpl.getRandomValues(bytes);return base64Url(bytes);
}
export async function pkceChallenge(verifier,cryptoImpl=globalThis.crypto){
  const digest=await cryptoImpl.subtle.digest('SHA-256',new TextEncoder().encode(verifier));
  return base64Url(new Uint8Array(digest));
}
export async function createSignIn({appKey,redirectUri,cryptoImpl=globalThis.crypto}){
  const verifier=randomToken(48,cryptoImpl),state=randomToken(16,cryptoImpl);
  const params=new URLSearchParams({client_id:appKey,response_type:'code',redirect_uri:redirectUri,token_access_type:'offline',code_challenge:await pkceChallenge(verifier,cryptoImpl),code_challenge_method:'S256',state});
  return {verifier,state,url:DROPBOX_AUTHORIZE_URL+'?'+params.toString()};
}

// Header values must be plain ASCII, so anything else is written as \uXXXX.
function headerJson(value){return JSON.stringify(value).replace(/[\u007f-\uffff]/g,ch=>'\\u'+('000'+ch.charCodeAt(0).toString(16)).slice(-4));}

export function createDropboxClient({appKey,fetchImpl=(...args)=>globalThis.fetch(...args),loadTokens,saveTokens,now=()=>Date.now()}){
  async function send(url,options){
    try{return await fetchImpl(url,options);}
    catch(err){throw new DropboxError('offline',err?.message||'No connection to Dropbox');}
  }
  async function readError(response){
    let text='';try{text=await response.text();}catch{}
    let summary=text;try{const data=JSON.parse(text);summary=data.error_summary||data.error_description||(typeof data.error==='string'?data.error:data.error?.['.tag'])||text;}catch{}
    return String(summary||'').slice(0,300);
  }
  async function tokenRequest(fields){
    const response=await send(DROPBOX_TOKEN_URL,{method:'POST',headers:{'Content-Type':'application/x-www-form-urlencoded'},body:new URLSearchParams({...fields,client_id:appKey}).toString()});
    if(!response.ok){
      const summary=await readError(response);
      if(response.status===400||response.status===401)throw new DropboxError('auth',summary||'Dropbox did not accept the sign-in',response.status);
      throw new DropboxError(response.status===429||response.status>=500?'busy':'other',summary,response.status);
    }
    return response.json();
  }
  function keep(data,previous={}){
    const tokens={...previous,accessToken:data.access_token,expiresAt:now()+Math.max(60,Number(data.expires_in)||0)*1000};
    if(data.refresh_token)tokens.refreshToken=data.refresh_token;
    if(data.account_id)tokens.accountId=data.account_id;
    saveTokens(tokens);return tokens;
  }
  async function finishSignIn({code,verifier,redirectUri}){
    const data=await tokenRequest({code,grant_type:'authorization_code',redirect_uri:redirectUri,code_verifier:verifier});
    if(!data.refresh_token)throw new DropboxError('auth','Dropbox did not return a lasting sign-in');
    return keep(data);
  }
  async function refresh(){
    const tokens=loadTokens();
    if(!tokens?.refreshToken)throw new DropboxError('auth','Not signed in to Dropbox');
    return keep(await tokenRequest({grant_type:'refresh_token',refresh_token:tokens.refreshToken}),tokens);
  }
  async function accessToken(force=false){
    const tokens=loadTokens();
    if(!force&&tokens?.accessToken&&tokens.expiresAt-now()>60000)return tokens.accessToken;
    return (await refresh()).accessToken;
  }
  async function call(url,build){
    let response=await send(url,build(await accessToken()));
    let summary=response.ok?'':await readError(response);
    // A token that ran out is renewed once. A token without the needed permission stays as it is:
    // a new one would be just as limited until the person signs in again.
    if(response.status===401&&!/missing_scope/.test(summary)){response=await send(url,build(await accessToken(true)));summary=response.ok?'':await readError(response);}
    if(response.ok)return response;
    if(/missing_scope/.test(summary))throw new DropboxError('scope',summary,response.status);
    if(response.status===401)throw new DropboxError('auth',summary,401);
    if(response.status===409){
      if(/not_found/.test(summary))throw new DropboxError('not_found',summary,409);
      if(/conflict/.test(summary))throw new DropboxError('conflict',summary,409);
      if(/insufficient_space/.test(summary))throw new DropboxError('full',summary,409);
    }
    if(response.status===429||response.status>=500)throw new DropboxError('busy',summary,response.status);
    throw new DropboxError('other',summary||('Dropbox answered '+response.status),response.status);
  }
  // The current version of the file, or null if there is none yet.
  async function metadata(path){
    try{
      const response=await call(DROPBOX_METADATA_URL,token=>({method:'POST',headers:{Authorization:'Bearer '+token,'Content-Type':'application/json'},body:JSON.stringify({path})}));
      const data=await response.json();
      if(data['.tag']&&data['.tag']!=='file')throw new DropboxError('other','A folder is in the place of the library file');
      return {rev:data.rev,size:data.size||0,modified:data.server_modified||''};
    }catch(err){if(err instanceof DropboxError&&err.kind==='not_found')return null;throw err;}
  }
  // The text together with the version it belongs to, as Dropbox reports it for this very answer.
  async function download(path){
    const response=await call(DROPBOX_DOWNLOAD_URL,token=>({method:'POST',headers:{Authorization:'Bearer '+token,'Dropbox-API-Arg':headerJson({path})}}));
    let rev='';try{rev=JSON.parse(response.headers.get('dropbox-api-result')||'{}').rev||'';}catch{}
    return {text:await response.text(),rev};
  }
  // Writes only if the file is still at `rev` (or, without a rev, only if there is no file yet).
  async function upload(path,text,rev){
    const arg={path,mode:rev?{'.tag':'update',update:rev}:'add',autorename:false,mute:true,strict_conflict:true};
    const response=await call(DROPBOX_UPLOAD_URL,token=>({method:'POST',headers:{Authorization:'Bearer '+token,'Content-Type':'application/octet-stream','Dropbox-API-Arg':headerJson(arg)},body:text}));
    const data=await response.json();
    return {rev:data.rev,size:data.size||0,modified:data.server_modified||''};
  }
  async function signOut(){
    const tokens=loadTokens();
    try{if(tokens?.refreshToken||tokens?.accessToken){const token=await accessToken();await send(DROPBOX_REVOKE_URL,{method:'POST',headers:{Authorization:'Bearer '+token}});}}
    catch{}
    saveTokens(null);
  }
  return {finishSignIn,metadata,download,upload,signOut};
}
