/* Session-scoped conversation, independent of report URL; all rendering remains text-only. */
(function(root){
 'use strict';
 const prefix='sb-assistant-v2:',ttl=2*60*60*1000;
 function create(storage,id,clock=Date.now){
  const key=prefix+id;
  function clear(){try{storage.removeItem(key);}catch(_){}}
  function load(){try{
   const raw=storage.getItem(key);if(!raw)return null;const value=JSON.parse(raw);
   if(value.version!==2||!Number.isFinite(value.savedAt)||clock()-value.savedAt>ttl||value.savedAt>clock()+60000||!Array.isArray(value.messages)){clear();return null;}
   return {...value,messages:value.messages.filter(m=>m&&['user','assistant'].includes(m.role)&&typeof m.text==='string').slice(-24)};
  }catch(_){clear();return null;}}
  function save(value){try{
   // Remove remnants of another login in this tab; never mix identities or entities.
   for(let i=storage.length-1;i>=0;i--){const k=storage.key(i);if(k?.startsWith(prefix)&&k!==key)storage.removeItem(k);}
   const next={...value,version:2,savedAt:clock(),messages:(value.messages||[]).slice(-24)};
   while(JSON.stringify(next).length>450000&&next.messages.length>2)next.messages.shift();
   storage.setItem(key,JSON.stringify(next));return true;
  }catch(_){return false;}}
  return {load,save,clear};
 }
 root.SBAssistantSession={create};
})(typeof window==='undefined'?globalThis:window);
