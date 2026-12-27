export default {
 async fetch(request, env) {
  const path=new URL(request.url).pathname;
  if(path==='/health') return Response.json({ok:true});
  const owner=env.session(request);
  if(!owner) return new Response(null,{status:401});
  if(path==='/notebooks' && request.method==='GET'){
   const books=env.db.prepare(`SELECT b.id,b.title,coalesce(n.entries,0) AS entries
     FROM books b LEFT JOIN (SELECT book, count(*) AS entries FROM notes WHERE owner=? GROUP BY book) n
       ON n.book=b.id WHERE b.owner=? ORDER BY b.id`).all(owner,owner);
   return Response.json(books);
  }
  const match=/^\/books\/(\d+)$/.exec(path);
  if(!match) return new Response(null,{status:404});
  const id=Number(match[1]);
  const book=env.db.prepare('SELECT * FROM books WHERE id=? AND owner=?').get(id,owner);
  if(!book) return new Response(null,{status:404});
  if(request.method==='POST'){
   const title=await request.text();
   if(!title.trim()||title.length>80)return new Response(null,{status:400});
   env.db.prepare('UPDATE books SET title=? WHERE owner=? AND id=?').run(title,owner,id);
   return new Response(null,{status:204});
  }
  if(request.method!=='GET')return new Response(null,{status:405});
  return Response.json({id,title:book.title});
 }
};
