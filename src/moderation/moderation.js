'use strict';
const crypto=require('node:crypto');
function createModeration({getDb,now=()=>Date.now()}){
 const db=()=>getDb(),T=()=>db().tables;
 const rows=n=>T()[n]||(T()[n]=[]),active=(n,sid,uid)=>rows(n).find(x=>x.serverId===sid&&x.userId===uid&&(!x.until||x.until>now()));
 const clip=(x,n)=>String(x||'').trim().slice(0,n);
 function warn(actor,sid,uid,reason){const x={id:crypto.randomUUID(),serverId:sid,userId:uid,by:actor,reason:clip(reason,500),at:now()};rows('warnings').push(x);return x}
 function timeout(actor,sid,uid,minutes,reason){const m=Math.max(1,Math.min(40320,Number(minutes)||0));if(!m)return null;const x={id:crypto.randomUUID(),serverId:sid,userId:uid,by:actor,reason:clip(reason,500),at:now(),until:now()+m*60000};rows('timeouts').push(x);return x}
 function ban(actor,sid,uid,reason,until=0){const x={id:crypto.randomUUID(),serverId:sid,userId:uid,by:actor,reason:clip(reason,500),at:now(),until:Number(until)||0};rows('bans').push(x);return x}
 function unban(sid,uid){T().bans=rows('bans').filter(x=>!(x.serverId===sid&&x.userId===uid));}
 function report(actor,sid,targetType,targetId,reason){const x={id:crypto.randomUUID(),serverId:sid,by:actor,targetType:clip(targetType,20),targetId:clip(targetId,80),reason:clip(reason,1000),at:now(),state:'open'};rows('reports').push(x);return x}
 function setSettings(sid,input){let x=rows('community_settings').find(v=>v.serverId===sid);if(!x){x={serverId:sid};rows('community_settings').push(x)}x.raid={enabled:!!input.enabled,minAccountMinutes:Math.max(0,Math.min(1440,Number(input.minAccountMinutes)||0)),joinLimit:Math.max(2,Math.min(100,Number(input.joinLimit)||10)),windowMinutes:Math.max(1,Math.min(60,Number(input.windowMinutes)||5))};return x.raid}
 function raidAllows(sid,uid){const c=rows('community_settings').find(x=>x.serverId===sid)?.raid;if(!c?.enabled)return{ok:true};const u=db().users.find(x=>x.id===uid);if(u?.createdAt&&now()-u.createdAt<c.minAccountMinutes*60000)return{ok:false,reason:'Das Konto ist für diesen Server noch zu neu.'};const joins=Object.values(db().servers.find(x=>x.id===sid)?.members||{}).filter(m=>m.joinedAt&&now()-m.joinedAt<c.windowMinutes*60000).length;return joins>=c.joinLimit?{ok:false,reason:'Der Server nimmt gerade vorübergehend keine weiteren Mitglieder auf.'}:{ok:true}}
 return{warn,timeout,ban,unban,report,setSettings,raidAllows,isTimedOut:(sid,uid)=>!!active('timeouts',sid,uid),isBanned:(sid,uid)=>!!active('bans',sid,uid),list:n=>rows(n)};
}
module.exports={createModeration};
