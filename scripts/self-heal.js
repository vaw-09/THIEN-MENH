import Database from 'better-sqlite3';
import { chmodSync, existsSync, statSync } from 'node:fs';
import { resolve, sep } from 'node:path';

const dbPath=resolve(process.env.DB_FILE||'./data/thien-menh.sqlite');
const publicDir=resolve(process.cwd(),'public');
const checkOnly=process.argv.includes('--check');
if(dbPath===publicDir||dbPath.startsWith(publicDir+sep))throw new Error('Refusing to open a database inside public/.');
if(!existsSync(dbPath))throw new Error('Database does not exist; refusing to create an empty replacement.');
const db=new Database(dbPath,{fileMustExist:true,timeout:5000});
try{
  const integrity=db.pragma('quick_check');
  const ok=integrity.length>0&&integrity.every(row=>Object.values(row)[0]==='ok');
  if(!ok)throw new Error('SQLite quick_check failed. No automatic data rewrite was attempted; restore a verified backup and investigate.');
  const now=Date.now();
  const before={
    expiredEncounters:db.prepare("SELECT COUNT(*) AS n FROM combat_encounters WHERE status='active' AND expires_at<=?").get(now).n,
    expiredLoot:db.prepare('SELECT COUNT(*) AS n FROM loot_drops WHERE expires_at<?').get(now).n,
    staleSessions:db.prepare('SELECT COUNT(*) AS n FROM sessions WHERE (expires_at<? OR revoked_at IS NOT NULL) AND last_seen_at<?').get(now-30*86400000,now-30*86400000).n
  };
  if(!checkOnly){
    db.transaction(()=>{
      db.prepare("UPDATE combat_encounters SET status='expired',updated_at=? WHERE status='active' AND expires_at<=?").run(now,now);
      db.prepare('DELETE FROM loot_drops WHERE expires_at<? OR (claimed_at IS NOT NULL AND claimed_at<?)').run(now,now-86400000);
      db.prepare('DELETE FROM sessions WHERE (expires_at<? OR revoked_at IS NOT NULL) AND last_seen_at<?').run(now-30*86400000,now-30*86400000);
      db.prepare('DELETE FROM anti_cheat_events WHERE created_at<?').run(now-90*86400000);
      db.prepare('DELETE FROM anti_cheat_state WHERE restricted_until<? AND updated_at<?').run(now,now-90*86400000);
    })();
    db.pragma('wal_checkpoint(PASSIVE)');
    chmodSync(dbPath,0o600);
  }
  const stats=statSync(dbPath);
  process.stdout.write(JSON.stringify({ok:true,mode:checkOnly?'check':'safe-cleanup',integrity:'ok',databaseBytes:stats.size,actions:before,modified:!checkOnly})+'\n');
}finally{db.close()}
