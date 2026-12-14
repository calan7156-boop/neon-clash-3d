import { readFile, readdir, mkdir, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
const root=path.dirname(fileURLToPath(import.meta.url));
const dist=path.join(root,'dist');
const files={};
for(const relative of ['', 'vendor']){
  for(const entry of await readdir(path.join(dist,relative),{withFileTypes:true})){
    if(!entry.isFile() || !/\.(?:html|js|css|txt|jpg)$/i.test(entry.name)) continue;
    const name=path.posix.join(relative,entry.name);
    files['/'+name]=await readFile(path.join(dist,name),name.endsWith('.jpg') ? 'base64' : 'utf8');
  }
}
const handler=await readFile(path.join(root,'worker/relay.mjs'),'utf8');
await mkdir(path.join(dist,'server'),{recursive:true});
await writeFile(path.join(dist,'server/index.js'),'const assets='+JSON.stringify(files)+';\n'+handler);
