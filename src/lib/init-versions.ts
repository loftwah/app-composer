// Each named version holds the same private file Init can open on another device.
// Use an independent key for each save, including concurrent saves with the same label.
type Version = { id: string; title: string; label: string; created: number; size: number };

async function versions<T>(mode: IDBTransactionMode, run: (store: IDBObjectStore, files: IDBObjectStore) => IDBRequest<T>) {
 const db = await new Promise<IDBDatabase>((resolve, reject) => {
  const request = indexedDB.open('composer-init-versions', 1);
  request.onupgradeneeded = () => {
   request.result.createObjectStore('versions', {keyPath:'id'});
   request.result.createObjectStore('files');
  };
  request.onerror = () => reject(request.error);
  request.onsuccess = () => resolve(request.result);
 });
 try {
  return await new Promise<T>((resolve, reject) => {
   const tx = db.transaction(['versions','files'],mode);
   tx.onabort = () => reject(tx.error);
   let request:IDBRequest<T>;
   try {request=run(tx.objectStore('versions'),tx.objectStore('files'));}
   catch(error){tx.abort();reject(error);return;}
   tx.oncomplete = () => resolve(request.result);
  });
 } finally {
  db.close();
 }
}

export type SavedVersion = {kind:'version';read:(current:()=>boolean)=>Promise<Blob|undefined>};

export function bindVersions(capture: () => {title:string;file:Blob}, review: (source:SavedVersion) => Promise<void>) {
 const panel = document.querySelector<HTMLDetailsElement>('#init-versions')!;
 const label = panel.querySelector<HTMLInputElement>('input')!;
 const save = panel.querySelector<HTMLButtonElement>('#keep-version')!;
 const list = panel.querySelector<HTMLOListElement>('ol')!;
 const status = panel.querySelector<HTMLElement>('[role=status]')!;
 let generation = 0;
 const unavailable = 'Could not access versions here. Download your current work to keep it.';
 async function refresh() {
  const token = ++generation;
  try {
   const rows:Version[] = await versions('readonly',store=>store.getAll());
   if(token !== generation)return;
   list.replaceChildren();
   if (!rows.length) {
    const empty = document.createElement('li');
    empty.textContent = 'No versions saved here yet.';
    list.append(empty);
   }
   for(const row of rows.sort((a,b)=>b.created-a.created)){
    const item=document.createElement('li');
    const heading=document.createElement('strong');
    heading.textContent=row.label || row.title;
    const detail=document.createElement('p');
    detail.className='small';
    detail.textContent=[row.label && row.title,new Date(row.created).toLocaleString(),Math.ceil(row.size/1024)+' KB'].filter(Boolean).join(' · ');
    const actions=document.createElement('div');
    actions.className='actions';
    function action(text:string,run:()=>void){
     const button=document.createElement('button');
     button.type='button';
     button.className='secondary';
     button.textContent=text;
     button.setAttribute('aria-label',text+' · '+heading.textContent);
     button.onclick=run;
     actions.append(button);
    }
    async function getFile(current = () => true){
     try{
      const bytes = await versions('readonly',(_,files)=>files.get(row.id));
      if(!current())return;
      if(bytes instanceof ArrayBuffer)return new Blob([bytes],{type:'application/json'});
      status.textContent='This version is no longer available.';
      await refresh();
     }catch{if(current())status.textContent=unavailable;}
    }
    action('Review',async()=>{
     status.textContent='';
     await review({kind:'version',read:getFile});
    });
    action('Download',async()=>{
     const file=await getFile();
     if(!file)return;
     const link=document.createElement('a');
     link.href=URL.createObjectURL(file);
     link.download='init-'+row.created+'.json';
     link.click();
     setTimeout(()=>URL.revokeObjectURL(link.href),30000);
    });
    action('Remove',async()=>{
     if(!confirm('Remove “'+heading.textContent+'” from versions on this device? Your current draft stays as it is.'))return;
     try{
      await versions('readwrite',(store,files)=>{files.delete(row.id);return store.delete(row.id);});
      status.textContent='Removed this version.';
      save.focus();
      await refresh();
     }catch{status.textContent=unavailable;}
    });
    item.append(heading,detail,actions);
    list.append(item);
   }
  }catch{if(token===generation)status.textContent=unavailable;}
 }
 panel.addEventListener('toggle',()=>{if(panel.open)void refresh();});
 window.addEventListener('focus',()=>{if(panel.open)void refresh();});
 save.disabled=false;
 save.onclick=async()=>{
  let copy;
  try{copy=capture();}
  catch(error){status.textContent='Version not saved. '+(error instanceof Error?error.message:'Check your draft.');return;}
  const name=label.value.trim();
  save.disabled=true;
  try{
   // In private WebKit contexts a Blob cannot be stored directly. Keep raw bytes
   // and their small index entry in the same transaction so either both commit or neither.
   const bytes=await copy.file.arrayBuffer();
   const entry:Version={id:crypto.randomUUID(),title:copy.title,created:Date.now(),label:name,size:bytes.byteLength};
   await versions('readwrite',(store,files)=>{
    files.add(bytes,entry.id);
    return store.add(entry);
   });
   if(label.value.trim()===name)label.value='';
   status.textContent='Kept “'+(name||copy.title)+'”. Your working draft is unchanged.';
   await refresh();
  }catch{status.textContent='Version not saved. Download your work or free some space and retry.';}
  finally{save.disabled=false;}
 };
}
