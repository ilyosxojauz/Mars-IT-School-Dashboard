import { createPrivateKey,createPublicKey,sign } from 'node:crypto';

const hosts=['fcm.googleapis.com','updates.push.services.mozilla.com','push.services.mozilla.com','web.push.apple.com'];
export function validPushEndpoint(raw:string){
  try{
    const url=new URL(raw);
    return url.protocol==='https:'&&!url.port&&!url.username&&!url.password&&!url.hash&&url.pathname.length>1&&
      (hosts.includes(url.hostname)||/^[a-z0-9-]+\.notify\.windows\.com$/.test(url.hostname)||
       /^[a-z0-9-]+\.web\.push\.apple\.com$/.test(url.hostname));
  }catch{return false;}
}
function pushKeys(){
  const secret=process.env.MARS_PUSH_PRIVATE_JWK;
  const subject=process.env.MARS_PUSH_SUBJECT;
  if(!secret||!subject||!/^(https:\/\/|mailto:)/.test(subject))return null;
  try{
    const key=createPrivateKey({key:JSON.parse(secret),format:'jwk'});
    const {x,y}=createPublicKey(key).export({format:'jwk'});
    if(!x||!y||key.asymmetricKeyDetails?.namedCurve!=='prime256v1')return null;
    return {key,subject,publicKey:Buffer.concat([Buffer.from([4]),Buffer.from(x,'base64url'),Buffer.from(y,'base64url')]).toString('base64url')};
  }catch{return null;}
}
export function publicPushKey(){return pushKeys()?.publicKey??null;}

export async function deliverPrivatePush(endpoint:string){
  const keys=pushKeys();
  if(!keys||!validPushEndpoint(endpoint))return 410;
  const b64=(value:object)=>Buffer.from(JSON.stringify(value)).toString('base64url');
  const unsigned=b64({typ:'JWT',alg:'ES256'})+'.'+b64({aud:new URL(endpoint).origin,
    exp:Math.floor(Date.now()/1000)+3600,sub:keys.subject});
  const token=unsigned+'.'+sign('sha256',Buffer.from(unsigned),{key:keys.key,dsaEncoding:'ieee-p1363'}).toString('base64url');
  // Send no application payload. The service worker displays a generic alert.
  const response=await fetch(endpoint,{method:'POST',redirect:'error',signal:AbortSignal.timeout(6000),
    headers:{Authorization:'vapid t='+token+', k='+keys.publicKey,TTL:'180',Urgency:'normal'}});
  return response.status;
}
