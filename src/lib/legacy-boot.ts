/**
 * Script ES5 eseguito in <head> prima del bundle: polyfill per Chromium datati
 * e diagnostica a schermo solo con ?debug=1. Niente arrow function, const o let.
 */
export const LEGACY_BOOT_SCRIPT = [
  "(function(){",
  "var w=window;",
  "if(typeof w.globalThis==='undefined'){try{Object.defineProperty(w,'globalThis',{value:w,writable:true,configurable:true});}catch(e){w.globalThis=w;}}",
  "if(w.location.search.indexOf('debug=1')!==-1){",
  "var show=function(m,s){try{var b=document.getElementById('st-debug');if(!b){b=document.createElement('pre');b.id='st-debug';b.setAttribute('style','position:fixed;top:0;left:0;right:0;z-index:2147483647;margin:0;padding:8px;max-height:50vh;overflow:auto;background:#b00020;color:#fff;font:12px monospace;white-space:pre-wrap');(document.body||document.documentElement).appendChild(b);}b.textContent+=String(m)+(s?'\\n'+s:'')+'\\n\\n';}catch(e){}};",
  "w.onerror=function(m,src,l,c,e){show(m+' ('+src+':'+l+':'+c+')',e&&e.stack);};",
  "w.onunhandledrejection=function(ev){var r=ev&&ev.reason;show('Promise non gestita: '+(r&&r.message?r.message:r),r&&r.stack);};",
  "}",
  "var c=w.crypto;",
  "if(c&&!c.randomUUID){c.randomUUID=function(){var b=new Uint8Array(16);if(c.getRandomValues){c.getRandomValues(b);}else{for(var i=0;i<16;i++){b[i]=Math.floor(Math.random()*256);}}b[6]=(b[6]&15)|64;b[8]=(b[8]&63)|128;var h=[];for(var j=0;j<16;j++){h.push((b[j]+256).toString(16).slice(1));}return h.slice(0,4).join('')+'-'+h.slice(4,6).join('')+'-'+h.slice(6,8).join('')+'-'+h.slice(8,10).join('')+'-'+h.slice(10).join('');};}",
  "if(typeof w.structuredClone!=='function'){w.structuredClone=function(v){return v===undefined?v:JSON.parse(JSON.stringify(v));};}",
  "var at=function(n){n=Math.trunc?Math.trunc(n)||0:(n|0);if(n<0){n+=this.length;}if(n<0||n>=this.length){return undefined;}return this[n];};",
  "if(!Array.prototype.at){Object.defineProperty(Array.prototype,'at',{value:at,writable:true,configurable:true});}",
  "if(!String.prototype.at){Object.defineProperty(String.prototype,'at',{value:function(n){var r=at.call(String(this),n);return r;},writable:true,configurable:true});}",
  "if(!Object.hasOwn){Object.defineProperty(Object,'hasOwn',{value:function(o,k){return Object.prototype.hasOwnProperty.call(o,k);},writable:true,configurable:true});}",
  "if(typeof w.ResizeObserver==='undefined'){w.ResizeObserver=function(){};w.ResizeObserver.prototype.observe=function(){};w.ResizeObserver.prototype.unobserve=function(){};w.ResizeObserver.prototype.disconnect=function(){};}",
  "})();",
].join("");
