export const loftwahAgent = {
  name: "Talk to Loftwah",
  agentId: "agent_4201m9hm28yceca8e51fp0z4me0b",
  demoUrl: "https://elevenlabs.io/app/talk-to?agent_id=agent_4201m9hm28yceca8e51fp0z4me0b",
  voice: "Loftwah Pro",
  voiceId: "C5L3fyBIOoOfnVFAqkDx",
  checkedLabel: "2026/12/11 AEDT (UTC+11) / 2026/12/11 UTC",
  articlePath: "/articles/i-gave-my-ai-voice-a-job",
  sourceUrl: "https://github.com/loftwah/app-composer/tree/main/labs/talk-to-loftwah",
  resultsUrl: "https://github.com/loftwah/app-composer/blob/main/labs/talk-to-loftwah/simulation-results.json",
};

export const loftwahStarters = [
  {
    id: "tour",
    title: "Show me something you made",
    prompt: "I have two minutes. Show me one interesting Maestro project and explain what I can actually try.",
    outcome: "A project, a reason to try it and the source you can inspect.",
  },
  {
    id: "experiment",
    title: "Turn an idea into an experiment",
    prompt: "I want a voice agent for my project. Ask me what it needs to do, then give me a small experiment with a clear pass or fail result.",
    outcome: "A compact brief: audience, task, demonstration, evidence and next action.",
  },
  {
    id: "opportunity",
    title: "Work out what an opportunity needs",
    prompt: "Help me prepare for a voice-agent opportunity. What rules, working demo, evidence and submission details should I check first?",
    outcome: "A preparation checklist and links to check, with unknowns left visible.",
  },
];
