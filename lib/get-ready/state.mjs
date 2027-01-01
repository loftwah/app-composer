/**
 * @typedef {import('./index.mjs').ReadinessSession['context']} Target
 * @typedef {{commit:string, account:string, worker:string, url:string, repository:string, version?:string}} Release
 * @typedef {{id:string, state:string, evidence:Release, previousVersion?:string}} Upload
 */
/** @param {string} remote */
export function githubRepository(remote) {
 const match=/^(?:git@github\.com:|https:\/\/github\.com\/)([A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+?)(?:\.git)?$/.exec(remote);
 if(!match)throw new Error('Use an authenticated GitHub repository remote without embedded credentials.');
 return match[1];
}
/** @param {string} origin @param {string} repo */
export function referenceTarget(origin,repo) {
 const url=new URL(origin);
 if(url.protocol!=='https:'||url.port||url.username||url.password||url.search||url.hash||url.pathname!=='/'||!url.hostname.includes('.'))throw new Error('Choose an HTTPS origin without a path, query or credentials.');
 if(!/^[A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+$/.test(repo))throw new Error('Choose the GitHub owner/repository for this Hello reference.');
 return {origin:url.origin,repo};
}
/**
 * @template {{checks:Record<string, {state:string}>}} T
 * @param {T} state
 */
export function finishReadiness(state,now=new Date()) {
 const checks=Object.values(state.checks);
 const verified=checks.length===4&&['agent','github','cloudflare','https'].every(id=>state.checks[id]?.state==='verified');
 return {...state,state:verified?'verified':checks.some(check=>check.state==='failed')?'failed':'action_required',updatedAt:now.toISOString(),expiresAt:verified?new Date(now.getTime()+3600000).toISOString():null};
}

/** @param {Target} current @param {Target} previous */
export function sameReadinessTarget(current, previous) {
 return previous?.workspace === current.workspace &&
   (/** @type {const} */ (['repo','account','worker'])).every(key => (previous[key] ?? null) === current[key]) &&
   previous.target?.origin === current.target?.origin && previous.target?.repo === current.target?.repo;
}

/** @param {unknown} id */
export function referenceReleaseOperation(id) {
 return typeof id === 'string' && ['deploy-reference','deploy-owned-reference','update-owned-reference'].includes(id);
}

/** @param {Target} context @param {Release} release */
function referenceReleaseScope(context, release) {
 return Boolean(release && /^[a-f0-9]{40}$/.test(release.commit ?? '') &&
   /^[a-f0-9]{32}$/.test(release.account ?? '') && /^[a-z][a-z0-9-]{0,62}$/.test(release.worker ?? '') &&
   typeof context.target?.origin === 'string' && release.url === context.target.origin &&
   release.repository === context.repo && release.repository === context.target.repo &&
   release.account === context.account && release.worker === context.worker);
}

/** @param {Target} context @param {Upload} operation */
export function referenceUploadStarted(context, operation) {
 return referenceReleaseOperation(operation?.id) && referenceReleaseScope(context, operation.evidence);
}

/** @param {unknown} value */
export function isWorkerVersion(value) {
 return typeof value === 'string' && /^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/.test(value);
}

/** @param {Upload} attempt */
export function canResolveReferenceUpload(attempt) {
 return attempt?.id === 'deploy-owned-reference' ||
   (attempt?.id === 'update-owned-reference' && isWorkerVersion(attempt.previousVersion));
}

/** @param {Target} context @param {Upload} operation */
export function referenceReleaseDetails(context, operation) {
 if (!referenceUploadStarted(context, operation) || !['performed','observed'].includes(operation.state)) return null;
 const release = operation.evidence;
 if (!isWorkerVersion(release.version)) return null;
 return {url: release.url, commit: release.commit, version: release.version};
}

/** @typedef {{commit:string, url:string, repository:string, account:string, domain?:{worker:string}}} Observed */
/** @param {Target} context @param {Upload} operation @param {Observed} observed */
export function matchedReferenceRelease(context, operation, observed) {
 if (operation?.state !== 'performed') return null;
 const delivery = referenceReleaseDetails(context, operation);
 if (!delivery || !observed || delivery.commit !== context.source || delivery.commit !== observed.commit ||
     delivery.url !== observed.url || context.repo !== observed.repository ||
     context.account !== observed.account || context.worker !== observed.domain?.worker) return null;
 return delivery;
}
