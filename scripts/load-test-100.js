import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

const base=(process.env.BETA_LOAD_TEST_URL||'http://127.0.0.1:8787').replace(/\/+$/,'');
const vus=Math.max(1,Math.min(100,Number.parseInt(process.env.BETA_LOAD_TEST_VUS||'100',10)||100));
const rounds=Math.max(1,Math.min(20,Number.parseInt(process.env.BETA_LOAD_TEST_ROUNDS||'5',10)||5));
let cookies=[];
if(process.env.BETA_LOAD_TEST_COOKIES_FILE){
  const file=resolve(process.env.BETA_LOAD_TEST_COOKIES_FILE);
  cookies=JSON.parse(readFileSync(file,'utf8'));
  if(!Array.isArray(cookies)||cookies.length<vus||cookies.slice(0,vus).some(x=>typeof x!=='string'||!x.includes('=')))throw new Error('Cookie file must contain one distinct session cookie string for every virtual user.');
  if(new Set(cookies.slice(0,vus)).size!==vus)throw new Error('Each virtual user must have a different session cookie.');
}
const samples=[],errors=[];
async function request(path,cookie){
  const start=performance.now();
  const response=await fetch(base+path,{headers:cookie?{Cookie:cookie}:undefined,signal:AbortSignal.timeout(10000),cache:'no-store'});
  const ms=performance.now()-start;samples.push(ms);
  if(!response.ok){errors.push({path,status:response.status});return}
  await response.arrayBuffer();
}
await Promise.all(Array.from({length:vus},async(_,user)=>{
  for(let round=0;round<rounds;round++){
    await Promise.all([
      request('/api/health'),
      request('/api/beta/status'),
      ...(cookies.length?[request('/api/characters',cookies[user])]:[])
    ]);
  }
}));
samples.sort((a,b)=>a-b);
const percentile=p=>samples.length?samples[Math.min(samples.length-1,Math.ceil(samples.length*p)-1)]:0;
const result={target:base,virtualUsers:vus,rounds,requests:samples.length,authenticatedUsers:Math.min(cookies.length,vus),mode:cookies.length?'authenticated-read-only':'public-health-only',errors:errors.length,p50Ms:Number(percentile(.5).toFixed(1)),p95Ms:Number(percentile(.95).toFixed(1)),maxMs:Number((samples.at(-1)||0).toFixed(1))};
process.stdout.write(JSON.stringify(result,null,2)+'\n');
if(errors.length)process.exitCode=1;
