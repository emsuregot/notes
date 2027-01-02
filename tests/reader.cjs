// Run from either checkout with node tests/reader.cjs
const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict');
const notes=fs.existsSync('view.js');
const reader=fs.readFileSync(notes?'view.js':'common.js','utf8');
const media=fs.readFileSync(notes?'md.js':'site.js','utf8');
const ctx=vm.createContext({URL, escapeHtml:String,esc:String,fixLink:String,safeUrl:String});
function fn(src,name){
 const i=src.indexOf('function '+name+'(');
 assert.ok(i>=0,name);
 // Some legacy readers have unindented inner blocks.
 let end=src.indexOf('\n}',i);
 while(end>=0){
   try { new vm.Script(src.slice(i,end+2)).runInContext(ctx); return; }
   catch(error) { if(!(error instanceof SyntaxError))throw error; }
   end=src.indexOf('\n}',end+2);
 }
 throw Error('Cannot load '+name);
}
for(const name of ['tagKey','tagWithin','tagParts','relPlain','kbarProp','kbarParse','kbarPlain'])fn(reader,name);
vm.runInContext(reader.slice(reader.indexOf('const searchFields ='),reader.indexOf('function publicRows(')),ctx);
for(const name of ['j41URL','j41Find','jdRows','jdPlain','jdModel'])fn(reader,name);
const list=[{title:'Café notebook',id:'a',kind:'note',aliases:['Old name'],tags:['history/Rome'],path:['Greek'],body:'[[post:b#start|b]]'},
 {title:'Cafe',id:'b',kind:'post',body:'https://notes.jeffnet.blog/a?utm_source=post.\n\n~~~js\n[[other]]\n~~~'},
 {title:'Other',id:'other',kind:'note',tags:['cafe'],body:'cafe cafe'}];
const ids=q=>Array.from(ctx.kbarRun(list,q).results,x=>x.item.id);
assert.deepEqual(ids('in:title cafe'),['b','a']);
assert.deepEqual(ids('tag:history -zzz'),['a']);
assert.deepEqual(ids('"old name"'),['a']);
assert.deepEqual(ids('kind:post cafe'),['b']);
assert.deepEqual(ids('folder:greek cafe'),['a']);
assert.equal(ctx.j41Find(list,'old name.md').id,'a');
assert.equal(ctx.j41Find([...list,{...list[0],id:'d'}],'old name'),false);
assert.equal(ctx.j41Find([...list,{title:'Old name',id:'d'}],'old name').id,'d');
const model=ctx.jdModel(ctx.jdRows(list));
assert.ok(model.incoming.get('p:b').has('n:a'));
assert.ok(model.incoming.get('n:a').has('p:b'));
assert.equal(model.incoming.get('n:other').size,0);
assert.equal(ctx.j41URL('https://other.example/a'),undefined);
for(const name of ['pictureLabel','imageHtml','parseImageLine','renderImages'])fn(media,name);
const image=ctx.renderImages(['![Evening|420](https://example.org/a.jpg)']);
assert.ok(image.includes('data-jn-width="420"') && image.includes('<figcaption>Evening</figcaption>') && image.includes('alt="Evening"'));
assert.ok(!ctx.imageHtml('Bad|400;red','test').includes('style='));
assert.ok(ctx.imageHtml('button: JEFFNET','/icon.png').includes('width="88"'));
let calls=0;
ctx.fetch=async()=>{calls++;return {ok:true,json:()=>({})}};
vm.runInContext(reader.slice(reader.indexOf('const readerIndexes ='),reader.indexOf('function readerIndex(')),ctx);
fn(reader,'readerIndex');
assert.equal(ctx.readerIndex('https://jeffnet.blog'),ctx.readerIndex('https://jeffnet.blog'));
assert.equal(calls,1);
console.log('Search, links, backlinks, media and manifest reuse passed');
