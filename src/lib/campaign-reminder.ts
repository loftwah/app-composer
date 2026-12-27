import { escapeIcsText, foldIcsLine, icsUtcTimestamp, wallClockInstants } from './share-calendar.ts';

export function campaignReminder(input:{local:string; zone:string; title:string; page:string; draft?:string},now=new Date()){
  const times=wallClockInstants(input.local,input.zone);
  if(times.length!==1)throw Error(times.length?'That hour occurs twice. Pick a time outside the clock change.':'Choose a local time that exists on this date.');
  const start=new Date(times[0]);
  if(start.getTime()<=now.getTime())throw Error('Choose a time in the future.');
  const description=[
    'Review the draft and any image rights. Attach the image and add alt text yourself. This reminder does not post anything.',
    input.page, input.draft
  ].filter(Boolean).join('\n\n');
  return [
    'BEGIN:VCALENDAR','VERSION:2.0','PRODID:-//Maestro//Campaign reminder//EN','BEGIN:VEVENT',
    'UID:'+crypto.randomUUID()+'@composer.loftwah.com',
    'DTSTAMP:'+icsUtcTimestamp(now),'DTSTART:'+icsUtcTimestamp(start),
    'DTEND:'+icsUtcTimestamp(new Date(start.getTime()+15*60000)),
    'SUMMARY:'+escapeIcsText('Review '+input.title),
    'DESCRIPTION:'+escapeIcsText(description),
    'CLASS:PRIVATE','TRANSP:TRANSPARENT',
    'BEGIN:VALARM','ACTION:DISPLAY','TRIGGER:PT0S','DESCRIPTION:Review your campaign draft','END:VALARM',
    'END:VEVENT','END:VCALENDAR',''
  ].map(foldIcsLine).join('\r\n');
}
