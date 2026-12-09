/*
 * The portfolio's words (src/content, content.config.ts), in a language. Every piece has to be there in
 * both, and a project the same in both apart from its words (its tags may be translated); otherwise the
 * build stops, saying which file to write or fix.
 */
import { getCollection, getEntry, type CollectionEntry } from 'astro:content';
import { languages, type Lang } from '../i18n/ui';

const isLang = (name: string): name is Lang => Object.hasOwn(languages, name);
const langs = Object.keys(languages).filter(isLang);

// A section's files are its languages, and nothing else
async function onlyLanguages(collection: 'story' | 'timeline', folder: string) {
  const files = (await getCollection(collection)).map(({ id }) => id);
  const stray = files.find((id) => !isLang(id));
  if (stray !== undefined) throw new Error(`src/content/${folder}/${stray}.md: a section's files are es.md and en.md`);
  const missing = langs.filter((lang) => !files.includes(lang));
  if (missing.length > 0) throw new Error(`src/content/${folder}/${missing.join('.md, ')}.md is missing`);
}

export async function storyIn(lang: Lang): Promise<CollectionEntry<'story'>> {
  await onlyLanguages('story', 'historia');
  const entry = await getEntry('story', lang);
  if (!entry) throw new Error(`src/content/historia/${lang}.md is missing`);
  return entry;
}

export type Step = CollectionEntry<'timeline'>['data']['entries'][number];

export async function timelineIn(lang: Lang): Promise<readonly Step[]> {
  await onlyLanguages('timeline', 'trayectoria');
  const entry = await getEntry('timeline', lang);
  if (!entry) throw new Error(`src/content/trayectoria/${lang}.md is missing`);
  return entry.data.entries;
}

export type Project = CollectionEntry<'projects'>;

// What a project is, apart from how it's put: the same in every language
const factsOf = ({ data: { name, date, code, demo, writeup, draft } }: Project) =>
  JSON.stringify({ name, date, code, demo, writeup, draft });

/** The projects, newest first; the drafts too, but only while it's `npm run dev` */
export async function projectsIn(lang: Lang): Promise<readonly Project[]> {
  const all = await getCollection('projects');
  const bySlug = new Map<string, Project[]>();
  for (const entry of all) {
    const [slug = '', file = ''] = entry.id.split('/');
    if (!isLang(file)) throw new Error(`src/content/proyectos/${entry.id}.md: a project's files are es.md and en.md`);
    bySlug.set(slug, [...(bySlug.get(slug) ?? []), entry]);
  }
  for (const [slug, versions] of bySlug) {
    const missing = langs.filter((other) => !versions.some(({ id }) => id === `${slug}/${other}`));
    if (missing.length > 0) throw new Error(`src/content/proyectos/${slug}/${missing.join('.md, ')}.md is missing`);
    const [first, ...rest] = versions;
    if (first && rest.some((version) => factsOf(version) !== factsOf(first))) {
      throw new Error(`src/content/proyectos/${slug}: es.md and en.md differ in its name, date, links or draft`);
    }
  }
  return all
    .filter(({ id, data }) => id.endsWith(`/${lang}`) && (import.meta.env.DEV || !data.draft))
    .sort((a, b) => b.data.date.localeCompare(a.data.date) || a.data.name.localeCompare(b.data.name));
}
