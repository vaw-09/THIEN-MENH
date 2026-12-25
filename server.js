import 'dotenv/config';
import express from 'express';
import helmet from 'helmet';
import cors from 'cors';
import { rateLimit } from 'express-rate-limit';
import argon2 from 'argon2';
import bcrypt from 'bcryptjs';
import Database from 'better-sqlite3';
import { z } from 'zod';
import { randomBytes, randomUUID, createHash, createHmac, timingSafeEqual } from 'node:crypto';
import { chmodSync, mkdirSync, readFileSync } from 'node:fs';
import { dirname, resolve, sep } from 'node:path';

process.umask(0o077);
const PORT = Number(process.env.PORT || 8787);
const PROD = process.env.NODE_ENV === 'production';
const TTL = 7 * 24 * 60 * 60 * 1000;
const COOKIE = PROD ? '__Host-tm_session' : 'tm_session';
const secureCookie = PROD;
const proxyHops = Number(process.env.TRUST_PROXY_HOPS || (PROD ? 1 : 0));
const origins = new Set((process.env.CORS_ORIGINS || (PROD ? '' : 'http://localhost:' + PORT)).split(',').map(x => x.trim()).filter(Boolean));
if (PROD && (!origins.size || [...origins].some(x => !x.startsWith('https://')))) throw new Error('Set exact HTTPS CORS_ORIGINS before production startup.');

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
  "CREATE TABLE IF NOT EXISTS loot_drops(id TEXT PRIMARY KEY, character_id TEXT NOT NULL REFERENCES characters(id) ON DELETE CASCADE, item_json TEXT NOT NULL, expires_at INTEGER NOT NULL, claimed_at INTEGER)"
].join(';'));
if (!db.pragma('table_info(users)').some(c => c.name === 'role')) db.exec("ALTER TABLE users ADD COLUMN role TEXT NOT NULL DEFAULT 'user'");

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
  res.setHeader('Content-Security-Policy', "default-src 'self'; script-src 'self' 'nonce-" + nonce + "' https://cdn.jsdelivr.net; style-src 'self' 'unsafe-inline' https://fonts.googleapis.com; font-src 'self' https://fonts.gstatic.com data:; img-src 'self' data: blob:; connect-src 'self' https://cdn.jsdelivr.net; media-src 'self' blob:; worker-src 'self' blob:; object-src 'none'; base-uri 'self'; frame-ancestors 'none'; form-action 'self'");
  res.setHeader('Permissions-Policy','camera=(), microphone=(), geolocation=()');
  next();
});
app.use(cors({
  origin(origin,cb){ if (!origin || origins.has(origin)) return cb(null,true); return cb(new Error('Origin is not allowed')); },
  credentials:true, methods:['GET','POST','PUT','DELETE'], allowedHeaders:['Content-Type','X-CSRF-Token']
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

const apiLimit=rateLimit({windowMs:60000,limit:90,standardHeaders:'draft-7',legacyHeaders:false});
const authLimit=rateLimit({windowMs:15*60000,limit:8,skipSuccessfulRequests:true,standardHeaders:'draft-7',legacyHeaders:false});
const registerLimit=rateLimit({windowMs:3600000,limit:4,standardHeaders:'draft-7',legacyHeaders:false});
const gameLimit=rateLimit({windowMs:60000,limit:35,standardHeaders:'draft-7',legacyHeaders:false});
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
const defeatSchema=z.object({characterId:z.string().uuid(),position:z.array(z.number().finite().min(-500).max(500)).length(3).optional()}).strict();
const equipSchema=z.object({characterId:z.string().uuid(),itemId:z.string().uuid(),slot:z.enum(['weapon','armor','accessory'])}).strict();
const argonOptions={type:argon2.argon2id,memoryCost:19456,timeCost:2,parallelism:1};
const dummyHash=await argon2.hash('not-a-real-user-password-for-timing',argonOptions);
const tokenHash=x=>createHash('sha256').update(x).digest('hex');
const parseCookies=h=>Object.fromEntries((h||'').split(';').map(x=>x.trim()).filter(Boolean).map(x=>{const i=x.indexOf('=');return i<0?[x,'']:[x.slice(0,i),decodeURIComponent(x.slice(i+1))]}));
const csrfFor=t=>createHmac('sha256',t).update('thien-menh-csrf-v1').digest('base64url');
function setCookie(res,t,maxAge=Math.floor(TTL/1000)){
  const parts=[COOKIE+'='+encodeURIComponent(t),'Path=/','HttpOnly','SameSite=Strict','Max-Age='+maxAge];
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
  const token=parseCookies(req.headers.cookie)[COOKIE];
  if(!token||token.length>256)return res.status(401).json({error:'Vui lòng đăng nhập.'});
  const now=Date.now();
  const row=db.prepare("SELECT s.id AS sid,s.user_id,u.username,u.role,s.last_seen_at FROM sessions s JOIN users u ON u.id=s.user_id WHERE s.token_hash=? AND s.revoked_at IS NULL AND s.expires_at>?").get(tokenHash(token),now);
  if(!row){clearCookie(res);return res.status(401).json({error:'Phiên đăng nhập đã hết hạn hoặc bị thu hồi.'})}
  if(now-row.last_seen_at>300000)db.prepare('UPDATE sessions SET last_seen_at=? WHERE id=?').run(now,row.sid);
  req.user={id:row.user_id,username:row.username,role:row.role,sessionId:row.sid};
  next();
}
function csrf(req,res,next){
  const token=parseCookies(req.headers.cookie)[COOKIE]||'',given=req.get('x-csrf-token')||'';
  if(!token||given.length<32||given.length>128)return res.status(403).json({error:'Thiếu mã CSRF.'});
  const a=Buffer.from(tokenHash(given),'hex'),b=Buffer.from(tokenHash(csrfFor(token)),'hex');
  if(a.length!==b.length||!timingSafeEqual(a,b))return res.status(403).json({error:'Mã CSRF không hợp lệ.'});
  next();
}
const role=(...roles)=>(req,res,next)=>roles.includes(req.user.role)?next():res.status(403).json({error:'Không đủ quyền.'});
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
function rollItem(boss){
  let x=gear[0];
  if(boss)x=gear[4];
  else {const n=Math.random();x=n<.48?gear[0]:n<.76?gear[1]:n<.94?gear[2]:gear[3]}
  return {...x,id:randomUUID()};
}
const owned=(cid,uid)=>db.prepare('SELECT id FROM characters WHERE id=? AND user_id=?').get(cid,uid);
function ensureState(cid,uid){db.prepare('INSERT OR IGNORE INTO game_states(character_id,user_id,updated_at) VALUES(?,?,?)').run(cid,uid,Date.now())}
function state(cid,uid){
  ensureState(cid,uid);
  const base=db.prepare('SELECT xp,realm,kills,loot_count AS lootCount,boss_defeated AS bossDefeated,updated_at AS updatedAt FROM game_states WHERE character_id=? AND user_id=?').get(cid,uid);
  const inventory=db.prepare('SELECT id,item_json FROM inventory_items WHERE character_id=? ORDER BY created_at').all(cid).map(x=>({...JSON.parse(x.item_json),id:x.id}));
  const equipment={};
  for(const x of db.prepare('SELECT e.slot,i.id,i.item_json FROM equipment e JOIN inventory_items i ON i.id=e.item_id WHERE e.character_id=?').all(cid))equipment[x.slot]={...JSON.parse(x.item_json),id:x.id};
  const drops=db.prepare('SELECT id,item_json,expires_at AS expiresAt FROM loot_drops WHERE character_id=? AND claimed_at IS NULL AND expires_at>?').all(cid,Date.now()).map(x=>({id:x.id,item:JSON.parse(x.item_json),expiresAt:x.expiresAt}));
  return {...base,bossDefeated:!!base.bossDefeated,inventory,equipment,unclaimedDrops:drops};
}
app.get(['/', '/index.html'],(req,res,next)=>{
  try{let html=readFileSync(resolve(publicDir,'index.html'),'utf8');html=html.replace(/<script\b/gi,'<script nonce="'+res.locals.nonce+'"');res.type('html').send(html)}catch(e){next(e)}
});
app.use(express.static(publicDir,{index:false,dotfiles:'deny',maxAge:PROD?'1h':0}));
app.get('/api/health',(_req,res)=>res.json({ok:true,service:'thien-menh-api',version:2}));
app.post('/api/auth/register',registerLimit,async(req,res)=>{
  const p=registerSchema.safeParse(req.body);
  if(!p.success||Buffer.byteLength(p.data?.password||'','utf8')>72)return res.status(400).json({error:'Tên tài khoản không hợp lệ hoặc mật khẩu cần ít nhất 12 ký tự.'});
  const username=p.data.username.toLowerCase();
  try{
    const id=randomUUID(),hash=await argon2.hash(p.data.password.normalize('NFKC'),argonOptions);
    db.prepare("INSERT INTO users(id,username,password_hash,role,created_at) VALUES(?,?,?,'user',?)").run(id,username,hash,Date.now());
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
app.get('/api/auth/csrf',auth,(req,res)=>res.setHeader('Cache-Control','no-store').json({csrfToken:csrfFor(parseCookies(req.headers.cookie)[COOKIE])}));
app.post('/api/auth/logout',auth,csrf,(req,res)=>{db.prepare('UPDATE sessions SET revoked_at=? WHERE id=?').run(Date.now(),req.user.sessionId);clearCookie(res);res.json({ok:true})});
app.post('/api/auth/logout-all',auth,csrf,(req,res)=>{db.prepare('UPDATE sessions SET revoked_at=? WHERE user_id=? AND revoked_at IS NULL').run(Date.now(),req.user.id);clearCookie(res);res.json({ok:true})});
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
app.get('/api/admin/metrics',auth,role('admin'),(_req,res)=>res.json({users:db.prepare('SELECT COUNT(*) AS n FROM users').get().n,characters:db.prepare('SELECT COUNT(*) AS n FROM characters').get().n}));
app.get('/api/game/state',auth,gameLimit,(req,res)=>{
  const cid=String(req.query.characterId||'');
  if(!z.string().uuid().safeParse(cid).success)return res.status(400).json({error:'characterId không hợp lệ.'});
  if(!owned(cid,req.user.id))return res.status(404).json({error:'Không tìm thấy nhân vật.'});
  res.json({state:state(cid,req.user.id)});
});
app.post('/api/game/enemies/:enemyId/defeat',auth,csrf,gameLimit,(req,res)=>{
  const p=defeatSchema.safeParse(req.body),enemy=enemies[req.params.enemyId];
  if(!p.success)return res.status(400).json({error:'Sự kiện chiến đấu không hợp lệ.'});
  if(!enemy)return res.status(400).json({error:'Yêu thú không có trong danh mục máy chủ.'});
  const cid=p.data.characterId,now=Date.now();
  if(!owned(cid,req.user.id))return res.status(404).json({error:'Không tìm thấy nhân vật.'});
  const result=db.transaction(()=>{
    ensureState(cid,req.user.id);
    const prev=db.prepare('SELECT last_defeated_at FROM enemy_cooldowns WHERE character_id=? AND enemy_id=?').get(cid,req.params.enemyId);
    if(prev&&now-prev.last_defeated_at<enemy.cooldown)return {cooldown:true};
    if(enemy.boss&&db.prepare('SELECT boss_defeated FROM game_states WHERE character_id=?').get(cid).boss_defeated)return {done:true};
    const minute='m:'+Math.floor(now/60000),day='d:'+new Date(now).toISOString().slice(0,10);
    const m=db.prepare('SELECT event_count AS n FROM game_event_limits WHERE character_id=? AND window_key=?').get(cid,minute)?.n||0;
    const d=db.prepare('SELECT event_count AS n FROM game_event_limits WHERE character_id=? AND window_key=?').get(cid,day)?.n||0;
    if(m>=10||d>=250)return {limited:true};
    for(const key of [minute,day])db.prepare('INSERT INTO game_event_limits(character_id,window_key,event_count) VALUES(?,?,1) ON CONFLICT(character_id,window_key) DO UPDATE SET event_count=event_count+1').run(cid,key);
    db.prepare('INSERT INTO enemy_cooldowns(character_id,enemy_id,last_defeated_at) VALUES(?,?,?) ON CONFLICT(character_id,enemy_id) DO UPDATE SET last_defeated_at=excluded.last_defeated_at').run(cid,req.params.enemyId,now);
    const s=db.prepare('SELECT xp,realm FROM game_states WHERE character_id=?').get(cid);
    let xp=s.xp+enemy.xp,realmNo=s.realm;
    while(xp>=realmNo*100&&realmNo<1000){xp-=realmNo*100;realmNo++}
    db.prepare('UPDATE game_states SET xp=?,realm=?,kills=kills+1,boss_defeated=CASE WHEN ? THEN 1 ELSE boss_defeated END,updated_at=? WHERE character_id=? AND user_id=?').run(xp,realmNo,enemy.boss?1:0,now,cid,req.user.id);
    let drop=null;
    if(Math.random()<enemy.drop){const item=rollItem(enemy.boss),id=randomUUID(),expires=now+3600000;db.prepare('INSERT INTO loot_drops(id,character_id,item_json,expires_at) VALUES(?,?,?,?)').run(id,cid,JSON.stringify(item),expires);drop={id,item,expiresAt:expires}}
    return {drop};
  })();
  if(result.cooldown)return res.status(429).json({error:'Yêu thú này chưa tái xuất.'});
  if(result.limited)return res.status(429).json({error:'Đã đạt giới hạn nhận thưởng.'});
  if(result.done)return res.status(409).json({error:'Boss đã được ghi nhận bị đánh bại.'});
  res.json({drop:result.drop||null,state:state(cid,req.user.id),visualPosition:p.data.position||null});
});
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
app.listen(PORT,()=>console.log('THIEN MENH API listening on :' + PORT));
