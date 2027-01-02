// Run from Notes with node tests/katharsis.cjs
const vm=require('node:vm'), assert=require('node:assert/strict'), fs=require('node:fs');
const code=fs.readFileSync('view.js','utf8');
const ctx=vm.createContext({Date:class extends Date {static now(){return Date.parse('2027-01-02T06:00:00Z')}}});
for(const name of ['noteId','jumpToHeading','nowStamp','entryStamp','isScheduled']){
  vm.runInContext(code.match(new RegExp('^function '+name+'\\([^]*?^}\\n\\n', 'm'))[0],ctx);
}
for(const [route,id] of [['/',''],['/#folder-a',''],['/#abc','abc'],['/#/abc','abc'],['/a.html','a'],['/raybear#50%','raybear'],['/%ZZ',null],['/ray.bear',null],['/ray/bear',null]]){
  ctx.location=new URL(route,'https://example.org');
  assert.equal(ctx.noteId(),id,route);
  if(route.includes('#50%'))ctx.jumpToHeading();
}
assert.equal(ctx.isScheduled({date:'2027-01-02',time:'9:00'}),false);
assert.equal(ctx.isScheduled({date:'2027-01-02',time:'11:31'}),true);
for(const file of ['index.html','404.html']){
  const html=fs.readFileSync(file,'utf8');
  for(const icon of ['favicon.ico','favicon.png','apple-touch-icon.png'])assert.ok(html.includes('/'+icon));
}
console.log('Notes routing, heading, time and favicon checks passed');
