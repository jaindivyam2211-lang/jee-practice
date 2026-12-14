import {
  BOOKS,
  NCERT_LINKS,
  LONG_NOTES_COLLECTIONS,
  SHORT_NOTES_COLLECTIONS,
  hostOf,
  type LibraryBook,
  type LibraryLink,
} from '@/lib/library';
import { pageMetadata } from '@/lib/seo';
import { createClient } from '@/lib/supabase/server';
import { getOwnedPacks } from '@/lib/access';
import Locked from '@/components/Locked';

const CATEGORY_ORDER = ['Physics', 'Chemistry', 'Mathematics', 'PYQ Books', 'Coaching Material'];

export const metadata = pageMetadata({
  title: 'JEE Famous Books: HC Verma, DC Pandey & More',
  description:
    'Famous JEE Main books with Drive links — HC Verma, DC Pandey, Cengage, MS Chauhan, Black Book, NCERT and more, organised by subject.',
  path: '/books',
});
const CATEGORY_IDS: Record<string, string> = {
  Physics: 'physics',
  Chemistry: 'chemistry',
  Mathematics: 'mathematics',
  'PYQ Books': 'pyq-books',
  'Coaching Material': 'coaching-material',
};

function LinkButton({ link }: { link: LibraryLink }) {
  return (
    <a
      href={link.url}
      target="_blank"
      rel="noopener noreferrer"
      className="flex items-center justify-between gap-2 rounded-lg border border-slate-200 px-3 py-2 text-sm text-slate-700 transition-colors hover:border-sky-500 hover:text-sky-700 dark:border-slate-700 dark:text-slate-200 dark:hover:text-sky-300"
    >
      <span className="min-w-0 truncate">{link.label}</span>
      <span className="shrink-0 rounded bg-slate-100 px-1.5 py-0.5 text-[10px] font-semibold tracking-wide text-slate-500 dark:bg-slate-800 dark:text-slate-400">
        {hostOf(link.url)}
      </span>
    </a>
  );
}

function BookCard({ book }: { book: LibraryBook }) {
  return (
    <article className="flex min-w-0 flex-col gap-3 rounded-2xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-slate-900">
      <header>
        <h3 className="break-words font-medium leading-snug text-slate-900 dark:text-slate-100">{book.title}</h3>
        <a
          href={book.sourcePage}
          target="_blank"
          rel="noopener noreferrer"
          className="mt-1 inline-block text-xs text-slate-500 underline-offset-2 hover:underline dark:text-slate-400"
        >
          Source page on JEE Archive
        </a>
      </header>
      <div className="flex flex-col gap-1.5">
        {book.links.length ? (
          book.links.map((link) => <LinkButton key={link.url} link={link} />)
        ) : (
          <a
            href={book.sourcePage}
            target="_blank"
            rel="noopener noreferrer"
            className="rounded-lg border border-dashed border-slate-300 px-3 py-2 text-sm text-slate-500 hover:border-sky-500 hover:text-sky-700 dark:border-slate-700 dark:text-slate-400 dark:hover:text-sky-300"
          >
            Downloads on the source page →
          </a>
        )}
      </div>
    </article>
  );
}

export default async function BooksPage() {
  // Famous Books library is part of the Full pack — never render Drive links without it.
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  const owned = user ? await getOwnedPacks(user.id) : [];
  if (!owned.includes('full')) {
    return (
      <Locked
        what="Famous Books"
        need="full"
        signedIn={!!user}
        back="/"
        message="The famous books library is part of the Full pack (₹500). The PYQ pack (₹200) unlocks all papers, tests, results and the mistake notebook."
      />
    );
  }

  const byCategory = new Map<string, LibraryBook[]>();
  for (const book of BOOKS) {
    byCategory.set(book.category, [...(byCategory.get(book.category) ?? []), book]);
  }
  const nav = [
    ...CATEGORY_ORDER.map((c) => ({ id: CATEGORY_IDS[c], label: c })),
    { id: 'ncert', label: 'NCERT' },
    { id: 'notes', label: 'Notes & Short Notes' },
  ];

  return (
    <div className="space-y-10">
      <header className="space-y-2">
        <h1 className="text-3xl font-semibold tracking-tight">Famous Books</h1>
        <p className="max-w-2xl text-slate-600 dark:text-slate-400">
          The standard JEE book shelf — HC Verma, DC Pandey, Cengage, MS Chauhan,
          Black Book and more — organised by subject, plus NCERT texts, PYQ books,
          coaching material and handwritten notes collections.
        </p>
        <p className="text-sm text-slate-500 dark:text-slate-400">
          Every chapter in Subjects also carries Long Notes and Short Notes links
          (one source each) beside it.
        </p>
      </header>

      <nav aria-label="Book categories" className="flex flex-wrap gap-2">
        {nav.map((item) => (
          <a
            key={item.id}
            href={`#${item.id}`}
            className="rounded-full border border-slate-300 px-3 py-1 text-sm text-slate-700 transition-colors hover:border-sky-500 hover:text-sky-700 dark:border-slate-700 dark:text-slate-200 dark:hover:text-sky-300"
          >
            {item.label}
          </a>
        ))}
      </nav>

      {CATEGORY_ORDER.map((category) => (
        <section key={category} id={CATEGORY_IDS[category]} className="scroll-mt-20 space-y-4">
          <h2 className="text-2xl font-semibold tracking-tight">
            {category} <span className="text-base font-normal text-slate-500 dark:text-slate-400">({byCategory.get(category)?.length ?? 0} books)</span>
          </h2>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            {(byCategory.get(category) ?? []).map((book) => (
              <BookCard key={book.sourcePage} book={book} />
            ))}
          </div>
        </section>
      ))}

      <section id="ncert" className="scroll-mt-20 space-y-4">
        <h2 className="text-2xl font-semibold tracking-tight">
          NCERT <span className="text-base font-normal text-slate-500 dark:text-slate-400">({NCERT_LINKS.length} books)</span>
        </h2>
        <div className="grid grid-cols-1 gap-1.5 sm:grid-cols-2">
          {NCERT_LINKS.map((link) => <LinkButton key={link.url} link={link} />)}
        </div>
      </section>

      <section id="notes" className="scroll-mt-20 space-y-8">
        <div className="space-y-4">
          <h2 className="text-2xl font-semibold tracking-tight">Long Notes — handwritten & class notes</h2>
          <div className="grid grid-cols-1 gap-1.5 sm:grid-cols-2">
            {LONG_NOTES_COLLECTIONS.map((link) => <LinkButton key={link.url + link.label} link={link} />)}
          </div>
        </div>
        <div className="space-y-4">
          <h2 className="text-2xl font-semibold tracking-tight">Short Notes — formula sheets & quick revision</h2>
          <div className="grid grid-cols-1 gap-1.5 sm:grid-cols-2">
            {SHORT_NOTES_COLLECTIONS.map((link) => <LinkButton key={link.url + link.label} link={link} />)}
          </div>
        </div>
      </section>

      <p className="text-xs leading-relaxed text-slate-500 dark:text-slate-400">
        Links open Google Drive / MEGA resources collected via JEE Archive and hosted by
        their respective owners. Books remain © their publishers and authors — please buy
        official copies to support them, and use these PDFs for reference and revision.
      </p>
    </div>
  );
}
