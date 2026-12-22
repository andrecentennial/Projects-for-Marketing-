// The projects you promote. `search` is a phrase people actually type into TikTok,
// YouTube or Google; Studio puts it on screen and at the start of captions, because
// social apps and AI search match those words (49% of consumers have used TikTok to search).
// Check the phrase in each app's search box now and then, and switch to what it suggests. `folder` points at each project's website/content.json,
// so scripts always use the same sourced facts as the websites.
export const PROJECTS = [
  { id: 'rideeasy', search: 'Sudbury bus pass app', name: 'RideEasy', folder: '01-sudbury-bus-pass', tags: ['#Sudbury', '#transit', '#appdev', '#buildinpublic'], pitch: 'a bus pass app that shows your pass in two taps' },
  { id: 'drecoszns', search: 'solar panels Jamaica cost', name: 'Drecoszns', folder: '02-drecoszns-solar', tags: ['#solar', '#Jamaica', '#cleanenergy', '#buildinpublic'], pitch: 'a free solar calculator for Jamaica and Canada' },
  { id: 'breakboard', search: 'staff break schedule', name: 'BreakBoard', folder: '03-gym-scheduler', tags: ['#scheduling', '#gymlife', '#automation', '#buildinpublic'], pitch: 'a tool that places every staff break without leaving an area short' },
  { id: 'courtcommand', search: 'gym divider safety', name: 'CourtCommand', folder: '04-gym-automation', tags: ['#smartgym', '#automation', '#safety', '#buildinpublic'], pitch: 'one-tap gym setup that moves dividers and nets one at a time, safely' },
  { id: 'banditbreaker', search: 'Roblox anime RPG', name: 'Bandit Breaker', folder: '05-roblox-games', tags: ['#Roblox', '#gamedev', '#indiegame', '#RobloxDev'], pitch: 'an anime Roblox RPG where combat takes skill, not grinding' },
  { id: 'mathbuddy', search: 'how to solve equations step by step', name: 'Mathbuddy', folder: '06-math-tutor-chatbot', tags: ['#math', '#edtech', '#Ontario', '#buildinpublic'], pitch: 'a free math helper that shows every step and the rule behind it' },
];

export const SITE_BASE = 'https://andrecentennial.github.io/Projects-for-Marketing-';
export const LINKS_PAGE = `${SITE_BASE}/08-creator-toolkit/links/`;

export const projectById = (id) => PROJECTS.find((p) => p.id === id) || PROJECTS[0];
