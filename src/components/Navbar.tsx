'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';
import { BarChart2, BookMarked, BookOpen, Library, LogIn, LogOut, Menu, Moon, Sun, X } from 'lucide-react';
import type { User } from '@supabase/supabase-js';
import { createClient } from '@/lib/supabase/client';
import { useTheme } from './ThemeProvider';

export function Navbar() {
  const router = useRouter();
  const { theme, toggleTheme } = useTheme();
  const [menuOpen, setMenuOpen] = useState(false);
  const [user, setUser] = useState<User | null>(null);

  useEffect(() => {
    let mounted = true;
    let subscription: { unsubscribe: () => void } | null = null;

    try {
      const supabase = createClient();
      // getSession reads the local cookie/session (no network round-trip); getUser would validate per load.
      supabase.auth.getSession().then(({ data }) => {
        if (mounted) setUser(data.session?.user ?? null);
      });

      const authListener = supabase.auth.onAuthStateChange((_event, session) => {
        if (mounted) setUser(session?.user ?? null);
      });
      subscription = authListener.data.subscription;
    } catch {
      // Allow rendering even before .env.local is configured
    }

    return () => {
      mounted = false;
      subscription?.unsubscribe();
    };
  }, []);

  const handleSignOut = async () => {
    const supabase = createClient();
    await supabase.auth.signOut();
    setMenuOpen(false);
    router.push('/');
    router.refresh();
  };

  return (
    <header className="sticky top-0 z-30 border-b border-slate-200 bg-white/90 backdrop-blur dark:border-slate-800 dark:bg-slate-950/90">
      <div className="mx-auto flex h-14 max-w-5xl items-center justify-between px-4 sm:px-6">
        <Link
          href="/"
          className="flex items-center gap-2 text-sm font-semibold tracking-tight text-slate-900 dark:text-slate-100"
        >
          <BookOpen className="h-4 w-4 text-sky-600 dark:text-sky-400" />
          <span>JEE Main 2027 Practice</span>
        </Link>

        <nav className="hidden items-center gap-6 text-sm text-slate-600 dark:text-slate-300 sm:flex">
          <Link href="/" className="transition-colors hover:text-sky-600 dark:hover:text-sky-400">
            Subjects
          </Link>
          <Link
            href="/books"
            className="flex items-center gap-1.5 transition-colors hover:text-sky-600 dark:hover:text-sky-400"
          >
            <Library className="h-4 w-4" />
            <span>Books</span>
          </Link>
          <Link
            href="/mistakes"
            className="flex items-center gap-1.5 transition-colors hover:text-sky-600 dark:hover:text-sky-400"
          >
            <BookMarked className="h-4 w-4" />
            <span>Mistake Notebook</span>
          </Link>
          <Link href="/tests" className="flex items-center gap-1.5 transition-colors hover:text-sky-600 dark:hover:text-sky-400">Tests</Link>
          <Link href="/pricing" className="flex items-center gap-1.5 transition-colors hover:text-sky-600 dark:hover:text-sky-400">Pricing</Link>
          <Link
            href="/analysis"
            className="flex items-center gap-1.5 transition-colors hover:text-sky-600 dark:hover:text-sky-400"
          >
            <BarChart2 className="h-4 w-4" />
            <span>Analysis</span>
          </Link>
        </nav>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={toggleTheme}
            aria-label="Toggle dark mode"
            className="rounded-lg border border-slate-200 p-2 text-slate-600 transition-colors hover:bg-slate-100 dark:border-slate-800 dark:text-slate-300 dark:hover:bg-slate-900"
          >
            {theme === 'dark' ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
          </button>

          {user ? (
            <div className="hidden items-center gap-2 sm:flex">
              <span className="max-w-[160px] truncate text-xs text-slate-500 dark:text-slate-400">
                {user.email}
              </span>
              <button
                type="button"
                onClick={handleSignOut}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 px-3 py-1.5 text-sm font-medium text-slate-700 transition-colors hover:border-slate-400 dark:border-slate-800 dark:text-slate-200 dark:hover:border-slate-600"
              >
                <LogOut className="h-4 w-4" />
                <span>Sign out</span>
              </button>
            </div>
          ) : (
            <Link
              href="/login"
              className="hidden items-center gap-1.5 rounded-lg border border-slate-200 px-3 py-1.5 text-sm font-medium text-slate-700 transition-colors hover:border-sky-600 hover:text-sky-600 dark:border-slate-800 dark:text-slate-200 dark:hover:border-sky-400 dark:hover:text-sky-400 sm:inline-flex"
            >
              <LogIn className="h-4 w-4" />
              <span>Sign in</span>
            </Link>
          )}

          <button
            type="button"
            onClick={() => setMenuOpen((open) => !open)}
            aria-label="Toggle navigation menu"
            className="rounded-lg border border-slate-200 p-2 text-slate-600 sm:hidden dark:border-slate-800 dark:text-slate-300"
          >
            {menuOpen ? <X className="h-4 w-4" /> : <Menu className="h-4 w-4" />}
          </button>
        </div>
      </div>

      {menuOpen && (
        <div className="border-t border-slate-200 bg-white px-4 py-3 sm:hidden dark:border-slate-800 dark:bg-slate-950">
          <div className="flex flex-col gap-3 text-sm text-slate-700 dark:text-slate-200">
            <Link href="/" onClick={() => setMenuOpen(false)}>
              Subjects
            </Link>
            <Link href="/books" onClick={() => setMenuOpen(false)}>
              Books
            </Link>
            <Link href="/mistakes" onClick={() => setMenuOpen(false)}>
              Mistake Notebook
            </Link>
            <Link href="/analysis" onClick={() => setMenuOpen(false)}>
              Analysis
            </Link>
            {user ? (
              <button
                type="button"
                onClick={handleSignOut}
                className="text-left font-medium text-slate-700 dark:text-slate-200"
              >
                Sign out ({user.email})
              </button>
            ) : (
              <Link
                href="/login"
                onClick={() => setMenuOpen(false)}
                className="font-medium text-sky-600 dark:text-sky-400"
              >
                Sign in
              </Link>
            )}
          </div>
        </div>
      )}
    </header>
  );
}
