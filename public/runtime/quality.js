(()=>{'use strict';
const device=navigator.deviceMemory||4,cores=navigator.hardwareConcurrency||4,saveData=Boolean(navigator.connection?.saveData);
const canvas=document.createElement('canvas'),gl=canvas.getContext('webgl2',{failIfMajorPerformanceCaveat:true})||canvas.getContext('webgl');
const profiles={
 low:{id:'low',targetFps:30,maxDpr:1,shadowMap:512,foliageDensity:.35,postProcessing:false,textureTier:1},
 medium:{id:'medium',targetFps:45,maxDpr:1.35,shadowMap:1024,foliageDensity:.65,postProcessing:false,textureTier:2},
 high:{id:'high',targetFps:60,maxDpr:2,shadowMap:2048,foliageDensity:1,postProcessing:true,textureTier:4}
};
let tier=saveData||device<=2||cores<=4||!gl?'low':device<=4||cores<=6?'medium':'high';
let preferred='auto',slowWindows=0,goodWindows=0,samples=0,total=0,last=performance.now(),windowStart=last;
const listeners=new Set();
const clone=()=>({...profiles[tier]});
function emit(reason){const value={...clone(),reason,preferred,deviceMemory:device,hardwareConcurrency:cores,webgl:Boolean(gl)};for(const fn of listeners){try{fn(value)}catch(error){console.error(error)}}window.dispatchEvent(new CustomEvent('tm:qualitychange',{detail:value}))}
function choose(next,reason){if(!profiles[next]||next===tier)return;tier=next;emit(reason)}
function setPreferred(value){if(!['auto','low','medium','high'].includes(value))throw new TypeError('Unknown quality profile');preferred=value;if(value==='auto'){slowWindows=0;goodWindows=0}else choose(value,'manual');emit('preference')}
function measure(now){
 const delta=now-last;last=now;if(delta>0&&delta<1000){total+=delta;samples++}
 if(now-windowStart>=3000){
  const fps=samples?1000/(total/samples):60;
  const target=profiles[tier].targetFps;
  if(preferred==='auto'){
   if(fps<target*.72){slowWindows++;goodWindows=0}else if(fps>target*.94){goodWindows++;slowWindows=0}else{slowWindows=0;goodWindows=0}
   if(slowWindows>=2){choose(tier==='high'?'medium':'low','frame-budget');slowWindows=0}
   else if(goodWindows>=6){if(tier==='low'&&device>2&&cores>4)choose('medium','headroom');else if(tier==='medium'&&device>=6&&cores>=8)choose('high','headroom');goodWindows=0}
  }
  samples=0;total=0;windowStart=now;
 }
 requestAnimationFrame(measure);
}
const api=Object.freeze({getProfile:clone,getTier:()=>tier,setPreferred,subscribe(fn){if(typeof fn!=='function')throw new TypeError('Listener must be a function');listeners.add(fn);return()=>listeners.delete(fn)}});
Object.defineProperty(window,'THIEN_MENH_QUALITY',{value:api,writable:false,configurable:false});
emit('initial');requestAnimationFrame(measure);
})();