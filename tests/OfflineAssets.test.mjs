import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFile,readdir,access} from 'node:fs/promises';
const root=new URL('../wwwroot/',import.meta.url);
test('offline shell contains the complete current module graph, including social and durations',async()=>{
  const worker=await readFile(new URL('sw.js',root),'utf8');
  const list=worker.slice(worker.indexOf('const files = ['),worker.indexOf('];'));
  const cached=new Set([...list.matchAll(/'([^']+)'/g)].map(m=>m[1]));
  for(const asset of cached)if(asset!=='/')await access(new URL(asset.slice(1).split('?')[0],root));
  for(const name of await readdir(root)){
    if(!name.endsWith('.js')&&!name.endsWith('.html'))continue;
    const source=await readFile(new URL(name,root),'utf8');
    const imports=[...source.matchAll(/(?:from\s*|import\(\s*)['"]\.\/([^'"]+)['"]/g)].map(m=>'/'+m[1]);
    if(name==='index.html')imports.push(...[...source.matchAll(/(?:src|href)="(\/[^"#]+)"/g)].map(m=>m[1]));
    for(const asset of imports)assert.ok(cached.has(asset),name+' requires an uncached asset: '+asset);
  }
  assert.ok([...cached].some(p=>p.startsWith('/social.js?')));
  assert.ok([...cached].some(p=>p.startsWith('/session-duration.js?')));
  assert.doesNotMatch(worker,/skipWaiting\(/,'An active offline workout must not be forcefully reloaded');
});
