export function githubRepository(remote) {
 const match=/^(?:git@github\.com:|https:\/\/github\.com\/)([A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+?)(?:\.git)?$/.exec(remote);
 if(!match)throw new Error('Use an authenticated GitHub repository remote without embedded credentials.');
 return match[1];
}
export function referenceTarget(origin,repo) {
 const url=new URL(origin);
 if(url.protocol!=='https:'||url.port||url.username||url.password||url.search||url.hash||url.pathname!=='/'||!url.hostname.includes('.'))throw new Error('Choose an HTTPS origin without a path, query or credentials.');
 if(!/^[A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+$/.test(repo))throw new Error('Choose the GitHub owner/repository for this Hello reference.');
 return {origin:url.origin,repo};
}
export function finishReadiness(state,now=new Date()) {
 const checks=Object.values(state.checks);
 const verified=checks.length===4&&['agent','github','cloudflare','https'].every(id=>state.checks[id]?.state==='verified');
 return {...state,state:verified?'verified':checks.some(check=>check.state==='failed')?'failed':'action_required',updatedAt:now.toISOString(),expiresAt:verified?new Date(now.getTime()+3600000).toISOString():null};
}

export function referenceReleaseOperation(id) {
 return ['deploy-reference','deploy-owned-reference','update-owned-reference'].includes(id);
}

export function matchedReferenceRelease(context, operation, observed) {
 if (!referenceReleaseOperation(operation?.id) || operation.state !== 'performed' || !observed) return null;
 const release = operation.evidence;
 if (!release || !/^[a-f0-9]{40}$/.test(release.commit ?? '') ||
     !/^[a-f0-9]{32}$/.test(release.account ?? '') || !/^[a-z][a-z0-9-]{0,62}$/.test(release.worker ?? '') ||
     !/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/.test(release.version ?? '')) return null;
 if (release.commit !== context.source || release.commit !== observed.commit ||
     release.url !== context.target?.origin || release.url !== observed.url ||
     release.repository !== context.repo || release.repository !== context.target?.repo || release.repository !== observed.repository ||
     release.account !== context.account || release.account !== observed.account ||
     release.worker !== context.worker || release.worker !== observed.domain?.worker) return null;
 return {url: release.url, commit: release.commit, version: release.version};
}
