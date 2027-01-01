import { discoveryJobs, discoveryRoles, discoveryJobPath } from './role-discovery.ts';

export const benchmarkAliases = ['benchmark', 'benchmarks', 'evaluate', 'model comparison', 'test app'];
export const benchmarkKeywords = benchmarkAliases.join(' ') + ' test suites recorded runs compare results models';

// Keep the public launcher and Markdown search on the same destinations.
// The first-app guide already has deployment-specific aliases in agent search.
export const taskSearchEntries = [
  ...discoveryJobs.map(job => [job.id === 'pdf' ? 'PDF guide' : job.label, discoveryJobPath(job.id), job.id.replaceAll('-', ' '), job.headline]),
  ...discoveryRoles.map(role => [role.title, '/for/' + role.id, 'role guide ' + role.label, role.headline]),
  ['Artwork face-off', '/share/face-off', 'compare pictures rank favourites face off', 'Compare artwork in pairs and see where a friend agrees.'],
  ['Arcade Wars', '/play/arcade-wars', 'predict picks pass phone arcade games', 'Guess what the other player will choose.'],
  ['The Million-Dollar Question', '/play/million-question', 'time money choice million dollar question', 'Choose time or money and decide how to spend it.'],
  ['Five-Minute Startup', '/play/five-minute-startup', 'five minute startup idea brief init', 'Choose a project, write a test and take the brief into Init.'],
  ['Make a fake album', '/play/album', 'music sleeve poster liner notes', 'Turn ten seconds of sound into an album sleeve.'],
  ['Guess the Year', '/play/guess-year', 'web history trivia quiz', 'Send a friend the same five questions about web history.'],
  ['Share library', '/share/library', 'project media library assets photos video audio images files', 'Find public media by project and file type.'],
  ['Watch films', '/share?view=films', 'share movies videos', 'Browse published films on Maestro Share.'],
  ['Project Map replay', '/share/project-map', 'release evidence projects', 'Follow a project from its source to a release.'],
  ['Broadcast Kit', '/share/broadcast-kit', 'soundboard audio cues wav', 'Listen to cues and download a take.'],
  ['Noticeboard release', '/share/noticeboard-release', 'wrong page 200 replay', 'See how a successful request returned the wrong page.'],
  ['Workflow replay', '/share/workflow-replay', 'before after workflows', 'Compare three workflows before and after a change.'],
  ['Maestro Media Player', '/media-player', 'opencode rune mac music video', 'Preview music and video in OpenCode Desktop on Mac.'],
  ['Widget library', '/widgets', 'embed widgets', 'Try a widget before adding it to your site.'],
  ['Australian AI opportunities', '/opportunities', 'australia melbourne grants jobs opportunities', 'Check dates and follow the original sources.'],
  ['Mini-app catalogue', '/catalogue', 'independent mini apps catalog', 'Compare standalone apps and their source repositories.'],
  ['Blueprints', '/blueprints', 'recipes examples', 'Explore starting points for an app.'],
  ['Try a finished project', '/demo/examples', 'examples demos', 'Open a working example and inspect how it fits together.'],
  ['Screening room', '/demo/screening-room', 'films demo', 'Watch a project walkthrough.'],
  ['Benchmarks Studio', '/benchmarks', benchmarkKeywords, 'Inspect experiments and their results.'],
  ['Release evidence', '/release', 'verify deployment live build', 'Check what reached production.'],
  ['Privacy and ownership', '/privacy', 'data storage private', 'Check where your data goes.'],
  ['Review a plugin', '/plugin-trust', 'plugin trust permissions', 'Inspect a plugin before installing it.'],
  ['Incident Desk', '/incident-replay', 'recovery incident replay', 'Follow a simulated incident and its recovery.'],
  ['WordPress migration example', '/migration-example', 'publisher migrate content', 'Inspect a migrated publication and its edits.'],
  ['WordPress plugins', '/wordpress-plugins', 'emdash replacements', 'Compare plugin jobs with EmDash options.'],
  ['Cloudflare dashboard extension', '/extension', 'chrome browser extension', 'Open Maestro from the Cloudflare dashboard.'],
  ['Talk to Loftwah', '/talk-to-loftwah', 'voice demo', 'Try a voice conversation.'],
  ['Published app stacks', '/studio/published', 'creator stacks', 'Browse published app combinations.'],
  ['Signal Room', '/activity/portfolio/room', 'portfolio analytics', 'Explore activity across projects.'],
];
