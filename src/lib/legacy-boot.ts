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
  "if(!String.prototype.replaceAll){Object.defineProperty(String.prototype,'replaceAll',{value:function(a,b){var s=String(this);if(a instanceof RegExp){if(String(a.flags||'').indexOf('g')===-1){throw new TypeError('replaceAll requires a global RegExp');}return s.replace(a,b);}a=String(a);var esc=a.replace(/[.*+?^${}()|[\\]\\\\]/g,'\\\\$&');return s.replace(new RegExp(esc,'g'),typeof b==='function'?b:String(b));},writable:true,configurable:true});}",
  "if(!Object.fromEntries){Object.defineProperty(Object,'fromEntries',{value:function(it){var o={};Array.from(it).forEach(function(p){o[p[0]]=p[1];});return o;},writable:true,configurable:true});}",
  "if(typeof w.queueMicrotask!=='function'){w.queueMicrotask=function(f){Promise.resolve().then(f).catch(function(e){setTimeout(function(){throw e;},0);});};}",
  "if(typeof Promise!=='undefined'&&!Promise.allSettled){Promise.allSettled=function(it){return Promise.all(Array.from(it).map(function(p){return Promise.resolve(p).then(function(v){return {status:'fulfilled',value:v};},function(r){return {status:'rejected',reason:r};});}));};}",
  "if(!Array.prototype.flat){Object.defineProperty(Array.prototype,'flat',{value:function(d){d=d===undefined?1:Math.floor(Number(d))||0;var r=[];(function f(a,n){for(var i=0;i<a.length;i++){if(Array.isArray(a[i])&&n>0){f(a[i],n-1);}else if(i in a){r.push(a[i]);}}})(this,d);return r;},writable:true,configurable:true});}",
  "if(!Array.prototype.flatMap){Object.defineProperty(Array.prototype,'flatMap',{value:function(cb,t){return Array.prototype.map.call(this,cb,t).flat(1);},writable:true,configurable:true});}",
  "})();",
].join("");
