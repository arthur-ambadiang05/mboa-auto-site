import {createHash} from 'node:crypto';
import {cpSync,readFileSync,readdirSync,writeFileSync} from 'node:fs';
import {join,resolve} from 'node:path';

// Version the client scripts which construct WhatsApp links. An older browser
// or edge cache must not replace the corrected static links with stale links.
export function versionContactScripts(output) {
 const names=['script.js','catalog-dynamic.js','growth.js','vehicle-dynamic.js','booking.js','diaspora.js','reparations.js'];
 const versions=new Map();
 for(const name of names){
  const original=resolve(output,name);
  const hash=createHash('sha256').update(readFileSync(original)).digest('hex').slice(0,12);
  const version=name.replace(/\.js$/,'-'+hash+'.js');
  cpSync(original,resolve(output,version));
  versions.set(name,version);
 }
 function visit(dir){
  for(const entry of readdirSync(dir,{withFileTypes:true})){
   const file=join(dir,entry.name);
   if(entry.isDirectory()){if(entry.name!=='assets')visit(file);continue;}
   if(!entry.name.endsWith('.html'))continue;
   const html=readFileSync(file,'utf8');
   const changed=html.replace(/(<script\b[^>]*\bsrc\s*=\s*["'])(\/?)([a-z-]+\.js)(["'])/gi,(all,open,prefix,name,close)=>versions.has(name)?open+prefix+versions.get(name)+close:all);
   if(changed!==html)writeFileSync(file,changed);
  }
 }
 visit(output);
}
