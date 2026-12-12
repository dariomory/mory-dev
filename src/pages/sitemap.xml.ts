import { getCollection } from 'astro:content';
import { MARKETS, pricingPath } from '../utils/identity';

function slugFromPath(path: string): string {
	const filename = path.split(/[/\\]/).pop() ?? path;
	return filename.replace(/\.md$/, '');
}

function toUrl(site: URL, pathname: string): string {
	return new URL(pathname, site).href;
}

function urlEntry(loc: string, lastmod?: Date): string {
	const lastmodTag = lastmod
		? `\n    <lastmod>${lastmod.toISOString().split('T')[0]}</lastmod>`
		: '';
	return `  <url>\n    <loc>${loc}</loc>${lastmodTag}\n  </url>`;
}

export async function GET(context: { site: URL }) {
	const { site } = context;

	const books = await getCollection('books');
	/* Archived posts carry no body, so they stay out of the index — submitting a
	   page whose only content is "this is no longer available" invites a thin
	   content judgement on the whole section. */
	const posts = (await getCollection('blog')).filter(
		(post) => post.data.status !== 'draft' && post.data.status !== 'archived',
	);
	/* Eager so `updated` can supply a real lastmod. Pages without one emit no
	   lastmod at all rather than a guessed date — Google ignores the signal
	   entirely once it looks invented. */
	type Md = { frontmatter?: { updated?: string } };
	const dated = (glob: Record<string, unknown>) =>
		Object.entries(glob).map(([path, mod]) => ({
			path,
			updated: (mod as Md).frontmatter?.updated
				? new Date((mod as Md).frontmatter!.updated!)
				: undefined,
		}));

	const projects = dated(import.meta.glob('../pages/projects/*.md', { eager: true }));
	const contributions = dated(import.meta.glob('../pages/contributions/*.md', { eager: true }));
	const appPaths = Object.keys(
		import.meta.glob('../pages/apps/*.md', { eager: false }),
	);

	const urls = [
		urlEntry(toUrl(site, '/')),
		urlEntry(toUrl(site, '/about/')),
		urlEntry(toUrl(site, '/advisory/')),
		/* The per-market advisory pages are generated from MARKETS, so listing them
		   by hand here would be a second list to forget to update. */
		...MARKETS.map((m) => urlEntry(toUrl(site, `/advisory/${m.slug}/`))),
		...MARKETS.map((m) => urlEntry(toUrl(site, pricingPath(m)))),
		urlEntry(toUrl(site, '/apps/')),
		urlEntry(toUrl(site, '/works/')),
		urlEntry(toUrl(site, '/books/')),
		urlEntry(toUrl(site, '/posts/')),
		...books.map((book) =>
			urlEntry(toUrl(site, `/books/${book.slug}/`), book.data.publishDate),
		),
		...posts.map((post) =>
			urlEntry(
				toUrl(site, `/posts/${post.slug}/`),
				post.data.updatedDate ?? post.data.pubDate,
			),
		),
		...projects.map((p) =>
			urlEntry(toUrl(site, `/projects/${slugFromPath(p.path)}/`), p.updated),
		),
		...contributions.map((c) =>
			urlEntry(toUrl(site, `/contributions/${slugFromPath(c.path)}/`), c.updated),
		),
		...appPaths.map((path) =>
			urlEntry(toUrl(site, `/apps/${slugFromPath(path)}/`)),
		),
	];

	const body = `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${urls.join('\n')}
</urlset>`;

	return new Response(body, {
		headers: {
			'Content-Type': 'application/xml; charset=utf-8',
		},
	});
}
