// The projects you promote. `folder` points at each project's website/content.json,
// so scripts always use the same sourced facts as the websites.
export const PROJECTS = [
  { id: 'rideeasy', name: 'RideEasy', folder: '01-sudbury-bus-pass', tags: ['#Sudbury', '#transit', '#appdev', '#buildinpublic'], pitch: 'a bus pass app that shows your pass in two taps' },
  { id: 'drecoszns', name: 'Drecoszns', folder: '02-drecoszns-solar', tags: ['#solar', '#Jamaica', '#cleanenergy', '#buildinpublic'], pitch: 'a free solar calculator for Jamaica and Canada' },
  { id: 'breakboard', name: 'BreakBoard', folder: '03-gym-scheduler', tags: ['#scheduling', '#gymlife', '#automation', '#buildinpublic'], pitch: 'a tool that places every staff break without leaving an area short' },
  { id: 'courtcommand', name: 'CourtCommand', folder: '04-gym-automation', tags: ['#smartgym', '#automation', '#safety', '#buildinpublic'], pitch: 'one-tap gym setup that moves dividers and nets one at a time, safely' },
  { id: 'banditbreaker', name: 'Bandit Breaker', folder: '05-roblox-games', tags: ['#Roblox', '#gamedev', '#indiegame', '#RobloxDev'], pitch: 'an anime Roblox RPG where combat takes skill, not grinding' },
  { id: 'mathbuddy', name: 'Mathbuddy', folder: '06-math-tutor-chatbot', tags: ['#math', '#edtech', '#Ontario', '#buildinpublic'], pitch: 'a free math helper that shows every step and the rule behind it' },
];

export const SITE_BASE = 'https://andrecentennial.github.io/Projects-for-Marketing-';
export const LINKS_PAGE = `${SITE_BASE}/08-creator-toolkit/links/`;

export const projectById = (id) => PROJECTS.find((p) => p.id === id) || PROJECTS[0];
