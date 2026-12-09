/*
 * What the portfolio says, written in Markdown under src/content, each piece in Spanish and English:
 *
 *   historia/es.md, historia/en.md          the story, your photo beside it and your stack under it
 *   trayectoria/es.md, trayectoria/en.md    the way here, newest first
 *   proyectos/<project>/es.md, …/en.md      a project each, its summary as the text; a draft shows only
 *                                           in `npm run dev`
 *
 * The schemas are all a file's frontmatter may hold: anything else, or anything missing, stops the build
 * and names the file and the field. src/utils/content.ts checks the rest (every piece in both languages,
 * a project the same in both apart from its words).
 */
import { defineCollection } from 'astro:content';
import { glob } from 'astro/loaders';
import { z } from 'astro/zod';

const story = defineCollection({
  loader: glob({ pattern: '*.md', base: './src/content/historia' }),
  schema: ({ image }) =>
    z.strictObject({
      /** Your photo: a picture beside the file (./foto.jpg) and what it shows, for those who can't see it */
      photo: z.strictObject({ src: image(), alt: z.string().min(1) }).optional(),
      /** What you work with, group by group */
      stack: z.array(z.strictObject({ group: z.string().min(1), items: z.array(z.string().min(1)).min(1) })).default([]),
    }),
});

const timeline = defineCollection({
  loader: glob({ pattern: '*.md', base: './src/content/trayectoria' }),
  schema: z.strictObject({
    entries: z
      .array(
        z.strictObject({
          /** As it reads, with the year it began first: "may. 2026 — hoy" */
          period: z.string().regex(/\d{4}/, 'the period needs its year, as in "may. 2026 — hoy"'),
          title: z.string().min(1),
          org: z.string().min(1),
          /** A line or two on it, if there's something to say */
          description: z.string().min(1).optional(),
          /** What you worked with there */
          stack: z.array(z.string().min(1)).default([]),
        }),
      )
      .min(1),
  }),
});

const link = z.url({ protocol: /^https$/, error: 'links are full addresses, https://…' });

// When a project began, as far as it's known: the year, or the year and month (YYYY-MM). Newest first
const when = z.union([
  z.int().min(2000).max(2100).transform(String),
  z.string().regex(/^\d{4}-(0[1-9]|1[0-2])$/, 'a date is the year, or the year and month: 2026-10'),
]);

const projects = defineCollection({
  loader: glob({ pattern: '*/*.md', base: './src/content/proyectos' }),
  schema: ({ image }) => z.strictObject({
    name: z.string().min(1),
    date: when,
    tags: z.array(z.string().min(1)).default([]),
    /** Where it stands, if it isn't finished: "En desarrollo" */
    status: z.string().min(1).optional(),
    /** A picture of it, beside the file, for the frame that follows the pointer over the list */
    image: z
      .strictObject({ src: image(), alt: z.string().min(1), position: z.string().min(1).optional() })
      .optional(),
    /** Where to see it: its code, the thing itself, something written about it */
    code: link.optional(),
    demo: link.optional(),
    writeup: link.optional(),
    draft: z.boolean().default(false),
  }),
});

export const collections = { story, timeline, projects };
