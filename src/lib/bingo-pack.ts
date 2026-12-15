import { zip } from '../../lib/launch-kit/archive.mjs';
import { escapeHTML } from '../../lib/launch-kit/contract.mjs';
import { bingoLines, shuffleBingo, validPhrases, writeBingo } from './bingo-board.ts';

// Compare whole lines including diagonals. A layout that is just a rotation
// would otherwise guarantee the same winning calls on two different cards.
export function bingoPack(phrases:string[], count:number, random=Math.random) {
  if (!validPhrases(phrases) || !Number.isInteger(count) || count < 2 || count > 12) throw Error('Invalid board or player count.');
  const lines = new Set<string>();
  const files = new Map<string,Uint8Array>();
  const encoder = new TextEncoder();
  const pages:string[] = [];
  for (let attempt=0; pages.length<count && attempt<100; attempt++) {
    const layout=shuffleBingo(phrases,random);
    const cells:(string|null)[]=[...layout];
    cells.splice(12,0,null);
    const signatures=bingoLines.map(line=>JSON.stringify(line.map(i=>cells[i]).sort()));
    if (signatures.some(key=>lines.has(key))) continue;
    signatures.forEach(key=>lines.add(key));
    const id=String(pages.length+1).padStart(2,'0');
    files.set('board-'+id+'.json',encoder.encode(writeBingo({phrases:layout})!));
    const squares=cells.map(value=>value===null?'<b>Free space</b>':'<span dir="auto">'+escapeHTML(value)+'</span>').join('');
    pages.push(`<section><header><h1>Tech Hot-Take Bingo</h1><strong>Board ${id}</strong></header>
<p>Mark each phrase as you hear it. Five in a row wins, across, down or diagonally.</p>
<div>${squares}</div><footer>Player ________________________ · Maestro</footer></section>`);
  }
  if (pages.length!==count) throw Error('Could not draw distinct boards.');
  const html=`<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'; base-uri 'none'; form-action 'none'">
<title>Tech Hot-Take Bingo</title><style>
*{box-sizing:border-box}body{margin:0;color:#28142b;background:white;font:16px system-ui,sans-serif}
section{max-width:800px;margin:auto;padding:16px}header,footer{display:flex;align-items:center;justify-content:space-between;border-block:3px solid;padding:12px 0}h1{font-size:1.6em;letter-spacing:-.045em;margin:0}strong{color:#941938}div{display:grid;grid-template-columns:repeat(5,minmax(0,1fr));border:2px solid}
span,b{display:flex;align-items:center;justify-content:center;min-height:120px;padding:6px;overflow-wrap:anywhere;border:1px solid;white-space:normal;text-align:center;font-weight:600}b{color:#941938;text-transform:uppercase;border:5px double}
footer{margin-top:16px;border-bottom:0}section+section{break-before:page}
@media screen and (max-width:640px){div{grid-template-columns:1fr}span,b{min-height:52px}}
@page{margin:12mm}
@media print{section{padding:0}header,footer,p{font-size:10pt}span,b{font-size:9pt;line-height:1.15;min-height:31mm;padding:1mm}}
</style></head><body>${pages.join('')}</body></html>`;
  files.set('boards.html',encoder.encode(html));
  return zip(files).slice();
}
