import 'dotenv/config';
import express from 'express';
import helmet from 'helmet';
import cors from 'cors';
import { rateLimit, ipKeyGenerator } from 'express-rate-limit';
import argon2 from 'argon2';
import bcrypt from 'bcryptjs';
import Database from 'better-sqlite3';
import { z } from 'zod';
import { randomBytes, randomUUID, createHash, createHmac, timingSafeEqual } from 'node:crypto';
import { chmodSync, mkdirSync, readFileSync } from 'node:fs';
import { dirname, resolve, sep } from 'node:path';

process.umask(0o077);
const PORT = Number(process.env.PORT || 8787);
const HOST = process.env.HOST || (process.env.NODE_ENV === 'production' ? '0.0.0.0' : '127.0.0.1');
const BETA_MAX_PLAYERS = Math.max(1, Math.min(100, Number.parseInt(process.env.BETA_MAX_PLAYERS || '100', 10) || 100));
const SELF_HEAL_INTERVAL_MS = Math.max(60000, Number.parseInt(process.env.SELF_HEAL_INTERVAL_MS || '300000', 10) || 300000);
const PROD = process.env.NODE_ENV === 'production';
const TTL = 7 * 24 * 60 * 60 * 1000;
const API_ACCESS_TTL = 4 * 60 * 60 * 1000;
const AUTH_BRIDGE_CODE_TTL = 90 * 1000;
const COOKIE = PROD ? '__Host-tm_session' : 'tm_session';
const secureCookie = PROD;
const proxyHops = Number(process.env.TRUST_PROXY_HOPS || (PROD ? 1 : 0));
const origins = new Set((process.env.CORS_ORIGINS || (PROD ? '' : 'http://localhost:' + PORT)).split(',').map(x => x.trim()).filter(Boolean));
const bridgeOrigins = new Set((process.env.AUTH_BRIDGE_REDIRECT_ORIGINS || (PROD ? '' : [...origins].join(','))).split(',').map(x => x.trim()).filter(Boolean));
if (PROD && (!origins.size || [...origins].some(x => !x.startsWith('https://')))) throw new Error('Set exact HTTPS CORS_ORIGINS before production startup.');
if (PROD && (!bridgeOrigins.size || [...bridgeOrigins].some(x => !x.startsWith('https://') || !origins.has(x)))) throw new Error('Set AUTH_BRIDGE_REDIRECT_ORIGINS to the exact HTTPS website origins, contained in CORS_ORIGINS.');

const publicDir = resolve(process.cwd(), 'public');
const dbPath = resolve(process.env.DB_FILE || './data/thien-menh.sqlite');
if (dbPath === publicDir || dbPath.startsWith(publicDir + sep)) throw new Error('DB_FILE must be outside public/.');
mkdirSync(dirname(dbPath), { recursive: true, mode: 0o700 });
const db = new Database(dbPath);
chmodSync(dbPath, 0o600);
db.pragma('journal_mode=WAL');
db.pragma('foreign_keys=ON');
db.pragma('busy_timeout=5000');
db.exec([
  "CREATE TABLE IF NOT EXISTS users(id TEXT PRIMARY KEY, username TEXT NOT NULL UNIQUE COLLATE NOCASE, password_hash TEXT NOT NULL, role TEXT NOT NULL DEFAULT 'user' CHECK(role IN ('user','moderator','admin')), created_at INTEGER NOT NULL)",
  "CREATE TABLE IF NOT EXISTS characters(id TEXT PRIMARY KEY, user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE, name TEXT NOT NULL, data_json TEXT NOT NULL, created_at INTEGER NOT NULL, updated_at INTEGER NOT NULL)",
  "CREATE INDEX IF NOT EXISTS idx_characters_user ON characters(user_id,created_at)",
  "CREATE TABLE IF NOT EXISTS sessions(id TEXT PRIMARY KEY, user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE, token_hash TEXT NOT NULL UNIQUE, created_at INTEGER NOT NULL, expires_at INTEGER NOT NULL, last_seen_at INTEGER NOT NULL, revoked_at INTEGER)",
  "CREATE INDEX IF NOT EXISTS idx_sessions_user ON sessions(user_id,expires_at)",
  "CREATE TABLE IF NOT EXISTS game_states(character_id TEXT PRIMARY KEY REFERENCES characters(id) ON DELETE CASCADE, user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE, xp INTEGER NOT NULL DEFAULT 0, realm INTEGER NOT NULL DEFAULT 1, kills INTEGER NOT NULL DEFAULT 0, loot_count INTEGER NOT NULL DEFAULT 0, boss_defeated INTEGER NOT NULL DEFAULT 0, updated_at INTEGER NOT NULL)",
  "CREATE TABLE IF NOT EXISTS inventory_items(id TEXT PRIMARY KEY, character_id TEXT NOT NULL REFERENCES characters(id) ON DELETE CASCADE, item_json TEXT NOT NULL, created_at INTEGER NOT NULL)",
  "CREATE TABLE IF NOT EXISTS equipment(character_id TEXT NOT NULL REFERENCES characters(id) ON DELETE CASCADE, slot TEXT NOT NULL CHECK(slot IN ('weapon','armor','accessory')), item_id TEXT NOT NULL REFERENCES inventory_items(id) ON DELETE CASCADE, PRIMARY KEY(character_id,slot))",
  "CREATE TABLE IF NOT EXISTS enemy_cooldowns(character_id TEXT NOT NULL REFERENCES characters(id) ON DELETE CASCADE, enemy_id TEXT NOT NULL, last_defeated_at INTEGER NOT NULL, PRIMARY KEY(character_id,enemy_id))",
  "CREATE TABLE IF NOT EXISTS game_event_limits(character_id TEXT NOT NULL REFERENCES characters(id) ON DELETE CASCADE, window_key TEXT NOT NULL, event_count INTEGER NOT NULL DEFAULT 0, PRIMARY KEY(character_id,window_key))",
  "CREATE TABLE IF NOT EXISTS loot_drops(id TEXT PRIMARY KEY, character_id TEXT NOT NULL REFERENCES characters(id) ON DELETE CASCADE, item_json TEXT NOT NULL, expires_at INTEGER NOT NULL, claimed_at INTEGER)",
  "CREATE TABLE IF NOT EXISTS combat_encounters(id TEXT PRIMARY KEY, user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE, character_id TEXT NOT NULL REFERENCES characters(id) ON DELETE CASCADE, enemy_id TEXT NOT NULL, state_json TEXT NOT NULL, status TEXT NOT NULL CHECK(status IN ('active','victory','defeat','expired')), created_at INTEGER NOT NULL, updated_at INTEGER NOT NULL, expires_at INTEGER NOT NULL)",
  "CREATE INDEX IF NOT EXISTS idx_combat_encounters_owner ON combat_encounters(user_id,character_id,status,expires_at)",
  "CREATE TABLE IF NOT EXISTS anti_cheat_events(id TEXT PRIMARY KEY,user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,character_id TEXT,encounter_id TEXT,signal TEXT NOT NULL,severity INTEGER NOT NULL,metadata_json TEXT NOT NULL,created_at INTEGER NOT NULL)",
  "CREATE INDEX IF NOT EXISTS idx_anti_cheat_owner_time ON anti_cheat_events(user_id,created_at)",
  "CREATE TABLE IF NOT EXISTS anti_cheat_state(user_id TEXT PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,window_started_at INTEGER NOT NULL,strike_count INTEGER NOT NULL DEFAULT 0,restricted_until INTEGER NOT NULL DEFAULT 0,updated_at INTEGER NOT NULL)",
  "CREATE TABLE IF NOT EXISTS shop_transactions(id TEXT PRIMARY KEY,character_id TEXT NOT NULL REFERENCES characters(id) ON DELETE CASCADE,request_id TEXT NOT NULL,item_key TEXT NOT NULL,price INTEGER NOT NULL CHECK(price>=0),inventory_item_id TEXT NOT NULL REFERENCES inventory_items(id) ON DELETE CASCADE,created_at INTEGER NOT NULL,UNIQUE(character_id,request_id))",
  "CREATE TABLE IF NOT EXISTS api_access_tokens(id TEXT PRIMARY KEY,user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,session_id TEXT NOT NULL REFERENCES sessions(id) ON DELETE CASCADE,token_hash TEXT NOT NULL UNIQUE,created_at INTEGER NOT NULL,expires_at INTEGER NOT NULL,revoked_at INTEGER)",
  "CREATE INDEX IF NOT EXISTS idx_api_access_tokens_session ON api_access_tokens(session_id,expires_at)",
  "CREATE TABLE IF NOT EXISTS auth_bridge_codes(code_hash TEXT PRIMARY KEY,user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,session_id TEXT NOT NULL REFERENCES sessions(id) ON DELETE CASCADE,redirect_origin TEXT NOT NULL,challenge TEXT NOT NULL,created_at INTEGER NOT NULL,expires_at INTEGER NOT NULL,used_at INTEGER)"
].join(';'));
if (!db.pragma('table_info(users)').some(c => c.name === 'role')) db.exec("ALTER TABLE users ADD COLUMN role TEXT NOT NULL DEFAULT 'user'");
if (!db.pragma('table_info(game_states)').some(c => c.name === 'spirit_stones')) db.exec("ALTER TABLE game_states ADD COLUMN spirit_stones INTEGER NOT NULL DEFAULT 0 CHECK(spirit_stones>=0)");

const app = express();
app.disable('x-powered-by');
if (proxyHops > 0) app.set('trust proxy', proxyHops);
app.use((req,res,next) => {
  if (PROD && !req.secure) return res.status(400).json({error:'Kết nối HTTPS là bắt buộc.'});
  next();
});
app.use(helmet({
  contentSecurityPolicy: false,
  crossOriginResourcePolicy: {policy:'same-origin'},
  hsts: PROD ? {maxAge:31536000,includeSubDomains:true,preload:true} : false,
  referrerPolicy:{policy:'strict-origin-when-cross-origin'}
}));
app.use((req,res,next) => {
  const nonce = randomBytes(18).toString('base64');
  res.locals.nonce = nonce;
  const websocketScheme = PROD ? ' wss:' : ' ws:';
  res.setHeader('Content-Security-Policy', "default-src 'self'; script-src 'self' 'nonce-" + nonce + "' https://cdn.jsdelivr.net; style-src 'self' 'unsafe-inline' https://fonts.googleapis.com; font-src 'self' https://fonts.gstatic.com data:; img-src 'self' data: blob:; connect-src 'self' https://cdn.jsdelivr.net" + websocketScheme + "; media-src 'self' blob:; worker-src 'self' blob:; object-src 'none'; base-uri 'self'; frame-ancestors 'none'; form-action 'self'");
  res.setHeader('Permissions-Policy','camera=(), microphone=(), geolocation=()');
  next();
});
app.use(cors({
  origin(origin,cb){ if (!origin || origins.has(origin)) return cb(null,true); return cb(null,false); },
  credentials:true, methods:['GET','POST','PUT','DELETE'], allowedHeaders:['Content-Type','X-CSRF-Token','Authorization']
}));
app.use('/api',(req,res,next)=>{
  if (['GET','HEAD','OPTIONS'].includes(req.method)) return next();
  const origin=req.get('origin');
  if (origin && !origins.has(origin)) return res.status(403).json({error:'Nguồn yêu cầu không được phép.'});
  if (PROD && !origin) return res.status(403).json({error:'Thiếu Origin hợp lệ.'});
  next();
});
app.use(express.json({limit:'32kb',strict:true}));
app.use((req,res,next)=>{ if(req.path.startsWith('/api/')) res.setHeader('Cache-Control','no-store'); next(); });

function accountOrIpRateKey(req){
  const now=Date.now(),authorization=req.get('authorization')||'';
  const bearer=/^Bearer ([A-Za-z0-9_-]{40,128})$/.exec(authorization);
  if(bearer){
    const account=db.prepare('SELECT a.user_id FROM api_access_tokens a JOIN sessions s ON s.id=a.session_id WHERE a.token_hash=? AND a.revoked_at IS NULL AND a.expires_at>? AND s.revoked_at IS NULL AND s.expires_at>?').get(tokenHash(bearer[1]),now,now);
    if(account)return 'account:'+account.user_id;
  }
  const token=parseCookies(req.headers.cookie)[COOKIE];
  if(token&&token.length<=256){
    const session=db.prepare('SELECT user_id FROM sessions WHERE token_hash=? AND revoked_at IS NULL AND expires_at>?').get(tokenHash(token),now);
    if(session)return 'account:'+session.user_id;
  }
  return 'ip:'+ipKeyGenerator(req.ip||req.socket.remoteAddress||'127.0.0.1');
}
const apiLimit=rateLimit({windowMs:60000,limit:300,keyGenerator:accountOrIpRateKey,standardHeaders:'draft-7',legacyHeaders:false});
const authLimit=rateLimit({windowMs:15*60000,limit:8,skipSuccessfulRequests:true,standardHeaders:'draft-7',legacyHeaders:false});
const registerLimit=rateLimit({windowMs:3600000,limit:4,standardHeaders:'draft-7',legacyHeaders:false});
const bridgeLimit=rateLimit({windowMs:60000,limit:30,standardHeaders:'draft-7',legacyHeaders:false});
const gameLimit=rateLimit({windowMs:60000,limit:35,keyGenerator:accountOrIpRateKey,standardHeaders:'draft-7',legacyHeaders:false});
const combatLimit=rateLimit({windowMs:60000,limit:120,keyGenerator:accountOrIpRateKey,standardHeaders:'draft-7',legacyHeaders:false});
app.use('/api',apiLimit);

const usernameSchema=z.string().trim().min(3).max(32).regex(/^[a-zA-Z0-9_.-]+$/);
const registerSchema=z.object({username:usernameSchema,password:z.string().min(12).max(72)}).strict();
const loginSchema=z.object({username:usernameSchema,password:z.string().min(1).max(72)}).strict();
const characterSchema=z.object({
  name:z.string().trim().min(2).max(18),
  gender:z.enum(['male','female']),
  hair:z.enum(['long','ponytail','crown','bob','braid']),
  hairColor:z.string().regex(/^#[0-9a-fA-F]{6}$/),
  robeColor:z.string().regex(/^#[0-9a-fA-F]{6}$/),
  trimColor:z.string().regex(/^#[0-9a-fA-F]{6}$/),
  skinTone:z.string().regex(/^#[0-9a-fA-F]{6}$/),
  bodyBuild:z.enum(['slim','balanced','athletic']),
  faceShape:z.enum(['oval','sharp','soft','regal']),
  outfit:z.enum(['sect','battle','immortal','shadow']),
  motionStyle:z.enum(['sword','grace','heavy'])
}).strict();
const encounterStartSchema=z.object({characterId:z.string().uuid(),enemyId:z.string().trim().min(1).max(32)}).strict();
const combatActionSchema=z.object({
  sequence:z.number().int().min(1).max(1000000),
  type:z.enum(['move','attack','skill','dodge','parry']),
  x:z.number().finite().min(-1).max(1).optional(),
  z:z.number().finite().min(-1).max(1).optional(),
  durationMs:z.number().int().min(50).max(250).optional(),
  skillId:z.enum(['sword_qi','moonlight_arc','sword_formation']).optional()
}).strict().superRefine((v,ctx)=>{
  if(v.type==='move'&&(v.x===undefined||v.z===undefined||v.durationMs===undefined))ctx.addIssue({code:'custom',message:'move needs x, z and durationMs'});
  if(v.type!=='move'&&(v.x!==undefined||v.z!==undefined||v.durationMs!==undefined))ctx.addIssue({code:'custom',message:'movement fields only apply to move'});
  if(v.type==='skill'&&!v.skillId)ctx.addIssue({code:'custom',message:'skillId is required'});
  if(v.type!=='skill'&&v.skillId!==undefined)ctx.addIssue({code:'custom',message:'skillId only applies to skill'});
});
const equipSchema=z.object({characterId:z.string().uuid(),itemId:z.string().uuid(),slot:z.enum(['weapon','armor','accessory'])}).strict();
const shopPurchaseSchema=z.object({characterId:z.string().uuid(),itemId:z.string().trim().min(3).max(40),requestId:z.string().uuid()}).strict();
const argonOptions={type:argon2.argon2id,memoryCost:19456,timeCost:2,parallelism:1};
const dummyHash=await argon2.hash('not-a-real-user-password-for-timing',argonOptions);
const tokenHash=x=>createHash('sha256').update(x).digest('hex');
const parseCookies=h=>Object.fromEntries((h||'').split(';').map(x=>x.trim()).filter(Boolean).map(x=>{const i=x.indexOf('=');return i<0?[x,'']:[x.slice(0,i),decodeURIComponent(x.slice(i+1))]}));
const csrfFor=t=>createHmac('sha256',t).update('thien-menh-csrf-v1').digest('base64url');
function setCookie(res,t,maxAge=Math.floor(TTL/1000)){
  const parts=[COOKIE+'='+encodeURIComponent(t),'Path=/','HttpOnly','SameSite=Lax','Max-Age='+maxAge];
  if(secureCookie)parts.push('Secure');
  res.setHeader('Set-Cookie',parts.join('; '));
}
function clearCookie(res){setCookie(res,'',0)}
function issueSession(userId,res){
  const token=randomBytes(48).toString('base64url'),now=Date.now();
  db.transaction(()=>{
    const active=db.prepare('SELECT id FROM sessions WHERE user_id=? AND revoked_at IS NULL AND expires_at>? ORDER BY last_seen_at DESC').all(userId,now);
    for(const row of active.slice(9))db.prepare('UPDATE sessions SET revoked_at=? WHERE id=?').run(now,row.id);
    db.prepare('INSERT INTO sessions(id,user_id,token_hash,created_at,expires_at,last_seen_at) VALUES(?,?,?,?,?,?)').run(randomUUID(),userId,tokenHash(token),now,now+TTL,now);
  })();
  setCookie(res,token);
  return csrfFor(token);
}
function auth(req,res,next){
  const now=Date.now();
  const authorization=req.get('authorization')||'';
  const match=/^Bearer ([A-Za-z0-9_-]{40,128})$/.exec(authorization);
  if(match){
    const row=db.prepare("SELECT a.id AS accessTokenId,a.user_id,s.id AS sid,s.token_hash AS sessionTokenHash,s.last_seen_at,u.username,u.role FROM api_access_tokens a JOIN sessions s ON s.id=a.session_id JOIN users u ON u.id=a.user_id WHERE a.token_hash=? AND a.revoked_at IS NULL AND a.expires_at>? AND s.revoked_at IS NULL AND s.expires_at>?").get(tokenHash(match[1]),now,now);
    if(!row)return res.status(401).json({error:'Mã truy cập đã hết hạn hoặc bị thu hồi. Hãy đăng nhập lại.'});
    if(now-row.last_seen_at>300000)db.prepare('UPDATE sessions SET last_seen_at=? WHERE id=?').run(now,row.sid);
    req.user={id:row.user_id,username:row.username,role:row.role,sessionId:row.sid};
    req.authMode='bearer';
    req.accessTokenId=row.accessTokenId;
    req.sessionTokenHash=row.sessionTokenHash;
    return next();
  }
  const token=parseCookies(req.headers.cookie)[COOKIE];
  if(!token||token.length>256)return res.status(401).json({error:'Vui lòng đăng nhập.'});
  const row=db.prepare("SELECT s.id AS sid,s.user_id,u.username,u.role,s.last_seen_at FROM sessions s JOIN users u ON u.id=s.user_id WHERE s.token_hash=? AND s.revoked_at IS NULL AND s.expires_at>?").get(tokenHash(token),now);
  if(!row){clearCookie(res);return res.status(401).json({error:'Phiên đăng nhập đã hết hạn hoặc bị thu hồi.'})}
  if(now-row.last_seen_at>300000)db.prepare('UPDATE sessions SET last_seen_at=? WHERE id=?').run(now,row.sid);
  req.user={id:row.user_id,username:row.username,role:row.role,sessionId:row.sid};
  req.authMode='cookie';
  req.sessionTokenHash=tokenHash(token);
  next();
}
function csrf(req,res,next){
  // An explicit Authorization bearer token is not ambient browser state and is not sent by HTML forms.
  if(req.authMode==='bearer')return next();
  const token=parseCookies(req.headers.cookie)[COOKIE]||'',given=req.get('x-csrf-token')||'';
  if(!token||given.length<32||given.length>128)return res.status(403).json({error:'Thiếu mã CSRF.'});
  const a=Buffer.from(tokenHash(given),'hex'),b=Buffer.from(tokenHash(csrfFor(token)),'hex');
  if(a.length!==b.length||!timingSafeEqual(a,b))return res.status(403).json({error:'Mã CSRF không hợp lệ.'});
  next();
}
const role=(...roles)=>(req,res,next)=>roles.includes(req.user.role)?next():res.status(403).json({error:'Không đủ quyền.'});
function recordAntiCheat(userId,signal,{characterId=null,encounterId=null,severity=1,metadata={}}={}){
  const now=Date.now(),safeSeverity=Math.max(1,Math.min(5,Number(severity)||1));
  db.prepare('INSERT INTO anti_cheat_events(id,user_id,character_id,encounter_id,signal,severity,metadata_json,created_at) VALUES(?,?,?,?,?,?,?,?)')
    .run(randomUUID(),userId,characterId,encounterId,String(signal).slice(0,64),safeSeverity,JSON.stringify(metadata).slice(0,1000),now);
  const strikes=db.prepare('SELECT COUNT(*) AS n FROM anti_cheat_events WHERE user_id=? AND severity>=2 AND created_at>=?').get(userId,now-5*60*1000).n;
  const current=db.prepare('SELECT restricted_until FROM anti_cheat_state WHERE user_id=?').get(userId);
  const restrictedUntil=strikes>=8?Math.max(current?.restricted_until||0,now+60000):(current?.restricted_until||0);
  db.prepare("INSERT INTO anti_cheat_state(user_id,window_started_at,strike_count,restricted_until,updated_at) VALUES(?,?,?,?,?) ON CONFLICT(user_id) DO UPDATE SET window_started_at=excluded.window_started_at,strike_count=excluded.strike_count,restricted_until=excluded.restricted_until,updated_at=excluded.updated_at")
    .run(userId,now-5*60*1000,strikes,restrictedUntil,now);
  return {strikes,restrictedUntil};
}
function combatRestriction(req,res){
  const status=db.prepare('SELECT restricted_until FROM anti_cheat_state WHERE user_id=?').get(req.user.id);
  if(status&&status.restricted_until>Date.now()){
    res.setHeader('Retry-After',String(Math.ceil((status.restricted_until-Date.now())/1000)));
    res.status(429).json({error:'Tạm khóa giao chiến do phát hiện nhiều lệnh bất thường. Có thể thử lại sau.',restrictedUntil:status.restricted_until});
    return true;
  }
  return false;
}
const enemies={
 wolf:{xp:35,cooldown:8000,drop:.78,boss:false},
 moclin:{xp:42,cooldown:10000,drop:.8,boss:false},
 turtle:{xp:55,cooldown:15000,drop:.9,boss:false},
 fox:{xp:48,cooldown:10000,drop:.82,boss:false},
 snake:{xp:62,cooldown:14000,drop:.85,boss:false},
 dragon:{xp:250,cooldown:3600000,drop:1,boss:true}
};
const gear=[
 {name:'Kiếm Gỗ Linh Văn',slot:'weapon',rarity:'common',atk:7,hp:0,qi:0,color:0xb3d3d7},
 {name:'Hộ Tâm Giáp Thanh Vân',slot:'armor',rarity:'rare',atk:1,hp:18,qi:0,color:0x6ca9bd},
 {name:'Ngọc Bội Tụ Linh',slot:'accessory',rarity:'rare',atk:2,hp:0,qi:20,color:0x65e8c8},
 {name:'Huyền Thiết Trọng Kiếm',slot:'weapon',rarity:'epic',atk:16,hp:0,qi:0,color:0x9c84d6},
 {name:'Vảy Long Hoàng',slot:'accessory',rarity:'legendary',atk:10,hp:25,qi:25,color:0xffce66}
];
const shopCatalog=[
 {id:'sword_linh_van',price:20,item:{name:'Kiếm Gỗ Linh Văn',slot:'weapon',rarity:'common',atk:7,hp:0,qi:0,color:0xb3d3d7}},
 {id:'armor_thanh_van',price:45,item:{name:'Hộ Tâm Giáp Thanh Vân',slot:'armor',rarity:'rare',atk:1,hp:18,qi:0,color:0x6ca9bd}},
 {id:'jade_pendant',price:55,item:{name:'Ngọc Bội Tụ Linh',slot:'accessory',rarity:'rare',atk:2,hp:0,qi:20,color:0x65e8c8}},
 {id:'sword_huyen_thiet',price:110,item:{name:'Huyền Thiết Trọng Kiếm',slot:'weapon',rarity:'epic',atk:16,hp:0,qi:0,color:0x9c84d6}}
];
const shopItemById=new Map(shopCatalog.map(entry=>[entry.id,entry]));
const combatProfiles={
  wolf:{name:'Huyền Lang',hp:110,attack:12,defense:3,range:3.4,intervalMs:1900,xp:35,spiritStones:30,cooldownMs:8000,drop:1,boss:false},
  wolf_king:{name:'Lang Vương',hp:780,attack:27,defense:9,range:3.8,intervalMs:1900,xp:180,spiritStones:120,cooldownMs:3600000,drop:1,boss:true},
  moclin:{name:'Mộc Linh',hp:135,attack:10,defense:4,range:3.2,intervalMs:2100,xp:42,spiritStones:34,cooldownMs:10000,drop:.82,boss:false},
  turtle:{name:'Thiết Giáp Quy',hp:360,attack:17,defense:16,range:3.1,intervalMs:2600,xp:75,spiritStones:58,cooldownMs:15000,drop:.9,boss:false},
  fox:{name:'U Minh Hồ',hp:190,attack:18,defense:5,range:3.6,intervalMs:1500,xp:58,spiritStones:42,cooldownMs:10000,drop:.85,boss:false},
  snake:{name:'Phi Thiên Xà',hp:260,attack:22,defense:7,range:4.2,intervalMs:1700,xp:82,spiritStones:64,cooldownMs:14000,drop:.88,boss:false},
  dragon:{name:'Cửu U Ma Long',hp:2200,attack:42,defense:14,range:5.2,intervalMs:1900,xp:300,spiritStones:800,cooldownMs:3600000,drop:1,boss:true}
};
const combatSkills={
  sword_qi:{qi:18,cooldownMs:3500,multiplier:1.9,range:6,gender:'male'},
  moonlight_arc:{qi:22,cooldownMs:3800,multiplier:1.85,range:6,gender:'female'},
  sword_formation:{qi:48,cooldownMs:14000,multiplier:2.9,range:7,gender:null}
};
function rollItem(boss){
  let x=gear[0];
  if(boss)x=gear[4];
  else {const n=Math.random();x=n<.48?gear[0]:n<.76?gear[1]:n<.94?gear[2]:gear[3]}
  return {...x,id:randomUUID()};
}
const owned=(cid,uid)=>db.prepare('SELECT id FROM characters WHERE id=? AND user_id=?').get(cid,uid);
const horizontalDistance=(a,b)=>Math.hypot(a[0]-b[0],a[2]-b[2]);
const combatView=(row,st)=>({id:row.id,enemyId:row.enemy_id,status:row.status,sequence:st.sequence,player:st.player,enemy:st.enemy,nextEnemyAttackAt:st.nextEnemyAttackAt,expiresAt:row.expires_at});
function ensureState(cid,uid){db.prepare('INSERT OR IGNORE INTO game_states(character_id,user_id,updated_at) VALUES(?,?,?)').run(cid,uid,Date.now())}
function state(cid,uid){
  ensureState(cid,uid);
  const base=db.prepare('SELECT xp,realm,spirit_stones AS spiritStones,kills,loot_count AS lootCount,boss_defeated AS bossDefeated,updated_at AS updatedAt FROM game_states WHERE character_id=? AND user_id=?').get(cid,uid);
  const inventory=db.prepare('SELECT id,item_json FROM inventory_items WHERE character_id=? ORDER BY created_at').all(cid).map(x=>({...JSON.parse(x.item_json),id:x.id}));
  const equipment={};
  for(const x of db.prepare('SELECT e.slot,i.id,i.item_json FROM equipment e JOIN inventory_items i ON i.id=e.item_id WHERE e.character_id=?').all(cid))equipment[x.slot]={...JSON.parse(x.item_json),id:x.id};
  const drops=db.prepare('SELECT id,item_json,expires_at AS expiresAt FROM loot_drops WHERE character_id=? AND claimed_at IS NULL AND expires_at>?').all(cid,Date.now()).map(x=>({id:x.id,item:JSON.parse(x.item_json),expiresAt:x.expiresAt}));
  return {...base,bossDefeated:!!base.bossDefeated,inventory,equipment,unclaimedDrops:drops};
}
function bridgeParameters(req){
  const rawRedirect=String(req.query.redirect_uri||'');
  const state=String(req.query.state||'');
  const challenge=String(req.query.code_challenge||'');
  const mode=req.query.mode==='register'?'register':'login';
  let redirect;
  try{redirect=new URL(rawRedirect)}catch{return null}
  if(redirect.origin!==rawRedirect||!bridgeOrigins.has(redirect.origin)||!/^[-_A-Za-z0-9]{32,128}$/.test(state)||!/^[-_A-Za-z0-9]{43}$/.test(challenge))return null;
  return {redirectOrigin:redirect.origin,state,challenge,mode};
}
function issueBridgeCode(sessionId,userId,redirectOrigin,challenge){
  const code=randomBytes(32).toString('base64url'),now=Date.now();
  db.transaction(()=>{
    db.prepare('DELETE FROM auth_bridge_codes WHERE expires_at<? OR used_at IS NOT NULL').run(now);
    db.prepare('INSERT INTO auth_bridge_codes(code_hash,user_id,session_id,redirect_origin,challenge,created_at,expires_at) VALUES(?,?,?,?,?,?,?)')
      .run(tokenHash(code),userId,sessionId,redirectOrigin,challenge,now,now+AUTH_BRIDGE_CODE_TTL);
  })();
  return code;
}
app.get('/auth/bridge',bridgeLimit,(req,res)=>{
  const params=bridgeParameters(req);
  if(!params)return res.status(400).type('text').send('Yêu cầu xác thực liên miền không hợp lệ.');
  const cookie=parseCookies(req.headers.cookie)[COOKIE]||'';
  let session=null;
  if(cookie&&cookie.length<=256){
    session=db.prepare('SELECT s.id AS sessionId,s.user_id AS userId FROM sessions s WHERE s.token_hash=? AND s.revoked_at IS NULL AND s.expires_at>?').get(tokenHash(cookie),Date.now());
    if(!session)clearCookie(res);
  }
  res.setHeader('Cache-Control','no-store');
  res.setHeader('Referrer-Policy','no-referrer');
  if(session){
    const code=issueBridgeCode(session.sessionId,session.userId,params.redirectOrigin,params.challenge);
    const destination=new URL(params.redirectOrigin+'/');
    destination.hash=new URLSearchParams({tm_auth_code:code,tm_state:params.state}).toString();
    return res.redirect(303,destination.toString());
  }
  try{
    const html=readFileSync(resolve(publicDir,'bridge.html'),'utf8');
    res.type('html').send(html);
  }catch(error){res.status(500).type('text').send('Không tải được cổng xác thực.')}
});
app.post('/api/auth/bridge/exchange',bridgeLimit,(req,res)=>{
  const origin=req.get('origin')||'';
  if(!origin||!bridgeOrigins.has(origin))return res.status(403).json({error:'Nguồn xác thực không được phép.'});
  const parsed=z.object({code:z.string().min(32).max(128),verifier:z.string().regex(/^[-_A-Za-z0-9]{43,128}$/)}).strict().safeParse(req.body);
  if(!parsed.success)return res.status(400).json({error:'Mã xác thực không hợp lệ.'});
  const {code,verifier}=parsed.data,now=Date.now();
  const expected=createHash('sha256').update(verifier).digest('base64url');
  const issued=db.transaction(()=>{
    const row=db.prepare('SELECT b.user_id AS userId,b.session_id AS sessionId,b.challenge,s.revoked_at AS revokedAt,s.expires_at AS sessionExpires,u.username,u.role FROM auth_bridge_codes b JOIN sessions s ON s.id=b.session_id JOIN users u ON u.id=b.user_id WHERE b.code_hash=? AND b.redirect_origin=? AND b.used_at IS NULL AND b.expires_at>?').get(tokenHash(code),origin,now);
    if(!row||row.revokedAt!==null||row.sessionExpires<=now)return null;
    const a=Buffer.from(row.challenge),b=Buffer.from(expected);
    if(a.length!==b.length||!timingSafeEqual(a,b))return null;
    const changed=db.prepare('UPDATE auth_bridge_codes SET used_at=? WHERE code_hash=? AND used_at IS NULL').run(now,tokenHash(code));
    if(changed.changes!==1)return null;
    const accessToken=randomBytes(48).toString('base64url'),expiresAt=now+API_ACCESS_TTL;
    db.prepare('DELETE FROM api_access_tokens WHERE expires_at<? OR revoked_at IS NOT NULL').run(now);
    const activeTokens=db.prepare('SELECT id FROM api_access_tokens WHERE session_id=? AND revoked_at IS NULL AND expires_at>? ORDER BY created_at DESC').all(row.sessionId,now);
    for(const oldToken of activeTokens.slice(7))db.prepare('UPDATE api_access_tokens SET revoked_at=? WHERE id=?').run(now,oldToken.id);
    db.prepare('INSERT INTO api_access_tokens(id,user_id,session_id,token_hash,created_at,expires_at) VALUES(?,?,?,?,?,?)')
      .run(randomUUID(),row.userId,row.sessionId,tokenHash(accessToken),now,expiresAt);
    return {accessToken,expiresAt,user:{id:row.userId,username:row.username,role:row.role}};
  })();
  if(!issued)return res.status(401).json({error:'Mã xác thực đã hết hạn, đã sử dụng hoặc không hợp lệ.'});
  res.setHeader('Cache-Control','no-store');
  res.json(issued);
});
app.get(['/', '/index.html'],(req,res,next)=>{
  try{let html=readFileSync(resolve(publicDir,'index.html'),'utf8');html=html.replace(/<script\b/gi,'<script nonce="'+res.locals.nonce+'"');res.type('html').send(html)}catch(e){next(e)}
});
app.use(express.static(publicDir,{index:false,dotfiles:'deny',maxAge:PROD?'1h':0}));
const maintenanceState={lastRunAt:null,lastStatus:'starting',lastError:null};
function runSafeMaintenance(){
  const now=Date.now();
  try{
    db.transaction(()=>{
      db.prepare("UPDATE combat_encounters SET status='expired',updated_at=? WHERE status='active' AND expires_at<=?").run(now,now);
      db.prepare('DELETE FROM loot_drops WHERE expires_at<? OR (claimed_at IS NOT NULL AND claimed_at<?)').run(now,now-86400000);
      db.prepare('DELETE FROM auth_bridge_codes WHERE expires_at<? OR used_at IS NOT NULL').run(now);
      db.prepare('DELETE FROM api_access_tokens WHERE expires_at<? OR revoked_at IS NOT NULL').run(now-86400000);
      db.prepare('DELETE FROM sessions WHERE (expires_at<? OR revoked_at IS NOT NULL) AND last_seen_at<?').run(now-30*86400000,now-30*86400000);
      db.prepare('DELETE FROM anti_cheat_events WHERE created_at<?').run(now-90*86400000);
      db.prepare('DELETE FROM anti_cheat_state WHERE restricted_until<? AND updated_at<?').run(now,now-90*86400000);
    })();
    db.pragma('wal_checkpoint(PASSIVE)');
    maintenanceState.lastRunAt=now;maintenanceState.lastStatus='ok';maintenanceState.lastError=null;
    return true;
  }catch(error){
    maintenanceState.lastRunAt=now;maintenanceState.lastStatus='degraded';maintenanceState.lastError=String(error.message||error).slice(0,240);
    console.error('[self-heal] safe maintenance failed:',maintenanceState.lastError);
    return false;
  }
}
const integrity=db.pragma('quick_check');
if(!integrity.length||integrity.some(row=>Object.values(row)[0]!=='ok'))throw new Error('SQLite integrity check failed; refusing to modify player data.');
runSafeMaintenance();
const maintenanceTimer=setInterval(runSafeMaintenance,SELF_HEAL_INTERVAL_MS);
maintenanceTimer.unref();
app.get('/api/health',(_req,res)=>res.status(maintenanceState.lastStatus==='ok'?200:503).json({ok:maintenanceState.lastStatus==='ok',service:'thien-menh-api',version:3,maintenance:{lastRunAt:maintenanceState.lastRunAt,status:maintenanceState.lastStatus}}));
app.get('/api/version',(_req,res)=>{let version='unknown';try{version=readFileSync(resolve(process.cwd(),'data/build-id'),'utf8').trim()||version}catch{}res.setHeader('Cache-Control','no-store');res.json({version});});
app.get('/api/beta/status',(_req,res)=>{
  const registered=db.prepare('SELECT COUNT(*) AS n FROM users').get().n;
  res.setHeader('Cache-Control','no-store');
  res.json({capacity:BETA_MAX_PLAYERS,registered,remaining:Math.max(0,BETA_MAX_PLAYERS-registered),full:registered>=BETA_MAX_PLAYERS});
});
app.post('/api/auth/register',registerLimit,async(req,res)=>{
  const p=registerSchema.safeParse(req.body);
  if(!p.success||Buffer.byteLength(p.data?.password||'','utf8')>72)return res.status(400).json({error:'Tên tài khoản không hợp lệ hoặc mật khẩu cần ít nhất 12 ký tự.'});
  const username=p.data.username.toLowerCase();
  try{
    const id=randomUUID(),hash=await argon2.hash(p.data.password.normalize('NFKC'),argonOptions);
    const admitted=db.transaction(()=>{
      if(db.prepare('SELECT COUNT(*) AS n FROM users').get().n>=BETA_MAX_PLAYERS)return false;
      db.prepare("INSERT INTO users(id,username,password_hash,role,created_at) VALUES(?,?,?,'user',?)").run(id,username,hash,Date.now());
      return true;
    })();
    if(!admitted)return res.status(429).json({error:'Đợt beta đã đủ 100 tài khoản. Hãy đăng ký khi có suất mới.',code:'BETA_FULL',capacity:BETA_MAX_PLAYERS});
    const csrfToken=issueSession(id,res);
    res.status(201).json({user:{id,username,role:'user'},csrfToken});
  }catch(e){if(String(e.code||'').includes('CONSTRAINT'))return res.status(409).json({error:'Tên tài khoản đã được sử dụng.'});res.status(500).json({error:'Không thể tạo tài khoản lúc này.'})}
});
app.post('/api/auth/login',authLimit,async(req,res)=>{
  const p=loginSchema.safeParse(req.body);
  if(!p.success||Buffer.byteLength(p.data?.password||'','utf8')>72)return res.status(400).json({error:'Thông tin đăng nhập không hợp lệ.'});
  const username=p.data.username.toLowerCase(),user=db.prepare('SELECT id,username,password_hash,role FROM users WHERE username=? COLLATE NOCASE').get(username),candidate=p.data.password.normalize('NFKC');
  let valid=false;
  if(!user)await argon2.verify(dummyHash,candidate).catch(()=>false);
  else if(user.password_hash.startsWith('$argon2id$'))valid=await argon2.verify(user.password_hash,candidate).catch(()=>false);
  else if(/^\$2[aby]\$/.test(user.password_hash)){
    valid=await bcrypt.compare(p.data.password,user.password_hash).catch(()=>false);
    if(!valid&&candidate!==p.data.password)valid=await bcrypt.compare(candidate,user.password_hash).catch(()=>false);
    if(valid)db.prepare('UPDATE users SET password_hash=? WHERE id=?').run(await argon2.hash(candidate,argonOptions),user.id);
  }else await argon2.verify(dummyHash,candidate).catch(()=>false);
  if(!user||!valid)return res.status(401).json({error:'Tên tài khoản hoặc mật khẩu không chính xác.'});
  const csrfToken=issueSession(user.id,res);
  res.json({user:{id:user.id,username:user.username,role:user.role},csrfToken});
});
app.get('/api/auth/me',auth,(req,res)=>res.json({user:db.prepare('SELECT id,username,role,created_at AS createdAt FROM users WHERE id=?').get(req.user.id)}));
app.get('/api/auth/csrf',auth,(req,res)=>res.setHeader('Cache-Control','no-store').json({csrfToken:req.authMode==='bearer'?null:csrfFor(parseCookies(req.headers.cookie)[COOKIE]),bearer:req.authMode==='bearer'}));
app.post('/api/auth/logout',auth,csrf,(req,res)=>{const now=Date.now();db.prepare('UPDATE sessions SET revoked_at=? WHERE id=?').run(now,req.user.sessionId);db.prepare('UPDATE api_access_tokens SET revoked_at=? WHERE session_id=? AND revoked_at IS NULL').run(now,req.user.sessionId);clearCookie(res);res.json({ok:true})});
app.post('/api/auth/logout-all',auth,csrf,(req,res)=>{const now=Date.now();db.prepare('UPDATE sessions SET revoked_at=? WHERE user_id=? AND revoked_at IS NULL').run(now,req.user.id);db.prepare('UPDATE api_access_tokens SET revoked_at=? WHERE user_id=? AND revoked_at IS NULL').run(now,req.user.id);clearCookie(res);res.json({ok:true})});
app.get('/api/account/sessions',auth,(req,res)=>{
  const sessions=db.prepare('SELECT id,created_at AS createdAt,last_seen_at AS lastSeenAt,expires_at AS expiresAt,CASE WHEN id=? THEN 1 ELSE 0 END AS current FROM sessions WHERE user_id=? AND revoked_at IS NULL AND expires_at>? ORDER BY created_at DESC').all(req.user.sessionId,req.user.id,Date.now());
  res.json({sessions});
});
app.delete('/api/account/sessions/:id',auth,csrf,(req,res)=>{
  const r=db.prepare('UPDATE sessions SET revoked_at=? WHERE id=? AND user_id=? AND revoked_at IS NULL').run(Date.now(),req.params.id,req.user.id);
  if(!r.changes)return res.status(404).json({error:'Không tìm thấy phiên đăng nhập.'});
  if(req.params.id===req.user.sessionId)clearCookie(res);
  res.json({ok:true});
});
app.post('/api/account/password',auth,csrf,async(req,res)=>{
  const p=z.object({oldPassword:z.string().min(1).max(72),newPassword:z.string().min(12).max(72)}).strict().safeParse(req.body);
  if(!p.success||Buffer.byteLength(p.data?.oldPassword||'','utf8')>72||Buffer.byteLength(p.data?.newPassword||'','utf8')>72)return res.status(400).json({error:'Mật khẩu mới cần tối thiểu 12 ký tự.'});
  const u=db.prepare('SELECT password_hash FROM users WHERE id=?').get(req.user.id);
  let valid=false;
  if(u?.password_hash.startsWith('$argon2id$'))valid=await argon2.verify(u.password_hash,p.data.oldPassword.normalize('NFKC')).catch(()=>false);
  else if(u)valid=await bcrypt.compare(p.data.oldPassword,u.password_hash).catch(()=>false);
  if(!valid)return res.status(401).json({error:'Mật khẩu hiện tại không chính xác.'});
  db.prepare('UPDATE users SET password_hash=? WHERE id=?').run(await argon2.hash(p.data.newPassword.normalize('NFKC'),argonOptions),req.user.id);
  db.prepare('UPDATE sessions SET revoked_at=? WHERE user_id=? AND revoked_at IS NULL').run(Date.now(),req.user.id);
  const csrfToken=issueSession(req.user.id,res);
  res.json({ok:true,csrfToken});
});
app.get('/api/characters',auth,(req,res)=>{
  const rows=db.prepare('SELECT id,name,data_json,created_at AS createdAt,updated_at AS updatedAt FROM characters WHERE user_id=? ORDER BY created_at').all(req.user.id);
  res.json({characters:rows.map(x=>({id:x.id,...JSON.parse(x.data_json),createdAt:x.createdAt,updatedAt:x.updatedAt}))});
});
app.post('/api/characters',auth,csrf,(req,res)=>{
  const p=characterSchema.safeParse(req.body);
  if(!p.success)return res.status(400).json({error:'Dữ liệu nhân vật không hợp lệ.'});
  const id=randomUUID(),now=Date.now();
  const created=db.transaction(()=>{
    if(db.prepare('SELECT COUNT(*) AS n FROM characters WHERE user_id=?').get(req.user.id).n>=4)return false;
    db.prepare('INSERT INTO characters(id,user_id,name,data_json,created_at,updated_at) VALUES(?,?,?,?,?,?)').run(id,req.user.id,p.data.name,JSON.stringify(p.data),now,now);
    ensureState(id,req.user.id);return true;
  })();
  if(!created)return res.status(409).json({error:'Mỗi tài khoản được tạo tối đa 4 nhân vật.'});
  res.status(201).json({character:{id,...p.data}});
});
app.put('/api/characters/:id',auth,csrf,(req,res)=>{
  const p=characterSchema.safeParse(req.body);
  if(!p.success)return res.status(400).json({error:'Dữ liệu nhân vật không hợp lệ.'});
  const r=db.prepare('UPDATE characters SET name=?,data_json=?,updated_at=? WHERE id=? AND user_id=?').run(p.data.name,JSON.stringify(p.data),Date.now(),req.params.id,req.user.id);
  if(!r.changes)return res.status(404).json({error:'Không tìm thấy nhân vật.'});
  res.json({character:{id:req.params.id,...p.data}});
});
app.delete('/api/characters/:id',auth,csrf,(req,res)=>{
  const r=db.prepare('DELETE FROM characters WHERE id=? AND user_id=?').run(req.params.id,req.user.id);
  if(!r.changes)return res.status(404).json({error:'Không tìm thấy nhân vật.'});
  res.json({ok:true});
});
app.get('/api/admin/metrics',auth,role('admin'),(_req,res)=>res.json({
  users:db.prepare('SELECT COUNT(*) AS n FROM users').get().n,
  characters:db.prepare('SELECT COUNT(*) AS n FROM characters').get().n,
  beta:{capacity:BETA_MAX_PLAYERS,registered:db.prepare('SELECT COUNT(*) AS n FROM users').get().n},
  antiCheat:{events24h:db.prepare('SELECT COUNT(*) AS n FROM anti_cheat_events WHERE created_at>?').get(Date.now()-86400000).n,restricted:db.prepare('SELECT COUNT(*) AS n FROM anti_cheat_state WHERE restricted_until>?').get(Date.now()).n},
  maintenance:maintenanceState
}));
app.get('/api/admin/anti-cheat',auth,role('admin'),(req,res)=>{
  const limit=Math.max(1,Math.min(100,Number.parseInt(req.query.limit||'50',10)||50));
  const events=db.prepare('SELECT id,user_id AS userId,character_id AS characterId,encounter_id AS encounterId,signal,severity,metadata_json AS metadata,created_at AS createdAt FROM anti_cheat_events ORDER BY created_at DESC LIMIT ?').all(limit).map(x=>({...x,metadata:JSON.parse(x.metadata)}));
  res.json({events});
});
app.get('/api/account/security',auth,(req,res)=>{
  const status=db.prepare('SELECT strike_count AS strikes,restricted_until AS restrictedUntil,updated_at AS updatedAt FROM anti_cheat_state WHERE user_id=?').get(req.user.id)||{strikes:0,restrictedUntil:0,updatedAt:null};
  const events=db.prepare('SELECT signal,severity,created_at AS createdAt FROM anti_cheat_events WHERE user_id=? ORDER BY created_at DESC LIMIT 20').all(req.user.id);
  res.setHeader('Cache-Control','no-store').json({status,events});
});
app.get('/api/game/state',auth,gameLimit,(req,res)=>{
  const cid=String(req.query.characterId||'');
  if(!z.string().uuid().safeParse(cid).success)return res.status(400).json({error:'characterId không hợp lệ.'});
  if(!owned(cid,req.user.id))return res.status(404).json({error:'Không tìm thấy nhân vật.'});
  res.json({state:state(cid,req.user.id)});
});

app.get('/api/game/shop/catalog',auth,gameLimit,(req,res)=>{
  const cid=String(req.query.characterId||'');
  if(!z.string().uuid().safeParse(cid).success)return res.status(400).json({error:'characterId không hợp lệ.'});
  if(!owned(cid,req.user.id))return res.status(404).json({error:'Không tìm thấy nhân vật.'});
  const current=state(cid,req.user.id);
  res.json({
    currency:'spirit_stones',
    balance:current.spiritStones,
    items:shopCatalog.map(x=>({id:x.id,name:x.item.name,slot:x.item.slot,rarity:x.item.rarity,price:x.price,atk:x.item.atk,hp:x.item.hp,qi:x.item.qi}))
  });
});

app.post('/api/game/shop/purchase',auth,csrf,gameLimit,(req,res)=>{
  const parsed=shopPurchaseSchema.safeParse(req.body);
  if(!parsed.success)return res.status(400).json({error:'Dữ liệu mua vật phẩm không hợp lệ.'});
  const {characterId,itemId,requestId}=parsed.data;
  if(!owned(characterId,req.user.id))return res.status(404).json({error:'Không tìm thấy nhân vật.'});
  const shopItem=shopItemById.get(itemId);
  if(!shopItem)return res.status(400).json({error:'Vật phẩm không có trong cửa hàng.'});
  ensureState(characterId,req.user.id);
  const now=Date.now();
  const result=db.transaction(()=>{
    if(!owned(characterId,req.user.id))return {code:404,error:'Không tìm thấy nhân vật.'};
    const prior=db.prepare('SELECT st.item_key AS itemKey,st.inventory_item_id AS inventoryItemId,i.item_json AS itemJson FROM shop_transactions st JOIN inventory_items i ON i.id=st.inventory_item_id WHERE st.character_id=? AND st.request_id=?').get(characterId,requestId);
    if(prior){
      if(prior.itemKey!==itemId)return {code:409,error:'Mã yêu cầu đã được dùng cho giao dịch khác.'};
      const balance=db.prepare('SELECT spirit_stones FROM game_states WHERE character_id=? AND user_id=?').get(characterId,req.user.id).spirit_stones;
      return {code:200,replayed:true,balance,item:{...JSON.parse(prior.itemJson),id:prior.inventoryItemId}};
    }
    const debit=db.prepare('UPDATE game_states SET spirit_stones=spirit_stones-?,updated_at=? WHERE character_id=? AND user_id=? AND spirit_stones>=?')
      .run(shopItem.price,now,characterId,req.user.id,shopItem.price);
    if(!debit.changes){
      const current=db.prepare('SELECT spirit_stones FROM game_states WHERE character_id=? AND user_id=?').get(characterId,req.user.id);
      return {code:409,error:'Không đủ linh thạch.',balance:current?.spirit_stones||0,required:shopItem.price};
    }
    const inventoryItemId=randomUUID();
    const item={...shopItem.item,templateId:shopItem.id,source:'shop'};
    db.prepare('INSERT INTO inventory_items(id,character_id,item_json,created_at) VALUES(?,?,?,?)').run(inventoryItemId,characterId,JSON.stringify(item),now);
    db.prepare('INSERT INTO shop_transactions(id,character_id,request_id,item_key,price,inventory_item_id,created_at) VALUES(?,?,?,?,?,?,?)')
      .run(randomUUID(),characterId,requestId,itemId,shopItem.price,inventoryItemId,now);
    const balance=db.prepare('SELECT spirit_stones FROM game_states WHERE character_id=? AND user_id=?').get(characterId,req.user.id).spirit_stones;
    return {code:200,replayed:false,balance,item:{...item,id:inventoryItemId}};
  })();
  if(result.code!==200)return res.status(result.code).json(result);
  res.json(result);
});

app.post('/api/game/encounters',auth,csrf,combatLimit,(req,res)=>{
  if(combatRestriction(req,res))return;
  const p=encounterStartSchema.safeParse(req.body);
  if(!p.success)return res.status(400).json({error:'Dữ liệu mở giao chiến không hợp lệ.'});
  const profile=combatProfiles[p.data.enemyId];
  if(!profile)return res.status(400).json({error:'Yêu thú không có trong danh mục máy chủ.'});
  const cid=p.data.characterId,now=Date.now();
  if(!owned(cid,req.user.id))return res.status(404).json({error:'Không tìm thấy nhân vật.'});
  const previous=db.prepare('SELECT last_defeated_at FROM enemy_cooldowns WHERE character_id=? AND enemy_id=?').get(cid,p.data.enemyId);
  if(previous&&now-previous.last_defeated_at<profile.cooldownMs)return res.status(429).json({error:'Yêu thú này chưa tái xuất.'});
  const active=db.prepare("SELECT id FROM combat_encounters WHERE character_id=? AND status='active' AND expires_at>? LIMIT 1").get(cid,now);
  if(active)return res.status(409).json({error:'Nhân vật đang ở trong một giao chiến khác.',encounterId:active.id});
  const character=db.prepare('SELECT data_json FROM characters WHERE id=? AND user_id=?').get(cid,req.user.id);
  const heroData=JSON.parse(character.data_json),gs=state(cid,req.user.id),items=Object.values(gs.equipment||{});
  const attackBonus=items.reduce((n,x)=>n+(Number(x.atk)||0),0),hpBonus=items.reduce((n,x)=>n+(Number(x.hp)||0),0),qiBonus=items.reduce((n,x)=>n+(Number(x.qi)||0),0);
  const realm=Math.max(1,Number(gs.realm)||1),maxHp=Math.min(1200,160+realm*5+hpBonus),maxQi=Math.min(500,100+realm*2+qiBonus);
  const st={version:1,sequence:0,lastActionAt:0,startedAt:now,
    player:{gender:heroData.gender,hp:maxHp,maxHp,qi:maxQi,maxQi,attack:Math.min(500,20+realm*1.5+attackBonus),defense:Math.min(250,6+Math.floor(realm/5)+Math.floor(hpBonus/12)),position:[0,0,0],invulnerableUntil:0,parryUntil:0},
    enemy:{name:profile.name,hp:profile.hp,maxHp:profile.hp,attack:profile.attack,defense:profile.defense,position:[0,0,2.5],phase:1,staggeredUntil:0},
    cooldowns:{attack:0,dodge:0,parry:0},nextEnemyAttackAt:now+profile.intervalMs};
  const id=randomUUID(),expires=now+10*60*1000;
  db.prepare("INSERT INTO combat_encounters(id,user_id,character_id,enemy_id,state_json,status,created_at,updated_at,expires_at) VALUES(?,?,?,?,?,'active',?,?,?)").run(id,req.user.id,cid,p.data.enemyId,JSON.stringify(st),now,now,expires);
  res.status(201).json({encounter:combatView({id,enemy_id:p.data.enemyId,status:'active',expires_at:expires},st)});
});
app.get('/api/game/encounters/:id',auth,combatLimit,(req,res)=>{
  const row=db.prepare('SELECT id,user_id,character_id,enemy_id,state_json,status,expires_at FROM combat_encounters WHERE id=? AND user_id=?').get(req.params.id,req.user.id);
  if(!row)return res.status(404).json({error:'Không tìm thấy giao chiến.'});
  if(row.status==='active'&&row.expires_at<=Date.now()){
    db.prepare("UPDATE combat_encounters SET status='expired',updated_at=? WHERE id=? AND status='active'").run(Date.now(),row.id);row.status='expired';
  }
  res.json({encounter:combatView(row,JSON.parse(row.state_json))});
});
app.post('/api/game/encounters/:id/action',auth,csrf,combatLimit,(req,res)=>{
  if(combatRestriction(req,res))return;
  const p=combatActionSchema.safeParse(req.body);
  if(!p.success){
    const suspicious=['damage','xp','loot','rarity','hp','position','teleport'].some(key=>Object.hasOwn(req.body||{},key));
    recordAntiCheat(req.user.id,'invalid_combat_payload',{severity:suspicious?3:1,metadata:{keys:Object.keys(req.body||{}).slice(0,16)}});
    return res.status(400).json({error:'Lệnh chiến đấu không hợp lệ.'});
  }
  const result=db.transaction(()=>{
    const row=db.prepare('SELECT id,user_id,character_id,enemy_id,state_json,status,expires_at FROM combat_encounters WHERE id=? AND user_id=?').get(req.params.id,req.user.id);
    if(!row)return {code:404,error:'Không tìm thấy giao chiến.'};
    if(row.status!=='active')return {code:409,error:'Giao chiến đã kết thúc.',status:row.status};
    const now=Date.now();
    if(row.expires_at<=now){
      db.prepare("UPDATE combat_encounters SET status='expired',updated_at=? WHERE id=? AND status='active'").run(now,row.id);
      return {code:410,error:'Giao chiến đã hết hạn.'};
    }
    const profile=combatProfiles[row.enemy_id],st=JSON.parse(row.state_json),a=p.data;
    if(!profile)return {code:400,error:'Cấu hình yêu thú không hợp lệ.'};
    if(a.sequence!==st.sequence+1){
      recordAntiCheat(req.user.id,a.sequence<=st.sequence?'combat_sequence_replay':'combat_sequence_gap',{characterId:row.character_id,encounterId:row.id,severity:a.sequence<=st.sequence?2:1,metadata:{received:a.sequence,expected:st.sequence+1}});
      return {code:409,error:'Sai thứ tự lệnh; hãy đồng bộ trạng thái máy chủ.',encounter:combatView(row,st)};
    }
    if(now-st.lastActionAt<120){
      recordAntiCheat(req.user.id,'combat_action_rate',{characterId:row.character_id,encounterId:row.id,severity:2,metadata:{elapsedMs:now-st.lastActionAt}});
      return {code:429,error:'Lệnh chiến đấu quá nhanh.'};
    }
    const distance=horizontalDistance(st.player.position,st.enemy.position);
    let damage=0,event=null,enemyAction=null;
    if(a.type==='move'){
      const len=Math.hypot(a.x,a.z),serverElapsedMs=Math.max(0,Math.min(250,now-st.lastActionAt));
      if(len>0&&serverElapsedMs>0){
        const step=6.5*(serverElapsedMs/1000);
        st.player.position[0]=Math.max(-500,Math.min(500,st.player.position[0]+a.x/len*step));
        st.player.position[2]=Math.max(-500,Math.min(500,st.player.position[2]+a.z/len*step));
      }
      event={type:'move',distance:horizontalDistance(st.player.position,st.enemy.position),serverElapsedMs,serverSpeed:6.5};
    }else if(a.type==='attack'){
      if(now<st.cooldowns.attack)return {code:429,error:'Đòn đánh thường đang hồi chiêu.'};
      if(distance>3.6)return {code:409,error:'Mục tiêu nằm ngoài tầm đánh.'};
      st.cooldowns.attack=now+450;damage=Math.max(1,Math.round(st.player.attack-profile.defense));st.enemy.hp=Math.max(0,st.enemy.hp-damage);event={type:'hit',damage};
    }else if(a.type==='skill'){
      const skill=combatSkills[a.skillId];
      if(!skill)return {code:400,error:'Kỹ năng không tồn tại.'};
      if(skill.gender&&skill.gender!==st.player.gender)return {code:403,error:'Kỹ năng không thuộc bộ chiêu thức của nhân vật.'};
      if(now<(st.cooldowns[a.skillId]||0))return {code:429,error:'Kỹ năng đang hồi chiêu.'};
      if(st.player.qi<skill.qi)return {code:409,error:'Không đủ linh lực.'};
      if(distance>skill.range)return {code:409,error:'Mục tiêu nằm ngoài tầm kỹ năng.'};
      st.player.qi-=skill.qi;st.cooldowns[a.skillId]=now+skill.cooldownMs;
      damage=Math.max(1,Math.round(st.player.attack*skill.multiplier-profile.defense));st.enemy.hp=Math.max(0,st.enemy.hp-damage);event={type:'skill_hit',skillId:a.skillId,damage};
    }else if(a.type==='dodge'){
      if(now<st.cooldowns.dodge)return {code:429,error:'Né tránh đang hồi chiêu.'};
      st.cooldowns.dodge=now+1000;st.player.invulnerableUntil=now+450;
      const dx=st.player.position[0]-st.enemy.position[0],dz=st.player.position[2]-st.enemy.position[2],len=Math.hypot(dx,dz)||1;
      st.player.position[0]=Math.max(-500,Math.min(500,st.player.position[0]+dx/len*1.8));st.player.position[2]=Math.max(-500,Math.min(500,st.player.position[2]+dz/len*1.8));
      event={type:'dodge',invulnerableUntil:st.player.invulnerableUntil};
    }else if(a.type==='parry'){
      if(now<st.cooldowns.parry)return {code:429,error:'Đỡ đòn đang hồi chiêu.'};
      st.cooldowns.parry=now+2200;st.player.parryUntil=now+350;event={type:'parry_ready',parryUntil:st.player.parryUntil};
    }
    st.sequence=a.sequence;st.lastActionAt=now;
    const ratio=st.enemy.hp/st.enemy.maxHp,newPhase=ratio<=.2?3:ratio<=.6?2:1;
    if(profile.boss&&newPhase!==st.enemy.phase){st.enemy.phase=newPhase;event={type:'boss_phase',phase:newPhase,damage};}
    let status='active',drop=null;
    if(st.enemy.hp<=0){
      status='victory';
      const base=db.prepare('SELECT xp,realm FROM game_states WHERE character_id=? AND user_id=?').get(row.character_id,req.user.id);
      let xp=base.xp+profile.xp,realmNo=base.realm;
      while(xp>=realmNo*100&&realmNo<1000){xp-=realmNo*100;realmNo++;}
      db.prepare('UPDATE game_states SET xp=?,realm=?,spirit_stones=spirit_stones+?,kills=kills+1,boss_defeated=CASE WHEN ? THEN 1 ELSE boss_defeated END,updated_at=? WHERE character_id=? AND user_id=?')
        .run(xp,realmNo,profile.spiritStones||0,profile.boss?1:0,now,row.character_id,req.user.id);
      db.prepare('INSERT INTO enemy_cooldowns(character_id,enemy_id,last_defeated_at) VALUES(?,?,?) ON CONFLICT(character_id,enemy_id) DO UPDATE SET last_defeated_at=excluded.last_defeated_at').run(row.character_id,row.enemy_id,now);
      if(Math.random()<profile.drop){const item=rollItem(profile.boss),dropId=randomUUID(),dropExpires=now+3600000;db.prepare('INSERT INTO loot_drops(id,character_id,item_json,expires_at) VALUES(?,?,?,?)').run(dropId,row.character_id,JSON.stringify(item),dropExpires);drop={id:dropId,item,expiresAt:dropExpires};}
    }else if(now>=st.nextEnemyAttackAt){
      const multiplier=st.enemy.phase===3?1.5:st.enemy.phase===2?1.2:1,enemyDamage=Math.max(1,Math.round(profile.attack*multiplier-st.player.defense*.45));
      if(st.player.parryUntil>=now){enemyAction={type:'parried',damage:0};st.enemy.staggeredUntil=now+900;st.nextEnemyAttackAt=now+profile.intervalMs+900;}
      else if(st.player.invulnerableUntil>=now){enemyAction={type:'dodged',damage:0};st.nextEnemyAttackAt=now+profile.intervalMs;}
      else{st.player.hp=Math.max(0,st.player.hp-enemyDamage);enemyAction={type:'enemy_hit',damage:enemyDamage};st.nextEnemyAttackAt=now+profile.intervalMs;if(st.player.hp<=0)status='defeat';}
    }
    const updated={...row,status,expires_at:row.expires_at};
    db.prepare("UPDATE combat_encounters SET state_json=?,status=?,updated_at=? WHERE id=? AND user_id=? AND status='active'").run(JSON.stringify(st),status,now,row.id,req.user.id);
    return {code:200,characterId:row.character_id,encounter:combatView(updated,st),combatEvent:event,enemyAction,drop};
  })();
  if(result.code!==200)return res.status(result.code).json({error:result.error,status:result.status,encounter:result.encounter});
  res.json({encounter:result.encounter,combatEvent:result.combatEvent,enemyAction:result.enemyAction,drop:result.drop,state:state(result.characterId,req.user.id)});
});
app.post('/api/game/enemies/:enemyId/defeat',auth,csrf,gameLimit,(_req,res)=>res.status(410).json({error:'Không nhận sự kiện hạ quái từ client. Hãy mở encounter và gửi action để máy chủ tự xác thực combat.'}));
app.post('/api/game/loot/:dropId/claim',auth,csrf,gameLimit,(req,res)=>{
  const cid=String(req.body?.characterId||'');
  if(!z.string().uuid().safeParse(cid).success||Object.keys(req.body||{}).some(k=>k!=='characterId'))return res.status(400).json({error:'Yêu cầu nhặt vật phẩm không hợp lệ.'});
  if(!owned(cid,req.user.id))return res.status(404).json({error:'Không tìm thấy nhân vật.'});
  const now=Date.now();
  const item=db.transaction(()=>{
    const drop=db.prepare('SELECT item_json,expires_at,claimed_at FROM loot_drops WHERE id=? AND character_id=?').get(req.params.dropId,cid);
    if(!drop||drop.claimed_at||drop.expires_at<=now)return null;
    const parsed=JSON.parse(drop.item_json),id=randomUUID();
    db.prepare('INSERT INTO inventory_items(id,character_id,item_json,created_at) VALUES(?,?,?,?)').run(id,cid,JSON.stringify(parsed),now);
    db.prepare('UPDATE loot_drops SET claimed_at=? WHERE id=? AND claimed_at IS NULL').run(now,req.params.dropId);
    db.prepare('UPDATE game_states SET loot_count=loot_count+1,updated_at=? WHERE character_id=? AND user_id=?').run(now,cid,req.user.id);
    return {...parsed,id};
  })();
  if(!item)return res.status(404).json({error:'Vật phẩm đã hết hạn, đã nhặt hoặc không thuộc về bạn.'});
  res.json({item,state:state(cid,req.user.id)});
});
app.post('/api/game/equipment',auth,csrf,gameLimit,(req,res)=>{
  const p=equipSchema.safeParse(req.body);
  if(!p.success)return res.status(400).json({error:'Dữ liệu trang bị không hợp lệ.'});
  if(!owned(p.data.characterId,req.user.id))return res.status(404).json({error:'Không tìm thấy nhân vật.'});
  const item=db.prepare('SELECT item_json FROM inventory_items WHERE id=? AND character_id=?').get(p.data.itemId,p.data.characterId);
  if(!item)return res.status(404).json({error:'Vật phẩm không nằm trong túi đồ.'});
  if(JSON.parse(item.item_json).slot!==p.data.slot)return res.status(400).json({error:'Ô trang bị không khớp vật phẩm.'});
  db.prepare('INSERT INTO equipment(character_id,slot,item_id) VALUES(?,?,?) ON CONFLICT(character_id,slot) DO UPDATE SET item_id=excluded.item_id').run(p.data.characterId,p.data.slot,p.data.itemId);
  res.json({state:state(p.data.characterId,req.user.id)});
});
app.use((err,_req,res,_next)=>{if(!PROD)console.error(err.message);res.status(400).json({error:'Yêu cầu không hợp lệ.'})});
const httpServer=app.listen(PORT,HOST,()=>console.log('THIEN MENH API listening on ' + HOST + ':' + PORT));
httpServer.headersTimeout=10000;
httpServer.requestTimeout=15000;
httpServer.keepAliveTimeout=5000;
httpServer.maxRequestsPerSocket=1000;

