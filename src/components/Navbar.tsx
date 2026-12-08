'use client';

import Link from 'next/link';
import { useState } from 'react';
import { BarChart2, BookMarked, BookOpen, LogIn, Menu, Moon, Sun, X } from 'lucide-react';
import { useTheme } from './ThemeProvider';

export function Navbar() {
  const { theme, toggleTheme } = useTheme();
  const [menuOpen, setMenuOpen] = useState(false);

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
            href="/mistakes"
            className="flex items-center gap-1.5 transition-colors hover:text-sky-600 dark:hover:text-sky-400"
          >
            <BookMarked className="h-4 w-4" />
            <span>Mistake Notebook</span>
          </Link>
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

          <Link
            href="/login"
            className="hidden items-center gap-1.5 rounded-lg border border-slate-200 px-3 py-1.5 text-sm font-medium text-slate-700 transition-colors hover:border-sky-600 hover:text-sky-600 dark:border-slate-800 dark:text-slate-200 dark:hover:border-sky-400 dark:hover:text-sky-400 sm:inline-flex"
          >
            <LogIn className="h-4 w-4" />
            <span>Sign in</span>
          </Link>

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
            <Link href="/mistakes" onClick={() => setMenuOpen(false)}>
              Mistake Notebook
            </Link>
            <Link href="/analysis" onClick={() => setMenuOpen(false)}>
              Analysis
            </Link>
            <Link href="/login" onClick={() => setMenuOpen(false)} className="font-medium text-sky-600 dark:text-sky-400">
              Sign in
            </Link>
          </div>
        </div>
      )}
    </header>
  );
}
