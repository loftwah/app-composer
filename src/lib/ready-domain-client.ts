import {domainReportLimit,validateDomainReport,inspectDomainReport,type DomainReport} from '../../lib/get-ready/domain-report.mjs';
const root=document.querySelector<HTMLDetailsElement>('[data-domain-viewer]')!,file=root.querySelector<HTMLInputElement>('[data-domain-file]')!,message=root.querySelector<HTMLElement>('[data-domain-message]')!,result=root.querySelector<HTMLElement>('[data-domain-result]')!,copy=root.querySelector<HTMLButtonElement>('[data-domain-copy]')!,request=root.querySelector<HTMLTextAreaElement>('[data-domain-request]')!;
function revealDomainViewer(){
 if(location.hash!=='#domain-check')return;
 root.open=true;
 root.scrollIntoView({block:'start',behavior:'instant'});
}
window.addEventListener('hashchange',revealDomainViewer);
window.addEventListener('pageshow',revealDomainViewer);
revealDomainViewer();
let report:DomainReport|null=null,fictional=false,generation=0,timer:ReturnType<typeof setTimeout>|undefined;
const prompt='Use App Composer’s trusted Get Ready library at https://github.com/loftwah/app-composer and read its current AGENTS.md and supported instructions. Diagnose my existing domain without changing it. Identify my intended Cloudflare account and exact zone name; do not use the launch operator’s account or assume that a subdomain is a separate zone. Use diagnoseDomain from lib/get-ready/index.mjs or the get-ready --inspect-domain DOMAIN --account ACCOUNT_ID command. A connected get_ready_domain tool can inspect only its host-selected domain/account. Return the portable domain-report JSON file. Keep credentials and account IDs out of the report and chat. Check zone state, observed nameservers and DNSSEC/DS records; these observations do not prove worldwide propagation or HTTPS deployment. Review existing website/email records and migration order before proposing any registrar or DNSSEC change. Ask me only for unavoidable official sign-in, expanded permissions or informed approval. Do not create a zone, buy a domain, edit DNS, change nameservers or deploy during this check. If access or DNS fails, preserve the exact gap and continue independent checks; never turn a failure into a green result.';
const text=(selector:string,value:string)=>{root.querySelector<HTMLElement>(selector)!.textContent=value;};
const states:Record<string,string>={active:'Active',pending:'Pending',inactive:'Inactive or moved',missing:'Not found in the selected account',unsupported:'Different DNS setup',paused:'Paused',unavailable:'Not checked successfully',disabled:'Disabled','pending-disabled':'Disabling',error:'Needs agent review'};
const compare=root.querySelector<HTMLInputElement>('[data-domain-compare]')!;
const difference=root.querySelector<HTMLElement>('[data-domain-difference]')!;
function resetComparison(){
 compare.value='';
 difference.replaceChildren();
 root.querySelector<HTMLElement>('[data-domain-compare-label]')!.hidden=fictional;
}
function compareDomain(before:DomainReport,after:DomainReport){
 if(before.domain!==after.domain)throw Error('Choose an earlier report for the same domain.');
 if(Date.parse(before.checkedAt)>=Date.parse(after.checkedAt))throw Error('Open the newer report first, then choose an earlier check.');
 const list=document.createElement('ul');
 const row=(name:string,oldValue:string,value:string)=>{
   if(oldValue===value)return;
   const item=document.createElement('li');
   const title=document.createElement('strong');
   title.textContent=name;
   item.append(title,document.createElement('br'),oldValue+' → '+value);
   list.append(item);
 };
 const describe=(names:string[])=>[...names].sort().join(', ')||'None reported';
 const assigned=(r:DomainReport)=>r.zone.state==='unavailable'?'Unavailable':describe(r.nameservers.assigned);
 const observed=(r:DomainReport)=>r.nameservers.lookup==='unavailable'?'Unavailable':describe(r.nameservers.observed);
 const records=(r:DomainReport)=>r.dnssec.lookup==='unavailable'?'Unavailable':describe(r.dnssec.published);
 row('Zone',states[before.zone.state],states[after.zone.state]);
 row('Assigned nameservers',assigned(before),assigned(after));
 row('Observed nameservers',observed(before),observed(after));
 row('DNSSEC',states[before.dnssec.state],states[after.dnssec.state]);
 row('Expected DS record',before.dnssec.expected??'None reported',after.dnssec.expected??'None reported');
 row('Published DS records',records(before),records(after));
 const heading=document.createElement('h4');
 heading.textContent='Compared with '+new Date(before.checkedAt).toLocaleString();
 const note=document.createElement('p');
 note.textContent=list.children.length?'These reports show two observations. A failed lookup cannot confirm a removal.':'The reported zone, nameservers and DNSSEC values are the same.';
 const remove=document.createElement('button');
 remove.type='button';
 remove.className='secondary';
 remove.textContent='Remove comparison';
 remove.addEventListener('click',()=>{generation++;resetComparison();compare.focus();message.textContent='Comparison removed. The current report stays open.';});
 difference.replaceChildren(heading,note,list,remove);
 message.textContent='Compared two reports for '+after.domain+'.';
}
compare.addEventListener('change',async()=>{
 const selected=compare.files?.[0];
 if(!selected||!report||fictional)return;
 const attempt=++generation;
 compare.value='';
 try{
  if(selected.size>domainReportLimit)throw Error('Use a report under 32 KiB.');
  const raw=await selected.text();
  if(attempt!==generation)return;
  const previous=validateDomainReport(JSON.parse(raw));
  compareDomain(previous,report);
 }catch(error){
  if(attempt===generation)message.textContent=error instanceof SyntaxError?'Choose a valid domain report.':error instanceof Error?error.message:'Could not compare these reports.';
 }
});
function render(){
 clearTimeout(timer);result.hidden=!report;if(!report)return;
 const v=inspectDomainReport(report),r=v.report;text('[data-domain-name]',r.domain);text('[data-domain-summary]',v.stale?'Recheck this dated report':v.dnsReady?'DNS matched in this report':'Your agent has more to check');
 root.querySelector<HTMLElement>('[data-domain-example-label]')!.hidden=!fictional;
 text('[data-domain-date]',fictional?'Illustrative values for this example.':'Checked '+new Intl.DateTimeFormat(undefined,{dateStyle:'medium',timeStyle:'short'}).format(new Date(r.checkedAt)));
 text('[data-domain-zone]',states[r.zone.state]);text('[data-domain-ns-state]',v.stale?'Needs recheck':v.nameserversMatch?'Assigned and observed match':r.nameservers.lookup==='unavailable'?'Lookup unavailable':'Do not match or not yet observed');text('[data-domain-dnssec]',states[r.dnssec.state]);
 for(const [selector,values] of [['[data-domain-assigned]',r.nameservers.assigned],['[data-domain-observed]',r.nameservers.observed]] as const){const list=root.querySelector(selector)!;list.replaceChildren(...(values.length?values:['Not available in this report']).map(value=>{const li=document.createElement('li');li.textContent=value;return li;}));}
 text('[data-domain-expected]',r.dnssec.expected??'No expected record in this report.');text('[data-domain-published]',r.dnssec.lookup==='unavailable'?'Lookup unavailable.':r.dnssec.published.join('\n')||'No DS records observed.');
 const next=root.querySelector('[data-domain-next]')!;next.replaceChildren();if(v.next.length){const title=document.createElement('h4');title.textContent='The next step belongs with your agent';const list=document.createElement('ol');for(const step of v.next){const li=document.createElement('li'),p=document.createElement('p'),a=document.createElement('a');p.textContent=step.text;a.textContent='Read the relevant help (new tab)';a.target='_blank';a.rel='noopener noreferrer';a.href=step.help;li.append(p,a);list.append(li);}next.append(title,list);}
 if(!v.stale&&!fictional)timer=setTimeout(render,Math.max(1,Date.parse(r.checkedAt)+3600001-Date.now()));
}
file.disabled=false;copy.disabled=false;root.querySelector<HTMLButtonElement>('[data-domain-example]')!.disabled=false;
file.addEventListener('change',async()=>{const current=++generation,selected=file.files?.[0];if(!selected)return;try{if(selected.size>domainReportLimit)throw Error('Keep the domain report under 32 KiB. Ask your agent for the portable report.');const bytes=await selected.text();if(new TextEncoder().encode(bytes).length>domainReportLimit)throw Error('Keep the domain report under 32 KiB.');const next=validateDomainReport(JSON.parse(bytes));if(current!==generation)return;report=next;fictional=false;resetComparison();message.textContent='Domain report opened on this device.';render();}catch(error){if(current!==generation)return;message.textContent=error instanceof SyntaxError?'This file is not valid JSON. The previous report is still open.':(error instanceof Error?error.message:'Use a Get Ready domain report.')+' The previous report is still open.';}finally{if(current===generation)file.value='';}});
root.querySelector('[data-domain-clear]')!.addEventListener('click',()=>{generation++;report=null;fictional=false;resetComparison();file.value='';message.textContent='Domain report cleared.';render();});
root.querySelector('[data-domain-example]')!.addEventListener('click',()=>{generation++;fictional=true;resetComparison();report=validateDomainReport({schema:'app-composer.domain-report',version:1,checkedAt:new Date().toISOString(),domain:'example.test',zone:{state:'pending',issue:null},nameservers:{lookup:'answered',issue:null,assigned:['one.ns.cloudflare.com','two.ns.cloudflare.com'],observed:['ns1.previous-provider.test']},dnssec:{state:'disabled',issue:null,expected:null,lookup:'answered',lookupIssue:null,published:['1234 13 2 '+'A'.repeat(64)]}});message.textContent='Fictional nameserver migration example opened.';render();});
copy.addEventListener('click',async()=>{request.value=prompt;try{await navigator.clipboard.writeText(prompt);request.hidden=true;message.textContent='Domain check request copied. Give it to your authorised agent.';}catch{request.hidden=false;request.focus();request.select();message.textContent='Clipboard access is unavailable. Copy the request from the text box.';}});
window.addEventListener('pageshow',render);document.addEventListener('visibilitychange',()=>{if(!document.hidden)render();});
