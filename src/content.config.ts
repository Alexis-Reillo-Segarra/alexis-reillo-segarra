/*
 * What the portfolio says, written in Markdown under src/content, each piece in Spanish and English:
 *
 *   historia/es.md, historia/en.md          the story, your photo beside it and your stack under it
 *   trayectoria/es.md, trayectoria/en.md    the way here, newest first
 *   proyectos/<project>/es.md, …/en.md      a project each, its summary as the text; a draft shows only
 *                                           in `npm run dev`
 */
import { defineCollection } from 'astro:content';
import { glob } from 'astro/loaders';
import { z } from 'astro/zod';

const story = defineCollection({
  loader: glob({ pattern: '*.md', base: './src/content/historia' }),
  schema: ({ image }) =>
    z.strictObject({
      photo: z.strictObject({ src: image(), alt: z.string() }),
      stack: z.array(z.strictObject({ group: z.string(), items: z.array(z.string()) })),
    }),
});

const timeline = defineCollection({
  loader: glob({ pattern: '*.md', base: './src/content/trayectoria' }),
  schema: z.strictObject({
    entries: z.array(
      z.strictObject({
        /** As it reads, with the year it began first: "may. 2026 — hoy" */
        period: z.string().regex(/\d{4}/),
        title: z.string(),
        org: z.string(),
        description: z.string().optional(),
        stack: z.array(z.string()).default([]),
      }),
    ),
  }),
});

const projects = defineCollection({
  loader: glob({ pattern: '*/*.md', base: './src/content/proyectos' }),
  schema: ({ image }) =>
    z.strictObject({
      name: z.string(),
      /** When it began: the year, or the year and month (YYYY-MM) */
      date: z.coerce.string().regex(/^\d{4}(-\d{2})?$/),
      tags: z.array(z.string()).default([]),
      /** Where it stands, if it isn't finished: "En desarrollo" */
      status: z.string().optional(),
      /** For the frame that follows the pointer over the list */
      image: z.strictObject({ src: image(), alt: z.string(), position: z.string().optional() }).optional(),
      code: z.url().optional(),
      demo: z.url().optional(),
      writeup: z.url().optional(),
      draft: z.boolean().default(false),
    }),
});

export const collections = { story, timeline, projects };
