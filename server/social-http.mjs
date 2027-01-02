import process from "node:process";
import console from "node:console";
import { Buffer } from "node:buffer";
import { createServer } from "node:http";
import { createSocialStore, adminAllowed } from "./social.mjs";
const store = createSocialStore(process.env.BLOCKXY_SOCIAL_DB || ".blockxy/social.json");
const rates = new Map();
const server = createServer(async (req,res)=>{
  res.setHeader("Content-Type","application/json; charset=utf-8");
  res.setHeader("Cache-Control","no-store");
  res.setHeader("X-Content-Type-Options","nosniff");
  const send=(status,value)=>{res.writeHead(status);res.end(JSON.stringify(value));};
  try {
    if(req.method!=="POST"||req.url!=="/api/social")return send(404,{error:"Not found."});
    if(req.headers["content-type"]!=="application/json")return send(415,{error:"Expected JSON."});
    const origin=req.headers.origin;
    if(origin&&!/^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(origin))return send(403,{error:"Local origin required."});
    const now=Date.now(),key=req.socket.remoteAddress;
    const rate=rates.get(key)??{at:now,count:0};
    if(now-rate.at>=60000){rate.at=now;rate.count=0;}
    rates.set(key,rate);
    if(++rate.count>600)return send(429,{error:"Too many requests. Try again shortly."});
    const chunks=[];let size=0;
    for await(const chunk of req){size+=chunk.length;if(size>3000000){send(413,{error:"Request too large."});return;}chunks.push(chunk);}
    let body;try{body=JSON.parse(Buffer.concat(chunks).toString("utf8"));}catch{return send(400,{error:"Invalid JSON."});}
    if(!body||typeof body!=="object"||Array.isArray(body))return send(400,{error:"Invalid request."});
    if(body.input!==undefined&&(!body.input||typeof body.input!=="object"||Array.isArray(body.input)))return send(400,{error:"Invalid input."});
    if(size>24000&&body.op!=="profile-media-publish")return send(413,{error:"Request too large."});
    const token=req.headers.authorization?.replace(/^Bearer /,"");
    if(["community-admin","developer-verify","extension-review","profile-background-grant","ticket-admin-list","ticket-admin-thread","ticket-admin-reply","ticket-admin-status","ticket-admin-assign","clan-war-admin-result","clan-war-admin-cancel"].includes(body.op)){if(!adminAllowed(token,process.env.BLOCKXY_SOCIAL_ADMIN_KEY))return send(403,{error:"Administrator required."});return send(200,store.admin(body.op,body.input??{}));}
    if(body.op==="publish"){
      if(!adminAllowed(token,process.env.BLOCKXY_SOCIAL_ADMIN_KEY))return send(403,{error:"Administrator required."});
      return send(200,{id:store.publish(body.input??{})});
    }
    send(200,store.action(token,body.op,body.input??{}));
  }catch(error){send(error.status??500,{error:error.status?error.message:"Social service could not complete the request."});}
});
server.listen(8788,"127.0.0.1",()=>console.log("Blockxy social service listening on 127.0.0.1:8788"));
