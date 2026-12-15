// Published milestones. Keep IDs stable so an old challenge stays playable.
function rfc(id: string, year: number, number: number, question: string, detail: string) {
  return {id, year, question, detail, source: 'RFC ' + number, url: 'https://www.rfc-editor.org/rfc/rfc'+number+'.html'};
}
export const milestones = [
  {id:'web', year:1993, question:'When did CERN put its web software in the public domain?', detail:'On 30 April, CERN released the basic browser, server and shared code for anyone to use.', source:'CERN', url:'https://home.cern/science/computing/the-birth-of-the-web/licensing-web/'},
  {id:'css', year:1996, question:'When did CSS level 1 become a W3C Recommendation?', detail:'The first CSS standard arrived on 17 December. It gave web authors a common way to set fonts, colours and spacing.', source:'W3C', url:'https://www.w3.org/standards/history/CSS1/'},
  {id:'html', year:2014, question:'When did the W3C publish HTML5 as a Recommendation?', detail:'Browsers had already adopted parts of HTML5 when the Recommendation arrived on 28 October.', source:'W3C', url:'https://www.w3.org/standards/history/html5.html/'},
  rfc('dns',1987,1034,'When was the DNS guide in RFC 1034 published?', 'The November document explains how names, servers and resolvers fit together. It replaced earlier DNS documents.'),
  rfc('tea',1998,2324,'What year gave us the “I’m a teapot” response?', 'An April Fools’ RFC proposed a protocol for brewing coffee. A teapot asked to brew coffee could reply with status 418.'),
  rfc('socket',2011,6455,'When did the WebSocket protocol get its own RFC?', 'The December specification describes a two-way conversation over a single connection.'),
  rfc('two',2015,7540,'When was the first HTTP/2 RFC published?', 'The May specification let several requests and responses share one connection at the same time.'),
  rfc('tls',2018,8446,'When was the TLS 1.3 standard published?', 'The August RFC defines a shorter handshake for setting up an encrypted connection.'),
  rfc('quic',2021,9000,'When did QUIC become an IETF standard in RFC 9000?', 'The May document describes a secure transport that carries separate streams over UDP.'),
  rfc('three',2022,9114,'When was the HTTP/3 RFC published?', 'The June publication describes how HTTP works over QUIC.'),
];
export type Milestone = typeof milestones[number];
export function drawYears(code: string | null, random = Math.random): Milestone[] {
  const ids=code?.split('.') ?? [];
  const matches=ids.flatMap(id=>milestones.filter(m=>m.id===id));
  if(ids.length===5 && ids[0]==='web' && new Set(matches).size===5) return matches;
  const pool=milestones.slice(1), result=[milestones[0]];
  while(result.length<5) result.push(...pool.splice(Math.floor(random()*pool.length),1));
  return result;
}
export function optionsFor(year:number){
  const position = (year * 7) % 4;
  return Array.from({length:4}, (_,i)=>year+(i-position)*2);
}
