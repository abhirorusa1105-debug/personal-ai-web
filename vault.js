"use strict";
// Password-derived, authenticated encryption. No password or raw key is persisted.
const PersonalVault=(()=>{
 const STORAGE="personalai-web-vault-v2";
 const LEGACY="personalai-web-data-v1";
 const ITERATIONS=600000;
 const encoder=new TextEncoder(), decoder=new TextDecoder("utf-8",{fatal:true});
 const aad=encoder.encode("PersonalAI vault v2 / PBKDF2-SHA256 / AES-256-GCM");
 const available=()=>!!globalThis.isSecureContext&&!!globalThis.crypto?.subtle;
 function b64(bytes){let s="";for(let i=0;i<bytes.length;i+=8192)s+=String.fromCharCode(...bytes.subarray(i,i+8192));return btoa(s);}
 function unb64(s){if(typeof s!=="string"||s.length>24*1024*1024)throw Error("Invalid vault.");return Uint8Array.from(atob(s),c=>c.charCodeAt(0));}
 function parse(raw){
  const r=typeof raw==="string"?JSON.parse(raw):raw;
  if(!r||r.format!=="personalai-vault"||r.version!==2||r.iterations!==ITERATIONS||r.algorithm!=="AES-256-GCM"||typeof r.salt!=="string"||typeof r.iv!=="string"||typeof r.ciphertext!=="string")throw Error("Unsupported encrypted backup.");
  if(unb64(r.salt).length!==16||unb64(r.iv).length!==12||unb64(r.ciphertext).length<16)throw Error("Invalid encrypted vault.");
  return r;
 }
 async function derive(password,salt){
  if(!available())throw Error("Encrypted storage requires a secure HTTPS connection.");
  if(typeof password!=="string"||password.length<1||password.length>128)throw Error("Invalid password length.");
  const material=await crypto.subtle.importKey("raw",encoder.encode(password),"PBKDF2",false,["deriveKey"]);
  return crypto.subtle.deriveKey({name:"PBKDF2",hash:"SHA-256",salt,iterations:ITERATIONS},material,{name:"AES-GCM",length:256},false,["encrypt","decrypt"]);
 }
 async function seal(key,salt,json){
  const iv=crypto.getRandomValues(new Uint8Array(12));
  const ciphertext=await crypto.subtle.encrypt({name:"AES-GCM",iv,additionalData:aad,tagLength:128},key,encoder.encode(json));
  return {format:"personalai-vault",version:2,algorithm:"AES-256-GCM",iterations:ITERATIONS,salt:b64(salt),iv:b64(iv),ciphertext:b64(new Uint8Array(ciphertext))};
 }
 async function open(raw,password){
  const record=parse(raw),salt=unb64(record.salt),key=await derive(password,salt);
  const bytes=await crypto.subtle.decrypt({name:"AES-GCM",iv:unb64(record.iv),additionalData:aad,tagLength:128},key,unb64(record.ciphertext));
  return {key,salt,data:JSON.parse(decoder.decode(bytes))};
 }
 async function create(password,json){
  if(typeof password!=="string"||password.length<12||password.length>128)throw Error("Use a password of at least 12 characters.");
  const salt=crypto.getRandomValues(new Uint8Array(16)),key=await derive(password,salt);
  const record=await seal(key,salt,json);return {key,salt,record};
 }
 function read(){return localStorage.getItem(STORAGE);}
 function legacy(){return localStorage.getItem(LEGACY);}
 function commit(expected,record){
  // Synchronous compare/write prevents most accidental stale-tab overwrites.
  if(read()!==expected)throw Error("This vault changed in another tab. Lock and reopen it.");
  const serialized=JSON.stringify(record);localStorage.setItem(STORAGE,serialized);
  if(read()!==serialized)throw Error("Could not verify encrypted storage.");
  return serialized;
 }
 function removeLegacy(){localStorage.removeItem(LEGACY);if(legacy()!==null)throw Error("Old unencrypted data could not be removed.");}
 function reset(){localStorage.removeItem(LEGACY);localStorage.removeItem(STORAGE);}
 return Object.freeze({STORAGE,LEGACY,available,parse,create,open,seal,read,legacy,commit,removeLegacy,reset});
})();
