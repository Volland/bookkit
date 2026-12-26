import type { Config } from '../config.js';

export const EXCLUSIVITY = 'KDP Select asks for digital exclusivity, so the ebook may not be sold on Leanpub at the same time';

// @tg: implements:: [[openspec:kdp-package#Exclusivity warning]]
export const exclusivityProblems = (config: Config): string[] =>
  config.kdp.select && config.shops.includes('leanpub') && config.shops.includes('kdp') && config.kdp.editions.includes('kindle') ? [`${EXCLUSIVITY}; change one with \`book setup kdp\` or \`book setup\``] : [];
