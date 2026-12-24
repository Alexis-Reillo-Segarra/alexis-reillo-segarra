/*
 * The portfolio's words (src/content, content.config.ts), in a language. Every piece is written in both.
 */
import { getCollection, getEntry } from 'astro:content';
import type { Lang } from '../i18n/ui';

export async function storyIn(lang: Lang) {
  const entry = await getEntry('story', lang);
  if (!entry) throw new Error(`src/content/historia/${lang}.md is missing`);
  return entry;
}

export async function timelineIn(lang: Lang) {
  const entry = await getEntry('timeline', lang);
  if (!entry) throw new Error(`src/content/trayectoria/${lang}.md is missing`);
  return entry.data.entries;
}

/** The projects, newest first; the drafts too, but only while it's `npm run dev` */
export async function projectsIn(lang: Lang) {
  const projects = await getCollection(
    'projects',
    ({ id, data }) => id.endsWith(`/${lang}`) && (import.meta.env.DEV || !data.draft),
  );
  return projects.sort((a, b) => b.data.date.localeCompare(a.data.date) || a.data.name.localeCompare(b.data.name));
}
