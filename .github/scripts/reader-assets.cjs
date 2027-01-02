// Run from the repository root on trusted main only. Browser clients read JSON.
const fs=require('node:fs'), path=require('node:path'), crypto=require('node:crypto'),vm=require('node:vm');
const {execFileSync:run}=require('node:child_process');
const digest=b=>crypto.createHash('sha256').update(b).digest('hex').slice(0,20);
function publicPosts(rows,now){
 const all=new Map(),deny=new Set();
 const blocked=o=>o&&(['private','draft','hidden','unlisted','disabled'].some(k=>/^(1|true|yes)$/i.test(String(o[k]).trim()))||
  ['published','publish','public','enabled'].some(k=>/^(0|false|no)$/i.test(String(o[k]).trim()))||
  [o.status,o.visibility].some(x=>/^(private|draft|hidden|unlisted|disabled|scheduled)$/i.test(String(x).trim())));
 for(const row of rows){
  const id=row?.slug;
  if(typeof id!=='string'||!/^([\p{L}\p{N}_.-]+)$/u.test(id))continue;
  if(blocked(row)||blocked(row.props)||String(row.folder||'').split('/').some(s=>s.trim().toLowerCase()==='private')||
   (row.date&&String(row.date)+' '+String(row.time||'00:00').padStart(5,'0')>now)){deny.add(id);continue}
  if(!all.has(id))all.set(id,row);
 }
 return [...all.values()].filter(r=>!deny.has(r.slug));
}
function build(){
 if(fs.existsSync('posts.js')){
  const rows=vm.runInNewContext(fs.readFileSync('posts.js','utf8')+'\n;posts',{}, {timeout:3000});
  const now=new Date(Date.now()+19800000).toISOString().slice(0,16).replace('T',' ');
  fs.writeFileSync('public-posts.json',JSON.stringify({version:1,posts:publicPosts(rows,now)})+'\n');
 }
 const media={},out='reader-images';
 fs.mkdirSync(out,{recursive:true});
 const tool=process.env.JEFFNET_CONVERT||'convert';
 function scan(dir){
  for(const file of fs.readdirSync(dir,{withFileTypes:true})){
   const src=path.join(dir,file.name);
   if(file.isDirectory()){scan(src);continue}
   if(!file.isFile()||!(/\.(jpe?g|png|webp)$/i.test(src))||/[\[\]%]/.test(src))continue;
   const bytes=fs.statSync(src).size;
   if(bytes<120000||bytes>50*1024*1024)continue;
   const hash=digest(fs.readFileSync(src)),meta=out+'/'+hash+'.json';
   let data;
   if(fs.existsSync(meta))data=JSON.parse(fs.readFileSync(meta));
   if(!data||!data.variants.every(([file])=>fs.existsSync(file))){
    const cmd=args=>run(tool,['-limit','thread','2','-limit','memory','256MiB',src,...args],{timeout:60000,encoding:'utf8'});
    const info=cmd(['-auto-orient','-format','%w %h\\n','info:']).trim();
    if(!/^\d+ \d+$/.test(info))continue;
    const [w,h]=info.split(' ').map(Number);
    data={w,h,variants:[]};
    for(const size of [...new Set([480,960,1600].map(v=>Math.min(w,v)))]){
     const name=out+'/'+hash+'-'+size+'.webp';
     cmd(['-auto-orient','-resize',size+'x>','-colorspace','sRGB','-strip','-quality','82',name]);
     if(fs.statSync(name).size<bytes)data.variants.push([name,size]);else fs.unlinkSync(name);
    }
    fs.writeFileSync(meta,JSON.stringify(data));
   }
   if(data.variants.length)media['/'+src.split(path.sep).join('/')]=data;
  }
 }
 for(const dir of ['images','img'])if(fs.existsSync(dir))scan(dir);
 const used=new Set(Object.values(media).flatMap(d=>d.variants.map(v=>v[0])));
 for(const name of fs.readdirSync(out)){
  const f=out+'/'+name;
  if(/^[a-f0-9]{20}-\d+\.webp$/.test(name)&&!used.has(f))fs.unlinkSync(f);
  if(/^[a-f0-9]{20}\.json$/.test(name)&&![...used].some(x=>x.startsWith(f.slice(0,-5)+'-')))fs.unlinkSync(f);
 }
 fs.writeFileSync('reader-images/index.json',JSON.stringify(media)+'\n');
 console.log(Object.keys(media).length+' responsive images');
}
if(require.main===module)build();
module.exports={publicPosts,build};
