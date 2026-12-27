// A question stands on its own as caption, graphic and text alternative.
export const questionSets = [
  ['Tech lore',
    'Which story about an old system sounded made up until you saw the code?',
    'Which file in your project would make the best exhibit in a museum?',
    'What did the person who named that server know that you didn’t?'],
  ['Internet history',
    'Which website taught you something you still use every day?',
    'What was the first thing you put on the internet that a stranger replied to?',
    'If you could recover one dead link, where would it take you?'],
  ['On call',
    'Which “temporary” fix lasted long enough to get a birthday cake?',
    'What did you learn about production by going on holiday?',
    'What’s the most expensive thing you’ve seen a single space do?'],
  ['Nostalgia',
    'Which gadget do you miss for the sound it made?',
    'What was on the first disc you burned for someone else?',
    'Which old bit of hardware is still earning its spot on your desk?'],
  ['Machine manners',
    'Which part of your job would you keep doing by hand even if a machine got it right?',
    'When did checking an AI answer take you somewhere more interesting than the answer?',
    'What would you put in a driving test for a coding agent?'],
  ['Creative habits',
    'Which mistake made it into the final cut on purpose?',
    'What’s the weirdest thing you’ve recorded to get a sound you needed?',
    'Which tool did you learn just to make one thing?'],
  ['Unpopular opinions',
    'Which app would you pay to have fewer features in?',
    'Which setting should have stayed a button?',
    'What software argument have you quietly changed sides on?'],
] as const;

export const questions = questionSets.flatMap(([category,...items],style)=>
  items.map((text,variation)=>({category,text,style,variation})));
