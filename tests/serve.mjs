import {createServer} from 'node:http';
import {readFile} from 'node:fs/promises';

// Restrict the fixture to public editor assets on an ephemeral loopback port.
// This also lets independent suites run concurrently without stale servers.
export async function serveEditor(){
  const types={html:'text/html; charset=utf-8',js:'text/javascript',css:'text/css'};
  const server=createServer(async(req,res)=>{
    const file=req.url==='/'?'index.html':req.url.slice(1);
    const type=file==='tests/profile.html'?'html':/^[a-z-]+\.(js|html|css)$/.exec(file)?.[1];
    if(type){
      try{
        const data=await readFile(new URL('../'+file,import.meta.url));
        res.writeHead(200,{'Content-Type':types[type]});
        res.end(data);
        return;
      }catch{ /* Return the same missing-file response below. */ }
    }
    res.writeHead(404);
    res.end();
  });
  await new Promise((resolve,reject)=>{
    server.once('error',reject);
    server.listen(0,'127.0.0.1',resolve);
  });
  return {url:'http://127.0.0.1:'+server.address().port+'/',close:()=>server.close()};
}
