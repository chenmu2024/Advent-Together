import {DatabaseSync} from 'node:sqlite';
import fs from 'node:fs';
export function makeDb(){
 const sql=new DatabaseSync(':memory:');
 for(const file of fs.readdirSync('migrations').filter(p=>p.endsWith('.sql')).sort())sql.exec(fs.readFileSync('migrations/'+file,'utf8'));
 const db={prepare(query){return {bind(...args){const s=sql.prepare(query);return {first:async()=>s.get(...args)??null,all:async()=>({results:s.all(...args)}),run:async()=>({meta:{changes:Number(s.run(...args).changes)}}),rawRun:()=>s.run(...args)}}}},async batch(stmts){sql.exec('BEGIN');try{const result=stmts.map(s=>({meta:{changes:Number(s.rawRun().changes)}}));sql.exec('COMMIT');return result}catch(e){sql.exec('ROLLBACK');throw e}}};
 return {db,sql};
}
