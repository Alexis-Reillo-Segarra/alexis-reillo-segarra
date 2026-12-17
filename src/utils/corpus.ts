/*
 * What the chat knows about Alexis: only what the portfolio says (src/content, src/data/content.ts), cut
 * into pieces by section, in each language, for the chat's server to find the pieces a question is about
 * (src/pages/api/chat.ts). Nothing else goes in, so the chat can't say what the page doesn't.
 */
import type { Lang } from '../i18n/ui';
import { facts, profile, profiles } from '../data/content';
import { ageOn, dayIn } from './age';
import type { Source } from './chat';
import { projectsIn, storyIn, timelineIn } from './content';

/** A piece of the portfolio: where on the page it is, in which language, and what it says */
export interface Piece {
  readonly source: Source;
  readonly lang: Lang;
  readonly text: string;
}

const words = {
  es: {
    about: 'Sobre Alexis Reillo',
    stack: 'Con qué trabaja Alexis (stack)',
    step: 'Trayectoria',
    project: 'Proyecto',
    profile: 'Perfil y contacto de Alexis Reillo',
    role: 'Rol',
    age: 'Edad',
    years: 'años',
    place: 'Ciudad',
    email: 'Email',
    with: 'Stack',
    status: 'Estado',
    date: 'Fecha',
    links: 'Enlaces',
  },
  en: {
    about: 'About Alexis Reillo',
    stack: "What Alexis works with (stack)",
    step: 'Experience',
    project: 'Project',
    profile: "Alexis Reillo's profile and contact",
    role: 'Role',
    age: 'Age',
    years: 'years old',
    place: 'Location',
    email: 'Email',
    with: 'Stack',
    status: 'Status',
    date: 'Date',
    links: 'Links',
  },
} as const satisfies Record<Lang, Record<string, string>>;

/** Markdown as plain words: no tags, emphasis or link syntax */
const plain = (markdown: string): string =>
  markdown
    .replace(/<[^>]+>/g, '')
    .replace(/!?\[([^\]]*)\]\([^)]*\)/g, '$1')
    .replace(/[*_`#>]/g, '')
    .replace(/\n{3,}/g, '\n\n')
    .trim();

const lines = (...parts: readonly (string | false | undefined)[]): string =>
  parts.filter((part): part is string => typeof part === 'string' && part !== '').join('\n');

/** The portfolio in a language, in pieces */
export async function piecesIn(lang: Lang): Promise<Piece[]> {
  const w = words[lang];
  const pieces: Piece[] = [];
  const story = await storyIn(lang);
  pieces.push({ source: 'story', lang, text: lines(w.about, plain(story.body ?? '')) });
  if (story.data.stack.length > 0) {
    const stack = story.data.stack.map(({ group, items }) => `${group}: ${items.join(', ')}`);
    pieces.push({ source: 'story', lang, text: lines(w.stack, ...stack) });
  }
  for (const step of await timelineIn(lang)) {
    pieces.push({
      source: 'timeline',
      lang,
      text: lines(
        `${w.step}: ${step.title} — ${step.org} (${step.period})`,
        step.description,
        step.stack.length > 0 && `${w.with}: ${step.stack.join(', ')}`,
      ),
    });
  }
  for (const project of await projectsIn(lang)) {
    const { name, date, status, tags, code, demo, writeup } = project.data;
    const links = [code, demo, writeup].filter((link) => link !== undefined);
    pieces.push({
      source: 'projects',
      lang,
      text: lines(
        `${w.project}: ${name}`,
        `${w.date}: ${date}`,
        status !== undefined && `${w.status}: ${status}`,
        tags.length > 0 && `${w.with}: ${tags.join(', ')}`,
        plain(project.body ?? ''),
        links.length > 0 && `${w.links}: ${links.join(', ')}`,
      ),
    });
  }
  pieces.push({
    source: 'contact',
    lang,
    text: lines(
      w.profile,
      `${w.role}: ${profile.role}`,
      `${w.age}: ${String(ageOn(facts.born, dayIn(facts.timeZone)))} ${w.years}`,
      `${w.place}: ${facts.place[lang]}`,
      `${w.email}: ${profile.email}`,
      `LinkedIn: ${profile.linkedin} (${profiles.linkedin.headline})`,
      `GitHub: ${profile.github}`,
      `X: ${profile.x}`,
    ),
  });
  return pieces;
}
