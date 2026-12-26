import test from 'node:test';
import assert from 'node:assert/strict';
import { spawn, spawnSync } from 'node:child_process';
import { createServer } from 'node:net';
import { mkdtempSync, rmSync, readFileSync, writeFileSync, readdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createHash, randomBytes } from 'node:crypto';
import Database from 'better-sqlite3';

const root = new URL('..', import.meta.url).pathname;
const temp = mkdtempSync(join(tmpdir(), 'tm-v7-test-'));
const database = join(temp, 'players.sqlite');
const probe = createServer();
await new Promise(resolve => probe.listen(0, '127.0.0.1', resolve));
const port = probe.address().port;
await new Promise(resolve => probe.close(resolve));
const origin = 'http://127.0.0.1:' + port;
const child = spawn(process.execPath, ['server.js'], {
  cwd: root,
  env: { ...process.env, NODE_ENV:'test', HOST:'127.0.0.1', PORT:String(port), DB_FILE:database, CORS_ORIGINS:origin, TRUST_PROXY_HOPS:'0', BETA_MAX_PLAYERS:'2' },
  stdio:['ignore','pipe','pipe']
});
let output = '';
child.stdout.on('data', b => output += b.toString());
child.stderr.on('data', b => output += b.toString());
const sleep = ms => new Promise(resolve => setTimeout(resolve, ms));
async function waitReady() {
  for (let i=0;i<100;i++) {
    try { const r=await fetch(origin+'/api/health'); if(r.ok)return; } catch {}
    if(child.exitCode!==null)break;
    await sleep(100);
  }
  throw new Error('server startup failed: '+output);
}
async function stopChild() {
  const isRunning = () => child.exitCode === null && child.signalCode === null;
  if (isRunning()) child.kill('SIGTERM');
  if (isRunning()) {
    await Promise.race([
      new Promise(resolve => child.once('exit', resolve)),
      sleep(2500)
    ]);
  }
  if (isRunning()) {
    child.kill('SIGKILL');
    await Promise.race([
      new Promise(resolve => child.once('exit', resolve)),
      sleep(500)
    ]);
  }
  rmSync(temp,{recursive:true,force:true});
}
try {
  await waitReady();
} catch (error) {
  await stopChild();
  throw error;
}
async function api(path, options={}) {
  const headers={Origin:options.origin||origin};
  if(options.body!==undefined)headers['Content-Type']='application/json';
  if(options.cookie)headers.Cookie=options.cookie;
  if(options.csrf)headers['X-CSRF-Token']=options.csrf;
  if(options.authorization)headers.Authorization=options.authorization;
  const response=await fetch(origin+path,{method:options.method||'GET',headers,body:options.body===undefined?undefined:JSON.stringify(options.body),redirect:'manual'});
  return {status:response.status,json:await response.json().catch(()=>({})),setCookie:response.headers.get('set-cookie'),location:response.headers.get('location')};
}
const character = name => ({
  name,gender:'male',hair:'long',hairColor:'#111925',robeColor:'#173d4c',trimColor:'#c8a45c',skinTone:'#d9b18d',
  bodyBuild:'athletic',faceShape:'sharp',outfit:'battle',motionStyle:'heavy'
});
test('sessions, CSRF, account isolation, server reward and one-time loot', async t => {
  t.after(stopChild);
  // Portal checks share this live server; keep them before the test teardown.
  const page=await fetch(origin+'/',{headers:{Origin:origin}});
  assert.equal(page.status,200);
  const html=await page.text();
  const versionResponse=await fetch(origin+'/api/version');
  assert.equal(versionResponse.status,200);
  assert.equal(typeof (await versionResponse.json()).version,'string');
  assert.ok(html.includes('/runtime/update-notice.js'));
  assert.match(html,/<canvas id="sky"/);
  assert.match(html,/<script nonce="[^"]+" defer src="\/runtime\/v7-patcher\.js"><\/script>/);
  assert.match(html,/<script nonce="[^"]+" defer src="\/portal\.js"><\/script>/);
  const nonce=page.headers.get('content-security-policy')?.match(/script-src[^;]*'nonce-([^']+)'/)?.[1];
  assert.ok(nonce,'CSP nonce must be present on the landing document');
  assert.match(page.headers.get('content-security-policy')||'',/connect-src[^;]*ws:/,'CSP must allow the development WebSocket endpoint');
  const script=await fetch(origin+'/portal.js');
  assert.equal(script.status,200);
  const source=await script.text();
  assert.match(source,/function canvasScene/);
  assert.match(source,/api\/auth\/login/);
  assert.match(source,/api\/auth\/register/);
  assert.match(source,/DecompressionStream\('gzip'\)/);
  assert.match(source,/runtime\/quality\.js/);
  assert.match(source,/runtime\/world-stream\.js/);
  assert.match(source,/runtime\/mmo-client\.js/);
  assert.match(source,/runtime\/renderer-bridge\.js/);
  assert.match(source,/runtime\/content-hud\.js/);
  assert.match(source,/THIEN_MENH_PATCH_V7_SOURCE/);
  const sw=await fetch(origin+'/sw.js');
  assert.match(await sw.text(),/thien-menh-static-v12-auto-update/);
  const betaInitial=await api('/api/beta/status');
  assert.deepEqual(betaInitial.json,{capacity:2,registered:0,remaining:2,full:false});
  const a=await api('/api/auth/register',{method:'POST',body:{username:'alpha_test',password:'A-long-passphrase-2026'}});
  assert.equal(a.status,201);
  assert.match(a.setCookie,/HttpOnly/i);
  assert.match(a.setCookie,/SameSite=Lax/i);
  assert.equal(a.json.token,undefined);
  assert.equal(a.json.user.role,'user');
  const cookieA=a.setCookie.split(';')[0];
  // Cross-origin login uses a first-party HTTPS redirect, PKCE and a single-use code.
  const verifier=randomBytes(32).toString('base64url');
  const bridgeState=randomBytes(32).toString('base64url');
  const challenge=createHash('sha256').update(verifier).digest('base64url');
  const bridgeQuery=new URLSearchParams({redirect_uri:origin,state:bridgeState,code_challenge:challenge,mode:'login'});
  const loginBridge=await fetch(origin+'/auth/bridge?'+bridgeQuery.toString(),{redirect:'manual'});
  assert.equal(loginBridge.status,200);
  assert.match(await loginBridge.text(),/id="auth-form"/);
  const bridgePage=await fetch(origin+'/auth/bridge?'+bridgeQuery.toString(),{headers:{Cookie:cookieA},redirect:'manual'});
  assert.equal(bridgePage.status,303);
  const returned=new URL(bridgePage.headers.get('location'));
  const fragment=new URLSearchParams(returned.hash.slice(1));
  assert.equal(fragment.get('tm_state'),bridgeState);
  const code=fragment.get('tm_auth_code');
  assert.ok(code);
  const denied=await api('/api/auth/bridge/exchange',{method:'POST',origin:'https://attacker.example',body:{code,verifier}});
  assert.equal(denied.status,403,'PKCE exchange must be bound to the allowlisted website Origin');
  const exchanged=await api('/api/auth/bridge/exchange',{method:'POST',body:{code,verifier}});
  assert.equal(exchanged.status,200);
  assert.equal(typeof exchanged.json.accessToken,'string');
  assert.equal(exchanged.json.accessToken.length,64);
  const bearer='Bearer '+exchanged.json.accessToken;
  assert.equal((await api('/api/auth/me',{authorization:bearer})).status,200);
  const bridgeCharacter=await api('/api/characters',{method:'POST',authorization:bearer,body:character('PKCE bearer session')});
  assert.equal(bridgeCharacter.status,201,'explicit bearer auth must not depend on third-party cookies or CSRF cookies');
  const bridgeReplay=await api('/api/auth/bridge/exchange',{method:'POST',body:{code,verifier}});
  assert.equal(bridgeReplay.status,401,'bridge codes must be single-use');
  const csrfA=(await api('/api/auth/csrf',{cookie:cookieA})).json.csrfToken;
  assert.ok(csrfA);
  const noCsrf=await api('/api/characters',{method:'POST',cookie:cookieA,body:character('No CSRF')});
  assert.equal(noCsrf.status,403);
  const charA=await api('/api/characters',{method:'POST',cookie:cookieA,csrf:csrfA,body:character('Thiên Mệnh')});
  assert.equal(charA.status,201);
  const idA=charA.json.character.id;
  const b=await api('/api/auth/register',{method:'POST',body:{username:'beta_test',password:'Another-long-pass-2026'}});
  assert.equal(b.status,201);
  const full=await api('/api/auth/register',{method:'POST',body:{username:'third_test',password:'Yet-another-long-pass-2026'}});
  assert.equal(full.status,429);assert.equal(full.json.code,'BETA_FULL');
  const betaFull=await api('/api/beta/status');assert.equal(betaFull.json.registered,2);assert.equal(betaFull.json.remaining,0);assert.equal(betaFull.json.full,true);
  const cookieB=b.setCookie.split(';')[0];
  const csrfB=(await api('/api/auth/csrf',{cookie:cookieB})).json.csrfToken;
  const charB=await api('/api/characters',{method:'POST',cookie:cookieB,csrf:csrfB,body:character('Nguyệt Ly')});
  assert.equal(charB.status,201);
  assert.equal((await api('/api/game/state?characterId='+idA,{cookie:cookieB})).status,404);
  assert.equal((await api('/api/characters/'+idA,{method:'PUT',cookie:cookieB,csrf:csrfB,body:character('Hijack')})).status,404);
  assert.equal((await api('/api/characters/'+idA,{method:'DELETE',cookie:cookieB,csrf:csrfB})).status,404);
  const forged=await api('/api/game/enemies/wolf/defeat',{method:'POST',cookie:cookieA,csrf:csrfA,body:{characterId:idA,xp:999999,rarity:'legendary'}});
  assert.equal(forged.status,410);
  const unknown=await api('/api/game/encounters',{method:'POST',cookie:cookieA,csrf:csrfA,body:{characterId:idA,enemyId:'fake-dragon'}});
  assert.equal(unknown.status,400);
  const started=await api('/api/game/encounters',{method:'POST',cookie:cookieA,csrf:csrfA,body:{characterId:idA,enemyId:'wolf'}});
  assert.equal(started.status,201);
  const foreignEncounter=await api('/api/game/encounters/'+started.json.encounter.id,{cookie:cookieB});
  assert.equal(foreignEncounter.status,404);
  let encounter=started.json.encounter;
  const forgedAction=await api('/api/game/encounters/'+encounter.id+'/action',{method:'POST',cookie:cookieA,csrf:csrfA,body:{sequence:1,type:'attack',damage:999999}});
  assert.equal(forgedAction.status,400);
  const accountSecurity=await api('/api/account/security',{cookie:cookieA});
  assert.ok(accountSecurity.json.events.some(e=>e.signal==='invalid_combat_payload'));
  const farMove=await api('/api/game/encounters/'+encounter.id+'/action',{method:'POST',cookie:cookieA,csrf:csrfA,body:{sequence:1,type:'move',x:0,z:-1,durationMs:250}});
  assert.equal(farMove.status,200);
  assert.ok(farMove.json.combatEvent.serverElapsedMs<=250);
  const replay=await api('/api/game/encounters/'+encounter.id+'/action',{method:'POST',cookie:cookieA,csrf:csrfA,body:{sequence:1,type:'move',x:0,z:-1,durationMs:250}});
  assert.equal(replay.status,409);
  assert.ok((await api('/api/account/security',{cookie:cookieA})).json.events.some(e=>e.signal==='combat_sequence_replay'));
  await sleep(130);
  const outOfRange=await api('/api/game/encounters/'+encounter.id+'/action',{method:'POST',cookie:cookieA,csrf:csrfA,body:{sequence:2,type:'attack'}});
  assert.equal(outOfRange.status,409);
  const returnMove=await api('/api/game/encounters/'+encounter.id+'/action',{method:'POST',cookie:cookieA,csrf:csrfA,body:{sequence:2,type:'move',x:0,z:1,durationMs:250}});
  assert.equal(returnMove.status,200);
  encounter=returnMove.json.encounter;
  let combatResult;
  for(let i=0;i<20&&encounter.status==='active';i++){
    await sleep(470);
    combatResult=await api('/api/game/encounters/'+encounter.id+'/action',{method:'POST',cookie:cookieA,csrf:csrfA,body:{sequence:encounter.sequence+1,type:'attack'}});
    assert.equal(combatResult.status,200,JSON.stringify(combatResult.json));
    encounter=combatResult.json.encounter;
  }
  assert.equal(encounter.status,'victory');
  assert.equal(combatResult.json.state.xp,35);
  assert.equal(combatResult.json.state.realm,1);
  assert.ok(combatResult.json.drop.id);
  const claimed=await api('/api/game/loot/'+combatResult.json.drop.id+'/claim',{method:'POST',cookie:cookieA,csrf:csrfA,body:{characterId:idA}});
  assert.equal(claimed.status,200);
  assert.equal(claimed.json.state.inventory.length,1);

  assert.ok(combatResult.json.state.spiritStones >= 30,'server grants spirit stones for a verified victory');
  const catalog=await api('/api/game/shop/catalog?characterId='+idA,{cookie:cookieA});
  assert.equal(catalog.status,200);
  assert.equal(catalog.json.balance,30);
  assert.ok(catalog.json.items.some(x=>x.id==='sword_linh_van'&&x.price===20));
  const purchaseBody={characterId:idA,itemId:'sword_linh_van',requestId:'00000000-0000-4000-8000-000000000001'};
  const purchased=await api('/api/game/shop/purchase',{method:'POST',cookie:cookieA,csrf:csrfA,body:purchaseBody});
  assert.equal(purchased.status,200,JSON.stringify(purchased.json));
  assert.equal(purchased.json.balance,10);
  assert.equal(purchased.json.item.templateId,'sword_linh_van');
  const replayPurchase=await api('/api/game/shop/purchase',{method:'POST',cookie:cookieA,csrf:csrfA,body:purchaseBody});
  assert.equal(replayPurchase.status,200);
  assert.equal(replayPurchase.json.replayed,true);
  assert.equal(replayPurchase.json.balance,10,'idempotent retry must not debit twice');
  const reusedKey=await api('/api/game/shop/purchase',{method:'POST',cookie:cookieA,csrf:csrfA,body:{...purchaseBody,itemId:'armor_thanh_van'}});
  assert.equal(reusedKey.status,409);
  const insufficient=await api('/api/game/shop/purchase',{method:'POST',cookie:cookieA,csrf:csrfA,body:{characterId:idA,itemId:'armor_thanh_van',requestId:'00000000-0000-4000-8000-000000000002'}});
  assert.equal(insufficient.status,409);
  assert.equal(insufficient.json.balance,10);
  const foreignShop=await api('/api/game/shop/purchase',{method:'POST',cookie:cookieB,csrf:csrfB,body:{characterId:idA,itemId:'sword_linh_van',requestId:'00000000-0000-4000-8000-000000000003'}});
  assert.equal(foreignShop.status,404);

  const duplicate=await api('/api/game/loot/'+combatResult.json.drop.id+'/claim',{method:'POST',cookie:cookieA,csrf:csrfA,body:{characterId:idA}});
  assert.equal(duplicate.status,404);
  const item=claimed.json.item;
  const wrongSlot=await api('/api/game/equipment',{method:'POST',cookie:cookieA,csrf:csrfA,body:{characterId:idA,itemId:item.id,slot:item.slot==='weapon'?'armor':'weapon'}});
  assert.equal(wrongSlot.status,400);
  const equip=await api('/api/game/equipment',{method:'POST',cookie:cookieA,csrf:csrfA,body:{characterId:idA,itemId:item.id,slot:item.slot}});
  assert.equal(equip.status,200);
  const sameIpReads=await Promise.all([
    ...Array.from({length:20},()=>api('/api/game/state?characterId='+idA,{cookie:cookieA})),
    ...Array.from({length:30},()=>api('/api/game/state?characterId='+charB.json.character.id,{cookie:cookieB}))
  ]);
  assert.ok(sameIpReads.every(x=>x.status===200),'per-account game quotas must not combine users sharing an IP');
  assert.equal((await api('/api/admin/metrics',{cookie:cookieB})).status,403);
  assert.equal((await api('/api/admin/anti-cheat',{cookie:cookieB})).status,403);
  assert.equal((await api('/api/characters/'+idA,{method:'DELETE',cookie:cookieA,csrf:csrfA})).status,200,'character deletion must cascade through inventory and shop ledger safely');
  assert.equal((await api('/api/auth/logout',{method:'POST',cookie:cookieA,csrf:csrfA})).status,200);
  assert.equal((await api('/api/auth/me',{cookie:cookieA})).status,401);
  assert.equal((await api('/api/auth/me',{authorization:bearer})).status,401,'revoking the parent session must revoke all issued access tokens');
});

test('encrypted backup restores and rejects tampering', async t => {
  const dir=mkdtempSync(join(tmpdir(),'tm-backup-test-'));
  t.after(()=>rmSync(dir,{recursive:true,force:true}));
  const source=join(dir,'source.sqlite'),target=join(dir,'target.sqlite'),backups=join(dir,'backups');
  const db=new Database(source);
  db.exec('CREATE TABLE private_data(value TEXT NOT NULL)');
  db.prepare('INSERT INTO private_data(value) VALUES(?)').run('private-player-row');
  db.close();
  const env={...process.env,NODE_ENV:'test',DB_FILE:source,BACKUP_DIR:backups,BACKUP_ENCRYPTION_KEY:'b'.repeat(64)};
  const made=spawnSync(process.execPath,['scripts/backup.js'],{cwd:root,env,encoding:'utf8'});
  assert.equal(made.status,0,made.stderr||made.stdout);
  const file=join(backups,readdirSync(backups).find(x=>x.endsWith('.tmbackup')));
  assert.equal(readFileSync(file).subarray(0,5).toString(),'TMBK1');
  const restored=spawnSync(process.execPath,['scripts/restore.js',file],{cwd:root,env:{...env,DB_FILE:target},encoding:'utf8'});
  assert.equal(restored.status,0,restored.stderr||restored.stdout);
  const check=new Database(target,{readonly:true});
  assert.equal(check.prepare('SELECT value FROM private_data').get().value,'private-player-row');
  check.close();
  const bytes=Buffer.from(readFileSync(file));bytes[bytes.length-1]^=1;
  const tampered=join(backups,'tampered.tmbackup');writeFileSync(tampered,bytes,{mode:0o600});
  const rejected=spawnSync(process.execPath,['scripts/restore.js',tampered],{cwd:root,env:{...env,DB_FILE:target},encoding:'utf8'});
  assert.notEqual(rejected.status,0);
  const after=new Database(target,{readonly:true});
  assert.equal(after.prepare('SELECT value FROM private_data').get().value,'private-player-row');
  after.close();
});


test('safe self-heal validates integrity before cleanup and removes only expired rows', async t => {
  const dir=mkdtempSync(join(tmpdir(),'tm-self-heal-test-'));
  t.after(()=>rmSync(dir,{recursive:true,force:true}));
  const file=join(dir,'maintenance.sqlite'),db=new Database(file),now=Date.now();
  db.exec([
    'CREATE TABLE combat_encounters(status TEXT NOT NULL,expires_at INTEGER NOT NULL,updated_at INTEGER NOT NULL)',
    'CREATE TABLE loot_drops(expires_at INTEGER NOT NULL,claimed_at INTEGER)',
    'CREATE TABLE sessions(expires_at INTEGER NOT NULL,revoked_at INTEGER,last_seen_at INTEGER NOT NULL)',
    'CREATE TABLE anti_cheat_events(created_at INTEGER NOT NULL)',
    'CREATE TABLE anti_cheat_state(restricted_until INTEGER NOT NULL,updated_at INTEGER NOT NULL)'
  ].join(';'));
  db.prepare("INSERT INTO combat_encounters(status,expires_at,updated_at) VALUES('active',?,0)").run(now-1);
  db.prepare('INSERT INTO loot_drops(expires_at,claimed_at) VALUES(?,NULL)').run(now-1);
  db.prepare('INSERT INTO sessions(expires_at,revoked_at,last_seen_at) VALUES(?,NULL,?)').run(now-31*86400000,now-31*86400000);
  db.prepare('INSERT INTO anti_cheat_events(created_at) VALUES(?)').run(now-91*86400000);
  db.prepare('INSERT INTO anti_cheat_state(restricted_until,updated_at) VALUES(?,?)').run(now-1,now-91*86400000);
  db.close();
  const env={...process.env,DB_FILE:file,NODE_ENV:'test'};
  const checked=spawnSync(process.execPath,['scripts/self-heal.js','--check'],{cwd:root,env,encoding:'utf8'});
  assert.equal(checked.status,0,checked.stderr||checked.stdout);
  assert.match(checked.stdout,/\"mode\":\"check\"/);
  const repaired=spawnSync(process.execPath,['scripts/self-heal.js'],{cwd:root,env,encoding:'utf8'});
  assert.equal(repaired.status,0,repaired.stderr||repaired.stdout);
  const after=new Database(file,{readonly:true});
  assert.equal(after.prepare("SELECT COUNT(*) AS n FROM combat_encounters WHERE status='expired'").get().n,1);
  assert.equal(after.prepare('SELECT COUNT(*) AS n FROM loot_drops').get().n,0);
  assert.equal(after.prepare('SELECT COUNT(*) AS n FROM sessions').get().n,0);
  assert.equal(after.prepare('SELECT COUNT(*) AS n FROM anti_cheat_events').get().n,0);
  assert.equal(after.prepare('SELECT COUNT(*) AS n FROM anti_cheat_state').get().n,0);
  after.close();
});
