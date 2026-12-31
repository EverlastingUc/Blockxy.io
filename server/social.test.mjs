import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, rmSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createSocialStore, adminAllowed } from "./social.mjs";

function fixture(t) {
  const dir=mkdtempSync(join(tmpdir(),"blockxy-social-")),file=join(dir,"db.json");
  t.after(()=>rmSync(dir,{recursive:true,force:true}));
  let time=100000;
  const store=createSocialStore(file,()=>time);
  const a="a".repeat(64),b="b".repeat(64),c="c".repeat(64);
  const call=(token,op,input)=>store.action(token,op,input);
  const alice=call(a,"connect",{name:"Alice"}),bob=call(b,"connect",{name:"Bob"}),carol=call(c,"connect",{name:"Carol"});
  return {store,call,a,b,c,alice,bob,carol,file,advance:()=>time+=46000};
}
test("device keys, stable mixed UID, unique usernames and private credentials",t=>{
  const {call,a,b,alice,file}=fixture(t);
  assert.match(alice.id,/^(?=.*[A-Z])(?=.*[a-z])(?=.*\d)(?=.*[!_~-]).{15}$/);
  assert.throws(()=>call(b,"connect",{name:"ALICE"}),/taken/);
  assert.throws(()=>call("bad","state"),/Connect/);
  assert.equal(call(a,"connect",{name:"Alice2"}).id,alice.id);
  assert.equal(call(a,"state").me.address,alice.address);
  assert.ok(!readFileSync(file,"utf8").includes(a));
});
test("incoming and outgoing are distinct; only recipient accepts; block prevents contact",t=>{
  const {call,a,b,c,alice,bob,advance}=fixture(t);
  call(a,"request",{target:bob.id});
  const r=call(a,"state").relations[0];
  assert.equal(r.incoming,false);assert.equal(call(b,"state").relations[0].incoming,true);
  assert.throws(()=>call(b,"request",{target:alice.id}),/already/);
  assert.throws(()=>call(a,"accept",{id:r.id}),/unavailable/);
  assert.throws(()=>call(c,"accept",{id:r.id}),/unavailable/);
  call(b,"accept",{id:r.id});
  assert.equal(call(a,"state").relations[0].status,"accepted");
  assert.equal(call(a,"state").notices.length,0);
  advance();assert.equal(call(a,"state").relations[0].user.presence,"offline");
  call(b,"block",{target:alice.id});assert.equal(call(a,"state").relations.length,0);
  assert.throws(()=>call(a,"request",{target:bob.id}),/unavailable/);
  assert.throws(()=>call(a,"send",{to:"Bob",subject:"Hi",body:"Test"}),/unavailable/);
  call(b,"unblock",{target:alice.id});call(a,"request",{target:bob.id});
  const r2=call(a,"state").relations[0];call(a,"cancel",{id:r2.id});assert.equal(call(b,"state").relations.length,0);
});
test("private threaded mailbox, per-user trash/read, draft persistence and restart",t=>{
  const {call,a,b,c,bob,file}=fixture(t);
  call(a,"draft",{to:bob.address,subject:"Hello",body:"Draft"});
  const draft=call(a,"state").drafts[0];
  call(a,"send",{...draft,draftId:draft.id});
  assert.equal(call(a,"state").drafts.length,0);
  const t0=call(b,"state").threads[0];
  assert.equal(t0.unread,true);assert.equal(t0.incoming,true);
  assert.equal(call(c,"state").threads.length,0);
  assert.throws(()=>call(c,"thread",{id:t0.id}),/not found/);
  assert.throws(()=>call(c,"trash",{id:t0.id}),/unavailable/);
  call(b,"read",{id:t0.id});call(b,"reply",{id:t0.id,body:"Reply"});
  assert.equal(call(a,"state").threads[0].unread,true);
  call(b,"trash",{id:t0.id});assert.equal(call(a,"state").threads[0].trash,false);
  call(b,"restore",{id:t0.id});
  assert.equal(createSocialStore(file).action(a,"thread",{id:t0.id}).messages.length,2);
});
test("targeted notices and official announcements have independent read state",t=>{
  const {store,call,a,b,alice}=fixture(t);
  const id=store.publish({type:"announcement",title:"Update",body:"Available"});
  store.publish({type:"account",title:"Private",body:"Only you",to:alice.id});
  assert.equal(call(a,"state").notices.length,2);
  assert.equal(call(b,"state").notices.length,1);
  call(a,"notice-read",{id});assert.equal(call(a,"state").notices.find(n=>n.id===id).unread,false);
  assert.equal(call(b,"state").notices[0].unread,true);
  call(a,"notices-read");assert.ok(call(a,"state").notices.every(n=>!n.unread));
  assert.equal(adminAllowed("x","x"),false);assert.equal(adminAllowed("a".repeat(32),"a".repeat(32)),true);
});
test("friend privacy preference rejects new requests and can be enabled again",t=>{
  const {call,a,b,bob}=fixture(t);
  call(b,"friend-preference",{allowFriendRequests:false});
  assert.throws(()=>call(a,"request",{target:bob.id}),/not accepting/);
  assert.equal(call(b,"state").relations.length,0);
  call(b,"friend-preference",{allowFriendRequests:true});
  call(a,"request",{target:bob.id});
  assert.equal(call(b,"state").relations.length,1);
});
test("profile visitors are real, private to owner, deduplicated, and respect blocking",t=>{
  const {call,a,b,c,alice,bob,file,advance}=fixture(t);
  assert.equal(call(a,"profile-view",{target:bob.id}).name,"Bob");
  call(a,"profile-view",{target:bob.id});
  call(b,"profile-view",{target:bob.id});
  assert.equal(call(b,"profile-visitors").length,1);
  assert.equal(call(b,"profile-visitors")[0].count,1);
  assert.equal(call(b,"profile-visitors")[0].user.id,alice.id);
  assert.equal(call(c,"profile-visitors").length,0);
  advance();advance();call(a,"profile-view",{target:bob.id});
  assert.equal(createSocialStore(file).action(b,"profile-visitors")[0].count,2);
  call(b,"block",{target:alice.id});
  assert.equal(call(b,"profile-visitors").length,0);
  assert.throws(()=>call(a,"profile-view",{target:bob.id}),/unavailable/);
});
